import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AgentConfig } from "./config.js";
import type { AgentMetrics, MetricRunStatus } from "./metrics.js";
import { RunTimeoutError, type AgentRunner } from "./pi-runner.js";
import { redactText } from "./redact.js";
import type { RunEvent, RunRecord, RunStore } from "./run-store.js";

export interface AgentServerDeps {
  config: AgentConfig;
  metrics: AgentMetrics;
  store: RunStore;
  runner: AgentRunner;
}

const TENANT_PATTERN = /^[a-zA-Z0-9._-]{1,64}$/;
const MODEL_PATTERN = /^[a-zA-Z0-9._:/-]{1,128}$/;

class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = `${JSON.stringify(payload)}\n`;
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

async function readJsonBody(req: IncomingMessage, maxBytes: number): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new HttpError(413, "PAYLOAD_TOO_LARGE", `Request body exceeds ${maxBytes} bytes`);
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    throw new HttpError(400, "EMPTY_BODY", "Request body must be a JSON object");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "INVALID_JSON", "Request body is not valid JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new HttpError(400, "INVALID_BODY", "Request body must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

function writeSseEvent(res: ServerResponse, event: RunEvent): void {
  res.write(`id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`);
}

function parseCreateRunPayload(body: Record<string, unknown>, config: AgentConfig): {
  input: string;
  tenant: string;
  modelId: string;
  maxTokens: number;
  isAsync: boolean;
} {
  const rawInput = typeof body.input === "string" ? body.input.trim() : "";
  if (!rawInput) {
    throw new HttpError(400, "INVALID_INPUT", "Field 'input' must be a non-empty string");
  }
  if (rawInput.length > config.maxInputChars) {
    throw new HttpError(400, "INPUT_TOO_LONG", `Field 'input' exceeds ${config.maxInputChars} characters`);
  }

  let tenant = "default";
  if (body.tenant !== undefined && body.tenant !== null && body.tenant !== "") {
    if (typeof body.tenant !== "string" || !TENANT_PATTERN.test(body.tenant.trim())) {
      throw new HttpError(
        400,
        "INVALID_TENANT",
        "Field 'tenant' must match ^[a-zA-Z0-9._-]{1,64}$",
      );
    }
    tenant = body.tenant.trim();
  }

  let modelId = config.gatewayModelId;
  if (body.model !== undefined && body.model !== null && body.model !== "") {
    if (typeof body.model !== "string" || !MODEL_PATTERN.test(body.model.trim())) {
      throw new HttpError(400, "INVALID_MODEL", "Field 'model' contains invalid characters");
    }
    modelId = body.model.trim();
  }

  let maxTokens = config.maxTokens;
  if (body.max_tokens !== undefined && body.max_tokens !== null) {
    if (typeof body.max_tokens !== "number" || !Number.isInteger(body.max_tokens) || body.max_tokens < 16 || body.max_tokens > 16384) {
      throw new HttpError(400, "INVALID_MAX_TOKENS", "Field 'max_tokens' must be an integer between 16 and 16384");
    }
    maxTokens = body.max_tokens;
  }

  const isAsync = body.async === true;
  return { input: rawInput, tenant, modelId, maxTokens, isAsync };
}

