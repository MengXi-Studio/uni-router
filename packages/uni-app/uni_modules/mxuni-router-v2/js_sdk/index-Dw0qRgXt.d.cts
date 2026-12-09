import { App } from 'vue';

/**
 * 路由错误码枚举
 */
declare enum RouterErrorCode {
    /** 导航被守卫中止 */
    NAVIGATION_ABORTED = "NAVIGATION_ABORTED",
    /** 导航被取消（守卫抛出异常或重定向超限） */
    NAVIGATION_CANCELLED = "NAVIGATION_CANCELLED",
    /** 重复导航到当前位置 */
    NAVIGATION_DUPLICATED = "NAVIGATION_DUPLICATED",
    /** 未找到匹配的路由 */
    ROUTE_NOT_FOUND = "ROUTE_NOT_FOUND",
    /** uni 导航 API 调用失败 */
    NAVIGATION_API_ERROR = "NAVIGATION_API_ERROR",
    /** 使用了插件提供的功能但对应插件未注册 */
    PLUGIN_REQUIRED = "PLUGIN_REQUIRED",
    /** 路由器初始化或使用方式错误 */
    SETUP_ERROR = "SETUP_ERROR"
}

/**
 * 路由错误接口，描述路由过程中产生的错误
 */
interface RouterError {
    /** 错误码 */
    readonly code: RouterErrorCode;
    /** 错误信息 */
    readonly message: string;
}
/**
 * uni-app API 失败时的错误原因
 *
 * uni-app 导航 API（navigateTo / redirectTo 等）的 fail 回调始终传入此结构的错误对象。
 */
interface UniApiCause {
    /** 错误描述信息 */
    errMsg: string;
}
/**
 * uni-app API 调用失败的错误信息
 *
 * 包含失败的 API 名称和原始错误原因，作为 {@link NavigationFailure.cause} 传递。
 */
interface UniApiError {
    /** 调用失败的 API 名称（如 navigateTo / redirectTo） */
    readonly api: string;
    /** 原始错误原因 */
    readonly cause: UniApiCause;
}
/**
 * 导航失败接口，描述导航过程中产生的失败，包含来源和目标路由信息
 */
interface NavigationFailure extends RouterError {
    /** 目标路由 */
    readonly to: RouteLocation;
    /** 来源路由 */
    readonly from: RouteLocation;
    /**
     * 原始错误原因
     *
     * 仅当 `code` 为 `NAVIGATION_API_ERROR` 时存在，包含失败的 API 名称和原始错误信息。
     */
    readonly cause?: UniApiError;
}

/**
 * 导航守卫重定向方式
 *
 * 通过守卫返回值中的 `mode` 字段指定重定向使用的导航方式。
 * 未指定时沿用触发守卫的原始导航方式。
 */
type NavigationRedirectMode = 'push' | 'replace' | 'relaunch';
/**
 * 可控重定向结果
 *
 * 在守卫返回值模式中，返回此对象可同时指定重定向目标和重定向使用的导航方式。
 * 与 `RouteLocationRaw` 通过 `location` 字段区分（`RouteLocationPathRaw` / `RouteLocationNamedRaw`
 * 均不包含 `location` 顶层字段）。
 *
 * @example
 * ```typescript
 * router.beforeEach((to, from) => {
 *   if (to.meta.requireAuth && !isLoggedIn()) {
 *     return { location: { name: 'login' }, mode: 'replace' }
 *   }
 * })
 * ```
 */
interface NavigationRedirect {
    /** 重定向目标路由位置 */
    location: RouteLocationRaw;
    /** 重定向使用的导航方式，不指定时沿用原始导航方式 */
    mode?: NavigationRedirectMode;
}
/**
 * 导航守卫的返回值类型
 *
 * 守卫函数可通过返回值控制导航行为：
 * - `undefined` / `void` / `true` — 放行导航
 * - `false` — 中止导航（NAVIGATION_ABORTED）
 * - `string` — 重定向到路径（如 `'/login'`）
 * - `RouteLocationRaw` — 重定向到路由位置（如 `{ name: 'login' }`）
 * - `NavigationRedirect` — 重定向到路由位置并指定导航方式（如 `{ location: { name: 'login' }, mode: 'replace' }`）
 * - `Error` — 取消导航（NAVIGATION_CANCELLED）
 * - `null` — 等同于 undefined，放行导航
 */
