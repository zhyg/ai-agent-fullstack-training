# AI Agent 全栈工程师训练营-作业七

来源：https://geekbang.feishu.cn/docx/Zbj8dwXbWoTnltx2XXwc4fH0n3g

# Deep Research Agent 实战作业

在 `course-kit` 工程中，分四章完成“研究计划 → 资料映射与受限抽取 → 证据核验与报告生成 → 运行约束与单变量评测”的端到端研究链路。

> **前置说明**：所有命令均在 `course-kit` 根目录执行，动手前请先完成 `README` 预检。预计总耗时 **120 分钟**（不含环境安装与可选真机联调）。下文目录命名可直接使用；如需重做，请为输出目录添加新后缀（如 `-02`），避免覆盖基线。

## 一、作业目标

在离线受控环境下，基于 `course-kit` 依次完成四个阶段的开发、核验与对比评测：编写结构化研究策略（Skill）、接通公开与内部两类资料的字段映射、完成三条主张的人工证据核验并生成可溯源的双格式报告、最后在固定条件下验证受控停止机制与一次单变量策略修改的效果。

| 阶段 | 仅需修改的文件 | 核心验收命令 | 提交目录 |
| --- | --- | --- | --- |
| 第一章：研究 Skill 与计划 | skill/SKILL.md | plan / check --stage plan | submissions/lesson-01 |
| 第二章：资料映射与受限抽取 | adapters/<u>mapping.py</u> | collect / extract / check --stage sources | submissions/lesson-02 |
| 第三章：证据与报告 | claims/workbook.json | report / check | submissions/lesson-03 |
| 第四章：运行约束与一次修改 | skill/SKILL.md、runs/l04-comparison.json | run / evaluate / compare | submissions/lesson-04 |

![嵌入画板](./whiteboard-FTeAwqfXHhbLGIbCJvkchJYmnxd.jpg)

**模式说明**：离线计划读取结构化 `case` 字段，只改 `question` 文字不会自动重新理解字段（真机模式才由模型理解问题）；离线抽取由两个受限 Python 工作线程读取标注片段，其输入输出可用于解释子 Agent 契约，但不代表实际 LLM 委托（可选真机模式另有实际 `task` 事件需要核查）。

## 二、实现要求与评分

> 总分 100 分，四章各占 25 分。

### A. 第一章：研究 Skill 与计划（25 分）

先阅读 `fixtures/inputs/complete.json`、`missing.json`、`changed.json` 和 `skill/SKILL.md`，补全 `skill/SKILL.md` 中的 `course-policy` 配置：

1. `critical_fields` 必须包含 `candidates`、`scenario`、`cutoff`；任意缺项需一次性汇总到 `open_questions`。
2. `dimensions` 为**效果、部署、权限、成本、维护**五个维度分别编写 `name`、`question`、`section`。`question` 必须可核验，不得直接填入预设结论。
3. `propagate_constraints` 设为 `true`，使“部署优先”条件同时影响研究问题与报告章节。
4. `require_conditions` 保持 `false`（留待第四章单独修改）。注意 JSON 不支持注释或尾逗号。
| 输入样例 | 预期状态 | 通过条件 |
| --- | --- | --- |
| complete | ready | 计划完整，五个维度问题与提纲齐全 |
| missing | needs_clarification | 关键缺项明确，并一次性汇总到 open_questions |
| changed | ready | 部署问题与报告提纲同步体现“本地优先”约束 |

本阶段不执行资料搜集，产物中不得出现产品排名或任何虚构结论。

### B. 第二章：资料映射与受限抽取（25 分）

先阅读 `fixtures/manifest.json` 和 `coursekit/core.py` 中的 `raw_records`，对比公开返回与内部返回结构（两份内部材料均标注 `synthetic=true`，来源时间来自真实字段而非模型推测的“今天”）。**仅修改 `adapters/mapping.py`**，保留其余已接通字段：

| 目标字段 | 公开返回字段 | 内部返回字段 |
| --- | --- | --- |
| source_id | id | document_id |
| retrieved_at | fetched | read_at |
| locator | passages[0].locator | passages[0].locator |

状态与空值处理规则：

- 状态分类：存在 `error` 判为 `error`；无 `error` 且 `items` 为空判为 `empty`；其余判为 `ok`。
- 未知的 `published_at` 必须保持 `null`。
- `empty` 与 `error` 场景下不得生成虚构的成功内容，`error` 场景需保留 `controlled_read_failure`。
### C. 第三章：证据与报告（25 分）

