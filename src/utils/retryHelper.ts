export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isInternetError(error: any): boolean {
  const code = error?.code || error?.cause?.code || "";
  const message = String(error?.message || "").toLowerCase();

  const networkCodes = new Set([
    "ECONNRESET",
    "ECONNREFUSED",
    "ETIMEDOUT",
    "ENOTFOUND",
    "EAI_AGAIN",
    "EPIPE",
    "ENETUNREACH",
  ]);

  if (networkCodes.has(code)) {
    return true;
  }

  return (
    message.includes("network") ||
    message.includes("fetch failed") ||
    message.includes("socket hang up") ||
    message.includes("econnreset") ||
    message.includes("etimedout") ||
    message.includes("timeout")
  );
}

export function isRetryableLlmError(error: any): boolean {
  const status = error?.status ?? error?.response?.status ?? error?.statusCode;
  const message = String(error?.message || "").toLowerCase();

  // Retry on rate limits (429) and transient server errors (5xx)
  if (
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }

  return (
    message.includes("rate limit") ||
    message.includes("too many requests") ||
    message.includes("overloaded") ||
    message.includes("service unavailable") ||
    message.includes("internal server error") ||
    message.includes("bad gateway") ||
    message.includes("gateway timeout")
  );
}

export function isRetryableError(error: any): boolean {
  return isInternetError(error) || isRetryableLlmError(error);
}