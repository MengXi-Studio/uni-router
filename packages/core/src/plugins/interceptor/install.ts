import type { Router } from '@/types'
import { getPlatform } from '@/utils'
import { warn } from '@/utils/general'
import { INTERCEPTED_APIS } from '@/constants'
import { parseUniUrl, extractAnimationFromArgs, buildLocation } from './helpers'

/**
 * uni API 拦截器模块
 *
 * 通过 uni.addInterceptor 拦截原生导航 API（navigateTo / redirectTo / switchTab / reLaunch / navigateBack），
 * 将外部直接调用重定向到路由器实例，确保路由守卫始终生效。
 *
 * 拦截器通过内部标记区分「路由器发起的调用」和「外部直接调用」：
 * - 路由器发起：标记放行，不重复执行守卫
 * - 外部直接调用：阻止原始调用，转由 router.push / replace / back 执行完整守卫链
 *
 * **switchTab 特殊处理（仅 H5 平台）**：H5 的 TabBar 由运行时组件管理，若同步阻止（返回 false）uni.switchTab，
 * TabBar 组件内部的「切换中」状态无法清除，导致后续点击失效。因此 H5 下对 switchTab 采用
 * 「放行原始调用 + success 回调同步状态」策略，而非阻止重定向——这意味着 H5 下外部 switchTab 调用
 * 不经过前置守卫，权限控制需在页面 onShow 生命周期中处理。
 *
 * 说明：App 平台（App-vue / App-nvue）的 TabBar 为原生组件，业务代码运行在 jscore/v8 逻辑层
 * （无 window/document），行为与小程序一致，走完整的「阻止 + 转发」流程，守卫正常生效。
 */

/**
 * 拦截器管理器
 *
 * 封装拦截器的状态（路由器引用、调用计数器），
 * 支持多路由器实例各自持有独立的拦截器状态。
 */
class InterceptorManager {
	/** 路由器内部发起的 uni API 调用计数器，用于区分路由器调用和外部调用 */
	private routerCallCount = 0
	/** 路由器实例引用 */
	private router: Router | null = null

	/**
	 * 标记下一次 uni API 调用由路由器内部发起
	 *
	 * 在调用 uni.navigateTo 等方法前调用，拦截器检测到此标记后放行。
	 * 使用计数器而非布尔值，避免并发导航时标记被错误消费。
	 */
	markRouterCall(): void {
		this.routerCallCount++
	}

	/**
	 * 检查当前调用是否由路由器内部发起，若是则消费计数并放行
	 */
	isRouterCall(): boolean {
		if (this.routerCallCount === 0) return false
		this.routerCallCount--
		return true
	}

	/**
	 * 获取路由器实例
	 */
	getRouter(): Router | null {
		return this.router
	}

	/**
	 * 设置路由器实例
	 */
	setRouter(router: Router | null): void {
		this.router = router
	}

	/**
	 * 重置所有状态
	 */
	reset(): void {
		this.router = null
		this.routerCallCount = 0
	}
}

/** 当前活跃的拦截器管理器实例 */
let activeManager: InterceptorManager | null = null

/**
 * 标记下一次 uni API 调用由路由器内部发起
 *
 * 在调用 uni.navigateTo 等方法前调用，拦截器检测到此标记后放行。
 * 使用计数器而非布尔值，避免并发导航时标记被错误消费。
 */
export function markRouterCall(): void {
	activeManager?.markRouterCall()
}

/**
 * 接收路由器内部转发的导航 Promise，避免外部 API 调用产生 unhandled rejection
 *
 * 导航失败已经由 router.onError 统一处理，这里只负责消化 Promise。
 *
 * @param result - 导航 Promise
 */
function consumeNavigationPromise(result: Promise<unknown>): void {
	void result.catch(() => {})
}

/**
 * 处理被拦截的外部导航调用
 *
 * 阻止原始 uni API 调用，转由路由器执行完整的守卫链和导航流程。
 *
 * @param api - uni API 名称
 * @param args - uni API 调用参数
 * @returns 始终返回 false 以阻止原始 API 调用
 */
