export interface RedactOptions {
  anonymizePaths?: boolean
}

const SENSITIVE_KEY_PATTERN =
  /^(api[_-]?key|authorization|access[_-]?token|refresh[_-]?token|id[_-]?token|auth[_-]?token|bearer[_-]?token|secret|client[_-]?secret|password|passwd|cookie|set-cookie|x-api-key|private[_-]?key)$/i

const SECRET_VALUE_PATTERNS: Array<[RegExp, string]> = [
  [/\bBearer\s+[A-Za-z0-9._~+/-]{8,}=*/gi, 'Bearer [REDACTED]'],
  [/\bsk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{12,}/g, '[REDACTED]'],
  [/\bgh[pousr]_[A-Za-z0-9]{20,}/g, '[REDACTED]'],
  [/\bAIza[0-9A-Za-z_-]{20,}/g, '[REDACTED]'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/g, '[REDACTED]'],
  [
    /((?:api[_-]?key|access[_-]?token|auth[_-]?token|secret|password)\s*[:=]\s*["']?)([^\s"',;}\]]{6,})/gi,
    '$1[REDACTED]',
  ],
]

const USER_HOME_PATH_PATTERN = /(?:\/Users\/[^/\s"'<>]+|\/home\/[^/\s"'<>]+|C:\\Users\\[^\\\s"'<>]+)/g

export function redactText(text: string, options: RedactOptions = {}): string {
  let result = text
  for (const [pattern, replacement] of SECRET_VALUE_PATTERNS) {
    result = result.replace(pattern, replacement)
  }
  if (options.anonymizePaths) {
    result = result.replace(USER_HOME_PATH_PATTERN, '/workspace')
  }
  return result
}

export function redactSensitiveData<T>(value: T, options: RedactOptions = {}): T {
  if (value === null || value === undefined) {
    return value
  }
  if (typeof value === 'string') {
    return redactText(value, options) as T
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, options)) as T
  }
  if (typeof value === 'object') {
    const output: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        output[key] =
          val === null || val === undefined
            ? val
            : typeof val === 'string' && val.length === 0
              ? ''
              : '[REDACTED]'
      } else {
        output[key] = redactSensitiveData(val, options)
      }
    }
    return output as T
  }
  return value
}
