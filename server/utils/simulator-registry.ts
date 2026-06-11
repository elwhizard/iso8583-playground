import type { Worker } from "node:worker_threads";
import { WORKER_TERMINATE_GRACE_MS } from "./tcp-constants";
import type {
  ActiveSimulation,
  ActiveSimulationMeta,
  SimulatorProgress,
} from "#shared/utils/simulator-types";

/**
 * Process-wide registry of running simulator workers, keyed by runId.
 *
 * Two jobs:
 *  1. Stopping a simulation must not depend on the SSE connection's `close`
 *     event firing (unreliable behind the Vite dev proxy and reverse proxies).
 *     POST /api/simulator/stop routes here to abort the worker explicitly.
 *  2. It is the single source of truth for how many simulations are running,
 *     which enforces the concurrency limit and powers GET /api/simulator/active.
 *
 * In-memory and per-process: the limit and active list are scoped to one Nitro
 * instance. Multi-instance deployments would need a shared store (out of scope).
 */
interface Entry {
  worker: Worker;
  meta: ActiveSimulationMeta;
  progress: SimulatorProgress | null;
  stopping: boolean;
}

const entries = new Map<string, Entry>();

/** Default concurrent-simulation limit; override via MAX_CONCURRENT_WORKERS. */
const DEFAULT_MAX_CONCURRENT = 3;

export function getMaxConcurrent(): number {
  const parsed = parseInt(process.env.MAX_CONCURRENT_WORKERS || "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_CONCURRENT;
}

export function activeCount(): number {
  return entries.size;
}

export function registerWorker(runId: string, worker: Worker, meta: ActiveSimulationMeta): void {
  entries.set(runId, { worker, meta, progress: null, stopping: false });
}

export function unregisterWorker(runId: string): void {
  entries.delete(runId);
}

export function updateProgress(runId: string, progress: SimulatorProgress): void {
  const entry = entries.get(runId);
  if (entry) entry.progress = progress;
}

/** Snapshot of all running simulations for the UI. */
export function listActive(now: number): ActiveSimulation[] {
  return Array.from(entries.values()).map(({ meta, progress, stopping }) => ({
    ...meta,
    elapsedMs: Math.max(0, now - meta.startedAt),
    sent: progress?.sent ?? 0,
    received: progress?.received ?? 0,
    errors: progress?.errors ?? 0,
    stopping,
  }));
}

/**
 * Request a worker to stop. Posts a graceful `abort` so it can drain/finalize,
 * then force-terminates after `graceMs` if it has not exited on its own.
 * Returns true if a worker was found for the runId.
 */
export function abortWorker(
  runId: string,
  graceMs: number = WORKER_TERMINATE_GRACE_MS,
): boolean {
  const entry = entries.get(runId);
  if (!entry) return false;

  entry.stopping = true;

  try {
    entry.worker.postMessage({ type: "abort" });
  } catch {
    // worker already gone
  }

  setTimeout(() => {
    if (entries.has(runId)) {
      try {
        entry.worker.terminate();
      } catch {
        // already terminated
      }
      entries.delete(runId);
    }
  }, graceMs);

  return true;
}
