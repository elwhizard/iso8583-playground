import { describe, it, expect } from "vitest";
import { resolvePoolSize, sustainableTps, DEFAULT_MAX_POOL_SIZE } from "./simulator-pool";

describe("resolvePoolSize", () => {
  it("sizes from Little's law with headroom when latency demands it", () => {
    // 100 TPS × 400ms = 40 concurrent, ×2 headroom = 80 — past the legacy floor of 50
    const sizing = resolvePoolSize(100, 400, 200);
    expect(sizing.requested).toBe(80);
    expect(sizing.poolSize).toBe(80);
    expect(sizing.clamped).toBe(false);
  });

  it("never returns fewer connections than the legacy min(tps, 50) heuristic", () => {
    // Little's law alone would ask for 2 (10 TPS × 100ms × 2), leaving no slack
    const sizing = resolvePoolSize(10, 100, 200);
    expect(sizing.poolSize).toBe(10);
  });

  it("caps the legacy floor at 50 for high TPS with a tight RTT", () => {
    // 300 TPS × 50ms × 2 = 30, so the floor min(300, 50) = 50 wins
    const sizing = resolvePoolSize(300, 50, 200);
    expect(sizing.poolSize).toBe(50);
  });

  it("clamps to the ceiling and reports what was requested", () => {
    // 250 TPS × 500ms × 2 = 250 connections, well past the ceiling
    const sizing = resolvePoolSize(250, 500, 64);
    expect(sizing.requested).toBe(250);
    expect(sizing.poolSize).toBe(64);
    expect(sizing.clamped).toBe(true);
    expect(sizing.maxPoolSize).toBe(64);
  });

  it("covers 300 TPS at 100ms within the default ceiling", () => {
    const sizing = resolvePoolSize(300, 100, DEFAULT_MAX_POOL_SIZE);
    expect(sizing.poolSize).toBe(60);
    expect(sizing.clamped).toBe(false);
  });

  it("widens rather than narrows every pool versus the old rule", () => {
    for (const tps of [1, 10, 50, 100, 250, 300]) {
      for (const rttMs of [50, 100, 500, 2000]) {
        const legacy = Math.min(tps, 50);
        const { poolSize, requested } = resolvePoolSize(tps, rttMs, 10_000);
        expect(requested).toBeGreaterThanOrEqual(legacy);
        expect(poolSize).toBeGreaterThanOrEqual(legacy);
      }
    }
  });

  it("falls back to the default ceiling on invalid input", () => {
    expect(resolvePoolSize(250, 500, 0).maxPoolSize).toBe(DEFAULT_MAX_POOL_SIZE);
    expect(resolvePoolSize(250, 500, NaN).maxPoolSize).toBe(DEFAULT_MAX_POOL_SIZE);
  });

  it("always returns at least one connection", () => {
    expect(resolvePoolSize(1, 1, 64).poolSize).toBeGreaterThanOrEqual(1);
  });
});

describe("sustainableTps", () => {
  it("inverts the sizing formula", () => {
    expect(sustainableTps(50, 100)).toBe(500);
    expect(sustainableTps(50, 250)).toBe(200);
    expect(sustainableTps(50, 500)).toBe(100);
  });

  it("returns null when service time is unknown", () => {
    expect(sustainableTps(50, 0)).toBeNull();
    expect(sustainableTps(50, NaN)).toBeNull();
  });
});
