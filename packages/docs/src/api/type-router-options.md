# RouterOptions

路由器初始化选项，传递给 [`createRouter()`](./create-router)。

## 类型定义

```ts
interface RouterOptions {
  routes: RouteConfig[]
  strict?: boolean
  plugins?: RouterPlugin[]
  interceptUniApi?: boolean
  guardTimeout?: number
  readyTimeout?: number
  paramsPersistent?: boolean
  useUniEventChannel?: boolean
  app?: AppRouterOptions
}
```

## 属性详解

### routes

- **类型**: `RouteConfig[]`
- **必填**: 是
- **说明**: 路由配置列表，需与 `pages.json` 中的页面声明保持一致

::: warning 必须与 pages.json 一致
uni-app 的页面由 `pages.json` 静态声明，Uni Router 不会自动注册页面。`routes` 中的 `path` 必须能在 `pages.json` 中找到对应声明，否则导航会失败。

建议使用 [`@meng-xi/vite-plugin`](../guide/auto-generate) 自动生成路由配置，避免手动维护不一致。
:::

```ts
const routes: RouteConfig[] = [
  { path: 'pages/index/index', name: 'home', meta: { title: '首页', isTab: true } },
  { path: 'pages/about/about', name: 'about', meta: { title: '关于' } }
]

const router = createRouter({ routes })
```

### strict

- **类型**: `boolean`
- **默认值**: `true`
- **说明**: 是否启用严格模式
  - `true`：未匹配的命名路由将抛出 `ROUTE_NOT_FOUND` 错误
  - `false`：未匹配的命名路由仅输出警告，并使用名称作为路径回退

```ts
// 严格模式（推荐生产环境）
const router = createRouter({ routes, strict: true })

// 宽松模式（迁移阶段或原型开发）
const router = createRouter({ routes, strict: false })
```

::: tip 何时关闭严格模式
- 迁移阶段：逐步迁移到命名路由，未迁移的部分回退为路径
- 快速原型：不关心路由配置完整性
- 生产环境建议保持 `true`，尽早发现配置错误
:::

### plugins

- **类型**: `RouterPlugin[]`
- **默认值**: `undefined`

路由器插件列表。插件按数组顺序依次安装，注册 hook 到路由器的导航流程中。核心仅提供基础导航能力，所有扩展功能（params、animation、channel、interceptor）均通过插件提供，用户需显式引入并注册。

```ts
import { createRouter, ParamsPlugin, InterceptorPlugin } from '@meng-xi/uni-router'

const router = createRouter({
  routes: [...],
  plugins: [ParamsPlugin, InterceptorPlugin]
})
```

详见[插件系统](../guide/plugins)和[RouterPlugin 类型](./type-router-plugin)。

### interceptUniApi

- **类型**: `boolean`
- **默认值**: `false`
- **说明**: 是否拦截 uni 原生导航 API（`navigateTo` / `redirectTo` / `switchTab` / `reLaunch` / `navigateBack`）

启用后直接调用 `uni.navigateTo()` 等方法将被拦截并转由路由器处理，从而执行路由守卫（`beforeEach` / `beforeResolve` / `afterEach`）（H5 的 `switchTab` 例外，见下方副作用）。

```ts
import { InterceptorPlugin } from '@meng-xi/uni-router'

const router = createRouter({
  routes,
  plugins: [InterceptorPlugin],
  interceptUniApi: true // 拦截原生 API
})
```

::: warning 启用后的副作用
1. 直接调用 `uni.navigateTo()` 等方法的 `success` / `fail` 回调将不会被触发（原始调用被阻止后转由路由器执行）
2. H5 平台 TabBar 点击会触发 `uni.switchTab`，已做特殊处理：放行原始调用并在 `success` 中同步路由状态。**该路径不执行 `beforeEach` / `beforeResolve`，TabBar 页的权限校验需在页面 `onShow` 或 `afterEach` 中处理**
3. 建议统一使用 `router.push()` / `router.replace()` / `router.back()` 进行导航
:::

