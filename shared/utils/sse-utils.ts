import type { SimulatorWorkerConfig } from "./simulator-types";
import type { DataElementDef } from "./iso8583-definitions";

export function formatSSE(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export interface SimulatorRequestInput {
  runId: string;
  host: string;
  port: number;
  rttMs?: number;
  maxPoolSize?: number;
  definition: { loadParams?: { rttMs?: number } };
  customDefinitions?: Record<string, DataElementDef>;
}

export function buildWorkerConfig(input: SimulatorRequestInput): {
  rttMs: number;
  config: SimulatorWorkerConfig;
} {
  const { runId, host, port, rttMs: bodyRttMs, maxPoolSize, definition, customDefinitions } = input;
  const rttMs = (definition?.loadParams as { rttMs?: number } | undefined)?.rttMs ?? bodyRttMs ?? 100;

  const config: SimulatorWorkerConfig = {
    runId,
    host,
    port,
    rttMs,
    maxPoolSize,
    definition: definition as SimulatorWorkerConfig["definition"],
    customDefinitions: customDefinitions
      ? Object.fromEntries(
          Object.entries(customDefinitions).map(([k, v]) => [Number(k), v])
        )
      : undefined,
  };

  return { rttMs, config };
}
