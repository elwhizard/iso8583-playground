import { describe, it, expect } from "vitest";
import { formatSSE, buildWorkerConfig, type SimulatorRequestInput } from "./sse-utils";

describe("formatSSE", () => {
  it("formats event and data as SSE string", () => {
    const result = formatSSE("progress", { sent: 100, received: 98 });
    expect(result).toBe('event: progress\ndata: {"sent":100,"received":98}\n\n');
  });

  it("handles string data", () => {
    const result = formatSSE("error", "test error");
    expect(result).toBe('event: error\ndata: "test error"\n\n');
  });

  it("handles null data", () => {
    const result = formatSSE("complete", null);
    expect(result).toBe('event: complete\ndata: null\n\n');
  });
});

describe("buildWorkerConfig", () => {
  const baseInput = {
    runId: "test-run",
    host: "127.0.0.1",
    port: 4634,
    definition: { loadParams: { rttMs: 200 } },
  };

  it("builds config with rttMs from definition", () => {
    const { rttMs, config } = buildWorkerConfig(baseInput);
    expect(rttMs).toBe(200);
    expect(config.host).toBe("127.0.0.1");
    expect(config.port).toBe(4634);
    expect(config.rttMs).toBe(200);
    expect(config.definition).toBe(baseInput.definition);
  });

  it("falls back to body rttMs when definition has no rttMs", () => {
    const input = {
      ...baseInput,
      definition: { loadParams: {} },
      rttMs: 300,
    };
    const { rttMs } = buildWorkerConfig(input as SimulatorRequestInput);
    expect(rttMs).toBe(300);
  });

  it("falls back to 100 when no rttMs anywhere", () => {
    const { rttMs } = buildWorkerConfig({
      ...baseInput,
      definition: { loadParams: {} },
    } as SimulatorRequestInput);
    expect(rttMs).toBe(100);
  });

  it("converts customDefinitions string keys to numbers", () => {
    const { config } = buildWorkerConfig({
      ...baseInput,
      customDefinitions: { "3": { id: 3, description: "DE3", name: "DE3", format: "n" as const, lengthType: "fixed" as const, maxLength: 6 } },
    });
    expect(config.customDefinitions).toEqual({
      3: { id: 3, description: "DE3", name: "DE3", format: "n", lengthType: "fixed", maxLength: 6 },
    });
  });

  it("sets customDefinitions to undefined when not provided", () => {
    const { config } = buildWorkerConfig(baseInput);
    expect(config.customDefinitions).toBeUndefined();
  });
});
