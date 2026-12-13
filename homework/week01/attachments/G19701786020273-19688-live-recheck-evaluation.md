# 第一周作业评测附件

- 学员：Geek_1d10b0；学号：G19701786020273；记录：19688；status：1；week01/article1009056。
- 课程仓库：https://github.com/zhyg/ai-agent-fullstack-training；参考远程分支：feat/guide；实际检出 detached HEAD：f6bc405e74a9d8cbaae664beb73cb83869ed97d2。
- 学生仓库：https://github.com/sssss3001/llm-gateway；克隆时默认分支 main；固定 detached HEAD：80e377e126f45b4917143e506eefabae59215c0e。评测前后学生工作树干净，源码及原始测试未修改。
- 评测日期：2026-12-13，Asia/Singapore；首次日志使用UTC约03:53–03:57（新加坡11:53–11:57）；充值后真实复验UTC 04:15:07–04:15:15（新加坡12:15:07–12:15:15）。
- 总分：97/100；作业等级：优秀；验收结论：通过，需修复。
- 当前依据：充值后官方双模型普通、SSE、结构化非流式、结构化SSE共8场景真实成功，已补齐真实接入证据。原三项缺陷未修复，按原扣分保持97分，不再标暂评。首次四次402及日志仍完整保留，未作为代码缺陷扣分；首次402具体原因未取得响应正文，不能反推其确切错误正文。
- 已完整阅读固定课程提交的第一周题目、评分标准（含扣分示例）和反馈模板；本次亲自评测，无子线程、无平台写入、无homework写入、无提交推送。

## 评分明细

| 评分项 | 子项实际得分（对应标准顺序） | 得分 | 依据与扣分原因 |
| --- | --- | ---: | --- |
| 统一接口与适配器 | 统一接口3/3；按model路由4/4；双协议4/4；统一结果4/4 | 15/15 | 同一POST入口；未知模型明确拒绝；两种路径、请求体及事件解析不同，充值后双协议真实生成成功。 |
| 流式输出 | 双模型SSE5/5；真实增量5/5；终止错误3/3；输出后不重试2/2 | 15/15 | 首次双协议门控补测证明终态前下发delta且UTF-8分片正确；充值后两模型普通SSE、结构化SSE均真实取得delta和done。EOF及显式错误的首次离线证据保留。 |
| 结构化输出 | 双协议正常流程4/4；JSON解析3/3；失败处理3/3 | 10/10 | 双协议Schema非流式及SSE真实成功，模型内容可解析且与parsed一致；首次非法、空、截断、围栏正文及引用补测证据保留。没有结构修复流程，不强制实现。 |
| 提示词版本管理 | 存储3/3；替换3/3；旧版本2/2；缺失处理2/2 | 10/10 | 文件模板v1/v2保留，实际进入上游system，变量及缺失版本均有断言。 |
| 可观测性 | Token分类5/5；延迟4/4；关联查询3/3；失败记录2/3 | 14/15 | 正常终态完整快照与缓存口径、流式TTFT、JSON日志有证据；D2：中断丢失已知用量扣1。日志为可按request_id检索的记录入口，不强制另建数据库查询接口。 |
| 统一错误与重试 | 错误映射3/4；退避4/4；次数3/3；不可重试3/3；可验证1/1 | 14/15 | D1：上游400变502扣1；408/503后成功为3次，等待0.25/0.5秒；持续429最多4次，等待0.25/0.5/1秒；401只请求一次。直接httpx，无SDK叠加。 |
| 按模型独立限流 | 独立4/4；HTTP429 3/3；恢复2/2；可配置1/1 | 10/10 | 原始脚本和补测均验证隔离，流式超限也为HTTP429；短窗口补测恢复成功。 |
| 源码、README与验证脚本 | 完整2/2；启动3/3；curl2/2；验证覆盖2/3 | 9/10 | 依赖完整，uvicorn启动health200，README有PowerShell curl示例；D3：原始验证脚本无恢复断言扣1。 |
| 合计 | 15+15+10+10+14+14+10+9 | 97/100 | 扣分1+1+1=3；等级只按总分。 |

