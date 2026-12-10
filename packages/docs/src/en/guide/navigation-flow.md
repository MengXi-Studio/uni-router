# Navigation Flow

Understanding the complete navigation flow helps you write more reliable guards, troubleshoot navigation issues, and understand Uni Router's design decisions. This chapter breaks down the entire process from calling `push()` to page display, from a source code perspective.

## Complete Flow Diagram

Taking `router.push({ name: 'about' })` as an example, the complete flow is:

```
router.push({ name: 'about' })
  │
  ▼
┌─────────────────────────────────────────────────────────┐
│ 1. performNavigation()                                  │
│    ├─ requirePluginForLocation() check plugins          │
│    ├─ pluginHooks.enrichLocation() inject keys          │
│    ├─ matcher.resolve() resolve to RouteLocation        │
│    ├─ pluginHooks.afterResolve() extract data           │
│    ├─ duplicate navigation check (push only)            │
│    └─ executeNavigation() guards + navigation           │
└─────────────────────────────────────────────────────────┘
  │
  ▼
┌─────────────────────────────────────────────────────────┐
│ 2. executeNavigation(to, from, mode, depth=0)           │
│    ├─ redirect depth check (>10 cancels)                │
│    ├─ get RouteConfig                                  │
│    │                                                    │
│    ├─ 2.1 runBeforeGuards()                             │
│    │      └─ execute beforeEach guards in order         │
│    │           ├─ return true / undefined → continue         │
│    │           ├─ return false → abort (ABORTED)         │
│    │           ├─ return location → redirect             │
│    │           └─ timeout/exception → cancel (CANCELLED)│
│    │                                                    │
│    ├─ 2.2 runBeforeEnterGuards()                        │
│    │      └─ execute RouteConfig.beforeEnter            │
│    │                                                    │
│    ├─ 2.3 runBeforeResolveGuards()                      │
│    │      └─ execute beforeResolve guards in order      │
│    │                                                    │
│    ├─ 2.4 setCurrentRoute(to) update current route      │
│    │      └─ Ensures target page's onLoad/onShow see    │
│    │         the full target route (with name/params)   │
│    │                                                    │
│    └─ 2.5 call uni navigation API                       │
│           ├─ push → navigateTo (returns eventChannel)   │
│           ├─ replace → redirectTo / switchTab           │
│           ├─ relaunch → reLaunch / switchTab            │
│           └─ back → navigateBack                        │
└─────────────────────────────────────────────────────────┘
  │
  ▼
┌─────────────────────────────────────────────────────────┐
│ 3. After navigation completes                           │
│    ├─ runAfterGuards() execute afterEach hooks          │
│    └─ return NavigationResult / RouteLocation           │
└─────────────────────────────────────────────────────────┘
  │
  ▼
┌─────────────────────────────────────────────────────────┐
│ 4. Wrap-up                                              │
│    └─ task settles, queue advances                      │
└─────────────────────────────────────────────────────────┘
```

## Phase 1: performNavigation

This is the entry point of navigation, responsible for preparation.

### 1.1 Serial Navigation Queue

All navigations (`push` / `replace` / `relaunch` / `back`) are enqueued at the entry point:

```ts
private enqueueNavigation<T>(task: () => Promise<T>): Promise<T> {
  const run = this.navigationQueue.then(task, task)
  this.navigationQueue = run.then(() => undefined, () => undefined)
  return run
}
```

`navigationQueue` starts as `Promise.resolve()`; new tasks are appended via `.then(task, task)`. This ensures all navigations run serially in call order, avoiding page stack corruption.

```
push(a) starts ──────────────── completes
            push(b) waits ──────── starts ──── completes
```

::: tip Failures Don't Block Later Tasks
`.then(task, task)` starts the next task whether the previous one succeeded or failed. The previous error is already reported via `onError`, so the current navigation is unaffected, and there is no global pending state.
:::

### 1.2 Plugin Enrichment (onEnrichLocation)

```ts
const enrichedLocation = this.pluginHooks.enrichLocation(location)
```

