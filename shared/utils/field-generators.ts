import type { DataElementDef } from "./iso8583-definitions";
import type { AutoGenFieldConfig, AutoGenStrategy } from "./simulator-types";

export function luhnCheckDigit(partial: string): string {
  const digits = partial.split("").map(Number);
  let sum = 0;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits[i];
    if ((digits.length - i) % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return String((10 - (sum % 10)) % 10);
}

function padNumeric(value: number, length: number): string {
  return String(value).padStart(length, "0").slice(-length);
}

function randomDigits(length: number): string {
  let result = "";
  for (let i = 0; i < length; i++) {
    result += String(Math.floor(Math.random() * 10));
  }
  return result;
}

function randomAlphanumeric(length: number): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

function generateTimestamp(deId: number, maxLength: number): string {
  const now = new Date();
  const MM = padNumeric(now.getMonth() + 1, 2);
  const DD = padNumeric(now.getDate(), 2);
  const hh = padNumeric(now.getHours(), 2);
  const mm = padNumeric(now.getMinutes(), 2);
  const ss = padNumeric(now.getSeconds(), 2);

  if (deId === 7) return `${MM}${DD}${hh}${mm}${ss}`;
  if (deId === 12) return `${hh}${mm}${ss}`;
  if (deId === 13) return `${MM}${DD}`;

  const full = `${MM}${DD}${hh}${mm}${ss}`;
  return full.slice(0, maxLength);
}

function generateSequential(
  baseValue: string,
  seq: number,
  def: DataElementDef
): string {
  const seqStr = padNumeric(seq, Math.min(6, def.maxLength));

  if (def.format === "n") {
    if (baseValue.length <= def.maxLength - seqStr.length) {
      return (baseValue + seqStr).slice(0, def.maxLength);
    }
    return baseValue.slice(0, def.maxLength - seqStr.length) + seqStr;
  }

  if (baseValue.length <= def.maxLength - seqStr.length) {
    return baseValue + seqStr;
  }
  return baseValue.slice(0, def.maxLength - seqStr.length) + seqStr;
}

function generateRandom(def: DataElementDef): string {
  if (def.format === "n") return randomDigits(def.maxLength);
  return randomAlphanumeric(def.maxLength);
}

function generateLuhnPan(baseValue: string, seq: number, maxLength: number, bin?: string): string {
  const resolvedBin = (bin || baseValue.slice(0, 6)).replace(/\D/g, "");
  const binLength = Math.min(resolvedBin.length || 6, 8);
  const paddedBin = resolvedBin.slice(0, binLength).padEnd(binLength, "0");
  const panLength = Math.min(maxLength, 19);
  const middleLength = panLength - binLength - 1;
  const middle = padNumeric(seq, middleLength);
  const partial = paddedBin + middle;
  return partial + luhnCheckDigit(partial);
}

export function generateFieldValue(
  config: AutoGenFieldConfig,
  seq: number,
  def: DataElementDef
): string {
  switch (config.strategy) {
    case "sequential":
      return generateSequential(config.baseValue, seq, def);
    case "random":
      return generateRandom(def);
    case "timestamp":
      return generateTimestamp(config.deId, def.maxLength);
    case "luhn-pan":
      return generateLuhnPan(config.baseValue, seq, def.maxLength, config.bin);
    default:
      return config.baseValue;
  }
}

const WELL_KNOWN_STRATEGIES: Record<number, AutoGenStrategy> = {
  2: "luhn-pan",
  7: "timestamp",
  11: "sequential",
  12: "timestamp",
  13: "timestamp",
  37: "sequential",
  38: "random",
};

export function getDefaultStrategy(deId: number): AutoGenStrategy {
  return WELL_KNOWN_STRATEGIES[deId] ?? "sequential";
}

export function getAvailableStrategies(def: DataElementDef): AutoGenStrategy[] {
  const strategies: AutoGenStrategy[] = ["sequential", "random"];
  if (def.format === "n") {
    strategies.push("timestamp");
    if (def.id === 2 || def.maxLength >= 13) {
      strategies.push("luhn-pan");
    }
  }
  return strategies;
}