## 环境、版本及实际导入路径

- Linux orb，CPython 3.11.16；依赖严格按学生requirements.txt的区间安装，锁定结果见dependencies.txt（FastAPI 0.168.0、httpx 0.29.0、Pydantic 2.14.4等）。使用uv创建独立venv及安装，等价替代README中Windows venv/pip命令；PowerShell命令语法未在Linux执行，不据此扣分。
- 本机源码：`.amp/in/orb-backup/grading19688/student`；venv：同级`venv`。隔离后工作目录`/student`，PYTHONPATH=`/student`。
- 实际导入：`gateway.main=/student/gateway/main.py`、`gateway.adapters=/student/gateway/adapters.py`、`gateway.service=/student/gateway/service.py`、`gateway.contracts=/student/gateway/contracts.py`；见supplement.log的IMPORT行。学生verify从`/student/verify.py`执行，模板目录`/student/prompts`。依赖从`/venv/lib/python3.11/site-packages`加载，不借用课程仓库同名模块。
- bubblewrap只读挂载学生文件、评测脚本和Python运行时，清空环境，独立PID与/proc，离线独立网络；实际探针确认secret_env_keys为空、宿主`/home/user/.env`不可见。学生进程未挂载课程.git、宿主HOME或平台Cookie文件。评测目录内学生.git仅含其公共仓库元数据，不含课程Git凭据。
- 真实模式共享网络以访问127.0.0.1可信代理，但仍清空环境并隔离文件系统/PID。学生adapter只持有占位字符串，真实密钥仅由宿主可信代理从DEEPSEEK_API_KEY读取并注入到固定DeepSeek官方域名。代理仅接受两条固定路径和对应模型，不转发学生Authorization；不记录请求鉴权头。

## 命令、退出码及验证结果

以下相对路径均以课程仓库根目录为基准，R=`.amp/in/orb-backup/grading19688`。证据包保留脚本及日志，run.sh中的ROOT需在异机复现时改为实际证据目录；这是路径配置，不改业务代码或测试断言。

| 操作/命令 | 退出码 | 实际结果与证据 |
| --- | ---: | --- |
| `git fetch --quiet origin feat/guide`；`git checkout --detach f6bc405e74a9d8cbaae664beb73cb83869ed97d2` | 各0 | 指定课程提交已检出。 |
| 清空环境、禁用credential.helper的`git clone https://github.com/sssss3001/llm-gateway $R/student` | 0 | GitHub克隆成功，非Gitee，无超时重试。 |
| `git -C $R/student checkout --detach 80e377e126f45b4917143e506eefabae59215c0e` | 0 | 固定学生提交。 |
| `uv venv $R/venv`；`uv pip install --python $R/venv/bin/python -r $R/student/requirements.txt` | 各0 | 安装24个依赖，无缺测试依赖。 |
| `bash $R/run.sh /student/verify.py` | 0 | 原始8项测试全部通过；offline.log。 |
| `bash $R/run.sh /assessment/supplement.py` | 1 | 初始教师探针6通过、1失败、1错误；见下述探针排错说明，未直接转成学生扣分。supplement.log。 |
| `bash $R/run.sh /assessment/final_checks.py` | 0 | 9项验证通过，其中含复现已知错误行为的诊断断言及不计分兼容探针，不能解读为业务无缺陷；final_checks.log。附带真实uvicorn/health启动检查200，进程清理SIGTERM退出-15。 |
| `$R/venv/bin/python $R/trusted_live.py` | 0 | 可信编排正常结束，内部学生脚本退出0，但4次官方HTTP402，0次模型生成成功；live.log。脚本不以退出0代表真实验收通过。 |
| `$R/venv/bin/python $R/trusted_recheck.py > $R/recheck.log 2>&1` | 0 | 充值后8/8真实场景成功，子进程退出0；官方路径均HTTP200，每场景attempts=1。证据recheck.log、recheck_upstream.jsonl、recheck_summary.json。未重跑离线测试。 |
| `bash $R/run.sh -c 'import httpx,runpy; exec("async def reject(self,request):\n return httpx.Response(503,request=request)"); httpx.MockTransport.handle_async_request=reject; runpy.run_path("/student/verify.py",run_name="__main__")'` | 1（预期） | 外部故障注入，未编辑学生verify.py；8测试中5失败2错误1通过，脚本能显示失败并非无条件通过；negative_control.log。 |
| `uv pip freeze --python $R/venv/bin/python` | 0 | dependencies.txt。 |
| `git -C $R/student status --porcelain` | 0 | 空输出，学生源码无修改。 |

