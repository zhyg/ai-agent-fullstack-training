# AI Agent 全栈工程师训练营-作业八

来源：https://geekbang.feishu.cn/docx/GsZvdYCQyoBO4XxUQ6KcLBk8n3c

# 软件工厂四课实战作业

在 `course-kit` 工程中，分四课完成“需求分析规则 → 角色权限与 GitHub 事件 → 实现筛选并证明结果 → PR 证据与 Skill 评估”的端到端软件工厂实战（改编自 `STUDENT_LABS.md`）。

> **前置说明**：课前请完成 Python、真实接入认证和依赖准备。所有命令均在 `course-kit` 根目录运行；每课只完成一项限定改动。每次重跑请使用**新的输出目录**，不要以删除旧记录的方式重复“刷成功”。逐条验收标准见 `docs/ACCEPTANCE.csv`（UTF-8 BOM，可用 Excel 打开）。

## 一、作业目标

在 `course-kit` 工程中依次完成四个阶段的策略配置、权限与路由校验、功能开发与审查证明，以及交付证据与单变量评估：制定缺失澄清规则、限制产品经理只读仓库权限并校验 GitHub 事件路由、按 AC 实现工单筛选接口并提交可信测试快照、最后核验 PR/CI 证据并对比审查 Skill 的单变量改动效果。

| 课程阶段 | 核心改动文件 | 核心验收命令 | 起始基线 / 参考点 |
| --- | --- | --- | --- |
| 第 1 课：需求分析规则 | skills/requirements/SKILL.md | `plan` / `check-plan` | fixtures/cases |
| 第 2 课：角色与 GitHub 事件 | `roles/product.json`、`templates/event-record.json` | `check-role` / `route` / `handoff` | `runs/l1-complete` / `checkpoints/C1` |
| 第 3 课：实现筛选并证明结果 | <u>`work/lesson-03/app/`</u><u>`tickets.py`</u>、<u>`review.json`</u> | `prepare` / `test` / `snapshot` | `C2`（参考实现 `C3`） |
| 第 4 课：PR 证据与 Skill 评估 | `templates/delivery.json` 副本、`skills/review-v2/SKILL.md` | `collect-pr` / `evaluate` / `compare` / `validate-delivery` | C3 |

![嵌入画板](./whiteboard-UMCtwstQghCzYybVFa8cQyspnYe.jpg)

**联调与降级原则**：离线 `course.py` 只解释 JSON 规则与回放样例，真实 Agent 使用正文指令及 DeerFlow / ACP / GitHub 真实环境，二者不能互相代替联调。若当前未配置真实环境，应按各课要求提交明确标注的离线/人工记录（如 `offline_event_replay`、`manual_code_edit`、`provided_reference` 或回放记录），不延长作业时间补安装，也不得将其冒充为真实联调成功。

## 二、实现要求与评分

> 总分 100 分，四课各占 25 分。

### A. 第 1 课：需求分析规则（25 分）

先阅读 `fixtures/cases` 下的完整（`complete`）、缺失（`missing`）与 `urgent` 变更（`change`）三个输入，以及三条 AC。打开 `skills/requirements/SKILL.md`，找到唯一的 `course-rules` JSON 区块并完成以下修改：

1. 只将 `ask_when_missing` 改为 `true`。
2. 在 `SKILL.md` 正文中写明：**“关键条件未确认时记录问题，不进入实现”**。
| 输入样例 | 预期结果 | 通过条件 |
| --- | --- | --- |
| complete | ready | `check-plan` 返回 `passed=true`，可作为后续复核确认后结构的基线 |
| missing | needs_clarification | `check-plan` 返回 `passed=true`；保留问题是“通过正确行为检查”，不代表已可执行 |
| change | `version=2` 且包含 `urgent` | `check-plan` 返回 `passed=true`；`urgent` 仅保存在独立变更样例中 |

核验与边界要求：

- 检查 `requirement.json`、`tasks.json` 与 `acceptance-map.json` 中的版本与允许值。
- 补答的多轮对话应在真实 DeerFlow 线程中演示；离线完整样例仅用于复核确认后的结构。
- 后续课程继续使用 `l1-complete` 或 `checkpoints/C1`。若时间到仍失败，保留原始输出及原因，不要求重写完整 Skill。
### B. 第 2 课：角色与 GitHub 事件（25 分）

