/**
 * 将路径和查询参数组合为完整的路径字符串
 * @param path - 路径部分
 * @param query - 查询参数键值对，值支持 string / number / boolean
 * @returns 包含查询参数的完整路径，无参数时返回原始路径
 */
export function buildFullPath(path: string, query: Record<string, string | number | boolean>): string {
	const keys = Object.keys(query)
	if (keys.length === 0) return path

	// 确保参数顺序确定性，避免相同 query 生成不同的 fullPath
	keys.sort()
	const qs = keys
		.filter(key => query[key] !== undefined && query[key] !== null)
		.map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(query[key]))}`)
		.join('&')

	return qs ? `${path}?${qs}` : path
}

/**
 * 解析查询字符串为键值对对象
 * @param queryString - 待解析的查询字符串，可带或不带 `?` 前缀
 * @returns 解析后的查询参数键值对
 */
export function parseQuery(queryString: string): Record<string, string> {
	const query: Record<string, string> = {}
	if (!queryString) return query

	const search = queryString.startsWith('?') ? queryString.slice(1) : queryString
	if (!search) return query

	for (const pair of search.split('&')) {
		const separatorIndex = pair.indexOf('=')
		if (separatorIndex === -1) {
			if (pair) query[decodeURIComponent(pair)] = ''
			continue
		}
		const key = pair.slice(0, separatorIndex)
		const value = pair.slice(separatorIndex + 1)
		if (key) {
			query[decodeURIComponent(key)] = value ? decodeURIComponent(value) : ''
		}
	}

	return query
}

/**
 * 规范化路径，确保以 `/` 开头
 * @param path - 待规范化的路径
 * @returns 以 `/` 开头的路径
 */
export function normalizePath(path: string): string {
	return path.startsWith('/') ? path : `/${path}`
}

/**
 * 从 location.hash 提取页面路径
 *
 * `'#/pages/test/test?x=1'` → `'/pages/test/test'`
 *
 * @param hash - location.hash 值
 * @returns 规范化后的页面路径
 */
export function getHashPath(hash: string): string {
	return hash.replace(/^#\/?/, '/').split('?')[0]
}

/**
 * 获取 H5 当前地址中的页面路径
 *
 * hash 模式（默认）：`'#/pages/test/test?x=1'` → `'/pages/test/test'`
 * history 模式：`'/pages/test/test?x=1'` → `'/pages/test/test'`
 *
 * @returns 移除 query 后的页面路径，根路径为 `'/'`
 */
export function getH5LocationPath(): string {
	const { hash, pathname } = location
	if (hash && hash.startsWith('#/')) return getHashPath(hash)
	return pathname.split('?')[0] || '/'
}

/**
 * 获取 H5 当前地址中的查询参数
 *
 * 同时兼容 hash 路由与 history 路由，供页面栈尚未初始化时还原路由位置。
 *
 * @returns 查询参数键值对
 */
export function getH5LocationQuery(): Record<string, string> {
	const { hash, search } = location
	const hasHashRoute = hash && hash.startsWith('#/')
	const queryIndex = hasHashRoute ? hash.indexOf('?') : -1
	const queryString = hasHashRoute ? (queryIndex === -1 ? '' : hash.slice(queryIndex + 1)) : search.slice(1)
	return queryString ? parseQuery(queryString) : {}
}
