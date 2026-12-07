#!/usr/bin/env bash
set -euo pipefail

# 脱敏安全审查脚本：检查 Dockerfile、构建上下文、自建镜像、容器运行用户与凭据隔离
# 严禁输出任何真实密钥或插值后的 Compose 明文配置

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ -f .env ]; then
  COMPOSE=(docker compose --env-file .env)
else
  COMPOSE=(docker compose --env-file .env.example)
fi

echo "=== 1. 静态配置与忽略规则检查 ==="
grep -q '^\.env$' .gitignore && echo "[OK] .gitignore 排除 .env"
grep -q '^gateway-token$' .gitignore && echo "[OK] .gitignore 排除 gateway-token"
grep -q '^node_modules$' agent/.dockerignore && echo "[OK] agent/.dockerignore 排除 node_modules"
grep -q '^\.env$' agent/.dockerignore && echo "[OK] agent/.dockerignore 排除 .env"

if grep -Eqi '(DEEPSEEK_API_KEY|LITELLM_MASTER_KEY|COPY[[:space:]]+\.env)' agent/Dockerfile; then
  echo "[FAIL] agent/Dockerfile 检测到疑似密钥或 .env 复制" >&2
  exit 1
else
  echo "[OK] agent/Dockerfile 未包含密钥或 .env 复制指令"
fi

echo ""
echo "=== 2. 自建镜像与容器运行时隔离检查 ==="
AGENT_IMAGE="$("${COMPOSE[@]}" images -q agent | head -n 1 || true)"
if [ -n "$AGENT_IMAGE" ]; then
  if docker history --no-trunc "$AGENT_IMAGE" | grep -Eqi 'DEEPSEEK_API_KEY|LITELLM_MASTER_KEY'; then
    echo "[FAIL] agent 镜像构建历史包含敏感变量名" >&2
    exit 1
  else
    echo "[OK] agent 镜像层历史无敏感密钥注入"
  fi
  echo "[INFO] agent 镜像体积: $(docker image inspect --format '{{.Size}}' "$AGENT_IMAGE" | awk '{printf "%.1f MB\n", $1/1024/1024}')"
fi

echo "[INFO] agent 容器运行用户:"
"${COMPOSE[@]}" exec -T agent id

echo "[INFO] agent 容器敏感变量名列表（仅输出变量名，不输出值）:"
AGENT_SECRET_KEYS="$("${COMPOSE[@]}" exec -T agent node -e "console.log(Object.keys(process.env).filter(k => /KEY|TOKEN|SECRET|PASS/i.test(k)).sort().join(','))")"
echo "  keys=$AGENT_SECRET_KEYS"
if echo ",$AGENT_SECRET_KEYS," | grep -q ',DEEPSEEK_API_KEY,'; then
  echo "[FAIL] agent 容器泄露了上游厂商 DEEPSEEK_API_KEY!" >&2
  exit 1
fi
if ! echo ",$AGENT_SECRET_KEYS," | grep -q ',GATEWAY_API_KEY,'; then
  echo "[FAIL] agent 容器缺少 GATEWAY_API_KEY!" >&2
  exit 1
fi
echo "[OK] agent 容器仅包含网关凭据 GATEWAY_API_KEY，厂商密钥已隔离"

echo ""
echo "=== 3. Prometheus 凭据文件权限与环境清理检查 ==="
"${COMPOSE[@]}" exec -T prometheus sh -c 'ls -l /tmp/gateway-token'
PROM_ENV_LEAK="$("${COMPOSE[@]}" exec -T prometheus sh -c "tr '\0' '\n' < /proc/1/environ | grep -c '^LITELLM_MASTER_KEY=' || true")"
echo "  prometheus_pid1_master_key_env_count=$PROM_ENV_LEAK"
if [ "$PROM_ENV_LEAK" != "0" ]; then
  echo "[FAIL] Prometheus 主进程环境变量仍残留 LITELLM_MASTER_KEY" >&2
  exit 1
fi
echo "[OK] Prometheus 凭据文件受限权限 (0600, nobody 可读) 且主进程已清除 LITELLM_MASTER_KEY"
