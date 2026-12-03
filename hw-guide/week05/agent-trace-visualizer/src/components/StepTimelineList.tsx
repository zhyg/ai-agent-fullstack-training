import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  Sparkles,
  Wrench,
} from 'lucide-react'
import {
  computeSessionEnvelope,
  formatDuration,
  formatDurationShort,
  formatRelativeMs,
} from '../parsers/metrics'
import type { TraceSession, TraceSpan, ViewMode } from '../types/trace'

interface StepTimelineListProps {
  session: TraceSession
  spans: TraceSpan[]
  viewMode: ViewMode
  selectedSpanId: string | null
  onSelectSpan: (spanId: string) => void
}

function SpanIcon({ span }: { span: TraceSpan }) {
  if (span.status === 'error' || span.status === 'aborted') {
    return <AlertCircle size={15} className="span-icon icon-error" />
  }
  if (span.type === 'input') {
    return <MessageSquare size={15} className="span-icon icon-input" />
  }
  if (span.type === 'model') {
    return <Sparkles size={15} className="span-icon icon-model" />
  }
  return <Wrench size={15} className="span-icon icon-tool" />
}

export function StepTimelineList({
  session,
  spans,
  viewMode,
  selectedSpanId,
  onSelectSpan,
}: StepTimelineListProps) {
  const rowRefs = useRef<Map<string, HTMLElement>>(new Map())
  const [collapsedTurns, setCollapsedTurns] = useState<Set<number>>(new Set())

  useEffect(() => {
    if (!selectedSpanId) return
    const el = rowRefs.current.get(selectedSpanId)
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
  }, [selectedSpanId])

  const totalMs = Math.max(session.totalDurationMs, 1)

  const groupedByTurn = useMemo(() => {
    const map = new Map<number, TraceSpan[]>()
    for (const span of spans) {
      const list = map.get(span.turnIndex) ?? []
      list.push(span)
      map.set(span.turnIndex, list)
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a - b)
      .map(([turnIndex, turnSpans]) => {
        const envelope = computeSessionEnvelope(turnSpans)
        const errorCount = turnSpans.filter(
          (s) => s.status === 'error' || s.status === 'aborted',
        ).length
        return {
          turnIndex,
          spans: turnSpans,
          durationMs: envelope.totalDurationMs,
          errorCount,
        }
      })
  }, [spans])

  const toggleTurn = (turnIndex: number) => {
    setCollapsedTurns((prev) => {
      const next = new Set(prev)
      if (next.has(turnIndex)) next.delete(turnIndex)
      else next.add(turnIndex)
      return next
    })
  }

  if (spans.length === 0) {
    return (
      <div className="timeline-empty" role="status">
        <p>当前筛选条件下没有匹配的调用记录。</p>
      </div>
    )
  }

  const renderRow = (span: TraceSpan) => {
    const isSelected = span.id === selectedSpanId
    const isChildTool = span.type === 'tool' && Boolean(span.parentId)
    const isError = span.status === 'error' || span.status === 'aborted'
    const startPct = Math.min(
      98,
      Math.max(0, ((span.startTimeMs - session.startedAtMs) / totalMs) * 100),
    )
    const widthPct = Math.min(
      100 - startPct,
      Math.max(1.5, (span.durationMs / totalMs) * 100),
    )

    return (
      <button
        key={span.id}
        ref={(node) => {
          if (node) rowRefs.current.set(span.id, node)
          else rowRefs.current.delete(span.id)
        }}
        type="button"
        data-testid={`timeline-row-${span.id}`}
        className={`timeline-row type-${span.type} ${isSelected ? 'selected' : ''} ${
          isChildTool ? 'is-child' : ''
        } ${isError ? 'is-error' : ''}`}
        onClick={() => onSelectSpan(span.id)}
      >
        <div className="row-rail" aria-hidden="true">
          <span className={`rail-dot dot-${isError ? 'error' : span.type}`} />
        </div>

        <div className="row-main">
          <div className="row-content-line">
            <SpanIcon span={span} />
            <span className="row-step-badge">
              T{span.turnIndex}·#{span.stepIndex}
            </span>
            {span.type === 'tool' && <span className="row-tool-name">{span.name}</span>}
            <span className="row-summary" title={span.summary}>
              {span.type === 'tool' && span.summary.startsWith(`${span.name} `)
                ? span.summary.slice(span.name.length + 1)
                : span.summary || span.name}
            </span>
            {isError && (
              <span className="status-tag status-error">
                {span.unclosed ? '未闭合' : span.status === 'aborted' ? '已中断' : '失败'}
              </span>
            )}
          </div>

          {viewMode === 'duration' && (
            <div className="row-waterfall-track" aria-hidden="true">
              <div
                className={`row-waterfall-bar bar-${isError ? 'error' : span.type}`}
                style={{ left: `${startPct}%`, width: `${widthPct}%` }}
              />
            </div>
          )}
        </div>

        <div className="row-timing">
          <span className="row-start-rel">
            {formatRelativeMs(span.startTimeMs, session.startedAtMs)}
          </span>
          <span className="row-duration">{formatDurationShort(span.durationMs)}</span>
        </div>
      </button>
    )
  }

  return (
    <div className="timeline-list" role="list" aria-label="调用时序列表">
      {viewMode === 'turns' ? (
        groupedByTurn.map((group) => {
          const isCollapsed = collapsedTurns.has(group.turnIndex)
          return (
            <div key={group.turnIndex} className="turn-group">
              <button
                type="button"
                className="turn-group-header"
                aria-expanded={!isCollapsed}
                onClick={() => toggleTurn(group.turnIndex)}
              >
                <span className="turn-group-title">
                  {isCollapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                  <strong>第 {group.turnIndex} 轮</strong>
                  <span className="turn-meta">{group.spans.length} 次调用</span>
                  {group.errorCount > 0 && (
                    <span className="status-tag status-error">{group.errorCount} 异常</span>
                  )}
                </span>
                <span className="turn-duration">{formatDuration(group.durationMs)}</span>
              </button>
              {!isCollapsed && (
                <div className="turn-group-body">{group.spans.map(renderRow)}</div>
              )}
            </div>
          )
        })
      ) : (
        <div className="flat-timeline-body">{spans.map(renderRow)}</div>
      )}
    </div>
  )
}
