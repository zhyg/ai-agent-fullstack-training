# 架构与数据契约设计（software-delivery-architect）

## 架构决策

- **形态**：本地单页 Web 应用（React 19 + TypeScript + Vite 6），零后端启动；附带 Python 离线转换脚本。
- **渲染分层**：
  - 数据层（`src/parsers`）：解析 → 归一化 → 区间统计 → 脱敏；
  - 状态层（`src/App.tsx`）：管理当前 `session`、`selectedSpanId`、`viewMode`、`filterType`、`searchQuery`；
  - 展示层（`src/components`）：顶部 KPI/工具栏、SVG 泳道概览、时序列表、详情检查器四组件解耦。
- **关键不变量**：
  1. `totalDurationMs = max(endTimeMs) - min(startTimeMs)`，与并行调用数无关；
  2. `activeDurationMs` 采用区间合并（Union of Intervals）计算；
  3. 缺失统计项保留 `null`，渲染层统一格式化为 `—`；
  4. 所有外部输入统一经过 `redactSensitiveData`。
