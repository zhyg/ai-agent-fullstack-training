# 工作包与任务计划（software-delivery-pm）

## 工作包拆分

| 工作包 | 核心内容 | 主要产物 | 验收标准 |
| :--- | :--- | :--- | :--- |
| **WP1：数据契约与解析脱敏** | 定义 `TraceSession`/`TraceSpan`，实现标准 JSON 与 Pi JSONL 适配、区间合并计时、敏感信息脱敏 | `src/types/trace.ts`<br/>`src/parsers/*`<br/>`scripts/convert_pi_trace.py` | 并行区间不重复累加；未闭合事件正确预警；密钥 100% 打码 |
| **WP2：顶部摘要与三轨泳道图** | 首屏总时长/轮次 KPI、视图模式切换、搜索筛选、原生 SVG 三轨泳道与缩放交互 | `src/components/TopSummaryBar.tsx`<br/>`src/components/SwimlaneMinimap.tsx` | 三轨时间比例正确；点击色块触发选中联动；支持放大缩小 |
| **WP3：时序列表与详情面板** | 时序/瀑布/轮次分组列表、父子缩进、右侧 `概述/预览/原始内容` 检查器与请求计时卡片 | `src/components/StepTimelineList.tsx`<br/>`src/components/SpanInspector.tsx` | 展示开始时间、持续时长与内容摘要；父子调用可互相跳转 |
| **WP4：示例数据、测试与交付文档** | 3 份脱敏示例轨迹、单测与 UI 集成测试、README 与 DESIGN 文档 | `sample-data/*`<br/>`tests/*`<br/>`README.md`, `docs/DESIGN.md` | `npm test` 与 `npm run build` 全通过；无敏感信息泄露 |
