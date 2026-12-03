import { describe, expect, it } from 'vitest'
import { redactSensitiveData, redactText } from '../src/parsers/sanitizer'

describe('sanitizer', () => {
  it('redacts OpenAI/DeepSeek style API keys and Bearer tokens in free text', () => {
    const raw = 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig and key sk-live-1234567890abcdef'
    const redacted = redactText(raw)
    expect(redacted).not.toContain('eyJhbGciOiJIUzI1NiJ9')
    expect(redacted).not.toContain('sk-live-1234567890abcdef')
    expect(redacted).toContain('Bearer [REDACTED]')
    expect(redacted).toContain('[REDACTED]')
  })

  it('redacts sensitive object keys recursively while preserving non-sensitive data', () => {
    const payload = {
      model: 'deepseek-reasoner',
      headers: {
        Authorization: 'Bearer secret-token-value',
        'x-api-key': 'my-secret-key-999',
      },
      nested: [{ api_key: 'abc123456789', note: 'safe text' }],
    }
    const sanitized = redactSensitiveData(payload)
    expect(sanitized.model).toBe('deepseek-reasoner')
    expect(sanitized.headers.Authorization).toBe('[REDACTED]')
    expect(sanitized.headers['x-api-key']).toBe('[REDACTED]')
    expect(sanitized.nested[0].api_key).toBe('[REDACTED]')
    expect(sanitized.nested[0].note).toBe('safe text')
  })

  it('optionally anonymizes local home directory paths', () => {
    const text = 'Read /Users/alice/projects/demo/app.py and /home/bob/work/test.py'
    const anonymized = redactText(text, { anonymizePaths: true })
    expect(anonymized).toBe('Read /workspace/projects/demo/app.py and /workspace/work/test.py')
  })
})
