# 第一周作业评测附件

- 学员：Geek_249645546；学号 G19701786020272；记录 19676；status 2；week01/article1009056。
- 课程仓库：https://github.com/zhyg/ai-agent-fullstack-training；先 fetch feat/guide，再 detached checkout 到指定提交 f6bc405e74a9d8cbaae664beb73cb83869ed97d2。
- 学生仓库：https://gitee.com/my249645546/geekbang-ai-agent-learning/tree/master/chapter1；master 克隆所得固定提交 **4259b04060e0f67f99e7a373a6be0c625adaaf48**，随后 detached checkout。
- 上次记录：19667，学生提交 c7a9000f29ebdd4f9c855337a2122f6ca79abf9c；已完整阅读上次反馈、附件，并解包检查旧 evidence。完整修复说明新快照未取得，本次以委托提供的逐项声明和固定代码为复评对象，不声称已逐字核对提交原文。
- 依据：指定版本第一周题目、评分标准 v1.1、反馈模板，均已全文读取。沿用评分标准第8节同周口径。
- 日期：2026-12-13，Asia/Singapore；首次运行 UTC 03:56–03:58，即当地11:56–11:58；充值后真实复验 UTC **04:14:50.534–04:14:56.324**，即当地 **12:14:50–12:14:56**。
- **总分：92/100；等级：优秀；验收结论：通过，需修复。** 充值后两个模型、两种协议的普通与流式真实成功已确认，Chat Completions结构化真实成功；Anthropic结构化实际失败属于已有N2/N4代码缺陷。六项功能基本可用，五项缺陷未修复，不能记为无缺陷“通过”。首次402及原离线证据完整保留，本轮不重做离线评测。

## 八项分数严格加总为92分

| 评分项 | 子项计分 | 本次 | 上次 | 依据 |
| --- | --- | ---: | ---: | --- |
| 统一接口与适配器 | 接口3＋路由4＋双协议4＋统一结果4 | 15/15 | 11 | 同一 /gateway/chat 入口，provider/model白名单、protocol能力校验和不同协议适配可用；路径分别/chat/completions、/anthropic/v1/messages，两个真实模型及两种协议普通调用成功。首次402不扣分。 |
| 流式输出 | SSE5＋增量5＋终止1＋防重复2 | 13/15 | 13 | 双协议真实适配器门控通过；无finish_reason已报错。N1：Anthropic忽略显式error并发done，终止处理扣2；Trace同因不重复扣。 |
| 结构化输出 | 正常流程2＋最终JSON校验3＋失败处理3 | 8/10 | 3 | response_format映射及成功正文规范化已修；valid=false是明确失败标志，HTTP200本身不再扣结构化分。N2：Anthropic没有任何生成约束，双协议正常流程扣2，保留其本地校验能力。 |
| 提示词版本管理 | 存储3＋替换3＋版本2＋缺失处理2 | 10/10 | 10 | 1.0.0、1.1.0可引用，变量与缺失行为原有测试通过；注册表和builder审阅一致。 |
| 可观测性 | Token分类4＋延迟4＋关联查询3＋失败记录2 | 13/15 | 13 | N3：真实OpenAI SDK用量中的推理分类丢失扣1；N4：valid=false仍记success扣失败记录1。准入记录新增已确认；其关联细节不足仅建议，不额外叠加。 |
| 统一错误与重试 | 映射4＋退避4＋上限3＋不可重试3＋过程1 | 15/15 | 15 | 实测503两次后成功，3次请求，等待0.5/1.0；鉴权失败只1次。SDK重试关闭；原有耗尽、fallback、错误分类测试通过。 |
| 按模型独立限流 | 独立4＋HTTP状态1＋恢复2＋配置1 | 8/10 | 8 | N5：/gateway/chat流式超限仍HTTP200扣2；普通429、模型隔离、60秒恢复保留。/agents/chat流式429已修复，不重复扣。 |
| 源码、README与验证脚本 | 完整2＋启动3＋curl2＋断言3 | 10/10 | 9 | 可安装启动；新增按模型隔离和恢复有效断言，95项离线测试通过；acceptance缺密钥明确SKIP。业务缺陷未被脚本发现不再次机械扣分。 |
| **合计** | **15＋13＋8＋10＋13＋15＋8＋10** | **92/100** | **82** | 共扣8分，较记录19667增加10分；较充值前评测不变。真实成功不等于修复N1–N5，不按通过率换算。 |