The router doesn't own this method; `enrichLocation` runs the hooks registered by plugins via `onEnrichLocation`:

- **ParamsPlugin**: stores `params` in `ParamsManager` (in-memory Map or storage), generates a random key, and injects `location.query.__params_key`
- **ChannelPlugin**: injects `__nav_id` when `useUniEventChannel: true` is enabled, generating the navigation identifier for the built-in channel

```
Input: { path: 'detail', params: { id: 123 } }
Output: { path: 'detail', query: { __params_key: 'abc123' } }
      + ParamsManager.set('abc123', { id: 123 })
```

### 1.3 Route Resolution

```ts
const to = this.matcher.resolve(enrichedLocation)
```

`matcher.resolve()` resolves `RouteLocationRaw` to a complete `RouteLocation`:

- **Path form**: Normalize path (add leading `/`), match `RouteConfig` to get `meta` and `name`
- **Name form**: Look up `RouteConfig` by `name` to get `path` and `meta`
- **query**: Merge `location.query` with query from URL string
- **params**: Read actual parameters from `__params_key`

`matcher.resolve()` reads `__params_key` through `ParamsManager.peek()` (no deletion), so `to.params` already carries the parameters before navigation starts.

```
Input: { name: 'about', query: { id: '1' } }
Output: {
  path: '/pages/about/about',
  name: 'about',
  meta: { requireAuth: true },
  query: { id: '1' },
  params: {},
  fullPath: '/pages/about/about?id=1'
}
```

### 1.4 Duplicate Navigation Check (push only)

```ts
if (mode === 'push' && this.isSameRouteLocation(to, from)) {
  // Throw NAVIGATION_DUPLICATED
}
```

Compares `path` + `name` + `query` + `params`; if all match, it's considered a duplicate. Internal fields starting with `__` in the query or `params` (`__nav_id`, `__navId`, etc.) are generated during navigation or written after a successful one, and are ignored.

::: warning Why Only push Checks
- `replace`: Often used to refresh the current page
- `relaunch`: Often used to reset to the current page
- `back`: The returned page may be the same as the current one
:::

## Phase 2: executeNavigation

This is the core of navigation, executing the guard chain and API calls.

### 2.1 Redirect Depth Check

```ts
if (redirectDepth > MAX_REDIRECT_DEPTH) {
  // Throw NAVIGATION_CANCELLED
}
```

`MAX_REDIRECT_DEPTH = 10`. Each guard redirect recursively calls `executeNavigation` with `depth + 1` to prevent infinite loops.

### 2.2 Guard Chain Execution

```
beforeEach (global) → beforeEnter (route-specific) → beforeResolve (global)
```

Guards in each phase execute in registration order. If any guard returns a non-"pass" result, subsequent guards won't execute.

### 2.3 Guard Result Handling

`handleGuardResult()` decides the next step based on the `GuardResult` returned by the guard:

```ts
type GuardResult =
  | { type: 'next'; redirect?: RouteLocationRaw; mode?: NavigationRedirectMode }
  | { type: 'abort'; code: RouterErrorCode }
```

| Result | Handling |
| --- | --- |
| `next` (no redirect) | Pass, continue to next guard |
| `next` + `redirect` | Recursively call `executeNavigation` (redirect) |
| `abort` | Throw `NavigationFailure` |

### 2.4 Redirect Handling

When a guard uses `return { name: 'login' }`:

```ts
const redirectMode = result.mode ?? (mode === 'back' ? 'relaunch' : mode)
return this.executeNavigation(redirectTarget, from, redirectMode, redirectDepth + 1, ...)
```

- `mode` priority: Guard specified > Original navigation mode
- `back` cannot redirect (target not in stack), falls back to `relaunch`
- Redirects **re-trigger the complete guard chain** (starting from `beforeEach`)

```
push(protected) → beforeEach redirects to login
                → executeNavigation(login, depth=1)
                → beforeEach(login) → pass
                → navigateTo(login)
```

### 2.5 Calling uni API

