import { describe, it, expect } from "vitest";
import {
  encodeTlv,
  padTlvValue,
  parseTlv,
  buildBitmap,
  hexToBinary,
  parseBitmap,
  generateMessage,
  parseMessage,
} from "./iso8583";
import type { TlvEntry } from "./iso8583";
import type { TlvTagDef, DataElementDef } from "./iso8583-definitions";
import { DATA_ELEMENTS } from "./iso8583-definitions";

describe("encodeTlv", () => {
  it("encodes a single entry", () => {
    const entries: TlvEntry[] = [{ tag: "001", value: "ABC" }];
    expect(encodeTlv(entries)).toBe("001003ABC");
  });

  it("pads short tags with leading zeros", () => {
    const entries: TlvEntry[] = [{ tag: "1", value: "X" }];
    expect(encodeTlv(entries)).toBe("001001X");
  });

  it("pads numeric values with leading zeros when tagDef type is n", () => {
    const tagDefs: Record<string, TlvTagDef> = {
      "001": { name: "Amount", type: "n", length: 6 },
    };
    const entries: TlvEntry[] = [{ tag: "001", value: "42" }];
    expect(encodeTlv(entries, tagDefs)).toBe("001006000042");
  });

  it("pads alphanumeric values with trailing spaces when tagDef type is an", () => {
    const tagDefs: Record<string, TlvTagDef> = {
      "002": { name: "Name", type: "an", length: 8 },
    };
    const entries: TlvEntry[] = [{ tag: "002", value: "Hi" }];
    const result = encodeTlv(entries, tagDefs);
    expect(result).toBe("002008Hi      ");
  });

  it("concatenates multiple entries", () => {
    const entries: TlvEntry[] = [
      { tag: "001", value: "A" },
      { tag: "002", value: "BC" },
    ];
    expect(encodeTlv(entries)).toBe("001001A002002BC");
  });

  it("returns empty string for no entries", () => {
    expect(encodeTlv([])).toBe("");
  });
});

describe("parseTlv", () => {
  it("parses a well-formed TLV string", () => {
    const { entries, errors } = parseTlv("001003ABC002002XY");
    expect(errors).toHaveLength(0);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ tag: "001", length: 3, value: "ABC" });
    expect(entries[1]).toMatchObject({ tag: "002", length: 2, value: "XY" });
  });

  it("reports error on incomplete header", () => {
    const { errors } = parseTlv("00100");
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("incomplete tag/length header");
  });

  it("reports error on invalid length value", () => {
    const { errors } = parseTlv("001ABCXYZ");
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("invalid length");
  });

  it("handles truncated value gracefully", () => {
    const { entries, errors } = parseTlv("001010ABC");
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("only 3 chars remain");
    expect(entries).toHaveLength(1);
    expect(entries[0].value).toBe("ABC");
  });

  it("attaches tagDef when provided", () => {
    const tagDefs: Record<string, TlvTagDef> = {
      "001": { name: "Amount", type: "n", length: 3 },
    };
    const { entries } = parseTlv("001003123", tagDefs);
    expect(entries[0].tagDef).toEqual(tagDefs["001"]);
  });

  it("returns empty for empty input", () => {
    const { entries, errors } = parseTlv("");
    expect(entries).toHaveLength(0);
    expect(errors).toHaveLength(0);
  });

  it("round-trips with encodeTlv", () => {
    const original: TlvEntry[] = [
      { tag: "010", value: "Hello" },
      { tag: "020", value: "World" },
    ];
    const encoded = encodeTlv(original);
    const { entries, errors } = parseTlv(encoded);
    expect(errors).toHaveLength(0);
    expect(entries).toHaveLength(2);
    expect(entries[0].value).toBe("Hello");
    expect(entries[1].value).toBe("World");
  });
});