type NavigationGuardReturn = void | undefined | boolean | RouteLocationRaw | NavigationRedirect | Error | null;
/**
 * 前置导航守卫函数类型
 *
 * 通过返回值控制导航行为，与 Vue Router 4.x 一致：
 *
 * ```typescript
 * router.beforeEach((to, from) => {
 *   if (to.meta.requireAuth && !isLoggedIn()) {
 *     return { name: 'login' }  // 重定向
 *   }
 *   // 不返回值或 return true 表示放行
 * })
 *
 * // 异步守卫
 * router.beforeEach(async (to) => {
 *   const user = await fetchUser()
 *   if (!user) return '/login'
 * })
 * ```
 *
 * @param to - 即将进入的目标路由
 * @param from - 当前导航正要离开的路由
 * @returns 返回值控制导航行为：undefined/true=放行，false=中止，RouteLocationRaw=重定向，Error=取消
 */
type NavigationGuard = (to: RouteLocation, from: RouteLocation) => NavigationGuardReturn | Promise<NavigationGuardReturn>;
/**
 * 后置导航钩子函数类型
 *
 * 在导航完成后执行，不影响导航结果。
 * 第三个参数 failure 在导航失败时传入，可用于区分成功/失败导航。
 *
 * @param to - 已进入的目标路由
 * @param from - 离开的路由
 * @param failure - 导航失败时的错误信息，成功时为空
 */
type PostNavigationGuard = (to: RouteLocation, from: RouteLocation, failure?: NavigationFailure | null) => void;
/**
 * 组件内离开守卫函数类型
 *
 * 用于 onBeforeRouteLeave 组合式 API，与 Vue Router 4.x 一致。
 * 通过返回值控制导航行为。
 *
 * @param to - 即将进入的目标路由
 * @param from - 当前正要离开的路由
 * @returns 返回值控制导航行为：undefined/true=放行，false=中止，RouteLocationRaw=重定向，Error=取消
 */
type RouteLeaveGuard = (to: RouteLocation, from: RouteLocation) => NavigationGuardReturn | Promise<NavigationGuardReturn>;
/**
 * 返回守卫的返回值类型
 *
 * 通过返回值控制"返回"行为（物理返回键 / 顶部导航栏返回 / navigateBack）：
 * - `false` — 阻止返回
 * - `true` / `undefined` — 放行返回
 *
 * 与导航守卫保持一致：`false` 表示拦截。
 */
type BackGuardReturn = boolean | void | Promise<boolean | void>;
/**
 * 返回守卫函数类型
 *
 * 用于 `router.onBeforeBack`，在返回操作触发时执行（App 端物理返回键、顶部导航栏返回按钮、
 * `uni.navigateBack`，H5 端浏览器后退按钮 / 后退手势）。支持异步（Promise），
 * 不受 uni-app `onBackPress` 同步返回限制。
 *
 * @param to - 返回目标页面（上一页）
 * @param from - 当前正要离开的页面
 * @returns `false` 阻止返回；`true` / `undefined` 放行
 */
type BackGuard = (to: RouteLocation, from: RouteLocation) => BackGuardReturn;

/**
 * 导航动画类型
 *
 * 用于 uni.navigateTo / uni.navigateBack 的 animationType 参数。
 * App 端为原生窗口动画；H5 端由本库通过 CSS 过渡实现（仅 push / back 生效）；其他平台自动忽略。
 *
 * 显示动画（navigateTo）：slide-in-right / slide-in-left / slide-in-top / slide-in-bottom / pop-in / fade-in / zoom-out / zoom-fade-out / none / auto
 * 关闭动画（navigateBack）：slide-out-right / slide-out-left / slide-out-top / slide-out-bottom / pop-out / fade-out / zoom-in / zoom-fade-in / none / auto
 *
 * @see https://en.uniapp.dcloud.io/api/router.html#animation
 */
type UniAnimationType = 'auto' | 'none' | 'slide-in-right' | 'slide-in-left' | 'slide-in-top' | 'slide-in-bottom' | 'slide-out-right' | 'slide-out-left' | 'slide-out-top' | 'slide-out-bottom' | 'fade-in' | 'fade-out' | 'zoom-out' | 'zoom-in' | 'zoom-fade-out' | 'zoom-fade-in' | 'pop-in' | 'pop-out';
/**
 * 导航动画配置
 *
 * App 端为原生窗口动画，H5 端为 CSS 过渡（仅 push / back 生效），其他平台自动忽略。
 * 优先级：push/replace 调用时传入 > meta.animation > uni 默认值
 */
interface NavigationAnimation {
    /** 窗口动画类型 */
    type: UniAnimationType;
    /** 动画持续时间（ms），默认 300 */
    duration?: number;
}
/**
 * 查询参数值类型（输入时支持 string / number / boolean，内部统一转为 string）
 */
