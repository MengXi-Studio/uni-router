import type { RouteMeta, ParamObject } from '@/types'
import type { RouteMatcher } from '@/matcher'
import type { RouteState, RouteSync } from './type'
import { getCurrentPagePath, getCurrentPageQuery, getPageStackLength } from '@/navigation/context'
import { buildFullPath, createRouteLocation } from '@/utils'
import { isSameQuery } from '@/utils/query'

/**
 * 创建路由同步模块
 *
 * 负责将路由器的 currentRoute 与 uni-app 实际页面栈保持一致。
 * 当页面通过浏览器后退、物理返回键等非路由器方式切换时，
 * 路由器的 currentRoute 可能与实际页面不同步，调用 syncRoute 可校正。
 *
 * @param routeState - 路由状态管理器
 * @param matcher - 路由匹配器
 * @param onSyncCleanup - 同步时的清理回调（替代直接依赖 ParamsManager）
 * @param runSyncHooks - 运行插件的 routeSync hook 回调
 * @returns 路由同步方法集合
 */
export function createRouteSync(routeState: RouteState, matcher: RouteMatcher, onSyncCleanup: () => void, runSyncHooks: (query: Record<string, string>, params: Record<string, any>) => void): RouteSync {
	/**
	 * 同步路由状态与实际页面栈
	 *
	 * 若当前页面与路由状态一致（路径和查询参数均相同），无需更新。
	 * 同步时清理无效 params（页面已不在栈中）。
	 */
	function syncRoute(): void {
		// 页面栈尚未建立（如 H5 冷启动的首个 onShow）时无从比较：
		// 此时读取到的路径恒为 `/`，若继续同步会把初始化时从 URL 还原的路由回滚，
		// 并让 cleanupStale 在空页面栈下误删仍在 URL 中的持久化 params
		if (getPageStackLength() === 0) return

		const from = routeState.getCurrentRoute()
		const currentPath = getCurrentPagePath()
		const currentQuery = getCurrentPageQuery()

		// 先对 URL query 执行 sync hooks 移除内部 key（如 __nav_id、__params_key），
		// 再与 currentRoute.query 比较，避免因内部 key 差异导致重复同步
		const ignoredParams: Record<string, any> = {}
		runSyncHooks(currentQuery, ignoredParams)

		// 若当前页面与路由状态一致（路径和查询参数均相同），无需更新
		if (currentPath === from.path && isSameQuery(currentQuery, from.query)) return
		syncCurrentRoute()
		// 同步时清理无效 params（由路由器通过回调提供清理逻辑）
		onSyncCleanup()
	}

	/**
	 * 根据指定路径与 query 同步路由状态
	 *
	 * 状态同步不是一次完整的导航（未经过前置守卫），因此不触发 afterEach 钩子，
	 * 仅通知 onRouteChange 监听器。
	 *
	 * @param path - 当前页面路径
	 * @param query - 当前页面 query
	 */
	function syncLocation(path: string, query: Record<string, string>): void {
		const config = matcher.getRouteConfig(path)
		const meta: RouteMeta = config?.meta ?? {}

		// 从 query 中提取插件数据
		const params: ParamObject = {}

		// 运行插件的 routeSync hook（从 query 中提取插件特定的数据）
		runSyncHooks(query, params)

		const fullPath = buildFullPath(path, query)
		const to = createRouteLocation({ path, name: config?.name, meta, query, fullPath, params: Object.keys(params).length > 0 ? params : undefined, _synced: true })
		routeState.setCurrentRoute(to)
	}

	/**
	 * 根据 uni-app 实际页面栈同步 currentRoute 状态
	 *
	 * 从页面栈中读取当前页面信息来更新路由状态。
	 * 状态同步不是一次完整的导航（未经过前置守卫），因此不触发 afterEach 钩子，
	 * 仅通知 onRouteChange 监听器。
	 */
	function syncCurrentRoute(): void {
		syncLocation(getCurrentPagePath(), getCurrentPageQuery())
	}

	return { syncRoute, syncCurrentRoute, syncFromLocation: syncLocation }
}