## 上次八个问题与本次修复声明逐条对照

| 上次问题 | 本次实测 | 相对变化 |
| --- | --- | --- |
| D1 只有Chat Completions | 新AnthropicMessagesProvider发送不同路径，system独立字段、max_tokens、content数组及事件解析；P01/P07捕获协议请求；充值后官方真实双模型、双协议普通调用成功。 | 双协议实现恢复4分；首次402阻塞已解除。 |
| D2 无成功终态EOF仍done | 两协议仅正文后EOF均error，无done、1次请求，Trace error。 | 原问题修复；新发现N1仍令终止子项扣2，流式总分不变。 |
| D3 response_format被忽略 | 统一字段已转为OutputSpec，Chat Completions注入json_object及Schema提示。 | 原统一字段问题修复；Anthropic生成约束仍缺，N2扣2。 |
| D4 围栏原文作为成功正文 | 两协议有效结果都返回可json.loads的规范正文；raw_content另存。 | 恢复最终正文校验3分。非法/空/截断/类型不符分别valid=false，明确标识失败。 |
| D5 推理分类遗漏 | 原有新增测试仅提供顶层reasoning_tokens=3；真实SDK结构completion_tokens_details.reasoning_tokens=3仍丢失为null。Anthropic非流式自定义嵌套样本可提取3。 | 修复不完整，N3仍扣1；不能将简化假数据测试视为协议端到端修复。 |
| D6 准入失败未落账 | preflight本地限流失败已有attempts=0/error记录，可在traces列表查询。 | 原漏记已修；但N4无效结构化仍记success扣1，失败记录总分仍2/3。准入返回体未带trace_id、stream字段默认false另作建议，不叠扣。 |
| D7 流式限流HTTP200 | Agent入口已前置准入返回429；网关路由仍先StreamingResponse，补测实际200＋error事件。 | 局部修复，N5继续扣2。 |
| D8 缺模型隔离/恢复断言 | test_rate_limit_is_isolated_per_model_and_recovers新增有效断言；补测同供应商另一模型可用，59.999秒仍拒绝、60秒恢复。 | 恢复1分。acceptance本身仍只测同模型超限，但整套测试已有覆盖，不再扣。 |

## 环境和隔离边界

- Gitee按规则执行 `timeout 35s git -c credential.helper= clone https://gitee.com/my249645546/geekbang-ai-agent-learning.git .amp/in/orb-backup/regrade19676/source`；第1次退出0，立即停止，不进行额外重试。clone-1.log与clone-status.log留存；不存在超时阻塞。
- 审阅requirements、pyproject、main、app、gateway、providers、routers、Agent、prompts、acceptance和tests，并定向扫描进程、文件、网络、环境访问。执行始终采用下述隔离边界，test_acceptance启动的子进程也受该边界约束；不是对学生整个仓库的安全认证。
- orb初始无bubblewrap，安装后使用 `env -i ... bwrap --unshare-all`；只读挂载 /app（chapter1，无.git）、/venv、/checks、解释器和系统库；独立HOME、/tmp、PID/IPC/网络空间；仅专用/out可写。课程目录、Git凭据、平台Cookie、真实密钥均不挂载、不注入。
- Python3.11.16，Linux x86_64/glibc2.41；FastAPI0.168.0、OpenAI3.68.0、Pydantic2.14.4、httpx0.29.0、pytest9.2.0、jsonschema4.26.0。依照requirements-dev.txt安装，不安装学生包本身、不执行其构建钩子。uv venv无pip，使用uv pip安装。
- 实际导入路径 **/app/src/gateway/gateway.py**；PYTHONPATH=/app，cwd=/app。环境名完整清单见probes.log，无Cookie、Git凭据或真实API Key。学生源码只读挂载，测试后学生git status与课程git status均为空。
- 离线用例没有外网，未调用模型。真实验证单独启用可信Unix socket broker；broker不导入学生代码，仅向固定官方api.deepseek.com两个路径注入DEEPSEEK_API_KEY，学生仅见placeholder。白名单仅deepseek-flash/deepseek-v4-pro、最多6次、每次max_tokens≤128，禁用fallback及重试。
- broker整包读取上游，不能用于证明公网增量时序或真实首Token耗时；增量由首次不缓冲门控模拟单独验证。首次六次402；充值后六次200及用量、终态详见下表。未使用千问Key或其他网关；学生始终仅见placeholder，无真实密钥、平台Cookie或Git凭据。本轮仅增强可信采集日志与时间戳，未修改学生代码、模型/协议、Prompt、Schema、输出上限或原业务断言。

