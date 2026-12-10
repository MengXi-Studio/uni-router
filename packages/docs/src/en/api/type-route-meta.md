# RouteMeta

Route meta information, used to describe additional properties of a route. Configured via `RouteConfig.meta`, accessed via `to.meta` / `route.meta` in guards, `afterEach` hooks, and components.

## Type Definition

```ts
interface RouteMeta {
  title?: string
  isTab?: boolean
  requireAuth?: boolean
  animation?: NavigationAnimation
  [key: string]: any
}
```

## Built-in Fields

The following fields are declared by the `RouteMeta` type so you don't need to extend the interface yourself. Only `isTab` and `animation` are read by the router at runtime; `title` and `requireAuth` are conventions you handle in hooks.

### title

- **Type**: `string | undefined`
- **Description**: Page title. The router never reads or sets it. `@meng-xi/vite-plugin` uses it as `navigationBarTitleText` when generating `pages.json`; at runtime you can set it yourself in `afterEach`

```ts
const routes = [
  { path: 'pages/index/index', name: 'home', meta: { title: 'Home' } },
  { path: 'pages/about/about', name: 'about', meta: { title: 'About Us' } }
]

// Auto-set title in afterEach
router.afterEach((to) => {
  if (to.meta.title) {
    uni.setNavigationBarTitle({ title: to.meta.title as string })
  }
})
```

### isTab

- **Type**: `boolean | undefined`
- **Description**: Whether the page is a TabBar page. The router automatically selects the navigation API based on this field
  - `true` → `uni.switchTab` (for `push` / `replace` / `relaunch` alike)
  - `false` / not set → `uni.navigateTo` for `push`, `uni.redirectTo` for `replace`, `uni.reLaunch` for `relaunch`

::: tip switchTab limitations
`uni.switchTab` does not support query, `events` or animations, so all three are ignored when navigating to a TabBar page (a warning is printed in development). `params` is not carried in the URL either — see [Navigation](../guide/navigation).
:::

::: warning Must match pages.json
`meta.isTab` must be consistent with the `tabBar.list` declaration in `pages.json`. If `isTab: true` is declared but the page is not in `tabBar.list`, `uni.switchTab` will fail; and vice versa.

It's recommended to use [`@meng-xi/vite-plugin`](../guide/auto-generate) to auto-generate route configuration; it will automatically identify TabBar pages and set `isTab`.
:::

```ts
const routes = [
  { path: 'pages/index/index', name: 'home', meta: { isTab: true } },   // TabBar page
  { path: 'pages/about/about', name: 'about', meta: { isTab: false } }  // Regular page
]
```

### requireAuth

- **Type**: `boolean | undefined`
- **Description**: Whether login authentication is required. **The router does not read this field** — it is only a built-in type convention, and you must check it yourself in `beforeEach` and redirect accordingly

```ts
const routes = [
  { path: 'pages/index/index', name: 'home', meta: { requireAuth: false } },
  { path: 'pages/about/about', name: 'about', meta: { requireAuth: true } },
  { path: 'pages/user/user', name: 'user', meta: { requireAuth: true } }
]

// Global before guard
router.beforeEach((to, from) => {
  const isLoggedIn = !!uni.getStorageSync('token')

  if (to.meta.requireAuth && !isLoggedIn) {
    return { name: 'login', query: { redirect: to.fullPath } }
  } else {
    return
  }
})
```

### animation

- **Type**: `NavigationAnimation | undefined`
- **Description**: Default navigation animation (requires `AnimationPlugin`). Can be overridden by the `animation` parameter passed to `push` / `back`; `replace` / `relaunch` and TabBar `switchTab` do not support animation — the parameter is ignored with a warning. Native window animation on App, CSS transition implemented by this library on H5, ignored on mini-programs

```ts
interface NavigationAnimation {
  type: UniAnimationType
  duration?: number // default 300ms
}
```

Animation priority: `inline param` > `meta.animation` > `uni default`

```ts
const routes = [
  {
    path: 'pages/about/about',
    name: 'about',
    meta: { animation: { type: 'fade-in', duration: 300 } }
  },
  {
    path: 'pages/detail/detail',
    name: 'detail',
    meta: { animation: { type: 'slide-in-bottom', duration: 500 } }
  }
]

// Use the default animation from meta
await router.push({ name: 'about' }) // fade-in, 300ms

// Override at call site
await router.push({ name: 'about', animation: { type: 'slide-in-right' } }) // slide-in-right, 300ms
```

::: warning Platform limits and plugin dependency
Animation is **native window animation on App**, **CSS transition on H5**, and **system-controlled on mini-programs** (cannot be customized). On all platforms it only applies to `push` / `back`: `replace` (`uni.redirectTo`), `relaunch` (`uni.reLaunch`) and TabBar `switchTab` ignore `animation` and print a warning.

`AnimationPlugin` must be registered: without it `meta.animation` is silently ignored, while an inline `animation` throws `PLUGIN_REQUIRED`.

