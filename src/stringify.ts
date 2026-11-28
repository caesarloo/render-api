/**
 * 把外部传入的 JSON 值安全地转成字符串。
 *
 * MCP 工具参数来自客户端，类型上是 unknown。直接 String(x) 时，对象/数组
 * 会拼成 "[object Object]" 继续转发，所以只接受字符串、数字、布尔三种，
 * 其余（对象、数组、null/undefined）一律回落到 fallback。
 */
export function asString(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return fallback;
}