type QueryValue = string | number | boolean;
/**
 * 页面参数值类型（JSON 可序列化数据）
 *
 * 与 vue-router 的 `RouteParamValue`（仅 `string`，因进 URL）不同：
 * mxuni-router 的 params 不进 URL，而是通过内存 / storage 传递，
 * 因此值类型支持原始类型 + 对象 + 数组，以满足页面间传递复杂数据的需求。
 *
 * 对象分支使用 `object` 而非递归 `ParamObject`，以兼容 `interface` 定义的对象类型
 * （它们没有索引签名，无法赋值给 `{ [key: string]: ... }`）。
 * `undefined` 分支用于兼容含可选属性的对象（`JSON.stringify` 会自动忽略 `undefined` 属性）。
 */
type ParamValue = string | number | boolean | null | undefined | ParamValue[] | object;
/**
 * 页面参数输入类型
 *
 * 用于 `router.push` / `router.replace` / `router.relaunch` 的 `params` 字段输入。
 *
 * 使用 `object` 而非 `Record<string, ParamValue>` 的原因：
 * TypeScript 严格模式下，`interface` 定义的对象类型没有显式索引签名，
 * 无法赋值给带索引签名的类型（包括 `Record<string, T>`），
 * 会导致 `const params: MyInterface = {...}; router.push({ params })` 类型报错。
 * 使用 `object` 可通过结构子类型兼容任意 `interface` 对象，运行时由 `ParamsManager` 校验 JSON 可序列化性。
 *
 * 注：vue-router 的 `RouteParamsRawGeneric` 采用 `Record<string, ...>` 是因为其值类型仅含原始类型
 * （`string | number | null | undefined`），原始类型属性的 `interface` 对象可通过结构子类型兼容 `Record`；
 * 而 mxuni-router 的 `ParamValue` 包含 `object` / `ParamValue[]` 分支（支持复杂数据传递），
 * 此场景下 `Record<string, ParamValue>` 不再兼容 `interface` 对象，必须使用 `object`。
 */
type ParamsInput = object;
/**
 * 页面参数对象类型（读取侧）
 *
 * 用于 `route.params` 的读取类型，提供索引签名访问。
 * 输入侧（如 `router.push` 的 `params`）使用 `ParamsInput`（`object`）以兼容 `interface` 对象，
 * 内部通过 `as ParamObject` 断言后存储，目标页面读取时为 `Readonly<ParamObject>`。
 */
type ParamObject = Record<string, ParamValue>;
/**
 * 路由名称映射表
 *
 * 用于为路由名称和路径提供 TypeScript 类型提示。
 * 通过模块增强（module augmentation）填充具体路由信息，
 * 即可让 name 和 path 字段获得自动补全和类型检查。
 *
 * @example
 * ```ts
 * // 在生成的类型文件中增强
 * declare module '@meng-xi/uni-router' {
 *   interface RouteNameMap {
 *     pagesIndexIndex: { path: '/pages/index/index'; meta: { title: string; isTab: true } }
 *     pagesDetailDetail: { path: '/pages/detail/detail'; meta: { title: string } }
 *   }
 * }
 * ```
 */
interface RouteNameMap {
}
/**
 * 路由名称类型（从 RouteNameMap 推导，未增强时回退为 string）
 */
type RouteName = keyof RouteNameMap extends never ? string : keyof RouteNameMap;
/**
 * 路由路径类型（从 RouteNameMap 推导，未增强时回退为 string）
 */
type RoutePath = keyof RouteNameMap extends never ? string : RouteNameMap[keyof RouteNameMap]['path'];
/**
 * 路由元信息，用于描述路由的附加属性
 */
interface RouteMeta {
    /** 页面标题 */
    title?: string;
    /** 是否为 TabBar 页面 */
    isTab?: boolean;
    /** 是否需要登录认证 */
    requireAuth?: boolean;
    /** 默认导航动画（App 端原生 / H5 端 CSS 过渡），可被 push/replace 时的 animation 参数覆盖 */
    animation?: NavigationAnimation;
    /** 自定义扩展字段 */
    [key: string]: any;
}
/**
 * 路由配置项，对应 pages.json 中的页面声明
 */
interface RouteConfig {
    /** 页面路径，需与 pages.json 中的路径一致 */
    path: string;
    /** 路由名称，用于命名路由导航 */
    name?: string;
    /** 路由元信息 */
    meta?: RouteMeta;
    /** 路由独享守卫，进入该路由时触发 */
    beforeEnter?: NavigationGuard | NavigationGuard[];
}
/**
 * 解析后的路由位置信息
 */
