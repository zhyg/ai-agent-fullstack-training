export type SpanType = 'input' | 'model' | 'tool'

export type SpanStatus = 'completed' | 'error' | 'aborted' | 'running'

export type ViewMode = 'duration' | 'turns' | 'calls'

export type FilterType = 'all' | SpanType | 'error'

export interface SpanMetrics {
  inputTokens?: number | null
  outputTokens?: number | null
  cacheReadTokens?: number | null
  totalTokens?: number | null
  ttftMs?: number | null
  generationMs?: number | null
  tokensPerSec?: number | null
}

export interface TraceSpan {
  id: string
  parentId?: string
  requestSeq?: number
  turnIndex: number
  stepIndex: number
  type: SpanType
  name: string
  status: SpanStatus
  startTimeMs: number
  endTimeMs: number
  durationMs: number
  summary: string
  thinking?: string
  input?: unknown
  output?: unknown
  errorMessage?: string
  metrics?: SpanMetrics
  raw?: unknown
  unclosed?: boolean
}

export interface TraceSession {
  sessionId: string
  title: string
  agent: string
  model?: string
  startedAtMs: number
  endedAtMs: number
  totalDurationMs: number
  activeDurationMs: number
  turnCount: number
  spans: TraceSpan[]
  warnings?: string[]
}

export interface SessionStats {
  totalDurationMs: number
  activeDurationMs: number
  turnCount: number
  totalCalls: number
  inputCalls: number
  modelCalls: number
  toolCalls: number
  errorCalls: number
  unclosedCalls: number
  modelDurationMs: number
  toolDurationMs: number
  totalTokens: number | null
}
