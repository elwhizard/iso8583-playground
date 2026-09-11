import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { WorkerOutMessage, SimulatorDefinition, SimulatorWorkerConfig } from "#shared/utils/simulator-types";

const { mockPort, mockSendAndReceive, postedMessages } = vi.hoisted(() => {
  const postedMessages: unknown[] = [];
  const handlers: Record<string, Array<(data?: unknown) => void>> = {};

  const mockPort = {
    postMessage(msg: unknown) {
      postedMessages.push(msg);
    },
    on(event: string, handler: (data?: unknown) => void) {
      if (!handlers[event]) handlers[event] = [];
      handlers[event].push(handler);
      return mockPort;
    },
    emit(event: string, data?: unknown) {
      for (const fn of handlers[event] || []) fn(data);
      return true;
    },
  };

  const mockSendAndReceive = vi.fn();

  return { mockPort, mockSendAndReceive, postedMessages };
});

vi.mock("worker_threads", () => ({
  default: { parentPort: mockPort },
  parentPort: mockPort,
}));

vi.mock("@/server/utils/tcp-pool", () => ({
  TcpConnectionPool: vi.fn(function () {
    return {
      sendAndReceive: mockSendAndReceive,
      destroy: vi.fn(),
    };
  }),
}));

mockSendAndReceive.mockResolvedValue({
  raw: "00220110000000000200000000",
  responseTime: 25,
});

function makeConfig(durationMinutes = 0.001): SimulatorWorkerConfig {
  const definition: SimulatorDefinition = {
    version: 1,
    name: "Test",
    createdAt: "2026-01-01T00:00:00.000Z",
    request: {
      mti: "0100",
      elements: [{ id: 3, value: "000000" }, { id: 11, value: "000001" }],
      messageLengthType: "none",
    },
    responseFlow: {
      enabled: false,
      responseMti: "0110",
      followUp: { mti: "0200", addOrChangeElements: [], autoGenFields: [] },
    },
    autoGenFields: [],
    loadParams: { tps: 100, durationMinutes, loadProfile: "fixed" as const },
  };

  return { runId: "test-run", host: "127.0.0.1", port: 4634, rttMs: 100, definition };
}

function getMessages(type: string): WorkerOutMessage[] {
  return postedMessages.filter((m) => (m as WorkerOutMessage).type === type) as WorkerOutMessage[];
}

function waitForMessage(type: string, timeout = 5000): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      if (getMessages(type).length > 0) {
        resolve();
      } else if (Date.now() - start > timeout) {
        reject(new Error(`Timed out waiting for "${type}" message. Got: ${postedMessages.map((m) => (m as WorkerOutMessage).type).join(", ") || "none"}`));
      } else {
        setTimeout(check, 50);
      }
    };
    check();
  });
}

await import("./simulator-worker");

