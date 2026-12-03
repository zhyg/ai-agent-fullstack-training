import ragDemoRaw from '../../sample-data/rag-demo-trace.json?raw'
import errorRetryRaw from '../../sample-data/error-retry-trace.json?raw'
import piSessionRaw from '../../sample-data/pi-session-sample.jsonl?raw'
import { parseTraceInput } from '../parsers'
import type { TraceSession } from '../types/trace'

export interface SampleDataset {
  id: string
  label: string
  badge: string
  description: string
  fileName: string
  raw: string
}

export const SAMPLE_DATASETS: SampleDataset[] = [
  {
    id: 'rag-demo',
    label: 'rag_demo 语料构建（多轮 + 并行工具）',
    badge: 'DeepSeek Harness',
    description: '2 轮完整会话、19 次调用，包含思考过程、并行 write、bash 检查与精细计时指标。',
    fileName: 'rag-demo-trace.json',
    raw: ragDemoRaw,
  },
  {
    id: 'error-retry',
    label: '订单测试排障（报错 + 自动修复）',
    badge: 'Codex',
    description: '演示工具失败高亮、并行读取代码与文档定位根因、修改后复测通过的完整轨迹。',
    fileName: 'error-retry-trace.json',
    raw: errorRetryRaw,
  },
  {
    id: 'pi-jsonl',
    label: 'Pi Agent 原始 JSONL 事件流',
    badge: 'Pi JSONL',
    description: '直接解析课程 Pi Agent 原始 JSONL 事件流（turn_start / message_end / tool_execution_*）。',
    fileName: 'pi-session-sample.jsonl',
    raw: piSessionRaw,
  },
]

export function loadSampleSession(sampleId: string): TraceSession {
  const sample = SAMPLE_DATASETS.find((item) => item.id === sampleId) ?? SAMPLE_DATASETS[0]
  return parseTraceInput(sample.raw, sample.fileName)
}
