# 第六周作业验收记录（脱敏）

> 验收目录：`hw-guide/week06/pi-agent-compose/`
> 验收时间：2026-12-07 UTC
> 脱敏声明：以下全部为本次真实运行的输出摘录，已剔除所有真实 API Key、网关密钥、Grafana 密码及插值后的 Compose 明文配置。

---

## 一、离线测试与配置静态校验

1. **PI Agent 类型检查与单元测试**（`(cd agent && npm run typecheck && npm test)`）：
   - `tsc -p tsconfig.json --noEmit`：通过（0 errors）
   - Node 22 原生测试 `7/7` 通过：
     - `createAgentMetrics exports Prometheus text format with real run counters and duration histogram`
     - `redactText masks Bearer tokens, sk keys, and inline secrets while preserving normal text`
     - `redactValue recursively masks sensitive object keys while preserving numeric token usage`
     - `normalizeGatewayBaseUrl appends /v1 cleanly`
     - `GET /health, sync POST /v1/runs, GET /v1/runs/:id, persistence, and GET /metrics`
     - `async POST /v1/runs returns 202 and streams SSE events until completed`
     - `timeout and input validation errors return expected status codes and metrics`
2. **Compose 与看板静态校验**：
   - `grafana/dashboards/pi-agent-overview.json` JSON 校验通过
   - `docker compose --env-file .env.example config --quiet` 校验通过

---

## 二、阶段 1：四容器启动与四个宿主机入口探针

执行 `docker compose up -d --build`，四个容器严格按 `gateway → agent → prometheus → grafana` 依赖链依次进入 `healthy`（依赖层缓存命中后 `agent` 增量构建耗时 `2.1s`）：

### 1. 容器健康状态（`docker compose ps`）

```text
NAME                            IMAGE                                 SERVICE      STATUS                        PORTS
pi-agent-compose-gateway-1      ghcr.io/berriai/litellm:main-stable   gateway      Up About a minute (healthy)   127.0.0.1:4000->4000/tcp
pi-agent-compose-agent-1        pi-agent-compose-agent                agent        Up 29 seconds (healthy)       127.0.0.1:8080->8080/tcp
pi-agent-compose-prometheus-1   prom/prometheus:v3.1.0                prometheus   Up 23 seconds (healthy)       127.0.0.1:9090->9090/tcp
pi-agent-compose-grafana-1      grafana/grafana:11.4.0                grafana      Up 17 seconds (healthy)       127.0.0.1:8765->8765/tcp
```

### 2. 四个宿主机健康探针（全部 HTTP 200）

- `GET http://127.0.0.1:4000/health/liveliness`：
  ```text
  "I'm alive!"
  ```
- `GET http://127.0.0.1:8080/health`：
  ```json
  {"status":"ok","service":"pi-agent","model":"deepseek-flash","uptime_ms":25885}
  ```
- `GET http://127.0.0.1:9090/-/healthy`：
  ```text
  Prometheus Server is Healthy.
  ```
- `GET http://127.0.0.1:8765/api/health`：
  ```json
  {"database":"ok","version":"11.4.0","commit":"b58701869e1a11b696010a6f28bd96b68a2cf0d0"}
  ```

---

## 三、阶段 2：网关直连、双侧 `/metrics` 与 Prometheus Targets

1. **网关直连推理**（`POST http://127.0.0.1:4000/v1/chat/completions`，`model: "deepseek-flash"`，`max_tokens: 512`，带 Bearer 网关密钥）：
   - 鉴权通过，`choices[0].message.content` 非空：
     > `幂等是指同一个操作执行一次与重复执行多次所产生的效果（或对系统状态的影响）相同。`
