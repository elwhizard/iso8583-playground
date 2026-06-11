import { describe, it, expect } from "vitest";
import { checkLoadLimits } from "./simulator-limits";

const limits = { maxTps: 300, maxDurationMinutes: 180 };

describe("checkLoadLimits", () => {
  it("returns null when within limits", () => {
    expect(checkLoadLimits({ tps: 100, durationMinutes: 60 }, limits)).toBeNull();
  });

  it("returns null at the exact limits", () => {
    expect(checkLoadLimits({ tps: 300, durationMinutes: 180 }, limits)).toBeNull();
  });

  it("flags TPS over the limit", () => {
    const msg = checkLoadLimits({ tps: 500, durationMinutes: 10 }, limits);
    expect(msg).toContain("TPS 500");
    expect(msg).toContain("300");
  });

  it("flags duration over the limit, formatted in hours when whole", () => {
    const msg = checkLoadLimits({ tps: 10, durationMinutes: 240 }, limits);
    expect(msg).toContain("240 min");
    expect(msg).toContain("180 min (3h)");
  });

  it("checks TPS before duration when both exceed", () => {
    const msg = checkLoadLimits({ tps: 999, durationMinutes: 999 }, limits);
    expect(msg).toContain("TPS 999");
  });

  it("formats non-whole-hour duration limits without the hour suffix", () => {
    const msg = checkLoadLimits({ tps: 1, durationMinutes: 100 }, { maxTps: 300, maxDurationMinutes: 90 });
    expect(msg).toContain("90 min");
    expect(msg).not.toContain("(");
  });
});