初始探针排错：Messages门控错误地在message_start之后、首文本之前就阻塞，属于教师测试设计错误；另误预期缺输入字段触发500，学生实际正确包装为502。保留原始supplement.py/log不改写，在final_checks.py用正确终态门控及实际错误封装断言复验。学生源码、verify及已有可信测试均未修改。最终9项包括两个“部分终态用量”兼容探针，不按测试数量或通过率计分。

## 首次真实调用记录（402历史证据）

仅使用`https://api.deepseek.com`，不使用第三方兼容网关；可信代理改变传输目的地后将请求原样发送官方路径，未修改adapter payload、事件解析、模型名称。活测将总deadline由45秒配置为75秒，未改学生业务代码。

| 别名 | 配置的上游模型 | 协议/官方路径 | 场景 | 官方HTTP | 网关HTTP | 请求关联ID |
| --- | --- | --- | --- | ---: | ---: | --- |
| pro | deepseek-v4-pro | Responses `/responses` | 普通 | 402 | 502 | a239df74f8ed45d194d529d40c6e7a63 |
| pro | deepseek-v4-pro | Responses `/responses` | 模板v2+Schema SSE | 402 | 502 | 6de7aea1a453404798e873cd7bb89da6 |
| flash | deepseek-flash | Messages `/anthropic/v1/messages` | 普通 | 402 | 502 | ee452f32a78b4b6d85521eed8538d0a3 |
| flash | deepseek-flash | Messages `/anthropic/v1/messages` | 模板v2+Schema SSE | 402 | 502 | 520bf7a6adb6444b8b4abc4dc235f8a3 |

首次所有请求attempts=1、status=failed、usage=null、ttft=null；总延迟约741.19/629.40/605.35/651.72毫秒。官方未提供x-request-id，记录为null而非虚构。首次尚不能证明模型执行成功，充值后证据见下一节。README中的`verify.py --live`原入口未直接执行，改由隔离代理场景调用执行；首次失败没有计作通过。没有额外消耗模型额度验证离线可测部分。

## 充值后真实复验（当前结论依据）

2026-12-13新加坡12:15:07–12:15:15，仅沿用固定学生提交及安全代理/隔离入口，不重做离线评测。新增教师live_recheck.py调用原有create_app/Gateway/adapter，trusted_recheck.py仅替换占位鉴权并将请求发至DeepSeek官方；未改学生payload、解析或业务代码。普通输出上限64，结构化上限128；结构化使用原验证脚本FORMAT和ticket/v2模板。保留原live.log，不覆盖首次402。

全部官方HTTP200，网关HTTP200，各attempts=1，代理亦仅8次上游请求，无失败与重试。本次无错误响应正文，官方原始成功SSE正文及每块接收时间保存在recheck_upstream.jsonl；响应头均未提供x-request-id，采用事件内response.id/message.id记录官方标识，并与网关request_id逐项关联。Responses终态均response.completed/status=completed；Messages均message_stop，普通stop_reason=end_turn，结构化stop_reason=tool_use；下游流式均delta→done、无error。

