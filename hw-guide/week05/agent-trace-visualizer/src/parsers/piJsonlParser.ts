import type { SpanMetrics, SpanStatus, TraceSession, TraceSpan } from '../types/trace'
import { computeSessionEnvelope, normalizeSpanMetrics, sortSpans } from './metrics'
import { redactSensitiveData } from './sanitizer'

type RawRecord = Record<string, unknown>

function getEventKind(record: RawRecord): string {
  const raw = String(record.event_type ?? record.type ?? record.event ?? '')
  return raw.replace(/^pi\./, '')
}

function getPayload(record: RawRecord): RawRecord {
  if (record.payload && typeof record.payload === 'object' && !Array.isArray(record.payload)) {
    return record.payload as RawRecord
  }
  return record
}

function parseTimestamp(record: RawRecord): number | null {
  const payload = getPayload(record)
  const message =
    (record.message as RawRecord | undefined) ?? (payload.message as RawRecord | undefined)

  const candidates = [
    record.timestamp,
    record.ts,
    record.created_at,
    record.time,
    record.at,
    payload.timestamp,
    payload.ts,
    message?.timestamp,
  ]

  for (const val of candidates) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      if (val > 1e11) return Math.round(val)
      if (val > 1e9) return Math.round(val * 1000)
    }
    if (typeof val === 'string' && val.trim().length > 0) {
      const parsed = Date.parse(val)
      if (!Number.isNaN(parsed)) return parsed
      const num = Number(val)
      if (Number.isFinite(num)) {
        if (num > 1e11) return Math.round(num)
        if (num > 1e9) return Math.round(num * 1000)
      }
    }
  }
  return null
}

function parseOptionalNumber(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null
}

function truncate(text: string, maxLen = 110): string {
  const singleLine = text.replace(/\s+/g, ' ').trim()
  if (singleLine.length <= maxLen) return singleLine
  return `${singleLine.slice(0, maxLen - 1)}…`
}

function compactValue(value: unknown, maxLen = 70): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return truncate(value, maxLen)
  if (typeof value === 'object') {
    const obj = value as RawRecord
    if (Array.isArray(obj.content)) {
      const textPart = obj.content
        .filter((part): part is RawRecord => Boolean(part && typeof part === 'object'))
        .map((part) => (typeof part.text === 'string' ? part.text : ''))
        .filter(Boolean)
        .join(' ')
      if (textPart) return truncate(textPart, maxLen)
    }
    try {
      return truncate(JSON.stringify(value), maxLen)
    } catch {
      return '[Object]'
    }
  }
  return truncate(String(value), maxLen)
}

function extractMessageParts(message: RawRecord | undefined): {
  text: string
  thinking: string
  hasToolCalls: boolean
  toolNames: string[]
} {
  if (!message) {
    return { text: '', thinking: '', hasToolCalls: false, toolNames: [] }
  }

  let text = ''
  let thinking =
    typeof message.reasoning_content === 'string'
      ? message.reasoning_content
      : typeof message.thinking === 'string'
        ? message.thinking
        : ''
  let hasToolCalls = Array.isArray(message.tool_calls) && message.tool_calls.length > 0
  const toolNames: string[] = []

  const content = message.content
  if (typeof content === 'string') {
    text = content
  } else if (Array.isArray(content)) {
    const textChunks: string[] = []
    const thinkingChunks: string[] = []
    for (const part of content) {
      if (!part || typeof part !== 'object') continue
      const item = part as RawRecord
      const partType = String(item.type ?? '')
      if (partType === 'text' && typeof item.text === 'string') {
        textChunks.push(item.text)
      } else if (
        (partType === 'thinking' || partType === 'reasoning') &&
        typeof (item.thinking ?? item.text) === 'string'
      ) {
        thinkingChunks.push(String(item.thinking ?? item.text))
      } else if (partType === 'toolCall' || partType === 'tool_use') {
        hasToolCalls = true
        if (typeof item.name === 'string') toolNames.push(item.name)
      }
    }
    text = textChunks.join('\n').trim()
    if (!thinking && thinkingChunks.length > 0) {
      thinking = thinkingChunks.join('\n').trim()
    }
  }

  return { text, thinking, hasToolCalls, toolNames }
}