`UniAnimationType` values (uni's native names on App):
- Show animations (`push`): `'slide-in-right'` / `'slide-in-left'` / `'slide-in-top'` / `'slide-in-bottom'` / `'pop-in'` / `'fade-in'` / `'zoom-out'` / `'zoom-fade-out'`
- Close animations (`back`): `'slide-out-right'` / `'slide-out-left'` / `'slide-out-top'` / `'slide-out-bottom'` / `'pop-out'` / `'fade-out'` / `'zoom-in'` / `'zoom-fade-in'`
- Generic: `'none'` (no animation) / `'auto'` (auto select)

::: tip H5 zoom names are inverted
H5 keyframes are named after the animation direction: entering uses `'zoom-in'` / `'zoom-fade-in'`, leaving uses `'zoom-out'` / `'zoom-fade-out'`. Passing `'zoom-out'` as a `push` animation on H5 has no effect. Other directional keyframes are the same on both platforms.
:::

> `type` is required (`NavigationAnimation.type`); only `duration` has a default of `300ms`. A configuration without `type` fails type checking.
:::

## Custom Extensions

Arbitrary custom fields are supported through the index signature `[key: string]: any`:

```ts
const routes = [
  {
    path: 'pages/article/detail',
    name: 'article-detail',
    meta: {
      title: 'Article Detail',
      requireAuth: false,
      keepAlive: true,              // Custom: whether to cache
      permissions: ['read', 'comment'],  // Custom: required permissions
      layout: 'default',            // Custom: layout type
      breadcrumb: ['Home', 'Article', 'Detail']  // Custom: breadcrumb
    }
  }
]
```

### Type Enhancement (Recommended)

Add type hints to `RouteMeta` via TypeScript declaration merging:

```ts
// src/types/router.d.ts
declare module '@meng-xi/uni-router' {
  interface RouteMeta {
    // Custom fields
    keepAlive?: boolean
    permissions?: string[]
    layout?: 'default' | 'simple' | 'full'
    breadcrumb?: string[]
    // Business fields
    roles?: string[]        // Required roles
    module?: string         // Belonging module
    cacheKey?: string       // Cache key
  }
}
```

After enhancement, accessing custom fields in route configuration and guards will have type hints:

```ts
const routes: RouteConfig[] = [
  {
    path: 'pages/admin/admin',
    name: 'admin',
    meta: {
      title: 'Admin Panel',
      requireAuth: true,
      roles: ['admin', 'superadmin'],  // ✅ Has type hints
      module: 'admin'                  // ✅ Has type hints
    }
  }
]

// Access in guard
router.beforeEach((to, from) => {
  if (to.meta.roles) {
    const userRoles = getUserRoles()
    if (!to.meta.roles.some(r => userRoles.includes(r))) {
      return { name: '403' }
    }
  }
  return
})
```

::: tip Benefits of type enhancement
- **Type safety**: Typos will cause compile-time errors
- **Auto-completion**: IDE will suggest available fields
- **Documentation**: Team members can intuitively see which meta fields are supported
:::

## Practical Applications

### Permission Control

```ts
// Extend types
declare module '@meng-xi/uni-router' {
  interface RouteMeta {
    roles?: string[]
    permissions?: string[]
  }
}

const routes: RouteConfig[] = [
  {
    path: 'pages/admin/admin',
    name: 'admin',
    meta: {
      title: 'Admin Panel',
      requireAuth: true,
      roles: ['admin'],
      permissions: ['read', 'write', 'delete']
    }
  }
]

router.beforeEach((to, from) => {
  if (to.meta.roles && !hasRole(to.meta.roles)) {
    return { name: '403' }
  }
  if (to.meta.permissions && !hasPermission(to.meta.permissions)) {
    return { name: '403' }
  }
  return
})
```

### Dynamic Title

```ts
const routes = [
  { path: 'pages/index/index', name: 'home', meta: { title: 'Home' } },
  { path: 'pages/about/about', name: 'about', meta: { title: 'About Us' } },
  { path: 'pages/user/user', name: 'user', meta: { title: 'Profile' } }
]

// Uniformly set title in afterEach
router.afterEach((to) => {
  const title = to.meta.title as string | undefined
  uni.setNavigationBarTitle({ title: title || 'Default Title' })
})
```

### Page Cache Control

```ts
declare module '@meng-xi/uni-router' {
  interface RouteMeta {
    keepAlive?: boolean
    cacheKey?: string
  }
}

const routes = [
  {
    path: 'pages/list/list',
    name: 'list',
    meta: {
      keepAlive: true,
      cacheKey: 'list-data'  // Cache key
    }
  }
]

// In the page, decide whether to cache based on meta
const route = useRoute()
const shouldCache = computed(() => route.value.meta.keepAlive === true)
```

### Layout Switching

```ts
declare module '@meng-xi/uni-router' {
  interface RouteMeta {
    layout?: 'default' | 'simple' | 'full'
  }
}

const routes = [
  { path: 'pages/index/index', name: 'home', meta: { layout: 'default' } },
  { path: 'pages/login/login', name: 'login', meta: { layout: 'simple' } },
  { path: 'pages/editor/editor', name: 'editor', meta: { layout: 'full' } }
]

// In App.vue, switch layout based on meta
const route = useRoute()
const currentLayout = computed(() => route.value.meta.layout || 'default')
```

### Analytics Tracking

```ts
declare module '@meng-xi/uni-router' {
  interface RouteMeta {
    trackName?: string  // Analytics page name
    trackParams?: Record<string, any>  // Analytics params
  }
}

const routes = [
  {
    path: 'pages/detail/detail',
    name: 'detail',
    meta: {
      trackName: 'detail_page',
      trackParams: { source: 'home' }
    }
  }
]

router.afterEach((to) => {
  if (to.meta.trackName) {
    trackPageView(to.meta.trackName, to.meta.trackParams)
  }
})
```

## Next Steps

- [RouteConfig Type](./type-route-config) — Route configuration
- [Route Meta Guide](../guide/meta) — Deep dive into meta usage
- [Recipes](../guide/recipes) — Complete business solutions
