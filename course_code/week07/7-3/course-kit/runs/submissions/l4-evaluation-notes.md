# 第 4 课：PR/CI 证据核验与 Skill 单变量评估说明

## 1. PR 与 CI 真实证据核验
- **教学仓库与草稿 PR**：`https://github.com/zhyg/sw-factory-course/pull/2`（分支 `feat/course-priority`，按作业要求不合并 PR）
- **只读采集**：`python3 course.py collect-pr --repo zhyg/sw-factory-course --pr 2 --out runs/l4-pr`（另附教师参考案例 `WillemJiang/sw-factory#2` 只读快照于 `runs/l4-pr-ref/pr-snapshot.json`）
- **SHA 核对关键结论**：
  - `pr_head_sha` = `4236e3cd12d0bc88420a0a4b1710454d627e3edd`
  - GitHub Actions `pull_request` 事件（Run `52944374658`）实际 checkout 了合并提交 `refs/pull/2/merge` = `48c49fc223733f218bb689b7ed28c020ff3ecff0`（详见 `runs/l4-pr/checkout.log` 中 `Record checked-out version` 步骤），且 12 项测试全部通过（`Ran 12 tests in 0.001s OK`）。
  - 因此在 `runs/submissions/l4-delivery.json` 中填写 `tested_sha_relation: "merge_result_verified"` 并附 `checkout_log_ref: "runs/l4-pr/checkout.log"`，同时将 GitHub CLI 大写枚举 `COMPLETED`/`SUCCESS` 转换为小写 `completed`/`success`。
- **校验结果**：
  - 原始模板 `templates/delivery.json` → `record_complete=true, delivery_passed=false`（诚实待验证基线）。
  - 填写副本 `runs/submissions/l4-delivery.json` → `record_complete=true, delivery_passed=true`。

## 2. Skill 单变量对比评估
### 2.1 确定性离线规则演练（`runs/l4-v1` vs `runs/l4-v2` → `runs/l4-compare`）
- 固定样例：`fixtures/review-sample.json`（`negative-assertion-gap`）与 `fixtures/review-input.py.txt`。
- 控制变量：`skills/review-v1/SKILL.md` 保持 `require_negative_assertion: false` 不变；核验 `skills/review-v2/SKILL.md` 仅 `require_negative_assertion: true` 不同（注：该文件在当前仓库初始即已为 `true`，SHA-256 `84d2eb6e...`，与 V1 构成严格单变量对照）。
- 结果：`comparable=true`，`different_conditions=[]`，`changed_rules=["require_negative_assertion"]`，`v1_missed=true` → `v2_missed=false`，决策：`保留本规则并扩充样本`。
- **范围声明**：此为标注样例上的确定性规则演练，不是 LLM 实测，**不据此宣称模型性能提升**。

### 2.2 真实 DeerFlow Agent A/B 对比（`runs/l4-live-eval/live-evaluation.json`）
- 固定输入代码、基线 SHA `dab6683426a249d0e7ecc642e7c822985334723f`、角色 `architect`、模型 `deepseek-v4-pro`（`thinking_enabled=false`）、工具 `["file:read"]`，分别在两条干净新线程执行：
  - **V1** (`run_id=ba959b8d-ad54-43c4-acc9-8f035253bc44`): 耗时 `9.673s`，消耗 `7626` tokens — 已检出缺少非目标排除断言。
  - **V2** (`run_id=b0e9188d-d721-45c5-87cf-36c250415b31`): 耗时 `10.421s`，消耗 `7855` tokens — 同样检出并按规则升级为显式「阻止通过」级别与结构化定位。
- **保留/回退理由**：保留 `require_negative_assertion=true` 规则作为显式门控清单，但如实记录真实单次运行中 V1 与 V2 均检出该样例（V2 仅增加约 229 tokens / 0.75s 并强化了阻断语义），不可将单次结果推广为整体模型提效，下一步需扩充无提示注释的真实代码审查样本集。
