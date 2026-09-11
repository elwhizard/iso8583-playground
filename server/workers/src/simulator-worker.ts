import { parentPort } from "worker_threads";
import { generateMessage, parseMessage, type DataElementEntry } from "#shared/utils/iso8583";
import { DATA_ELEMENTS, type DataElementDef } from "#shared/utils/iso8583-definitions";
import { generateFieldValue } from "#shared/utils/field-generators";
import { resolvePoolSize } from "#shared/utils/simulator-pool";
import { TcpConnectionPool } from "@/server/utils/tcp-pool";
import type {
  SimulatorDefinition,
  SimulatorProgress,
  TransactionRecord,
  SimulatorResult,
  WorkerInMessage,
  WorkerOutMessage,
} from "#shared/utils/simulator-types";

if (!parentPort) {
  process.exit(1);
}

const port = parentPort;

function send(msg: WorkerOutMessage) {
  port.postMessage(msg);
}

const RTT_BUCKETS = [50, 100, 200, 500];

function computeBucketCounts(times: number[]): number[] {
  const counts = new Array(RTT_BUCKETS.length + 1).fill(0);
  for (const t of times) {
    let placed = false;
    for (let i = 0; i < RTT_BUCKETS.length; i++) {
      if (t < RTT_BUCKETS[i]) { counts[i]++; placed = true; break; }
    }
    if (!placed) counts[RTT_BUCKETS.length]++;
  }
  return counts;
}

function categorizeError(msg: string): string {
  const lower = msg.toLowerCase();
  if (lower.includes("rtt exceeded") || lower.includes("round trip time")) return "RTT exceeded";
  if (lower.includes("econnreset") || lower.includes("connection reset")) return "Connection reset";
  if (lower.includes("econnrefused") || lower.includes("connection refused")) return "Connection refused";
  if (lower.includes("timeout") || lower.includes("timed out")) return "Socket timeout";
  if (lower.includes("pool is destroyed")) return "Pool destroyed";
  if (lower.includes("epipe") || lower.includes("broken pipe")) return "Broken pipe";
  return "Unknown error";
}

function computePercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

function computeStdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.round(Math.sqrt(variance) * 100) / 100;
}

function computeStats(responseTimes: number[]): SimulatorResult["latency"] {
  if (responseTimes.length === 0) {
    return { min: 0, max: 0, mean: 0, median: 0, p95: 0, p99: 0, bucketCounts: [], stdDev: 0 };
  }
  const sorted = [...responseTimes].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  return {
    min: Math.round(sorted[0]),
    max: Math.round(sorted[sorted.length - 1]),
    mean: Math.round((sum / sorted.length) * 10) / 10,
    median: Math.round(computePercentile(sorted, 50)),
    p95: Math.round(computePercentile(sorted, 95)),
    p99: Math.round(computePercentile(sorted, 99)),
    bucketCounts: computeBucketCounts(sorted),
    stdDev: computeStdDev(responseTimes),
  };
}