describe("simulator-worker", () => {
  beforeEach(() => {
    postedMessages.length = 0;
    mockSendAndReceive.mockResolvedValue({
      raw: "00220110000000000200000000",
      responseTime: 25,
    });
  });

  afterEach(async () => {
    mockPort.emit("message", { type: "abort" });
    await new Promise((r) => setTimeout(r, 1500));
    postedMessages.length = 0;
  });

  it("emits debug message on first transaction", async () => {
    mockPort.emit("message", { type: "start", config: makeConfig() });
    await waitForMessage("complete");

    const debugMsgs = getMessages("debug");
    expect(debugMsgs.length).toBeGreaterThanOrEqual(1);
    const debugData = (debugMsgs[0] as { data: Record<string, unknown> }).data;
    expect(debugData.raw).toBeDefined();
    expect(debugData.elementCount).toBe(2);
  });

  it("emits complete event with result data", async () => {
    mockPort.emit("message", { type: "start", config: makeConfig() });
    await waitForMessage("complete");

    const completeMsgs = getMessages("complete");
    expect(completeMsgs.length).toBeGreaterThanOrEqual(1);
    const result = (completeMsgs[0] as { data: Record<string, unknown> }).data;
    expect(result).toHaveProperty("totalSent");
    expect(result).toHaveProperty("totalReceived");
    expect(result).toHaveProperty("latency");
    expect(result).toHaveProperty("responseCodeCounts");
    expect(result).toHaveProperty("tpsHistory");
    const latency = result.latency as Record<string, unknown>;
    expect(latency).toHaveProperty("bucketCounts");
    expect(latency).toHaveProperty("stdDev");
    expect(Array.isArray(latency.bucketCounts)).toBe(true);
    expect(typeof latency.stdDev).toBe("number");
  });

  it("progress includes responseCodeCounts, latencyStats, and tpsHistory", async () => {
    mockPort.emit("message", { type: "start", config: makeConfig(0.02) });
    await waitForMessage("complete", 10000);

    const progressMsgs = getMessages("progress");
    expect(progressMsgs.length).toBeGreaterThan(0);
    const p = (progressMsgs[progressMsgs.length - 1] as { data: Record<string, unknown> }).data;
    expect(p).toHaveProperty("responseCodeCounts");
    expect(p).toHaveProperty("tpsHistory");
    expect(p).toHaveProperty("draining");
    expect(Array.isArray(p.tpsHistory)).toBe(true);
    expect((p.tpsHistory as number[]).length).toBeGreaterThanOrEqual(1);
  });

  it("handles abort message", async () => {
    mockPort.emit("message", { type: "start", config: makeConfig(5) });

    await new Promise((r) => setTimeout(r, 500));

    postedMessages.length = 0;
    mockPort.emit("message", { type: "abort" });

    await waitForMessage("complete", 3000);

    expect(getMessages("complete").length).toBeGreaterThanOrEqual(1);
  });

  it("emits error when pool creation fails", async () => {
    const { TcpConnectionPool } = await import("../../utils/tcp-pool");
    (TcpConnectionPool as unknown as ReturnType<typeof vi.fn>).mockImplementationOnce(function () {
      throw new Error("Connection refused");
    });

    mockPort.emit("message", { type: "start", config: makeConfig() });

    await waitForMessage("error", 2000);

    const err = (getMessages("error")[0] as { data: { message: string; fatal: boolean } }).data;
    expect(err.message).toContain("Connection refused");
    expect(err.fatal).toBe(true);
  });

  it("increments flowCompleted with responseFlow enabled", async () => {
    const config = makeConfig();
    config.definition.responseFlow = {
      enabled: true,
      responseMti: "0110",
      followUp: { mti: "0200", addOrChangeElements: [{ id: 39, value: "00" }], autoGenFields: [] },
    };

    mockPort.emit("message", { type: "start", config });
    await waitForMessage("complete");

    const completeMsgs = getMessages("complete");
    expect(completeMsgs.length).toBeGreaterThanOrEqual(1);
    const result = (completeMsgs[0] as { data: { totalFlowCompleted: number; totalSent: number } }).data;
    expect(result.totalFlowCompleted).toBeGreaterThanOrEqual(1);
    expect(mockSendAndReceive.mock.calls.length).toBeGreaterThan(result.totalSent);
  });

  it("tracks follow-up errors in errorCounts", async () => {
    const config = makeConfig();
    config.definition.responseFlow = {
      enabled: true,
      responseMti: "0110",
      followUp: { mti: "0200", addOrChangeElements: [], autoGenFields: [] },
    };

    mockSendAndReceive
      .mockResolvedValueOnce({ raw: "00220110000000000200000000", responseTime: 25 })
      .mockRejectedValueOnce(new Error("ECONNRESET"));

    mockPort.emit("message", { type: "start", config });
    await waitForMessage("complete");

    const progressMsgs = getMessages("progress");
    expect(progressMsgs.length).toBeGreaterThan(0);
    const p = (progressMsgs[progressMsgs.length - 1] as { data: Record<string, unknown> }).data;
    const ec = p.errorCounts as Record<string, number>;
    const hasReset = Object.keys(ec).some((k) => k.includes("reset"));
    expect(hasReset).toBe(true);
  });

  it("applies autoGen fields in follow-up flow", async () => {
    const config = makeConfig();
    config.definition.autoGenFields = [
      { deId: 11, strategy: "sequential", baseValue: "000001" },
    ];
    config.definition.responseFlow = {
      enabled: true,
      responseMti: "0110",
      followUp: {
        mti: "0200",
        addOrChangeElements: [],
        autoGenFields: [11],
      },
    };

    mockPort.emit("message", { type: "start", config });
    await waitForMessage("complete");

    const completeMsgs = getMessages("complete");
    const result = (completeMsgs[0] as { data: { totalFlowCompleted: number } }).data;
    expect(result.totalFlowCompleted).toBeGreaterThanOrEqual(1);
  });

  it("tracks transaction errors in errorCounts when main request fails", async () => {
    const config = makeConfig();
    // First call (main request) fails
    mockSendAndReceive.mockRejectedValueOnce(new Error("Connection refused"));

    mockPort.emit("message", { type: "start", config });
    await waitForMessage("complete");

    const progressMsgs = getMessages("progress");
    const p = (progressMsgs[progressMsgs.length - 1] as { data: Record<string, unknown> }).data;
    const ec = p.errorCounts as Record<string, number>;
    const hasError = Object.keys(ec).some((k) => k.includes("refused"));
    expect(hasError).toBe(true);
  });

  it("reports zero skipped sends when the pool keeps up", async () => {
    mockPort.emit("message", { type: "start", config: makeConfig() });
    await waitForMessage("complete");

    const result = (getMessages("complete")[0] as {
      data: { totalSkipped: number; offeredTps: number };
    }).data;
    expect(result.totalSkipped).toBe(0);
    expect(typeof result.offeredTps).toBe("number");
  });

  it("counts skipped sends when the pool is saturated", async () => {
    const config = makeConfig(5);
    // Never resolves, so every borrowed slot stays occupied and inFlight pins at
    // poolSize — the state that makes scheduleNext drop beats.
    mockSendAndReceive.mockImplementation(() => new Promise(() => {}));

    mockPort.emit("message", { type: "start", config });
    await new Promise((r) => setTimeout(r, 1500));

    postedMessages.length = 0;
    mockPort.emit("message", { type: "abort" });
    await waitForMessage("complete", 3000);

    const result = (getMessages("complete")[0] as {
      data: { totalSent: number; totalSkipped: number; actualTps: number; offeredTps: number };
    }).data;

    // poolSize = min(tps=100, 50); nothing ever completes, so sends stop at the cap
    expect(result.totalSent).toBe(50);
    expect(result.totalSkipped).toBeGreaterThan(0);
    expect(result.offeredTps).toBeGreaterThan(result.actualTps);
  });

  it("progress exposes skipped and offeredTps", async () => {
    mockPort.emit("message", { type: "start", config: makeConfig(0.02) });
    await waitForMessage("complete", 10000);

    const progressMsgs = getMessages("progress");
    const p = (progressMsgs[progressMsgs.length - 1] as { data: Record<string, unknown> }).data;
    expect(p).toHaveProperty("skipped");
    expect(p).toHaveProperty("offeredTps");
    expect(typeof p.skipped).toBe("number");
    expect(typeof p.offeredTps).toBe("number");
  });

  it("handles rampup load profile and completes", async () => {
    const config = makeConfig(0.05);
    config.definition.loadParams = {
      tps: 100,
      durationMinutes: 0.05,
      loadProfile: "rampup",
      rampUpMinutes: 0.02,
    };

    mockPort.emit("message", { type: "start", config });
    await waitForMessage("complete", 10000);

    const completeMsgs = getMessages("complete");
    expect(completeMsgs.length).toBeGreaterThanOrEqual(1);
    const result = (completeMsgs[0] as { data: { peakTps: number } }).data;
    expect(typeof result.peakTps).toBe("number");
  });
});
