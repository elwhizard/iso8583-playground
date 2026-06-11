/**
 * Bounds for simulator load parameters. Sourced from runtimeConfig.public
 * (maxTps / maxDurationMinutes) so the client (input bounds + messages) and the
 * server (enforcement) share one rule and cannot drift.
 */
export interface SimulatorLimits {
  maxTps: number;
  maxDurationMinutes: number;
}

function formatMinutes(min: number): string {
  if (min % 60 === 0) {
    const h = min / 60;
    return `${min} min (${h}h)`;
  }
  return `${min} min`;
}

/**
 * Returns a user-facing message if the load parameters exceed the limits,
 * or null if they are within bounds.
 */
export function checkLoadLimits(
  loadParams: { tps: number; durationMinutes: number },
  limits: SimulatorLimits,
): string | null {
  if (loadParams.tps > limits.maxTps) {
    return `TPS ${loadParams.tps} exceeds the maximum of ${limits.maxTps}.`;
  }
  if (loadParams.durationMinutes > limits.maxDurationMinutes) {
    return `Duration ${loadParams.durationMinutes} min exceeds the maximum of ${formatMinutes(limits.maxDurationMinutes)}.`;
  }
  return null;
}
