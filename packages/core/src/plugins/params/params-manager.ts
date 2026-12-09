import type { ParamObject } from '@/types/route'
import { warn, safeGetCurrentPages } from '@/utils/general'
import { generateRandomId } from '@/utils/id'
import { PARAMS_STORAGE_PREFIX } from '@/constants'
import type { ParamsManager } from './type'
import { isPageInStack } from './helpers'

/**
 * 创建 Params 存储管理器
 *
 * 管理页面参数的存储、读取和清理。
 * 支持内存 Map 和 uni.setStorageSync 两种存储方式。
 *
 * @param defaultPersistent - 全局默认是否持久化
 * @returns ParamsManager 实例
 */
export function createParamsManager(defaultPersistent: boolean): ParamsManager {
	/** 内存存储 */
	const memoryMap = new Map<string, ParamObject>()
	/** 全局默认持久化策略（可由插件动态更新） */
	let currentDefaultPersistent = defaultPersistent

	function setDefaultPersistent(persistent: boolean): void {
		currentDefaultPersistent = persistent
	}

	/**
	 * 从 storage 读取 params（不做页面栈校验）
	 *
	 * @param key - params key
	 * @param removeInvalid - 存储内容无法解析时是否删除损坏的存储项
	 * @returns 读取到的 params，不存在或读取失败时返回 undefined
	 */
	function readStorage(key: string, removeInvalid: boolean): ParamObject | undefined {
		try {
			const raw = uni.getStorageSync(PARAMS_STORAGE_PREFIX + key)
			if (!raw) return undefined
			try {
				return JSON.parse(raw) as ParamObject
			} catch {
				if (removeInvalid) uni.removeStorageSync(PARAMS_STORAGE_PREFIX + key)
				return undefined
			}
		} catch {
			// storage 读取失败，忽略
			return undefined
		}
	}

	/**
	 * 遍历 storage 中已持久化的 params 存储项
	 *
	 * @param callback - 回调，接收完整存储键与去掉前缀的 params key
	 */
	function forEachStoredKey(callback: (storageKey: string, paramsKey: string) => void): void {
		try {
			const info = uni.getStorageInfoSync()
			for (const storageKey of info.keys) {
				if (storageKey.startsWith(PARAMS_STORAGE_PREFIX)) {
					callback(storageKey, storageKey.slice(PARAMS_STORAGE_PREFIX.length))
				}
			}
		} catch {
			// storage API 不可用时忽略
		}
	}

	function set(params: ParamObject, persistent?: boolean): string {
		const useStorage = persistent ?? currentDefaultPersistent
		const key = generateRandomId('pk_')

		// 校验可序列化性
		try {
			JSON.stringify(params)
		} catch {
			warn('params must be JSON-serializable. Non-serializable values will be lost.')
		}

		if (useStorage) {
			try {
				uni.setStorageSync(PARAMS_STORAGE_PREFIX + key, JSON.stringify(params))
			} catch {
				// storage 写入失败时降级为内存存储
				warn('Failed to write params to storage, falling back to memory storage.')
				memoryMap.set(key, params)
			}
		} else {
			memoryMap.set(key, params)
		}

		return key
	}

	function get(key: string): ParamObject | undefined {
		// 先从内存读
		if (memoryMap.has(key)) {
			// 惰性清理：检查页面是否还在栈中
			if (!isPageInStack(key)) {
				memoryMap.delete(key)
				return undefined
			}
			return memoryMap.get(key)
		}

		// 再从 storage 读（解析失败时清理损坏数据）
		const stored = readStorage(key, true)
		if (!stored) return undefined

		// 惰性清理
		if (!isPageInStack(key)) {
			remove(key)
			return undefined
		}
		return stored
	}

	function peek(key: string): ParamObject | undefined {
		// 先从内存读（不做惰性清理）
		const memory = memoryMap.get(key)
		if (memory) return memory

		// 再从 storage 读（不做惰性清理）
		return readStorage(key, false)
	}

	function remove(key: string): void {
		memoryMap.delete(key)
		try {
			uni.removeStorageSync(PARAMS_STORAGE_PREFIX + key)
		} catch {
			// ignore
		}
	}

	function cleanupStale(): void {
		// 页面栈为空时无从判断 params 是否失效（如 H5 冷启动首帧），
		// 直接清理会把当前 URL 仍在使用的持久化 params 误删
		if (safeGetCurrentPages().length === 0) return

		// 清理内存中已不在页面栈的 params
		for (const key of memoryMap.keys()) {
			if (!isPageInStack(key)) {
				memoryMap.delete(key)
			}
		}

		// 清理 storage 中已不在页面栈的 params
		forEachStoredKey((storageKey, paramsKey) => {
			if (!isPageInStack(paramsKey)) uni.removeStorageSync(storageKey)
		})
	}

	function cleanupAll(): void {
		memoryMap.clear()
		forEachStoredKey(storageKey => uni.removeStorageSync(storageKey))
	}

	return { set, get, peek, remove, cleanupStale, cleanupAll, setDefaultPersistent }
}