先读取 `roles/product.json` 与角色指令，明确产品经理**只读仓库、可写课程产物**（`roles` 中的 `repo.read`、`repo.write`、`artifact.write` 是教学别名，真实工具需要在 DeerFlow 中实际选择）。

1. 修改 `roles/product.json`：删除 `tools` 中的 `repo.write`，并将 `allow_authors_bypass_mention` 改为 `false`。
2. 保留显式作者、`require_mention=true`、空的 `allow_author_associations`，以及四个输出字段。
| 事件 / 动作 | 预期状态 | 通过条件与保留字段 |
| --- | --- | --- |
| allowed.json | accepted=true | 合法作者且包含必要 mention，允许触发 |
| missing-mention.json | accepted=false | 拒绝原因为 `missing_mention`（负例必须与正例分开，不能仅凭前端静止判断拒绝） |
| unauthorized.json | accepted=false | 拒绝原因为 `unauthorized_author` |
| `handoff`（基于 `checkpoints/C1`） | ready | 包含需求版本和三个产物引用；离线数据中 `run_id=null`、`deerflow_run_created=false` 必须保留 |

真实路径按 `LIVE_INTEGRATION.md` 发送两条评论，并在 `templates/event-record.json` 中记录实际投递与 `run`。没有真实环境时提交 `offline_event_replay` 证据，并注明真实接入待验证，不延长作业补安装。

### C. 第 3 课：实现筛选并证明结果（25 分）

从 `C2` 创建独立工作目录 `work/lesson-03`，先运行 `baseline` 套件确认 6 项基线通过。业务文件位于 `work/lesson-03/app/tickets.py`。固定测试数据包含 `acme` 的 `T-101` 至 `T-104`，以及另一租户的 `T-201`、`T-202`；默认按 `created_at` 降序，分页使用 `page=1`、`page_size=20`，`total` 为过滤后的总数。

1. **筛选与校验要求**（只修改本项目 `app/tickets.py`，且只允许一个角色写入工作区）：
   - 合法 `priority` 仅限 `low`、`medium`、`high`。
   - `urgent`、`HIGH`、`other`、空字符串均返回 `400` + `INVALID_PRIORITY`（注意区分“未传该参数”与“传入空字符串”）。
   - 保留租户过滤、排序、分页与非法分页处理；**筛选必须在 `total` 计算和分页之前执行**。
2. **编码方式选择与标注**：
   - 已配置 DeerFlow ACP：将实际路径、基线与测试命令填入 `integrations/acp-task.txt`，交给已接入的 ACP Agent 执行（未配置可直接跳过）。
   - 尚未接入 ACP：可直接编辑 `app/tickets.py` 并记录 `manual_code_edit`，或参考 `C3` 练习审查直接更新 `tickets.py` 并记录 `provided_reference`。注意：以上两种方式均不记为真实 ACP 编码成功。
   - 超过编码窗口时，可用 `python3 course.py prepare --stage C3 --out work/l3-reference` 获取独立参考实现继续审查，不得覆盖本人工作。
3. **审查与测试通过条件**：
   - 对照 AC 审查实际 diff，填写 `review.json`。
   - 全量测试必须 **12 项通过**、`errors=0`、`skipped=0`，且 `unchanged_during_test=true`。
   - AC2 同时验证目标与排除项，跨页检查应返回 `T-104`、`T-102` 且 `total=2`。
   - 最多允许一轮定向修复；修改代码后必须重新运行到新目录，禁止把旧测试结果绑定给新代码。
### D. 第 4 课：PR 证据与 Skill 评估（25 分）

先核对上一课测试对应的代码；若未完成上一课，可从 `C3` 参考起点创建 `work/lesson-04` 并运行全量测试作为起点。

1. **PR 与 CI 证据核验**：
   - （选作）按 `LIVE_INTEGRATION.md` 在预置 Git 仓库创建任务分支、复制代码改动、测试、提交并推送，创建或更新教学 PR（先确认同一分支没有已有 PR）。工具或账号不可用时使用明确标注的回放记录。
   - 使用 `collect-pr` 只读查询（不推送、不发评论），通过 `pr-snapshot.json` 保存当前 PR head 和检查摘要。
   - 填写 `templates/delivery.json` 的副本：每个 check 必须包含 `name`、`pr_head_sha`、`tested_sha`、`status`、`conclusion`。实际测试 SHA 需从 checkout 日志核对（`pull_request` 可能测试合并提交）；`tested_sha_relation` 取值 `pr_head` 或 `merge_result_verified`（后者还需填写 `checkout_log_ref`）。
   - CI 等待最多 10 分钟；排队、取消、跳过、失败都需如实记录到 `open_items`。本作业**不要求**合并 PR、生产发布或重跑完整软件工厂。
