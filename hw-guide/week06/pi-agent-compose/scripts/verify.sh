#!/usr/bin/env bash
set -euo pipefail

# 按第六周作业第三节 1~3 顺序执行端到端验收（输出自动脱敏）

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -f .env ]; then
  echo "[ERROR] 未找到 .env，请先执行 cp .env.example .env 并填写真实凭据" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

GATEWAY_PORT="${GATEWAY_PORT:-4000}"
AGENT_PORT="${AGENT_PORT:-8080}"
PROMETHEUS_PORT="${PROMETHEUS_PORT:-9090}"
GRAFANA_PORT="${GRAFANA_PORT:-8765}"
GATEWAY_MODEL_ID="${GATEWAY_MODEL_ID:-deepseek-flash}"

query_prom() {
  local expr="$1"
  curl -fsS --get "http://127.0.0.1:${PROMETHEUS_PORT}/api/v1/query" \
    --data-urlencode "query=${expr}" | node -e '
      const data = JSON.parse(require("fs").readFileSync(0, "utf8"));
      const result = data?.data?.result ?? [];
      if (!result.length) { console.log("NO_SAMPLE"); process.exit(0); }
      console.log(result[0].value[1]);
    '
}

echo "=== 阶段 1：检查容器健康状态与四个宿主机入口 ==="
docker compose ps
echo -n "gateway /health/liveliness: "; curl -fsS "http://127.0.0.1:${GATEWAY_PORT}/health/liveliness"; echo ""
echo -n "agent /health: "; curl -fsS "http://127.0.0.1:${AGENT_PORT}/health"
echo -n "prometheus /-/healthy: "; curl -fsS "http://127.0.0.1:${PROMETHEUS_PORT}/-/healthy"
echo -n "grafana /api/health: "; curl -fsS "http://127.0.0.1:${GRAFANA_PORT}/api/health"; echo ""

echo ""
echo "=== 阶段 2：验证网关直连、双侧 /metrics 与 Prometheus targets ==="
GW_RESP="$(curl -fsS "http://127.0.0.1:${GATEWAY_PORT}/v1/chat/completions" \
  -H "Authorization: Bearer ${LITELLM_MASTER_KEY}" \
  -H 'Content-Type: application/json' \
  -d "{\"model\":\"${GATEWAY_MODEL_ID}\",\"messages\":[{\"role\":\"user\",\"content\":\"用一句话说明什么是幂等\"}],\"max_tokens\":512}")"
echo "$GW_RESP" | node -e '
  const data = JSON.parse(require("fs").readFileSync(0, "utf8"));
  const content = data?.choices?.[0]?.message?.content ?? "";
  if (!content.trim()) { console.error("Gateway returned empty content:", JSON.stringify(data)); process.exit(1); }
  console.log("[OK] gateway completion:", content.trim());
'

GW_METRICS_COUNT="$(curl -fsSL -H "Authorization: Bearer ${LITELLM_MASTER_KEY}" "http://127.0.0.1:${GATEWAY_PORT}/metrics" | grep -c '^litellm_' || true)"
AGENT_METRICS_COUNT="$(curl -fsS "http://127.0.0.1:${AGENT_PORT}/metrics" | grep -c '^agent_' || true)"
echo "[OK] gateway /metrics litellm_* lines: ${GW_METRICS_COUNT}"
echo "[OK] agent /metrics agent_* lines: ${AGENT_METRICS_COUNT}"

curl -fsS "http://127.0.0.1:${PROMETHEUS_PORT}/api/v1/targets" | node -e '
  const data = JSON.parse(require("fs").readFileSync(0, "utf8"));
  const active = data?.data?.activeTargets ?? [];
  for (const t of active) {
    console.log(`  target job=${t.labels.job} instance=${t.labels.instance} health=${t.health} lastError=${t.lastError || "none"}`);
  }
  const jobs = new Set(active.filter(t => t.health === "up").map(t => t.labels.job));
  for (const req of ["gateway", "agent", "prometheus"]) {
    if (!jobs.has(req)) { console.error("Target not UP:", req); process.exit(1); }
  }
  console.log("[OK] 三个抓取目标全部为 UP");
'

echo "[INFO] 等待 18 秒让网关直连测试指标落入 Prometheus..."
sleep 18

echo ""
echo "=== 阶段 3：单次 Agent 请求端到端链路验收 ==="
BASE_GW="$(query_prom 'sum(litellm_proxy_total_requests_metric_total)')"
BASE_AGENT="$(query_prom 'sum(agent_runs_total)')"
echo "[BASELINE] sum(litellm_proxy_total_requests_metric_total) = ${BASE_GW}"
echo "[BASELINE] sum(agent_runs_total) = ${BASE_AGENT}"

AGENT_RESP="$(curl -fsS "http://127.0.0.1:${AGENT_PORT}/v1/runs" \
  -H 'Content-Type: application/json' \
  -d '{"input":"用一句话说明什么是幂等","tenant":"demo"}')"
RUN_ID="$(echo "$AGENT_RESP" | node -e '
  const data = JSON.parse(require("fs").readFileSync(0, "utf8"));
  if (data.status !== "completed" || !data.output || !data.output.trim()) {
    console.error("Agent run failed:", JSON.stringify(data));
    process.exit(1);
  }
  console.error("[OK] agent run_id=" + data.run_id + " status=" + data.status + " duration_ms=" + data.duration_ms);
  console.error("[OK] agent output=" + data.output.trim());
  console.log(data.run_id);
')"

echo "[OK] GET /v1/runs/${RUN_ID}:"
curl -fsS "http://127.0.0.1:${AGENT_PORT}/v1/runs/${RUN_ID}"

echo "[INFO] 轮询 Prometheus 两条指标增长（最多 60 秒）..."
BASE_GW_NUM="$( [ "$BASE_GW" = "NO_SAMPLE" ] && echo 0 || echo "$BASE_GW" )"
BASE_AGENT_NUM="$( [ "$BASE_AGENT" = "NO_SAMPLE" ] && echo 0 || echo "$BASE_AGENT" )"

PASSED=0
for i in $(seq 1 12); do
  sleep 5
  CUR_GW="$(query_prom 'sum(litellm_proxy_total_requests_metric_total)')"
  CUR_AGENT="$(query_prom 'sum(agent_runs_total)')"
  echo "  poll #${i}: gateway=${CUR_GW}, agent=${CUR_AGENT}"
  if [ "$CUR_GW" != "NO_SAMPLE" ] && [ "$CUR_AGENT" != "NO_SAMPLE" ]; then
    OK="$(node -e "console.log(Number('${CUR_GW}') > Number('${BASE_GW_NUM}') && Number('${CUR_AGENT}') > Number('${BASE_AGENT_NUM}') ? '1' : '0')")"
    if [ "$OK" = "1" ]; then
      PASSED=1
      echo "[OK] 两侧计数均已超过基线: gateway ${BASE_GW} -> ${CUR_GW}, agent ${BASE_AGENT} -> ${CUR_AGENT}"
      break
    fi
  fi
done

if [ "$PASSED" != "1" ]; then
  echo "[FAIL] 60 秒内未观测到网关与 Agent 两侧计数同时增长" >&2
  exit 1
fi