## 命令、退出码与验证范围

下表 `R=.amp/in/orb-backup/regrade19676`，从课程仓库根目录运行；隔离运行器会切换到/app。完整脚本在包内，未修改学生源码或提交方断言。

| 命令 | 退出码 | 结果/日志 |
| --- | ---: | --- |
| `uv venv "$R/venv" --python 3.11`；`uv pip install --python "$R/venv/bin/python" -r "$R/source/chapter1/requirements-dev.txt"` | 各0 | install.log，依赖安装成功。 |
| `bash "$R/run-isolated.sh" -m pytest -q -p no:cacheprovider` | 0 | pytest.log，95 passed，学生原测，不冒充教师验收。 |
| `bash "$R/run-isolated.sh" scripts/acceptance.py --no-env` | 0 | acceptance.log，3通过/0失败/5未验证。SKIP不视作通过。 |
| `timeout 4s bash "$R/run-isolated.sh" main.py` | 124 | start.log，Application startup complete，监听8000后人为停止长驻进程，非启动失败。 |
| `bash "$R/run-isolated.sh" /checks/probes.py` | 0 | probes.log，P01–P07观察及对照完成，退出0不表示所有业务正确。 |
| `bash "$R/run-isolated.sh" /checks/stream_gate.py` | 0 | stream-gate.log，实际适配器解析＋本地HTTP，两个协议均在释放终态前收到正文。 |
| `bash "$R/run-isolated.sh" -m pytest -q -p no:cacheprovider /checks/contracts.py` | 首次2，修正脚本语法后1 | 首次为助教脚本多余右括号，不是学生缺陷，保留contracts-harness-error.log；仅修正助教脚本语法，没有放宽断言。最终contracts.log：5 failed、1 passed，与N1–N5一致；Agent429为正向对照。 |
| 首次 `python "$R/real-driver.py"`，其内运行隔离/checks/real.py | 外层0，子进程0 | broker.log/real.log及first402-broker.log/first402-real.log，六次HTTP402；原驱动/用例另存real-driver-first402.py/real-first402.py，退出0仅表示采集完成。 |
| 充值后 `python "$R/real-driver.py"`，其内运行相同隔离入口/checks/real.py | 外层0，子进程0 | recheck-broker.log/recheck-real.log/recheck-exit.log，六次HTTP200，五项功能成功、一项Anthropic结构化失败。脚本退出0仍仅表示采集完成，按逐项正文/valid/用量/终态判定，不按退出码冒充全通过。 |

指定课程week01没有可执行教师统一原始脚本，故教师原测不适用。本次按标准自行补测并保留断言；上次教师证据脚本未改写，未把旧脚本结果当作本次结果。

## 五项扣分均有独立证据

