# PI Agent 四容器 Docker Compose 部署与验收

本目录为第六周实战作业参考实现，使用一条 `docker compose up -d --build` 启动 **LiteLLM 网关 + PI Agent HTTP 服务 + Prometheus + Grafana** 四个容器，实现宿主可访问、密钥隔离、端到端指标采集与可视化看板自动装载。

---

## 一、服务调用关系与端口表

```mermaid
flowchart TD
    Host["宿主机 curl / 浏览器"] -->|127.0.0.1:8080| A["agent (PI Agent HTTP :8080)"]
    Host -->|127.0.0.1:4000| G["gateway (LiteLLM :4000)"]
    Host -->|127.0.0.1:9090| P["prometheus (:9090)"]
    Host -->|127.0.0.1:8765| F["grafana (:8765)"]

    A -->|"POST http://gateway:4000/v1/chat/completions"| G
    G -->|"HTTPS DeepSeek OpenAI-compatible API"| M["上游模型 (deepseek-flash)"]
    P -->|"GET http://gateway:4000/metrics/ (Bearer file)"| G
    P -->|"GET http://agent:8080/metrics"| A
    P -->|"GET http://localhost:9090/metrics"| P
    F -->|"PromQL http://prometheus:9090"| P
```

| Compose 服务名 | 职责 | 容器内端口 | 宿主机默认地址 | 端口环境变量 | 持久化卷 |
| :--- | :--- | ---: | :--- | :--- | :--- |
| `gateway` | LiteLLM 模型网关 | `4000` | `http://127.0.0.1:4000` | `GATEWAY_PORT` | 只读挂载 `gateway/litellm.config.yaml` |
| `agent` | PI Agent HTTP 服务 | `8080` | `http://127.0.0.1:8080` | `AGENT_PORT` | `agent-data:/app/data` |
| `prometheus` | 指标抓取与 PromQL 查询 | `9090` | `http://127.0.0.1:9090` | `PROMETHEUS_PORT` | `prometheus-data:/prometheus` |
| `grafana` | 监控看板与数据源展示 | `8765` | `http://127.0.0.1:8765` | `GRAFANA_PORT` | `grafana-data:/var/lib/grafana` |

> 容器间一律通过 Compose 服务名通信；所有宿主机端口仅绑定 `127.0.0.1`。如宿主机 `8765` 被 Eval 后端占用，可在 `.env` 将 `GRAFANA_PORT` 改为 `8766`，并在验收命令中同步替换。
>
> 启动顺序通过 `healthcheck` 与 `depends_on.<service>.condition: service_healthy` 控制为 `gateway → agent → prometheus → grafana`。该串行链仅用于本地作业确定性验收；生产环境监控系统应独立于业务服务启动。

---

## 二、依赖版本基线

| 组件 / 依赖 | 锁定版本 | 说明 |
| :--- | :--- | :--- |
| Node.js 运行时 | `node:22.21-bookworm-slim`（`engines >=22.19.0`） | 满足 Node ≥22.19 基线 |
| `@earendil-works/pi-agent-core` | `0.87.1` | 精确锁定版本并提交 `agent/package-lock.json` |
| `@earendil-works/pi-ai` | `0.87.1` | 通过 `openAICompletionsApi()` 对接 LiteLLM |
| `prom-client` | `15.1.3` | 导出标准 Prometheus 文本格式指标 |
| `typebox` | `1.3.7` | 声明 PI 内置工具参数 Schema |
| LiteLLM 网关镜像 | `ghcr.io/berriai/litellm:main-stable` | 四容器、无 Postgres 配置 |
| Prometheus 镜像 | `prom/prometheus:v3.1.0` | 每 15s 抓取三项任务 |
| Grafana 镜像 | `grafana/grafana:11.4.0` | 监听 `0.0.0.0:8765`，provisioning 自动装载 |

---

## 三、配置与快速启动

### 1. 准备环境变量

```bash
cp .env.example .env
```

编辑 `.env`，至少填入以下真实值：

- `DEEPSEEK_API_KEY`：上游 DeepSeek API Key（**仅注入 `gateway` 容器**）
- `LITELLM_MASTER_KEY`：本地网关管理密钥（同步映射为 Agent 的 `GATEWAY_API_KEY` 与 Prometheus 抓取凭据；限本地作业使用）
- `GRAFANA_ADMIN_PASSWORD`：Grafana 管理员密码（映射到 `GF_SECURITY_ADMIN_PASSWORD`）

> 若沿用课堂变量 `LITELLM_VIRTUAL_KEY`，请保持与 `LITELLM_MASTER_KEY` 一致；留空时 Compose 自动回退到 `LITELLM_MASTER_KEY`。

### 2. 启动与停止

```bash
# 一条命令构建并启动四个服务
docker compose up -d --build

# 查看健康状态（四服务应依次变为 healthy）
docker compose ps

# 停止服务（保留命名卷与历史数据）
docker compose down
```

---

## 四、接口与指标映射

### 1. LiteLLM 网关（`http://127.0.0.1:4000`）

| 接口 | 说明 |
| :--- | :--- |
| `GET /health/liveliness` | 存活探针，返回 HTTP 200 |
| `POST /v1/chat/completions` | 逻辑模型名 `deepseek-flash`，需带 `Authorization: Bearer $LITELLM_MASTER_KEY` |
| `GET /metrics`（重定向至 `/metrics/`） | 需带网关 Bearer 凭据，`curl` 使用 `-L` 跟随重定向 |

