import type { SpanStatus, SpanType, TraceSession, TraceSpan } from '../types/trace'
import { computeSessionEnvelope, normalizeSpanMetrics, sortSpans } from './metrics'
import { parsePiEvents } from './piJsonlParser'
import { redactSensitiveData } from './sanitizer'

type RawRecord = Record<string, unknown>

function isValidSpanType(val: unknown): val is SpanType {
  return val === 'input' || val === 'model' || val === 'tool'
}

function isValidSpanStatus(val: unknown): val is SpanStatus {
  return val === 'completed' || val === 'error' || val === 'aborted' || val === 'running'
}

export function normalizeTraceSession(raw: RawRecord, fallbackTitle = '未命名对话轨迹'): TraceSession {
  if (!Array.isArray(raw.spans)) {
    throw new Error('无效的标准轨迹 JSON：缺少 spans 数组')
  }

  const normalizedSpans: TraceSpan[] = raw.spans.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`spans[${idx}] 不是有效对象`)
    }
    const obj = item as RawRecord
    const startTimeMs = Number(obj.startTimeMs)
    const rawEnd = obj.endTimeMs !== undefined ? Number(obj.endTimeMs) : NaN
    const rawDuration = obj.durationMs !== undefined ? Number(obj.durationMs) : NaN

    if (!Number.isFinite(startTimeMs)) {
      throw new Error(`spans[${idx}] 缺少有效的 startTimeMs`)
    }

    let endTimeMs: number
    let durationMs: number
    if (Number.isFinite(rawEnd)) {
      endTimeMs = Math.max(startTimeMs, rawEnd)
      durationMs = endTimeMs - startTimeMs
    } else if (Number.isFinite(rawDuration) && rawDuration >= 0) {
      durationMs = rawDuration
      endTimeMs = startTimeMs + durationMs
    } else {
      endTimeMs = startTimeMs
      durationMs = 0
    }

    const type: SpanType = isValidSpanType(obj.type) ? obj.type : 'tool'
    const status: SpanStatus = isValidSpanStatus(obj.status) ? obj.status : 'completed'

    return {
      id: typeof obj.id === 'string' && obj.id ? obj.id : `span-${idx + 1}`,
      parentId: typeof obj.parentId === 'string' ? obj.parentId : undefined,
      requestSeq:
        typeof obj.requestSeq === 'number' && Number.isFinite(obj.requestSeq)
          ? obj.requestSeq
          : undefined,
      turnIndex:
        typeof obj.turnIndex === 'number' && obj.turnIndex > 0 ? Math.floor(obj.turnIndex) : 1,
      stepIndex:
        typeof obj.stepIndex === 'number' && obj.stepIndex > 0
          ? Math.floor(obj.stepIndex)
          : idx + 1,
      type,
      name: typeof obj.name === 'string' && obj.name ? obj.name : type,
      status,
      startTimeMs,
      endTimeMs,
      durationMs,
      summary: typeof obj.summary === 'string' ? obj.summary : '',
      thinking: typeof obj.thinking === 'string' ? obj.thinking : undefined,
      input: obj.input,
      output: obj.output,
      errorMessage: typeof obj.errorMessage === 'string' ? obj.errorMessage : undefined,
      metrics: normalizeSpanMetrics(durationMs, obj.metrics as TraceSpan['metrics']),
      raw: obj.raw ?? obj,
      unclosed: obj.unclosed === true ? true : undefined,
    }
  })

  const sorted = sortSpans(normalizedSpans)
  const envelope = computeSessionEnvelope(sorted)

  const session: TraceSession = {
    sessionId:
      typeof raw.sessionId === 'string' && raw.sessionId ? raw.sessionId : `trace-${Date.now()}`,
    title: typeof raw.title === 'string' && raw.title ? raw.title : fallbackTitle,
    agent: typeof raw.agent === 'string' && raw.agent ? raw.agent : 'custom',
    model: typeof raw.model === 'string' ? raw.model : undefined,
    ...envelope,
    spans: sorted,
    warnings: Array.isArray(raw.warnings)
      ? raw.warnings.filter((w): w is string => typeof w === 'string')
      : undefined,
  }

  return redactSensitiveData(session)
}

export function parseTraceInput(rawText: string, fileName?: string): TraceSession {
  const trimmed = rawText.trim()
  if (!trimmed) {
    throw new Error('输入内容为空，请提供有效的 JSON 或 JSONL 轨迹文件')
  }

  const baseTitle = fileName ? fileName.replace(/\.(jsonl|json)$/i, '') : '导入的对话轨迹'

  // 1. Try parsing as single JSON document
  try {
    const parsed: unknown = JSON.parse(trimmed)
    if (Array.isArray(parsed)) {
      const records = parsed.filter(
        (item): item is RawRecord => Boolean(item && typeof item === 'object' && !Array.isArray(item)),
      )
      if (records.length === 0) {
        throw new Error('JSON 数组为空，未包含可解析的事件记录')
      }
      return parsePiEvents(records, baseTitle)
    }
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as RawRecord
      if (Array.isArray(obj.spans)) {
        return normalizeTraceSession(obj, baseTitle)
      }
      if (Array.isArray(obj.events)) {
        return parsePiEvents(obj.events as RawRecord[], String(obj.title ?? baseTitle))
      }
      if (Array.isArray(obj.trace)) {
        return parsePiEvents(obj.trace as RawRecord[], String(obj.title ?? baseTitle))
      }
      throw new Error('未识别的 JSON 结构：需要包含 spans、events 或 trace 数组')
    }
  } catch (err) {
    // Fall through to JSONL parsing only if JSON.parse failed with SyntaxError
    if (!(err instanceof SyntaxError)) {
      throw err
    }
  }

  // 2. Parse as JSONL (one JSON object per non-empty line)
  const lines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const records: RawRecord[] = []
  for (let i = 0; i < lines.length; i++) {
    try {
      const item: unknown = JSON.parse(lines[i])
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        records.push(item as RawRecord)
      }
    } catch {
      throw new Error(`JSONL 第 ${i + 1} 行解析失败：不是合法的 JSON 对象`)
    }
  }

  if (records.length === 0) {
    throw new Error('JSONL 文件中未包含有效的事件对象')
  }

  return parsePiEvents(records, baseTitle)
}
