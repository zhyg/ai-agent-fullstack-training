# 第六周作业内部评测附件：zhyg

- 学员：zhyg（仓库所有者自交）
- 仓库：https://github.com/zhyg/ai-agent-fullstack-training
- 分支：`agent-week06`
- 提交：`e0ed1610831bc5dc1a36775d901e0cf163e605b5`
- 评测日期：2026-12-07
- 作业目录：`hw-guide/week06/pi-agent-compose`
- 平台记录号：无。本次按仓库分支批改，不回填极客时间。
- 环境：Docker 29.10.1，Compose v2.32.4，存储驱动 vfs。LiteLLM 镜像 `ghcr.io/berriai/litellm:main-stable`，包版本 1.112.2，镜像创建时间 2026-12-04。Prometheus `prom/prometheus:v3.1.0`。Grafana `grafana/grafana:11.4.0`。Agent 基础镜像 `node:22.21-bookworm-slim`。PI `@earendil-works/pi-agent-core` 与 `@earendil-works/pi-ai` 均为 `0.87.1`。逻辑模型名 `deepseek-flash`，上游 `https://api.deepseek.com/v1`，该模型名在官方模型列表中存在。
- 宿主机端口：4000、8080、9090、8765，均绑定 `127.0.0.1`。

## 总分

| 项 | 值 |
| --- | --- |
| 已确定得分 S | 100 |
| 已确认失分 D | 0 |
| 待定分 U | 0 |
| 当前成绩 | 100.00 / 100 |
| 等级 | 优秀 |
| 是否暂评 | 否 |
| 内部验收结论 | 通过 |
| 内部参考范围 | 不适用（U=0） |

核心验收五项均已在教师补跑中核对：四容器健康且四个入口可达；厂商密钥只注入 gateway；一次真实 Agent 请求 `completed` 且 `output` 非空；三个抓取任务 `UP`，网关与 Agent 导出真实业务指标；排除其他流量后两侧计数相对基线增长，Grafana 数据源可查询，四类面板齐全，且超过两个面板显示本轮非零数据。

## 逐项计分

每个子项失分与待定均为 0。证据位置写相对作业目录。

