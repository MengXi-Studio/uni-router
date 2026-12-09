import { safeGetCurrentPages } from '@/utils/general'

/**
 * 获取页面栈顶部的页面
 * @returns 当前页面实例，页面栈为空时返回 undefined
 */
function getTopPage(): UniPage | undefined {
	const pages = safeGetCurrentPages()
	return pages[pages.length - 1]
}

/**
 * 获取当前页面栈的长度
 * @returns 页面栈中的页面数量
 */
export function getPageStackLength(): number {
	return safeGetCurrentPages().length
}

/**
 * 获取当前页面路径
 * @returns 当前页面的路径（以 `/` 开头），页面栈为空时返回 `/`
 */
export function getCurrentPagePath(): string {
	const page = getTopPage()
	if (!page) return '/'
	return `/${page.route}`
}

/**
 * 获取当前页面的查询参数
 * @returns 查询参数键值对，页面栈为空或无参数时返回空对象
 */
export function getCurrentPageQuery(): Record<string, string> {
	const page = getTopPage()
	if (!page?.options) return {}
	const query: Record<string, string> = {}
	for (const [key, value] of Object.entries(page.options)) {
		if (value !== undefined) {
			query[key] = String(value)
		}
	}
	return query
}
