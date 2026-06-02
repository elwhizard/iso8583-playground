import { describe, it, expect } from "vitest";
import {
  validateCustomDefinition,
  mergeDefinitions,
  type CustomDefinitionFile,
} from "./definition-spec";
import { DATA_ELEMENTS } from "#shared/utils/iso8583-definitions";

describe("validateCustomDefinition", () => {
  it("accepts a valid definition", () => {
    const input = {
      title: "My Custom Spec",
      elements: {
        "3": { name: "Custom Processing Code", description: "Override" },
      },
    };
    const result = validateCustomDefinition(input);
    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.parsed.title).toBe("My Custom Spec");
    }
  });

  it("rejects non-object root", () => {
    const result = validateCustomDefinition("string");
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("JSON object");
  });

  it("rejects null", () => {
    const result = validateCustomDefinition(null);
    expect(result.valid).toBe(false);
  });

  it("rejects array", () => {
    const result = validateCustomDefinition([]);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("JSON object");
  });

  it("rejects missing title", () => {
    const result = validateCustomDefinition({ elements: {} });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("title");
  });

  it("rejects empty title", () => {
    const result = validateCustomDefinition({ title: "   ", elements: {} });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("title");
  });

  it("rejects missing elements", () => {
    const result = validateCustomDefinition({ title: "Test" });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("elements");
  });

  it("rejects elements as array", () => {
    const result = validateCustomDefinition({ title: "Test", elements: [] });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("elements");
  });

  it("rejects element ID outside 1-128 range", () => {
    const result = validateCustomDefinition({
      title: "Test",
      elements: { "0": { name: "Bad" } },
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("1-128");
  });

  it("rejects element ID above 128", () => {
    const result = validateCustomDefinition({
      title: "Test",
      elements: { "129": { name: "Bad" } },
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("1-128");
  });

  it("rejects invalid format value", () => {
    const result = validateCustomDefinition({
      title: "Test",
      elements: { "3": { format: "invalid" } },
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("format");
  });

  it("accepts valid format values", () => {
    for (const fmt of ["n", "an", "ans", "b", "z"]) {
      const result = validateCustomDefinition({
        title: "Test",
        elements: { "3": { format: fmt } },
      });
      expect(result.valid).toBe(true);
    }
  });

  it("rejects invalid lengthType", () => {
    const result = validateCustomDefinition({
      title: "Test",
      elements: { "3": { lengthType: "llllvar" } },
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("lengthType");
  });

  it("rejects non-positive maxLength", () => {
    const result = validateCustomDefinition({
      title: "Test",
      elements: { "3": { maxLength: 0 } },
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("maxLength");
  });

  it("rejects non-numeric maxLength", () => {
    const result = validateCustomDefinition({
      title: "Test",
      elements: { "3": { maxLength: "ten" } },
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("maxLength");
  });

  it("rejects non-object element value", () => {
    const result = validateCustomDefinition({
      title: "Test",
      elements: { "3": "not an object" },
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.error).toContain("must be an object");
  });
});

describe("mergeDefinitions", () => {
  it("partially overrides an existing element", () => {
    const custom: CustomDefinitionFile = {
      title: "Override",
      elements: {
        "3": { name: "Custom Processing Code", description: "Custom desc" },
      },
    };

    const merged = mergeDefinitions(DATA_ELEMENTS, custom);

    expect(merged[3].name).toBe("Custom Processing Code");
    expect(merged[3].description).toBe("Custom desc");
    expect(merged[3].format).toBe("n");
    expect(merged[3].lengthType).toBe("fixed");
    expect(merged[3].maxLength).toBe(6);
  });

  it("adds a new element with all required fields", () => {
    const custom: CustomDefinitionFile = {
      title: "New Element",
      elements: {
        "112": {
          name: "Custom Field",
          format: "ans",
          lengthType: "lllvar",
          maxLength: 999,
          description: "My custom field",
        },
      },
    };

    const merged = mergeDefinitions(DATA_ELEMENTS, custom);

    expect(merged[112]).toBeDefined();
    expect(merged[112].name).toBe("Custom Field");
    expect(merged[112].format).toBe("ans");
    expect(merged[112].id).toBe(112);
  });

  it("skips new element missing required fields", () => {
    const custom: CustomDefinitionFile = {
      title: "Incomplete",
      elements: {
        "112": {
          name: "Custom Field",
        },
      },
    };

    const merged = mergeDefinitions(DATA_ELEMENTS, custom);
    expect(merged[112]).toBeUndefined();
  });

  it("overrides format, lengthType, maxLength, description on existing element", () => {
    const custom: CustomDefinitionFile = {
      title: "Override",
      elements: {
        "3": {
          name: "Cust PC",
          format: "an",
          lengthType: "llvar",
          maxLength: 20,
          description: "Overridden",
        },
      },
    };
    const merged = mergeDefinitions(DATA_ELEMENTS, custom);
    expect(merged[3].format).toBe("an");
    expect(merged[3].lengthType).toBe("llvar");
    expect(merged[3].maxLength).toBe(20);
    expect(merged[3].description).toBe("Overridden");
  });

  it("overrides tlv and tlvTags on existing element", () => {
    const custom: CustomDefinitionFile = {
      title: "Tlv Override",
      elements: {
        "55": {
          tlv: true,
          tlvTags: { "9F02": { name: "Amount", type: "n", length: 6 } },
        },
      },
    };
    const merged = mergeDefinitions(DATA_ELEMENTS, custom);
    expect(merged[55].tlv).toBe(true);
    expect(merged[55].tlvTags!["9F02"]).toEqual({ name: "Amount", type: "n", length: 6 });
  });

  it("creates new element with tlv and tlvTags", () => {
    const custom: CustomDefinitionFile = {
      title: "New Tlv",
      elements: {
        "112": {
          name: "TLV Field",
          format: "ans",
          lengthType: "lllvar",
          maxLength: 999,
          tlv: true,
          tlvTags: { "F1": { name: "Tag1", type: "an", length: 10 } },
        },
      },
    };
    const merged = mergeDefinitions(DATA_ELEMENTS, custom);
    expect(merged[112].tlv).toBe(true);
    expect(merged[112].tlvTags!["F1"].name).toBe("Tag1");
  });

  it("does not modify the original base definitions", () => {
    const originalName = DATA_ELEMENTS[3].name;

    const custom: CustomDefinitionFile = {
      title: "Override",
      elements: { "3": { name: "Changed Name" } },
    };

    mergeDefinitions(DATA_ELEMENTS, custom);

    expect(DATA_ELEMENTS[3].name).toBe(originalName);
  });

  it("ignores element IDs outside 1-128", () => {
    const custom: CustomDefinitionFile = {
      title: "Out of range",
      elements: {
        "0": { name: "Bad", format: "n", lengthType: "fixed", maxLength: 4 },
        "200": { name: "Bad2", format: "n", lengthType: "fixed", maxLength: 4 },
      },
    };

    const merged = mergeDefinitions(DATA_ELEMENTS, custom);
    expect(merged[0]).toBeUndefined();
    expect(merged[200]).toBeUndefined();
  });

  it("preserves all base elements not overridden", () => {
    const custom: CustomDefinitionFile = {
      title: "One Override",
      elements: { "3": { description: "New desc" } },
    };

    const merged = mergeDefinitions(DATA_ELEMENTS, custom);

    for (const [id, def] of Object.entries(DATA_ELEMENTS)) {
      const numId = Number(id);
      if (numId !== 3) {
        expect(merged[numId]).toEqual(def);
      }
    }
  });
});