| 场景 | 官方路径/返回模型 | 网关request_id | 官方response/message ID | 输入/输出/总Token | TTFT/总耗时ms |
| --- | --- | --- | --- | --- | --- |
| pro普通 | /responses / deepseek-v4-pro | 27e4f334fa3e4b29b0ec26fffc016e0f | 863e354c-5efc-4b83-9e82-a936c0b3ac98 | 9/1/10 | 1166.70/1254.08 |
| pro SSE | /responses / deepseek-v4-pro | 34948f1c411645a9911a53de6dda84af | db0b99f2-c230-4659-93b8-e720ddadbc4d | 9/1/10 | 1078.32/1169.61 |
| pro结构化 | /responses / deepseek-v4-pro | e98af9339dcb498ea695d151ccb2d821 | d47c47f5-db08-4536-8128-19206b9451e4 | 108/13/121 | 1316.63/1508.74 |
| pro结构化SSE | /responses / deepseek-v4-pro | 823689ac1b4540f38dd6aca5f1988154 | eb3b7dac-de78-4e8c-9ffd-5f236a3b8e1f | 108/14/122 | 1238.01/1467.88 |
| flash普通 | /anthropic/v1/messages / deepseek-flash | e0552d88e68c42218b52d9e2a158245e | 06236e17-12cd-4318-bec1-39bc48d2e80e | 9/1/10 | 695.70/740.54 |
| flash SSE | /anthropic/v1/messages / deepseek-flash | 34cae9dc58e147ea94b6bfa4f9905342 | d4c0c8a1-f632-41ff-bbec-82aeac94bc12 | 9/1/10 | 344.49/466.42 |
| flash结构化 | /anthropic/v1/messages / deepseek-flash | e2c08d85b51c46efb07eac147845343e | bd0f963b-9b21-421a-b828-47ab57ec761b | 338/56/394 | 603.32/701.93 |
| flash结构化SSE | /anthropic/v1/messages / deepseek-flash | f14ce7dfd0eb483681ff2fb87bed8508 | e0d44b79-13c3-44d7-bd3f-b6974876a044 | 338/65/403 | 662.29/828.48 |

合计输入928、输出152、总1080 Token；不再次累加缓存子类。flash结构化SSE上游input_tokens=210、cache_read_input_tokens=128，网关输入总量338，符合官方口径；其余缓存命中为0。Responses推理Token均0；Messages未提供推理分类，网关null。结构化四场景均通过JSON解析、字段/枚举和parsed一致性断言，并引用v2模板。全部非流式也读真实上游流，因此可获得TTFT，不是将整包耗时冒充首Token。

安全复核：recheck.log再次确认敏感环境变量列表为空、宿主.env不可见；实际导入仍为/student/gateway下四个模块。真实Key仅在可信代理内存中；所有日志写入前去除该真实值，包生成时再对环境中的凭据实际值扫描。没有平台Cookie、课程.git或Git凭据挂载。

剩余范围：原D1/D2/D3未修复，正常路径真实成功不证明异常分支正确；本次不重跑或改写原离线评测，仍以首次源码及动态复现为扣分依据。首次402原因正文未留存，不补造；本次没有接口阻断或新代码失败，故无需失败诊断后的额外重试。验收改为“通过，需修复”，三项各1分仍扣，总分重新加总为97分，优秀。

## 待修复问题与最小复现

### D1：调用方可修正的上游400被映射502（扣1分）

- 所属：统一错误与重试的错误映射，3/4；其他项目不重复扣。
- 输入：统一入口pro普通请求，受控上游直接返回HTTP400。
- 预期：统一4xx错误，提示调用方修正请求，不重试。
- 实际：HTTP502，code=upstream_rejected，上游请求次数1。不是重试缺陷。
- 根因：`student/gateway/adapters.py:17–29`将除特定状态外所有拒绝统一映射502。
- 最小命令：`bash $R/run.sh /assessment/final_checks.py`，查看`test_400_mapping_repro`及final_checks.log的`REPRO upstream400`。最小输入由supplement.py的Checks.chat生成，仅model和一条user消息。
- 不把真实402本身再列为另一个扣分点；固定评分标准已给“上游4xx映射502只扣映射1分”的口径。