1. **N1，流式终止与错误处理扣2。** 条件：Anthropic正文后message_delta包含end_turn，尚无message_stop时上游发error(overloaded_error)。预期：error且无成功done；实际：忽略error，发done，Trace success。`contracts.py::test_anthropic_error_before_message_stop_is_failure`失败；P07有同输入Chat Completions正确报错的对照。源 `providers/anthropic.py::stream`只处理三类事件且不处理error/message_stop，`gateway.py::stream`仅检查finish_reason。不因同一错误账本success再扣观测分。
2. **N2，双协议结构化正常流程扣2。** 条件：统一response_format带title Schema，用户只说hello。预期：Anthropic实际请求含JSON/Schema提示或协议支持的约束，不能仅事后碰运气校验。实际：请求只有model/max_tokens/messages/thinking，title与JSON要求均消失。`test_anthropic_output_request_contains_constraint`失败，P01记录原始脱敏wire。适配器_payload没有读取output，Chat Completions同条件正确注入约束。保留两协议合法JSON归一化、失败标记分数，不再扣统一字段或双协议实现。
3. **N3，Token分类扣1。** 条件：实际OpenAI SDK从受控HTTP解析到prompt7/completion5/total12，completion_tokens_details.reasoning_tokens=3。预期：Trace推理3；实际：null，已知分类丢失。`test_openai_known_reasoning_usage_reaches_trace`失败，P01对照Anthropic可记3。base.complete保留嵌套结构，gateway._record_trace只读取顶层reasoning_tokens。学生test_reasoning_tokens_are_recorded的假Provider直接提供顶层值，解释了95 passed为何未暴露缺陷，不修改该断言。
4. **N4，失败调用记录扣1。** 条件：response_format=json_object，模型正文not-json。预期：valid=false同时失败Trace/统计可识别；实际：valid=false、json_parse_error，但Trace.status=success，errors统计不计此调用。`test_invalid_structured_response_trace_is_not_success`失败，P01同样确认空/截断/字段不符。结构化失败标记本身有效，不再次扣结构化失败处理。仅要求失败可识别，不强制HTTP错误状态。
5. **N5，限流HTTP429子项扣2。** 条件：同模型1RPM已耗尽，POST /gateway/chat stream=true。预期：HTTP429；实际：HTTP200，SSE error(rate_limited)。`test_stream_local_quota_is_http429[/gateway/chat]`失败；同测/agents/chat通过429，P02普通请求429。网关路由未调用preflight，准入仍发生在生成器迭代。保留普通请求的1分、独立性4分、恢复2分、配置1分。

## 首次402与充值后真实调用证据分开留存

| 协议与上游模型 | 普通 | response_format结构化 | SSE | 结论 |
| --- | --- | --- | --- | --- |
| Chat Completions，deepseek-flash | 402 | 402 | 402 | Insufficient Balance，未验证成功路径。 |
| Anthropic Messages，deepseek-v4-pro | 402 | 402 | 402 | billing_error/Insufficient Balance，未验证成功路径。 |

broker只接入api.deepseek.com/chat/completions与/anthropic/v1/messages；官方错误正文带request_id，见real.log（例如普通Chat b26156b9-c066-4578-8ca4-5bb936ece675、普通Anthropic 4cace9d5-5480-407c-afdd-0c9d990f9e05），响应头x-request-id为空。错误Trace保留attempts1、状态error、未知Token为null。不得复用上次DeepSeek成功证据冒充本次成功，也不将千问别名映射到DeepSeek冒充双模型。

### 充值后六次均为官方真实HTTP200，功能结果为五成功、一失败

协议对应路径和请求/响应模型均保持不变：Chat Completions→`https://api.deepseek.com/chat/completions`、`deepseek-flash`；Anthropic Messages→`https://api.deepseek.com/anthropic/v1/messages`、`deepseek-v4-pro`。下表ID是上游响应正文id，不冒充HTTP请求头ID；六次x-request-id响应头均为空，完整关联Trace见recheck-real.log。

| 协议/模式 | 上游响应关联ID | 输入/输出/总Token | 上游终态 | 网关正文与功能结论 |
| --- | --- | --- | --- | --- |
| Chat普通 | 28f5e620-c2c4-441f-8076-4cfb0f082fe7 | 8/1/9 | finish_reason=stop | OK，成功。 |
| Chat结构化 | a0f63963-0aae-4534-b51b-2d00e8ec3e2f | 88/5/93 | finish_reason=stop | `{"answer":"Paris"}`，valid=true，成功。 |
| Chat SSE | b01443b9-1c33-4872-aa71-381a2a2c682c | 8/1/9 | stop及[DONE] | 一个有效OK增量，解析成功；不要求短回答必须多块。 |
| Anthropic普通 | 8c1bd038-b702-4ff0-a5f2-4d275a8e2050 | 8/1/9 | stop_reason=end_turn | OK，成功。 |
| Anthropic结构化 | 14b4790b-6ec5-4077-a857-b178fe4d911c | 16/1/17 | stop_reason=end_turn | Paris，valid=false/json_parse_error；功能失败，Trace错误记success。 |
| Anthropic SSE | a3e2bbb5-4953-4236-8a18-090522831715 | 8/1/9 | end_turn及message_stop | 一个有效OK增量，解析成功。 |

