import assert from "node:assert/strict";
import test from "node:test";
import { createAgentMetrics } from "../dist/metrics.js";

test("createAgentMetrics exports Prometheus text format with real run counters and duration histogram", async () => {
  const metrics = createAgentMetrics();

  const initial = await metrics.render();
  assert.match(initial, /agent_runs_in_flight 0/);
  assert.doesNotMatch(initial, /agent_runs_total\{/);

  metrics.recordRunStart();
  const during = await metrics.render();
  assert.match(during, /agent_runs_in_flight 1/);

  metrics.recordRunFinish({
    status: "completed",
    tenant: "demo",
    durationMs: 420.5,
    inputTokens: 18,
    outputTokens: 32,
  });

  const after = await metrics.render();
  assert.match(after, /agent_runs_in_flight 0/);
  assert.match(after, /agent_runs_total\{status="completed",tenant="demo"\} 1/);
  assert.match(after, /agent_run_duration_ms_bucket\{le="500",status="completed",tenant="demo"\} 1/);
  assert.match(after, /agent_run_duration_ms_count\{status="completed",tenant="demo"\} 1/);
  assert.match(after, /agent_tokens_total\{tenant="demo",type="input"\} 18/);
  assert.match(after, /agent_tokens_total\{tenant="demo",type="output"\} 32/);
});
