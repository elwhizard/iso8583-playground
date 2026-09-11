import JSZip from "jszip";
import { resolvePoolSize } from "#shared/utils/simulator-pool";
import type {
  SimulatorDefinition,
  SimulatorResult,
  SimulatorProgress,
  TransactionRecord,
} from "#shared/utils/simulator-types";

interface ReportConfig {
  host: string;
  port: number;
  rttMs: number;
  /** Pool ceiling in effect for the run; falls back to the shared default. */
  maxPoolSize?: number;
}

interface ReportInput {
  definition: SimulatorDefinition;
  status: string;
  result: SimulatorResult | null;
  progress: SimulatorProgress | null;
  responseTimes: number[];
  tpsHistory: number[];
  responseCodeCounts: Record<string, number>;
  errorCounts: Record<string, number>;
  recentTransactions: TransactionRecord[];
  debugInfo: Record<string, unknown> | null;
  config: ReportConfig;
  startedAt?: string;
}

interface ReportJson {
  generatedAt: string;
  testConfiguration: {
    name: string;
    createdAt: string;
    runDate: string;
    targetTps: number;
    durationMinutes: number;
    totalExpectedTransactions: number;
    requestMti: string;
    dataElements: Array<{ id: number; value: string }>;
    autoGenFields: Array<{ deId: number; strategy: string; baseValue: string }>;
    loadProfile: string;
    rampUpMinutes?: number;
    rttMs: number;
    responseFlow: {
      enabled: boolean;
      mtiChain?: string;
      followUpOverrides?: Array<{ id: number; value: string }>;
    };
  };
  connectionDetails: {
    host: string;
    port: number;
    rttMs: number;
    estimatedPoolSize: number;
  };
  executiveSummary: {
    status: string;
    durationActual: number;
    durationPlanned: number;
    throughput: {
      actualTps: number;
      targetTps: number;
      peakTps: number;
      offeredTps: number;
      skipped: number;
      skipRate: string;
    };
    totals: { sent: number; received: number; errors: number; flowCompleted: number };
    sentBreakdown: Array<{ mti: string; count: number }>;
    receivedBreakdown: Array<{ mti: string; count: number }>;
    errorRate: string;
  };
  latencyAnalysis: {
    percentiles: { min: number; max: number; mean: number; median: number; p95: number; p99: number };
    stdDev: number;
    histogram: Array<{ bucket: string; count: number; percentage: string }>;
  } | null;
  responseCodeDistribution: Array<{ code: string; count: number; percentage: string }>;
  tpsOverTime: {
    values: number[];
    averageTps: number;
    minSecond: number;
    maxSecond: number;
  };
  errorBreakdown: Array<{ category: string; count: number; percentage: string }> | null;
  messageInspector: Record<string, unknown> | null;
  transactionCount: number;
}

const RTT_BUCKETS = [
  { label: "<50ms", max: 50 },
  { label: "50-100ms", max: 100 },
  { label: "100-200ms", max: 200 },
  { label: "200-500ms", max: 500 },
  { label: "500ms+", max: Infinity },
];

function computeStdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.round(Math.sqrt(variance) * 100) / 100;
}

function computePercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

function buildRttHistogram(times: number[]): Array<{ bucket: string; count: number; percentage: string }> {
  const counts = RTT_BUCKETS.map(() => 0);
  for (const t of times) {
    for (let i = 0; i < RTT_BUCKETS.length; i++) {
      if (t < RTT_BUCKETS[i].max || i === RTT_BUCKETS.length - 1) {
        counts[i]++;
        break;
      }
    }
  }
  return RTT_BUCKETS.map((bucket, i) => ({
    bucket: bucket.label,
    count: counts[i],
    percentage: times.length > 0 ? ((counts[i] / times.length) * 100).toFixed(1) + "%" : "0%",
  }));
}

