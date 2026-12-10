# RouterError

Router error type, encapsulating various errors that occur during routing/navigation.

There are two catching paths:

- **Navigation failures** (guard abort / cancel, duplicate navigation, uni API failure) are actually `NavigationFailure` instances: they are reported to `router.onError` and also reject the navigation Promise
- **Entry validation errors** (`ROUTE_NOT_FOUND`, `PLUGIN_REQUIRED`, `SETUP_ERROR`) are thrown directly on the navigation Promise and **never reach `onError`**; only `try-catch` can handle them

## Type Definition

```ts
class RouterError extends Error {
  readonly code: RouterErrorCode
  readonly message: string
}
```

- All error messages are automatically prefixed with `[uni-router]`
- The `name` property is `'RouterError'`

## Properties

### code

- **Type**: [`RouterErrorCode`](#routererrorcode)
- **Description**: Error code identifying the error type

```ts
import { RouterErrorCode } from '@meng-xi/uni-router'

router.onError((err) => {
  switch (err.code) {
    case RouterErrorCode.ROUTE_NOT_FOUND:
      uni.showToast({ title: 'Page does not exist', icon: 'none' })
      break
    case RouterErrorCode.NAVIGATION_ABORTED:
      // Guard aborted, usually no need to prompt
      break
    case RouterErrorCode.NAVIGATION_API_ERROR:
      uni.showToast({ title: 'Navigation failed', icon: 'none' })
      break
  }
})
```

### message

- **Type**: `string`
- **Description**: Error description message (with `[uni-router]` prefix)

## NavigationFailure

`NavigationFailure` extends `RouterError`, carrying navigation context (source/target route and original error cause):

```ts
class NavigationFailure extends RouterError {
  readonly to: RouteLocation
  readonly from: RouteLocation
  readonly cause?: UniApiError
}
```

| Property | Type | Description |
| --- | --- | --- |
| `to` | `RouteLocation` | Target route |
| `from` | `RouteLocation` | Source route |
| `cause` | `UniApiError \| undefined` | Original error cause, only present for `NAVIGATION_API_ERROR` |

```ts
import { isNavigationFailure, RouterErrorCode } from '@meng-xi/uni-router'

router.onError((err) => {
  // onError declares RouterError; navigation failures are NavigationFailure at runtime, narrow first
  if (isNavigationFailure(err, RouterErrorCode.NAVIGATION_API_ERROR)) {
    console.error(`Failed from ${err.from.fullPath} to ${err.to.fullPath}`)
    console.error('Failed API:', err.cause?.api)
    console.error('Original error:', err.cause?.cause.errMsg)
  }
})
```

## UniApiError / UniApiCause

The type of `NavigationFailure.cause`, encapsulating details of a failed uni-app navigation API call.

### UniApiCause

The error cause when a uni-app API fails (the object received by the `fail` callback):

```ts
interface UniApiCause {
  errMsg: string
}
```

### UniApiError

Error information for a failed uni-app API call:

```ts
interface UniApiError {
  readonly api: string          // Name of the failed API (e.g., 'navigateTo')
  readonly cause: UniApiCause   // Original error cause
}
```

```ts
router.onError((err) => {
  if (err.cause) {
    console.error(`API ${err.cause.api} call failed`)
    console.error(`Reason: ${err.cause.cause.errMsg}`)
  }
})
```

## RouterErrorCode

Error code enum, 7 in total:

| Error Code | Description | Trigger Scenario | Recoverable |
| --- | --- | --- | --- |
| `NAVIGATION_ABORTED` | Navigation aborted by guard | Guard `return false`, `onBeforeBack` returning `false` | Yes |
| `NAVIGATION_CANCELLED` | Navigation cancelled | Guard timeout/exception, redirect limit, insufficient stack, invalid `back(delta)` | Yes |
| `NAVIGATION_DUPLICATED` | Duplicate navigation | `push` to the page already on | Yes |
| `ROUTE_NOT_FOUND` | Route not found | Using an undefined named route in strict mode | Yes |
| `NAVIGATION_API_ERROR` | uni API call failed | `uni.navigateTo` etc. failed (e.g., stack overflow) | Yes |
| `PLUGIN_REQUIRED` | Plugin not registered | Using a plugin-provided feature without registering the corresponding plugin | Yes |
| `SETUP_ERROR` | Initialization/usage error | `useRouter()` called outside setup, or `app.use(router)` was never called | No |

::: tip Error Code Checking
It's recommended to use `RouterErrorCode` constants instead of hardcoded strings to avoid typos:

```ts
import { RouterErrorCode } from '@meng-xi/uni-router'

if (err.code === RouterErrorCode.NAVIGATION_DUPLICATED) {
  // Ignore duplicate navigation
}
```
:::

## Error Catching Methods

### router.onError (Global)

Register a global error handler; it receives failures from the navigation flow (all `NavigationFailure`):

```ts
import { isNavigationFailure, RouterErrorCode } from '@meng-xi/uni-router'

const remove = router.onError((err, to, from) => {
  console.error('[Navigation Error]', {
    code: err.code,
    message: err.message,
    from: from?.path,
    to: to?.path
  })

  switch (err.code) {
    case RouterErrorCode.NAVIGATION_API_ERROR:
      uni.showToast({ title: 'Navigation failed', icon: 'none' })
      // Declared as RouterError; narrow before reading NavigationFailure.cause
      if (isNavigationFailure(err)) console.error('Original error:', err.cause)
      break
    case RouterErrorCode.NAVIGATION_ABORTED:
      // Guard aborted, usually no need to prompt
      break
  }
})

// Remove handler
remove()
```

`ROUTE_NOT_FOUND` / `PLUGIN_REQUIRED` and other entry validation errors never reach here — handle them in `try-catch`.

### try-catch (Local)

`router.push()` / `replace()` / `relaunch()` / `back()` return Promises that can be caught via `try-catch`:

```ts
try {
  await router.push({ name: 'detail', query: { id: '1' } })
} catch (err) {
  if (err.code === RouterErrorCode.ROUTE_NOT_FOUND) {
    uni.showToast({ title: 'Page does not exist', icon: 'none' })
  } else if (err.code === RouterErrorCode.NAVIGATION_ABORTED) {
    // Guard aborted, no need to handle
  } else {
    console.error('Navigation failed:', err)
  }
}
```

::: tip onError vs try-catch
- `onError`: only receives failures from the navigation flow (`NavigationFailure`), suitable for unified handling (e.g., analytics, default prompts)
- `try-catch`: catches everything, including entry validation errors that never reach `onError` (`ROUTE_NOT_FOUND`, `PLUGIN_REQUIRED`)

They **do not conflict**: a navigation failure fires `onError` first, then the Promise still rejects and can be caught by `try-catch`.
:::

## Common Error Scenarios

### NAVIGATION_ABORTED

Guard calls `return false` to abort navigation:

```ts
router.beforeEach((to, from) => {
  if (to.meta.requireAuth && !isLoggedIn()) {
    return false // Throws NAVIGATION_ABORTED
  } else {
    return
  }
})
```

### NAVIGATION_CANCELLED

Triggered by multiple scenarios:

```ts
// 1. Guard timeout (exceeds guardTimeout)
router.beforeEach(async (to, from) => {
  await verySlowOperation() // timeout
  return
})

// 2. Guard throws an uncaught exception
router.beforeEach(() => {
  throw new Error('Guard exception') // Converted to NAVIGATION_CANCELLED
})

// 3. Redirect limit exceeded (>10 times)
router.beforeEach((to, from) => {
  return { name: 'a' } // a → b → a → b ... exceeds 10 times
})

// 4. Insufficient stack when calling back()
router.back(10) // Current stack only has 3 levels
```

### NAVIGATION_DUPLICATED

`push` to the page already on (path, name, query **and** `params` all identical):

```ts
// Currently on /pages/about/about
await router.push({ name: 'about' }) // Throws NAVIGATION_DUPLICATED
```

Internal fields starting with `__` in the query or `params` (`__nav_id`, `__navId`, etc.) are ignored, so pushing the same page with different `params` is not a duplicate navigation and opens a new page:

```ts
// Currently on /pages/detail/detail with params { id: 1 }
await router.push({ path: '/pages/detail/detail', params: { id: 2 } }) // Navigates normally
```

::: tip Only push checks duplicates
`replace` / `relaunch` / `back` do not check duplicates and can navigate to the current position.
:::

### ROUTE_NOT_FOUND

Using an undefined named route in strict mode:

```ts
const router = createRouter({ routes, strict: true })
await router.push({ name: 'not-exist' }) // Throws ROUTE_NOT_FOUND
```

### NAVIGATION_API_ERROR

uni navigation API call failed, `cause` carries the original error:

```ts
// Mini-program page stack has reached the 10-level limit
await router.push({ name: 'page11' })
// Throws NAVIGATION_API_ERROR
// err.cause.api === 'navigateTo'
// err.cause.cause.errMsg contains 'limit exceed'

router.onError(async (err) => {
  if (isNavigationFailure(err, RouterErrorCode.NAVIGATION_API_ERROR)) {
    if (String(err.cause?.cause.errMsg).includes('limit')) {
      // Page stack overflow, use relaunch to reset the stack
      await router.relaunch(err.to)
    }
  }
})
```

### PLUGIN_REQUIRED

Using a plugin-provided feature without registering the corresponding plugin.

```ts
// Using params without registering ParamsPlugin
await router.push({ path: '/detail', params: { id: 123 } })
// → PLUGIN_REQUIRED

// Using animation without registering AnimationPlugin
await router.push({ path: '/detail', animation: { type: 'fade-in' } })
// → PLUGIN_REQUIRED
```

**Trigger scenarios**:

| Feature | Required Plugin | Without the plugin |
| --- | --- | --- |
| `params` | `ParamsPlugin` | Throws `PLUGIN_REQUIRED` |
| `animation` | `AnimationPlugin` | Throws `PLUGIN_REQUIRED` |
| `events` | `ChannelPlugin` | Throws `PLUGIN_REQUIRED` |
| `persistent` | `ParamsPlugin` | No error, silently ignored |

**Resolution**: Register the corresponding plugin or use `router.hasPlugin()` to check before using. See [Plugin System](../guide/plugins) for details.

### SETUP_ERROR

Router initialization or usage error, not recoverable:

```ts
// useRouter() called outside setup
const router = useRouter() // Throws SETUP_ERROR

// Or the router was never installed
app.use(router) // if not called, useRouter() also throws SETUP_ERROR
```

## Error Handling Strategies

### Tiered Handling

```ts
import { RouterErrorCode } from '@meng-xi/uni-router'

// onError only receives navigation failures (NavigationFailure)
router.onError((err) => {
  switch (err.code) {
    // Silent errors: don't prompt user
    case RouterErrorCode.NAVIGATION_ABORTED:
    case RouterErrorCode.NAVIGATION_DUPLICATED:
      return

    // Recoverable errors: light prompt
    case RouterErrorCode.NAVIGATION_CANCELLED:
      uni.showToast({ title: 'Navigation cancelled', icon: 'none' })
      return

    // Severe errors: modal prompt
    case RouterErrorCode.NAVIGATION_API_ERROR:
      uni.showModal({
        title: 'Error',
        content: err.message,
        showCancel: false
      })
      return
  }
})

// Entry validation errors (ROUTE_NOT_FOUND / PLUGIN_REQUIRED) can only be caught at the call site
try {
  await router.push({ name: 'not-exist' })
} catch (err) {
  if (err.code === RouterErrorCode.ROUTE_NOT_FOUND) {
    uni.showToast({ title: 'Page does not exist', icon: 'none' })
  }
}
```

### Global + Local Cooperation

```ts
// Global: logging and analytics
router.onError((err, to, from) => {
  analytics.report({
    event: 'navigation_error',
    code: err.code,
    from: from?.path,
    to: to?.path
  })
})

// Local: button loading state
async function handleNavigate() {
  loading.value = true
  try {
    await router.push({ name: 'home' })
  } catch (err) {
    if (err.code === RouterErrorCode.NAVIGATION_DUPLICATED) return
  } finally {
    loading.value = false
  }
}
```

## Next Steps

- [Error Handling Guide](../guide/error-handling) — In-depth error handling
- [Router Instance](./router-instance) — `onError` method
- [NavigationGuard Type](./type-navigation-guard) — Throwing errors in guards