async function runSimulation(
  host: string,
  portNum: number,
  rttMs: number,
  definition: SimulatorDefinition,
  customDefinitions?: Record<number, DataElementDef>,
  maxPoolSize?: number
) {
  const { tps, durationMinutes, loadProfile, rampUpMinutes } = definition.loadParams;
  const totalDurationMs = durationMinutes * 60 * 1000;
  const intervalMs = 1000 / tps;
  const sizing = resolvePoolSize(tps, rttMs, maxPoolSize);
  const poolSize = sizing.poolSize;
  const isRampUp = loadProfile === "rampup";
  const rampUpMs = isRampUp ? (rampUpMinutes ?? 1) * 60 * 1000 : 0;

  const definitions: Record<number, DataElementDef> = { ...DATA_ELEMENTS };
  if (customDefinitions) {
    for (const [key, def] of Object.entries(customDefinitions)) {
      definitions[Number(key)] = def;
    }
  }

  let aborted = false;
  let finalized = false;
  // Assigned once the timers exist; lets the abort handler stop immediately
  // instead of waiting up to 500ms for the next checkDone tick.
  let onAbort: (() => void) | null = null;
  let pool: TcpConnectionPool;

  try {
    pool = new TcpConnectionPool(host, portNum, poolSize, rttMs);
  } catch (err) {
    send({
      type: "error",
      data: {
        message: `Failed to create connection pool: ${err instanceof Error ? err.message : String(err)}`,
        fatal: true,
      },
    });
    return;
  }

  // State the ceiling rather than silently applying it: a clamped pool means the
  // target TPS is arithmetically unreachable for this rttMs, so say so up front
  // instead of leaving the operator to infer it from a shortfall.
  if (sizing.clamped) {
    const ceiling = Math.round(poolSize / (rttMs / 1000));
    send({
      type: "warning",
      data: {
        message:
          `Target ${tps} TPS at ${rttMs}ms RTT needs ~${sizing.requested} connections, ` +
          `but the pool is capped at ${sizing.maxPoolSize}. Throughput is limited to ` +
          `~${ceiling} TPS. Raise NUXT_PUBLIC_MAX_POOL_SIZE, lower the target TPS, ` +
          `or reduce the RTT budget.`,
      },
    });
  }

  port.on("message", (msg: WorkerInMessage) => {
    if (msg.type === "abort") {
      aborted = true;
      onAbort?.();
    }
  });

  let seq = 0;
  let sent = 0;
  let received = 0;
  let errors = 0;
  let followUpSent = 0;
  let flowCompleted = 0;
  const responseTimes: number[] = [];
  const responseCodeCounts: Record<string, number> = {};
  const errorCounts: Record<string, number> = {};
  const tpsHistory: number[] = [];
  let currentSecondSent = 0;
  let inFlight = 0;
  // Sends the scheduler wanted to make but couldn't because every pooled socket
  // was busy. Tracked so a TPS shortfall can be attributed: skipped > 0 means
  // pool/latency-bound, skipped ≈ 0 means the timer itself is falling behind.
  let skipped = 0;
  let currentSecondSkipped = 0;
  let lastOfferedTps = 0;

  const startTime = Date.now();
  let lastSecondTime = startTime;

  async function sendTransaction() {
    if (aborted) return;
    seq++;
    const currentSeq = seq;

    const elements: DataElementEntry[] = definition.request.elements.map((el) => {
      const autoGen = definition.autoGenFields.find((ag) => ag.deId === el.id);
      if (autoGen && definitions[el.id]) {
        return { id: el.id, value: generateFieldValue(autoGen, currentSeq, definitions[el.id]) };
      }
      return { ...el };
    });

    const generated = generateMessage(
      definition.request.mti,
      elements,
      definition.request.messageLengthType,
      definitions
    );

    const headerValue = generated.raw.length.toString().padStart(4, "0");
    const payload = Buffer.from(headerValue + generated.raw, "ascii");

    if (currentSeq === 1) {
      send({
        type: "debug",
        data: {
          rawLength: generated.raw.length,
          raw: generated.raw,
          elementCount: elements.length,
          elements: elements.map((e) => ({ id: e.id, valueLength: e.value.length })),
          errors: generated.errors,
        },
      });
    }

    sent++;
    currentSecondSent++;
    inFlight++;

    try {
      const result = await pool.sendAndReceive(payload);
      received++;

      const parsed = parseMessage(
        result.raw.length >= 4 ? result.raw.substring(4) : result.raw,
        "none",
        definitions
      );

      const responseMti = parsed.mti || "????";
      const responseCode = parsed.dataElements[39] || "??";
      const rcKey = `${responseMti}:${responseCode}`;
      responseCodeCounts[rcKey] = (responseCodeCounts[rcKey] || 0) + 1;
      responseTimes.push(result.responseTime);

      send({
        type: "transaction",
        data: {
          seq: currentSeq,
          requestMti: definition.request.mti,
          responseMti: responseMti,
          responseCode,
          responseTime: result.responseTime,
          timestamp: Date.now(),
          flowComplete: false,
        } satisfies TransactionRecord,
      });

      if (definition.responseFlow.enabled && definition.responseFlow.followUp) {
        const followUp = definition.responseFlow.followUp;
        const followUpElements: DataElementEntry[] = [...elements];

        for (const change of followUp.addOrChangeElements) {
          const idx = followUpElements.findIndex((e) => e.id === change.id);
          if (idx >= 0) {
            followUpElements[idx] = { ...change };
          } else {
            followUpElements.push({ ...change });
          }
        }

        for (const deId of followUp.autoGenFields) {
          const autoGen = definition.autoGenFields.find((ag) => ag.deId === deId);
          if (autoGen && definitions[deId]) {
            const idx = followUpElements.findIndex((e) => e.id === deId);
            const newValue = generateFieldValue(autoGen, currentSeq, definitions[deId]);
            if (idx >= 0) {
              followUpElements[idx] = { id: deId, value: newValue };
            }
          }
        }

        const followUpGenerated = generateMessage(
          followUp.mti,
          followUpElements,
          definition.request.messageLengthType,
          definitions
        );

        const fuHeader = followUpGenerated.raw.length.toString().padStart(4, "0");
        const fuPayload = Buffer.from(fuHeader + followUpGenerated.raw, "ascii");

        followUpSent++;

        try {
          const fuResult = await pool.sendAndReceive(fuPayload);
          const fuParsed = parseMessage(
            fuResult.raw.length >= 4 ? fuResult.raw.substring(4) : fuResult.raw,
            "none",
            definitions
          );
          const fuResponseMti = fuParsed.mti || "????";
          const fuRc = fuParsed.dataElements[39] || "??";
          const fuKey = `${fuResponseMti}:${fuRc}`;
          responseCodeCounts[fuKey] = (responseCodeCounts[fuKey] || 0) + 1;
          responseTimes.push(fuResult.responseTime);
          flowCompleted++;

          send({
            type: "transaction",
            data: {
              seq: currentSeq,
              requestMti: followUp.mti,
              responseMti: fuResponseMti,
              responseCode: fuRc,
              responseTime: fuResult.responseTime,
              timestamp: Date.now(),
              flowComplete: true,
            } satisfies TransactionRecord,
          });
        } catch (err) {
          const category = categorizeError(err instanceof Error ? err.message : String(err));
          errorCounts[category] = (errorCounts[category] || 0) + 1;
          errors++;
        }
      }
    } catch (err) {
      const category = categorizeError(err instanceof Error ? err.message : String(err));
      errorCounts[category] = (errorCounts[category] || 0) + 1;
      errors++;
    } finally {
      inFlight--;
    }
  }

  let draining = false;

  function sendProgress() {
    const now = Date.now();
    const elapsed = (now - startTime) / 1000;

    let latencyStats: SimulatorProgress["latencyStats"] = null;
    if (responseTimes.length > 0) {
      const sorted = [...responseTimes].sort((a, b) => a - b);
      const sum = sorted.reduce((a, b) => a + b, 0);
      latencyStats = {
        count: sorted.length,
        min: Math.round(sorted[0]),
        max: Math.round(sorted[sorted.length - 1]),
        mean: Math.round((sum / sorted.length) * 10) / 10,
        median: Math.round(computePercentile(sorted, 50)),
        p95: Math.round(computePercentile(sorted, 95)),
        p99: Math.round(computePercentile(sorted, 99)),
        bucketCounts: computeBucketCounts(sorted),
      };
    }

    const progress: SimulatorProgress = {
      sent,
      received,
      errors,
      skipped,
      // Prefer the last whole-second bucket so offered and achieved are measured
      // over the same window; fall back to a run average before the first tick.
      offeredTps:
        lastOfferedTps > 0
          ? lastOfferedTps
          : elapsed > 0
            ? Math.round(((sent + skipped) / elapsed) * 10) / 10
            : 0,
      currentTps:
        tpsHistory.length > 0
          ? tpsHistory[tpsHistory.length - 1]
          : elapsed > 0
            ? Math.round((sent / elapsed) * 10) / 10
            : 0,
      elapsed,
      flowCompleted,
      responseCodeCounts: { ...responseCodeCounts },
      errorCounts: { ...errorCounts },
      latencyStats,
      tpsHistory: [...tpsHistory],
      draining,
    };
    send({ type: "progress", data: progress });
  }

  function finalize() {
    if (finalized) return;
    finalized = true;

    if (currentSecondSent > 0) {
      tpsHistory.push(currentSecondSent);
    }

    const duration = (Date.now() - startTime) / 1000;
    const peakTps = tpsHistory.length > 0 ? Math.max(...tpsHistory) : 0;

    const result: SimulatorResult = {
      totalSent: sent,
      totalReceived: received,
      totalErrors: errors,
      totalFlowCompleted: flowCompleted,
      followUpSent,
      totalSkipped: skipped,
      actualTps: duration > 0 ? Math.round((sent / duration) * 10) / 10 : 0,
      offeredTps: duration > 0 ? Math.round(((sent + skipped) / duration) * 10) / 10 : 0,
      peakTps,
      duration,
      latency: computeStats(responseTimes),
      responseCodeCounts,
      errorCounts: { ...errorCounts },
      tpsHistory,
    };

    send({ type: "complete", data: result });
    pool.destroy();
  }

  let txTimer: ReturnType<typeof setTimeout> | null = null;

  function getCurrentDelay(): number {
    if (!isRampUp) return intervalMs;
    const elapsed = Date.now() - startTime;
    const effectiveTps = Math.max(1, Math.min(tps, tps * elapsed / rampUpMs));
    return 1000 / effectiveTps;
  }

  function scheduleNext(): void {
    if (aborted || draining || Date.now() - startTime >= totalDurationMs) return;

    const delay = getCurrentDelay();
    txTimer = setTimeout(() => {
      if (aborted || draining || Date.now() - startTime >= totalDurationMs) return;
      if (inFlight < poolSize) {
        sendTransaction();
      } else {
        skipped++;
        currentSecondSkipped++;
      }
      scheduleNext();
    }, delay);
  }

  scheduleNext();

  const progressInterval = setInterval(() => {
    if (aborted) return;

    const now = Date.now();
    if (now - lastSecondTime >= 1000) {
      tpsHistory.push(currentSecondSent);
      lastOfferedTps = currentSecondSent + currentSecondSkipped;
      currentSecondSent = 0;
      currentSecondSkipped = 0;
      lastSecondTime = now;
    }

    sendProgress();
  }, 1000);

  const checkDone = setInterval(() => {
    if (aborted) {
      if (txTimer) clearTimeout(txTimer);
      clearInterval(progressInterval);
      clearInterval(checkDone);
      finalize();
      return;
    }

    const elapsed = Date.now() - startTime;
    if (elapsed >= totalDurationMs && !draining) {
      if (txTimer) clearTimeout(txTimer);
      draining = true;
      sendProgress();
    }

    if (draining && inFlight === 0) {
      clearInterval(progressInterval);
      clearInterval(checkDone);
      finalize();
    }
  }, 500);

  onAbort = () => {
    if (txTimer) clearTimeout(txTimer);
    clearInterval(progressInterval);
    clearInterval(checkDone);
    finalize();
  };
}

port.on("message", (msg: WorkerInMessage) => {
  if (msg.type === "start") {
    const { host, port: portNum, rttMs, definition, customDefinitions, maxPoolSize } = msg.config;
    runSimulation(host, portNum, rttMs, definition, customDefinitions, maxPoolSize);
  }
});
