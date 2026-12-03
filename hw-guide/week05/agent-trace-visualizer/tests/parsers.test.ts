import { describe, expect, it } from 'vitest'
import piSampleRaw from '../sample-data/pi-session-sample.jsonl?raw'
import { parseTraceInput } from '../src/parsers'

describe('parsers', () => {
  it('parses Pi JSONL event streams with turns, TTFT, parent links, and usage only from message_end', () => {
    const session = parseTraceInput(piSampleRaw, 'pi-session-sample.jsonl')

    expect(session.agent).toBe('pi')
    expect(session.model).toBe('deepseek-chat')
    expect(session.turnCount).toBe(1)
    expect(session.spans.length).toBe(6) // 1 input + 3 model + 2 tool

    const modelSpans = session.spans.filter((s) => s.type === 'model')
    const toolSpans = session.spans.filter((s) => s.type === 'tool')
    expect(modelSpans).toHaveLength(3)
    expect(toolSpans).toHaveLength(2)

    // First model span: 08:00:00.120 -> first update 08:00:00.890 (TTFT = 770ms) -> end 08:00:01.950 (dur = 1830ms)
    expect(modelSpans[0].durationMs).toBe(1830)
    expect(modelSpans[0].metrics?.ttftMs).toBe(770)
    expect(modelSpans[0].metrics?.totalTokens).toBe(715)

    // Second model span is tool-call-only
    expect(modelSpans[1].summary).toBe('(仅工具调用)')

    // Tool calls link to their parent model span
    expect(toolSpans[0].parentId).toBe(modelSpans[0].id)
    expect(toolSpans[1].parentId).toBe(modelSpans[1].id)
    expect(toolSpans[1].durationMs).toBe(1670)
  })

  it('flags unclosed tool calls as aborted with a warning and redacts secrets', () => {
    const jsonl = [
      JSON.stringify({ type: 'turn_start', timestamp: '2026-10-07T08:00:00.000Z' }),
      JSON.stringify({
        type: 'tool_execution_start',
        timestamp: '2026-10-07T08:00:01.000Z',
        toolCallId: 'call_hang',
        toolName: 'bash',
        args: { command: 'curl -H "Authorization: Bearer super-secret-token-xyz"' },
      }),
    ].join('\n')

    const session = parseTraceInput(jsonl, 'hang.jsonl')
    expect(session.spans).toHaveLength(1)
    expect(session.spans[0].status).toBe('aborted')
    expect(session.spans[0].unclosed).toBe(true)
    expect(session.warnings?.some((w) => w.includes('未闭合'))).toBe(true)
    expect(JSON.stringify(session)).not.toContain('super-secret-token-xyz')
  })

  it('handles real Pi v3 JSONL timing (message.durationMs and toolResult backfill) without fabricating TTFT', () => {
    const jsonl = [
      JSON.stringify({ type: 'session', version: 3, timestamp: '2026-10-14T14:52:02.310Z' }),
      JSON.stringify({ type: 'turn_start' }),
      JSON.stringify({
        type: 'message_start',
        message: { role: 'user', content: [{ type: 'text', text: '检查订单列表' }], timestamp: 1791989522455 },
      }),
      JSON.stringify({
        type: 'message_start',
        message: { role: 'assistant', timestamp: 1791989522469 },
      }),
      JSON.stringify({ type: 'message_update', assistantMessageEvent: { type: 'toolcall_delta' } }),
      JSON.stringify({
        type: 'message_end',
        message: {
          role: 'assistant',
          model: 'deepseek/deepseek-chat',
          timestamp: 1791989522469,
          durationMs: 5872,
          stopReason: 'toolUse',
          content: [{ type: 'toolCall', id: 'call_1', name: 'read' }],
          usage: { input: 10600, output: 58, totalTokens: 10658 },
        },
      }),
      JSON.stringify({ type: 'tool_execution_start', toolCallId: 'call_1', toolName: 'read', args: { path: 'app/orders.py' } }),
      JSON.stringify({
        type: 'tool_execution_end',
        toolCallId: 'call_1',
        isError: false,
        result: { content: [{ type: 'text', text: 'def list_orders(): pass' }] },
      }),
      JSON.stringify({
        type: 'message_end',
        message: { role: 'toolResult', toolCallId: 'call_1', durationMs: 3, timestamp: 1791989528347 },
      }),
      JSON.stringify({ type: 'turn_end' }),
    ].join('\n')

    const session = parseTraceInput(jsonl, 'real-pi.jsonl')
    expect(session.spans).toHaveLength(3)
    expect(session.spans[0].summary).toBe('检查订单列表')

    const modelSpan = session.spans[1]
    expect(modelSpan.durationMs).toBe(5872)
    expect(modelSpan.startTimeMs).toBe(1791989522469)
    expect(modelSpan.endTimeMs).toBe(1791989528341)
    expect(modelSpan.metrics?.ttftMs).toBeNull()
    expect(modelSpan.metrics?.totalTokens).toBe(10658)

    const toolSpan = session.spans[2]
    expect(toolSpan.durationMs).toBe(3)
    expect(toolSpan.startTimeMs).toBe(1791989528344)
    expect(toolSpan.endTimeMs).toBe(1791989528347)
    expect(session.totalDurationMs).toBe(1791989528347 - 1791989522455)
  })

  it('throws a friendly error on empty or invalid input', () => {
    expect(() => parseTraceInput('   ')).toThrow('输入内容为空')
    expect(() => parseTraceInput('{invalid json')).toThrow('解析失败')
  })
})