interface RouteLocation {
    /** 规范化后的路径 */
    path: string;
    /** 路由名称 */
    name?: string;
    /** 路由元信息 */
    meta: RouteMeta;
    /** 查询参数 */
    query: Record<string, string>;
    /** 页面参数（从内存或 storage 中读取，只读） */
    params: Readonly<ParamObject>;
    /** 完整路径（含查询参数） */
    fullPath: string;
    /**
     * 是否为状态同步（非完整导航）
     *
     * 当路由状态通过 syncRoute() / syncCurrentRoute() 从页面栈同步时设为 true。
     * 状态同步不是一次完整的导航（未经过前置守卫），afterEach 不会触发。
     * 正常导航完成时此字段为 undefined 或 false。
     *
     * @internal 内部标记，不应在应用代码中依赖此字段
     */
    _synced?: boolean;
    /**
     * 将查询参数解析为整数
     *
     * @param key - 查询参数键名
     * @param defaultValue - 参数不存在或解析失败时的默认值
     * @returns 解析后的整数值，参数不存在或解析失败时返回 defaultValue（未提供则为 undefined）
     */
    queryInt(key: string, defaultValue?: number): number | undefined;
    /**
     * 将查询参数解析为数值（支持浮点数）
     *
     * @param key - 查询参数键名
     * @param defaultValue - 参数不存在或解析失败时的默认值
     * @returns 解析后的数值，参数不存在或解析失败时返回 defaultValue（未提供则为 undefined）
     */
    queryNumber(key: string, defaultValue?: number): number | undefined;
    /**
     * 将查询参数解析为布尔值
     *
     * - `'true'` / `'1'` → `true`
     * - `'false'` / `'0'` → `false`
     * - 其他值 → 返回 defaultValue（未提供则为 undefined）
     *
     * @param key - 查询参数键名
     * @param defaultValue - 参数不存在或无法识别时的默认值
     * @returns 解析后的布尔值，参数不存在或无法识别时返回 defaultValue（未提供则为 undefined）
     */
    queryBool(key: string, defaultValue?: boolean): boolean | undefined;
}
/**
 * 页面间通信事件通道
 *
 * 用于 uni.navigateTo 的 events 参数和 success 回调中的 eventChannel，
 * 实现页面间双向通信。
 *
 * @see https://uniapp.dcloud.net.cn/api/router.html#navigateto
 */
interface EventChannel {
    /** 监听事件 */
    on(event: string, callback: (...args: any[]) => void): EventChannel;
    /** 监听事件（仅触发一次） */
    once(event: string, callback: (...args: any[]) => void): EventChannel;
    /** 取消监听事件 */
    off(event: string, callback?: (...args: any[]) => void): EventChannel;
    /** 触发事件 */
    emit(event: string, ...args: any[]): EventChannel;
}
/**
 * 页面间通信事件监听器
 *
 * 键为事件名称，值为事件处理函数。用于 uni.navigateTo 的 events 参数，
 * 监听目标页面通过 eventChannel.emit 发送的事件。
 */
type EventListeners = Record<string, (...args: any[]) => void>;
/**
 * 导航结果
 *
 * push 导航完成后的返回值，包含目标路由位置和可选的页面间通信通道。
 * 继承 RouteLocation，因此可以直接作为 RouteLocation 使用。
 *
 * eventChannel 仅在 push（对应 uni.navigateTo）时可用，
 * 其他导航方式（replace / relaunch / back）不支持 EventChannel。
 */
interface NavigationResult extends RouteLocation {
    /**
     * 页面间通信事件通道（仅 push 时可用）
     *
     * 通过此通道可以向目标页面发送事件，目标页面通过 getOpenerEventChannel() 接收。
     * 仅对应 uni.navigateTo 的导航结果，其他导航方式此字段为 undefined。
     */
    eventChannel?: EventChannel;
}
/**
 * 基于路径的原始路由位置
 *
 * 核心类型仅包含 path 和 query。
 * 插件扩展字段（params、persistent、animation、events）通过插件机制启用，
 * 类型始终声明在此以提供完整的类型提示（运行时行为由插件控制）。
 */
interface RouteLocationPathRaw {
    /** 目标路径 */
    path: RoutePath;
    /** 查询参数，值支持 string / number / boolean，内部自动序列化为字符串 */
    query?: Record<string, QueryValue>;
    /** 页面参数，支持复杂数据（仅 JSON 可序列化值），接受 `interface` 对象（需 ParamsPlugin） */
    params?: ParamsInput;
    /** 页面参数是否持久化到 storage（默认 false，仅内存存储）（需 ParamsPlugin） */
    persistent?: boolean;
    /** 导航动画（App 端原生 / H5 端 CSS 过渡），覆盖 meta.animation（需 AnimationPlugin） */
    animation?: NavigationAnimation;
    /**
     * 页面间通信事件监听器（仅 push 时生效）（需 ChannelPlugin）
     *
     * 对应 uni.navigateTo 的 events 参数，用于监听目标页面通过 eventChannel.emit 发送的事件。
     * 其他导航方式（replace / relaunch）不支持 events，传入时将被忽略。
     */
    events?: EventListeners;
}
/**
 * 基于名称的原始路由位置
 *
 * 核心类型仅包含 name 和 query。
 * 插件扩展字段（params、persistent、animation、events）通过插件机制启用，
 * 类型始终声明在此以提供完整的类型提示（运行时行为由插件控制）。
 */
