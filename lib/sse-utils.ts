import type { SimulatorWorkerConfig } from "./simulator-types";
import type { DataElementDef } from "./iso8583-definitions";

export function formatSSE(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export interface SimulatorRequestInput {
  host: string;
  port: number;
  rttMs?: number;
  definition: { loadParams?: { rttMs?: number } };
  customDefinitions?: Record<string, DataElementDef>;
}

export function buildWorkerConfig(input: SimulatorRequestInput): {
  rttMs: number;
  config: SimulatorWorkerConfig;
} {
  const { host, port, rttMs: bodyRttMs, definition, customDefinitions } = input;
  const rttMs = (definition?.loadParams as { rttMs?: number } | undefined)?.rttMs ?? bodyRttMs ?? 100;

  const config: SimulatorWorkerConfig = {
    host,
    port,
    rttMs,
    definition: definition as SimulatorWorkerConfig["definition"],
    customDefinitions: customDefinitions
      ? Object.fromEntries(
          Object.entries(customDefinitions).map(([k, v]) => [Number(k), v])
        )
      : undefined,
  };

  return { rttMs, config };
}
