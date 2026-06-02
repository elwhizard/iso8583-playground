import type { SimulatorDefinition } from "#shared/utils/simulator-types";

export function saveSimulatorFile(definition: SimulatorDefinition): void {
  const json = JSON.stringify(definition, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${definition.name.replace(/[^a-zA-Z0-9_-]/g, "_")}_simulator.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateSimulatorDefinition(
  data: unknown
): { valid: true; parsed: SimulatorDefinition } | { valid: false; error: string } {
  if (!data || typeof data !== "object") {
    return { valid: false, error: "File does not contain a valid JSON object" };
  }

  const obj = data as Record<string, unknown>;

  if (obj.version !== 1) {
    return { valid: false, error: "Unsupported simulator definition version" };
  }

  if (typeof obj.name !== "string" || !obj.name) {
    return { valid: false, error: "Missing or invalid simulation name" };
  }

  const request = obj.request as Record<string, unknown> | undefined;
  if (!request || typeof request !== "object") {
    return { valid: false, error: "Missing request template" };
  }

  if (typeof request.mti !== "string" || !/^\d{4}$/.test(request.mti)) {
    return { valid: false, error: "Invalid request MTI (must be 4 digits)" };
  }

  if (!Array.isArray(request.elements)) {
    return { valid: false, error: "Missing request elements array" };
  }

  const loadParams = obj.loadParams as Record<string, unknown> | undefined;
  if (!loadParams || typeof loadParams !== "object") {
    return { valid: false, error: "Missing load parameters" };
  }

  if (typeof loadParams.tps !== "number" || loadParams.tps < 1) {
    return { valid: false, error: "TPS must be a positive number" };
  }

  if (typeof loadParams.durationMinutes !== "number" || loadParams.durationMinutes < 1) {
    return { valid: false, error: "Duration must be at least 1 minute" };
  }

  if (!Array.isArray(obj.autoGenFields)) {
    return { valid: false, error: "Missing autoGenFields array" };
  }

  const lp = loadParams as Record<string, unknown>;
  const profile = lp.loadProfile as string | undefined;
  if (profile !== undefined && profile !== "fixed" && profile !== "rampup") {
    return { valid: false, error: "loadProfile must be 'fixed' or 'rampup'" };
  }

  if (lp.rttMs !== undefined) {
    if (typeof lp.rttMs !== "number" || lp.rttMs < 1) {
      return { valid: false, error: "rttMs must be a positive number" };
    }
  }

  if (profile === "rampup") {
    if (typeof lp.rampUpMinutes !== "number" || lp.rampUpMinutes < 1) {
      return { valid: false, error: "rampUpMinutes must be a positive number" };
    }
    if (
      typeof lp.durationMinutes === "number" &&
      lp.rampUpMinutes >= lp.durationMinutes
    ) {
      return { valid: false, error: "rampUpMinutes must be less than durationMinutes" };
    }
  }

  return { valid: true, parsed: data as SimulatorDefinition };
}

export async function loadSimulatorFile(file: File): Promise<SimulatorDefinition> {
  const text = await file.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("File is not valid JSON");
  }
  const result = validateSimulatorDefinition(data);
  if (!result.valid) {
    throw new Error(result.error);
  }
  return result.parsed;
}
