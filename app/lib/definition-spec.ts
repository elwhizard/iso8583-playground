import { DATA_ELEMENTS, type DataElementDef, type TlvTagDef } from "#shared/utils/iso8583-definitions";

export interface CustomDefinitionFile {
  title: string;
  elements: Record<
    string,
    {
      name?: string;
      format?: DataElementDef["format"];
      lengthType?: DataElementDef["lengthType"];
      maxLength?: number;
      description?: string;
      tlv?: boolean;
      tlvTags?: Record<string, TlvTagDef>;
    }
  >;
}

export function mergeDefinitions(
  base: Record<number, DataElementDef>,
  custom: CustomDefinitionFile,
): Record<number, DataElementDef> {
  const merged = { ...base };

  for (const [key, overrides] of Object.entries(custom.elements)) {
    const id = Number(key);
    if (isNaN(id) || id < 1 || id > 128) continue;

    const existing = merged[id];
    if (existing) {
      merged[id] = {
        ...existing,
        ...(overrides.name !== undefined && { name: overrides.name }),
        ...(overrides.format !== undefined && { format: overrides.format }),
        ...(overrides.lengthType !== undefined && { lengthType: overrides.lengthType }),
        ...(overrides.maxLength !== undefined && { maxLength: overrides.maxLength }),
        ...(overrides.description !== undefined && { description: overrides.description }),
        ...(overrides.tlv !== undefined && { tlv: overrides.tlv }),
        ...(overrides.tlvTags !== undefined && { tlvTags: overrides.tlvTags }),
      };
    } else {
      if (
        overrides.name &&
        overrides.format &&
        overrides.lengthType &&
        overrides.maxLength !== undefined
      ) {
        merged[id] = {
          id,
          name: overrides.name,
          format: overrides.format,
          lengthType: overrides.lengthType,
          maxLength: overrides.maxLength,
          description: overrides.description ?? "",
          ...(overrides.tlv && { tlv: overrides.tlv }),
          ...(overrides.tlvTags && { tlvTags: overrides.tlvTags }),
        };
      }
    }
  }

  return merged;
}

const validFormats = ["n", "an", "ans", "b", "z"] as const;
const validLengthTypes = ["fixed", "llvar", "lllvar"] as const;

export function validateCustomDefinition(
  data: unknown,
):
  | { valid: true; parsed: CustomDefinitionFile }
  | { valid: false; error: string } {
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return { valid: false, error: "Root must be a JSON object" };
  }

  const obj = data as Record<string, unknown>;

  if (typeof obj.title !== "string" || obj.title.trim() === "") {
    return { valid: false, error: "Missing or invalid 'title' field" };
  }

  if (
    typeof obj.elements !== "object" ||
    obj.elements === null ||
    Array.isArray(obj.elements)
  ) {
    return { valid: false, error: "Missing or invalid 'elements' object" };
  }

  const elements = obj.elements as Record<string, unknown>;

  for (const [key, val] of Object.entries(elements)) {
    const id = Number(key);
    if (isNaN(id) || id < 1 || id > 128) {
      return { valid: false, error: `Invalid element ID "${key}" — must be 1-128` };
    }
    if (typeof val !== "object" || val === null) {
      return { valid: false, error: `Element ${key} must be an object` };
    }
    const el = val as Record<string, unknown>;
    if (el.format !== undefined && !validFormats.includes(el.format as (typeof validFormats)[number])) {
      return {
        valid: false,
        error: `Element ${key}: invalid format "${el.format}" — must be one of ${validFormats.join(", ")}`,
      };
    }
    if (
      el.lengthType !== undefined &&
      !validLengthTypes.includes(el.lengthType as (typeof validLengthTypes)[number])
    ) {
      return {
        valid: false,
        error: `Element ${key}: invalid lengthType "${el.lengthType}" — must be one of ${validLengthTypes.join(", ")}`,
      };
    }
    if (el.maxLength !== undefined && (typeof el.maxLength !== "number" || el.maxLength < 1)) {
      return { valid: false, error: `Element ${key}: maxLength must be a positive number` };
    }
  }

  return {
    valid: true,
    parsed: {
      title: obj.title as string,
      elements: elements as CustomDefinitionFile["elements"],
    },
  };
}

export { DATA_ELEMENTS };
export type { DataElementDef, TlvTagDef };