export function buildReportJson(input: ReportInput): ReportJson {
  const { definition, status, result, progress, responseTimes, tpsHistory, responseCodeCounts, errorCounts, debugInfo, config } = input;

  const sortedTimes = [...responseTimes].sort((a, b) => a - b);

  const totalSent = result?.totalSent ?? progress?.sent ?? 0;
  const totalErrors = result?.totalErrors ?? progress?.errors ?? 0;
  const totalFlowCompleted = result?.totalFlowCompleted ?? progress?.flowCompleted ?? 0;
  const actualTps = result?.actualTps ?? progress?.currentTps ?? 0;
  const peakTps = result?.peakTps ?? (tpsHistory.length > 0 ? Math.max(...tpsHistory) : 0);
  const duration = result?.duration ?? progress?.elapsed ?? 0;
  const totalSkipped = result?.totalSkipped ?? progress?.skipped ?? 0;
  const offeredTps = result?.offeredTps ?? progress?.offeredTps ?? 0;
  const offered = totalSent + totalSkipped;

  const latency = result?.latency ?? (sortedTimes.length > 0 ? {
    min: Math.round(sortedTimes[0]),
    max: Math.round(sortedTimes[sortedTimes.length - 1]),
    mean: Math.round(sortedTimes.reduce((a, b) => a + b, 0) / sortedTimes.length),
    median: Math.round(computePercentile(sortedTimes, 50)),
    p95: Math.round(computePercentile(sortedTimes, 95)),
    p99: Math.round(computePercentile(sortedTimes, 99)),
  } : null);

  const responseTotal = Object.values(responseCodeCounts).reduce((a, b) => a + b, 0);
  const responseDistribution = Object.entries(responseCodeCounts)
    .sort(([, a], [, b]) => b - a)
    .map(([code, count]) => ({
      code,
      count,
      percentage: responseTotal > 0 ? ((count / responseTotal) * 100).toFixed(1) + "%" : "0%",
    }));

  const tpsValues = result?.tpsHistory ?? tpsHistory;
  const tpsAvg = tpsValues.length > 0 ? Math.round((tpsValues.reduce((a, b) => a + b, 0) / tpsValues.length) * 100) / 100 : 0;

  const resolvedErrorCounts = result?.errorCounts ?? errorCounts;
  const errorTotal = Object.values(resolvedErrorCounts).reduce((a, b) => a + b, 0);
  const errorBreakdown = errorTotal > 0
    ? Object.entries(resolvedErrorCounts)
        .sort(([, a], [, b]) => b - a)
        .map(([category, count]) => ({
          category,
          count,
          percentage: ((count / errorTotal) * 100).toFixed(1) + "%",
        }))
    : null;

  const sentBreakdown: Array<{ mti: string; count: number }> = [{ mti: definition.request.mti, count: totalSent }];
  if (definition.responseFlow.enabled && definition.responseFlow.followUp) {
    const followUpMti = definition.responseFlow.followUp.mti;
    const followUpCount = result?.followUpSent ?? 0;
    if (followUpCount > 0) sentBreakdown.push({ mti: followUpMti, count: followUpCount });
  }

  const receivedByMti: Record<string, number> = {};
  for (const [key, count] of Object.entries(responseCodeCounts)) {
    const mti = key.split(":")[0];
    receivedByMti[mti] = (receivedByMti[mti] || 0) + count;
  }
  const receivedBreakdown = Object.entries(receivedByMti)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mti, count]) => ({ mti, count }));

  return {
    generatedAt: new Date().toISOString(),
    testConfiguration: {
      name: definition.name,
      createdAt: definition.createdAt,
      runDate: input.startedAt || new Date().toISOString(),
      targetTps: definition.loadParams.tps,
      durationMinutes: definition.loadParams.durationMinutes,
      totalExpectedTransactions:
        definition.loadParams.loadProfile === "rampup"
          ? Math.round(
              ((1 + definition.loadParams.tps) / 2) *
                (definition.loadParams.rampUpMinutes ?? 1) *
                60 +
                definition.loadParams.tps *
                  (definition.loadParams.durationMinutes -
                    (definition.loadParams.rampUpMinutes ?? 1)) *
                  60
            )
          : definition.loadParams.tps * definition.loadParams.durationMinutes * 60,
      requestMti: definition.request.mti,
      dataElements: definition.request.elements,
      autoGenFields: definition.autoGenFields.map((f) => ({
        deId: f.deId,
        strategy: f.strategy,
        baseValue: f.baseValue,
      })),
      loadProfile: definition.loadParams.loadProfile ?? "fixed",
      ...(definition.loadParams.loadProfile === "rampup" && {
        rampUpMinutes: definition.loadParams.rampUpMinutes,
      }),
      rttMs: definition.loadParams.rttMs ?? config.rttMs,
      responseFlow: {
        enabled: definition.responseFlow.enabled,
        ...(definition.responseFlow.enabled && {
          mtiChain: `${definition.request.mti} → ${definition.responseFlow.responseMti} → ${definition.responseFlow.followUp.mti}`,
          followUpOverrides: definition.responseFlow.followUp.addOrChangeElements,
        }),
      },
    },
    connectionDetails: {
      host: config.host,
      port: config.port,
      rttMs: config.rttMs,
      estimatedPoolSize: resolvePoolSize(
        definition.loadParams.tps,
        definition.loadParams.rttMs ?? config.rttMs,
        config.maxPoolSize,
      ).poolSize,
    },
    executiveSummary: {
      status,
      durationActual: Math.round(duration),
      durationPlanned: definition.loadParams.durationMinutes * 60,
      throughput: {
        actualTps,
        targetTps: definition.loadParams.tps,
        peakTps,
        offeredTps,
        skipped: totalSkipped,
        skipRate: offered > 0 ? ((totalSkipped / offered) * 100).toFixed(2) + "%" : "0%",
      },
      totals: {
        sent: sentBreakdown.reduce((sum, e) => sum + e.count, 0),
        received: receivedBreakdown.reduce((sum, e) => sum + e.count, 0),
        errors: totalErrors,
        flowCompleted: totalFlowCompleted,
      },
      sentBreakdown,
      receivedBreakdown,
      errorRate: totalSent > 0 ? ((totalErrors / totalSent) * 100).toFixed(2) + "%" : "0%",
    },
    latencyAnalysis: latency ? {
      percentiles: { min: latency.min, max: latency.max, mean: latency.mean, median: latency.median, p95: latency.p95, p99: latency.p99 },
      stdDev: "stdDev" in latency ? (latency as { stdDev: number }).stdDev : computeStdDev(responseTimes),
      histogram: "bucketCounts" in latency && Array.isArray((latency as { bucketCounts: number[] }).bucketCounts) && (latency as { bucketCounts: number[] }).bucketCounts.length > 0
        ? (() => {
            const bc = (latency as { bucketCounts: number[] }).bucketCounts;
            const total = bc.reduce((a, b) => a + b, 0);
            return RTT_BUCKETS.map((bucket, i) => ({
              bucket: bucket.label,
              count: bc[i] ?? 0,
              percentage: total > 0 ? (((bc[i] ?? 0) / total) * 100).toFixed(1) + "%" : "0%",
            }));
          })()
        : buildRttHistogram(responseTimes),
    } : null,
    responseCodeDistribution: responseDistribution,
    errorBreakdown,
    tpsOverTime: {
      values: tpsValues,
      averageTps: tpsAvg,
      minSecond: tpsValues.length > 0 ? Math.min(...tpsValues) : 0,
      maxSecond: tpsValues.length > 0 ? Math.max(...tpsValues) : 0,
    },
    messageInspector: debugInfo,
    transactionCount: input.recentTransactions.length,
  };
}