describe("buildBitmap", () => {
  it("builds primary bitmap for elements 2-64", () => {
    const bitmap = buildBitmap([2, 3]);
    expect(bitmap).toHaveLength(16);
    const binary = hexToBinary(bitmap);
    expect(binary[1]).toBe("1"); // bit 2
    expect(binary[2]).toBe("1"); // bit 3
  });

  it("sets bit 1 and extends to 32 hex chars for elements > 64", () => {
    const bitmap = buildBitmap([2, 70]);
    expect(bitmap).toHaveLength(32);
    const binary = hexToBinary(bitmap);
    expect(binary[0]).toBe("1"); // bit 1 = secondary bitmap indicator
    expect(binary[1]).toBe("1"); // bit 2
    expect(binary[69]).toBe("1"); // bit 70
  });

  it("handles empty element list", () => {
    const bitmap = buildBitmap([]);
    expect(bitmap).toHaveLength(16);
    expect(hexToBinary(bitmap)).toMatch(/^0+$/);
  });

  it("handles boundary element 64", () => {
    const bitmap = buildBitmap([64]);
    expect(bitmap).toHaveLength(16);
    const binary = hexToBinary(bitmap);
    expect(binary[63]).toBe("1");
  });

  it("handles boundary element 65 (forces secondary bitmap)", () => {
    const bitmap = buildBitmap([65]);
    expect(bitmap).toHaveLength(32);
    const binary = hexToBinary(bitmap);
    expect(binary[0]).toBe("1"); // secondary bitmap indicator
    expect(binary[64]).toBe("1"); // bit 65
  });
});

describe("hexToBinary", () => {
  it("converts single hex digit", () => {
    expect(hexToBinary("F")).toBe("1111");
    expect(hexToBinary("0")).toBe("0000");
    expect(hexToBinary("A")).toBe("1010");
  });

  it("converts multi-char hex", () => {
    expect(hexToBinary("A5")).toBe("10100101");
  });

  it("converts all zeros", () => {
    expect(hexToBinary("0000")).toBe("0000000000000000");
  });
});

describe("parseBitmap", () => {
  it("returns active element IDs from primary bitmap", () => {
    const bitmap = buildBitmap([3, 11, 49]);
    const parsed = parseBitmap(bitmap);
    expect(parsed).toContain(3);
    expect(parsed).toContain(11);
    expect(parsed).toContain(49);
  });

  it("excludes bit 1 from secondary bitmap as it is the indicator", () => {
    const bitmap = buildBitmap([2, 70]);
    const parsed = parseBitmap(bitmap);
    expect(parsed).not.toContain(1);
    expect(parsed).toContain(2);
    expect(parsed).toContain(70);
  });

  it("round-trips with buildBitmap for elements <= 64", () => {
    const original = [2, 3, 4, 11, 39, 41, 49];
    const bitmap = buildBitmap(original);
    const parsed = parseBitmap(bitmap);
    expect(parsed.sort((a, b) => a - b)).toEqual(original.sort((a, b) => a - b));
  });

  it("round-trips with buildBitmap for elements spanning both bitmaps", () => {
    const original = [2, 3, 39, 70, 90];
    const bitmap = buildBitmap(original);
    const parsed = parseBitmap(bitmap);
    expect(parsed.sort((a, b) => a - b)).toEqual(original.sort((a, b) => a - b));
  });
});

