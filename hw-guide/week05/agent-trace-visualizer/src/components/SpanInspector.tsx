import { useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Wrench,
  X,
} from 'lucide-react'
import {
  formatDuration,
  formatThroughput,
  formatTimestampMs,
  formatTokens,
} from '../parsers/metrics'
import type { TraceSpan } from '../types/trace'

interface SpanInspectorProps {
  span: TraceSpan
  allSpans: TraceSpan[]
  onSelectSpan: (spanId: string) => void
  onClose: () => void
  hasPrev: boolean
  hasNext: boolean
  onPrev: () => void
  onNext: () => void
}

type InspectorTab = 'overview' | 'preview' | 'raw'

const ROLE_LABEL: Record<TraceSpan['type'], string> = {
  input: '用户',
  model: '助手',
  tool: '工具',
}

const STATUS_LABEL: Record<TraceSpan['status'], string> = {
  completed: '已完成',
  error: '执行失败',
  aborted: '已中断',
  running: '运行中',
}

function formatBlock(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export function SpanInspector({
  span,
  allSpans,
  onSelectSpan,
  onClose,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
}: SpanInspectorProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('overview')
  const [thinkingOpen, setThinkingOpen] = useState(true)
  const [copied, setCopied] = useState(false)

  const parentSpan = span.parentId ? allSpans.find((item) => item.id === span.parentId) : undefined
  const childSpans = allSpans.filter((item) => item.parentId === span.id)

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard unavailable in some environments
    }
  }

  return (
    <aside className="inspector-pane" aria-label="调用详情面板">
      <div className="inspector-header">
        <div className="inspector-title-group">
          <span className={`role-badge role-${span.type}`}>{ROLE_LABEL[span.type]}</span>
          <span className="inspector-position">
            第 {span.turnIndex} 轮 · 第 {span.stepIndex} 步
          </span>
        </div>

        <div className="inspector-nav">
          <button
            type="button"
            className="icon-btn"
            aria-label="上一条调用"
            disabled={!hasPrev}
            onClick={onPrev}
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="下一条调用"
            disabled={!hasNext}
            onClick={onNext}
          >
            <ChevronRight size={15} />
          </button>
          <button type="button" className="icon-btn" aria-label="关闭详情面板" onClick={onClose}>
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="inspector-tabs" role="tablist" aria-label="详情视图">
        {(
          [
            { id: 'overview', label: '概述' },
            { id: 'preview', label: '预览' },
            { id: 'raw', label: '原始内容' },
          ] as Array<{ id: InspectorTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`inspector-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="inspector-body">
        {span.errorMessage && (
          <div className="inspector-error-banner" role="alert">
            <AlertTriangle size={15} />
            <div>
              <strong>{span.unclosed ? '调用未正常闭合' : '调用执行异常'}</strong>
              <p>{span.errorMessage}</p>
            </div>
          </div>
        )}

        {activeTab === 'overview' && (
          <div className="overview-stack">
            <dl className="meta-grid">
              <div className="meta-row">
                <dt>来源</dt>
                <dd>
                  {span.requestSeq ? (
                    `请求 #${span.requestSeq}`
                  ) : parentSpan ? (
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => onSelectSpan(parentSpan.id)}
                    >
                      来自 第 {parentSpan.turnIndex} 轮 · 第 {parentSpan.stepIndex} 步 ({parentSpan.name})
                    </button>
                  ) : (
                    span.id
                  )}
                </dd>
              </div>
              <div className="meta-row">
                <dt>{span.type === 'tool' ? '工具名称' : span.type === 'model' ? '模型名称' : '类型'}</dt>
                <dd className="mono">{span.name}</dd>
              </div>
              <div className="meta-row">
                <dt>状态</dt>
                <dd>
                  <span className={`status-inline status-${span.status}`}>
                    {STATUS_LABEL[span.status]}
                  </span>
                </dd>
              </div>
              <div className="meta-row">
                <dt>Token</dt>
                <dd className="mono">{formatTokens(span.metrics?.totalTokens)}</dd>
              </div>
            </dl>

            <section className="inspector-section">
              <h3 className="section-title">内容预览</h3>

              {span.thinking && (
                <div className="thinking-box">
                  <button
                    type="button"
                    className="thinking-toggle"
                    aria-expanded={thinkingOpen}
                    onClick={() => setThinkingOpen((open) => !open)}
                  >
                    <span>思考</span>
                    {thinkingOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </button>
                  {thinkingOpen && <p className="thinking-text">{span.thinking}</p>}
                </div>
              )}

              {span.summary && !span.thinking && (
                <p className="summary-preview-text">{span.summary}</p>
              )}

              {childSpans.length > 0 && (
                <div className="child-tools-box">
                  <span className="sub-label">触发的工具调用 ({childSpans.length})</span>
                  <ul className="child-tools-list">
                    {childSpans.map((child) => (
                      <li key={child.id}>
                        <button
                          type="button"
                          className="child-tool-link"
                          onClick={() => onSelectSpan(child.id)}
                        >
                          <Wrench size={13} />
                          <span className="child-tool-summary">{child.summary}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section className="inspector-section">
              <h3 className="section-title">请求计时</h3>
              <dl className="meta-grid timing-grid">
                <div className="meta-row">
                  <dt>开始时间</dt>
                  <dd className="mono" data-testid="inspector-start-time">
                    {formatTimestampMs(span.startTimeMs)}
                  </dd>
                </div>
                <div className="meta-row">
                  <dt>总时长</dt>
                  <dd className="mono" data-testid="inspector-duration">
                    {formatDuration(span.durationMs)}
                  </dd>
                </div>
                <div className="meta-row">
                  <dt>首 token 延迟</dt>
                  <dd className="mono">{formatDuration(span.metrics?.ttftMs)}</dd>
                </div>
                <div className="meta-row">
                  <dt>生成</dt>
                  <dd className="mono">{formatDuration(span.metrics?.generationMs)}</dd>
                </div>
                <div className="meta-row">
                  <dt>吞吐量</dt>
                  <dd className="mono">{formatThroughput(span.metrics?.tokensPerSec)}</dd>
                </div>
              </dl>
            </section>
          </div>
        )}

        {activeTab === 'preview' && (
          <div className="preview-stack">
            {span.thinking && (
              <div className="code-card">
                <div className="code-card-header">
                  <span>思考过程</span>
                </div>
                <pre className="code-pre">{span.thinking}</pre>
              </div>
            )}
            {span.input !== undefined && (
              <div className="code-card">
                <div className="code-card-header">
                  <span>输入 / 参数</span>
                </div>
                <pre className="code-pre">{formatBlock(span.input)}</pre>
              </div>
            )}
            {span.output !== undefined && (
              <div className="code-card">
                <div className="code-card-header">
                  <span>输出 / 返回结果</span>
                </div>
                <pre className="code-pre">{formatBlock(span.output)}</pre>
              </div>
            )}
            {!span.thinking && span.input === undefined && span.output === undefined && (
              <p className="muted-empty">该调用仅包含结构化摘要：{span.summary || '（空）'}</p>
            )}
          </div>
        )}

        {activeTab === 'raw' && (
          <div className="raw-stack">
            <div className="code-card">
              <div className="code-card-header">
                <span>原始 JSON（已脱敏）</span>
                <button
                  type="button"
                  className="copy-btn"
                  onClick={() => handleCopy(formatBlock(span.raw ?? span))}
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copied ? '已复制' : '复制'}</span>
                </button>
              </div>
              <pre className="code-pre raw-pre">{formatBlock(span.raw ?? span)}</pre>
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
