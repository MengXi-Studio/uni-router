# Router 实例

`createRouter()` 返回的路由器实例，提供路由导航、守卫注册和状态查询能力。本章列出所有可用的属性和方法。

## 属性

### currentRoute

- **类型**: `readonly currentRoute: RouteLocation`
- **说明**: 当前路由位置（属性只读，内部对象本身为冻结对象）。反映路由器当前所处的路由状态

```ts
router.currentRoute.path       // '/pages/about/about'
router.currentRoute.query      // { id: '1' }
router.currentRoute.params     // { info: {...} }
router.currentRoute.meta       // { title: '关于', requireAuth: true }
router.currentRoute.fullPath   // '/pages/about/about?id=1'
router.currentRoute.name       // 'about'
```

::: tip 自动同步
路由器在 `install()` 时已注册全局 mixin，会在每个页面 `onShow` 自动调用 `syncRoute()` 同步状态。物理返回键、浏览器后退等场景下 `currentRoute` 会自动更新，**无需手动调用**。仅在 `onLoad` 等早于 `onShow` 的生命周期中需要立即获取路由信息时，才需手动调用 `syncRoute()`。详见 [syncRoute()](#syncroute)。
:::

## 导航方法

### push()

导航到新页面，向页面栈压入新页面。

```ts
push(location: RouteLocationRaw): Promise<NavigationResult>
```

- 普通页面 → `uni.navigateTo`
- TabBar 页面（`meta.isTab: true`）→ `uni.switchTab`
- 重复导航（路径、名称、查询参数与 `params` 均相同）时抛出 `NAVIGATION_DUPLICATED`。query 与 `params` 中 `__` 开头的内部字段（如 `__nav_id`、`__navId`）由路由在导航时生成或导航成功后写入，不参与比较
- 返回 `NavigationResult`（继承自 `RouteLocation`），包含可选的 `eventChannel` 用于页面间通信

```ts
// 路径字符串
await router.push('pages/about/about')

// 路径对象 + 查询参数
await router.push({ path: 'pages/about/about', query: { id: '1' } })

// 命名路由（推荐）
await router.push({ name: 'about', query: { id: '1' } })

// 使用 params 传递复杂数据
await router.push({
  path: 'pages/detail/detail',
  params: { id: 123, info: { name: 'Tom' } }
})

// 使用 EventChannel 进行页面间通信
const { eventChannel } = await router.push({
  path: 'pages/detail/detail',
  events: {
    update(data) { console.log('收到更新:', data) }
  }
})
eventChannel.emit('init', { message: '初始化数据' })
```

::: info NavigationResult 向后兼容
`NavigationResult` 继承自 `RouteLocation`，原有代码 `const route = await router.push(...)` 无需修改。`eventChannel` 在 `push` 模式下默认可用（push 到 TabBar 页面时因走 `switchTab` 为 `undefined`）；`replace` / `relaunch` 也返回 `NavigationResult`，但 `eventChannel` 默认为 `undefined`，需启用 `useUniEventChannel: true` 后才可用内置通道通信。
:::

::: warning TabBar 页面限制
当目标路由 `meta.isTab: true` 时，`push` 改用 `uni.switchTab`，此时 `query` / `animation` / `events` 均被忽略。如需向 TabBar 页面传参，使用 `params`。
:::

详见[路由导航](../guide/navigation#push-入栈导航)。

### replace()

替换当前页面，不增加栈深度。常用于登录后替换登录页、表单提交后替换表单页。

```ts
replace(location: RouteLocationRaw): Promise<NavigationResult>
```

- 普通页面 → `uni.redirectTo`
- TabBar 页面 → `uni.switchTab`
- **不检测重复导航**（可替换到当前页，用于刷新）
- 返回 `NavigationResult`，但 `eventChannel` 默认为 `undefined`（`redirectTo` 不支持原生通信）；启用 `useUniEventChannel: true` 后可通过内置通道双向通信

```ts
// 登录成功后替换登录页
await router.replace({ name: 'home' })

// 表单提交后替换为详情页
await router.replace({ path: 'pages/detail/detail', query: { id: result.id } })

// 启用 useUniEventChannel 后，replace 也能与目标页通信
const { eventChannel } = await router.replace({
  name: 'detail',
  params: { id: 123 },
  events: { ready(data) { console.log('就绪:', data) } }
})
eventChannel.emit('init', { source: 'replace' })
```

::: tip 何时用 replace 而非 push
- 登录成功后：避免登录页留在栈中
- 表单提交后：避免用户返回到表单页重复提交
- 重定向场景：守卫中 `return { location: { name: 'login' }, mode: 'replace' }`
:::

### relaunch()

关闭所有页面并打开目标页面，重置整个页面栈。

```ts
relaunch(location: RouteLocationRaw): Promise<NavigationResult>
```

- 普通页面 → `uni.reLaunch`
- TabBar 页面 → `uni.switchTab`
- **不进行重复导航检测**（清栈场景下目标页面可能就是当前页面）
- `uni.reLaunch` 不支持动画参数，传入时将输出警告
- 返回 `NavigationResult`，`eventChannel` 默认为 `undefined`；启用 `useUniEventChannel: true` 后可通过内置通道双向通信

```ts
// 退出登录
await router.relaunch({ name: 'login' })

// 从深层页面返回首页
await router.relaunch({ name: 'home' })

// 带重定向参数
await router.relaunch({ path: 'pages/login/login', query: { redirect: '/about' } })
```

::: tip 何时用 relaunch
- 退出登录：清空所有页面，用户无法返回受保护页面
- 从深层页面回首页：避免多次 `back()`，体验更好
- 权限不足：清栈回到首页，避免用户返回无权限页面
:::

### back()

返回上一页或多级页面，是 `router` API 中唯一的后退方法。

```ts
back(delta?: number, options?: Record<string, any>): Promise<RouteLocation>
```

- **delta**: 返回的页面数，默认为 `1`；必须为正整数，非法值抛出 `NavigationFailure`（`NAVIGATION_CANCELLED`）
- **options**: 额外选项（类型为 `Record<string, any>`）
  - `options.animation`: 导航动画，覆盖 `meta.animation`，需注册 `AnimationPlugin`。App 端为原生窗口动画，H5 端返回时通过 CSS 过渡实现；未指定时使用目标页面的 `meta.animation`
- 执行 `beforeEach` → `beforeResolve` 守卫链，守卫可中止或重定向返回操作
- 页面栈不足时抛出 `NavigationFailure`（`NAVIGATION_CANCELLED`）
- 守卫中止时抛出 `NavigationFailure`
- 返回同步后的当前路由位置，调用者可获取返回到的目标页面信息

```ts
// 返回上一页
await router.back()

// 返回两级
await router.back(2)

// 自定义动画（options.animation 需要 AnimationPlugin）
await router.back(1, { animation: { type: 'slide-out-right', duration: 500 } })
```

::: tip 返回守卫
`back()` 会执行完整返回守卫链：`onBeforeBack` → `beforeEach` → `beforeResolve`。App 物理返回键 / 导航栏返回通过全局 mixin 的 `onBackPress` 接入，H5 浏览器后退通过 `install()` 注册的 `window` `popstate` 监听接入，二者走同一守卫链，可用 [`onBeforeBack()`](#onbeforeback) 统一拦截。小程序原生返回无法拦截。
:::

## 守卫注册方法

### beforeEach()

注册全局前置守卫，在每次导航前执行。

```ts
beforeEach(guard: NavigationGuard): () => void
```

- **返回值**: 用于移除此守卫的函数

```ts
const remove = router.beforeEach((to, from) => {
  if (to.meta.requireAuth && !isLoggedIn()) {
    return { name: 'login' }
  }
  return true
})

// 需要时移除
remove()
```

::: tip 守卫执行顺序
同一类型的多个守卫按**注册顺序**执行。任一守卫中止或重定向，后续守卫不再执行。
:::

详见[路由守卫](../guide/guards)。

### beforeResolve()

注册全局解析守卫，在所有前置守卫和路由独享守卫完成后执行。

```ts
beforeResolve(guard: NavigationGuard): () => void
```

```ts
router.beforeResolve(async (to) => {
  // 所有前置校验已通过，可安全预取数据
  if (to.name === 'detail') {
    await store.fetchDetail(to.query.id)
  }
  return true
})
```

::: tip beforeResolve vs beforeEach
`beforeResolve` 在 `beforeEach` 和 `beforeEnter` 之后执行，适合放"所有守卫都同意后"的最终逻辑，如数据预取。它与 `beforeEach` 的区别仅在于执行时机。
:::

### afterEach()

注册全局后置钩子，在导航完成后执行。

```ts
afterEach(guard: PostNavigationGuard): () => void
```

```ts
router.afterEach((to, from, failure) => {
  // 设置页面标题
  if (to.meta.title) {
    uni.setNavigationBarTitle({ title: to.meta.title as string })
  }
  // 埋点
  trackPageView(to.path, from.path)
  // 导航失败时（如被守卫中止），failure 包含错误信息
  if (failure) {
    console.warn('导航失败:', failure.message)
  }
})
```

::: warning afterEach 的触发范围
`afterEach` 在**导航结束**时触发：成功时第三参为 `undefined`，被守卫中止 / 取消 / API 调用失败时第三参为 `NavigationFailure`（可据此上报）。以下场景**不触发** `afterEach`：

1. `syncRoute()` 的状态同步（内部 `syncCurrentRoute`）
2. 重复导航（`NAVIGATION_DUPLICATED`，此时会走 `onError`）

物理返回键、浏览器后退经返回守卫链执行，守卫放行后 `afterEach` 正常触发。如需监听所有路由变化（包括状态同步），使用 [`onRouteChange()`](#onroutechange)。
:::

### onBeforeBack()

注册全局返回守卫，在**返回操作**触发时执行（App 物理返回键 / 导航栏返回 / `uni.navigateBack`，H5 浏览器后退 / 后退手势，`router.back()`）。

```ts
onBeforeBack(guard: BackGuard): () => void
```

- **guard**: `(to: RouteLocation, from: RouteLocation) => boolean | void | Promise<boolean | void>`
- **返回值**: 用于移除此守卫的函数
- 返回 `false` 阻止返回；`true` / `undefined` 放行；支持异步

```ts
const remove = router.onBeforeBack((to, from) => {
  if (hasUnsavedChanges()) {
    uni.showToast({ title: '有未保存的修改', icon: 'none' })
    return false // 阻止返回
  }
  // 不返回值或 return true 放行
})

// 需要时移除
remove()
```

返回守卫放行后复用 `beforeEach → beforeResolve` 链路（支持中止 / 重定向）。

::: tip 平台支持
- App：通过全局 mixin 的 `onBackPress` 接入，覆盖物理返回键、导航栏返回按钮、`uni.navigateBack`
- H5：通过 `popstate` 事件接入，覆盖浏览器后退按钮、后退手势
- 小程序：仅 `router.back()` / 程序化 `uni.navigateBack`（需 `InterceptorPlugin`），原生返回无法拦截

iOS 侧滑返回默认绕过守卫，需配置 `app.setSideSlipGesture`（见 [RouterOptions.app](./type-router-options#app)）。
:::

详见[路由守卫 - 返回守卫](../guide/guards#返回守卫-onbeforeback)。

## 路由查询方法

### getRoutes()

获取所有已注册的路由配置列表。

```ts
getRoutes(): RouteConfig[]
```

- **返回值**: 路由配置数组的浅拷贝

```ts
const routes = router.getRoutes()
console.log(routes.map(r => r.name))
// ['home', 'about', 'user', 'login']
```

### hasRoute()

检查是否存在指定名称的路由。

```ts
hasRoute(name: string): boolean
```

```ts
if (router.hasRoute('admin')) {
  await router.push({ name: 'admin' })
} else {
  uni.showToast({ title: '页面不存在', icon: 'none' })
}
```

### resolve()

解析路由位置为完整的 `RouteLocation` 对象，**不执行导航**。

```ts
resolve(location: RouteLocationRaw): RouteLocation
```

- 严格模式（`strict: true`，默认）下按 `name` 解析且找不到对应路由时抛出 `RouterError`（`ROUTE_NOT_FOUND`）
- 按 `path` 解析不会抛错：未注册的路径会返回 `meta` 为空的 `RouteLocation`

```ts
// 解析命名路由
const location = router.resolve({ name: 'about', query: { id: '1' } })
console.log(location.fullPath) // '/pages/about/about?id=1'
console.log(location.path)     // '/pages/about/about'
console.log(location.meta)     // { requireAuth: true }

// 解析路径字符串
const loc = router.resolve('pages/about/about?id=1&tab=info')
console.log(loc.query) // { id: '1', tab: 'info' }
```

::: tip 用途
- 生成导航 URL（用于 `<navigator>` 组件或分享链接）
- 检查命名路由是否存在（`resolve({ name })` 会抛 `ROUTE_NOT_FOUND`，或直接用 [`hasRoute()`](#hasroute)）
- 获取路由的 meta 信息
:::

## 状态与生命周期

### isReady()

等待路由器初始化完成。

```ts
isReady(): Promise<void>
```

```ts
// 在需要确保路由器就绪的场景
await router.isReady()
console.log(router.currentRoute.path)
```

::: tip 就绪时机
路由器在 `app.use(router)` 安装时标记为就绪，因此 `isReady()` 的回调在所有插件安装完成后执行，可安全使用已安装的插件（如 Pinia）。
:::

::: warning 超时保护
当配置了 `readyTimeout`（非 0）时，若路由器在超时时间内未完成初始化，此 Promise 将被 reject，防止永久挂起。
:::

### onRouteChange()

注册路由变化监听器，订阅路由状态变化。

```ts
onRouteChange(listener: (to: RouteLocation, from: RouteLocation) => void): () => void
```

- **返回值**: 用于移除此监听器的函数

当路由状态发生变化时（包括导航完成和状态同步），监听器将被调用。与 `afterEach` 不同，此方法用于订阅路由状态变化，**不参与导航流程控制**。

```ts
const remove = router.onRouteChange((to, from) => {
  console.log('路由变化:', from.path, '→', to.path)
  // 内部字段 to._synced 可区分「导航流程」与「状态同步」，但标注为 @internal，不建议业务代码依赖；
  // 且 router.back() 完成后也是状态同步（_synced 为 true），无法用它区分主动/被动返回
  trackPageView(to.path)
})

// 需要时移除
remove()
```

::: tip onRouteChange vs afterEach
| 场景 | `afterEach` | `onRouteChange` |
| --- | --- | --- |
| 完整导航（`push` / `replace` 等） | ✅ 触发 | ✅ 触发 |
| `syncRoute()` 状态同步 | ❌ 不触发 | ✅ 触发 |
| 物理返回键后 `onShow` 中 `syncRoute()` | ❌ 不触发 | ✅ 触发 |
| 属于导航流程、可读取失败信息 | ✅（第三参为 `NavigationFailure`） | ❌ |

如需监听**所有**路由变化（包括物理返回），使用 `onRouteChange`。
:::

### onError()

注册路由错误处理回调。

```ts
onError(handler: RouterOnError): () => void
```

```ts
import { isNavigationFailure, RouterErrorCode } from '@meng-xi/uni-router'

router.onError((error, to, from) => {
  console.error(error.code, error.message, to.fullPath, from.fullPath)

  // 根据错误码处理
  switch (error.code) {
    case RouterErrorCode.NAVIGATION_ABORTED:
      // 守卫中止，通常无需处理
      break
    case RouterErrorCode.NAVIGATION_DUPLICATED:
      // 重复导航，忽略
      break
    case RouterErrorCode.NAVIGATION_API_ERROR:
      uni.showToast({ title: '导航失败', icon: 'none' })
      // 声明类型为 RouterError，运行时的导航失败均为 NavigationFailure，需收窄后访问 cause
      if (isNavigationFailure(error)) console.error('原始错误:', error.cause)
      break
  }
})
```

::: tip 全局错误处理
`onError` 接收路由器导航流程中的失败：守卫中止 / 取消、重复导航、uni API 调用失败等，参数实际为 `NavigationFailure`（声明类型是基类 `RouterError`）。导航入口的校验错误（`ROUTE_NOT_FOUND`、`PLUGIN_REQUIRED`）会在 `router.push()` 等返回的 Promise 上直接 reject，不经过 `onError`，需要 `try/catch` 处理。建议在生产环境注册全局错误处理，用于日志上报。
:::

### syncRoute()

同步路由状态与实际页面栈。

```ts
syncRoute(): void
```

当页面通过浏览器后退、物理返回键等非路由器方式切换时，路由器的 `currentRoute` 可能与实际页面不同步。调用此方法将从 uni-app 页面栈中读取当前页面信息并更新路由状态。

```ts
import { onLoad } from '@dcloudio/uni-app'
import { useRouter } from '@meng-xi/uni-router'

const router = useRouter()

// onLoad 早于 onShow，如需在此阶段读取路由信息，可手动同步
onLoad(() => {
  router.syncRoute()
  console.log(router.currentRoute.params)
})
```

::: tip 默认已自动同步
路由器在 `install()` 时已通过 `app.mixin({ onShow() { router.syncRoute() } })` 注册全局 mixin，会在每个页面 `onShow` **自动**调用 `syncRoute()`。mixin 钩子先于组件自身钩子执行，且 `syncRoute` 内部有去重机制（路径 + query 一致则跳过），不会产生冗余更新。

通常**无需**在 `onShow` 中手动调用，仅在以下场景需要手动同步：

1. **`onLoad` 等早于 `onShow` 的生命周期**中需要立即读取路由信息
2. 通过非路由器方式修改了 URL query 且需要同步

物理返回键、浏览器后退、`uni.navigateBack` 直接调用（未启用 `interceptUniApi`）等场景已被全局 mixin 自动覆盖。
:::

### guardRoute()

对指定路由执行守卫链检查（不执行实际导航）。专为**冷启动**场景设计。

```ts
guardRoute(location?: RouteLocationRaw, options?: GuardRouteOptions): Promise<RouteLocation>
```

- **location**: 目标路由位置，不传时默认检查当前路由
- **options**: 选项，可传入 `onAbort` 回调处理守卫中止
- **返回值**: 守卫放行时 resolve 目标路由；重定向时跳转后 resolve；中止时 reject

### 冷启动问题

当用户通过 H5 URL / 小程序场景值 / App deeplink **直接进入**某个页面时，页面由 uni-app 框架直接加载，**不经过路由器导航**，守卫（`beforeEach` 等）未执行：

```
用户访问 https://example.com/#/pages/about/about
  → uni-app 直接加载 about 页
  → 路由器守卫未执行（未经过 router.push）
  → 未登录用户直接进入了 requireAuth 页面
```

`guardRoute()` 用于对此类已加载页面补执行守卫链：

```ts
// App.vue
import { onLaunch } from '@dcloudio/uni-app'
import { useRouter } from '@meng-xi/uni-router'

const router = useRouter()

onLaunch((options) => {
  router.isReady().then(() => {
    // onLaunch 时页面栈可能为空（Page.onLoad 尚未触发），currentRoute 仍是 START_LOCATION。
    // 优先从 launch options.path 获取真实入口路径传给 guardRoute，确保守卫校验的是实际页面。
    const launchPath = options?.path ? `/${options.path}` : undefined
    router.guardRoute(launchPath, {
      onAbort: (failure) => {
        // 守卫中止（如未登录），跳转到安全页面
        console.warn('冷启动守卫中止:', failure.code)
        router.relaunch({ name: 'home' })
      }
    })
  })
})
```

::: warning 必须传入 options.path
`onLaunch` 触发时页面栈为空，`router.currentRoute` 仍是 `START_LOCATION`（path 为 `/`）。若直接调用 `guardRoute(undefined)`，守卫会校验 `/` 而非真实入口页面（如 `/pages/index/index`），导致基于 `to.path` / `to.name` / `to.meta` 的守卫逻辑失效。

`options.path` 是 uni-app 框架提供的真实入口路径（不含前导 `/`，需手动补全）。H5 / 小程序 / App 各端 `onLaunch` 均会传入此字段。
:::

### 守卫结果处理

| 守卫结果 | 行为 |
| --- | --- |
| 放行（`return true` / `undefined`） | 不执行导航，resolve 目标路由 |
| 重定向（`return location`） | 按守卫指定的方式跳转到重定向目标。普通重定向默认 `relaunch`；可控重定向（`return { location, mode }`）按 `mode` 跳转 |
| 中止（`return false`） | 调用 `onAbort` 回调，并 reject `NavigationFailure` |

::: tip guardRoute 支持可控重定向
`guardRoute()` 与完整导航共享同一套守卫解析逻辑，因此 `return { location, mode }` 可控重定向在冷启动场景同样生效：

```ts
router.guardRoute(launchPath, {
  onAbort: (failure) => { /* ... */ }
})

// 守卫中：
router.beforeEach((to, from) => {
  if (to.meta.requireAuth && !isLoggedIn()) {
    // 冷启动重定向到登录页，用 replace 避免登录页残留在页面栈中
    return { location: { name: 'login', query: { redirect: to.fullPath } }, mode: 'replace' }
  }
})
```
:::

::: warning 冷启动无法真正"阻止进入"
冷启动场景下页面已加载，`guardRoute()` 无法真正阻止页面显示。当守卫中止时，通过 `onAbort` 回调执行 `router.relaunch()` 跳转到安全页面是推荐的应对方式。
:::

::: tip 与 syncRoute 的区别
- `syncRoute()`：仅同步 `currentRoute` 状态，**不执行守卫**
- `guardRoute()`：对当前路由**执行守卫链**，用于冷启动补校验

两者可配合使用：`syncRoute` 用于物理返回后的状态同步，`guardRoute` 用于冷启动时的守卫补执行。
:::

### hasPlugin()

检查指定插件是否已注册。

**类型**

```ts
hasPlugin(name: string): boolean
```

**参数**

- `name` — 插件名称（对应 `RouterPlugin.name`），内置插件名称：`'params'`、`'animation'`、`'channel'`、`'interceptor'`

**返回值**

- `true` — 插件已注册
- `false` — 插件未注册

**示例**

```ts
if (router.hasPlugin('params')) {
  await router.push({ path: '/detail', params: { id: 123 } })
}

if (router.hasPlugin('animation')) {
  await router.back(1, { animation: { type: 'slide-out-right' } })
}
```

**说明**

- 插件未注册时使用其功能将抛出 `PLUGIN_REQUIRED` 错误
- 可在组件中通过 `useRouter().hasPlugin()` 调用
- 详见[插件系统](../guide/plugins)

## 安装方法

### install()

安装路由器到 Vue 应用实例（由 `app.use(router)` 内部调用，通常无需手动调用）。

```ts
install(app: App): void
```

安装时会注册以下内容：

- **`$Router`** — 全局属性，始终注册，可通过 `this.$Router` 访问 uni-router 实例
- **`$Route`** — 全局属性（计算属性），始终注册，可通过 `this.$Route` 访问当前路由位置
- **`$router` / `$route`** — 兼容别名，仅在未被占用时注册（H5 端可能已被内置 `vue-router` 占用）
- **provide** — 通过 `provide(ROUTER_SYMBOL, router)` 注入路由器实例，使 `useRouter()` / `useRoute()` 可用
- **全局 mixin** — 注入 `onShow` 钩子，在每个页面 `onShow` 时自动调用 `router.syncRoute()` 同步路由状态（mixin 钩子先于组件自身钩子执行，`syncRoute` 内部有去重机制）
- **markReady** — 标记路由器为就绪状态，所有等待中的 `isReady()` Promise 将被 resolve

## 方法总览

| 方法 | 用途 | 返回值 |
| --- | --- | --- |
| `push()` | 入栈导航 | `Promise<NavigationResult>` |
| `replace()` | 替换当前页 | `Promise<NavigationResult>` |
| `relaunch()` | 清栈后入栈 | `Promise<NavigationResult>` |
| `back()` | 返回上一页 | `Promise<RouteLocation>` |
| `beforeEach()` | 注册前置守卫 | 移除函数 |
| `beforeResolve()` | 注册解析守卫 | 移除函数 |
| `afterEach()` | 注册后置钩子 | 移除函数 |
| `getRoutes()` | 获取所有路由 | `RouteConfig[]` |
| `hasRoute()` | 检查路由存在 | `boolean` |
| `resolve()` | 解析路由位置 | `RouteLocation` |
| `isReady()` | 等待就绪 | `Promise<void>` |
| `onRouteChange()` | 监听路由变化 | 移除函数 |
| `onError()` | 注册错误处理 | 移除函数 |
| `syncRoute()` | 同步状态 | `void` |
| `guardRoute()` | 冷启动守卫检查 | `Promise<RouteLocation>` |
| `hasPlugin()` | 检查插件是否注册 | `boolean` |
| `install()` | 安装到 Vue | `void` |

## 下一步

- [useRouter()](./use-router) — 在组件中获取路由器实例
- [路由导航](../guide/navigation) — 四种导航方式的深入讲解
- [路由守卫](../guide/guards) — 守卫机制与实战模式