打开 `claims/workbook.json` 中的三条待核验主张与 `fixtures/passages.json`，按 `locator` 的 1 基行号阅读 `snapshots/` 下完整快照对应行，为每条主张补全 `conditions`、`rationale`、`status` 和 `evidence`：

| 主张 ID | 核验要求 |
| --- | --- |
| claim_01 | 核对 `src_03` 的索引片段，保留版本与默认/近似配置的区别 |
| claim_02 | 并列 `src_06` 合成旧观点与 `src_03` 迭代扫描片段，保留双方条件，说明属于版本/范围差异；不得将合成观点当权威证据 |
| claim_03 | 核对 `src_05` 的成本缺口，明确说明哪些输入不足，不得编造价格 |

证据与修订规范：

1. 每条 `evidence` 必须包含 `source_id`、`locator`、`excerpt`、`relation`。`excerpt` 必须**逐字等于** `locator` 所指整段原文（可直接从 `passages.json` 复制，不得手工翻译引文）。
2. `status` 取值为 `supported` / `conflict` / `insufficient`；`relation` 取值为 `support` / `contradict` / `context`。自动检查仅校验结构，不判断标签语义是否正确，必须人工逐条核验。
3. `research_result.json` 是 `report.md` 与 `report.html` 的共同事实来源。修正主张时必须修改 `claims/workbook.json` 并用新目录（如 `runs/l03-report-02`）重跑 `report`，**不得直接修改 HTML 文本**（检查器会报不一致）。
### D. 第四章：运行约束与一次修改（25 分）

先确认前三章修改已保存且 `require_conditions=false`，固定输入、资料、模型模式与映射文件，并阅读 `config/runtime.json`（其中参数仅用于课程受控测试）：

1. **基线与受控停止**：运行基线 `v1` 与预算受限场景 `budget`。`l04-budget/stop.json` 必须明确记录 `after_plan_before_tools`、`controlled=true` 及未完成阶段，且不生成 `sources.json` 或最终报告。
2. **用量记录规范**：注入量不是真实 Token；离线模式无供应商调用，`usage` 数值保持 `null`、`provider_calls=0`（真机模式未知用量同样保持 `null`）。
3. **单变量修改**：仅将 `skill/SKILL.md` 中的 `require_conditions` 改为 `true`，保持其余所有条件不变，运行 `v2`。该规则为报告生成增加“缺少 `conditions` 即拒绝”的程序门控；若 `v1` 已有完整条件，`v1` 与 `v2` 同分属于合理结果，不需要人为制造改善。
4. **评测与决策**：对 `v1`、`v2` 运行 `evaluate` 与 `compare`，补填 `runs/l04-comparison.json` 中的 `decision` 与 `rationale`，必须引用具体产物，并写清“离线单案例，不代表 LLM 总体性能”。评分器仅做结构检查，`human_review` 保持 `pending`（由讲师人工复核并在批改记录中写结论，不得将 `pending` 自动视作通过）。
## 三、按顺序验收

以下命令均在 `course-kit` 根目录依次执行。

### 1. 第一章验收：研究计划与约束传播

```shell
python3 course.py plan --case complete --out runs/l01-complete
python3 course.py plan --case missing --out runs/l01-missing
python3 course.py plan --case changed --out runs/l01-changed
python3 course.py check --run runs/l01-complete --stage plan
python3 course.py check --run runs/l01-missing --stage plan
python3 course.py check --run runs/l01-changed --stage plan
```

逐一打开三个运行目录下的 `research_plan.json`、`clarification.json` 和 `report_outline.md`，确认：

- `complete` 为 `ready`，计划完整；
- `missing` 为 `needs_clarification`，关键缺项清晰汇总；
- `changed` 的部署问题与报告章节同步体现“本地优先”，且无产品排名或虚构结论。
### 2. 第二章验收：资料采集、映射与受限抽取

```shell
python3 course.py collect --plan-run runs/l01-complete --out runs/l02-normal
python3 course.py extract --run runs/l02-normal
python3 course.py check --run runs/l02-normal --stage sources
python3 course.py collect --plan-run runs/l01-complete --scenario empty --out runs/l02-empty
python3 course.py extract --run runs/l02-empty
python3 course.py check --run runs/l02-empty --stage sources
python3 course.py collect --plan-run runs/l01-complete --scenario error --out runs/l02-error
python3 course.py check --run runs/l02-error --stage sources
```

人工核查要点：

- `runs/l02-normal` 应包含 6 个 `source_id` 与公开/内部两类来源（内部材料如实标为 `synthetic=true`）；
- 打开 `extraction.json`，确认能从任意 `finding` 经 `source_id` 和 `locator` 回溯到 `snapshots/` 原文，并核对 `sources.json` 中的 `tool_call_id`、`acquisition_run_id` 与 `trace.jsonl`；
- `runs/l02-empty` 无资料，`runs/l02-error` 保留 `controlled_read_failure`，二者均无虚构成功内容。
### 3. 第三章验收：证据核验与双格式报告