interface RouteLocationNamedRaw {
    /** 目标路由名称 */
    name: RouteName;
    /** 查询参数，值支持 string / number / boolean，内部自动序列化为字符串 */
    query?: Record<string, QueryValue>;
    /** 页面参数，支持复杂数据（仅 JSON 可序列化值），接受 `interface` 对象（需 ParamsPlugin） */
    params?: ParamsInput;
    /** 页面参数是否持久化到 storage（默认 false，仅内存存储）（需 ParamsPlugin） */
    persistent?: boolean;
    /** 导航动画（App 端原生 / H5 端 CSS 过渡），覆盖 meta.animation（需 AnimationPlugin） */
    animation?: NavigationAnimation;
    /**
     * 页面间通信事件监听器（仅 push 时生效）（需 ChannelPlugin）
     *
     * 对应 uni.navigateTo 的 events 参数，用于监听目标页面通过 eventChannel.emit 发送的事件。
     * 其他导航方式（replace / relaunch）不支持 events，传入时将被忽略。
     */
    events?: EventListeners;
}
/**
 * 原始路由位置，支持路径字符串、路径对象或命名对象
 */
type RouteLocationRaw = string | RouteLocationPathRaw | RouteLocationNamedRaw;

/**
 * uni 导航 API 的统一选项
 */
interface UniNavigationOptions {
    /** 目标页面路径 */
    path: string;
    /** 路由元信息 */
    meta: RouteMeta;
    /** 查询参数 */
    query?: Record<string, string>;
    /** 导航动画（App 端由 animationType 原生处理，H5 端通过 CSS 过渡实现），覆盖 meta.animation */
    animation?: NavigationAnimation;
    /**
     * 页面间通信事件监听器（仅 push 时生效）
     *
     * 对应 uni.navigateTo 的 events 参数，用于监听目标页面通过 eventChannel.emit 发送的事件。
     * 其他导航方式不支持 events，传入时将被忽略。
     */
    events?: EventListeners;
}

/**
 * Params 存储管理器接口
 */
interface ParamsManager {
    /** 存储 params，返回生成的 key */
    set(params: ParamObject, persistent?: boolean): string;
    /** 根据 key 读取 params（惰性清理：页面已不在栈中则返回 undefined 并删除） */
    get(key: string): ParamObject | undefined;
    /** 根据 key 读取 params（不做惰性清理，用于导航解析阶段目标页面尚未入栈的场景） */
    peek(key: string): ParamObject | undefined;
    /** 删除指定 key 的 params */
    remove(key: string): void;
    /** 清理所有无效 params（页面已不在栈中的） */
    cleanupStale(): void;
    /** 清理所有 params（路由器初始化时调用） */
    cleanupAll(): void;
    /** 设置全局默认持久化策略 */
    setDefaultPersistent(persistent: boolean): void;
}

/**
 * 导航准备上下文
 *
 * 在 uni API 调用前，插件通过此上下文修改导航 URL query 和选项。
 */
interface NavigationPrepareContext {
    /** 目标路由 */
    to: RouteLocation;
    /** 来源路由 */
    from: RouteLocation;
    /** 导航模式 */
    mode: 'push' | 'replace' | 'relaunch' | 'back';
    /** 插件间共享数据，由 onAfterResolve 阶段填充 */
    pluginData: Record<string, any>;
    /** 实际导航 URL 的 query（可变：插件添加内部 key） */
    query: Record<string, string>;
    /** uni 导航选项（可变：插件修改） */
    options: UniNavigationOptions;
}
/**
 * 导航完成上下文
 *
 * 在 uni API 调用成功后，插件通过此上下文扩展 NavigationResult。
 */
interface NavigationCompleteContext {
    /** 目标路由 */
    to: RouteLocation;
    /** 导航模式 */
    mode: 'push' | 'replace' | 'relaunch' | 'back';
    /** 插件间共享数据 */
    pluginData: Record<string, any>;
    /** 原生 eventChannel（仅 push 模式可用） */
    nativeEventChannel?: EventChannel;
    /** 导航结果（可变：插件扩展） */
    result: Record<string, any>;
}
/**
 * 插件上下文
 *
 * 路由器暴露给插件的 hook 注册接口，插件通过此接口注册各种钩子。
 */
