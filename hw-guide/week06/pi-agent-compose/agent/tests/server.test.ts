import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadConfig, normalizeGatewayBaseUrl } from "../dist/config.js";
import { createAgentMetrics } from "../dist/metrics.js";
import { RunTimeoutError, type AgentRunner } from "../dist/pi-runner.js";
import { RunStore } from "../dist/run-store.js";
import { createAgentServer } from "../dist/server.js";

async function startTestServer(runner: AgentRunner) {
  const dataDir = mkdtempSync(join(tmpdir(), "pi-agent-test-"));
  const config = loadConfig({
    AGENT_HOST: "127.0.0.1",
    AGENT_PORT: "8080",
    AGENT_DATA_DIR: dataDir,
    GATEWAY_BASE_URL: "http://gateway:4000",
    GATEWAY_API_KEY: "sk-test-local",
    GATEWAY_MODEL_ID: "deepseek-flash",
  });
  const metrics = createAgentMetrics();
  const store = new RunStore(dataDir);
  const server = createAgentServer({ config, metrics, store, runner });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    dataDir,
    async close() {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

test("normalizeGatewayBaseUrl appends /v1 cleanly", () => {
  assert.equal(normalizeGatewayBaseUrl("http://gateway:4000"), "http://gateway:4000/v1");
  assert.equal(normalizeGatewayBaseUrl("http://gateway:4000/"), "http://gateway:4000/v1");
  assert.equal(normalizeGatewayBaseUrl("http://gateway:4000/v1"), "http://gateway:4000/v1");
  assert.throws(() => normalizeGatewayBaseUrl("ftp://gateway:4000"));
});

test("GET /health, sync POST /v1/runs, GET /v1/runs/:id, persistence, and GET /metrics", async () => {
  const ctx = await startTestServer({
    async run(req) {
      req.onDelta?.("幂等是指");
      req.onDelta?.("重复执行结果一致。");
      return {
        output: "幂等是指同一操作执行一次或多次产生的最终结果一致。",
        model: req.modelId,
        usage: { input_tokens: 12, output_tokens: 24, total_tokens: 36 },
      };
    },
  });

  try {
    const healthRes = await fetch(`${ctx.baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { status: string; service: string };
    assert.equal(health.status, "ok");
    assert.equal(health.service, "pi-agent");

    const runRes = await fetch(`${ctx.baseUrl}/v1/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: "用一句话说明什么是幂等", tenant: "demo" }),
    });
    assert.equal(runRes.status, 200);
    const runBody = (await runRes.json()) as {
      run_id: string;
      status: string;
      output: string;
      tenant: string;
      duration_ms: number;
    };
    assert.ok(runBody.run_id.startsWith("run_"));
    assert.equal(runBody.status, "completed");
    assert.equal(runBody.tenant, "demo");
    assert.ok(runBody.output.includes("幂等"));
    assert.ok(runBody.duration_ms >= 0);

    // 验证 GET /v1/runs/{run_id} 查询终态
    const getRes = await fetch(`${ctx.baseUrl}/v1/runs/${runBody.run_id}`);
    assert.equal(getRes.status, 200);
    const fetched = (await getRes.json()) as { run_id: string; status: string; output: string };
    assert.equal(fetched.run_id, runBody.run_id);
    assert.equal(fetched.status, "completed");
    assert.equal(fetched.output, runBody.output);

    // 验证重启后通过磁盘持久化恢复查询
    const freshStore = new RunStore(ctx.dataDir);
    const persisted = freshStore.get(runBody.run_id);
    assert.ok(persisted);
    assert.equal(persisted.status, "completed");
    assert.equal(persisted.output, runBody.output);

    // 验证 /metrics 真实计数与直方图
    const metricsRes = await fetch(`${ctx.baseUrl}/metrics`);
    assert.equal(metricsRes.status, 200);
    const metricsText = await metricsRes.text();
    assert.match(metricsText, /agent_runs_total\{status="completed",tenant="demo"\} 1/);
    assert.match(metricsText, /agent_run_duration_ms_count\{status="completed",tenant="demo"\} 1/);
  } finally {
    await ctx.close();
  }
});

test("async POST /v1/runs returns 202 and streams SSE events until completed", async () => {
  const ctx = await startTestServer({
    async run(req) {
      await new Promise((resolve) => setTimeout(resolve, 40));
      req.onDelta?.("hello ");
      req.onDelta?.("world");
      return {
        output: "hello world",
        model: req.modelId,
        usage: { input_tokens: 5, output_tokens: 10, total_tokens: 15 },
      };
    },
  });

  try {
    const createRes = await fetch(`${ctx.baseUrl}/v1/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: "say hi", tenant: "async-demo", async: true }),
    });
    assert.equal(createRes.status, 202);
    const created = (await createRes.json()) as { run_id: string; status: string; events_url: string };
    assert.ok(created.run_id);

    const sseRes = await fetch(`${ctx.baseUrl}${created.events_url}`);
    assert.equal(sseRes.status, 200);
    assert.match(sseRes.headers.get("content-type") ?? "", /text\/event-stream/);
    const sseText = await sseRes.text();
    assert.match(sseText, /event: delta/);
    assert.match(sseText, /event: done/);

    const finalRes = await fetch(`${ctx.baseUrl}/v1/runs/${created.run_id}`);
    const finalBody = (await finalRes.json()) as { status: string; output: string };
    assert.equal(finalBody.status, "completed");
    assert.equal(finalBody.output, "hello world");
  } finally {
    await ctx.close();
  }
});

test("timeout and input validation errors return expected status codes and metrics", async () => {
  const ctx = await startTestServer({
    async run() {
      throw new RunTimeoutError(50);
    },
  });

  try {
    const badInput = await fetch(`${ctx.baseUrl}/v1/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: "   ", tenant: "demo" }),
    });
    assert.equal(badInput.status, 400);

    const badTenant = await fetch(`${ctx.baseUrl}/v1/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: "hi", tenant: "../escape" }),
    });
    assert.equal(badTenant.status, 400);

    const timeoutRes = await fetch(`${ctx.baseUrl}/v1/runs`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ input: "slow question", tenant: "demo" }),
    });
    assert.equal(timeoutRes.status, 504);
    const body = (await timeoutRes.json()) as { status: string; error: string };
    assert.equal(body.status, "failed");
    assert.match(body.error, /timed out/);

    const metricsText = await (await fetch(`${ctx.baseUrl}/metrics`)).text();
    assert.match(metricsText, /agent_runs_total\{status="timeout",tenant="demo"\} 1/);
  } finally {
    await ctx.close();
  }
});
