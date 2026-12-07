import { Counter, Gauge, Histogram, Registry } from "prom-client";

export type MetricRunStatus = "completed" | "failed" | "timeout";

export interface RecordRunFinishInput {
  status: MetricRunStatus;
  tenant: string;
  durationMs: number;
  inputTokens?: number;
  outputTokens?: number;
}

export interface AgentMetrics {
  readonly registry: Registry;
  readonly contentType: string;
  recordRunStart(): void;
  recordRunFinish(input: RecordRunFinishInput): void;
  render(): Promise<string>;
}

const DURATION_BUCKETS_MS = [100, 250, 500, 1000, 2500, 5000, 10000, 20000, 45000, 90000];

export function createAgentMetrics(): AgentMetrics {
  const registry = new Registry();

  const runsTotal = new Counter({
    name: "agent_runs_total",
    help: "Total number of PI Agent runs partitioned by terminal status and tenant",
    labelNames: ["status", "tenant"] as const,
    registers: [registry],
  });

  const runDurationMs = new Histogram({
    name: "agent_run_duration_ms",
    help: "Duration of PI Agent runs in milliseconds",
    labelNames: ["status", "tenant"] as const,
    buckets: DURATION_BUCKETS_MS,
    registers: [registry],
  });

  const runsInFlight = new Gauge({
    name: "agent_runs_in_flight",
    help: "Current number of in-flight PI Agent runs",
    registers: [registry],
  });
  runsInFlight.set(0);

  const tokensTotal = new Counter({
    name: "agent_tokens_total",
    help: "Total token usage observed by the PI Agent service",
    labelNames: ["tenant", "type"] as const,
    registers: [registry],
  });

  return {
    registry,
    contentType: registry.contentType,
    recordRunStart(): void {
      runsInFlight.inc();
    },
    recordRunFinish(input: RecordRunFinishInput): void {
      runsInFlight.dec();
      const safeDuration = Number.isFinite(input.durationMs) && input.durationMs >= 0 ? input.durationMs : 0;
      runsTotal.inc({ status: input.status, tenant: input.tenant });
      runDurationMs.observe({ status: input.status, tenant: input.tenant }, safeDuration);
      if (typeof input.inputTokens === "number" && input.inputTokens > 0) {
        tokensTotal.inc({ tenant: input.tenant, type: "input" }, input.inputTokens);
      }
      if (typeof input.outputTokens === "number" && input.outputTokens > 0) {
        tokensTotal.inc({ tenant: input.tenant, type: "output" }, input.outputTokens);
      }
    },
    render(): Promise<string> {
      return registry.metrics();
    },
  };
}
