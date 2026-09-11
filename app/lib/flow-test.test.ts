import { describe, it, expect } from "vitest";
import {
  buildDe90,
  buildExchange,
  evaluateResponse,
  reversalSkipReason,
  shouldRunReversal,
  stripLengthHeader,
  type FlowRule,
  type ExchangeOutcome,
} from "./flow-test";
import { generateMessage, parseMessage, type ParsedMessage } from "#shared/utils/iso8583";
import { DATA_ELEMENTS } from "#shared/utils/iso8583-definitions";

function makeResponse(mti: string, dataElements: Record<number, string>): ParsedMessage {
  return {
    mti,
    dataElements,
    bitmap: "",
    bitmapBinary: "",
    raw: "",
    errors: [],
  } as ParsedMessage;
}

function makeRule(overrides: Partial<FlowRule>): FlowRule {
  return {
    id: "r1",
    when: "always",
    sourceKind: "de",
    sourceDE: 39,
    operator: "equals",
    sourceValue: "",
    targetKind: "de",
    targetDE: 39,
    action: "set",
    value: "",
    ...overrides,
  };
}

const outcome = (o: Partial<ExchangeOutcome>): ExchangeOutcome => ({
  parsed: null,
  verdict: "ok",
  ...o,
});

describe("buildExchange", () => {
  const base = [
    { id: 4, value: "000000010000" },
    { id: 11, value: "123456" },
    { id: 37, value: "REF000000001" },
  ];

  it("inherits the previous exchange's elements when no rules apply", () => {
    const built = buildExchange(base, [], "0420", makeResponse("0210", { 39: "00" }));
    expect(built.elements).toEqual(base);
    expect(built.mti).toBe("0420");
    expect(built.applied).toEqual([]);
  });

  it("marks inherited fields separately from rule-set ones", () => {
    const rules = [makeRule({ targetDE: 39, value: "00" })];
    const built = buildExchange(base, rules, "0420", makeResponse("0210", {}));
    expect(built.provenance.get(11)).toBe("inherited");
    expect(built.provenance.get(39)).toBe("rule");
  });

  it("applies rules in order, last write wins", () => {
    const rules = [
      makeRule({ id: "a", targetDE: 39, value: "05" }),
      makeRule({ id: "b", targetDE: 39, value: "00" }),
    ];
    const built = buildExchange(base, rules, "0420", makeResponse("0210", {}));
    expect(built.elements.find((e) => e.id === 39)?.value).toBe("00");
  });

  it("copies from the previous response under an Always rule", () => {
    // Regression: `copy` used to be honoured only when `when === "match"`, so an
    // Always+copy rule silently wrote the (empty) literal instead.
    const rules = [
      makeRule({ action: "copy", sourceKind: "de", sourceDE: 38, targetDE: 38 }),
    ];
    const built = buildExchange(base, rules, "0420", makeResponse("0210", { 38: "AUTH99" }));
    expect(built.elements.find((e) => e.id === 38)?.value).toBe("AUTH99");
    expect(built.applied[0]).toContain("copy DE38");
  });

  it("copies from the previous response under a matched When rule", () => {
    const rules = [
      makeRule({
        when: "match",
        sourceKind: "de",
        sourceDE: 39,
        operator: "equals",
        sourceValue: "00",
        action: "copy",
        targetDE: 39,
      }),
    ];
    const built = buildExchange(base, rules, "0420", makeResponse("0210", { 39: "00" }));
    expect(built.elements.find((e) => e.id === 39)?.value).toBe("00");
  });

  it("skips a copy rule when the source field is absent rather than writing empty", () => {
    const rules = [makeRule({ action: "copy", sourceDE: 38, targetDE: 38 })];
    const built = buildExchange(base, rules, "0420", makeResponse("0210", {}));
    expect(built.elements.find((e) => e.id === 38)).toBeUndefined();
  });

  it("still applies unconditional rules when there was no response at all", () => {
    // The on-timeout reversal path: no 0210 came back, but the reversal must
    // still be built and sent.
    const rules = [
      makeRule({ id: "a", targetDE: 39, value: "68" }),
      makeRule({
        id: "b",
        when: "match",
        sourceDE: 39,
        sourceValue: "00",
        targetDE: 4,
        value: "999",
      }),
    ];
    const built = buildExchange(base, rules, "0420", null);
    expect(built.elements.find((e) => e.id === 39)?.value).toBe("68");
    expect(built.elements.find((e) => e.id === 4)?.value).toBe("000000010000");
  });

  it("lets a rule rewrite the MTI without touching the elements", () => {
    const rules = [makeRule({ targetKind: "mti", value: "0421" })];
    const built = buildExchange(base, rules, "0420", makeResponse("0210", {}));
    expect(built.mti).toBe("0421");
    expect(built.elements).toEqual(base);
  });

  it("skips a non-matching When rule", () => {
    const rules = [
      makeRule({
        when: "match",
        sourceDE: 39,
        operator: "equals",
        sourceValue: "00",
        targetDE: 39,
        value: "XX",
      }),
    ];
    const built = buildExchange(base, rules, "0420", makeResponse("0210", { 39: "05" }));
    expect(built.elements.find((e) => e.id === 39)).toBeUndefined();
  });
});