### 2. PI Agent 服务（`http://127.0.0.1:8080`）

| 接口 | 行为说明 |
| :--- | :--- |
| `GET /health` | 返回 HTTP 200 与 `{"status":"ok","service":"pi-agent",...}` |
| `POST /v1/runs` | 接收 `{"input":"...","tenant":"demo"}`；默认**同步**执行（超时 `AGENT_RUN_TIMEOUT_MS`，成功返回 HTTP 200 及 `run_id`、`status:"completed"`、`output`）；传 `"async": true` 时返回 HTTP 202 与 `run_id` |
| `GET /v1/runs/{run_id}` | 查询任意同步/异步运行的最新状态与终态结果（持久化于 `/app/data/runs/`，跨重启可查） |
| `GET /v1/runs/{run_id}/events` | 可选 SSE 事件流（`status`、`delta`、`tool`、`done`、`error`） |
| `GET /metrics` | 导出 Prometheus 文本格式真实运行指标 |

### 3. Prometheus 指标与 PromQL 映射

| 指标名 | 来源 | 类型 | 标签 / 含义 | 常用 PromQL |
| :--- | :--- | :--- | :--- | :--- |
| `litellm_proxy_total_requests_metric_total` | `gateway` | Counter | 网关处理总请求数 | `sum(litellm_proxy_total_requests_metric_total)` |
| `litellm_total_tokens_metric_total` | `gateway` | Counter | 网关累计 Token 用量 | `sum(litellm_total_tokens_metric_total)` |
| `litellm_spend_metric_total` | `gateway` | Counter | 网关累计估算成本（USD） | `sum(litellm_spend_metric_total)` |
| `agent_runs_total` | `agent` | Counter | `status`, `tenant`；Agent 终态运行总数 | `sum(agent_runs_total)` |
| `agent_run_duration_ms` | `agent` | Histogram | `status`, `tenant`；单次运行耗时（ms） | `sum(agent_run_duration_ms_sum) / sum(agent_run_duration_ms_count)` |
| `agent_runs_in_flight` | `agent` | Gauge | 当前并发执行中的运行数 | `agent_runs_in_flight` |
| `agent_tokens_total` | `agent` | Counter | `tenant`, `type`；Agent 侧 Token 计数 | `sum by (type) (agent_tokens_total)` |

---

## 五、按顺序验收方法

### 1. 离线单元测试与 Compose 配置校验

```bash
(cd agent && npm ci && npm run typecheck && npm test)
docker compose --env-file .env.example config --quiet
```

### 2. 一键端到端验收与安全审查

在 `.env` 配置完成且 `docker compose up -d --build` 全部健康后执行：

```bash
# 按作业第三节 1~3 顺序校验四入口、网关直连、三 targets UP 与单次 Agent 端到端增长
./scripts/verify.sh

# 脱敏安全审查（Dockerfile、镜像层、非 root 运行、厂商密钥隔离与 Prometheus token 文件权限）
./scripts/security-audit.sh
```

### 3. 重建并复验

```bash
docker compose down
docker compose up -d --build
./scripts/verify.sh
```

> **重建复验提示（Prometheus 5 分钟回看窗口）**：`docker compose down`（保留卷）后立刻重启时，重启后的 `gateway`/`agent` 内存计数器从 `0` 重新累加，而 Prometheus 默认 5 分钟 `lookback-delta` 内仍会回读重启前的同标签历史样本；若重启后首轮请求刚好把新计数器推进到与重启前相同的数值，可在稳态基线上再发一次请求或等待回看窗口过后再核对绝对计数增长。

实际验收结果、指标前后值对比、安全检查结论与两张 Grafana 实拍截图详见 [check.md](./check.md)。

---

## 六、工程优化说明

在 [agent/Dockerfile](./agent/Dockerfile) 与 [docker-compose.yml](./docker-compose.yml) 中落实了以下三项工程优化：

1. **多阶段构建与依赖缓存分层（`agent/Dockerfile` Stage 1 `builder` → Stage 2 `runtime`）**：构建阶段先复制 `package.json` 与 `package-lock.json` 执行 `npm ci`，再复制 `src/` 编译 TypeScript 并执行 `npm prune --omit=dev`；最终运行阶段仅拷贝编译产物 `dist/` 与生产依赖 `node_modules/`，剥离 `typescript`、`@types/node` 与源码，最终自建镜像体积仅 **93.3 MB**。
2. **非 root 用户运行（`agent/Dockerfile`）**：预先将 `/app` 与 `/app/data/runs` 属主设为官方内置非 root 用户 `node`（UID 1000），并以 `USER node` 启动服务。
3. **无外置工具的健康检查与受限凭据文件（`docker-compose.yml`）**：Agent 健康检查复用 Node 内置 `fetch`，无需在精简镜像中安装 `curl`/`wget`；Prometheus 在启动入口以 `nobody`（UID 65534）按 `umask 077` 写入 `0600` 的 `/tmp/gateway-token` 后 `unset LITELLM_MASTER_KEY` 再 `exec /bin/prometheus`，兼顾权限安全与单命令启动体验。
