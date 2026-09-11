/**
 * Connection-pool sizing for a simulation run.
 *
 * Sourced from runtimeConfig.public (maxPoolSize) so the worker (which creates
 * the sockets), the run tab (which explains a TPS shortfall), and the report
 * (estimatedPoolSize) all derive the same number and cannot drift.
 *
 * Why this is derived rather than configured: sustaining a target rate requires
 * a minimum concurrency, and Little's law fixes it — concurrency = rate ×
 * service time. Both inputs are already known (`tps`, and `rttMs` as the
 * declared worst-case service time), so asking an operator to tune a pool size
 * is asking them to rediscover the formula by trial and error.
 */

/**
 * Fallback ceiling when runtimeConfig is unavailable.
 *
 * 64 covers 300 TPS at 100ms with headroom, while keeping
 * MAX_CONCURRENT_WORKERS (3) × 64 = 192 sockets under a default `ulimit -n` of
 * 256. Raising this past `ulimit -n / MAX_CONCURRENT_WORKERS` trades socket
 * capacity for EMFILE failures, which surface only as "Unknown error".
 */
export const DEFAULT_MAX_POOL_SIZE = 64;

/**
 * Multiplier on the Little's-law minimum.
 *
 * The law gives the concurrency needed at *mean* service time; real latency has
 * variance, and a pool sized to the mean stalls on every above-mean response.
 * 2× absorbs that without doubling socket cost in the common (fast host) case,
 * where the derived figure is small anyway.
 */
const LATENCY_HEADROOM = 2;

export interface PoolSizing {
  /** Sockets to open. */
  poolSize: number;
  /** What the load parameters called for, before the ceiling was applied. */
  requested: number;
  /** True when `requested` exceeded the ceiling, so target TPS is unreachable. */
  clamped: boolean;
  /** Ceiling that was applied. */
  maxPoolSize: number;
}

/**
 * Resolves how many pooled connections a run needs.
 *
 * Never returns fewer than the previous `min(tps, 50)` heuristic: for a fast
 * host the derived figure can be tiny (10 TPS at 100ms needs 1 socket), which
 * leaves no slack for jitter. This only ever adds capacity relative to the old
 * behaviour, so no existing run profile regresses.
 */
export function resolvePoolSize(
  tps: number,
  rttMs: number,
  maxPoolSize: number = DEFAULT_MAX_POOL_SIZE,
): PoolSizing {
  const ceiling = Number.isFinite(maxPoolSize) && maxPoolSize > 0
    ? Math.floor(maxPoolSize)
    : DEFAULT_MAX_POOL_SIZE;

  // Little's law: concurrency = rate × service time, plus variance headroom.
  const byLatency = Math.ceil((tps * (rttMs / 1000)) * LATENCY_HEADROOM);
  // Legacy floor, so this change can only widen a pool, never narrow one.
  const legacyFloor = Math.min(tps, 50);

  const requested = Math.max(byLatency, legacyFloor, 1);

  return {
    poolSize: Math.min(requested, ceiling),
    requested,
    clamped: requested > ceiling,
    maxPoolSize: ceiling,
  };
}

/**
 * Throughput a pool of this size can sustain at a given service time, in TPS.
 * The inverse of the sizing formula — used to state a ceiling rather than imply
 * one. Returns null when service time is unknown (no completed transactions).
 */
export function sustainableTps(poolSize: number, serviceTimeMs: number): number | null {
  if (!(serviceTimeMs > 0)) return null;
  return Math.round(poolSize / (serviceTimeMs / 1000));
}