describe("generateMessage", () => {
  it("generates a basic message with fixed-length fields", () => {
    const elements = [
      { id: 3, value: "000000" },
      { id: 39, value: "00" },
    ];
    const result = generateMessage("0200", elements);
    expect(result.errors).toHaveLength(0);
    expect(result.raw.substring(0, 4)).toBe("0200");
    expect(result.bitmap).toHaveLength(16);
  });

  it("rejects non-digit MTI", () => {
    const result = generateMessage("ABCD", []);
    expect(result.errors).toContain("MTI must be exactly 4 digits");
  });

  it("rejects MTI with wrong length", () => {
    const result = generateMessage("020", []);
    expect(result.errors).toContain("MTI must be exactly 4 digits");
  });

  it("encodes LLVAR fields with 2-digit length prefix", () => {
    const elements = [{ id: 2, value: "4111111111111111" }];
    const result = generateMessage("0200", elements);
    const dataStart = 4 + result.bitmap.length;
    expect(result.raw.substring(dataStart, dataStart + 2)).toBe("16");
    expect(result.raw.substring(dataStart + 2, dataStart + 18)).toBe("4111111111111111");
  });

  it("encodes LLLVAR fields with 3-digit length prefix", () => {
    const elements = [{ id: 48, value: "TestData" }];
    const result = generateMessage("0200", elements);
    const dataStart = 4 + result.bitmap.length;
    expect(result.raw.substring(dataStart, dataStart + 3)).toBe("008");
  });

  it("pads fixed numeric fields with leading zeros", () => {
    const elements = [{ id: 3, value: "1" }];
    const result = generateMessage("0200", elements);
    const dataStart = 4 + result.bitmap.length;
    expect(result.raw.substring(dataStart, dataStart + 6)).toBe("000001");
  });

  it("pads fixed alphanumeric fields with trailing spaces", () => {
    const elements = [{ id: 41, value: "TERM1" }];
    const result = generateMessage("0200", elements);
    const dataStart = 4 + result.bitmap.length;
    expect(result.raw.substring(dataStart, dataStart + 8)).toBe("TERM1   ");
  });

  it("warns when value exceeds maxLength", () => {
    const elements = [{ id: 39, value: "ABC" }]; // max 2
    const result = generateMessage("0200", elements);
    expect(result.errors.some((e) => e.includes("exceeds max"))).toBe(true);
  });

  it("warns for unknown data element", () => {
    const elements = [{ id: 999, value: "test" }];
    const result = generateMessage("0200", elements);
    expect(result.errors.some((e) => e.includes("Unknown data element"))).toBe(true);
  });

  it("prepends 4-digit length header when messageLengthType is '4'", () => {
    const elements = [{ id: 3, value: "000000" }];
    const result = generateMessage("0200", elements, "4");
    const bodyLength = result.raw.length - 4;
    expect(result.raw.substring(0, 4)).toBe(bodyLength.toString().padStart(4, "0"));
  });

  it("generates message with no elements", () => {
    const result = generateMessage("0200", []);
    expect(result.errors).toHaveLength(0);
    expect(result.raw).toBe("0200" + result.bitmap);
  });

  it("handles unknown lengthType via default passthrough", () => {
    const unknownDef = { ...DATA_ELEMENTS[3], lengthType: "unknown" as DataElementDef["lengthType"] };
    const result = generateMessage("0200", [{ id: 3, value: "test" }], "none", { 3: unknownDef });
    expect(result.errors).toHaveLength(0);
  });

  it("sorts elements by ID in output", () => {
    const elements = [
      { id: 39, value: "00" },
      { id: 3, value: "000000" },
    ];
    const result = generateMessage("0200", elements);
    expect(result.errors).toHaveLength(0);
    const dataStart = 4 + result.bitmap.length;
    // DE3 (fixed 6) should come before DE39 (fixed 2)
    expect(result.raw.substring(dataStart, dataStart + 6)).toBe("000000");
    expect(result.raw.substring(dataStart + 6, dataStart + 8)).toBe("00");
  });
});

