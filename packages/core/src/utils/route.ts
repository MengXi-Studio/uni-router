import type { RouteLocationRaw, RouteLocationPathRaw, RouteLocationNamedRaw } from '@/types'
import { parseQuery } from '@/utils/path'

/**
 * 向路由位置的 query 中注入 key-value 对
 *
 * 自动处理字符串/路径对象/命名对象三种形式，返回新的路由位置对象。
 * 用于 ParamsPlugin 注入 __params_key、ChannelPlugin 注入 __nav_id 等场景。
 *
 * 字符串路径若已含 query（如 `/detail?id=1`），会先拆分出已有 query 再合并注入，
 * 避免拼接时出现双 `?`（如 `/detail?id=1?__nav_id=...`）。
 *
 * @param location - 原始路由位置
 * @param key - query 中的键名
 * @param value - query 中的值
 * @returns 注入后的新路由位置
 */
export function injectQueryKey(location: RouteLocationRaw, key: string, value: string): RouteLocationRaw {
	if (typeof location === 'string') {
		const queryIndex = location.indexOf('?')
		if (queryIndex === -1) {
			return { path: location, query: { [key]: value } }
		}
		// 字符串路径已含 query：拆分为 path + 已有 query，合并注入
		const path = location.slice(0, queryIndex)
		const existingQuery = parseQuery(location.slice(queryIndex + 1))
		return { path, query: { ...existingQuery, [key]: value } }
	}

	if ('path' in location) {
		const pathLoc = location as RouteLocationPathRaw
		return {
			...pathLoc,
			query: { ...pathLoc.query, [key]: value }
		}
	}

	if ('name' in location) {
		const namedLoc = location as RouteLocationNamedRaw
		return {
			...namedLoc,
			query: { ...namedLoc.query, [key]: value }
		}
	}

	return location
}

/**
 * 读取路由位置对象上的插件扩展字段（animation / events 等）
 *
 * matcher.resolve() 会丢弃这些扩展字段，因此插件需要在解析前从原始路由位置读取。
 * 字符串形式的路由位置不含扩展字段，返回 undefined。
 *
 * @param location - 原始路由位置
 * @param key - 扩展字段名
 * @returns 字段值，不存在时返回 undefined
 */
export function readLocationField<T>(location: RouteLocationRaw, key: string): T | undefined {
	if (typeof location === 'string') return undefined
	return (location as Record<string, any>)[key] as T | undefined
}

/**
 * 从路由位置的 query 中提取指定 key 的值
 *
 * 字符串形式的路由位置不含 query，返回 undefined。
 *
 * @param location - 路由位置
 * @param key - 要提取的 query 键名
 * @returns key 对应的值，不存在时返回 undefined
 */
export function extractQueryKey(location: RouteLocationRaw, key: string): string | undefined {
	if (typeof location === 'string') return undefined
	if (typeof location === 'object' && 'query' in location) {
		const query = (location as { query?: Record<string, unknown> }).query
		return query?.[key] as string | undefined
	}
	return undefined
}
