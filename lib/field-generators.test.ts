import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  luhnCheckDigit,
  generateFieldValue,
  getDefaultStrategy,
  getAvailableStrategies,
} from "./field-generators";
import type { DataElementDef } from "./iso8583-definitions";
import type { AutoGenFieldConfig } from "./simulator-types";

function makeDef(overrides: Partial<DataElementDef> & { id: number }): DataElementDef {
  return {
    name: "Test Field",
    format: "n",
    lengthType: "fixed",
    maxLength: 12,
    description: "Test",
    ...overrides,
  };
}

describe("luhnCheckDigit", () => {
  it("computes correct check digit for known PAN prefix 411111111111111", () => {
    expect(luhnCheckDigit("411111111111111")).toBe("1");
  });

  it("computes correct check digit for 550000000000000", () => {
    expect(luhnCheckDigit("550000000000000")).toBe("4");
  });

  it("computes correct check digit for all zeros", () => {
    expect(luhnCheckDigit("000000000000000")).toBe("0");
  });

  it("validates that appending the check digit produces a valid Luhn number", () => {
    const partial = "123456789012345";
    const check = luhnCheckDigit(partial);
    const full = partial + check;
    // Verify with Luhn algorithm
    const digits = full.split("").map(Number).reverse();
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      let d = digits[i];
      if (i % 2 === 1) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      sum += d;
    }
    expect(sum % 10).toBe(0);
  });

  it("handles single digit input", () => {
    const check = luhnCheckDigit("0");
    expect(typeof check).toBe("string");
    expect(check.length).toBe(1);
  });
});

describe("generateFieldValue", () => {
  describe("sequential strategy", () => {
    it("appends zero-padded sequence to numeric field", () => {
      const def = makeDef({ id: 11, maxLength: 6 });
      const config: AutoGenFieldConfig = { deId: 11, strategy: "sequential", baseValue: "000000" };
      const result = generateFieldValue(config, 1, def);
      expect(result).toHaveLength(6);
      expect(result).toMatch(/^\d+$/);
      expect(result).toBe("000001");
    });

    it("increments sequence number", () => {
      const def = makeDef({ id: 11, maxLength: 6 });
      const config: AutoGenFieldConfig = { deId: 11, strategy: "sequential", baseValue: "000000" };
      const r1 = generateFieldValue(config, 1, def);
      const r2 = generateFieldValue(config, 2, def);
      const r3 = generateFieldValue(config, 100, def);
      expect(r1).toBe("000001");
      expect(r2).toBe("000002");
      expect(r3).toBe("000100");
    });

    it("appends sequence when baseValue fits within available space (numeric)", () => {
      const def = makeDef({ id: 11, maxLength: 12 });
      const config: AutoGenFieldConfig = { deId: 11, strategy: "sequential", baseValue: "123" };
      const result = generateFieldValue(config, 5, def);
      expect(result).toBe("123000005");
    });

    it("overlays sequence on base value for alphanumeric fields", () => {
      const def = makeDef({ id: 37, format: "an", maxLength: 12 });
      const config: AutoGenFieldConfig = { deId: 37, strategy: "sequential", baseValue: "REF" };
      const result = generateFieldValue(config, 42, def);
      expect(result).toContain("REF");
      expect(result).toContain("42");
    });

    it("truncates base value when it exceeds available space for numeric fields", () => {
      const def = makeDef({ id: 11, maxLength: 6 });
      const config: AutoGenFieldConfig = { deId: 11, strategy: "sequential", baseValue: "1234567" };
      const result = generateFieldValue(config, 1, def);
      expect(result).toHaveLength(6);
      // baseValue too long, fully replaced by zero-padded sequence
      expect(result).toBe("000001");
    });

    it("truncates base value when it exceeds available space for alphanumeric fields", () => {
      const def = makeDef({ id: 37, format: "an", maxLength: 8 });
      const config: AutoGenFieldConfig = { deId: 37, strategy: "sequential", baseValue: "REFERENCE" };
      const result = generateFieldValue(config, 1, def);
      expect(result).toHaveLength(8);
      // baseValue truncated to make room for sequence
      expect(result).toBe("RE000001");
    });
  });

  describe("random strategy", () => {
    it("generates digits only for numeric fields", () => {
      const def = makeDef({ id: 11, format: "n", maxLength: 6 });
      const config: AutoGenFieldConfig = { deId: 11, strategy: "random", baseValue: "" };
      const result = generateFieldValue(config, 1, def);
      expect(result).toHaveLength(6);
      expect(result).toMatch(/^\d+$/);
    });

    it("generates alphanumeric for non-numeric fields", () => {
      const def = makeDef({ id: 41, format: "ans", maxLength: 8 });
      const config: AutoGenFieldConfig = { deId: 41, strategy: "random", baseValue: "" };
      const result = generateFieldValue(config, 1, def);
      expect(result).toHaveLength(8);
      expect(result).toMatch(/^[A-Za-z0-9]+$/);
    });
  });

  describe("timestamp strategy", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-03-15T14:30:45Z"));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("generates MMDDhhmmss for DE7", () => {
      const def = makeDef({ id: 7, maxLength: 10 });
      const config: AutoGenFieldConfig = { deId: 7, strategy: "timestamp", baseValue: "" };
      const result = generateFieldValue(config, 1, def);
      expect(result).toHaveLength(10);
      expect(result).toMatch(/^\d{10}$/);
    });

    it("generates hhmmss for DE12", () => {
      const def = makeDef({ id: 12, maxLength: 6 });
      const config: AutoGenFieldConfig = { deId: 12, strategy: "timestamp", baseValue: "" };
      const result = generateFieldValue(config, 1, def);
      expect(result).toHaveLength(6);
      expect(result).toMatch(/^\d{6}$/);
    });

    it("generates MMDD for DE13", () => {
      const def = makeDef({ id: 13, maxLength: 4 });
      const config: AutoGenFieldConfig = { deId: 13, strategy: "timestamp", baseValue: "" };
      const result = generateFieldValue(config, 1, def);
      expect(result).toHaveLength(4);
      expect(result).toMatch(/^\d{4}$/);
    });

    it("falls back to full timestamp sliced to maxLength for other DEs", () => {
      const def = makeDef({ id: 99, maxLength: 8 });
      const config: AutoGenFieldConfig = { deId: 99, strategy: "timestamp", baseValue: "" };
      const result = generateFieldValue(config, 1, def);
      expect(result).toHaveLength(8);
      expect(result).toMatch(/^\d{8}$/);
    });
  });

  describe("luhn-pan strategy", () => {
    it("generates a valid PAN with Luhn check digit", () => {
      const def = makeDef({ id: 2, format: "n", lengthType: "llvar", maxLength: 19 });
      const config: AutoGenFieldConfig = { deId: 2, strategy: "luhn-pan", baseValue: "4111111111111111" };
      const result = generateFieldValue(config, 1, def);
      expect(result.length).toBeLessThanOrEqual(19);
      expect(result).toMatch(/^\d+$/);
      // Verify Luhn
      const digits = result.split("").map(Number).reverse();
      let sum = 0;
      for (let i = 0; i < digits.length; i++) {
        let d = digits[i];
        if (i % 2 === 1) {
          d *= 2;
          if (d > 9) d -= 9;
        }
        sum += d;
      }
      expect(sum % 10).toBe(0);
    });

    it("uses custom BIN when provided", () => {
      const def = makeDef({ id: 2, format: "n", lengthType: "llvar", maxLength: 16 });
      const config: AutoGenFieldConfig = { deId: 2, strategy: "luhn-pan", baseValue: "0000000000000000", bin: "554321" };
      const result = generateFieldValue(config, 1, def);
      expect(result.startsWith("554321")).toBe(true);
    });

    it("produces different PANs for different sequence numbers", () => {
      const def = makeDef({ id: 2, format: "n", lengthType: "llvar", maxLength: 16 });
      const config: AutoGenFieldConfig = { deId: 2, strategy: "luhn-pan", baseValue: "4111111111111111" };
      const r1 = generateFieldValue(config, 1, def);
      const r2 = generateFieldValue(config, 2, def);
      expect(r1).not.toBe(r2);
    });

    it("falls back to default BIN length of 6 when resolved BIN is empty", () => {
      const def = makeDef({ id: 2, format: "n", lengthType: "llvar", maxLength: 16 });
      const config: AutoGenFieldConfig = { deId: 2, strategy: "luhn-pan", baseValue: "ABCDEF" };
      const result = generateFieldValue(config, 1, def);
      expect(result).toMatch(/^\d+$/);
      expect(result.length).toBeLessThanOrEqual(19);
    });
  });

  describe("default strategy fallback", () => {
    it("returns baseValue when strategy is unknown", () => {
      const def = makeDef({ id: 11, format: "n", maxLength: 6 });
      const config = { deId: 11, strategy: "unknown-strategy" as AutoGenFieldConfig["strategy"], baseValue: "999999" };
      const result = generateFieldValue(config as AutoGenFieldConfig, 1, def);
      expect(result).toBe("999999");
    });
  });
});