describe("parseMessage", () => {
  it("round-trips with generateMessage for fixed fields", () => {
    const originalElements = [
      { id: 3, value: "000000" },
      { id: 11, value: "000001" },
      { id: 39, value: "00" },
      { id: 41, value: "TERM0001" },
    ];
    const generated = generateMessage("0200", originalElements);
    const parsed = parseMessage(generated.raw);
    expect(parsed.mti).toBe("0200");
    expect(parsed.dataElements[3]).toBe("000000");
    expect(parsed.dataElements[11]).toBe("000001");
    expect(parsed.dataElements[39]).toBe("00");
    expect(parsed.dataElements[41]).toBe("TERM0001");
  });

  it("round-trips with LLVAR fields", () => {
    const elements = [
      { id: 2, value: "4111111111111111" },
      { id: 3, value: "000000" },
    ];
    const generated = generateMessage("0200", elements);
    const parsed = parseMessage(generated.raw);
    expect(parsed.dataElements[2]).toBe("4111111111111111");
    expect(parsed.dataElements[3]).toBe("000000");
  });

  it("round-trips with LLLVAR fields", () => {
    const elements = [
      { id: 3, value: "000000" },
      { id: 48, value: "SomePrivateData" },
    ];
    const generated = generateMessage("0200", elements);
    const parsed = parseMessage(generated.raw);
    expect(parsed.dataElements[48]).toBe("SomePrivateData");
  });

  it("round-trips with message length prefix", () => {
    const elements = [{ id: 3, value: "000000" }];
    const generated = generateMessage("0200", elements, "4");
    const parsed = parseMessage(generated.raw, "4");
    expect(parsed.mti).toBe("0200");
    expect(parsed.dataElements[3]).toBe("000000");
    expect(parsed.messageLength).toBeDefined();
  });

  it("returns error for message too short for MTI", () => {
    const parsed = parseMessage("02");
    expect(parsed.errors.some((e) => e.includes("too short to contain MTI"))).toBe(true);
  });

  it("returns error for message too short for bitmap", () => {
    const parsed = parseMessage("0200ABCD");
    expect(parsed.errors.some((e) => e.includes("too short to contain primary bitmap"))).toBe(true);
  });

  it("detects and parses secondary bitmap", () => {
    const generated = generateMessage("0800", [{ id: 70, value: "301" }]);
    const parsed = parseMessage(generated.raw);
    expect(parsed.bitmap).toHaveLength(32);
    expect(parsed.dataElements[70]).toBe("301");
  });

  it("reports unparsed characters", () => {
    const generated = generateMessage("0200", [{ id: 3, value: "000000" }]);
    const parsed = parseMessage(generated.raw + "EXTRA");
    expect(parsed.errors.some((e) => e.includes("unparsed characters"))).toBe(true);
  });

  it("returns error for too-short length prefix", () => {
    const parsed = parseMessage("02", "4");
    expect(parsed.errors.some((e) => e.includes("length prefix"))).toBe(true);
  });

  it("stops parsing on unknown data element", () => {
    const customDefs = {
      3: DATA_ELEMENTS[3],
    };
    // Build a message with DE3 and DE11, but only provide def for DE3
    const generated = generateMessage("0200", [
      { id: 3, value: "000000" },
      { id: 11, value: "000001" },
    ]);
    const parsed = parseMessage(generated.raw, "none", customDefs);
    expect(parsed.dataElements[3]).toBe("000000");
    expect(parsed.errors.some((e) => e.includes("No definition found"))).toBe(true);
  });

  it("returns error for non-numeric length prefix", () => {
    const parsed = parseMessage("ABCD0200ABCDEFGHIJKLMNOP", "4");
    expect(parsed.errors.some((e) => e.includes("Invalid message length prefix"))).toBe(true);
  });

  it("warns when length prefix mismatches body length", () => {
    const generated = generateMessage("0200", [{ id: 3, value: "000000" }], "4");
    // Append extra chars to create a mismatch
    const parsed = parseMessage(generated.raw + "EXTRA", "4");
    expect(parsed.errors.some((e) => e.includes("Length prefix indicates"))).toBe(true);
  });

  it("reports error for invalid LLVAR length", () => {
    // Build a message with DE2 (LLVAR), then corrupt the length prefix
    const generated = generateMessage("0200", [{ id: 2, value: "411111" }]);
    // Replace the LLVAR length (dataStart + 2 chars) with "XX"
    const dataStart = 4 + generated.bitmap.length;
    const corrupted = generated.raw.substring(0, dataStart) + "XX" + generated.raw.substring(dataStart + 2);
    const parsed = parseMessage(corrupted);
    expect(parsed.errors.some((e) => e.includes("Invalid LLVAR length"))).toBe(true);
  });

  it("reports error for invalid LLLVAR length", () => {
    // Build a message with DE48 (LLLVAR), then corrupt the length prefix
    const generated = generateMessage("0200", [{ id: 48, value: "TestData" }]);
    const dataStart = 4 + generated.bitmap.length;
    const corrupted = generated.raw.substring(0, dataStart) + "XYZ" + generated.raw.substring(dataStart + 3);
    const parsed = parseMessage(corrupted);
    expect(parsed.errors.some((e) => e.includes("Invalid LLLVAR length"))).toBe(true);
  });

  it("reports error when secondary bitmap indicated but missing", () => {
    // Create a message with a DE > 64, then strip the secondary bitmap
    const generated = generateMessage("0800", [{ id: 70, value: "301" }]);
    const stripped = generated.raw.substring(0, 4 + 16); // MTI + primary bitmap only
    const parsed = parseMessage(stripped);
    expect(parsed.errors.some((e) => e.includes("Secondary bitmap indicated"))).toBe(true);
  });

  it("returns empty mti and bitmap for message shorter than prefixLen", () => {
    const parsed = parseMessage("ab", "4");
    expect(parsed.mti).toBe("");
    expect(parsed.bitmap).toBe("");
    expect(parsed.errors.some((e) => e.includes("length prefix"))).toBe(true);
  });

  it("parses empty string without crashing", () => {
    const parsed = parseMessage("");
    expect(parsed.mti).toBe("");
    expect(parsed.errors.length).toBeGreaterThan(0);
  });

  it("round-trips a full 13-element message", () => {
    const elements = [
      { id: 2, value: "4111111111111111" },
      { id: 3, value: "000000" },
      { id: 4, value: "000000001000" },
      { id: 11, value: "000001" },
      { id: 12, value: "120000" },
      { id: 13, value: "0101" },
      { id: 14, value: "2512" },
      { id: 22, value: "051" },
      { id: 23, value: "001" },
      { id: 25, value: "00" },
      { id: 26, value: "12" },
      { id: 39, value: "00" },
      { id: 41, value: "TERM0001" },
    ];
    const generated = generateMessage("0200", elements);
    expect(generated.errors).toHaveLength(0);
    const parsed = parseMessage(generated.raw);
    expect(parsed.mti).toBe("0200");
    for (const el of elements) {
      expect(parsed.dataElements[el.id]).toBe(
        DATA_ELEMENTS[el.id].lengthType === "fixed" && DATA_ELEMENTS[el.id].format === "n"
          ? el.value.padStart(DATA_ELEMENTS[el.id].maxLength, "0")
          : DATA_ELEMENTS[el.id].lengthType === "fixed" && DATA_ELEMENTS[el.id].format !== "n"
          ? el.value.padEnd(DATA_ELEMENTS[el.id].maxLength, " ")
          : el.value
      );
    }
  });
});