2. **两个 `/metrics` 端点实测**：
   - `GET http://127.0.0.1:4000/metrics`（`-L` 跟随 307 重定向，携带网关 Bearer 凭据）：返回 **175 行**真实 `litellm_*` 指标（含 `litellm_proxy_total_requests_metric_total`、`litellm_total_tokens_metric_total`、`litellm_spend_metric_total` 等）
   - `GET http://127.0.0.1:8080/metrics`：返回 Prometheus 文本格式指标定义与 `agent_runs_in_flight 0`
3. **Prometheus 三个抓取目标全部为 `UP`**（`GET http://127.0.0.1:9090/api/v1/targets`）：
   ```text
   target job=agent      instance=agent:8080     health=up lastError=none
   target job=gateway    instance=gateway:4000   health=up lastError=none
   target job=prometheus instance=localhost:9090 health=up lastError=none
   ```

---

## 四、阶段 3：单次 Agent 请求端到端链路验收

等待网关直连样本落入 Prometheus 后记录基线，仅向 `http://127.0.0.1:8080/v1/runs` 发送一次真实请求：

### 1. Agent 运行终态与查询接口验证

- 请求：`POST http://127.0.0.1:8080/v1/runs`，Body：`{"input":"用一句话说明什么是幂等","tenant":"demo"}`
- 返回（HTTP 200）及 `GET /v1/runs/run_de87624a03014159` 一致结果：
  ```json
  {
    "run_id": "run_de87624a03014159",
    "tenant": "demo",
    "model": "deepseek-flash",
    "status": "completed",
    "input": "用一句话说明什么是幂等",
    "output": "幂等是指：对同一操作执行一次与执行多次所产生的效果（系统状态）完全相同，重复调用不会带来额外的副作用或改变结果。",
    "error": null,
    "duration_ms": 1393,
    "usage": { "input_tokens": 337, "output_tokens": 50, "total_tokens": 387 },
    "created_at": "2026-12-07T06:50:35.938Z",
    "started_at": "2026-12-07T06:50:35.942Z",
    "completed_at": "2026-12-07T06:50:37.335Z"
  }
  ```

### 2. Prometheus 两条核心指标前后变化（15 秒内同步增长）

| PromQL 查询 | 请求前基线 | 本轮 Agent 请求后（轮询 #3，15s） | 验收结论 |
| :--- | :---: | :---: | :---: |
| `sum(litellm_proxy_total_requests_metric_total)` | `1` | `2` | 严格递增（`+1`） |
| `sum(agent_runs_total)` | `无样本` | `1` | 由无样本变为正值（`1`） |

同期 Grafana 代理查询 Prometheus（`uid=prometheus`）核心面板实测值：
- 网关请求总数：`2`
- 网关 Token 用量：`495`
- 网关累计成本：`$0.000258`
- Agent 运行总数：`1`
- Agent 平均耗时：`1392.5 ms`（`1.4 s`）；P95 耗时：`2425 ms`
- Agent 错误数：`0`；三目标 `up`：`gateway=1, agent=1, prometheus=1`

### 3. 首轮验收 Grafana 看板截图

![首轮验收 Grafana 监控看板](./docs/media/grafana-first-run.png)

---

## 五、阶段 4：重建并复验（保留数据卷）

执行 `docker compose down`（不加 `-v`，保留 `agent-data`、`prometheus-data`、`grafana-data` 三个命名卷），再以同一条 `docker compose up -d --build` 重建启动：

1. **分层缓存与健康恢复**：
   - `agent/Dockerfile` 构建命中 `COPY package.json package-lock.json` 与 `RUN npm ci` 缓存层，仅重编译变更源码；
   - 四个容器依次恢复 `healthy`，四个宿主机探针均返回 HTTP 200，三个 targets 全为 `UP`。
2. **卷持久化与看板自动装载**：
   - `Grafana` 自动加载 `PI Agent & LiteLLM Overview` 看板（`uid=pi-agent-overview`），且 `prometheus-data` 保留了首轮历史时序曲线；
   - `agent-data` 持久化目录 `/app/data/runs/<run_id>.json` 落盘完整（并在复验中修复了 `redact.ts` 误脱敏 `usage.*_tokens` 数值的缺陷，确认磁盘落盘 JSON 保留真实数值 `{"input_tokens":209,"output_tokens":29,"total_tokens":366}`）。