describe("buildDe90", () => {
  it("packs the five original fields into 42 characters", () => {
    const de90 = buildDe90("0200", [
      { id: 11, value: "123456" },
      { id: 7, value: "0311120000" },
      { id: 32, value: "12345678901" },
      { id: 33, value: "10987654321" },
    ]);
    expect(de90).toHaveLength(42);
    expect(de90).toBe("0200" + "123456" + "0311120000" + "12345678901" + "10987654321");
  });

  it("zero-fills absent and short fields on the left", () => {
    const de90 = buildDe90("0200", [{ id: 11, value: "42" }]);
    expect(de90).toHaveLength(42);
    expect(de90.slice(0, 4)).toBe("0200");
    expect(de90.slice(4, 10)).toBe("000042");
    expect(de90.slice(10)).toBe("0".repeat(32));
  });

  it("keeps the least significant digits when a field is too long", () => {
    const de90 = buildDe90("0200", [{ id: 11, value: "98123456" }]);
    expect(de90.slice(4, 10)).toBe("123456");
  });

  it("strips non-numeric characters from numeric subfields", () => {
    const de90 = buildDe90("0200", [{ id: 7, value: "03-11 12:00:00" }]);
    expect(de90.slice(10, 20)).toBe("0311120000");
  });
});

describe("evaluateResponse", () => {
  const parse = (body: string) =>
    makeResponse(body.slice(0, 4), { 39: body.slice(20, 22) || undefined } as Record<number, string>);

  it("reports a body too short to parse as no-response", () => {
    const result = evaluateResponse("0210", parse, { expectedResponseMti: "0210" });
    expect(result.verdict).toBe("no-response");
    expect(result.parsed).toBeNull();
  });

  it("reports an empty body as no-response", () => {
    expect(evaluateResponse("", parse).verdict).toBe("no-response");
  });

  it("passes an approved response with the expected MTI", () => {
    const result = evaluateResponse("0210" + "0".repeat(16) + "00", parse, {
      expectedResponseMti: "0210",
    });
    expect(result.verdict).toBe("ok");
    expect(result.responseCode).toBe("00");
  });

  it("flags a response MTI that is not the expected one", () => {
    const result = evaluateResponse("0430" + "0".repeat(16) + "00", parse, {
      expectedResponseMti: "0210",
    });
    expect(result.verdict).toBe("mti-mismatch");
  });

  it("flags a non-approved response code as declined", () => {
    const result = evaluateResponse("0210" + "0".repeat(16) + "05", parse, {
      expectedResponseMti: "0210",
    });
    expect(result.verdict).toBe("declined");
    expect(result.responseCode).toBe("05");
  });

  it("honours a custom approved code", () => {
    const result = evaluateResponse("0210" + "0".repeat(16) + "05", parse, {
      expectedResponseMti: "0210",
      approvedCode: "05",
    });
    expect(result.verdict).toBe("ok");
  });

  it("skips the MTI check when no expectation is configured", () => {
    const result = evaluateResponse("9999" + "0".repeat(16) + "00", parse, {});
    expect(result.verdict).toBe("ok");
  });
});

