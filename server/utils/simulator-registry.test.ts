import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Worker } from "node:worker_threads";
import type {
  ActiveSimulationMeta,
  SimulatorProgress,
} from "#shared/utils/simulator-types";
import {
  registerWorker,
  unregisterWorker,
  abortWorker,
  updateProgress,
  listActive,
  activeCount,
  getMaxConcurrent,
} from "./simulator-registry";

function makeWorker() {
  return {
    postMessage: vi.fn(),
    terminate: vi.fn(),
  } as unknown as Worker & {
    postMessage: ReturnType<typeof vi.fn>;
    terminate: ReturnType<typeof vi.fn>;
  };
}

function makeMeta(runId: string, over: Partial<ActiveSimulationMeta> = {}): ActiveSimulationMeta {
  return {
    runId,
    name: `sim-${runId}`,
    host: "127.0.0.1",
    port: 4634,
    tps: 50,
    durationMinutes: 5,
    startedAt: 1000,
    ...over,
  };
}

// The registry is a process-wide singleton; track and clear ids between tests.
const used: string[] = [];
function register(runId: string, over?: Partial<ActiveSimulationMeta>) {
  const worker = makeWorker();
  registerWorker(runId, worker, makeMeta(runId, over));
  used.push(runId);
  return worker;
}

describe("simulator-registry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const id of used) unregisterWorker(id);
    used.length = 0;
    delete process.env.MAX_CONCURRENT_WORKERS;
  });

  it("abortWorker returns false for an unknown runId", () => {
    expect(abortWorker("does-not-exist")).toBe(false);
  });

  it("posts an abort message and flags the run as stopping", () => {
    const worker = register("run-1");

    expect(abortWorker("run-1", 1000)).toBe(true);
    expect(worker.postMessage).toHaveBeenCalledWith({ type: "abort" });
    expect(worker.terminate).not.toHaveBeenCalled();
    expect(listActive(2000).find((r) => r.runId === "run-1")?.stopping).toBe(true);
  });

  it("force-terminates after the grace period if still registered", () => {
    const worker = register("run-2");

    abortWorker("run-2", 1000);
    expect(worker.terminate).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("does not terminate if the worker exited (was unregistered) before grace", () => {
    const worker = register("run-3");

    abortWorker("run-3", 1000);
    unregisterWorker("run-3"); // simulates worker 'exit' handler

    vi.advanceTimersByTime(1000);
    expect(worker.terminate).not.toHaveBeenCalled();
  });

  it("activeCount tracks registered/unregistered workers", () => {
    expect(activeCount()).toBe(0);
    register("c1");
    register("c2");
    expect(activeCount()).toBe(2);
    unregisterWorker("c1");
    expect(activeCount()).toBe(1);
  });

  it("listActive returns metadata, elapsed, and progress-derived counts", () => {
    register("a1", { startedAt: 1000 });
    updateProgress("a1", { sent: 12, received: 10, errors: 1 } as SimulatorProgress);

    const row = listActive(4000).find((r) => r.runId === "a1");
    expect(row).toMatchObject({
      runId: "a1",
      name: "sim-a1",
      host: "127.0.0.1",
      port: 4634,
      tps: 50,
      sent: 12,
      received: 10,
      errors: 1,
      stopping: false,
    });
    expect(row?.elapsedMs).toBe(3000); // 4000 - startedAt(1000)
  });

  it("listActive reports zero counts before any progress arrives", () => {
    register("a2");
    const row = listActive(2000).find((r) => r.runId === "a2");
    expect(row).toMatchObject({ sent: 0, received: 0, errors: 0 });
  });

  it("getMaxConcurrent defaults to 3 and honors MAX_CONCURRENT_WORKERS", () => {
    delete process.env.MAX_CONCURRENT_WORKERS;
    expect(getMaxConcurrent()).toBe(3);

    process.env.MAX_CONCURRENT_WORKERS = "7";
    expect(getMaxConcurrent()).toBe(7);

    process.env.MAX_CONCURRENT_WORKERS = "0";
    expect(getMaxConcurrent()).toBe(3); // invalid (<=0) falls back to default
  });
});