function handleInterceptedNavigation(api: string, args: Record<string, any>): false {
	const router = activeManager?.getRouter()
	if (!router) return false

	// navigateBack 不涉及 URL，直接按 delta 转发
	if (api === 'navigateBack') {
		consumeNavigationPromise(router.back(args.delta || 1, extractAnimationFromArgs(args)))
		return false
	}

	const { path, query } = parseUniUrl(args.url || '')
	if (!path) return false

	switch (api) {
		case 'navigateTo':
			consumeNavigationPromise(router.push(buildLocation(path, query, extractAnimationFromArgs(args), args.events)))
			break
		case 'redirectTo':
			consumeNavigationPromise(router.replace(buildLocation(path, query)))
			break
		case 'switchTab':
			// 仅小程序 / App 平台走到此处（H5 已在 invoke 中通过 handleWebSwitchTab 放行）
			consumeNavigationPromise(router.push(path))
			break
		case 'reLaunch':
			consumeNavigationPromise(router.relaunch(buildLocation(path, query)))
			break
	}

	return false
}

/**
 * 处理 H5 平台下被拦截的 switchTab 调用
 *
 * 放行原始调用，并包装 success 回调以在切换完成后同步路由状态。详见模块头部说明。
 *
 * @param args - uni API 调用参数
 * @returns 原始 args（放行调用），success 回调已被包装以同步状态
 */
function handleWebSwitchTab(args: Record<string, any>): Record<string, any> {
	const router = activeManager?.getRouter()
	if (!router) return args

	// 包装 success 回调，在 switchTab 完成后同步路由状态
	const originalSuccess = args.success
	args.success = function (res: any) {
		router.syncRoute()
		if (typeof originalSuccess === 'function') {
			originalSuccess(res)
		}
	}

	return args
}

/**
 * 安装 uni API 拦截器
 *
 * 拦截 navigateTo、redirectTo、switchTab、reLaunch、navigateBack 五个导航 API，
 * 将外部直接调用重定向到路由器实例，确保路由守卫始终生效。
 *
 * **switchTab 特殊处理**：H5 平台采用放行 + 同步策略，避免阻止原始调用导致 TabBar 组件状态卡死，
 * 详见 {@link handleWebSwitchTab}；App 平台与小程序平台均走完整的拦截 + 转发流程。
 *
 * @param router - 路由器实例
 */
export function installInterceptors(router: Router): void {
	if (typeof uni.addInterceptor !== 'function') {
		warn('uni.addInterceptor is not available, interceptUniApi option will be ignored')
		return
	}

	// 如果已有活跃管理器，先清理并警告
	if (activeManager) {
		warn('Another router instance has already installed interceptors. Replacing with the new instance. Only one router instance with interceptUniApi is supported.')
		removeInterceptors()
	}

	activeManager = new InterceptorManager()
	activeManager.setRouter(router)

	for (const api of INTERCEPTED_APIS) {
		uni.addInterceptor(api, {
			invoke(args: Record<string, any>) {
				if (activeManager?.isRouterCall()) {
					return args
				}

				// H5 平台下 switchTab 特殊处理：放行原始调用，在 success 中同步状态
				// 阻止 switchTab 会导致 H5 TabBar 组件状态卡死，后续点击失效
				if (api === 'switchTab' && getPlatform().isH5) {
					return handleWebSwitchTab(args)
				}

				// 其他 API：先处理拦截逻辑（在 URL 被清空前解析路径并触发路由器导航）
				const result = handleInterceptedNavigation(api, args)
				// 双重保险：修改 URL 防止低版本基础库忽略返回值
				// 部分低版本小程序基础库可能忽略 invoke 返回的 false 而继续执行原始 API
				if ('url' in args) args.url = ''
				return result
			}
		})
	}
}

/**
 * 移除 uni API 拦截器
 *
 * 清除所有已注册的导航拦截器并释放路由器引用。
 */
export function removeInterceptors(): void {
	if (typeof uni.removeInterceptor === 'function') {
		for (const api of INTERCEPTED_APIS) {
			uni.removeInterceptor(api)
		}
	}
	if (activeManager) {
		activeManager.reset()
		activeManager = null
	}
}