After all guards pass, **first** run routeSync hooks and call `setCurrentRoute()` to update the current route in advance, **then** call the corresponding uni API based on `mode`:

```ts
// Update currentRoute in advance so target page's onLoad/onShow sees the full target route (with name/params)
// Run routeSync hooks first to move internal keys like __nav_id from query into params
const toWithSyncedParams = this.applySyncHooks(to)
this.routeState.setCurrentRoute(toWithSyncedParams)

try {
  // Build navigation options (query is a mutable copy); plugins then inject internal keys in onPrepareNavigation
  const navOptions = this.createNavOptions(to)
  const prepareCtx = { to, from, mode, pluginData, query: navOptions.query!, options: navOptions }
  this.pluginHooks.prepareNavigation(prepareCtx)

  let nativeEventChannel: EventChannel | undefined
  if (mode === 'push') {
    nativeEventChannel = await navigateTo(navOptions)  // returns eventChannel
  } else if (mode === 'replace') {
    await replaceTo(navOptions)
  } else {
    await relaunchTo(navOptions)
  }

  this.guardManager.runAfterGuards(to, from)

  return { ...to, eventChannel: nativeEventChannel }
} catch (error) {
  // API failure: roll back currentRoute → run abort hooks → fail with NAVIGATION_API_ERROR (triggers afterEach and onError)
  this.routeState.setCurrentRoute(from)
  this.pluginHooks.runAbortHooks(pluginData)
  return this.failNavigation(to, from, RouterErrorCode.NAVIGATION_API_ERROR, undefined, isUniApiError(error) ? error : undefined)
}
```

`navigateTo` / `replaceTo` / `relaunchTo` internally choose `switchTab` or the corresponding API based on `meta.isTab`. Internal keys such as `__params_key` / `__nav_id` are written into `ctx.query` (that is, `navOptions.query`) by plugins in `onPrepareNavigation`, so they end up in the actual navigation URL and params can be rebuilt when `back()` returns.

::: tip markRouterCall
Before each uni API call, `markRouterCall()` is executed to mark that this call comes from the router. When `interceptUniApi` is enabled, the interceptor uses this mark to avoid circular interception.
:::

::: warning setCurrentRoute runs in advance
`setCurrentRoute(to)` executes **before** the uni navigation API call, not after. This way, when the target page's `onLoad` / `onShow` fires, `route.value` is already the full target route (with `name` / `params`), avoiding reading stale `currentRoute` in target page lifecycles.

The global mixin's `onShow` auto `syncRoute()` has dedup (skips if path + query match) and won't overwrite the full route info set here. If the API call fails, `currentRoute` rolls back to `from`.
:::

## Phase 3: After Navigation Completes

### 3.1 Execute Post Hooks

```ts
this.guardManager.runAfterGuards(to, from)
```

`afterEach` hooks execute in registration order. Note that `afterEach` doesn't accept a `next` parameter and cannot change the result.

### 3.2 Return Result

```ts
return { ...to, eventChannel }  // push mode
return to                        // other modes
```

## Special Flow for back()

`back()` doesn't go through `performNavigation`; it has an independent flow:

```
router.back(delta, options)
  │
  ├─ enqueue into navigationQueue (shared with push / replace / relaunch)
  │
  ├─ argument and stack validation
  │   ├─ animation used without AnimationPlugin → PLUGIN_REQUIRED
  │   ├─ delta not a positive integer → NAVIGATION_CANCELLED
  │   └─ read page stack getCurrentPages(), not enough pages → NAVIGATION_CANCELLED
  │
  ├─ calculate target: pages[length - 1 - delta]
  ├─ matcher.resolve(targetPath) resolve target
  │
  ├─ onBeforeBack guards (return false aborts the back navigation)
  │
  ├─ guard chain (same as executeNavigation)
  │   ├─ beforeEach
  │   ├─ beforeResolve
  │   └─ (no beforeEnter, since returning to existing page)
  │
  ├─ prepareNavigation hooks (plugins modify navOptions, e.g. inject animation)
  │
  ├─ goBack(delta, animation) call uni.navigateBack
  │
  ├─ syncCurrentRoute() sync state
  │   ├─ read real page from stack, update currentRoute
  │   ├─ read __params_key from URL query, rebuild params via peek (no deletion)
  │   ├─ remove internal key from user-visible query
  │   └─ _synced = true (mark as state sync)
  │
  ├─ runAfterGuards(to, from)
  │
  └─ return currentRoute
```

