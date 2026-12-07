const SENSITIVE_KEY_PATTERN =
  /(^|[_-])(api[_-]?key|access[_-]?token|auth[_-]?token|bearer[_-]?token|refresh[_-]?token|session[_-]?token|csrf[_-]?token|token|secret|password|authorization|cookie|credential)$/i;
const TOKEN_COUNT_KEY_PATTERN =
  /^(input|output|total|prompt|completion|cache_read|cache_write|reasoning)_tokens$/i;

const SECRET_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, replacement: "Bearer [REDACTED]" },
  { pattern: /\bsk-[A-Za-z0-9_-]{8,}\b/g, replacement: "sk-[REDACTED]" },
  { pattern: /\bgh[pousr]_[A-Za-z0-9]{16,}\b/g, replacement: "[REDACTED_GH_TOKEN]" },
  {
    pattern: /((?:api[_-]?key|password|secret|token)\s*[:=]\s*["']?)([^\s"',;}{]+)/gi,
    replacement: "$1[REDACTED]",
  },
];

export function redactText(input: string): string {
  let output = input;
  for (const { pattern, replacement } of SECRET_PATTERNS) {
    output = output.replace(pattern, replacement);
  }
  return output;
}

export function redactValue<T>(value: T): T {
  if (typeof value === "string") {
    return redactText(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item)) as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (!TOKEN_COUNT_KEY_PATTERN.test(key) && SENSITIVE_KEY_PATTERN.test(key) && typeof val === "string") {
        out[key] = "[REDACTED]";
      } else {
        out[key] = redactValue(val);
      }
    }
    return out as T;
  }
  return value;
}