```shell
python3 course.py report --source-run runs/l02-normal --claims claims/workbook.json --out runs/l03-report
python3 course.py check --run runs/l03-report
```

人工核查要点：

- 用浏览器直接打开 `runs/l03-report/report.html`（无需启动本地服务），同时阅读 `runs/l03-report/report.md`；
- 点击报告内引用能定位到来源区，并可进一步核对本地完整快照、来源版本与获取运行；
- 三条主张均有来源与原文位置，信息不足如实表达，冲突双方与条件完整保留，Markdown/HTML 可读且摘要未新增事实。
### 4. 第四章验收：受控停止、单变量修改与对比评测

**第一步：运行基线 `v1` 与预算受限场景**

```shell
python3 course.py run --out runs/l04-v1
python3 course.py check --run runs/l04-v1
python3 course.py run --scenario budget --out runs/l04-budget
```

检查 `runs/l04-budget/stop.json`：`after_plan_before_tools`、`controlled=true`、未完成阶段明确，且目录下无 `sources.json` 与最终报告。

**第二步：仅将 `skill/SKILL.md` 中 `require_conditions` 改为 `true`，运行 `v2`**

```shell
python3 course.py run --out runs/l04-v2
python3 course.py check --run runs/l04-v2
```

**第三步：执行自动评测与前后对比**

```shell
python3 course.py evaluate --run runs/l04-v1
python3 course.py evaluate --run runs/l04-v2
python3 course.py compare --before runs/l04-v1 --after runs/l04-v2 --out runs/l04-comparison.json
```

阅读 `runs/l04-comparison.json` 中的 `comparable`、固定条件、结构分数、用量和耗时，补填 `decision` 与 `rationale`（引用具体产物，注明“离线单案例，不代表 LLM 总体性能”）。

### 5. 可选负向验证（不做必做要求）

供讲师课堂演示或学有余力者自测异常路径：

```shell
python3 course.py run --scenario timeout --out runs/timeout-demo
python3 course.py collect --plan-run runs/l01-complete --scenario partial --out runs/partial-demo
python3 course.py extract --run runs/partial-demo
python3 course.py evaluate --run runs/l04-v2 --simulate-grader-error
```

> **注意**：最后一条命令会用 `grader_error` 覆盖目标运行的 `evaluation.json`，演示时应使用专门复制或新跑的样例，不要污染待提交的 `runs/l04-v2`。`grader_error` 表示“评分器未完成”，不代表研究质量为 0；如需恢复，重新执行 `evaluate` 即可。

## 四、提交清单

每章验收通过后，执行对应打包命令生成提交目录：

```shell
python3 course.py submit --lesson 1 --runs runs/l01-complete runs/l01-missing runs/l01-changed --out submissions/lesson-01
python3 course.py submit --lesson 2 --runs runs/l02-normal runs/l02-empty runs/l02-error --out submissions/lesson-02
python3 course.py submit --lesson 3 --runs runs/l03-report --out submissions/lesson-03
python3 course.py submit --lesson 4 --runs runs/l04-v1 runs/l04-budget runs/l04-v2 --out submissions/lesson-04
```

**特别步骤**：打包完成后，手动将 `runs/l04-comparison.json` 复制到 `submissions/lesson-04/` 目录中。

| 提交项 | 最低要求 |
| --- | --- |
| submissions/lesson-01 | 包含当前 skill/SKILL.md、complete/missing/changed 三次输入输出与运行记录；计划完整、缺项明确、约束与提纲同步且无虚构结论 |
| submissions/lesson-02 | 包含 normal/empty/error 三次采集抽取产物与运行记录；两类来源真实映射（内部材料标 synthetic=true）、溯源链路完整、异常场景无虚构内容 |
| submissions/lesson-03 | 包含 l03-report 产物及核验后的 claims/workbook.json；三条主张有原文定位、冲突与不足如实表达、MD/HTML 一致且摘要无新增事实 |
| submissions/lesson-04 | 包含 l04-v1、l04-budget、l04-v2 运行记录与**手动复制进来的 l04-comparison.json**；受控停止明确、同条件对比清晰、decision/rationale 有证据且不泛化单案例结论 |

所有提交产物必须为本次真实运行输出。结构检查通过不等于语义正确，第三章标签语义与第四章 `human_review`（`pending`）均需人工复核确认。