- 总用量：输入136、输出10、合计146 Token；每次max_tokens=128、thinking关闭，固定六次请求、每次attempts=1，无fallback或额外付费重试。官方未返回推理分类，本轮不据null推断其修复；N3仍依据首次受控HTTP证据保留。
- 本轮没有上游HTTP错误正文；全部原始脱敏请求/响应（含SSE事件）及UTC时间留在recheck-broker.log。首次402错误正文仍保留，未覆盖。网关结构化失败原文为`Paris`，invalid_reason=`json_parse_error`，Trace ID为edcf4fc3-b335-4d40-9632-bc624382c4b8。
- 诊断：两个结构化请求使用相同自然语言问题与统一Schema；Chat请求实际注入JSON/Schema约束并成功，Anthropic出站请求没有这些约束，官方正常按“一词回答”返回Paris。上游HTTP200、end_turn且未截断，故这是N2的代码缺陷，不是充值未生效或上游故障；同时真实复现N4。不存在需用重试排查的瞬时错误，因此停止于六次，不通过改Prompt、额外提示或修改学生代码制造通过；N2仍扣2、N4仍扣1，不重复加扣。
- 核心验收前提的双模型真实接入已满足；结构化在Chat路由正常、Anthropic路由能校验和明确标记失败，属于部分缺陷而非整项完全缺失。六项功能均保有可执行证据，按评分标准结论改为“通过，需修复”，五项原缺陷及92分不变。父线程新增同周示例与本次N1/N2/N4分值一致，仅作为已确认口径，不修改指定课程基线。

## 覆盖、局限与复验条件

- A01启动；A03实际协议序列化/解析与默认工厂源码；A04未知模型400及可查Trace已验证。A02充值后两个模型、两种协议真实普通调用成功；原离线用例本轮不重跑。
- F01双协议门控通过；F02输出后无终态均error、只一次请求；Anthropic显式错误边界N1失败。F03/F04统一字段、围栏规范化、非法/空/截断/Schema不符标记通过，Anthropic生成约束N2失败。
- F05/F06新旧版本、变量及缺失行为由学生原测和源码覆盖。F07普通成功、上游失败、流式/准入失败有记录，分类和失败统计存在N3/N4。F08/F09实测三次、0.5/1.0退避及鉴权不重试，原测补充耗尽/fallback。
- F10/F11同供应商不同模型隔离、59.999/60秒边界恢复通过，HTTP状态N5失败。F12学生验收区分SKIP，新增隔离/恢复断言有效，未用测试数量代替功能验收。
- 附加建议不扣分：preflight异常未把新建trace_id写回错误响应，流式准入记录stream字段默认false；response_format非法类型在记录范围外；stream与response_format组合缺少明确拒绝；Anthropic thinking开关及缓存分类扩展本次未作扣分依据。未执行前端视觉验收或分布式/压测，本周不强制。
- 后续需修N1–N5，再补Anthropic结构化官方成功证据；已有双模型普通/流式及Chat结构化真实成功不等于这些缺陷修复。保持有效失败标志、实际HTTP状态、Trace分类/失败统计和协议约束都可由端到端用例验证。

## 交付状态与证据清单

仅生成 `.amp/in/week-grading/G19701786020272-19676-feedback.md`、同前缀`evaluation.md`及`evidence.tar.gz`；未写homework、未回填平台、未修改标准、未提交推送，未创建子线程，未向父线程发消息。

证据包包含reports中的两份同内容报告、checks三个离线脚本和real.py、real-driver.py、首次真实调用脚本快照、run-isolated.sh、首次/充值后logs、metadata.json、reference题目/评分标准/反馈模板及上次报告、source/chapter1文本源码与学生测试、MANIFEST.sha256。不含Cookie、真实密钥、Git凭据、.git、venv或依赖目录；不纳入学生截图二进制和旧证据整包。MANIFEST对除自身之外所有包内普通文件计算SHA256，打包后验证内外报告一致及清单完整。旧完整证据包仅在本orb-backup保留，不套娃纳入新包。
