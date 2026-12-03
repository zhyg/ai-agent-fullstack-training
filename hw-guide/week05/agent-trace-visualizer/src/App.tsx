import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Upload, X } from 'lucide-react'
import { SpanInspector } from './components/SpanInspector'
import { StepTimelineList } from './components/StepTimelineList'
import { SwimlaneMinimap } from './components/SwimlaneMinimap'
import { TopSummaryBar } from './components/TopSummaryBar'
import { loadSampleSession, SAMPLE_DATASETS } from './data/samples'
import { parseTraceInput } from './parsers'
import { computeSessionStats } from './parsers/metrics'
import type { FilterType, TraceSession, TraceSpan, ViewMode } from './types/trace'

function matchesSearch(span: TraceSpan, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true
  const haystack = [
    span.name,
    span.summary,
    span.thinking ?? '',
    span.errorMessage ?? '',
    typeof span.input === 'string' ? span.input : JSON.stringify(span.input ?? ''),
    typeof span.output === 'string' ? span.output : JSON.stringify(span.output ?? ''),
  ]
    .join(' ')
    .toLowerCase()
  return haystack.includes(normalizedQuery)
}

function defaultSelectedSpanId(session: TraceSession): string | null {
  const preferred =
    session.spans.find((s) => s.type === 'model' && Boolean(s.thinking)) ?? session.spans[0]
  return preferred ? preferred.id : null
}

export function App() {
  const [selectedSampleId, setSelectedSampleId] = useState<string>(SAMPLE_DATASETS[0].id)
  const [session, setSession] = useState<TraceSession>(() =>
    loadSampleSession(SAMPLE_DATASETS[0].id),
  )
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(() =>
    defaultSelectedSpanId(loadSampleSession(SAMPLE_DATASETS[0].id)),
  )
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('duration')
  const [filterType, setFilterType] = useState<FilterType>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [importError, setImportError] = useState<string | null>(null)
  const [isDraggingFile, setIsDraggingFile] = useState(false)

  const stats = useMemo(() => computeSessionStats(session), [session])

  const filteredSpans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return session.spans.filter((span) => {
      if (filterType === 'error') {
        if (span.status !== 'error' && span.status !== 'aborted') return false
      } else if (filterType !== 'all' && span.type !== filterType) {
        return false
      }
      return matchesSearch(span, q)
    })
  }, [session.spans, filterType, searchQuery])

  const matchedIds = useMemo(
    () => new Set(filteredSpans.map((span) => span.id)),
    [filteredSpans],
  )

  const selectedSpan = useMemo(
    () => session.spans.find((s) => s.id === selectedSpanId) ?? null,
    [session.spans, selectedSpanId],
  )

  const selectedFilteredIndex = useMemo(
    () => filteredSpans.findIndex((s) => s.id === selectedSpanId),
    [filteredSpans, selectedSpanId],
  )

  const handleSelectSample = useCallback((sampleId: string) => {
    const loaded = loadSampleSession(sampleId)
    setSelectedSampleId(sampleId)
    setSession(loaded)
    setSelectedSpanId(defaultSelectedSpanId(loaded))
    setInspectorOpen(true)
    setFilterType('all')
    setSearchQuery('')
    setImportError(null)
  }, [])

  const handleUploadFile = useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const text = typeof reader.result === 'string' ? reader.result : ''
        const parsed = parseTraceInput(text, file.name)
        setSession(parsed)
        setSelectedSampleId('custom')
        setSelectedSpanId(defaultSelectedSpanId(parsed))
        setInspectorOpen(true)
        setFilterType('all')
        setSearchQuery('')
        setImportError(null)
      } catch (err) {
        setImportError(err instanceof Error ? err.message : '无法解析该轨迹文件')
      }
    }
    reader.onerror = () => {
      setImportError('读取文件失败，请重试')
    }
    reader.readAsText(file, 'utf-8')
  }, [])

  const handleSelectSpan = useCallback((spanId: string) => {
    setSelectedSpanId(spanId)
    setInspectorOpen(true)
  }, [])

  const handlePrevSpan = useCallback(() => {
    if (selectedFilteredIndex > 0) {
      setSelectedSpanId(filteredSpans[selectedFilteredIndex - 1].id)
    }
  }, [filteredSpans, selectedFilteredIndex])

  const handleNextSpan = useCallback(() => {
    if (selectedFilteredIndex >= 0 && selectedFilteredIndex < filteredSpans.length - 1) {
      setSelectedSpanId(filteredSpans[selectedFilteredIndex + 1].id)
    }
  }, [filteredSpans, selectedFilteredIndex])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        handlePrevSpan()
      } else if (event.key === 'ArrowDown') {
        event.preventDefault()
        handleNextSpan()
      } else if (event.key === 'Escape') {
        setInspectorOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handlePrevSpan, handleNextSpan])

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault()
    setIsDraggingFile(true)
  }

  const handleDragLeave = (event: React.DragEvent) => {
    if (event.currentTarget === event.target) {
      setIsDraggingFile(false)
    }
  }

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault()
    setIsDraggingFile(false)
    const file = event.dataTransfer.files?.[0]
    if (file) {
      handleUploadFile(file)
    }
  }

  return (
    <div
      className="app-shell"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <TopSummaryBar
        session={session}
        stats={stats}
        samples={SAMPLE_DATASETS}
        selectedSampleId={selectedSampleId}
        onSelectSample={handleSelectSample}
        onUploadFile={handleUploadFile}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        filterType={filterType}
        onChangeFilterType={setFilterType}
        searchQuery={searchQuery}
        onChangeSearchQuery={setSearchQuery}
        matchedCount={filteredSpans.length}
      />

      {importError && (
        <div className="alert-banner alert-error" role="alert">
          <AlertTriangle size={15} />
          <span>{importError}</span>
          <button
            type="button"
            className="icon-btn"
            aria-label="关闭错误提示"
            onClick={() => setImportError(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {session.warnings && session.warnings.length > 0 && (
        <div className="alert-banner alert-warning" role="status">
          <AlertTriangle size={15} />
          <span>解析提示：{session.warnings.join('；')}</span>
        </div>
      )}

      <SwimlaneMinimap
        session={session}
        matchedIds={matchedIds}
        selectedSpanId={selectedSpanId}
        onSelectSpan={handleSelectSpan}
      />

      <main className={`workspace-grid ${inspectorOpen && selectedSpan ? 'with-inspector' : ''}`}>
        <section className="timeline-pane" aria-label="对话执行轨迹">
          <StepTimelineList
            session={session}
            spans={filteredSpans}
            viewMode={viewMode}
            selectedSpanId={selectedSpanId}
            onSelectSpan={handleSelectSpan}
          />
        </section>

        {inspectorOpen && selectedSpan && (
          <SpanInspector
            span={selectedSpan}
            allSpans={session.spans}
            onSelectSpan={handleSelectSpan}
            onClose={() => setInspectorOpen(false)}
            hasPrev={selectedFilteredIndex > 0}
            hasNext={selectedFilteredIndex >= 0 && selectedFilteredIndex < filteredSpans.length - 1}
            onPrev={handlePrevSpan}
            onNext={handleNextSpan}
          />
        )}
      </main>

      {isDraggingFile && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-overlay-card">
            <Upload size={28} />
            <strong>松开即可导入轨迹文件</strong>
            <p>支持标准 Trace JSON 与 Pi JSONL 事件流（自动脱敏）</p>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