3. **同步 + 异步 / SSE 与双侧指标复验**：
   - 同步运行 `run_5c508dd617604d19`（`completed`，`2844ms`）与异步运行 `run_52e9a265c67d45cf`（HTTP `202` → `GET /v1/runs/{id}/events` 推送 `2 status + 54 delta + 1 done` SSE 事件 → `GET /v1/runs/{id}` 返回 `completed`，`1194ms`）均成功；
   - 在稳定基线下再发起一次单请求 `run_446661c29b044031`（`status="completed"`，`duration_ms=1698`，`output` 非空），10 秒内观测到 Prometheus 双侧计数同步递增：

| PromQL 查询 | 重建后基线 | 复验单请求后（轮询 #2，10s） | 验收结论 |
| :--- | :---: | :---: | :---: |
| `sum(litellm_proxy_total_requests_metric_total)` | `2` | `3` | 严格递增（`+1`） |
| `sum(agent_runs_total)` | `2` | `3` | 严格递增（`+1`） |

复验结束时看板累计实测值：网关请求总数 `3`、网关 Token 用量 `1206`（面板显示 `1 K`）、网关累计成本 `$0.000537`、Agent 运行总数 `3`、Agent 平均耗时 `1912.2 ms`（`1.9 s`）、Agent 错误数 `0`。

### 重建复验 Grafana 看板截图

![重建复验 Grafana 监控看板](./docs/media/grafana-after-rebuild.png)

---

## 六、安全隔离与工程优化检查结论（脱敏）

执行 `./scripts/security-audit.sh` 真实脱敏输出：

```text
=== 1. 静态配置与忽略规则检查 ===
[OK] .gitignore 排除 .env
[OK] .gitignore 排除 gateway-token
[OK] agent/.dockerignore 排除 node_modules
[OK] agent/.dockerignore 排除 .env
[OK] agent/Dockerfile 未包含密钥或 .env 复制指令

=== 2. 自建镜像与容器运行时隔离检查 ===
[OK] agent 镜像层历史无敏感密钥注入
[INFO] agent 镜像体积: 93.3 MB
[INFO] agent 容器运行用户:
uid=1000(node) gid=1000(node) groups=1000(node)
[INFO] agent 容器敏感变量名列表（仅输出变量名，不输出值）:
  keys=AGENT_MAX_TOKENS,GATEWAY_API_KEY
[OK] agent 容器仅包含网关凭据 GATEWAY_API_KEY，厂商密钥已隔离

=== 3. Prometheus 凭据文件权限与环境清理检查 ===
-rw-------    1 nobody   nobody          36 Dec  7 07:02 /tmp/gateway-token
  prometheus_pid1_master_key_env_count=0
[OK] Prometheus 凭据文件受限权限 (0600, nobody 可读) 且主进程已清除 LITELLM_MASTER_KEY
```

### 工程优化落地核对

1. **多阶段构建与镜像瘦身（`agent/Dockerfile`）**：`builder` 阶段先执行 `npm ci` 复用缓存层，编译 TS 后 `npm prune --omit=dev`；`runtime` 阶段仅拷贝 `package.json`、生产 `node_modules` 与 `dist/`，最终镜像体积 **93.3 MB**。
2. **非 root 用户运行（`agent/Dockerfile`）**：使用内置 `node`（`uid=1000`）用户运行 Agent 服务。
3. **凭据最小暴露（`docker-compose.yml`）**：厂商 `DEEPSEEK_API_KEY` 仅注入 `gateway`；Prometheus 启动入口以 `nobody` 按 `umask 077` 写入 `0600` 的 `/tmp/gateway-token` 后 `unset LITELLM_MASTER_KEY` 再 `exec /bin/prometheus`。