2. **Skill 单变量对比评估**：
   - 固定同一测试漏测样例，仅将 `skills/review-v2/SKILL.md` 中的 `require_negative_assertion` 改为 `true`，`skills/review-v1/SKILL.md` 保持不变。
   - 预期 `comparable=true`，标注样例中的缺口从遗漏变成检出。
   - 这是确定性规则演练，不是 LLM 实测，**不能宣称模型性能提高**。若做真实 Agent 对比，需固定原始 diff、基线、模型、参数、工具和新线程并填写 `live-evaluation.json`（允许 V2 没有改进）。
## 三、按顺序验收

以下命令均在 `course-kit` 根目录依次执行。

### 1. 第 1 课验收：需求分析规则三样例校验

```shell
python3 course.py plan --case complete --out runs/l1-complete
python3 course.py check-plan --run runs/l1-complete
python3 course.py plan --case missing --out runs/l1-missing
python3 course.py check-plan --run runs/l1-missing
python3 course.py plan --case change --out runs/l1-change
python3 course.py check-plan --run runs/l1-change
```

核查要点：

- 三次 `check-plan` 均应 `passed=true`；
- 分别看到 `ready`、`needs_clarification`、`version=2` 且包含 `urgent`；
- 检查 `requirement.json`、`tasks.json` 与 `acceptance-map.json` 中的版本与允许值。
### 2. 第 2 课验收：角色检查、GitHub 事件路由与交接

```shell
python3 course.py check-role
python3 course.py route --event fixtures/github/allowed.json --out runs/l2-allowed
python3 course.py route --event fixtures/github/missing-mention.json --out runs/l2-negative
python3 course.py route --event fixtures/github/unauthorized.json --out runs/l2-unauthorized
python3 course.py handoff --plan checkpoints/C1 --out runs/l2-handoff
```

核查要点：

- `check-role` 通过；
- `allowed` 为 `accepted=true`，两个负例为 `accepted=false` 且原因分别为 `missing_mention` 和 `unauthorized_author`；
- `handoff` 为 `ready`，保留 `run_id=null` 与 `deerflow_run_created=false`；真实环境需完成两条评论投递并填写 `templates/event-record.json`。
### 3. 第 3 课验收：基线验证、功能测试与快照

**第一步：创建独立起点并验证基线**

```shell
python3 course.py prepare --stage C2 --out work/lesson-03
python3 course.py test --project work/lesson-03 --suite baseline --out runs/l3-baseline
```

确认 6 项 `baseline` 通过。

**第二步：完成 `app/tickets.py` 修改与 `review.json` 审查后，执行全量测试与快照**

```shell
python3 course.py test --project work/lesson-03 --suite all --out runs/l3-tests
python3 course.py snapshot --project work/lesson-03 --out runs/l3-version
```

核查要点：

- 查看 `test.log` 和 `tests.json`，确认 12 项通过、`errors=0`、`skipped=0`、`unchanged_during_test=true`；
- 如超过编码窗口需参考实现继续审查，执行 `python3 course.py prepare --stage C3 --out work/l3-reference`（不覆盖本人工作目录）。
### 4. 第 4 课验收：PR 查询、Skill 对比与交付验证

**第一步：（未完成第 3 课时）从参考起点验证测试基线**

```shell
python3 course.py prepare --stage C3 --out work/lesson-04
python3 course.py test --project work/lesson-04 --suite all --out runs/l4-reference-test
```

**第二步：只读查询 PR（将 `owner/repo` 和 `123` 替换为实际值，或调用教师参考案例）**

```shell
python3 course.py collect-pr --repo owner/repo --pr 123 --out runs/l4-pr
```

教师参考案例：

```shell
python3 course.py collect-pr --repo WillemJiang/sw-factory --pr 2 --out runs/l4-pr
```

**第三步：固定 V1 不改、仅修改 V2 后执行评估与对比**