### D2：流中断的失败记录丢失已知用量（扣1分）

- 所属：可观测性失败调用记录，2/3；流式处理已正确通知客户端，不再扣终止分，也不重复扣Token分类。
- 受控上游事件：`message_start.message.usage={input_tokens:7,output_tokens:0,cache_read_input_tokens:3}` → 文本hello → `error(overloaded_error)`；没有正常终态。
- 预期：客户端收到error，日志status=failed；保留已收到的输入用量7与缓存3，并明确最终用量不完整。
- 实际：客户端收到delta、error，无done；attempts=1，日志status=failed、usage=null，已知量丢失。
- 根因：`student/gateway/adapters.py:186–220`不处理message_start，只在message_delta取usage；service仅在Finished时入账。
- 最小命令：`bash $R/run.sh /assessment/final_checks.py`，`test_failure_known_usage_lost_repro`；证据final_checks.log的`REPRO known_usage_lost`含完整失败日志。
- 此项仅要求记录已知信息，不要求把初始快照当最终计费量。正常完成时应采用DeepSeek官方声明的最终完整usage，不能把初始与最终累加。

### D3：提交方脚本没有配额恢复断言（扣1分）

- 所属：验证脚本覆盖，2/3。实际服务恢复已通过教师补测，限流功能不扣分。
- 源码：`student/verify.py`的`test_independent_rate_limits`只检查pro成功、pro超限、flash成功；全文无窗口等待/时钟推进后的恢复断言。
- 预期：独立配额与窗口恢复均有有效断言；实际原脚本没有覆盖F11。
- 最小命令：`rg -n 'window|sleep|arrivals|rate_limit' $R/student/verify.py`结合`test_independent_rate_limits`全文；离线原始脚本仍8/8通过。
- 教师对照：final_checks继承的`test_window_recovery_and_stream_limit`将窗口配为0.03秒，确认429、flash成功，等待0.04秒后pro恢复200。证明遗漏是测试覆盖缺口而非限流实现缺陷。

## 不扣分探针与协议口径

- 两个部分usage探针分别触发缺input_tokens的502，或最终input_tokens=0覆盖初始7；这是可复现的兼容性表现，不按DeepSeek现有契约扣分。
- 核对学生README链接的DeepSeek官方文档`https://api-docs.deepseek.com/guides/anthropic_api/`，2026-12-13读取：“Use the final message_delta.usage as the request's token usage; do not add it to the initial usage in message_start.”因此正常终态采用完整最终快照符合该上游的声明。不能把通用Anthropic部分快照假设套到DeepSeek上扣2分；D2针对终态未到时已经收到但丢失的信息，与正常合并策略不同。
- 没有因未实现Redis、数据库、额外结构修复或额外流式Schema能力扣分。没有因Linux未跑PowerShell示例而扣分。真实402与模型协议接入未成功都标为未验证，不算代码失败。

## 补交要求

- 修复D1和D2并加入对应回归；D3补充窗口恢复断言。
- 双模型真实接入证据已补齐，不再要求因首次402重新补交同样证据。
- 修复三项问题后再复验异常路径并重新计分；保留本次已通过的双协议真实调用及首次旧模板版本、非法JSON拒绝、重试上限与独立限流证据。当前为“通过，需修复”，不将正常路径成功写成缺陷已修复。

## 交付校验

证据包内含与外部逐字节一致的feedback/evaluation、checklist.md、SHA256SUMS、固定学生源码、原始verify、测试脚本、依赖版本文本及脱敏日志；不含venv、依赖代码、Git凭据、Cookie、真实密钥或学生.git。SHA256SUMS列出包内除其自身外全部文件；外部与包内报告比对、分值加总、反馈字数、源码哈希及敏感值检查由package.py执行，结果见checklist.md。最终文件名：G19701786020273-19688-feedback.md、G19701786020273-19688-evaluation.md、G19701786020273-19688-evidence.tar.gz。
