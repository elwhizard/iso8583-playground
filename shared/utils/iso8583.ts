import { DATA_ELEMENTS, type DataElementDef, type TlvTagDef } from "./iso8583-definitions";

export interface TlvEntry {
  tag: string;
  value: string;
}

export interface ParsedTlv {
  tag: string;
  length: number;
  value: string;
  tagDef?: TlvTagDef;
}

/**
 * Encode TLV entries into a single string: TAG(3) + LENGTH(3) + VALUE for each.
 * Pads numeric values with leading zeros and alphanumeric with trailing spaces.
 */
export function encodeTlv(entries: TlvEntry[], tagDefs?: Record<string, TlvTagDef>): string {
  let result = "";
  for (const entry of entries) {
    const tag = entry.tag.padStart(3, "0");
    const value = padTlvValue(entry.value, tagDefs?.[tag]);
    const length = value.length.toString().padStart(3, "0");
    result += tag + length + value;
  }
  return result;
}

/** Pad a TLV value to its tag definition length (n: left '0', an: right ' '). Never truncates. */
export function padTlvValue(value: string, def?: TlvTagDef): string {
  if (!def) return value;
  return def.type === "n" ? value.padStart(def.length, "0") : value.padEnd(def.length, " ");
}

/**
 * Parse a TLV-encoded string into individual tag entries.
 * Format: TAG(3 digits) + LENGTH(3 digits) + VALUE(LENGTH chars), repeating.
 */
export function parseTlv(data: string, tagDefs?: Record<string, TlvTagDef>): { entries: ParsedTlv[]; errors: string[] } {
  const entries: ParsedTlv[] = [];
  const errors: string[] = [];
  let pos = 0;

  while (pos < data.length) {
    if (pos + 6 > data.length) {
      errors.push(`TLV: incomplete tag/length header at position ${pos}`);
      break;
    }

    const tag = data.substring(pos, pos + 3);
    const lengthStr = data.substring(pos + 3, pos + 6);
    const length = parseInt(lengthStr, 10);
    pos += 6;

    if (isNaN(length)) {
      errors.push(`TLV: invalid length '${lengthStr}' for tag ${tag}`);
      break;
    }

    if (pos + length > data.length) {
      errors.push(`TLV: tag ${tag} declares length ${length} but only ${data.length - pos} chars remain`);
      const value = data.substring(pos);
      entries.push({ tag, length, value, tagDef: tagDefs?.[tag] });
      break;
    }

    const value = data.substring(pos, pos + length);
    entries.push({ tag, length, value, tagDef: tagDefs?.[tag] });
    pos += length;
  }

  return { entries, errors };
}

export type MessageLengthType = "none" | "4";

export interface ParsedMessage {
  mti: string;
  bitmap: string;
  bitmapBinary: string;
  dataElements: Record<number, string>;
  raw: string;
  errors: string[];
  messageLength?: number;
}

export interface DataElementEntry {
  id: number;
  value: string;
}

/**
 * Build bitmap hex string from a list of active data element IDs.
 */
export function buildBitmap(activeElements: number[]): string {
  const sorted = [...activeElements].sort((a, b) => a - b);
  const needsSecondary = sorted.some((id) => id > 64);
  const bitmapSize = needsSecondary ? 128 : 64;
  const bits = new Array(bitmapSize).fill(0);

  if (needsSecondary) {
    bits[0] = 1; // bit 1 indicates secondary bitmap present
  }

  for (const id of sorted) {
    if (id >= 1 && id <= bitmapSize) {
      bits[id - 1] = 1;
    }
  }

  let hex = "";
  for (let i = 0; i < bitmapSize; i += 4) {
    const nibble = bits[i] * 8 + bits[i + 1] * 4 + bits[i + 2] * 2 + bits[i + 3];
    hex += nibble.toString(16).toUpperCase();
  }

  return hex;
}

/**
 * Convert a hex bitmap to binary string representation.
 */
export function hexToBinary(hex: string): string {
  return hex
    .split("")
    .map((c) => parseInt(c, 16).toString(2).padStart(4, "0"))
    .join("");
}

/**
 * Parse a bitmap hex string and return active data element IDs.
 */
export function parseBitmap(bitmapHex: string): number[] {
  const binary = hexToBinary(bitmapHex);
  const elements: number[] = [];

  for (let i = 0; i < binary.length; i++) {
    if (binary[i] === "1") {
      const elementId = i + 1;
      if (elementId !== 1 || bitmapHex.length <= 16) {
        // Skip bit 1 if it's just the secondary bitmap indicator
        if (elementId === 1 && bitmapHex.length > 16) continue;
        elements.push(elementId);
      }
    }
  }

  return elements;
}

/**
 * Encode a data element value with its length prefix (for variable-length fields).
 */
function encodeDataElement(def: DataElementDef, value: string): string {
  switch (def.lengthType) {
    case "fixed":
      if (def.format === "n") {
        return value.padStart(def.maxLength, "0");
      }
      return value.padEnd(def.maxLength, " ");
    case "llvar": {
      const len = value.length.toString().padStart(2, "0");
      return len + value;
    }
    case "lllvar": {
      const len = value.length.toString().padStart(3, "0");
      return len + value;
    }
    default:
      return value;
  }
}

/**
 * Generate a raw ISO 8583 message from MTI and data elements.
 */
