import type { RouteConfig, RouteLocation, RouteLocationRaw, NavigationResult } from './route'
import type { NavigationGuard, PostNavigationGuard, BackGuard } from './guard'
import type { RouterError, NavigationFailure } from './error'
import type { RouterPlugin } from './plugin'
import type { App } from 'vue'

/**
 * 路由错误处理回调
 * @param error - 错误对象
 * @param to - 目标路由
 * @param from - 来源路由
 */
export type RouterOnError = (error: RouterError, to: RouteLocation, from: RouteLocation) => void

/**
 * guardRoute 方法的选项
 */
export interface GuardRouteOptions {
	/**
	 * 守卫中止时的回调
	 *
	 * 冷启动场景下页面已加载，无法真正"阻止进入"。
	 * 当守卫 `return false` 中止时，将调用此回调并传入 `NavigationFailure` 对象。
	 * 用户可在此回调中执行 `router.relaunch()` 等操作跳转到安全页面。
	 *
	 * @param failure - 导航失败对象
	 */
	onAbort?: (failure: NavigationFailure) => void
}

/**
 * App 平台侧滑返回手势配置值
 *
 * 对应 plus.webview 的 popGesture 取值：
 * - `'none'`：禁用侧滑返回（返回操作走守卫链，onBackPress 可拦截）
 * - `'close'`：开启原生侧滑返回（保留原生手势体验，但侧滑不经过守卫）
 */
export type SideSlipGesture = 'none' | 'close'

/**
 * App 平台专属路由配置
 */
export interface AppRouterOptions {
	/**
	 * 动态设置 iOS 侧滑返回手势
	 *
	 * 在页面 onShow 时调用，返回 'none' 禁用手势（使侧滑返回走守卫链），
	 * 返回 'close' 开启原生手势。可按目标路由（to）决定是否拦截。
	 */
	setSideSlipGesture?: (to: RouteLocation) => SideSlipGesture
}

/**
 * 路由器初始化选项
 *
 * 核心选项包含 routes、strict、guardTimeout、readyTimeout 和 plugins。
 * 插件扩展选项（paramsPersistent、useUniEventChannel、interceptUniApi）
 * 通过插件机制启用，类型始终声明在此以提供完整的类型提示（运行时行为由插件控制）。
 */
export interface RouterOptions {
	/** 路由配置列表，需与 pages.json 中的页面声明保持一致 */
	routes: RouteConfig[]

	/** 是否启用严格模式，启用后未匹配的命名路由将抛出异常 */
	strict?: boolean

	/**
	 * 守卫超时时间（毫秒）
	 *
	 * 当守卫函数在此时间内未返回结果或抛出异常时，
	 * 将输出警告并自动中止导航以防止永久挂起。
	 * 适用于守卫中包含耗时异步操作（如网络请求）的场景。
	 *
	 * 设为 0 可禁用超时保护（不推荐）。
	 *
	 * @default 10000
	 */
	guardTimeout?: number

	/**
	 * 路由器就绪超时时间（毫秒）
	 *
	 * 当路由器在此时间内未能完成初始化时，`await router.isReady()` 将被 reject，
	 * 防止路由器初始化异常时 Promise 永久挂起。
	 *
	 * 设为 0 可禁用超时保护（默认行为，即永不超时）。
	 *
	 * @default 0
	 */
	readyTimeout?: number

	/**
	 * 路由器插件列表
	 *
	 * 插件按数组顺序依次安装，注册 hook 到路由器的导航流程中。
	 * 核心仅提供基础导航能力，所有扩展功能（params、animation、channel、interceptor）
	 * 均通过插件提供，用户需显式引入并注册。
	 */
	plugins?: RouterPlugin[]

	/**
	 * 页面参数持久化默认值（需 ParamsPlugin）
	 *
	 * 设为 true 时，所有 params 默认通过 uni.setStorageSync 持久化存储，
	 * H5 刷新后仍可读取。单次导航可通过 persistent 选项覆盖此默认值。
	 *
	 * @default false
	 */
	paramsPersistent?: boolean

	/**
	 * 是否使用内置通信管理器替代 uni.navigateTo 的原生 EventChannel（需 ChannelPlugin）
	 *
	 * - false（默认）：push 使用 uni.navigateTo 原生 EventChannel，其他导航方式不支持页面通信
	 * - true：所有导航方式（push/replace/relaunch/back）都使用内置通信管理器
	 *
	 * @default false
	 */
	useUniEventChannel?: boolean

