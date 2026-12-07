import { runAgentLoop, type AgentEvent, type AgentMessage, type AgentTool } from "@earendil-works/pi-agent-core";
import {
  createModels,
  createProvider,
  envApiKeyAuth,
  Type,
  type AssistantMessage,
  type Message,
  type Model,
  type SystemMessage,
  type UserMessage,
} from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/compat";
import type { AgentConfig } from "./config.js";
import type { RunUsage } from "./run-store.js";

export class RunTimeoutError extends Error {
  readonly code = "RUN_TIMEOUT";
  constructor(timeoutMs: number) {
    super(`Agent run timed out after ${timeoutMs}ms`);
    this.name = "RunTimeoutError";
  }
}

export interface RunnerRequest {
  runId: string;
  input: string;
  tenant: string;
  modelId: string;
  maxTokens: number;
  timeoutMs: number;
  onDelta?: (delta: string) => void;
  onTool?: (toolName: string, phase: "start" | "end", failed?: boolean) => void;
}

export interface RunnerResult {
  output: string;
  model: string;
  usage: RunUsage | null;
}

export interface AgentRunner {
  run(request: RunnerRequest): Promise<RunnerResult>;
}

const SYSTEM_PROMPT = [
  "You are a concise, accurate engineering assistant running inside the Week 06 PI Agent service.",
  "Answer the user's question directly and clearly in the same language as the prompt.",
  "Only call tools when the user explicitly asks for current UTC/runtime clock metadata.",
].join(" ");

function createBuiltinTools(): AgentTool[] {
  return [
    {
      name: "get_runtime_clock",
      label: "Runtime Clock",
      description: "Return the current UTC ISO timestamp of the PI Agent service.",
      parameters: Type.Object({}),
      async execute() {
        return {
          content: [{ type: "text", text: JSON.stringify({ utc_now: new Date().toISOString() }) }],
          details: {},
        };
      },
    },
  ];
}

function extractText(message: AssistantMessage): string {
  return message.content
    .filter((block): block is { type: "text"; text: string } => block.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("")
    .trim();
}

function extractUsage(messages: AssistantMessage[]): RunUsage | null {
  let inputTokens = 0;
  let outputTokens = 0;
  let totalTokens = 0;
  let hasUsage = false;

  for (const msg of messages) {
    if (!msg.usage) continue;
    const inp = typeof msg.usage.input === "number" ? msg.usage.input : 0;
    const out = typeof msg.usage.output === "number" ? msg.usage.output : 0;
    const tot = typeof msg.usage.totalTokens === "number" ? msg.usage.totalTokens : inp + out;
    if (inp > 0 || out > 0 || tot > 0) {
      hasUsage = true;
      inputTokens += inp;
      outputTokens += out;
      totalTokens += tot;
    }
  }

  if (!hasUsage) return null;
  return {
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    total_tokens: totalTokens,
  };
}

function toLlmMessages(messages: AgentMessage[]): Message[] {
  return messages.filter(
    (msg): msg is Message =>
      msg.role === "user" || msg.role === "assistant" || msg.role === "toolResult" || msg.role === "system",
  );
}

export function createPiGatewayRunner(config: AgentConfig): AgentRunner {
  const providerId = "litellm-gateway";
  const tools = createBuiltinTools();

  return {
    async run(request: RunnerRequest): Promise<RunnerResult> {
      if (!config.gatewayApiKey) {
        throw new Error("GATEWAY_API_KEY is not configured");
      }

      const model: Model<"openai-completions"> = {
        id: request.modelId,
        name: `${request.modelId} (via LiteLLM)`,
        api: "openai-completions",
        provider: providerId,
        baseUrl: config.gatewayBaseUrl,
        reasoning: false,
        compat: {
          supportsStore: false,
          supportsDeveloperRole: false,
          maxTokensField: "max_tokens",
          supportsStrictMode: false,
        },
        input: ["text"],
        cost: {
          input: 0.3,
          output: 1.2,
          cacheRead: 0.006,
          cacheWrite: 0.3,
        },
        contextWindow: 131072,
        maxTokens: request.maxTokens,
      };

      const provider = createProvider({
        id: providerId,
        name: "LiteLLM OpenAI-compatible gateway",
        baseUrl: config.gatewayBaseUrl,
        auth: {
          apiKey: envApiKeyAuth("Gateway API key", ["GATEWAY_API_KEY"]),
        },
        models: [model],
        api: openAICompletionsApi(),
      });

      const models = createModels();
      models.setProvider(provider);

      const systemMessage: SystemMessage = {
        role: "system",
        content: SYSTEM_PROMPT,
        timestamp: Date.now(),
      };

      const userMessage: UserMessage = {
        role: "user",
        content: request.input,
        timestamp: Date.now(),
      };

      const controller = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, request.timeoutMs);

      const assistantMessages: AssistantMessage[] = [];
      let latestError: string | null = null;

      try {
        await runAgentLoop(
          [userMessage],
          {
            messages: [systemMessage],
            tools,
          },
          {
            model,
            apiKey: config.gatewayApiKey,
            maxTokens: request.maxTokens,
            convertToLlm: toLlmMessages,
          },
          (event: AgentEvent) => {
            if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
              request.onDelta?.(event.assistantMessageEvent.delta);
              return;
            }
            if (event.type === "tool_execution_start") {
              request.onTool?.(event.toolName, "start", false);
              return;
            }
            if (event.type === "tool_execution_end") {
              request.onTool?.(event.toolName, "end", event.isError);
              return;
            }
            if (event.type === "message_end" && event.message.role === "assistant") {
              assistantMessages.push(event.message);
              if (event.message.stopReason === "error") {
                latestError = event.message.errorMessage || "Upstream gateway returned stopReason=error";
              }
            }
          },
          controller.signal,
          (requestedModel, context, options) => models.streamSimple(requestedModel, context, options),
        );
      } catch (err) {
        if (timedOut) {
          throw new RunTimeoutError(request.timeoutMs);
        }
        throw err;
      } finally {
        clearTimeout(timer);
      }

      if (timedOut) {
        throw new RunTimeoutError(request.timeoutMs);
      }
      if (latestError) {
        throw new Error(latestError);
      }

      const finalAssistant = assistantMessages.at(-1);
      if (!finalAssistant) {
        throw new Error("PI Agent completed without an assistant response");
      }

      const output = extractText(finalAssistant);
      if (!output) {
        if (finalAssistant.stopReason === "length") {
          throw new Error(
            "Model returned empty content with stopReason=length (output token budget exhausted during reasoning; increase AGENT_MAX_TOKENS)",
          );
        }
        throw new Error(`Model returned empty content (stopReason=${finalAssistant.stopReason})`);
      }

      return {
        output,
        model: finalAssistant.model || request.modelId,
        usage: extractUsage(assistantMessages),
      };
    },
  };
}
