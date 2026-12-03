import type { SessionStats, SpanMetrics, SpanType, TraceSession, TraceSpan } from '../types/trace'

const SPAN_TYPE_ORDER: Record<SpanType, number> = {
  input: 0,
  model: 1,
  tool: 2,
}

export function sortSpans(spans: TraceSpan[]): TraceSpan[] {
  return [...spans].sort((a, b) => {
    if (a.startTimeMs !== b.startTimeMs) return a.startTimeMs - b.startTimeMs
    if (a.turnIndex !== b.turnIndex) return a.turnIndex - b.turnIndex
    if (a.stepIndex !== b.stepIndex) return a.stepIndex - b.stepIndex
    if (SPAN_TYPE_ORDER[a.type] !== SPAN_TYPE_ORDER[b.type]) {
      return SPAN_TYPE_ORDER[a.type] - SPAN_TYPE_ORDER[b.type]
    }
    return a.id.localeCompare(b.id)
  })
}

export function computeMergedIntervalDuration(
  intervals: Array<{ start: number; end: number }>,
): number {
  const valid = intervals
    .filter((item) => Number.isFinite(item.start) && Number.isFinite(item.end) && item.end >= item.start)
    .sort((a, b) => a.start - b.start)

  if (valid.length === 0) return 0

  let total = 0
  let currentStart = valid[0].start
  let currentEnd = valid[0].end

  for (let i = 1; i < valid.length; i++) {
    const next = valid[i]
    if (next.start <= currentEnd) {
      currentEnd = Math.max(currentEnd, next.end)
    } else {
      total += currentEnd - currentStart
      currentStart = next.start
      currentEnd = next.end
    }
  }
  total += currentEnd - currentStart
  return total
}

export function normalizeSpanMetrics(
  durationMs: number,
  metrics?: SpanMetrics,
): SpanMetrics | undefined {
  if (!metrics) return undefined

  const inputTokens =
    typeof metrics.inputTokens === 'number' && Number.isFinite(metrics.inputTokens)
      ? metrics.inputTokens
      : null
  const outputTokens =
    typeof metrics.outputTokens === 'number' && Number.isFinite(metrics.outputTokens)
      ? metrics.outputTokens
      : null
  const cacheReadTokens =
    typeof metrics.cacheReadTokens === 'number' && Number.isFinite(metrics.cacheReadTokens)
      ? metrics.cacheReadTokens
      : null

  let totalTokens =
    typeof metrics.totalTokens === 'number' && Number.isFinite(metrics.totalTokens)
      ? metrics.totalTokens
      : null
  if (totalTokens === null && inputTokens !== null && outputTokens !== null) {
    totalTokens = inputTokens + outputTokens
  }

  const ttftMs =
    typeof metrics.ttftMs === 'number' && Number.isFinite(metrics.ttftMs) && metrics.ttftMs >= 0
      ? metrics.ttftMs
      : null

  let generationMs =
    typeof metrics.generationMs === 'number' &&
    Number.isFinite(metrics.generationMs) &&
    metrics.generationMs >= 0
      ? metrics.generationMs
      : null
  if (generationMs === null && ttftMs !== null && durationMs >= ttftMs) {
    generationMs = durationMs - ttftMs
  }

  let tokensPerSec =
    typeof metrics.tokensPerSec === 'number' &&
    Number.isFinite(metrics.tokensPerSec) &&
    metrics.tokensPerSec >= 0
      ? metrics.tokensPerSec
      : null
  if (tokensPerSec === null && outputTokens !== null && generationMs !== null && generationMs > 0) {
    tokensPerSec = Number((outputTokens / (generationMs / 1000)).toFixed(1))
  }

  return {
    inputTokens,
    outputTokens,
    cacheReadTokens,
    totalTokens,
    ttftMs,
    generationMs,
    tokensPerSec,
  }
}