describe("getDefaultStrategy", () => {
  it("returns luhn-pan for DE2", () => {
    expect(getDefaultStrategy(2)).toBe("luhn-pan");
  });

  it("returns timestamp for DE7", () => {
    expect(getDefaultStrategy(7)).toBe("timestamp");
  });

  it("returns sequential for DE11", () => {
    expect(getDefaultStrategy(11)).toBe("sequential");
  });

  it("returns timestamp for DE12 and DE13", () => {
    expect(getDefaultStrategy(12)).toBe("timestamp");
    expect(getDefaultStrategy(13)).toBe("timestamp");
  });

  it("returns sequential for unknown DE", () => {
    expect(getDefaultStrategy(99)).toBe("sequential");
  });
});

describe("getAvailableStrategies", () => {
  it("includes sequential and random for all formats", () => {
    const def = makeDef({ id: 41, format: "ans", maxLength: 8 });
    const strategies = getAvailableStrategies(def);
    expect(strategies).toContain("sequential");
    expect(strategies).toContain("random");
  });

  it("includes timestamp for numeric fields", () => {
    const def = makeDef({ id: 11, format: "n", maxLength: 6 });
    const strategies = getAvailableStrategies(def);
    expect(strategies).toContain("timestamp");
  });

  it("excludes timestamp for non-numeric fields", () => {
    const def = makeDef({ id: 41, format: "ans", maxLength: 8 });
    const strategies = getAvailableStrategies(def);
    expect(strategies).not.toContain("timestamp");
  });

  it("includes luhn-pan for DE2", () => {
    const def = makeDef({ id: 2, format: "n", maxLength: 19 });
    const strategies = getAvailableStrategies(def);
    expect(strategies).toContain("luhn-pan");
  });

  it("includes luhn-pan for numeric fields with maxLength >= 13", () => {
    const def = makeDef({ id: 99, format: "n", maxLength: 16 });
    const strategies = getAvailableStrategies(def);
    expect(strategies).toContain("luhn-pan");
  });

  it("excludes luhn-pan for short numeric fields", () => {
    const def = makeDef({ id: 11, format: "n", maxLength: 6 });
    const strategies = getAvailableStrategies(def);
    expect(strategies).not.toContain("luhn-pan");
  });
});