describe("TLV per-tag editing", () => {
  const tags: Record<string, TlvTagDef> = {
    "017": { name: "A", type: "an", length: 20 },
    "059": { name: "B", type: "an", length: 20 },
    "078": { name: "C", type: "n", length: 3 },
    "160": { name: "Channel Code", type: "an", length: 3 },
  };
  const raw = "01702000000000000000012345059020            8765432107800399911300201160003WEB";

  it("round-trips and replaces a tag value", () => {
    const { entries, errors } = parseTlv(raw, tags);
    expect(errors).toEqual([]);
    expect(encodeTlv(entries)).toBe(raw);
    const edited = entries.map((e) => (e.tag === "160" ? { ...e, value: "ABC" } : e));
    expect(encodeTlv(edited)).toBe(raw.replace("WEB", "ABC"));
  });

  it("does not pad while typing, pads on blur", () => {
    const { entries } = parseTlv(raw, tags);
    const typed = entries.map((e) => (e.tag === "059" ? { ...e, value: "123" } : e));
    expect(parseTlv(encodeTlv(typed), tags).entries[1]!.length).toBe(3);
    expect(padTlvValue("123", tags["059"])).toHaveLength(20);
    expect(padTlvValue("7", tags["078"])).toBe("007");
    expect(padTlvValue("ABCDE", tags["160"])).toBe("ABCDE");
  });
});