::: tip 何时启用
- 需要非 TabBar 页面的外部导航也经过守卫（如权限控制）
- 迁移阶段，逐步替换原生 API 调用
- 第三方库直接调用 `uni.navigateTo` 时需要守卫生效
:::

详见[拦截器机制](../guide/interceptor)。

需要注册 `InterceptorPlugin` 才生效。若设置了此选项但未注册插件，路由器会输出警告。

### guardTimeout

- **类型**: `number`
- **默认值**: `10000`（10 秒）
- **说明**: 守卫超时时间（毫秒）。当守卫函数在此时间内既未返回也未抛出异常时，将输出警告并自动中止导航以防止永久挂起

```ts
const router = createRouter({
  routes: [...],
  guardTimeout: 30000 // 守卫中异步请求较慢时调大超时
})
```

::: tip 调整建议
| 场景 | 建议值 |
| --- | --- |
| 纯同步守卫 | `10000`（默认） |
| 守卫含网络请求 | `30000`（30 秒） |
| 守卫含大文件读取 | `60000`（60 秒） |
| 禁用超时保护 | `0`（不推荐） |

设为 `0` 可禁用超时保护，但可能导致导航永久挂起，不推荐。
:::

### readyTimeout

- **类型**: `number`
- **默认值**: `0`（永不超时）
- **说明**: 路由器就绪超时时间（毫秒）。计时从**首次调用 `router.isReady()`** 开始，在此时间内未能就绪则 reject，防止初始化异常时 Promise 永久挂起

```ts
const router = createRouter({
  routes: [...],
  readyTimeout: 5000 // 5 秒内未就绪则 reject isReady() Promise
})
```

::: tip 何时配置 readyTimeout
- 测试环境：设置较短超时（如 5000ms），快速发现初始化问题
- 生产环境：可保持默认 `0`（永不超时），或设置较大值（如 30000ms）作为兜底
- 路由器初始化异常时，`isReady()` 会永久挂起，设置超时可避免此问题
:::

### paramsPersistent

- **类型**: `boolean`
- **默认值**: `false`
- **说明**: 页面参数持久化默认值
  - `true`：所有 `params` 默认通过 `uni.setStorageSync` 持久化存储，H5 刷新后仍可读取
  - `false`：`params` 仅存储在内存中，页面关闭后数据丢失
  - 单次导航可通过 `persistent` 选项覆盖此默认值

```ts
import { ParamsPlugin } from '@meng-xi/uni-router'

// 全局默认持久化
const router = createRouter({
  routes: [...],
  plugins: [ParamsPlugin],
  paramsPersistent: true
})

// 单次导航覆盖（不持久化）
await router.push({
  path: '/detail',
  params: { id: 123 },
  persistent: false
})

// 单次导航覆盖（持久化）
await router.push({
  path: '/detail',
  params: { id: 123 },
  persistent: true
})
```

::: warning 持久化的代价
持久化会写入 storage，频繁使用大对象会增加存储开销。建议：
- 仅在需要 H5 刷新后恢复数据的场景启用
- 大对象优先使用内存模式（`persistent: false`）
- 失效的持久化 params 会在页面切走后的状态同步中由清理机制回收
:::

需要注册 `ParamsPlugin` 才生效。若设置了此选项但未注册插件，路由器会输出警告。

### useUniEventChannel

- **类型**: `boolean`
- **默认值**: `false`
- **说明**: 是否使用内置通信管理器替代 uni.navigateTo 的原生 EventChannel。需要注册 `ChannelPlugin` 才生效。若设置了此选项但未注册插件，路由器会输出警告。
  - `false`（默认）：push 使用 uni.navigateTo 原生 EventChannel，其他导航方式不支持页面通信（push 到 TabBar 页面时同样为 `undefined`）
  - `true`：`push` / `replace` / `relaunch` 都返回内置通信管理器；`back()` 返回 `RouteLocation`，不创建也不返回通道

