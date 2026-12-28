import { APICallError, NoObjectGeneratedError, RetryError } from "ai";

const STATUS_REASON: Readonly<Record<number, string>> = {
  400: "模型接口不接受这次请求，请核对模型 ID",
  401: "模型密钥无效",
  402: "模型账户余额不足",
  403: "模型密钥没有访问权限",
  404: "找不到该模型或接口地址，请核对模型 ID 与 Base URL",
  408: "模型响应超时",
  413: "资料超出模型可接收的长度",
  422: "模型接口不接受这次请求，请核对模型 ID",
  429: "模型服务限流或额度用尽，请稍后再试",
};

function describeStatus(status: number): string {
  const reason =
    STATUS_REASON[status] ?? (status >= 500 ? "模型服务暂时不可用" : "模型接口返回错误");
  return `${reason}（HTTP ${status}）`;
}

function unwrap(err: unknown): unknown {
  return RetryError.isInstance(err) ? err.lastError : err;
}

function isTimeout(err: unknown): boolean {
  return err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
}

export function describeModelFailure(raw: unknown): string {
  const err = unwrap(raw);
  if (APICallError.isInstance(err) && err.statusCode) return describeStatus(err.statusCode);
  if (isTimeout(err)) return "模型响应超时";
  if (!NoObjectGeneratedError.isInstance(err)) return "无法连接模型接口";
  if (err.finishReason === "length") return "模型输出超出长度上限";
  if (err.finishReason === "content-filter") return "模型拒绝回答这次请求";
  return "模型输出未通过结构校验";
}
