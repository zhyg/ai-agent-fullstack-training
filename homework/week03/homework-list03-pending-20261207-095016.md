# week03 作业提交列表（status=0 查询快照）

来源：https://u.geekbang.org/review/lesson/899?article=1025938&class_sku=101178602
采集时间：2026-12-07T09:50:16+08:00
方法：`uv run scripts/get_homework_user_list.py --page N`（article_id 为 null），逐页直到空页，再按 article_id 1025938 拆出本周记录。
范围：查询 status=0，平台返回全部记录。记录 status 只有 1 已提交、2 批改后已提交、8 已批改；脚本再排除 8，快照只留 1 和 2。
记录数：3；各页数量：[3]

| 序号 | 学员 | 学号 | 记录 | 状态 | 链接 |
|---:|---|---|---:|---:|---|
| 1 | jensen | G20247585010117 | 19617 | 2 | 无链接 |
| 2 | 灿若繁星先生 | G20210579070203 | 19613 | 1 | [链接1](https://github.com/canyuda/agentStudyCodeProject/tree/main/homework/03-guarded-harness) |
| 3 | fuyu-fwj | G20210447120132 | 19604 | 1 | [链接1](https://gitee.com/nd-fuyu/geek-ai/tree/master/week3/smolagents-main) |

## 完整提交原文

### 1. jensen｜G20247585010117

记录 ID：19617；状态：2

### 产物

| 内容 | 路径 |
|---|---|
| 完整运行日志 | [runs/delivery/real_run_after_fix/run.log](./runs/delivery/real_run_after_fix/run.log) |
| 真实模型请求/响应轨迹 | [model_trace.jsonl](./runs/delivery/real_run_after_fix/model_trace.jsonl) |
| 模型改动 Diff | [workspace.diff](./runs/delivery/real_run_after_fix/workspace.diff) |
| 测试结果 | [test_result.txt](./runs/delivery/real_run_after_fix/test_result.txt) |
| 审计黑匣子 | [audit.jsonl](./runs/delivery/real_run_after_fix/audit.jsonl) |
| 状态快照 | [state.json](./runs/delivery/real_run_after_fix/state.json) |
| 单测回归（56 passed / 2 skipped） | [test_after_fix.log](./runs/delivery/test_after_fix.log) |

### 2. 灿若繁星先生｜G20210579070203

记录 ID：19613；状态：1

https://github.com/canyuda/agentStudyCodeProject/tree/main/homework/03-guarded-harness

### 3. fuyu-fwj｜G20210447120132

记录 ID：19604；状态：1

https://gitee.com/nd-fuyu/geek-ai/tree/master/week3/smolagents-main