| 编号 | 满分 | 得分 | 证据 |
| --- | ---: | ---: | --- |
| A1 | 4 | 4 | `gateway/litellm.config.yaml` 只读挂载到 `/app/config.yaml`。逻辑名 `deepseek-flash` 映射 `openai/deepseek-flash`，`api_base` 取 `DEEPSEEK_API_BASE`。 |
| A2 | 5 | 5 | Compose 只把 `DEEPSEEK_API_KEY` 放进 gateway。运行时 gateway 敏感变量名为 `DEEPSEEK_API_KEY,LITELLM_MASTER_KEY`；agent 为 `AGENT_MAX_TOKENS,GATEWAY_API_KEY`；prometheus 主进程环境中 `LITELLM_MASTER_KEY` 计数为 0；grafana 无厂商密钥。 |
| A3 | 6 | 6 | `GET /health/liveliness` 200，正文 `I'm alive!`。直连 `POST /v1/chat/completions` 鉴权通过，`choices[0].message.content` 为「幂等是指同一个操作执行一次与执行多次对系统状态产生的影响相同。」`finish_reason=stop`，`usage.total_tokens=124`。 |
| A4 | 5 | 5 | `GET /metrics` 跟随重定向后有 175 行 `litellm_*`。隔离流量后，`sum(litellm_proxy_total_requests_metric_total)` 从 1 增到 2。 |
| B1 | 5 | 5 | `package.json` 精确锁定 PI 0.87.1，`package-lock.json` lockfileVersion 3 且含 integrity。Dockerfile 先复制锁文件执行 `npm ci`，再复制源码。`.dockerignore` 排除 `node_modules`。构建日志显示上下文 106 kB，不含宿主机 `node_modules`。 |
| B2 | 5 | 5 | 监听 `0.0.0.0:8080`。启动日志 `gateway_base_url` 为 `http://gateway:4000/v1`，`gateway_api_key_configured` 为 true。调用走 `@earendil-works/pi-agent-core` 的 `runAgentLoop` 和 `@earendil-works/pi-ai` 的 `openAICompletionsApi()`，不是普通 HTTP 伪装。已对照 0.87.1 发布包：`createProvider`、`createModels`、`envApiKeyAuth`、`openAICompletionsApi`、`runAgentLoop` 均存在，且 `models.streamSimple` 会把显式 `apiKey` 传给上游。运行数据卷 `agent-data:/app/data`。 |
| B3 | 7 | 7 | `GET /health` 200，JSON 含 `status: ok`。同步 `POST /v1/runs` 接收 `input`、`tenant`，超时 90000 ms，返回 `run_id`、`status`、`output`。首轮 `run_2a5a15e9f47b4b9e`，`completed`，`duration_ms=1210`，output 非空。`GET /v1/runs/{run_id}` 结果一致。 |
| B4 | 8 | 8 | `/metrics` 为 Prometheus 文本。`agent_runs_total` 为 Counter，标签 `status`、`tenant`。`agent_run_duration_ms` 为 Histogram，单位毫秒，面板 `unit=ms`。本轮后 Prometheus 中 `sum(agent_runs_total)` 从无样本变为 1。 |
| C1 | 4 | 4 | `prometheus/prometheus.yml` 抓取 `gateway:4000/metrics/`、`agent:8080/metrics`、`localhost:9090/metrics`。实测三个任务 `health=up`，`lastError` 为空。 |
| C2 | 3 | 3 | `authorization.credentials_file: /tmp/gateway-token`，这是 Prometheus 现行字段，等价于已弃用的 `bearer_token_file`。启动入口 `umask 077` 写入后 `unset`。实测文件 `-rw------- nobody nobody`，主进程不再带 `LITELLM_MASTER_KEY`。网关 target 为 `UP`，说明凭据有效。 |
| C3 | 5 | 5 | 卷 `prometheus-data:/prometheus`。健康检查请求 `/-/healthy`，实测 200，正文 `Prometheus Server is Healthy.`。日志走 stdout，样本为 Prometheus 自身 INFO 行。 |
| C4 | 3 | 3 | `GF_SERVER_HTTP_ADDR=0.0.0.0`，`GF_SERVER_HTTP_PORT=8765`。`GRAFANA_ADMIN_PASSWORD` 映射到 `GF_SECURITY_ADMIN_PASSWORD`。`/api/health` 为 `database: ok`，version `11.4.0`。首页 HTTP 302 到 `/login`。 |
| C5 | 4 | 4 | provisioning 数据源 uid `prometheus`，地址 `http://prometheus:9090`。Dashboard 提供者指向 `/var/lib/grafana/dashboards`，API 能查到 uid `pi-agent-overview`。卷 `grafana-data:/var/lib/grafana`。 |
| C6 | 6 | 6 | 面板查询分别为网关请求总数、Token 用量、累计成本、Agent 运行总数、平均耗时、错误数。教师补跑后面板值为请求 2、Token 518、成本 $0.000286、运行 1、平均耗时 1.2 s。至少两个面板非零。错误数为 0 符合标准，不要求人为制造失败。 |
| D1 | 6 | 6 | Compose 四个服务，网络 `pi-agent-net`。容器端口 4000、8080、9090、8765，宿主机发布为 `127.0.0.1` 对应端口。四个入口实测可达。 |
| D2 | 6 | 6 | gateway、agent 健康检查可执行且通过。`depends_on` 加 `condition: service_healthy` 覆盖 gateway→agent、agent→prometheus、prometheus→grafana。Grafana `start_period: 40s`，实测从 starting 变为 healthy。 |
| D3 | 5 | 5 | `.env.example` 只有占位值。`.gitignore` 排除 `.env`。`agent/.dockerignore` 排除 `.env` 与 `node_modules`。提交树中无 `.env`，扫描无长 `sk-` 密钥。镜像 history 无厂商密钥变量名。密钥只在运行时注入。 |
| D4 | 3 | 3 | README 规定 `docker compose up -d --build` 与 `docker compose down`。教师执行 down 退出码 0，再 up 后四服务 healthy。首次创建 `.env` 已在 README 说明，不算额外启动步骤。 |
| E1 | 3 | 3 | README 写清调用关系、版本、配置、端口、接口、指标映射和验收命令。`check.md` 留有健康状态、直连回答、targets、`run_de87624a03014159`、两侧前后值和两张截图。 |
| E2 | 2 | 2 | `check.md` 与 `scripts/security-audit.sh` 给出 Dockerfile、构建上下文、镜像层、Agent 凭据四类脱敏结论。教师核对代码、忽略规则、镜像 history 和运行时变量名，结论一致。不因未另交检查脚本扣分；脚本本身是加分材料。 |
| E3 | 2 | 2 | Dockerfile 多阶段构建，并以 `USER node` 运行。README 写明改动位置。镜像运行用户 `uid=1000(node)`。不要求三项全做，也不要求量化对比。 |
| E4 | 3 | 3 | `docker compose down` 保留三个命名卷后重新启动。四服务再次 healthy。新请求 `run_eb3a94a9ccea4714` 与 `run_5c3bfada6ef743c0` 均为 `completed` 且 output 非空。按标签查询，`tenant=rebuild` 从无到 1，网关进程计数从 1 到 2。Dashboard 仍由 provisioning 加载，重建后截图显示请求 3、运行 2。 |

## V1–V9

