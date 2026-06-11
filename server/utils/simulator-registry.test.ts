import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Worker } from "node:worker_threads";
import {
  registerWorker,
  unregisterWorker,
  abortWorker,
} from "./simulator-registry";

function makeWorker() {
  return {
    postMessage: vi.fn(),
    terminate: vi.fn(),
  } as unknown as Worker & { postMessage: ReturnType<typeof vi.fn>; terminate: ReturnType<typeof vi.fn> };
}

describe("simulator-registry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("abortWorker returns false for an unknown runId", () => {
    expect(abortWorker("does-not-exist")).toBe(false);
  });

  it("posts an abort message to a registered worker", () => {
    const worker = makeWorker();
    registerWorker("run-1", worker);

    expect(abortWorker("run-1", 1000)).toBe(true);
    expect(worker.postMessage).toHaveBeenCalledWith({ type: "abort" });
    expect(worker.terminate).not.toHaveBeenCalled();
  });

  it("force-terminates after the grace period if still registered", () => {
    const worker = makeWorker();
    registerWorker("run-2", worker);

    abortWorker("run-2", 1000);
    expect(worker.terminate).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("does not terminate if the worker exited (was unregistered) before grace", () => {
    const worker = makeWorker();
    registerWorker("run-3", worker);

    abortWorker("run-3", 1000);
    unregisterWorker("run-3"); // simulates worker 'exit' handler

    vi.advanceTimersByTime(1000);
    expect(worker.terminate).not.toHaveBeenCalled();
  });
});
