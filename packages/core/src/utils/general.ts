/**
 * 输出警告信息到控制台
 * @param message - 警告信息内容
 */
export function warn(message: string): void {
	if (typeof console !== 'undefined') {
		console.warn(`[uni-router] ${message}`)
	}
}

/**
 * 检查给定值是否为非 null 的对象类型
 * @param value - 待检查的值
 * @returns 当值为非 null 对象时返回 true
 */
export function isObject(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === 'object'
}

/**
 * 将项目推入数组，并返回用于移除该项目的函数
 *
 * 用于守卫 / 监听器的注册场景：注册方只需保存返回的函数，
 * 无需为每个列表重复编写「查找下标 + splice」逻辑。
 *
 * @param list - 目标数组
 * @param item - 待推入的项目
 * @returns 移除该项目的函数（不存在时不做任何操作）
 */
export function addWithCleanup<T>(list: T[], item: T): () => void {
	list.push(item)
	return () => {
		const index = list.indexOf(item)
		if (index > -1) list.splice(index, 1)
	}
}

/**
 * 安全获取当前页面栈
 *
 * `getCurrentPages()` 是 uni-app 运行时 API，在 SSR、Node 测试环境、
 * 构建工具静态分析阶段不存在。此函数提供环境保护，避免 `ReferenceError`。
 *
 * @returns 页面栈数组，非 uni-app 环境返回空数组
 */
export function safeGetCurrentPages(): UniPage[] {
	if (typeof getCurrentPages !== 'function') return []
	return getCurrentPages()
}