interface PluginContext {
    /**
     * 在 matcher.resolve() 前增强原始路由位置
     *
     * 例如：注入 __params_key、__nav_id 到 query 中
     */
    onEnrichLocation(hook: (location: RouteLocationRaw) => RouteLocationRaw): void;
    /**
     * resolve 之后、守卫之前，从增强后的路由位置中提取插件数据
     *
     * 因为 matcher.resolve 会丢弃内部 key，插件需在此阶段提取数据存入 pluginData
     */
    onAfterResolve(hook: (enrichedLocation: RouteLocationRaw, pluginData: Record<string, any>) => void): void;
    /**
     * uni API 调用前，修改导航 URL query 和选项
     *
     * 插件可将内部 key 拼回 query，或修改 navOptions
     */
    onPrepareNavigation(hook: (ctx: NavigationPrepareContext) => void): void;
    /**
     * uni API 调用成功后，扩展 NavigationResult
     *
     * 例如：ChannelPlugin 用内部通道替代原生 eventChannel
     */
    onCompleteNavigation(hook: (ctx: NavigationCompleteContext) => void): void;
    /**
     * 导航中止或失败时，执行清理操作
     *
     * 例如：destroyChannel
     */
    onNavigationAbort(hook: (pluginData: Record<string, any>) => void): void;
    /**
     * syncCurrentRoute 期间，从 URL query 中提取插件数据
     *
     * 例如：从 query 中提取 __params_key 重建 params
     */
    onRouteSync(hook: (query: Record<string, string>, params: Record<string, any>) => void): void;
    /**
     * router.install() 被调用时触发
     *
     * 插件可在此注册 app 级别的清理逻辑
     */
    onAppInstall(hook: (app: App) => void): void;
    /** 当前路由位置（只读） */
    readonly currentRoute: RouteLocation;
    /** 解析路由位置为完整的 RouteLocation 对象 */
    resolve(location: RouteLocationRaw): RouteLocation;
    /** 路由器实例引用（仅特定插件需要，如 InterceptorPlugin） */
    readonly router: Router;
    /** 核心 ParamsManager 实例（供 ParamsPlugin 共享使用） */
    readonly paramsManager: ParamsManager;
    /**
     * 检查指定插件是否已注册
     *
     * @param name - 插件名称
     * @returns 已注册时返回 true
     */
    hasPlugin(name: string): boolean;
}
/**
 * 路由器插件接口（Swiper.js 风格）
 *
 * 每个插件通过 install 方法注册 hook 到 PluginContext，
 * 路由器在导航流程的各个阶段依次调用已注册的 hook。
 */
interface RouterPlugin {
    /** 插件名称 */
    name: string;
    /**
     * 安装插件
     *
     * @param context - 插件上下文，用于注册 hook
     * @param options - 路由器初始化选项（插件可读取自己的选项）
     */
    install(context: PluginContext, options: RouterOptions): void;
}

/**
 * 路由错误处理回调
 * @param error - 错误对象
 * @param to - 目标路由
 * @param from - 来源路由
 */
type RouterOnError = (error: RouterError, to: RouteLocation, from: RouteLocation) => void;
/**
 * guardRoute 方法的选项
 */
interface GuardRouteOptions {
    /**
     * 守卫中止时的回调
     *
     * 冷启动场景下页面已加载，无法真正"阻止进入"。
     * 当守卫 `return false` 中止时，将调用此回调并传入 `NavigationFailure` 对象。
     * 用户可在此回调中执行 `router.relaunch()` 等操作跳转到安全页面。
     *
     * @param failure - 导航失败对象
     */
    onAbort?: (failure: NavigationFailure) => void;
}
/**
 * App 平台侧滑返回手势配置值
 *
 * 对应 plus.webview 的 popGesture 取值：
 * - `'none'`：禁用侧滑返回（返回操作走守卫链，onBackPress 可拦截）
 * - `'close'`：开启原生侧滑返回（保留原生手势体验，但侧滑不经过守卫）
 */
type SideSlipGesture = 'none' | 'close';
/**
 * App 平台专属路由配置
 */
interface AppRouterOptions {
    /**
     * 动态设置 iOS 侧滑返回手势
     *
     * 在页面 onShow 时调用，返回 'none' 禁用手势（使侧滑返回走守卫链），
     * 返回 'close' 开启原生手势。可按目标路由（to）决定是否拦截。
     */
    setSideSlipGesture?: (to: RouteLocation) => SideSlipGesture;
}
/**
 * 路由器初始化选项
 *
 * 核心选项包含 routes、strict、guardTimeout、readyTimeout 和 plugins。
 * 插件扩展选项（paramsPersistent、useUniEventChannel、interceptUniApi）
 * 通过插件机制启用，类型始终声明在此以提供完整的类型提示（运行时行为由插件控制）。
 */