export function buildTransactionsCsv(transactions: TransactionRecord[]): string {
  const headers = ["seq", "timestamp", "requestMti", "responseMti", "responseCode", "responseTime_ms", "flowComplete"];
  const rows = transactions.map((tx) => [
    tx.seq,
    new Date(tx.timestamp).toISOString(),
    tx.requestMti,
    tx.responseMti,
    tx.responseCode,
    tx.responseTime,
    tx.flowComplete ? "Y" : "N",
  ]);
  return [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
}

export function buildSummaryText(report: ReportJson): string {
  const lines: string[] = [];
  const hr = "=".repeat(60);

  lines.push(hr);
  lines.push(`  TRANSACTION SIMULATOR REPORT: ${report.testConfiguration.name}`);
  lines.push(hr);
  lines.push(`  Report Generated: ${new Date(report.generatedAt).toLocaleString()}`);
  lines.push(`  Simulation Run Date:  ${new Date(report.testConfiguration.runDate).toLocaleString()}`);
  lines.push("");

  lines.push("--- EXECUTIVE SUMMARY ---");
  const s = report.executiveSummary;
  lines.push(`  Status:          ${s.status.toUpperCase()}`);
  lines.push(`  Duration:        ${s.durationActual}s / ${s.durationPlanned}s planned`);
  lines.push(`  Throughput:      ${s.throughput.actualTps} TPS (target: ${s.throughput.targetTps}, peak: ${s.throughput.peakTps})`);
  if (s.throughput.skipped > 0) {
    lines.push(
      `  Offered:         ${s.throughput.offeredTps} TPS  ` +
        `(${s.throughput.skipped.toLocaleString()} sends dropped, ${s.throughput.skipRate} — pool saturated)`,
    );
  }
  lines.push(`  Sent:            ${s.totals.sent.toLocaleString()}`);
  for (const b of s.sentBreakdown) {
    lines.push(`    ${b.mti}:${" ".repeat(Math.max(1, 11 - b.mti.length))}${b.count.toLocaleString()}`);
  }
  lines.push(`  Received:        ${s.totals.received.toLocaleString()}`);
  for (const b of s.receivedBreakdown) {
    lines.push(`    ${b.mti}:${" ".repeat(Math.max(1, 11 - b.mti.length))}${b.count.toLocaleString()}`);
  }
  lines.push(`  Errors:          ${s.totals.errors.toLocaleString()} (${s.errorRate})`);
  if (s.totals.flowCompleted > 0) {
    lines.push(`  Flow Completed:  ${s.totals.flowCompleted.toLocaleString()}`);
  }
  lines.push("");

  if (report.errorBreakdown) {
    lines.push("--- ERROR BREAKDOWN ---");
    for (const e of report.errorBreakdown) {
      lines.push(`    ${e.category.padEnd(24)} ${String(e.count).padStart(8)}  ${e.percentage.padStart(6)}`);
    }
    lines.push("");
  }

  if (report.latencyAnalysis) {
    lines.push("--- RTT (ms) ---");
    const p = report.latencyAnalysis.percentiles;
    lines.push(`  Min: ${p.min}  Mean: ${p.mean}  Median: ${p.median}  P95: ${p.p95}  P99: ${p.p99}  Max: ${p.max}`);
    lines.push(`  Std Dev: ${report.latencyAnalysis.stdDev}`);
    lines.push("");
    lines.push("  Distribution:");
    for (const b of report.latencyAnalysis.histogram) {
      const bar = "#".repeat(Math.round(parseFloat(b.percentage) / 2));
      lines.push(`    ${b.bucket.padEnd(10)} ${String(b.count).padStart(8)}  ${b.percentage.padStart(6)}  ${bar}`);
    }
    lines.push("");
  }

  if (report.responseCodeDistribution.length > 0) {
    lines.push("--- RESPONSE CODES ---");
    lines.push(`    ${"MTI".padEnd(6)} ${"Code".padEnd(6)} ${"Count".padStart(8)}  ${"%".padStart(6)}`);
    for (const rc of report.responseCodeDistribution) {
      const colonIdx = rc.code.indexOf(":");
      const mti = colonIdx >= 0 ? rc.code.substring(0, colonIdx) : "";
      const code = colonIdx >= 0 ? rc.code.substring(colonIdx + 1) : rc.code;
      lines.push(`    ${mti.padEnd(6)} ${code.padEnd(6)} ${String(rc.count).padStart(8)}  ${rc.percentage.padStart(6)}`);
    }
    lines.push("");
  }

  lines.push("--- CONNECTION ---");
  const c = report.connectionDetails;
  lines.push(`  Host: ${c.host}:${c.port}  RTT: ${c.rttMs}ms  Pool: ~${c.estimatedPoolSize}`);
  lines.push("");

  lines.push("--- TEST CONFIGURATION ---");
  const tc = report.testConfiguration;
  lines.push(`  MTI: ${tc.requestMti}  DEs: ${tc.dataElements.length}  TPS: ${tc.targetTps}  Duration: ${tc.durationMinutes} min  RTT: ${tc.rttMs}ms`);
  if (tc.loadProfile === "rampup" && tc.rampUpMinutes) {
    lines.push(`  Load Profile: Ramp Up (${tc.rampUpMinutes} min to ${tc.targetTps} TPS)`);
  }
  if (tc.responseFlow.enabled && tc.responseFlow.mtiChain) {
    lines.push(`  Response Flow: ${tc.responseFlow.mtiChain}`);
  }
  if (tc.autoGenFields.length > 0) {
    lines.push(`  Auto-gen: ${tc.autoGenFields.map((f) => `DE${f.deId}(${f.strategy})`).join(", ")}`);
  }
  lines.push("");
  lines.push(`  Transactions in log: ${report.transactionCount}`);
  lines.push(hr);

  return lines.join("\n");
}

export async function downloadReport(input: ReportInput): Promise<void> {
  const report = buildReportJson(input);
  const csv = buildTransactionsCsv(input.recentTransactions);
  const summary = buildSummaryText(report);

  const zip = new JSZip();
  zip.file("report.json", JSON.stringify(report, null, 2));
  zip.file("transactions.csv", csv);
  zip.file("summary.txt", summary);

  const blob = await zip.generateAsync({ type: "blob" });
  const safeName = input.definition.name.replace(/[^a-zA-Z0-9_-]/g, "_");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const filename = `${safeName}_report_${timestamp}.zip`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