	/**
	 * 是否拦截 uni 原生导航 API（需 InterceptorPlugin）
	 *
	 * 启用后，直接调用 uni.navigateTo 等方法将被拦截并转由路由器处理，
	 * 确保路由守卫（beforeEach / beforeResolve / afterEach）始终生效。
	 *
	 * @default false
	 */
	interceptUniApi?: boolean

	/**
	 * App 平台专属配置（侧滑返回手势等）
	 */
	app?: AppRouterOptions
}

/**
 * 路由器实例接口，提供路由导航、守卫注册和状态查询能力
 */
export interface Router {
	/** 当前路由位置（只读） */
	readonly currentRoute: RouteLocation

	/**
	 * 导航到新页面，对应 uni.navigateTo / uni.switchTab
	 *
	 * 返回 NavigationResult，包含目标路由位置和可选的 eventChannel。
	 * eventChannel 在以下情况可用：
	 * - 默认（useUniEventChannel: false）：仅对应 uni.navigateTo 时可用
	 * - useUniEventChannel: true：所有导航方式都返回内置 EventChannel
	 *
	 * @param location - 目标路由位置
	 * @returns 导航结果，包含目标路由位置和可选的 eventChannel
	 * @throws {NavigationFailure} 导航被中止、重复或 API 调用失败时抛出
	 */
	push(location: RouteLocationRaw): Promise<NavigationResult>

	/**
	 * 替换当前页面，对应 uni.redirectTo / uni.switchTab
	 *
	 * 返回 NavigationResult：
	 * - 默认（useUniEventChannel: false）：eventChannel 为 undefined（原生 uni.redirectTo 不支持）
	 * - useUniEventChannel: true：返回内置 EventChannel，可与目标页面双向通信
	 *
	 * @param location - 目标路由位置
	 * @returns 导航结果，包含目标路由位置和可选的 eventChannel
	 * @throws {NavigationFailure} 导航被中止或 API 调用失败时抛出
	 */
	replace(location: RouteLocationRaw): Promise<NavigationResult>

	/**
	 * 关闭所有页面并打开目标页面，对应 uni.reLaunch / uni.switchTab
	 *
	 * 常用于退出登录后跳转登录页、从深层页面返回首页、重置整个页面栈等场景。
	 * TabBar 页面自动切换为 uni.switchTab。
	 * reLaunch 不支持动画参数，传入时将输出警告。
	 *
	 * 返回 NavigationResult：
	 * - 默认（useUniEventChannel: false）：eventChannel 为 undefined
	 * - useUniEventChannel: true：返回内置 EventChannel，可与目标页面双向通信
	 *
	 * @param location - 目标路由位置
	 * @returns 导航结果，包含目标路由位置和可选的 eventChannel
	 * @throws {NavigationFailure} 导航被中止或 API 调用失败时抛出
	 */
	relaunch(location: RouteLocationRaw): Promise<NavigationResult>

	/**
	 * 返回上一页或多级页面，对应 uni.navigateBack
	 *
	 * 执行完整的导航守卫链（beforeEach → beforeResolve），守卫可中止或重定向返回操作。
	 * 返回同步后的当前路由位置，调用者可获取返回到的目标页面信息。
	 * App 物理返回键 / 导航栏返回与 H5 浏览器后退由 onBeforeBack 接入；小程序原生返回无法拦截。
	 *
	 * @param delta - 返回的页面数，默认为 1（必须为正整数）
	 * @param options - 额外选项（AnimationPlugin 通过模块增强添加 animation 字段）
	 * @returns 返回到的目标路由位置
	 * @throws {NavigationFailure} 导航被守卫中止或 API 调用失败时抛出
	 */
	back(delta?: number, options?: Record<string, any>): Promise<RouteLocation>

	/**
	 * 注册全局前置守卫，在每次导航前执行
	 * @param guard - 前置守卫函数
	 * @returns 用于移除此守卫的函数
	 */
	beforeEach(guard: NavigationGuard): () => void

	/**
	 * 注册全局解析守卫，在所有前置守卫和路由独享守卫完成后执行
	 * @param guard - 解析守卫函数
	 * @returns 用于移除此守卫的函数
	 */
	beforeResolve(guard: NavigationGuard): () => void

	/**
	 * 注册全局后置钩子，在导航完成后执行
	 * @param guard - 后置钩子函数
	 * @returns 用于移除此钩子的函数
	 */
	afterEach(guard: PostNavigationGuard): () => void