interface RouterOptions {
    /** 路由配置列表，需与 pages.json 中的页面声明保持一致 */
    routes: RouteConfig[];
    /** 是否启用严格模式，启用后未匹配的命名路由将抛出异常 */
    strict?: boolean;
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
    guardTimeout?: number;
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
    readyTimeout?: number;
    /**
     * 路由器插件列表
     *
     * 插件按数组顺序依次安装，注册 hook 到路由器的导航流程中。
     * 核心仅提供基础导航能力，所有扩展功能（params、animation、channel、interceptor）
     * 均通过插件提供，用户需显式引入并注册。
     */
    plugins?: RouterPlugin[];
    /**
     * 页面参数持久化默认值（需 ParamsPlugin）
     *
     * 设为 true 时，所有 params 默认通过 uni.setStorageSync 持久化存储，
     * H5 刷新后仍可读取。单次导航可通过 persistent 选项覆盖此默认值。
     *
     * @default false
     */
    paramsPersistent?: boolean;
    /**
     * 是否使用内置通信管理器替代 uni.navigateTo 的原生 EventChannel（需 ChannelPlugin）
     *
     * - false（默认）：push 使用 uni.navigateTo 原生 EventChannel，其他导航方式不支持页面通信
     * - true：所有导航方式（push/replace/relaunch/back）都使用内置通信管理器
     *
     * @default false
     */
    useUniEventChannel?: boolean;
    /**
     * 是否拦截 uni 原生导航 API（需 InterceptorPlugin）
     *
     * 启用后，直接调用 uni.navigateTo 等方法将被拦截并转由路由器处理，
     * 确保路由守卫（beforeEach / beforeResolve / afterEach）始终生效。
     *
     * @default false
     */
    interceptUniApi?: boolean;
    /**
     * App 平台专属配置（侧滑返回手势等）
     */
    app?: AppRouterOptions;
}
/**
 * 路由器实例接口，提供路由导航、守卫注册和状态查询能力
 */
interface Router {
    /** 当前路由位置（只读） */
    readonly currentRoute: RouteLocation;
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
    push(location: RouteLocationRaw): Promise<NavigationResult>;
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
    replace(location: RouteLocationRaw): Promise<NavigationResult>;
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
    relaunch(location: RouteLocationRaw): Promise<NavigationResult>;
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
    back(delta?: number, options?: Record<string, any>): Promise<RouteLocation>;
    /**
     * 注册全局前置守卫，在每次导航前执行
     * @param guard - 前置守卫函数
     * @returns 用于移除此守卫的函数
     */
    beforeEach(guard: NavigationGuard): () => void;
    /**
     * 注册全局解析守卫，在所有前置守卫和路由独享守卫完成后执行
     * @param guard - 解析守卫函数
     * @returns 用于移除此守卫的函数
     */
    beforeResolve(guard: NavigationGuard): () => void;
    /**
     * 注册全局后置钩子，在导航完成后执行
     * @param guard - 后置钩子函数
     * @returns 用于移除此钩子的函数
     */
    afterEach(guard: PostNavigationGuard): () => void;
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
    onBeforeBack(guard: BackGuard): () => void;
    /**
     * 获取所有已注册的路由配置列表
     * @returns 路由配置数组的浅拷贝
     */
    getRoutes(): RouteConfig[];
    /**
     * 检查是否存在指定名称的路由
     * @param name - 路由名称
     * @returns 存在时返回 true
     */
    hasRoute(name: string): boolean;
    /**
     * 解析路由位置为完整的 RouteLocation 对象，不执行导航
     * @param location - 原始路由位置
     * @returns 解析后的路由位置
     * @throws {RouterError} 严格模式下未找到路由时抛出
     */
    resolve(location: RouteLocationRaw): RouteLocation;
    /**
     * 等待路由器初始化完成
     * @returns 路由器就绪后 resolve 的 Promise
     */
    isReady(): Promise<void>;
    /**
     * 注册路由变化监听器
     *
     * 当路由状态发生变化时（包括导航完成和状态同步），监听器将被调用。
     * 与 afterEach 不同，此方法用于订阅路由状态变化，不参与导航流程控制。
     *
     * @param listener - 路由变化回调函数
     * @returns 用于移除此监听器的函数
     */
    onRouteChange(listener: (to: RouteLocation, from: RouteLocation) => void): () => void;
    /**
     * 注册路由错误处理回调
     * @param handler - 错误处理函数
     * @returns 用于移除此处理器的函数
     */
    onError(handler: RouterOnError): () => void;
    /**
     * 同步路由状态与实际页面栈
     *
     * 当页面通过浏览器后退、物理返回键等非路由器方式切换时，
     * 路由器的 currentRoute 可能与实际页面不同步。
     * 调用此方法将从 uni-app 页面栈中读取当前页面信息并更新路由状态。
     *
     * 建议在每个页面的 onShow 生命周期中调用此方法。
     */
    syncRoute(): void;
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
    guardRoute(location?: RouteLocationRaw, options?: GuardRouteOptions): Promise<RouteLocation>;
    /**
     * 检查指定插件是否已注册
     *
     * 插件未注册时使用其功能将抛出 PLUGIN_REQUIRED 错误。
     *
     * @param name - 插件名称（对应 RouterPlugin.name）
     * @returns 插件已注册时返回 true
     */
    hasPlugin(name: string): boolean;
    /**
     * 安装路由器到 Vue 应用实例，注册全局属性和 provide
     * @param app - Vue 应用实例
     */
    install(app: App): void;
}