export function generateMessage(
  mti: string,
  elements: DataElementEntry[],
  messageLengthType: MessageLengthType = "none",
  definitions: Record<number, DataElementDef> = DATA_ELEMENTS
): { raw: string; bitmap: string; bitmapBinary: string; errors: string[] } {
  const errors: string[] = [];

  if (!/^\d{4}$/.test(mti)) {
    errors.push("MTI must be exactly 4 digits");
  }

  const activeIds = elements.map((e) => e.id);
  const bitmap = buildBitmap(activeIds);
  const bitmapBinary = hexToBinary(bitmap);

  let dataStr = "";
  const sortedElements = [...elements].sort((a, b) => a.id - b.id);

  for (const el of sortedElements) {
    const def = definitions[el.id];
    if (!def) {
      errors.push(`DE${el.id}: Unknown data element, included as-is`);
      dataStr += el.value;
      continue;
    }

    if (el.value.length > def.maxLength) {
      errors.push(
        `DE${el.id}: Value length ${el.value.length} exceeds max ${def.maxLength}`
      );
    }

    dataStr += encodeDataElement(def, el.value);
  }

  const body = mti + bitmap + dataStr;
  let raw = body;

  if (messageLengthType !== "none") {
    const prefixLen = 4;
    const lengthPrefix = body.length.toString().padStart(prefixLen, "0");
    raw = lengthPrefix + body;
  }

  return { raw, bitmap, bitmapBinary, errors };
}

/**
 * Parse a raw ISO 8583 message string.
 */
export function parseMessage(
  raw: string,
  messageLengthType: MessageLengthType = "none",
  definitions: Record<number, DataElementDef> = DATA_ELEMENTS
): ParsedMessage {
  const errors: string[] = [];
  const dataElements: Record<number, string> = {};
  let pos = 0;
  let messageLength: number | undefined;

  // Parse message length prefix if present
  if (messageLengthType !== "none") {
    const prefixLen = 4;
    if (raw.length < prefixLen) {
      return {
        mti: "",
        bitmap: "",
        bitmapBinary: "",
        dataElements: {},
        raw,
        errors: [
          `Message too short to contain ${prefixLen}-digit length prefix`,
        ],
      };
    }
    const lengthStr = raw.substring(0, prefixLen);
    messageLength = parseInt(lengthStr, 10);
    if (isNaN(messageLength)) {
      errors.push(`Invalid message length prefix '${lengthStr}'`);
    } else {
      const actualBodyLength = raw.length - prefixLen;
      if (messageLength !== actualBodyLength) {
        errors.push(
          `Length prefix indicates ${messageLength} chars but body is ${actualBodyLength} chars`
        );
      }
    }
    pos = prefixLen;
  }

  // MTI: first 4 characters
  if (raw.length < pos + 4) {
    return {
      mti: "",
      bitmap: "",
      bitmapBinary: "",
      dataElements: {},
      raw,
      errors: ["Message too short to contain MTI"],
      messageLength,
    };
  }

  const mti = raw.substring(pos, pos + 4);
  pos += 4;

  // Primary bitmap: next 16 hex characters (8 bytes = 64 bits)
  if (raw.length < pos + 16) {
    return {
      mti,
      bitmap: "",
      bitmapBinary: "",
      dataElements: {},
      raw,
      errors: ["Message too short to contain primary bitmap"],
      messageLength,
    };
  }

  let bitmapHex = raw.substring(pos, pos + 16);
  pos += 16;

  // Check if secondary bitmap is present (bit 1 set)
  const firstNibble = parseInt(bitmapHex[0], 16);
  if (firstNibble >= 8) {
    // Bit 1 is set - secondary bitmap present
    if (raw.length < pos + 16) {
      errors.push("Secondary bitmap indicated but message too short");
    } else {
      bitmapHex += raw.substring(pos, pos + 16);
      pos += 16;
    }
  }

  const bitmapBinary = hexToBinary(bitmapHex);

  // Parse data elements based on bitmap
  for (let i = 0; i < bitmapBinary.length; i++) {
    if (bitmapBinary[i] !== "1") continue;

    const elementId = i + 1;
    if (elementId === 1) continue; // Bit 1 is secondary bitmap indicator

    const def = definitions[elementId];
    if (!def) {
      errors.push(
        `DE${elementId}: No definition found, cannot determine field length. Stopping parse.`
      );
      break;
    }

    try {
      switch (def.lengthType) {
        case "fixed": {
          const value = raw.substring(pos, pos + def.maxLength);
          if (pos + def.maxLength > raw.length) {
            errors.push(
              `DE${elementId}: Expected ${def.maxLength} chars but message ended`
            );
          }
          dataElements[elementId] = value;
          pos += def.maxLength;
          break;
        }
        case "llvar": {
          const lenStr = raw.substring(pos, pos + 2);
          pos += 2;
          const len = parseInt(lenStr, 10);
          if (isNaN(len) || len > def.maxLength) {
            errors.push(
              `DE${elementId}: Invalid LLVAR length '${lenStr}'`
            );
          }
          const value = raw.substring(pos, pos + len);
          dataElements[elementId] = value;
          pos += len;
          break;
        }
        case "lllvar": {
          const lenStr = raw.substring(pos, pos + 3);
          pos += 3;
          const len = parseInt(lenStr, 10);
          if (isNaN(len) || len > def.maxLength) {
            errors.push(
              `DE${elementId}: Invalid LLLVAR length '${lenStr}'`
            );
          }
          const value = raw.substring(pos, pos + len);
          dataElements[elementId] = value;
          pos += len;
          break;
        }
      }
    } catch {
      errors.push(`DE${elementId}: Error parsing field`);
      break;
    }
  }

  if (pos < raw.length) {
    errors.push(`${raw.length - pos} unparsed characters remaining`);
  }

  return {
    mti,
    bitmap: bitmapHex,
    bitmapBinary,
    dataElements,
    raw,
    errors,
    messageLength,
  };
}