function extractUsageMetrics(
  message: RawRecord | undefined,
  durationMs: number,
  ttftMs: number | null,
): SpanMetrics | undefined {
  const usage = message?.usage as RawRecord | undefined
  if (!usage && ttftMs === null) return undefined

  const inputTokens = parseOptionalNumber(usage?.input ?? usage?.input_tokens ?? usage?.prompt_tokens)
  const outputTokens = parseOptionalNumber(
    usage?.output ?? usage?.output_tokens ?? usage?.completion_tokens,
  )
  const cacheReadTokens = parseOptionalNumber(usage?.cacheRead ?? usage?.cache_read_input_tokens)
  const totalTokens = parseOptionalNumber(usage?.totalTokens ?? usage?.total_tokens)

  return normalizeSpanMetrics(durationMs, {
    inputTokens,
    outputTokens,
    cacheReadTokens,
    totalTokens,
    ttftMs,
  })
}

export function parsePiEvents(events: RawRecord[], title = 'Pi Agent 会话轨迹'): TraceSession {
  const warnings: string[] = []
  const spans: TraceSpan[] = []

  let missingTimestampCount = 0
  let fallbackClock = Date.UTC(2026, 9, 7, 0, 0, 0)
  let hasClockAnchor = false

  // Anchor fallbackClock to the earliest real timestamp if present (e.g. session event)
  for (const record of events) {
    const ts = parseTimestamp(record)
    if (ts !== null) {
      fallbackClock = ts
      hasClockAnchor = true
      break
    }
  }

  const resolveTs = (record: RawRecord, defaultStepMs = 20): number => {
    const parsed = parseTimestamp(record)
    if (parsed !== null) {
      fallbackClock = Math.max(fallbackClock, parsed)
      hasClockAnchor = true
      return parsed
    }
    missingTimestampCount++
    fallbackClock += defaultStepMs
    return fallbackClock
  }

  let currentTurn = 0
  let stepInTurn = 0
  let requestSeq = 0
  let lastModelSpanId: string | undefined
  let detectedModel: string | undefined

  interface ActiveModelCall {
    id: string
    turnIndex: number
    stepIndex: number
    requestSeq: number
    startTimeMs: number
    firstUpdateMs: number | null
    rawEvents: RawRecord[]
  }

  interface ActiveToolCall {
    id: string
    toolCallId: string
    toolName: string
    args: unknown
    parentId?: string
    turnIndex: number
    stepIndex: number
    startTimeMs: number
    hasRealStartTs: boolean
    rawStart: RawRecord
  }

  let activeModel: ActiveModelCall | null = null
  const activeTools = new Map<string, ActiveToolCall>()
  const completedToolByCallId = new Map<string, TraceSpan>()
  let spanCounter = 0
  const nextSpanId = (prefix: string) => `${prefix}-${++spanCounter}`

  const ensureTurn = () => {
    if (currentTurn === 0) {
      currentTurn = 1
      stepInTurn = 0
    }
  }

  for (const record of events) {
    const kind = getEventKind(record)
    const payload = getPayload(record)

    if (kind === 'session') {
      const ts = parseTimestamp(record)
      if (ts !== null) {
        fallbackClock = Math.max(fallbackClock, ts)
        hasClockAnchor = true
      }
      continue
    }

    if (kind === 'turn_start') {
      currentTurn += 1
      stepInTurn = 0
      lastModelSpanId = undefined
      const ts = parseTimestamp(record)
      if (ts !== null) fallbackClock = Math.max(fallbackClock, ts)
      continue
    }

    if (kind === 'turn_end') {
      const ts = parseTimestamp(record)
      if (ts !== null) fallbackClock = Math.max(fallbackClock, ts)
      continue
    }

    if (kind === 'user_input') {
      ensureTurn()
      const ts = resolveTs(record, 15)
      stepInTurn += 1
      const content = String(payload.text ?? payload.content ?? payload.input ?? '')
      spans.push({
        id: nextSpanId('input'),
        turnIndex: currentTurn,
        stepIndex: stepInTurn,
        type: 'input',
        name: 'user_input',
        status: 'completed',
        startTimeMs: ts,
        endTimeMs: ts + 10,
        durationMs: 10,
        summary: truncate(content || '(用户输入)', 120),
        input: content,
        raw: record,
      })
      continue
    }

    if (kind === 'message_start') {
      const message = (record.message ?? payload.message) as RawRecord | undefined
      const role = String(message?.role ?? payload.role ?? '')
      if (role === 'user') {
        ensureTurn()
        const ts = resolveTs(record, 15)
        stepInTurn += 1
        const { text } = extractMessageParts(message)
        spans.push({
          id: nextSpanId('input'),
          turnIndex: currentTurn,
          stepIndex: stepInTurn,
          type: 'input',
          name: 'user_input',
          status: 'completed',
          startTimeMs: ts,
          endTimeMs: ts + 10,
          durationMs: 10,
          summary: truncate(text || '(用户输入)', 120),
          input: text,
          raw: record,
        })
      } else if (role === 'assistant') {
        ensureTurn()
        const ts = resolveTs(record, 30)
        stepInTurn += 1
        requestSeq += 1
        activeModel = {
          id: nextSpanId('model'),
          turnIndex: currentTurn,
          stepIndex: stepInTurn,
          requestSeq,
          startTimeMs: ts,
          firstUpdateMs: null,
          rawEvents: [record],
        }
      }
      continue
    }

    if (kind === 'message_update') {
      // Only compute TTFT when message_update carries a real timestamp; never fabricate TTFT
      if (activeModel) {
        const ts = parseTimestamp(record)
        if (ts !== null) {
          fallbackClock = Math.max(fallbackClock, ts)
          if (activeModel.firstUpdateMs === null) {
            activeModel.firstUpdateMs = ts
          }
        }
      }
      continue
    }

    if (kind === 'message_end') {
      const message = (record.message ?? payload.message) as RawRecord | undefined
      const role = String(message?.role ?? payload.role ?? '')

      if (role === 'toolResult') {
        // Real Pi logs carry authoritative tool end timestamp & durationMs on toolResult messages
        const callId = String(message?.toolCallId ?? payload.toolCallId ?? '')
        const toolSpan = callId ? completedToolByCallId.get(callId) : undefined
        const endTs = parseTimestamp(record)
        const reportedDur = parseOptionalNumber(message?.durationMs ?? payload.durationMs)
        if (toolSpan && endTs !== null) {
          const durationMs =
            reportedDur !== null && reportedDur >= 0
              ? Math.round(reportedDur)
              : Math.max(0, endTs - toolSpan.startTimeMs)
          toolSpan.endTimeMs = endTs
          toolSpan.durationMs = durationMs
          toolSpan.startTimeMs = Math.max(0, endTs - durationMs)
          fallbackClock = Math.max(fallbackClock, endTs)
        }
        continue
      }

      const ts = resolveTs(record, 100)

      if (role === 'user') {
        const alreadyHasRecentUser = spans.some(
          (s) =>
            s.type === 'input' &&
            s.turnIndex === Math.max(1, currentTurn) &&
            Math.abs(s.startTimeMs - ts) < 1000,
        )
        if (!alreadyHasRecentUser) {
          ensureTurn()
          stepInTurn += 1
          const { text } = extractMessageParts(message)
          spans.push({
            id: nextSpanId('input'),
            turnIndex: currentTurn,
            stepIndex: stepInTurn,
            type: 'input',
            name: 'user_input',
            status: 'completed',
            startTimeMs: ts,
            endTimeMs: ts + 10,
            durationMs: 10,
            summary: truncate(text || '(用户输入)', 120),
            input: text,
            raw: record,
          })
        }
        continue
      }

      if (role === 'assistant') {
        ensureTurn()
        const modelName = String(message?.model ?? payload.model ?? 'assistant')
        if (modelName !== 'assistant') detectedModel = modelName

        const reportedDuration = parseOptionalNumber(message?.durationMs ?? payload.durationMs)
        const startMs = activeModel ? activeModel.startTimeMs : ts
        let endMs: number
        let durationMs: number

        if (reportedDuration !== null && reportedDuration >= 0) {
          // Real Pi logs emit message.timestamp = start time and message.durationMs = exact duration
          durationMs = Math.round(reportedDuration)
          endMs = startMs + durationMs
        } else {
          endMs = Math.max(startMs, ts)
          durationMs = endMs - startMs
        }
        fallbackClock = Math.max(fallbackClock, endMs)

        const ttftMs =
          activeModel && activeModel.firstUpdateMs !== null
            ? Math.max(0, activeModel.firstUpdateMs - startMs)
            : null

        const { text, thinking, hasToolCalls } = extractMessageParts(message)
        const stopReason = String(message?.stopReason ?? message?.stop_reason ?? '')
        let status: SpanStatus = 'completed'
        let errorMessage: string | undefined
        if (stopReason === 'error') {
          status = 'error'
          errorMessage = String(message?.errorMessage ?? message?.error ?? '模型调用返回错误')
        } else if (stopReason === 'aborted') {
          status = 'aborted'
          errorMessage = '模型调用已中断'
        }

        const summary = text
          ? truncate(text, 120)
          : thinking
            ? truncate(thinking, 120)
            : hasToolCalls
              ? '(仅工具调用)'
              : status === 'error'
                ? '(模型调用失败)'
                : '(空响应)'

        const spanId = activeModel ? activeModel.id : nextSpanId('model')
        const spanTurn = activeModel ? activeModel.turnIndex : currentTurn
        const spanStep = activeModel ? activeModel.stepIndex : ++stepInTurn
        const spanReqSeq = activeModel ? activeModel.requestSeq : ++requestSeq

        spans.push({
          id: spanId,
          requestSeq: spanReqSeq,
          turnIndex: spanTurn,
          stepIndex: spanStep,
          type: 'model',
          name: modelName,
          status,
          startTimeMs: startMs,
          endTimeMs: endMs,
          durationMs,
          summary,
          thinking: thinking || undefined,
          output: text || message?.content,
          errorMessage,
          metrics: extractUsageMetrics(message, durationMs, ttftMs),
          raw: record,
        })

        lastModelSpanId = spanId
        activeModel = null
      }
      continue
    }

    if (kind === 'tool_execution_start') {
      ensureTurn()
      const realTs = parseTimestamp(record)
      const ts = realTs !== null ? realTs : fallbackClock + 5
      if (realTs !== null) {
        fallbackClock = Math.max(fallbackClock, realTs)
      }
      stepInTurn += 1
      const toolCallId = String(payload.toolCallId ?? payload.tool_call_id ?? nextSpanId('call'))
      const toolName = String(payload.toolName ?? payload.tool_name ?? 'unknown_tool')
      const args = payload.args ?? payload.arguments ?? payload.input

      if (activeTools.has(toolCallId)) {
        warnings.push(`检测到重复的工具调用 ID：${toolCallId}`)
      }

      activeTools.set(toolCallId, {
        id: nextSpanId('tool'),
        toolCallId,
        toolName,
        args,
        parentId: lastModelSpanId,
        turnIndex: currentTurn,
        stepIndex: stepInTurn,
        startTimeMs: ts,
        hasRealStartTs: realTs !== null,
        rawStart: record,
      })
      continue
    }

    if (kind === 'tool_execution_end') {
      const realTs = parseTimestamp(record)
      const toolCallId = String(payload.toolCallId ?? payload.tool_call_id ?? '')
      const active = activeTools.get(toolCallId)
      const isError = payload.isError === true || payload.is_error === true
      const result = payload.result ?? payload.output

      if (!active) {
        warnings.push(`存在缺少开始事件的工具结束记录：${toolCallId || 'unknown'}`)
        ensureTurn()
        stepInTurn += 1
        const ts = realTs !== null ? realTs : fallbackClock
        const toolName = String(payload.toolName ?? payload.tool_name ?? 'unknown_tool')
        spans.push({
          id: nextSpanId('tool'),
          parentId: lastModelSpanId,
          turnIndex: currentTurn,
          stepIndex: stepInTurn,
          type: 'tool',
          name: toolName,
          status: isError ? 'error' : 'completed',
          startTimeMs: ts,
          endTimeMs: ts,
          durationMs: 0,
          summary: `${toolName} -> ${compactValue(result, 80) || '(无输出)'}`,
          output: result,
          errorMessage: isError ? compactValue(result, 200) || '工具执行失败' : undefined,
          raw: record,
        })
        continue
      }

      activeTools.delete(toolCallId)
      const endMs =
        realTs !== null ? Math.max(active.startTimeMs, realTs) : active.startTimeMs + 10
      fallbackClock = Math.max(fallbackClock, endMs)
      const durationMs = endMs - active.startTimeMs
      const argSummary = compactValue(active.args, 55)
      const outSummary = compactValue(result, 70)
      const summary = argSummary
        ? `${active.toolName} ${argSummary} -> ${outSummary || '(完成)'}`
        : `${active.toolName} -> ${outSummary || '(完成)'}`

      const toolSpan: TraceSpan = {
        id: active.id,
        parentId: active.parentId,
        turnIndex: active.turnIndex,
        stepIndex: active.stepIndex,
        type: 'tool',
        name: active.toolName,
        status: isError ? 'error' : 'completed',
        startTimeMs: active.startTimeMs,
        endTimeMs: endMs,
        durationMs,
        summary,
        input: active.args,
        output: result,
        errorMessage: isError ? compactValue(result, 240) || '工具执行失败' : undefined,
        raw: { start: active.rawStart, end: record },
      }

      spans.push(toolSpan)
      completedToolByCallId.set(active.toolCallId, toolSpan)
    }
  }

  // Handle unclosed model call
  if (activeModel) {
    warnings.push(`存在未闭合的模型调用（请求 #${activeModel.requestSeq}），已标记为中断`)
    const endMs = Math.max(activeModel.startTimeMs, fallbackClock)
    spans.push({
      id: activeModel.id,
      requestSeq: activeModel.requestSeq,
      turnIndex: activeModel.turnIndex,
      stepIndex: activeModel.stepIndex,
      type: 'model',
      name: detectedModel ?? 'assistant',
      status: 'aborted',
      startTimeMs: activeModel.startTimeMs,
      endTimeMs: endMs,
      durationMs: endMs - activeModel.startTimeMs,
      summary: '(模型响应未记录完成)',
      errorMessage: '事件流中缺少对应的 message_end 记录',
      unclosed: true,
      raw: activeModel.rawEvents,
    })
  }

  // Handle unclosed tool calls
  for (const active of activeTools.values()) {
    warnings.push(`存在未闭合的工具调用：${active.toolName} (${active.toolCallId})`)
    const endMs = Math.max(active.startTimeMs, fallbackClock)
    spans.push({
      id: active.id,
      parentId: active.parentId,
      turnIndex: active.turnIndex,
      stepIndex: active.stepIndex,
      type: 'tool',
      name: active.toolName,
      status: 'aborted',
      startTimeMs: active.startTimeMs,
      endTimeMs: endMs,
      durationMs: endMs - active.startTimeMs,
      summary: `${active.toolName} ${compactValue(active.args, 55)} -> (未记录完成)`,
      input: active.args,
      errorMessage: '事件流中缺少对应的 tool_execution_end 记录',
      unclosed: true,
      raw: active.rawStart,
    })
  }

  if (!hasClockAnchor && missingTimestampCount > 0) {
    warnings.push(`原始事件缺少时间戳，已按事件顺序生成相对时间轴`)
  }

  const sorted = sortSpans(spans)
  const envelope = computeSessionEnvelope(sorted)

  const session: TraceSession = {
    sessionId: `pi-${Date.now()}`,
    title,
    agent: 'pi',
    model: detectedModel,
    ...envelope,
    spans: sorted,
    warnings: warnings.length > 0 ? warnings : undefined,
  }

  return redactSensitiveData(session)
}