export function createAgentServer(deps: AgentServerDeps): Server {
  const { config, metrics, store, runner } = deps;
  const startedAtMs = Date.now();

  async function executeRun(params: {
    record: RunRecord;
    rawInput: string;
    maxTokens: number;
  }): Promise<{ record: RunRecord; metricStatus: MetricRunStatus }> {
    const { record, rawInput, maxTokens } = params;
    const startNs = process.hrtime.bigint();
    metrics.recordRunStart();
    store.markRunning(record.run_id);

    try {
      const result = await runner.run({
        runId: record.run_id,
        input: rawInput,
        tenant: record.tenant,
        modelId: record.model,
        maxTokens,
        timeoutMs: config.runTimeoutMs,
        onDelta: (delta) => store.appendDelta(record.run_id, delta),
        onTool: (tool, phase, failed) => store.appendToolEvent(record.run_id, tool, phase, failed),
      });
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      const finished = store.markCompleted(record.run_id, {
        output: result.output,
        durationMs,
        usage: result.usage,
      });
      metrics.recordRunFinish({
        status: "completed",
        tenant: record.tenant,
        durationMs,
        inputTokens: result.usage?.input_tokens,
        outputTokens: result.usage?.output_tokens,
      });
      return { record: finished, metricStatus: "completed" };
    } catch (err) {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      const isTimeout = err instanceof RunTimeoutError;
      const metricStatus: MetricRunStatus = isTimeout ? "timeout" : "failed";
      const message = redactText(err instanceof Error ? err.message : String(err));
      const finished = store.markFailed(record.run_id, {
        error: message,
        durationMs,
      });
      metrics.recordRunFinish({
        status: metricStatus,
        tenant: record.tenant,
        durationMs,
      });
      return { record: finished, metricStatus };
    }
  }

  return createServer(async (req, res) => {
    const method = req.method ?? "GET";
    const parsedUrl = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    const pathname = parsedUrl.pathname;

    try {
      if (method === "GET" && pathname === "/health") {
        sendJson(res, 200, {
          status: "ok",
          service: "pi-agent",
          model: config.gatewayModelId,
          uptime_ms: Date.now() - startedAtMs,
        });
        return;
      }

      if (method === "GET" && pathname === "/metrics") {
        const body = await metrics.render();
        res.writeHead(200, {
          "content-type": metrics.contentType,
          "content-length": Buffer.byteLength(body),
        });
        res.end(body);
        return;
      }

      if (method === "POST" && pathname === "/v1/runs") {
        const body = await readJsonBody(req, config.maxBodyBytes);
        const parsed = parseCreateRunPayload(body, config);
        const asyncQuery = parsedUrl.searchParams.get("mode") === "async";
        const isAsync = parsed.isAsync || asyncQuery;

        const record = store.create({
          input: parsed.input,
          tenant: parsed.tenant,
          model: parsed.modelId,
        });

        const promise = executeRun({
          record,
          rawInput: parsed.input,
          maxTokens: parsed.maxTokens,
        });

        if (isAsync) {
          void promise;
          sendJson(res, 202, {
            run_id: record.run_id,
            tenant: record.tenant,
            model: record.model,
            status: record.status,
            output: "",
            poll_url: `/v1/runs/${record.run_id}`,
            events_url: `/v1/runs/${record.run_id}/events`,
            created_at: record.created_at,
          });
          return;
        }

        const { record: finished, metricStatus } = await promise;
        if (metricStatus === "completed") {
          sendJson(res, 200, finished);
          return;
        }
        sendJson(res, metricStatus === "timeout" ? 504 : 502, finished);
        return;
      }

      const eventsMatch = /^\/v1\/runs\/([^/]+)\/events$/.exec(pathname);
      if (method === "GET" && eventsMatch) {
        const runId = decodeURIComponent(eventsMatch[1]);
        let closed = false;
        const subscription = store.subscribe(runId, (event) => {
          if (closed) return;
          writeSseEvent(res, event);
          if (event.type === "done" || event.type === "error") {
            closed = true;
            res.end();
          }
        });

        if (!subscription) {
          sendJson(res, 404, { error: "RUN_NOT_FOUND", message: `Run '${runId}' not found` });
          return;
        }

        res.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache, no-transform",
          connection: "keep-alive",
        });

        for (const event of subscription.history) {
          writeSseEvent(res, event);
        }

        if (subscription.isTerminal) {
          closed = true;
          res.end();
          return;
        }

        req.on("close", () => {
          closed = true;
          subscription.unsubscribe();
        });
        return;
      }

      const runMatch = /^\/v1\/runs\/([^/]+)$/.exec(pathname);
      if (method === "GET" && runMatch) {
        const runId = decodeURIComponent(runMatch[1]);
        const record = store.get(runId);
        if (!record) {
          sendJson(res, 404, { error: "RUN_NOT_FOUND", message: `Run '${runId}' not found` });
          return;
        }
        sendJson(res, 200, record);
        return;
      }

      sendJson(res, 404, { error: "NOT_FOUND", message: `Route ${method} ${pathname} not found` });
    } catch (err) {
      if (err instanceof HttpError) {
        sendJson(res, err.statusCode, { error: err.code, message: err.message });
        return;
      }
      const message = redactText(err instanceof Error ? err.message : String(err));
      process.stderr.write(`[agent] unhandled error: ${message}\n`);
      sendJson(res, 500, { error: "INTERNAL_ERROR", message: "Internal server error" });
    }
  });
}
