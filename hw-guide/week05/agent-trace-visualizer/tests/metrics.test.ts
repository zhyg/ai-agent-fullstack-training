import { describe, expect, it } from 'vitest'
import {
  computeMergedIntervalDuration,
  computeSessionEnvelope,
  formatDuration,
  formatTimestampMs,
  formatTokens,
  normalizeSpanMetrics,
} from '../src/parsers/metrics'
import type { TraceSpan } from '../src/types/trace'

describe('metrics', () => {
  it('merges overlapping parallel intervals without double-counting duration', () => {
    const duration = computeMergedIntervalDuration([
      { start: 1000, end: 2000 }, // 1000ms
      { start: 1200, end: 2500 }, // overlaps with first -> merged [1000, 2500] = 1500ms
      { start: 4000, end: 4500 }, // disjoint -> +500ms
    ])
    expect(duration).toBe(2000)
  })

  it('computes end-to-end totalDurationMs and distinct turnCount accurately', () => {
    const spans: TraceSpan[] = [
      {
        id: '1',
        turnIndex: 1,
        stepIndex: 1,
        type: 'input',
        name: 'user_input',
        status: 'completed',
        startTimeMs: 1000,
        endTimeMs: 1020,
        durationMs: 20,
        summary: 'hi',
      },
      {
        id: '2',
        turnIndex: 1,
        stepIndex: 2,
        type: 'tool',
        name: 'write',
        status: 'completed',
        startTimeMs: 2000,
        endTimeMs: 3000,
        durationMs: 1000,
        summary: 'write a',
      },
      {
        id: '3',
        turnIndex: 1,
        stepIndex: 3,
        type: 'tool',
        name: 'write',
        status: 'completed',
        startTimeMs: 2100,
        endTimeMs: 3200,
        durationMs: 1100,
        summary: 'write b',
      },
      {
        id: '4',
        turnIndex: 2,
        stepIndex: 1,
        type: 'model',
        name: 'deepseek-reasoner',
        status: 'completed',
        startTimeMs: 5000,
        endTimeMs: 6500,
        durationMs: 1500,
        summary: 'done',
      },
    ]

    const envelope = computeSessionEnvelope(spans)
    expect(envelope.startedAtMs).toBe(1000)
    expect(envelope.endedAtMs).toBe(6500)
    expect(envelope.totalDurationMs).toBe(5500)
    expect(envelope.activeDurationMs).toBe(20 + 1200 + 1500)
    expect(envelope.turnCount).toBe(2)
  })

  it('derives generationMs and tokensPerSec while preserving nulls for missing metrics', () => {
    const derived = normalizeSpanMetrics(3400, {
      outputTokens: 455,
      ttftMs: 1520,
    })
    expect(derived?.generationMs).toBe(1880)
    expect(derived?.tokensPerSec).toBe(242.0)
    expect(derived?.inputTokens).toBeNull()
    expect(derived?.totalTokens).toBeNull()
  })

  it('formats durations, UTC millisecond timestamps, and missing values cleanly', () => {
    expect(formatDuration(85)).toBe('85 ms')
    expect(formatDuration(3400)).toBe('3.40 秒')
    expect(formatDuration(null)).toBe('—')
    expect(formatTokens(null)).toBe('—')
    expect(formatTokens(455)).toBe('455 tok')
    expect(formatTimestampMs(Date.UTC(2026, 9, 7, 0, 5, 27, 707))).toBe('2026-10-07 00:05:27.707')
  })
})
