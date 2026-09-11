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
  /**
   * Scheduled sends dropped because the connection pool was saturated
   * (`inFlight >= poolSize`). Cumulative for the run. A non-zero value means the
   * generator wanted to send but could not, so the shortfall against target TPS
   * is pool/latency-bound rather than scheduler-bound.
   */
  skipped: number;
  /**
   * Rate the scheduler *attempted* (sent + skipped) in the last whole second,
   * versus `currentTps` which is what was actually sent. Offered ≈ target with
   * achieved below it isolates the bottleneck to the pool, not the timer.
   */
  offeredTps: number;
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
  /** Scheduled sends dropped due to pool saturation over the whole run. */
  totalSkipped: number;
  actualTps: number;
  /** (sent + skipped) / duration — the rate the scheduler attempted to offer. */
  offeredTps: number;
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
  /** Ceiling on derived pool size; the worker cannot read runtimeConfig itself. */
  maxPoolSize?: number;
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
  /** Non-fatal condition the run continues through, e.g. a clamped pool size. */
  | { type: "warning"; data: { message: string } }
  | { type: "debug"; data: Record<string, unknown> };