内置通信管理器基于 `uni.$emit` / `uni.$on` / `uni.$off` 全局事件总线实现：
- 每次导航生成唯一 `navigationId` 隔离事件通道，避免全局事件冲突
- 目标页面通过 [`usePageChannel()`](./use-page-channel) 获取通道
- 粘性事件缓存：`emit` 总是缓存事件参数，`on` / `once` 注册时异步触发，解决导航方 `emit` 早于目标页面 `setup` 注册监听器的时序问题
- `__nav_id` 通过导航 URL query 传递，H5 刷新后地址栏保留该 query，可据此重建通道；通道实例本身保存在内存中
- 页面卸载时自动清理监听器，防止内存泄漏

```ts
import { ChannelPlugin, ParamsPlugin } from '@meng-xi/uni-router'

const router = createRouter({
  routes,
  plugins: [ChannelPlugin, ParamsPlugin],
  useUniEventChannel: true // push / replace / relaunch 支持页面通信
})

// replace / relaunch 现在也返回 eventChannel
const { eventChannel } = await router.replace({ name: 'detail', params: { id: 123 } })
eventChannel.emit('init', { source: 'replace' })
```

::: tip 何时启用
- 需要 `replace` / `relaunch` 后与目标页面双向通信
- 希望统一通信机制，避免原生 EventChannel 的时序问题（emit 早于监听注册导致事件丢失）
- 需要 H5 刷新后恢复通信通道
:::

::: warning 与原生 EventChannel 的差异
- 启用后 `push` 不再使用 `uni.navigateTo` 的原生 EventChannel，改用内置通道
- 目标页面需使用 `usePageChannel()` 而非 `getCurrentPages()[last].getOpenerEventChannel()`
- `events` 选项仍可用，但通过内置通道转发
:::

