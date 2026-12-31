# AI Agent 全栈工程师训练营 - 作业八 交付索引（软件工厂四课实战）

- **工程目录**：`course_code/week07/7-3/course-kit/`
- **本地 DeerFlow 部署**：`/home/zhangyangong/workspace/deer-flow-class`（提交 `da72cebebc898691c150e426098b8978cdbaca82`，Gateway `http://127.0.0.1:8001`）
- **教学 GitHub 仓库**：`https://github.com/zhyg/sw-factory-course`
  - C0 基线 SHA：`dab6683426a249d0e7ecc642e7c822985334723f`
  - Issue #1：`https://github.com/zhyg/sw-factory-course/issues/1`
  - 草稿 PR #2：`https://github.com/zhyg/sw-factory-course/pull/2`（按作业要求不合并）
- **环境登记表（脱敏）**：`runs/submissions/environment-record.csv`

---

## 第 1 课：需求分析规则（25 分）
- **核心改动**：`skills/requirements/SKILL.md`（`ask_when_missing: true` + 正文写入“关键条件未确认时记录问题，不进入实现”），差异见 `runs/submissions/l1-skill.diff`。
- **离线三样例验收**（全部 `check-plan` 返回 `passed=true`）：
  - `runs/l1-complete/`：`status=ready, version=1, allowed_values=[low, medium, high]`
  - `runs/l1-missing/`：`status=needs_clarification, open_questions=["请确认 priority 合法值"]`
  - `runs/l1-change/`：`status=ready, version=2, allowed_values=[low, medium, high, urgent]`（仅独立保存，后续课程沿用 C1）
- **真实 DeerFlow 多轮补答线程**：`runs/l1-deerflow-live/live-clarification.json`（`thread_id=15cfde4b-0c09-4fd2-871c-0de2d10def7f`，2 轮 run 均 `success`，总计 `39,394` tokens）。
- **提交清单**：`runs/submissions/submission-l1.json`

## 第 2 课：角色与 GitHub 事件（25 分）
- **核心改动**：`roles/product.json`（移除 `repo.write`，`allow_authors_bypass_mention: false`，保留其余契约），差异见 `runs/submissions/l2-product.diff`。
- **离线验收**：
  - `course.py check-role` → `passed=true`
  - `runs/l2-allowed/` → `accepted=true, reason=accepted`
  - `runs/l2-negative/` → `accepted=false, reason=missing_mention`
  - `runs/l2-unauthorized/` → `accepted=false, reason=unauthorized_author`
  - `runs/l2-handoff/` → `status=ready, requirement_version=1`，含 3 个产物引用，保留 `run_id=null` / `deerflow_run_created=false`。
- **真实 DeerFlow 联调**：
  - 只读 GitHub MCP v2.2.0 验证：`runs/l2-mcp-verify/mcp-verify.json`（`product` 真实调用 `github-app_issue_read` 与 `github-app_get_file_contents`）。
  - 真实评论 + 本地 HMAC-SHA256 签名 Webhook 验证：`runs/l2-deerflow-webhook/webhook-verification.json`（错签名 401；正例 `issuecomment-8250660636` 触发 `fired_agents=["product"]`, `run_id=cba5a092-1fcf-4c2b-93f8-f7b82e41d4e6`；负例 `issuecomment-8250660975` 跳过 `mention required for @course-factory-bot` 且 run 数保持 `1 -> 1`；未授权作者跳过）。
  - 事件记录副本：`runs/submissions/l2-event-record-positive.json`、`runs/submissions/l2-event-record-negative.json`；绑定映射说明：`runs/submissions/l2-binding-notes.md`（诚实注明未注册公网 GitHub App 隧道与 PEM）。
- **提交清单**：`runs/submissions/submission-l2.json`

## 第 3 课：实现筛选并证明结果（25 分）
- **独立工作区与基线**：`work/lesson-03/`（由 `C2` 创建，根目录 `app/tickets.py` 保持 C0 不动）；`runs/l3-baseline/` 6/6 基线通过。
- **真实 DeerFlow ACP 编码**：`runs/l3-deerflow-acp/acp-live-run.json`（`developer` Agent 经 `invoke_acp_agent(agent="codex")` 调用 `@agentclientprotocol/codex-acp@2.18.0` 在隔离副本仅修改 `app/tickets.py` `+6/-1` 并跑通 12 项测试）；任务输入见 `runs/submissions/l3-acp-task.txt`，结构化记录见 `runs/submissions/l3-acp-record.json`。
- **代码差异与独立审查**：`runs/submissions/l3-tickets.diff`；DeerFlow `architect` 独立审查记录 `runs/l3-architect-review/architect-review.json` 及处置表 `runs/submissions/l3-review.json`。
- **全量验收测试、快照与 HTTP 8765 实测**：
  - `runs/l3-tests/tests.json` & `test.log`：**12/12 通过**，`errors=0`，`skipped=0`，`unchanged_during_test=true`。
  - `runs/l3-version/snapshot.json`：`source_digest=2ab40a58bbcfa9ab24dbb3eb7c95f242389c62a803d63e0e25c4f2610fce1155` 及逐文件 SHA-256。
  - `runs/l3-http-smoke/http-smoke.json`：停止 `pi-agent-compose-grafana-1` 释放 8765 端口后，9/9 HTTP 场景实测通过。
- **提交清单**：`runs/submissions/submission-l3.json`

## 第 4 课：PR 证据与 Skill 评估（25 分）
- **真实 Draft PR 与 CI 核验**：
  - `runs/l4-pr/pr-snapshot.json`（`zhyg/sw-factory-course#2`，`pr_head_sha=4236e3cd12d0bc88420a0a4b1710454d627e3edd`）；教师参考只读快照 `runs/l4-pr-ref/pr-snapshot.json`（`WillemJiang/sw-factory#2`）。
  - `runs/l4-pr/checkout.log`：核实 GitHub Actions `pull_request` 事件（Run `52944374658`）实际 checkout 合并提交 `48c49fc223733f218bb689b7ed28c020ff3ecff0`，12/12 测试 `OK`。
  - `runs/submissions/l4-delivery.json`：`tested_sha_relation="merge_result_verified"`，经 `course.py validate-delivery` 校验返回 **`record_complete=true, delivery_passed=true`**（原始模板 `templates/delivery.json` 保持未改，校验返回 `record_complete=true, delivery_passed=false`）。
- **Skill 单变量对比评估**：
  - 离线确定性演练：`runs/l4-v1/` vs `runs/l4-v2/` → `runs/l4-compare/comparison.json`（`comparable=true`，`v1_missed=true`，`v2_missed=false`，`changed_rules=["require_negative_assertion"]`）。
  - 真实 DeerFlow `architect` A/B 对比：`runs/l4-live-eval/live-evaluation.json`（诚实记录 V1/V2 单次运行对比与 token/耗时成本）。
  - 评估与保留理由说明：`runs/submissions/l4-evaluation-notes.md`。
- **提交清单**：`runs/submissions/submission-l4.json`