评测限制：本 orb 的 Docker 桥接网络不能解析并访问外网，`docker build` 的 BuildKit 会话也会中断 `npm ci`。因此教师补跑时用经典构建器加 `--network host` 构建 Agent 镜像，再用只存在于 `/tmp` 的覆盖文件把四个容器放到 host 网络，并把服务名指到 `127.0.0.1`。学员的 `docker-compose.yml` 未修改。这只绕过评测网络，不改变端口、密钥注入、抓取目标和健康依赖。默认桥接网络下，四服务仍能达到 healthy，只是网关访问上游超时。

| 用例 | 结果 |
| --- | --- |
| V1 | 学员材料：`docker compose up -d --build` 后四服务 healthy。教师补跑：构建成功，up 退出码 0，四服务 healthy。构建命中 `npm ci` 层后完成多阶段镜像。 |
| V2 | 四个探针均 HTTP 200。Agent JSON 含 `status: ok`。Grafana `database: ok`。首页 302 到登录页。 |
| V3 | 直连回答非空。网关 `/metrics` 175 行 `litellm_*`，含请求、Token、成本计数。Agent `/metrics` 含 Counter 与 Histogram 定义。 |
| V4 | 三个 target `UP`，地址分别为 `http://gateway:4000/metrics/`、`http://agent:8080/metrics`、`http://localhost:9090/metrics`。token 文件 `0600`，属主 nobody。 |
| V5 | 基线时间约 2026-12-07T08:32:30Z。网关计数基线 1，Agent 运行计数无样本。请求 `input=用一句话说明什么是幂等`，`tenant=demo`。`run_2a5a15e9f47b4b9e`，`completed`，output 非空，耗时 1210 ms。期间无其他测试流量。 |
| V6 | 轮询第 2 次，约 15 秒：网关 1→2，Agent 无样本→1。两侧都超过基线。 |
| V7 | Grafana 数据源可代理查询。时间范围 Last 15 minutes。面板非零值与 Prometheus 一致。截图见 `.amp/in/artifacts/grafana-live-full.png`。 |
| V8 | 密钥隔离、忽略规则、三数据卷、stdout 日志、非 root 与多阶段构建均核对通过。 |
| V9 | `docker compose down` 退出码 0，三个卷仍在。再次 up 后四探针 200，三 target `UP`，旧 run 文件仍在 `/app/data/runs/`。新请求 `run_eb3a94a9ccea4714` 与 `run_5c3bfada6ef743c0` 成功。Dashboard 自动加载。截图见 `.amp/in/artifacts/grafana-rebuild.png`。 |

## 重建后的汇总查询

重启后 Prometheus 默认回看窗口内，`sum(litellm_proxy_total_requests_metric_total)` 与 `sum(agent_runs_total)` 先显示重启前的 2 和 1。此时网关进程内新计数已是 1，Agent 进程内 `tenant=demo` 已是 1，但同标签历史样本仍被汇总进去，所以第一条复验请求没有让 `sum()` 立刻加 1。

这与 README 写明的 5 分钟 `lookback-delta` 一致，不判为指标未更新。随后只发 `tenant=rebuild` 的一次请求，进程内网关计数 1→2，Agent 新增 `tenant=rebuild` 1。等待一个抓取周期后，Prometheus 按标签查出 `demo=1`、`rebuild=1`，`sum(litellm_proxy_total_requests_metric_total)=3`。没有其他流量，也没有重启计数器。

## 离线测试

在作业目录执行 `npm ci && npm run typecheck && npm test`，Node v26.13.1。`tsc --noEmit` 无错误。7 个测试全部通过，覆盖健康检查、同步运行、持久化、指标、异步 202、SSE、超时与输入校验。这些测试使用替身 runner，不代替上面的真实模型调用。

## 学员材料核对

`check.md` 记录首轮 `run_de87624a03014159`，网关计数 1→2，Agent 计数无样本→1；重建后 `run_446661c29b044031`，两侧 2→3 与 2→3。两张截图的可见数字与这些记录一致，面板标题和查询也与 Dashboard JSON 一致。教师补跑得到同一形状的结果，只是 run_id 和绝对值不同。未发现把固定文本当作指标，或只用历史截图代替本轮数据。

## 未扣分说明

- LiteLLM 镜像标签是 `main-stable` 而不是摘要。题目允许官方镜像，配置与真实调用已验证，不扣分。
- Prometheus 使用 `credentials_file` 而不是示例里的 `bearer_token_file`。现行文档中后者已弃用，前者是等效且被推荐的字段，target 实测 `UP`。
- 耗时面板标题写毫秒，Grafana 按 `unit=ms` 显示成秒。查询与单位一致，不是 1000 倍错误。
- 同步接口同时提供查询接口和可选 SSE，多于题目最低要求，不另加分，也不扣分。
