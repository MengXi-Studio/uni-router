import { safeGetCurrentPages } from '@/utils/general'
import { parseQuery } from '@/utils/path'
import { PARAMS_KEY } from '@/constants'

/**
 * 检查指定 params key 对应的页面是否仍在页面栈中
 *
 * 优先解析页面 fullPath 的 query，避免子串误匹配；
 * 部分平台没有 $page 时回退到页面 options。
 */
export function isPageInStack(key: string): boolean {
	return safeGetCurrentPages().some(page => {
		const fullPath = page.$page?.fullPath
		if (fullPath) {
			const queryIndex = fullPath.indexOf('?')
			const query = queryIndex === -1 ? {} : parseQuery(fullPath.slice(queryIndex + 1))
			if (query[PARAMS_KEY] === key) return true
		}

		return page.options?.[PARAMS_KEY] === key
	})
}
