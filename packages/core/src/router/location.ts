import type { ParamObject, RouteLocation } from '@/types'
import { isSameQuery } from '@/utils/query'

/**
 * 将参数值稳定序列化为字符串
 *
 * 对象键排序后再序列化，因此键顺序不同的两个对象会得到相同结果；
 * `undefined` 值统一序列化为 `'undefined'`（比较前会按键过滤，不会真正参与） 。
 *
 * @param value - 待序列化的值
 * @returns 稳定序列化结果
 */
function stableStringify(value: unknown): string {
	if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'undefined'
	if (Array.isArray(value)) return `[${value.map(item => stableStringify(item)).join(',')}]`
	const record = value as Record<string, unknown>
	const keys = Object.keys(record)
		.filter(key => record[key] !== undefined)
		.sort()
	return `{${keys.map(key => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`
}

/**
 * 取出参与比较的 params 键
 *
 * 以 `__` 开头的键为路由内部字段（如 `__navId`），由 routeSync hooks 在导航成功后才写入，
 * 不参与重复导航判断，否则同一页面重复 `push` 永远无法判定为重复。
 *
 * @param params - 页面参数
 * @returns 去除内部字段后的参数键列表
 */
function comparableKeys(params: Readonly<ParamObject>): string[] {
	return Object.keys(params).filter(key => !key.startsWith('__') && params[key] !== undefined)
}

/**
 * 判断两组页面参数是否相同
 *
 * 仅比较用户可见参数，忽略 `__` 开头的内部字段；参数理论上应为 JSON 可序列化值，
 * 序列化失败（如循环引用）时视为不同，避免误判为重复导航。
 *
 * @param a - 第一组参数
 * @param b - 第二组参数
 * @returns 参数内容完全一致时返回 true
 */
function isSameParams(a: Readonly<ParamObject>, b: Readonly<ParamObject>): boolean {
	if (a === b) return true
	const keysA = comparableKeys(a)
	const keysB = comparableKeys(b)
	if (keysA.length !== keysB.length) return false
	try {
		return stableStringify(pickKeys(a, keysA)) === stableStringify(pickKeys(b, keysB))
	} catch {
		return false
	}
}

/**
 * 按键列表拷贝参数子集
 * @param params - 页面参数
 * @param keys - 需要保留的键
 * @returns 仅包含指定键的新对象
 */
function pickKeys(params: Readonly<ParamObject>, keys: string[]): ParamObject {
	const result: ParamObject = {}
	for (const key of keys) result[key] = params[key]
	return result
}

/**
 * 取出用户可见的 query 键值对
 *
 * 以 `__` 开头的键为路由内部字段（如 `__nav_id`、`__params_key`），由插件在每次导航时
 * 重新生成，且 `to` 与 `from` 的清理时机不同步，必须剔除后再比较。
 *
 * @param query - 查询参数
 * @returns 去除内部字段后的查询参数
 */
function comparableQuery(query: Record<string, string>): Record<string, string> {
	const result: Record<string, string> = {}
	for (const key of Object.keys(query)) {
		if (!key.startsWith('__')) result[key] = query[key]
	}
	return result
}

/**
 * 判断两个路由位置是否相同
 * @param a - 第一个路由位置
 * @param b - 第二个路由位置
 * @returns 路径、名称、查询参数与页面参数均相同时返回 true（忽略 `__` 开头的内部字段）
 */
export function isSameRouteLocation(a: RouteLocation, b: RouteLocation): boolean {
	if (a.path !== b.path) return false
	if (a.name !== b.name) return false
	if (!isSameQuery(comparableQuery(a.query), comparableQuery(b.query))) return false
	return isSameParams(a.params, b.params)
}