describe("shouldRunReversal", () => {
  it("always runs on the always trigger", () => {
    for (const verdict of ["ok", "declined", "no-response", "mti-mismatch"] as const) {
      expect(shouldRunReversal("always", outcome({ verdict }))).toBe(true);
    }
  });

  it("never runs on the never trigger", () => {
    for (const verdict of ["ok", "declined", "no-response", "mti-mismatch"] as const) {
      expect(shouldRunReversal("never", outcome({ verdict }))).toBe(false);
    }
  });

  it("runs on-timeout only when the response never arrived", () => {
    expect(shouldRunReversal("on-timeout", outcome({ verdict: "no-response" }))).toBe(true);
    expect(shouldRunReversal("on-timeout", outcome({ verdict: "ok" }))).toBe(false);
    expect(shouldRunReversal("on-timeout", outcome({ verdict: "declined" }))).toBe(false);
  });

  it("runs on-decline only for a decline, not a protocol fault", () => {
    expect(shouldRunReversal("on-decline", outcome({ verdict: "declined" }))).toBe(true);
    expect(shouldRunReversal("on-decline", outcome({ verdict: "ok" }))).toBe(false);
    expect(shouldRunReversal("on-decline", outcome({ verdict: "mti-mismatch" }))).toBe(false);
  });
});

describe("reversalSkipReason", () => {
  it("names the response code when an on-decline trigger did not fire", () => {
    const reason = reversalSkipReason("on-decline", outcome({ verdict: "ok", responseCode: "00" }));
    expect(reason).toContain("00");
  });

  it("explains a never trigger", () => {
    expect(reversalSkipReason("never", outcome({}))).toContain("Never");
  });
});

describe("stripLengthHeader", () => {
  it("removes the 4-digit ASCII length header", () => {
    expect(stripLengthHeader("0024" + "0210abc")).toBe("0210abc");
  });

  it("leaves a body of 4 characters or fewer alone", () => {
    expect(stripLengthHeader("0210")).toBe("0210");
    expect(stripLengthHeader("")).toBe("");
  });
});

describe("reversal on the wire", () => {
  // Proves the pieces compose: a reversal built from a financial request must
  // survive generate → parse with the original's identifiers intact, which is
  // what makes it reversible by the host.
  it("echoes DE4/DE11/DE37 and carries a parseable DE90", () => {
    const financialRequest = [
      { id: 4, value: "000000012345" },
      { id: 7, value: "0311120000" },
      { id: 11, value: "000042" },
      { id: 32, value: "12345678901" },
      { id: 33, value: "10987654321" },
      { id: 37, value: "REF000000001" },
      { id: 41, value: "TERM0001" },
    ];

    const built = buildExchange(
      financialRequest,
      [],
      "0420",
      makeResponse("0210", { 39: "05" }),
    );
    const elements = [
      ...built.elements,
      { id: 90, value: buildDe90("0200", financialRequest) },
    ].sort((a, b) => a.id - b.id);

    const generated = generateMessage("0420", elements, "none", DATA_ELEMENTS);
    expect(generated.errors).toEqual([]);

    const parsed = parseMessage(generated.raw, "none", DATA_ELEMENTS);
    expect(parsed.errors).toEqual([]);
    expect(parsed.mti).toBe("0420");
    expect(parsed.dataElements[4]).toBe("000000012345");
    expect(parsed.dataElements[11]).toBe("000042");
    expect(parsed.dataElements[37]).toBe("REF000000001");

    const de90 = parsed.dataElements[90];
    expect(de90).toHaveLength(42);
    expect(de90.slice(0, 4)).toBe("0200");
    expect(de90.slice(4, 10)).toBe("000042");
    expect(de90.slice(10, 20)).toBe("0311120000");
  });
});
