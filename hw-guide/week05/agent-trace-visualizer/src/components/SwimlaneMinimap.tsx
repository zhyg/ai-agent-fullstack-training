import { useMemo, useState } from 'react'
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import { formatDurationShort, formatRelativeMs } from '../parsers/metrics'
import type { SpanType, TraceSession, TraceSpan } from '../types/trace'

interface SwimlaneMinimapProps {
  session: TraceSession
  matchedIds: Set<string>
  selectedSpanId: string | null
  onSelectSpan: (spanId: string) => void
}

const LANES: Array<{ type: SpanType; label: string; y: number; color: string }> = [
  { type: 'input', label: '输入', y: 12, color: '#22a06b' },
  { type: 'model', label: '模型', y: 36, color: '#7c61d6' },
  { type: 'tool', label: '工具', y: 60, color: '#df852b' },
]

const LANE_Y: Record<SpanType, number> = {
  input: 12,
  model: 36,
  tool: 60,
}

const LANE_COLOR: Record<SpanType, string> = {
  input: '#22a06b',
  model: '#7c61d6',
  tool: '#df852b',
}

export function SwimlaneMinimap({
  session,
  matchedIds,
  selectedSpanId,
  onSelectSpan,
}: SwimlaneMinimapProps) {
  const [zoom, setZoom] = useState(1)
  const [hoveredSpan, setHoveredSpan] = useState<TraceSpan | null>(null)

  const totalMs = Math.max(session.totalDurationMs, 1)
  const svgWidth = Math.round(1000 * zoom)
  const laneHeight = 16
  const svgHeight = 96

  const ticks = useMemo(() => {
    const count = Math.min(12, Math.max(4, Math.round(6 * zoom)))
    return Array.from({ length: count + 1 }, (_, i) => {
      const ratio = i / count
      return {
        x: ratio * svgWidth,
        label: formatDurationShort(ratio * totalMs),
      }
    })
  }, [svgWidth, totalMs, zoom])

  const spanRects = useMemo(() => {
    return session.spans.map((span) => {
      const startRatio = Math.max(0, (span.startTimeMs - session.startedAtMs) / totalMs)
      const durRatio = Math.max(0, span.durationMs / totalMs)
      const x = startRatio * svgWidth
      const width = Math.max(4, durRatio * svgWidth)
      const y = LANE_Y[span.type]
      const isError = span.status === 'error' || span.status === 'aborted'
      const fill = isError ? '#dc2626' : LANE_COLOR[span.type]
      return {
        span,
        x,
        y,
        width,
        fill,
        isError,
      }
    })
  }, [session.spans, session.startedAtMs, svgWidth, totalMs])

  return (
    <section className="minimap-panel" aria-label="全局泳道概览图">
      <div className="minimap-header">
        <div className="minimap-legend">
          <span className="legend-title">全局时间轴泳道</span>
          {LANES.map((lane) => (
            <span key={lane.type} className="legend-item">
              <i className="legend-dot" style={{ backgroundColor: lane.color }} />
              {lane.label}
            </span>
          ))}
          <span className="legend-item">
            <i className="legend-dot" style={{ backgroundColor: '#dc2626' }} />
            异常
          </span>
        </div>

        <div className="minimap-controls">
          {hoveredSpan && (
            <span className="minimap-hover-info">
              <strong>{hoveredSpan.name}</strong> ·{' '}
              {formatRelativeMs(hoveredSpan.startTimeMs, session.startedAtMs)} ·{' '}
              {formatDurationShort(hoveredSpan.durationMs)}
            </span>
          )}
          <div className="zoom-controls" aria-label="时间轴缩放">
            <button
              type="button"
              className="icon-btn"
              title="缩小"
              disabled={zoom <= 1}
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
            >
              <ZoomOut size={13} />
            </button>
            <span className="zoom-label">{zoom.toFixed(1)}x</span>
            <button
              type="button"
              className="icon-btn"
              title="放大"
              disabled={zoom >= 4}
              onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
            >
              <ZoomIn size={13} />
            </button>
            {zoom > 1 && (
              <button
                type="button"
                className="icon-btn"
                title="重置缩放"
                onClick={() => setZoom(1)}
              >
                <RotateCcw size={13} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="minimap-body">
        <div className="minimap-labels" aria-hidden="true">
          {LANES.map((lane) => (
            <span key={lane.type} className="lane-label">
              {lane.label}
            </span>
          ))}
        </div>

        <div className="minimap-scroll">
          <svg
            className="minimap-svg"
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            style={{ width: `${Math.max(100, zoom * 100)}%`, height: `${svgHeight}px` }}
            preserveAspectRatio="none"
            role="img"
            aria-label={`对话时间轴泳道图，总时长 ${formatDurationShort(totalMs)}`}
          >
            {/* Subtle swimlane background rows */}
            {LANES.map((lane) => (
              <rect
                key={lane.type}
                x={0}
                y={lane.y - 2}
                width={svgWidth}
                height={laneHeight + 4}
                fill="#f8fafc"
                rx={3}
              />
            ))}

            {/* Vertical grid lines */}
            {ticks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={tick.x}
                  y1={6}
                  x2={tick.x}
                  y2={80}
                  stroke="#e5e7eb"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                <text
                  x={idx === ticks.length - 1 ? svgWidth - 2 : Math.max(2, tick.x + 2)}
                  y={92}
                  textAnchor={idx === ticks.length - 1 ? 'end' : 'start'}
                  fontSize="10"
                  fill="#94a3b8"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {tick.label}
                </text>
              </g>
            ))}

            {/* Span bars */}
            {spanRects.map(({ span, x, y, width, fill }) => {
              const isSelected = span.id === selectedSpanId
              const isMatched = matchedIds.has(span.id)
              return (
                <g
                  key={span.id}
                  className="minimap-span-group"
                  data-testid={`minimap-span-${span.id}`}
                  onClick={() => onSelectSpan(span.id)}
                  onMouseEnter={() => setHoveredSpan(span)}
                  onMouseLeave={() => setHoveredSpan(null)}
                  style={{ cursor: 'pointer' }}
                >
                  <title>
                    {`[第 ${span.turnIndex} 轮 · 第 ${span.stepIndex} 步] ${span.name}\n` +
                      `开始: ${formatRelativeMs(span.startTimeMs, session.startedAtMs)} | 时长: ${formatDurationShort(span.durationMs)}\n` +
                      `${span.summary}`}
                  </title>
                  <rect
                    x={x}
                    y={y}
                    width={width}
                    height={laneHeight}
                    rx={2}
                    fill={fill}
                    opacity={isMatched ? (isSelected ? 1 : 0.88) : 0.2}
                  />
                  {isSelected && (
                    <rect
                      x={Math.max(1, x - 2)}
                      y={y - 3}
                      width={width + 4}
                      height={laneHeight + 6}
                      rx={4}
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth={2}
                    />
                  )}
                </g>
              )
            })}
          </svg>
        </div>
      </div>
    </section>
  )
}