详见[页面间通信](../guide/navigation#特殊用法-页面间通信)与[`usePageChannel()`](./use-page-channel)。

### app

- **类型**: `AppRouterOptions`
- **默认值**: `undefined`
- **说明**: App 平台专属配置，目前用于控制 iOS 侧滑返回手势

```ts
interface AppRouterOptions {
  setSideSlipGesture?: (to: RouteLocation) => SideSlipGesture
}
```

#### setSideSlipGesture

- **类型**: `(to: RouteLocation) => 'none' | 'close'`
- **说明**: 按当前页面动态设置 iOS 侧滑返回手势，在页面 `onShow` 时调用

iOS 边缘滑动返回**默认绕过守卫链**（`onBeforeBack` 等守卫不执行）。通过此回调可按目标路由决定是否禁用侧滑：

- `'none'`：禁用 iOS 侧滑返回（返回操作走守卫链，`onBeforeBack` 生效）
- `'close'`：开启原生侧滑返回（保留原生手势，侧滑绕过守卫）

```ts
const router = createRouter({
  routes,
  app: {
    setSideSlipGesture(to) {
      // 需要拦截的页面禁用侧滑，使返回走守卫链
      return to.meta.requireLeaveConfirm ? 'none' : 'close'
    }
  }
})
```

仅 iOS 生效；Android 使用物理返回键，由 `onBackPress` 接入守卫链。该配置可在所有平台直接声明，**无需**用 `#ifdef APP-PLUS` 包裹：库内部通过 `globalThis.plus` 安全读取 HTML5+ 对象，非 App 平台不会触碰 `plus`。详见[守卫 - 返回守卫](../guide/guards#返回守卫-onbeforeback)。

## 完整示例

```ts
import { createRouter, InterceptorPlugin, ParamsPlugin } from '@meng-xi/uni-router'
import type { RouteConfig } from '@meng-xi/uni-router'

const routes: RouteConfig[] = [
  { path: 'pages/index/index', name: 'home', meta: { title: '首页', isTab: true } },
  { path: 'pages/about/about', name: 'about', meta: { title: '关于', requireAuth: true } },
  { path: 'pages/user/user', name: 'user', meta: { title: '我的', isTab: true } },
  { path: 'pages/login/login', name: 'login', meta: { title: '登录' } }
]

const router = createRouter({
  routes,
  plugins: [InterceptorPlugin, ParamsPlugin],  // 注册插件
  strict: true,              // 严格模式
  interceptUniApi: true,     // 拦截原生 API（需 InterceptorPlugin）
  guardTimeout: 15000,       // 守卫超时 15 秒
  readyTimeout: 5000,        // 就绪超时 5 秒
  paramsPersistent: false,   // params 默认不持久化（需 ParamsPlugin）
  useUniEventChannel: false  // 默认仅 push 支持通信
})

export default router
```

## 配置组合建议

### 最小配置（快速原型）

```ts
const router = createRouter({
  routes: [
    { path: 'pages/index/index', name: 'home' },
    { path: 'pages/about/about', name: 'about' }
  ]
})
```

### 生产环境推荐配置

```ts
import { InterceptorPlugin, ParamsPlugin } from '@meng-xi/uni-router'

const router = createRouter({
  routes,
  plugins: [InterceptorPlugin, ParamsPlugin],  // 注册所需插件
  strict: true,              // 尽早发现配置错误
  interceptUniApi: true,     // 统一守卫流程
  guardTimeout: 15000,       // 适配网络请求
  readyTimeout: 10000,       // 兜底保护
  paramsPersistent: false    // 默认内存模式
})
```

### 高安全场景配置

```ts
import { InterceptorPlugin, ParamsPlugin } from '@meng-xi/uni-router'

const router = createRouter({
  routes,
  plugins: [InterceptorPlugin, ParamsPlugin],
  strict: true,
  interceptUniApi: true,     // 确保所有导航经过权限校验
  guardTimeout: 30000,       // 适配复杂权限校验
  readyTimeout: 5000,
  paramsPersistent: false    // 避免敏感数据持久化
})
```

## GuardRouteOptions

`router.guardRoute()` 方法的选项类型，用于冷启动场景的守卫补执行。

### 类型定义

```ts
interface GuardRouteOptions {
  onAbort?: (failure: NavigationFailure) => void
}
```

### 属性

#### onAbort

- **类型**: `(failure: NavigationFailure) => void`
- **说明**: 守卫中止时的回调

冷启动场景下页面已加载，无法真正"阻止进入"。当守卫 `return false` 中止时，将调用此回调并传入 `NavigationFailure` 对象。用户可在此回调中执行 `router.relaunch()` 等操作跳转到安全页面。

```ts
router.guardRoute(undefined, {
  onAbort: (failure) => {
    console.warn('冷启动守卫中止:', failure.code)
    // 跳转到安全页面
    router.relaunch({ name: 'home' })
  }
})
```

::: tip 守卫结果处理
| 守卫结果 | 行为 |
| --- | --- |
| 放行（`return true` / `undefined`） | 不执行导航，resolve 目标路由 |
| 重定向（`return location`） | 按守卫指定的方式（默认 `relaunch`）跳转 |
| 中止（`return false`） | 调用 `onAbort` 回调，并 reject `NavigationFailure` |
:::

详见 [Router 实例 - guardRoute()](./router-instance#guardroute) 和 [路由守卫 - 冷启动守卫检查](../guide/guards#冷启动守卫检查)。

## 下一步

- [createRouter()](./create-router) — 创建路由器实例
- [RouteConfig 类型](./type-route-config) — 路由配置项类型
- [RouterPlugin 类型](./type-router-plugin) — 插件类型定义
- [插件系统](../guide/plugins) — 插件架构与使用指南
- [拦截器机制](../guide/interceptor) — 拦截原生 API 的原理
