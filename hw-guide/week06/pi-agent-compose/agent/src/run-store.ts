import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { redactText, redactValue } from "./redact.js";

export type RunStatus = "queued" | "running" | "completed" | "failed";

export interface RunUsage {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
}

export interface RunEvent {
  id: number;
  type: "status" | "delta" | "tool" | "done" | "error";
  timestamp: string;
  data: Record<string, unknown>;
}

export interface RunRecord {
  run_id: string;
  tenant: string;
  model: string;
  status: RunStatus;
  input: string;
  output: string;
  error: string | null;
  duration_ms: number | null;
  usage: RunUsage | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

type Subscriber = (event: RunEvent) => void;

const SAFE_RUN_ID_PATTERN = /^[a-zA-Z0-9_-]{6,80}$/;

export class RunStore {
  private readonly runsDir: string;
  private readonly records = new Map<string, RunRecord>();
  private readonly events = new Map<string, RunEvent[]>();
  private readonly subscribers = new Map<string, Set<Subscriber>>();

  constructor(dataDir: string) {
    this.runsDir = join(dataDir, "runs");
    mkdirSync(this.runsDir, { recursive: true });
  }

  create(params: { input: string; tenant: string; model: string }): RunRecord {
    const runId = `run_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const now = new Date().toISOString();
    const record: RunRecord = {
      run_id: runId,
      tenant: params.tenant,
      model: params.model,
      status: "queued",
      input: redactText(params.input),
      output: "",
      error: null,
      duration_ms: null,
      usage: null,
      created_at: now,
      started_at: null,
      completed_at: null,
    };
    this.records.set(runId, record);
    this.events.set(runId, []);
    this.persist(record);
    this.publish(runId, "status", { status: "queued" });
    return { ...record };
  }

  markRunning(runId: string): RunRecord {
    const record = this.mustGet(runId);
    record.status = "running";
    record.started_at = new Date().toISOString();
    this.persist(record);
    this.publish(runId, "status", { status: "running" });
    return { ...record };
  }

  appendDelta(runId: string, text: string): void {
    if (!text) return;
    this.publish(runId, "delta", { text: redactText(text) });
  }

  appendToolEvent(runId: string, toolName: string, phase: "start" | "end", failed = false): void {
    this.publish(runId, "tool", { tool: toolName, phase, failed });
  }

  markCompleted(runId: string, params: { output: string; durationMs: number; usage: RunUsage | null }): RunRecord {
    const record = this.mustGet(runId);
    record.status = "completed";
    record.output = redactText(params.output);
    record.error = null;
    record.duration_ms = Math.round(params.durationMs);
    record.usage = params.usage;
    record.completed_at = new Date().toISOString();
    this.persist(record);
    this.publish(runId, "done", {
      status: record.status,
      output: record.output,
      duration_ms: record.duration_ms,
      usage: record.usage,
    });
    this.subscribers.delete(runId);
    return { ...record };
  }

  markFailed(runId: string, params: { error: string; durationMs: number }): RunRecord {
    const record = this.mustGet(runId);
    record.status = "failed";
    record.output = "";
    record.error = redactText(params.error);
    record.duration_ms = Math.round(params.durationMs);
    record.completed_at = new Date().toISOString();
    this.persist(record);
    this.publish(runId, "error", {
      status: record.status,
      error: record.error,
      duration_ms: record.duration_ms,
    });
    this.subscribers.delete(runId);
    return { ...record };
  }

  get(runId: string): RunRecord | null {
    if (!SAFE_RUN_ID_PATTERN.test(runId)) return null;
    const cached = this.records.get(runId);
    if (cached) return { ...cached };
    const filePath = this.filePath(runId);
    if (!existsSync(filePath)) return null;
    try {
      const parsed = JSON.parse(readFileSync(filePath, "utf8")) as RunRecord;
      this.records.set(runId, parsed);
      return { ...parsed };
    } catch {
      return null;
    }
  }

  subscribe(runId: string, listener: Subscriber): { history: RunEvent[]; isTerminal: boolean; unsubscribe: () => void } | null {
    const record = this.get(runId);
    if (!record) return null;
    const history = this.events.get(runId) ?? this.synthesizeTerminalHistory(record);
    const isTerminal = record.status === "completed" || record.status === "failed";
    if (isTerminal) {
      return { history: [...history], isTerminal: true, unsubscribe: () => {} };
    }
    let set = this.subscribers.get(runId);
    if (!set) {
      set = new Set();
      this.subscribers.set(runId, set);
    }
    set.add(listener);
    return {
      history: [...history],
      isTerminal: false,
      unsubscribe: () => {
        set?.delete(listener);
      },
    };
  }

  private synthesizeTerminalHistory(record: RunRecord): RunEvent[] {
    const timestamp = record.completed_at ?? record.created_at;
    if (record.status === "completed") {
      return [
        {
          id: 1,
          type: "done",
          timestamp,
          data: {
            status: record.status,
            output: record.output,
            duration_ms: record.duration_ms,
            usage: record.usage,
          },
        },
      ];
    }
    return [
      {
        id: 1,
        type: "error",
        timestamp,
        data: {
          status: record.status,
          error: record.error,
          duration_ms: record.duration_ms,
        },
      },
    ];
  }

  private mustGet(runId: string): RunRecord {
    const found = this.records.get(runId);
    if (!found) {
      throw new Error(`Run not found in memory: ${runId}`);
    }
    return found;
  }

  private publish(runId: string, type: RunEvent["type"], data: Record<string, unknown>): void {
    const list = this.events.get(runId) ?? [];
    const event: RunEvent = {
      id: list.length + 1,
      type,
      timestamp: new Date().toISOString(),
      data: redactValue(data),
    };
    list.push(event);
    this.events.set(runId, list);
    const subs = this.subscribers.get(runId);
    if (!subs) return;
    for (const sub of subs) {
      sub(event);
    }
  }

  private filePath(runId: string): string {
    return join(this.runsDir, `${runId}.json`);
  }

  private persist(record: RunRecord): void {
    const target = this.filePath(record.run_id);
    const tmp = `${target}.${process.pid}.tmp`;
    writeFileSync(tmp, `${JSON.stringify(redactValue(record), null, 2)}\n`, "utf8");
    renameSync(tmp, target);
  }
}