/**
 * ParamsPlugin - 页面参数管理插件
 *
 * 提供 params 传递和存储能力：
 * - 将页面参数存入 ParamsManager，通过 URL query 中的 __params_key 关联
 * - 支持内存存储和 storage 持久化两种模式
 * - syncCurrentRoute 时从 URL 中提取 __params_key 重建 params
 */
declare const ParamsPlugin: RouterPlugin;

/**
 * AnimationPlugin - 导航动画插件
 *
 * 提供导航动画配置能力：
 * - 从路由位置中提取 animation 参数（resolve() 会丢弃该字段，故需在解析前提取）
 * - 在 prepareNavigation 阶段将动画设置到 navOptions
 * - 通过模块增强为 back() 的 options 添加 animation 字段
 */
declare const AnimationPlugin: RouterPlugin;

/**
 * ChannelPlugin - 页面间通信通道插件
 *
 * 提供页面间通信能力：
 * - useUniEventChannel: true 时，所有导航方式都支持页面通信
 * - 基于 uni.$emit/$on 全局事件总线实现
 * - 每次导航生成唯一 navId 隔离事件通道
 * - 目标页面通过 usePageChannel() 获取通道
 */
declare const ChannelPlugin: RouterPlugin;
/**
 * 获取当前页面的通信通道
 *
 * 必须在 Vue 组件的 setup() 函数中调用。
 * 内部自动读取 `route.params.__navId`：
 * - 有 navId 时返回与导航方共享的 EventChannel 实例（基于 uni.$emit/$on）
 * - 无 navId 时返回 no-op channel，避免调用方需判空
 *
 * 页面卸载时自动销毁通道，清理所有事件监听器，防止内存泄漏。
 *
 * 仅在 `createRouter({ useUniEventChannel: true })` 时有效。
 * 默认模式下（useUniEventChannel: false）始终返回 no-op channel。
 *
 * @returns 事件通道实例
 * @throws {RouterError} 在 setup 外调用或未安装路由器时抛出 SETUP_ERROR
 *
 * @example
 * ```ts
 * import { usePageChannel } from '@meng-xi/uni-router'
 *
 * const channel = usePageChannel()
 *
 * // 监听导航方发送的事件
 * channel.on('data', (payload) => {
 *   console.log('received:', payload)
 * })
 *
 * // 向导航方发送事件
 * channel.emit('ready', { status: 'ok' })
 * ```
 */
declare function usePageChannel(): EventChannel;

/**
 * InterceptorPlugin - uni API 拦截器插件
 *
 * 提供拦截 uni 原生导航 API 的能力：
 * - 拦截 navigateTo、redirectTo、switchTab、navigateBack
 * - 将外部直接调用重定向到路由器实例，确保路由守卫始终生效
 * - 通过模块增强为 RouterOptions 添加 interceptUniApi 选项
 */
declare const InterceptorPlugin: RouterPlugin;

export { AnimationPlugin as A, type BackGuard as B, ChannelPlugin as C, type RoutePath as D, type EventChannel as E, type RouterOnError as F, type GuardRouteOptions as G, type RouterPlugin as H, InterceptorPlugin as I, type UniAnimationType as J, usePageChannel as K, type NavigationResult as N, type ParamObject as P, type QueryValue as Q, type RouteLocationRaw as R, type SideSlipGesture as S, type UniApiError as U, type RouteLocation as a, type RouterOptions as b, type Router as c, type RouteLeaveGuard as d, RouterErrorCode as e, type UniApiCause as f, type AppRouterOptions as g, type BackGuardReturn as h, type EventListeners as i, type NavigationAnimation as j, type NavigationCompleteContext as k, type NavigationGuard as l, type NavigationPrepareContext as m, type NavigationRedirect as n, type NavigationRedirectMode as o, type ParamValue as p, type ParamsInput as q, ParamsPlugin as r, type PluginContext as s, type PostNavigationGuard as t, type RouteConfig as u, type RouteLocationNamedRaw as v, type RouteLocationPathRaw as w, type RouteMeta as x, type RouteName as y, type RouteNameMap as z };
