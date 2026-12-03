# Agent Trace Visualizer（Agent 对话轨迹图可视化）

AI Agent 全栈工程师训练营·第五周作业参考实现。通过 **顶部三轨泳道概览图 + 中部时序调用列表 + 右侧调用详情检查器** 的三区联动工作台，直观展示一次完整 Agent 对话的总运行时长、对话轮次、各次调用的开始时间、持续时长、先后/父子关系及内容详情。

---

## 核心功能

- **会话总览指标**：首屏展示端到端总运行时长（附带合并并行后的有效执行时长）、对话轮次、模型/工具调用次数、总 Token 及异常计数。
- **三轨全局泳道图（SVG Minimap）**：按 `输入 / 模型 / 工具` 三条泳道线性映射毫秒级时间轴，异常调用标红；支持时间轴缩放、悬浮预览与点击定位。
- **多视图时序列表**：支持 `时长`（瀑布耗时条）、`轮次`（按 Turn 分组折叠）、`调用`（平铺序列表）三种视图，支持类型筛选与全文搜索。
- **调用详情检查器（Inspector）**：展示 `第 X 轮 · 第 Y 步`、父子调用一键跳转、`概述 / 预览 / 原始内容` 三标签页、可折叠思考过程及精细请求计时（毫秒级开始时间、总时长、首 token 延迟、生成时长、吞吐量）。
- **多源解析与自动脱敏**：内置 3 份脱敏示例轨迹开箱即用，同时支持拖拽上传或点击导入标准 `TraceSession JSON` 与 Pi Agent 原始 `JSONL` 事件流；解析入口自动对 API Key、Bearer Token 等敏感信息打码。

---

## 环境依赖

- Node.js `>= 20`（测试验证环境：Node.js v22 + npm 10）
- Python `>= 3.10`（仅使用可选离线日志转换脚本 `scripts/convert_pi_trace.py` 时需要，无第三方 Python 依赖）

---

## 快速开始

```bash
cd agent-trace-visualizer
npm install
npm run dev
```

启动后访问终端输出的地址（默认 `http://localhost:5173`），无需配置任何 API Key 即可直接浏览内置的 3 份示例对话轨迹。

### 常用命令

```bash
npm test          # 运行单元测试与 UI 集成测试（Vitest）
npm run typecheck # 运行 TypeScript 严格类型检查
npm run build     # 构建生产包（dist/）
npm run preview   # 预览生产构建产物
```

### 使用说明

1. **切换示例数据**：通过顶部下拉框切换 `DeepSeek Harness`（多轮+并行工具）、`Codex`（异常排障与修复）、`Pi JSONL`（原始事件流）三份内置样本。
2. **导入本地轨迹**：点击右上角「导入 JSON / JSONL」或直接将文件拖入页面，支持标准 `TraceSession JSON` 与 Pi JSONL 日志。
3. **三区联动定位**：点击泳道图任意色块或时序列表任意行，右侧面板同步展示详情；支持键盘 `↑` / `↓` 切换调用、`Esc` 关闭详情面板。
4. **离线转换 Pi 日志（可选）**：
   ```bash
   python3 scripts/convert_pi_trace.py sample-data/pi-session-sample.jsonl \
     --output /tmp/pi-converted.json \
     --title "Pi 会话轨迹" \
     --anonymize-paths
   ```

---

## 界面预览

### 1. 多轮对话与并行工具调用（三区联动总览）
![多轮对话与并行工具总览](./docs/media/01-overview-rag-demo.png)

### 2. 轮次分组视图与异常排障高亮
![轮次分组与异常高亮](./docs/media/02-error-retry-turns.png)

### 3. 导入真实课程 Pi JSONL 日志（316 行事件流）
![真实 Pi JSONL 导入效果](./docs/media/03-real-pi-jsonl-import.png)

---

## 目录结构

```text
agent-trace-visualizer/
├── README.md                     # 项目说明与运行指南
├── docs/DESIGN.md                # 轨迹图信息定义、设计思路与实现说明
├── plans/ & design/ & check/     # software-delivery 流程产物（工作包/架构/状态记录）
├── sample-data/                  # 3 份脱敏示例轨迹（JSON & Pi JSONL）
├── scripts/convert_pi_trace.py   # Pi JSONL 离线转换与脱敏脚本
├── src/
│   ├── types/trace.ts            # TraceSession / TraceSpan 数据模型
│   ├── parsers/                  # 标准 JSON / Pi JSONL 解析器、指标统计与脱敏器
│   ├── data/samples.ts           # 内置示例数据加载器
│   ├── components/               # TopSummaryBar / SwimlaneMinimap / StepTimelineList / SpanInspector
│   └── styles/app.css            # 工作台样式
└── tests/                        # 脱敏、指标、解析与 UI 联动测试
```

---

## 安全与脱敏说明

- 仓库内所有示例数据均已脱敏，不含任何真实 API Key、Token 或本机敏感路径。
- 前端解析器与 Python 转换脚本均内置敏感字段键名与正则打码规则，并在 `tests/sanitizer.test.ts` 中覆盖验证。