::: warning back Does Not Execute beforeEnter
`back()` returns to an existing page and doesn't trigger `beforeEnter` (route-specific guard). Only global guards are executed.
:::

::: tip params Not Lost After back()
When `back()` returns to the original page, `syncCurrentRoute` reads `__params_key` from the URL query and uses `peek` (no deletion) to fetch params from `ParamsManager`. Because `push` already injected `__params_key` into the actual navigation URL (even though `route.query` doesn't expose it), `back()` can still rebuild params.
:::

## State Sync Mechanism

### Complete Navigation vs State Sync

| Type | Trigger | afterEach | onRouteChange | _synced |
| --- | --- | --- | --- | --- |
| Complete navigation | `push` / `replace` / `relaunch` / `back` | ✅ | ✅ | `false`/`undefined` |
| State sync | `syncRoute()` / `syncCurrentRoute()` | ❌ | ✅ | `true` |

### How syncRoute Works

```ts
syncRoute(): void {
  const from = this.routeState.getCurrentRoute()
  const currentPath = getCurrentPagePath()      // read from page stack
  const currentQuery = getCurrentPageQuery()

  // Path and query both match, no update needed
  if (currentPath === from.path && this.isSameQuery(currentQuery, from.query)) return

  this.syncCurrentRoute()
  this.paramsManager.cleanupStale()  // clean invalid params
}
```

`syncCurrentRoute` reads real page info from the stack, constructs a new `RouteLocation` (`_synced: true`), and updates the state. During this process, it reads `__params_key` from the URL query and uses `peek` to rebuild params (no deletion, for repeated reads), and removes the internal key from the user-visible query.

::: tip Auto Called via Global Mixin
The router injects `app.mixin({ onShow() { router.syncRoute() } })` in `install()`, which **automatically** syncs state in each page's `onShow`. The mixin hook runs before the component's own `onShow`, and `syncRoute` has built-in deduplication (skips if path + query match).

So for physical back button, browser back, direct `uni.navigateBack` calls, etc., **no need** to call `syncRoute()` manually. Manual call is only needed in lifecycles earlier than `onShow` (e.g., `onLoad`) when route info is needed immediately.
:::

### Why afterEach Doesn't Trigger

`afterEach` semantically means a hook "after navigation completes" that participates in navigation flow control (like setting titles). State sync is not navigation and shouldn't trigger `afterEach` which may have side effects.

But `onRouteChange` is a purely observational subscription; state sync should also notify it, so it triggers.

## Concurrency Guarantees

### Queueing Mechanism

```ts
// enqueueNavigation: push / replace / relaunch / back all go through this
const run = this.navigationQueue.then(task, task)
this.navigationQueue = run.then(() => undefined, () => undefined)
return run
```

### Guarantees

1. **Serial execution**: All navigations run in call order, one task at a time
2. **Error isolation**: `.then(task, task)` starts the next task even after a failure, so a failed task never blocks later navigations
3. **No global state**: There is no pending field; the queue itself is the state and advances automatically when a task settles

::: warning Triggering Navigation in Guards
Calling `router.push()` in a guard causes the current navigation to wait for the new navigation, while the new navigation waits for the current guard to complete, forming a deadlock.

```ts
// ❌ Deadlock
router.beforeEach((to, from) => {
  router.push({ name: 'other' }) // triggers new navigation, waits for current
  // Returns undefined, but current navigation waits for the nested push
  // Mutual wait → deadlock
})
```

To navigate in a guard, use `return location` redirect.
:::

## Error Propagation

### Error Code Mapping

| Phase | Error Code | Trigger Condition |
| --- | --- | --- |
| Duplicate check | `NAVIGATION_DUPLICATED` | push to same location |
| Guard abort | `NAVIGATION_ABORTED` | `return false` |
| Guard timeout | `NAVIGATION_CANCELLED` | Guard didn't resolve in time |
| Guard exception | `NAVIGATION_CANCELLED` | Guard throw / reject |
| Redirect limit | `NAVIGATION_CANCELLED` | depth > 10 |
| Stack insufficient | `NAVIGATION_CANCELLED` | targetIndex < 0 on back |
| API failure | `NAVIGATION_API_ERROR` | uni API call failed |
| Route not found | `ROUTE_NOT_FOUND` | No match in strict mode |
| Init error | `SETUP_ERROR` | Router usage error |

### Error Notification Path

```
Error occurs
  ├─ triggerErrorHandlers(error, to, from)
  │   └─ Notify all onError registered callbacks
  │
  └─ Promise.reject(error)
      └─ Caller catches via catch
```

::: tip onError vs catch
`onError` is global listening, `catch` is local handling. Both trigger and don't conflict. Recommended:
- `onError`: Global logging, analytics, generic prompts
- `catch`: Local UI feedback (like toast)
:::

## params Lifecycle

```
During navigation:
  location.params = { id: 123 }
  → ParamsManager.set(key, { id: 123 })
  → Actual navigation URL: /detail?__params_key=key
  → route.query does not contain __params_key (matcher removed it during resolution)

Target page reads:
  route.params comes directly from currentRoute (written before navigation starts)
  ParamsManager.get(key) returns undefined and deletes the key only when the page is no longer in the stack

back() returns to original page:
  → syncCurrentRoute reads __params_key from URL
  → ParamsManager.peek(key) (no deletion, can be read repeatedly)
  → rebuilds route.params

Page close / syncRoute:
  → ParamsManager.cleanupStale() cleans invalid keys (skipped when the page stack is empty)

Router init:
  → no longer clears params; stale entries are handled by cleanupStale() and peek's lazy reads
```

::: tip peek vs get
- `get(key)`: returns `undefined` and deletes the key only when the page is no longer in the stack; a normal read does not delete. The navigation flow never calls `get()`.
- `peek(key)`: reads without deleting; used by `matcher.resolve()` and `syncCurrentRoute` to rebuild params.
:::

## Complete Sequence Example

Taking "unauthenticated user accessing a protected page" as an example:

```
1. router.push({ name: 'protected' })

2. performNavigation:
   ├─ resolve → to = { name: 'protected', meta: { requireAuth: true } }
   ├─ from = { name: 'home' }
   └─ Not duplicate, continue

3. executeNavigation(to, from, 'push', depth=0):
   ├─ beforeEach:
   │   └─ detect requireAuth && !isLoggedIn
   │   └─ return { name: 'login' }
   │   └─ returns { type: 'next', redirect: {name:'login'}, mode: 'replace' }
   │
   ├─ handleGuardResult:
   │   └─ redirectMode = 'replace' (guard specified)
   │   └─ recursive executeNavigation(login, from, 'replace', depth=1)

4. executeNavigation(login, from, 'replace', depth=1):
   ├─ beforeEach:
   │   └─ to.name === 'login' && !isLoggedIn → pass
  │   └─ return true
   ├─ beforeEnter: (login route has no specific guard)
   ├─ beforeResolve: pass
   ├─ setCurrentRoute(login)  ← update in advance, ensures target page's onLoad/onShow sees route.value ready
   └─ replaceTo → uni.redirectTo(login)

5. Navigation complete:
   ├─ afterEach(login, home)
   └─ return RouteLocation(login)

6. Task settles, queue advances to the next navigation
```

## Next Steps

- [Route Guards](./guards) — Detailed guard usage
- [Interceptor Mechanism](./interceptor) — Principle of intercepting native APIs
- [FAQ](./faq) — Troubleshooting navigation issues
