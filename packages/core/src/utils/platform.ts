import type { PlatformInfo, PlusGlobal } from './type'

let cached: PlatformInfo | null = null

/**
 * 安全读取 HTML5+ 全局对象
 *
 * 直接引用 `plus` 会让 H5 / 小程序的编译器或 IDE 报「plus 未定义」，
 * 即使代码中有平台判断也不可避免。通过 globalThis 读取可避免该问题，
 * 非 App 平台返回 undefined。
 */
export function getPlus(): PlusGlobal | undefined {
	return (globalThis as typeof globalThis & { plus?: PlusGlobal }).plus
}

/**
 * 获取当前运行平台信息（基于 uni.getSystemInfoSync，带缓存）
 *
 * 统一的平台判断入口，替代分散的 `typeof window` / `getPlus()` 等特殊判断。
 * 首次调用时读取系统信息并缓存，之后直接返回。
 *
 * 兼容性：优先使用 `uniPlatform` / `osName`（HBuilderX 3.5.3+ 提供）；
 * 旧版本不返回 `uniPlatform` 时，回退到 `getPlus()` / `typeof window` 推断 App / H5。
 */
export function getPlatform(): PlatformInfo {
	if (cached) return cached

	let uniPlatform = ''
	let osName = ''
	try {
		const info = uni.getSystemInfoSync()
		uniPlatform = info.uniPlatform ?? ''
		osName = info.osName ?? info.platform ?? ''
	} catch {
		// getSystemInfoSync 异常时回退为空，按非 App / 非 H5 处理
	}

	// 兜底：旧版本 uni-app 可能不返回 uniPlatform，用环境对象推断平台类型
	const isApp = uniPlatform === 'app' || uniPlatform === 'app-harmony' || (uniPlatform === '' && getPlus() !== undefined)
	const isH5 = uniPlatform === 'web' || (uniPlatform === '' && typeof window !== 'undefined' && typeof document !== 'undefined')

	cached = {
		isApp,
		isH5,
		isMp: uniPlatform.startsWith('mp-'),
		isIOS: osName === 'ios',
		isAndroid: osName === 'android',
		uniPlatform,
		osName
	}
	return cached
}
