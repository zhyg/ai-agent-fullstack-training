import { loadConfig } from "./config.js";
import { createAgentMetrics } from "./metrics.js";
import { createPiGatewayRunner } from "./pi-runner.js";
import { RunStore } from "./run-store.js";
import { createAgentServer } from "./server.js";

const config = loadConfig();
const metrics = createAgentMetrics();
const store = new RunStore(config.dataDir);
const runner = createPiGatewayRunner(config);

const server = createAgentServer({ config, metrics, store, runner });

server.listen(config.port, config.host, () => {
  process.stdout.write(
    `${JSON.stringify({
      level: "info",
      event: "server_started",
      host: config.host,
      port: config.port,
      gateway_base_url: config.gatewayBaseUrl,
      model: config.gatewayModelId,
      gateway_api_key_configured: Boolean(config.gatewayApiKey),
      data_dir: config.dataDir,
    })}\n`,
  );
});

function shutdown(signal: string): void {
  process.stdout.write(`${JSON.stringify({ level: "info", event: "server_stopping", signal })}\n`);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
