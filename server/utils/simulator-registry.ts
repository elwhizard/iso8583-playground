import type { Worker } from "node:worker_threads";
import { WORKER_TERMINATE_GRACE_MS } from "./tcp-constants";

/**
 * Process-wide registry of running simulator workers, keyed by runId.
 *
 * Stopping a simulation must not depend on the SSE connection's `close` event
 * firing (unreliable behind the Vite dev proxy and reverse proxies). The client
 * calls POST /api/simulator/stop with its runId, which routes here to abort the
 * worker explicitly. The start endpoint also routes its req-close fallback here.
 */
const workers = new Map<string, Worker>();

export function registerWorker(runId: string, worker: Worker): void {
  workers.set(runId, worker);
}

export function unregisterWorker(runId: string): void {
  workers.delete(runId);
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
  const worker = workers.get(runId);
  if (!worker) return false;

  try {
    worker.postMessage({ type: "abort" });
  } catch {
    // worker already gone
  }

  setTimeout(() => {
    if (workers.has(runId)) {
      try {
        worker.terminate();
      } catch {
        // already terminated
      }
      workers.delete(runId);
    }
  }, graceMs);

  return true;
}
