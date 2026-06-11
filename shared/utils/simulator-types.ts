import type { MessageLengthType } from "./iso8583";
import type { DataElementDef } from "./iso8583-definitions";

export type AutoGenStrategy = "sequential" | "random" | "timestamp" | "luhn-pan";

export interface AutoGenFieldConfig {
  deId: number;
  strategy: AutoGenStrategy;
  baseValue: string;
  bin?: string;
}

export interface SimulatorDefinition {
  version: 1;
  name: string;
  createdAt: string;
  request: {
    mti: string;
    elements: Array<{ id: number; value: string }>;
    messageLengthType: MessageLengthType;
  };
  responseFlow: {
    enabled: boolean;
    responseMti: string;
    followUp: {
      mti: string;
      addOrChangeElements: Array<{ id: number; value: string }>;
      autoGenFields: number[];
    };
  };
  autoGenFields: AutoGenFieldConfig[];
  loadParams: {
    tps: number;
    durationMinutes: number;
    loadProfile?: "fixed" | "rampup";
    rampUpMinutes?: number;
    rttMs?: number;
  };
}

export interface SimulatorProgress {
  sent: number;
  received: number;
  errors: number;
  currentTps: number;
  elapsed: number;
  flowCompleted: number;
  responseCodeCounts: Record<string, number>;
  errorCounts: Record<string, number>;
  latencyStats: {
    count: number;
    min: number;
    max: number;
    mean: number;
    median: number;
    p95: number;
    p99: number;
    bucketCounts: number[];
  } | null;
  tpsHistory: number[];
  draining: boolean;
}

export interface TransactionRecord {
  seq: number;
  requestMti: string;
  responseMti: string;
  responseCode: string;
  responseTime: number;
  timestamp: number;
  flowComplete: boolean;
}

export interface SimulatorResult {
  totalSent: number;
  totalReceived: number;
  totalErrors: number;
  totalFlowCompleted: number;
  followUpSent: number;
  actualTps: number;
  peakTps: number;
  duration: number;
  latency: {
    min: number;
    max: number;
    mean: number;
    median: number;
    p95: number;
    p99: number;
    bucketCounts: number[];
    stdDev: number;
  };
  responseCodeCounts: Record<string, number>;
  errorCounts: Record<string, number>;
  tpsHistory: number[];
}

export interface SimulatorWorkerConfig {
  runId: string;
  host: string;
  port: number;
  rttMs: number;
  definition: SimulatorDefinition;
  customDefinitions?: Record<number, DataElementDef>;
}

/** Static metadata captured when a simulation run starts. */
export interface ActiveSimulationMeta {
  runId: string;
  name: string;
  host: string;
  port: number;
  tps: number;
  durationMinutes: number;
  startedAt: number;
}

/** A running simulation as exposed by GET /api/simulator/active. */
export interface ActiveSimulation extends ActiveSimulationMeta {
  elapsedMs: number;
  sent: number;
  received: number;
  errors: number;
  stopping: boolean;
}

export interface ActiveSimulationsResponse {
  max: number;
  active: ActiveSimulation[];
}

export type WorkerInMessage =
  | { type: "start"; config: SimulatorWorkerConfig }
  | { type: "abort" };

export type WorkerOutMessage =
  | { type: "progress"; data: SimulatorProgress }
  | { type: "transaction"; data: TransactionRecord }
  | { type: "complete"; data: SimulatorResult }
  | { type: "error"; data: { message: string; fatal: boolean } }
  | { type: "debug"; data: Record<string, unknown> };