```shell
python3 course.py evaluate --skill skills/review-v1/SKILL.md --out runs/l4-v1
python3 course.py evaluate --skill skills/review-v2/SKILL.md --out runs/l4-v2
python3 course.py compare --v1 runs/l4-v1 --v2 runs/l4-v2 --out runs/l4-compare
```

确认 `comparable=true`，且标注样例中的缺口从遗漏变成检出。

**第四步：校验交付记录（提交前将参数换成你填写的 `delivery.json` 副本）**

```shell
python3 course.py validate-delivery --record templates/delivery.json
```

验证原始待填模板会得到 `record_complete=true`、`delivery_passed=false`，表示诚实的待验证记录；提交前请务必替换为填写完整的副本，讲师仍会抽查原始日志。

## 四、提交清单

提交时请先复制 `templates/submission.json`，填写**课程编号、执行模式、证据位置和未完成项**，并对照 `docs/ACCEPTANCE.csv` 逐项核对。

| 提交项 | 最低要求 |
| --- | --- |
| 通用提交清单（`submission.json` 副本） | 写明课程编号、执行模式（真实或离线/人工降级标识）、证据路径及 `open_items` 未完成项 |
| 第 1 课交付物 | `skills/requirements/SKILL.md` 前后差异、`complete`/`missing`/`change` 三组输入输出与判定、完整三值需求包（`requirement.json`、`tasks.json`、`acceptance-map.json`）；超时未通过需保留原始输出及原因 |
| 第 2 课交付物 | `roles/product.json` 前后差异、真实绑定配置、`runs/l2-handoff`、正反事件路由结果及 `templates/event-record.json`；无真实环境时提交 `offline_event_replay` 证据并注明真实接入待验证 |
| 第 3 课交付物 | <u>`app/`</u><u>`tickets.py`</u> 代码差异、审查处置（<u>`review.json`</u>）、实际测试记录（<u>`test.log`</u>、<u>`tests.json`</u>）、ACP 输入输出或离线模式说明（<u>`manual_code_edit`</u> / <u>`provided_reference`</u>）；无 Git 提交时提供 <u>`snapshot`</u> 生成的 <u>`source_digest`</u> 和逐文件 SHA-256 |
| 第 4 课交付物 | PR 查询或明确标注的回放记录（`pr-snapshot.json`）、版本/CI 状态与填写后的 `delivery.json` 副本（含 `tested_sha_relation` 及所需 `checkout_log_ref`）、证据索引（`runs/l4-compare`）及保留/回退理由；若做真实对比需附 `live-evaluation.json` |

## 五、卡住时从哪里查

| 现象 | 先做什么 |
| --- | --- |
| 改了 <u>`SKILL.md`</u> 正文但 <u>`course.py`</u><u>` check-plan`</u> 没变化 | <u>`course.py`</u> 只解释 <u>`course-rules`</u> JSON 区块，真实 Agent 才读取正文指令；检查是否改漏了 JSON 中的 <u>`ask_when_missing`</u> |
| 第 1 课 `missing` 样例保留了问题算不算失败 | 只要 `check-plan` 返回 `passed=true` 即为“通过正确行为检查”，不是已可执行；多轮补答需在真实 DeerFlow 线程演示 |
| 缺少真实 GitHub / DeerFlow / ACP 环境 | 不要延长作业补安装，也不要伪造成功状态；第 2 课提交 `offline_event_replay`、第 3 课标明 `manual_code_edit` 或 `provided_reference`、第 4 课使用明确标注的回放记录 |
| 第 3 课修改代码后怎么重跑测试 | 修改后必须运行到**新目录**（如 `runs/l3-tests-02`），严禁删除旧目录刷成功或把旧测试结果绑定给新代码 |
| 没有 Git 提交，拿不到 commit SHA | 使用 <u>`course.py`</u><u>` snapshot`</u> 输出的 <u>`source_digest`</u> 和逐文件 SHA-256；注意它不是 commit SHA，也不是 Git 补丁指纹 |
| `tested_sha` 与 `pr_head_sha` 不一致 | 查看 CI checkout 日志核对实际测试 SHA（`pull_request` 事件可能测试合并提交），据此选择 `pr_head` 或 `merge_result_verified`（并补充 `checkout_log_ref`） |
| `validate-delivery` 返回 `delivery_passed=false` | 若传的是原始 `templates/delivery.json`，返回 `record_complete=true`、`delivery_passed=false` 属预期结果；提交前把 `--record` 参数换成你填写完整的副本再校验 |
