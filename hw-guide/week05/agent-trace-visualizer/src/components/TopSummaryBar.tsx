import { useRef } from 'react'
import {
  Activity,
  AlertTriangle,
  Clock,
  Cpu,
  Layers,
  ListOrdered,
  Search,
  Upload,
  Wrench,
  X,
} from 'lucide-react'
import type { SampleDataset } from '../data/samples'
import { formatDuration, formatTokens } from '../parsers/metrics'
import type { FilterType, SessionStats, TraceSession, ViewMode } from '../types/trace'

interface TopSummaryBarProps {
  session: TraceSession
  stats: SessionStats
  samples: SampleDataset[]
  selectedSampleId: string
  onSelectSample: (sampleId: string) => void
  onUploadFile: (file: File) => void
  viewMode: ViewMode
  onChangeViewMode: (mode: ViewMode) => void
  filterType: FilterType
  onChangeFilterType: (filter: FilterType) => void
  searchQuery: string
  onChangeSearchQuery: (q: string) => void
  matchedCount: number
}

const VIEW_MODES: Array<{ id: ViewMode; label: string; icon: typeof Clock }> = [
  { id: 'duration', label: '时长', icon: Clock },
  { id: 'turns', label: '轮次', icon: Layers },
  { id: 'calls', label: '调用', icon: ListOrdered },
]

export function TopSummaryBar({
  session,
  stats,
  samples,
  selectedSampleId,
  onSelectSample,
  onUploadFile,
  viewMode,
  onChangeViewMode,
  filterType,
  onChangeFilterType,
  searchQuery,
  onChangeSearchQuery,
  matchedCount,
}: TopSummaryBarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      onUploadFile(file)
      event.target.value = ''
    }
  }

  return (
    <header className="top-header">
      <div className="header-brand-row">
        <div className="brand-left">
          <div className="brand-mark" aria-hidden="true">
            <Activity size={17} />
          </div>
          <div className="brand-title-group">
            <div className="brand-title-line">
              <h1>Agent 对话轨迹图</h1>
              <span className="agent-pill">{session.agent}</span>
              {session.model && <span className="model-pill">{session.model}</span>}
            </div>
            <p className="session-subtitle" title={session.title}>
              {session.title}
            </p>
          </div>
        </div>

        <div className="header-actions">
          <label className="sample-select-wrap" aria-label="选择示例轨迹">
            <select
              className="sample-select"
              value={selectedSampleId}
              onChange={(e) => onSelectSample(e.target.value)}
            >
              {samples.map((sample) => (
                <option key={sample.id} value={sample.id}>
                  [{sample.badge}] {sample.label}
                </option>
              ))}
              {selectedSampleId === 'custom' && (
                <option value="custom">[已导入] {session.title}</option>
              )}
            </select>
          </label>

          <button
            type="button"
            className="upload-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} />
            <span>导入 JSON / JSONL</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.jsonl,application/json,text/plain"
            className="sr-only"
            aria-label="上传轨迹文件"
            onChange={handleFileChange}
          />
        </div>
      </div>

      <div className="kpi-strip" aria-label="会话核心指标">
        <div
          className="kpi-card"
          title={`端到端跨度 ${formatDuration(stats.totalDurationMs)}；有效执行（合并并行）${formatDuration(stats.activeDurationMs)}`}
        >
          <span className="kpi-label">
            <Clock size={13} /> 总运行时长
          </span>
          <strong className="kpi-value" data-testid="kpi-total-duration">
            {formatDuration(stats.totalDurationMs)}
          </strong>
          <span className="kpi-sub">有效执行 {formatDuration(stats.activeDurationMs)}</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">
            <Layers size={13} /> 对话轮次
          </span>
          <strong className="kpi-value" data-testid="kpi-turn-count">
            {stats.turnCount} 轮
          </strong>
          <span className="kpi-sub">共 {stats.totalCalls} 次调用</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">
            <Cpu size={13} /> 模型调用
          </span>
          <strong className="kpi-value">{stats.modelCalls} 次</strong>
          <span className="kpi-sub">耗时 {formatDuration(stats.modelDurationMs)}</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">
            <Wrench size={13} /> 工具调用
          </span>
          <strong className="kpi-value">{stats.toolCalls} 次</strong>
          <span className="kpi-sub">耗时 {formatDuration(stats.toolDurationMs)}</span>
        </div>

        <div className="kpi-card">
          <span className="kpi-label">总 Token</span>
          <strong className="kpi-value">{formatTokens(stats.totalTokens)}</strong>
          <span className="kpi-sub">
            {stats.errorCalls > 0 ? (
              <span className="kpi-error-text">
                <AlertTriangle size={12} /> {stats.errorCalls} 次异常
              </span>
            ) : (
              '全部正常完成'
            )}
          </span>
        </div>
      </div>

      <div className="toolbar-row">
        <div className="toolbar-left">
          <div className="segmented-control" role="tablist" aria-label="轨迹视图模式">
            {VIEW_MODES.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={viewMode === id}
                className={`seg-btn ${viewMode === id ? 'active' : ''}`}
                onClick={() => onChangeViewMode(id)}
              >
                <Icon size={14} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="filter-chips" role="group" aria-label="调用类型过滤">
            {(
              [
                { id: 'all', label: `全部 (${stats.totalCalls})` },
                { id: 'input', label: `输入 (${stats.inputCalls})` },
                { id: 'model', label: `模型 (${stats.modelCalls})` },
                { id: 'tool', label: `工具 (${stats.toolCalls})` },
                { id: 'error', label: `异常 (${stats.errorCalls})` },
              ] as Array<{ id: FilterType; label: string }>
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                className={`filter-chip chip-${chip.id} ${filterType === chip.id ? 'active' : ''}`}
                onClick={() => onChangeFilterType(chip.id)}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <div className="search-box">
          <Search size={14} className="search-icon" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder="搜索工具、内容、思考过程..."
            aria-label="搜索调用记录"
          />
          {searchQuery && (
            <>
              <span className="search-count">{matchedCount} 条</span>
              <button
                type="button"
                className="search-clear"
                aria-label="清空搜索"
                onClick={() => onChangeSearchQuery('')}
              >
                <X size={13} />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