export function computeSessionEnvelope(spans: TraceSpan[]): {
  startedAtMs: number
  endedAtMs: number
  totalDurationMs: number
  activeDurationMs: number
  turnCount: number
} {
  if (spans.length === 0) {
    return {
      startedAtMs: 0,
      endedAtMs: 0,
      totalDurationMs: 0,
      activeDurationMs: 0,
      turnCount: 0,
    }
  }

  let startedAtMs = Infinity
  let endedAtMs = -Infinity
  const turns = new Set<number>()

  for (const span of spans) {
    if (span.startTimeMs < startedAtMs) startedAtMs = span.startTimeMs
    if (span.endTimeMs > endedAtMs) endedAtMs = span.endTimeMs
    if (span.turnIndex > 0) turns.add(span.turnIndex)
  }

  const totalDurationMs = Math.max(0, endedAtMs - startedAtMs)
  const activeDurationMs = computeMergedIntervalDuration(
    spans.map((span) => ({ start: span.startTimeMs, end: span.endTimeMs })),
  )

  return {
    startedAtMs,
    endedAtMs,
    totalDurationMs,
    activeDurationMs,
    turnCount: turns.size,
  }
}

export function computeSessionStats(session: TraceSession): SessionStats {
  let inputCalls = 0
  let modelCalls = 0
  let toolCalls = 0
  let errorCalls = 0
  let unclosedCalls = 0
  let tokenSum = 0
  let hasTokenMetric = false

  const modelIntervals: Array<{ start: number; end: number }> = []
  const toolIntervals: Array<{ start: number; end: number }> = []

  for (const span of session.spans) {
    if (span.type === 'input') inputCalls++
    else if (span.type === 'model') {
      modelCalls++
      modelIntervals.push({ start: span.startTimeMs, end: span.endTimeMs })
    } else if (span.type === 'tool') {
      toolCalls++
      toolIntervals.push({ start: span.startTimeMs, end: span.endTimeMs })
    }

    if (span.status === 'error' || span.status === 'aborted') errorCalls++
    if (span.unclosed) unclosedCalls++

    const tok = span.metrics?.totalTokens
    if (typeof tok === 'number' && Number.isFinite(tok)) {
      tokenSum += tok
      hasTokenMetric = true
    }
  }

  return {
    totalDurationMs: session.totalDurationMs,
    activeDurationMs: session.activeDurationMs,
    turnCount: session.turnCount,
    totalCalls: session.spans.length,
    inputCalls,
    modelCalls,
    toolCalls,
    errorCalls,
    unclosedCalls,
    modelDurationMs: computeMergedIntervalDuration(modelIntervals),
    toolDurationMs: computeMergedIntervalDuration(toolIntervals),
    totalTokens: hasTokenMetric ? tokenSum : null,
  }
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  const seconds = ms / 1000
  if (seconds < 60) return `${seconds.toFixed(2)} 秒`
  const mins = Math.floor(seconds / 60)
  const rem = seconds - mins * 60
  return `${mins} 分 ${rem.toFixed(2)} 秒`
}

export function formatDurationShort(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${Math.round(ms)}ms`
  const seconds = ms / 1000
  if (seconds < 60) return `${seconds.toFixed(2)}s`
  const mins = Math.floor(seconds / 60)
  const rem = seconds - mins * 60
  return `${mins}m ${rem.toFixed(1)}s`
}

export function formatTimestampMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return '—'
  const date = new Date(ms)
  const pad = (n: number, len = 2) => String(n).padStart(len, '0')
  return (
    `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}.${pad(date.getUTCMilliseconds(), 3)}`
  )
}

export function formatRelativeMs(ms: number, baseMs: number): string {
  const delta = Math.max(0, ms - baseMs)
  if (delta < 1000) return `+${Math.round(delta)}ms`
  return `+${(delta / 1000).toFixed(2)}s`
}

export function formatTokens(tokens: number | null | undefined): string {
  if (tokens === null || tokens === undefined || !Number.isFinite(tokens)) return '—'
  return `${tokens.toLocaleString('en-US')} tok`
}

export function formatThroughput(tps: number | null | undefined): string {
  if (tps === null || tps === undefined || !Number.isFinite(tps)) return '—'
  return `${tps.toFixed(1)} tok/s`
}