	/**
	 * 注册全局返回守卫，在返回操作触发时执行
	 *
	 * 覆盖 App 端物理返回键、顶部导航栏返回按钮、`uni.navigateBack`，
	 * 以及 H5 端浏览器后退按钮 / 后退手势（通过 popstate 事件接入）。
	 * 支持异步（Promise），返回 `false` 阻止返回，`true` / `undefined` 放行。
	 *
	 * @param guard - 返回守卫函数
	 * @returns 用于移除此守卫的函数
	 */
	onBeforeBack(guard: BackGuard): () => void

	/**
	 * 获取所有已注册的路由配置列表
	 * @returns 路由配置数组的浅拷贝
	 */
	getRoutes(): RouteConfig[]

	/**
	 * 检查是否存在指定名称的路由
	 * @param name - 路由名称
	 * @returns 存在时返回 true
	 */
	hasRoute(name: string): boolean

	/**
	 * 解析路由位置为完整的 RouteLocation 对象，不执行导航
	 * @param location - 原始路由位置
	 * @returns 解析后的路由位置
	 * @throws {RouterError} 严格模式下未找到路由时抛出
	 */
	resolve(location: RouteLocationRaw): RouteLocation

	/**
	 * 等待路由器初始化完成
	 * @returns 路由器就绪后 resolve 的 Promise
	 */
	isReady(): Promise<void>

	/**
	 * 注册路由变化监听器
	 *
	 * 当路由状态发生变化时（包括导航完成和状态同步），监听器将被调用。
	 * 与 afterEach 不同，此方法用于订阅路由状态变化，不参与导航流程控制。
	 *
	 * @param listener - 路由变化回调函数
	 * @returns 用于移除此监听器的函数
	 */
	onRouteChange(listener: (to: RouteLocation, from: RouteLocation) => void): () => void

	/**
	 * 注册路由错误处理回调
	 * @param handler - 错误处理函数
	 * @returns 用于移除此处理器的函数
	 */
	onError(handler: RouterOnError): () => void

	/**
	 * 同步路由状态与实际页面栈
	 *
	 * 当页面通过浏览器后退、物理返回键等非路由器方式切换时，
	 * 路由器的 currentRoute 可能与实际页面不同步。
	 * 调用此方法将从 uni-app 页面栈中读取当前页面信息并更新路由状态。
	 *
	 * 建议在每个页面的 onShow 生命周期中调用此方法。
	 */
	syncRoute(): void

	/**
	 * 对指定路由执行守卫链检查（不执行实际导航）
	 *
	 * 用于冷启动场景：用户通过 H5 URL / 小程序场景值 / App deeplink 直接进入页面时，
	 * 页面由 uni-app 框架直接加载，不经过路由器导航，守卫（beforeEach 等）未执行。
	 * 调用此方法可对当前页面补执行守卫链，按守卫结果决定是否重定向。
	 *
	 * 行为：
	 * - 守卫放行：不执行任何导航，resolve 目标路由
	 * - 守卫重定向：按守卫指定的方式（默认 `relaunch`）跳转到重定向目标
	 * - 守卫中止：调用 `onAbort` 回调（若提供），并 reject `NavigationFailure`
	 *
	 * 典型用法：
	 * ```typescript
	 * // App.vue onLaunch 中
	 * router.isReady().then(() => {
	 *   router.guardRoute(undefined, {
	 *     onAbort: () => router.relaunch('/pages/index/index')
	 *   })
	 * })
	 * ```
	 *
	 * @param location - 目标路由位置，不传时默认检查当前路由
	 * @param options - 选项，可传入 onAbort 回调处理守卫中止
	 * @returns 守卫放行时 resolve 目标路由；重定向时跳转后 resolve；中止时 reject
	 */
	guardRoute(location?: RouteLocationRaw, options?: GuardRouteOptions): Promise<RouteLocation>

	/**
	 * 检查指定插件是否已注册
	 *
	 * 插件未注册时使用其功能将抛出 PLUGIN_REQUIRED 错误。
	 *
	 * @param name - 插件名称（对应 RouterPlugin.name）
	 * @returns 插件已注册时返回 true
	 */
	hasPlugin(name: string): boolean

	/**
	 * 安装路由器到 Vue 应用实例，注册全局属性和 provide
	 * @param app - Vue 应用实例
	 */
	install(app: App): void
}
