export interface AgentConfig {
  host: string;
  port: number;
  dataDir: string;
  gatewayBaseUrl: string;
  gatewayApiKey: string;
  gatewayModelId: string;
  runTimeoutMs: number;
  maxTokens: number;
  maxInputChars: number;
  maxBodyBytes: number;
}

function parsePositiveInt(raw: string | undefined, fallback: number, name: string): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid positive integer for ${name}: ${raw}`);
  }
  return parsed;
}

export function normalizeGatewayBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (!trimmed) {
    throw new Error("GATEWAY_BASE_URL must not be empty");
  }
  // 验证 URL 格式合法，并统一补齐 /v1，确保命中 LiteLLM 的 /v1/chat/completions
  const parsed = new URL(trimmed);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported GATEWAY_BASE_URL protocol: ${parsed.protocol}`);
  }
  return trimmed.endsWith("/v1") ? trimmed : `${trimmed}/v1`;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AgentConfig {
  const rawGatewayBase = env.GATEWAY_BASE_URL?.trim() || "http://gateway:4000";
  return {
    host: env.AGENT_HOST?.trim() || "0.0.0.0",
    port: parsePositiveInt(env.AGENT_PORT, 8080, "AGENT_PORT"),
    dataDir: env.AGENT_DATA_DIR?.trim() || "/app/data",
    gatewayBaseUrl: normalizeGatewayBaseUrl(rawGatewayBase),
    gatewayApiKey: env.GATEWAY_API_KEY?.trim() || "",
    gatewayModelId: env.GATEWAY_MODEL_ID?.trim() || "deepseek-flash",
    runTimeoutMs: parsePositiveInt(env.AGENT_RUN_TIMEOUT_MS, 90_000, "AGENT_RUN_TIMEOUT_MS"),
    maxTokens: parsePositiveInt(env.AGENT_MAX_TOKENS, 2048, "AGENT_MAX_TOKENS"),
    maxInputChars: parsePositiveInt(env.AGENT_MAX_INPUT_CHARS, 32_000, "AGENT_MAX_INPUT_CHARS"),
    maxBodyBytes: parsePositiveInt(env.AGENT_MAX_BODY_BYTES, 262_144, "AGENT_MAX_BODY_BYTES"),
  };
}
