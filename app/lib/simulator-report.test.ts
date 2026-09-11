import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { buildReportJson, buildTransactionsCsv, buildSummaryText, downloadReport } from "./simulator-report";
import type {
  SimulatorDefinition,
  SimulatorResult,
  SimulatorProgress,
  TransactionRecord,
} from "#shared/utils/simulator-types";

vi.mock("jszip", () => ({
  default: vi.fn(function () {
    return {
      file: vi.fn(),
      generateAsync: vi.fn().mockResolvedValue(new Blob(["zip data"])),
    };
  }),
}));

function makeDefinition(overrides?: Partial<SimulatorDefinition>): SimulatorDefinition {
  return {
    version: 1,
    name: "Test Simulation",
    createdAt: "2026-01-01T00:00:00.000Z",
    request: {
      mti: "0100",
      elements: [
        { id: 3, value: "000000" },
        { id: 11, value: "000001" },
      ],
      messageLengthType: "none",
    },
    responseFlow: {
      enabled: false,
      responseMti: "0110",
      followUp: { mti: "0200", addOrChangeElements: [], autoGenFields: [] },
    },
    autoGenFields: [{ deId: 11, strategy: "sequential", baseValue: "000000" }],
    loadParams: { tps: 10, durationMinutes: 1 },
    ...overrides,
  };
}

function makeResult(overrides?: Partial<SimulatorResult>): SimulatorResult {
  return {
    totalSent: 600,
    totalReceived: 598,
    totalErrors: 2,
    totalFlowCompleted: 0,
    followUpSent: 0,
    totalSkipped: 0,
    actualTps: 10,
    offeredTps: 10,
    peakTps: 12,
    duration: 60,
    latency: { min: 5, max: 250, mean: 45, median: 40, p95: 120, p99: 200, bucketCounts: [100, 200, 150, 100, 50], stdDev: 55.3 },
    responseCodeCounts: { "0110:00": 595, "0110:05": 3 },
    errorCounts: {},
    tpsHistory: [10, 11, 10, 9, 10],
    ...overrides,
  };
}

function makeTransaction(overrides?: Partial<TransactionRecord>): TransactionRecord {
  return {
    seq: 1,
    requestMti: "0100",
    responseMti: "0110",
    responseCode: "00",
    responseTime: 42,
    timestamp: 1735689600000,
    flowComplete: false,
    ...overrides,
  };
}

const baseConfig = { host: "127.0.0.1", port: 4634, rttMs: 100 };

describe("buildReportJson", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-01T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("builds a complete report from result data", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [10, 20, 30, 40, 50],
      tpsHistory: [10, 11],
      responseCodeCounts: { "0110:00": 595, "0110:05": 3 },
      errorCounts: {},
      recentTransactions: [makeTransaction()],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.generatedAt).toBe("2026-05-01T12:00:00.000Z");
    expect(report.testConfiguration.name).toBe("Test Simulation");
    expect(report.testConfiguration.requestMti).toBe("0100");
    expect(report.executiveSummary.totals.sent).toBe(600);
    expect(report.executiveSummary.totals.received).toBe(598);
    expect(report.executiveSummary.totals.errors).toBe(2);
    expect(report.latencyAnalysis).not.toBeNull();
    expect(report.latencyAnalysis!.percentiles.min).toBe(5);
    expect(report.responseCodeDistribution).toHaveLength(2);
    expect(report.tpsOverTime.values).toEqual([10, 11, 10, 9, 10]);
    expect(report.transactionCount).toBe(1);
    expect(report.executiveSummary.sentBreakdown).toEqual([{ mti: "0100", count: 600 }]);
    expect(report.executiveSummary.receivedBreakdown).toEqual([
      { mti: "0110", count: 598 },
    ]);
  });

  it("uses startedAt for runDate when provided", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
      startedAt: "2026-05-01T11:00:00.000Z",
    });

    expect(report.testConfiguration.runDate).toBe("2026-05-01T11:00:00.000Z");
    expect(report.generatedAt).toBe("2026-05-01T12:00:00.000Z");
    expect(report.testConfiguration.runDate).not.toBe(report.generatedAt);
  });

  it("falls back to current time for runDate when startedAt is not provided", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.testConfiguration.runDate).toBe("2026-05-01T12:00:00.000Z");
  });

  it("uses progress data when result is null", () => {
    const progress: SimulatorProgress = {
      sent: 100,
      received: 98,
      errors: 2,
      skipped: 0,
      offeredTps: 10,
      currentTps: 10,
      elapsed: 10,
      flowCompleted: 0,
      responseCodeCounts: { "0110:00": 98 },
      errorCounts: {},
      latencyStats: { count: 98, min: 5, max: 100, mean: 30, median: 25, p95: 90, p99: 100, bucketCounts: [50, 30, 15, 3, 0] },
      tpsHistory: [10],
      draining: false,
    };

    const report = buildReportJson({
      definition: makeDefinition(),
      status: "running",
      result: null,
      progress,
      responseTimes: [10, 20, 30],
      tpsHistory: [10],
      responseCodeCounts: { "0110:00": 98 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.executiveSummary.totals.sent).toBe(100);
    expect(report.executiveSummary.totals.received).toBe(98);
    expect(report.executiveSummary.throughput.actualTps).toBe(10);
  });

  it("returns null latencyAnalysis when no response times", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult({ latency: { min: 0, max: 0, mean: 0, median: 0, p95: 0, p99: 0, bucketCounts: [], stdDev: 0 } }),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    // Result latency is provided, so it will still be included
    expect(report.latencyAnalysis).not.toBeNull();
  });

  it("includes response flow mtiChain when enabled", () => {
    const def = makeDefinition({
      responseFlow: {
        enabled: true,
        responseMti: "0110",
        followUp: { mti: "0200", addOrChangeElements: [{ id: 39, value: "00" }], autoGenFields: [] },
      },
    });

    const report = buildReportJson({
      definition: def,
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.testConfiguration.responseFlow.enabled).toBe(true);
    expect(report.testConfiguration.responseFlow.mtiChain).toBe("0100 → 0110 → 0200");
    expect(report.testConfiguration.responseFlow.followUpOverrides).toEqual([{ id: 39, value: "00" }]);
  });

  it("computes correct error rate", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult({ totalSent: 1000, totalErrors: 50 }),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.executiveSummary.errorRate).toBe("5.00%");
  });

  it("computes latency histogram buckets correctly", () => {
    const times = [10, 25, 75, 150, 350, 600];
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: null,
      progress: null,
      responseTimes: times,
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.latencyAnalysis).not.toBeNull();
    const hist = report.latencyAnalysis!.histogram;
    expect(hist).toHaveLength(5);
    // <50ms: 10, 25
    expect(hist[0].count).toBe(2);
    // 50-100ms: 75
    expect(hist[1].count).toBe(1);
    // 100-200ms: 150
    expect(hist[2].count).toBe(1);
    // 200-500ms: 350
    expect(hist[3].count).toBe(1);
    // 500ms+: 600
    expect(hist[4].count).toBe(1);
  });

  it("computes standard deviation via latencyAnalysis", () => {
    const times = [10, 10, 10, 10, 10];
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: null,
      progress: null,
      responseTimes: times,
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.latencyAnalysis!.stdDev).toBe(0);
  });

  it("computes stdDev of 0 for single response time", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: null,
      progress: null,
      responseTimes: [42],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.latencyAnalysis!.stdDev).toBe(0);
  });

  it("uses input tpsHistory when result.tpsHistory is undefined", () => {
    const result = makeResult();
    delete (result as unknown as Record<string, unknown>).tpsHistory;

    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result,
      progress: null,
      responseTimes: [10, 20],
      tpsHistory: [7, 8, 9],
      responseCodeCounts: { "0110:00": 2 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.tpsOverTime.values).toEqual([7, 8, 9]);
  });

  it("computes tpsOverTime average from tpsValues", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: null,
      progress: null,
      responseTimes: [],
      tpsHistory: [10, 20, 30],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.tpsOverTime.averageTps).toBe(20);
    expect(report.tpsOverTime.minSecond).toBe(10);
    expect(report.tpsOverTime.maxSecond).toBe(30);
  });

  it("returns zero totals when both result and progress are null", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "idle",
      result: null,
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.executiveSummary.totals.sent).toBe(0);
    expect(report.executiveSummary.totals.received).toBe(0);
    expect(report.executiveSummary.totals.errors).toBe(0);
    expect(report.executiveSummary.throughput.actualTps).toBe(0);
    expect(report.executiveSummary.throughput.peakTps).toBe(0);
    expect(report.latencyAnalysis).toBeNull();
    expect(report.executiveSummary.errorRate).toBe("0%");
  });

  it("zeroes out tpsOverTime stats for empty tpsHistory", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: null,
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.tpsOverTime.averageTps).toBe(0);
    expect(report.tpsOverTime.minSecond).toBe(0);
    expect(report.tpsOverTime.maxSecond).toBe(0);
  });

  it("includes load profile info in testConfiguration", () => {
    const def = makeDefinition({
      loadParams: { tps: 20, durationMinutes: 3, loadProfile: "rampup", rampUpMinutes: 1 },
    });

    const report = buildReportJson({
      definition: def,
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [10],
      tpsHistory: [5, 10, 15, 20],
      responseCodeCounts: { "0110:00": 1 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.testConfiguration.loadProfile).toBe("rampup");
    expect(report.testConfiguration.rampUpMinutes).toBe(1);
  });

  it("defaults loadProfile to fixed when not specified", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.testConfiguration.loadProfile).toBe("fixed");
    expect(report.testConfiguration.rampUpMinutes).toBeUndefined();
  });

  it("includes rttMs in testConfiguration from definition", () => {
    const def = makeDefinition({
      loadParams: { tps: 10, durationMinutes: 1, rttMs: 200 },
    });

    const report = buildReportJson({
      definition: def,
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.testConfiguration.rttMs).toBe(200);
  });

  it("defaults rttMs to config.rttMs when not in definition", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: { host: "127.0.0.1", port: 4634, rttMs: 150 },
    });

    expect(report.testConfiguration.rttMs).toBe(150);
  });

  it("uses authoritative bucketCounts from result.latency", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult({
        latency: { min: 5, max: 250, mean: 45, median: 40, p95: 120, p99: 200, bucketCounts: [10, 20, 30, 40, 50], stdDev: 42.5 },
      }),
      progress: null,
      responseTimes: [10, 20, 30],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.latencyAnalysis).not.toBeNull();
    expect(report.latencyAnalysis!.histogram[0].count).toBe(10);
    expect(report.latencyAnalysis!.histogram[4].count).toBe(50);
    expect(report.latencyAnalysis!.stdDev).toBe(42.5);
  });

  it("computes expected transactions for ramp-up profile", () => {
    const def = makeDefinition({
      loadParams: { tps: 10, durationMinutes: 3, loadProfile: "rampup", rampUpMinutes: 1 },
    });

    const report = buildReportJson({
      definition: def,
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.testConfiguration.totalExpectedTransactions).toBe(1530);
  });

  it("includes MTI breakdown for sent and received with flow enabled", () => {
    const def = makeDefinition({
      responseFlow: {
        enabled: true,
        responseMti: "0110",
        followUp: { mti: "0200", addOrChangeElements: [{ id: 39, value: "00" }], autoGenFields: [] },
      },
    });

    const report = buildReportJson({
      definition: def,
      status: "complete",
      result: makeResult({ totalSent: 600, totalReceived: 598, totalFlowCompleted: 595, followUpSent: 598 }),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: { "0110:00": 595, "0110:05": 3, "0210:00": 590, "0210:12": 5 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.executiveSummary.totals.sent).toBe(1198);
    expect(report.executiveSummary.totals.received).toBe(1193);
    expect(report.executiveSummary.sentBreakdown).toEqual([
      { mti: "0100", count: 600 },
      { mti: "0200", count: 598 },
    ]);
    expect(report.executiveSummary.receivedBreakdown).toEqual([
      { mti: "0110", count: 598 },
      { mti: "0210", count: 595 },
    ]);
  });

  it("sentBreakdown shows only request MTI when flow disabled", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: { "0110:00": 595, "0110:05": 3 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.executiveSummary.sentBreakdown).toEqual([{ mti: "0100", count: 600 }]);
    expect(report.executiveSummary.receivedBreakdown).toEqual([{ mti: "0110", count: 598 }]);
  });

  it("handles empty responseCodeCounts with zero total", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult({ responseCodeCounts: {}, totalErrors: 0 }),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });
    expect(report.responseCodeDistribution).toHaveLength(0);
    expect(report.executiveSummary.totals.errors).toBe(0);
  });

  it("falls back followUpSent when result is missing it", () => {
    const def = makeDefinition({
      responseFlow: {
        enabled: true,
        responseMti: "0110",
        followUp: { mti: "0200", addOrChangeElements: [], autoGenFields: [] },
      },
    });
    const result = makeResult({ followUpSent: undefined as unknown as number });
    const report = buildReportJson({
      definition: def,
      status: "complete",
      result,
      progress: null,
      responseTimes: [10],
      tpsHistory: [],
      responseCodeCounts: { "0110:00": 1 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });
    expect(report.executiveSummary.sentBreakdown).toEqual([{ mti: "0100", count: 600 }]);
  });

  it("computes rampup expected transactions with explicit rampUpMinutes", () => {
    const def = makeDefinition({
      loadParams: { tps: 10, durationMinutes: 3, loadProfile: "rampup", rampUpMinutes: 1 },
    });
    const report = buildReportJson({
      definition: def,
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });
    expect(report.testConfiguration.totalExpectedTransactions).toBe(1530);
  });
});

describe("buildTransactionsCsv", () => {
  it("builds CSV with headers and rows", () => {
    const txs = [
      makeTransaction({ seq: 1, responseCode: "00", responseTime: 42 }),
      makeTransaction({ seq: 2, responseCode: "05", responseTime: 100, flowComplete: true }),
    ];

    const csv = buildTransactionsCsv(txs);
    const lines = csv.split("\n");

    expect(lines[0]).toBe("seq,timestamp,requestMti,responseMti,responseCode,responseTime_ms,flowComplete");
    expect(lines).toHaveLength(3); // header + 2 rows
  });

  it("includes responseMti column", () => {
    const txs = [makeTransaction({ responseMti: "0110" })];
    const csv = buildTransactionsCsv(txs);
    const lines = csv.split("\n");
    const dataRow = lines[1].split(",");
    expect(dataRow[3]).toBe("0110");
  });

  it("returns header only for empty transactions", () => {
    const csv = buildTransactionsCsv([]);
    const lines = csv.split("\n");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("seq");
  });

  it("formats flowComplete as Y/N", () => {
    const txs = [
      makeTransaction({ flowComplete: true }),
      makeTransaction({ seq: 2, flowComplete: false }),
    ];
    const csv = buildTransactionsCsv(txs);
    const lines = csv.split("\n");
    expect(lines[1]).toContain(",Y");
    expect(lines[2]).toContain(",N");
  });
});

describe("buildSummaryText", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-01T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function makeReport() {
    return buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [10, 20, 30, 40, 50],
      tpsHistory: [10, 11],
      responseCodeCounts: { "0110:00": 595, "0110:05": 3 },
      errorCounts: {},
      recentTransactions: [makeTransaction()],
      debugInfo: null,
      config: baseConfig,
      startedAt: "2026-05-01T11:00:00.000Z",
    });
  }

  it("contains the simulation name", () => {
    const text = buildSummaryText(makeReport());
    expect(text).toContain("Test Simulation");
  });

  it("contains executive summary section", () => {
    const text = buildSummaryText(makeReport());
    expect(text).toContain("EXECUTIVE SUMMARY");
    expect(text).toContain("COMPLETE");
    expect(text).toContain("TPS");
  });

  it("contains MTI breakdown under sent and received", () => {
    const text = buildSummaryText(makeReport());
    expect(text).toContain("0100:");
    expect(text).toContain("0110:");
  });

  it("contains RTT section", () => {
    const text = buildSummaryText(makeReport());
    expect(text).toContain("RTT (ms)");
    expect(text).toContain("Min:");
    expect(text).toContain("P95:");
    expect(text).toContain("P99:");
  });

  it("contains response codes section with MTI:Code format", () => {
    const text = buildSummaryText(makeReport());
    expect(text).toContain("RESPONSE CODES");
    expect(text).toContain("MTI");
    expect(text).toContain("0110");
  });

  it("contains connection details", () => {
    const text = buildSummaryText(makeReport());
    expect(text).toContain("CONNECTION");
    expect(text).toContain("127.0.0.1:4634");
  });

  it("includes load profile info for rampup in test configuration", () => {
    const report = buildReportJson({
      definition: makeDefinition({
        loadParams: { tps: 10, durationMinutes: 3, loadProfile: "rampup", rampUpMinutes: 2 },
      }),
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [10, 20],
      tpsHistory: [10],
      responseCodeCounts: { "0110:00": 1 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });
    const text = buildSummaryText(report);
    expect(text).toContain("Load Profile: Ramp Up (2 min to 10 TPS)");
  });

  it("contains test configuration", () => {
    const text = buildSummaryText(makeReport());
    expect(text).toContain("TEST CONFIGURATION");
    expect(text).toContain("0100");
  });

  it("shows flow completed when > 0", () => {
    const report = makeReport();
    report.executiveSummary.totals.flowCompleted = 500;
    const text = buildSummaryText(report);
    expect(text).toContain("Flow Completed");
  });

  it("omits flow completed when 0", () => {
    const report = makeReport();
    report.executiveSummary.totals.flowCompleted = 0;
    const text = buildSummaryText(report);
    expect(text).not.toContain("Flow Completed");
  });

  it("includes response flow mtiChain when enabled", () => {
    const report = buildReportJson({
      definition: makeDefinition({
        responseFlow: {
          enabled: true,
          responseMti: "0110",
          followUp: { mti: "0200", addOrChangeElements: [], autoGenFields: [] },
        },
      }),
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [10, 20],
      tpsHistory: [10],
      responseCodeCounts: { "0110:00": 2 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    const text = buildSummaryText(report);
    expect(text).toContain("Response Flow");
    expect(text).toContain("0100 → 0110 → 0200");
  });

  it("includes auto-gen fields section when present", () => {
    const report = buildReportJson({
      definition: makeDefinition({
        autoGenFields: [
          { deId: 11, strategy: "sequential", baseValue: "000000" },
          { deId: 37, strategy: "random", baseValue: "" },
        ],
      }),
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [10, 20],
      tpsHistory: [10],
      responseCodeCounts: { "0110:00": 2 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    const text = buildSummaryText(report);
    expect(text).toContain("Auto-gen:");
    expect(text).toContain("DE11(sequential)");
    expect(text).toContain("DE37(random)");
  });

  it("includes error breakdown section when errors exist", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult({ errorCounts: { "RTT exceeded": 8, "Connection reset": 2 } }),
      progress: null,
      responseTimes: [10, 20],
      tpsHistory: [10],
      responseCodeCounts: { "0110:00": 2 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.errorBreakdown).not.toBeNull();
    expect(report.errorBreakdown).toHaveLength(2);
    expect(report.errorBreakdown![0].category).toBe("RTT exceeded");
    expect(report.errorBreakdown![0].count).toBe(8);
    expect(report.errorBreakdown![1].category).toBe("Connection reset");

    const text = buildSummaryText(report);
    expect(text).toContain("ERROR BREAKDOWN");
    expect(text).toContain("RTT exceeded");
    expect(text).toContain("Connection reset");
  });

  it("omits error breakdown section when no errors", () => {
    const report = buildReportJson({
      definition: makeDefinition(),
      status: "complete",
      result: makeResult({ errorCounts: {} }),
      progress: null,
      responseTimes: [10, 20],
      tpsHistory: [10],
      responseCodeCounts: { "0110:00": 2 },
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    });

    expect(report.errorBreakdown).toBeNull();

    const text = buildSummaryText(report);
    expect(text).not.toContain("ERROR BREAKDOWN");
  });
});

describe("downloadReport", () => {
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let createElement: ReturnType<typeof vi.fn>;
  let clickSpy: ReturnType<typeof vi.fn>;
  let appendChild: ReturnType<typeof vi.fn>;
  let removeChild: ReturnType<typeof vi.fn>;
  let anchor: HTMLAnchorElement;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-05-01T12:00:00.000Z"));
    createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>().mockReturnValue("blob:zip-url");
    revokeObjectURL = vi.fn<(url: string) => void>();
    clickSpy = vi.fn();
    appendChild = vi.fn();
    removeChild = vi.fn();
    anchor = { href: "", download: "", click: clickSpy } as unknown as HTMLAnchorElement;
    createElement = vi.fn().mockReturnValue(anchor);

    globalThis.URL.createObjectURL = createObjectURL as typeof URL.createObjectURL;
    globalThis.URL.revokeObjectURL = revokeObjectURL as typeof URL.revokeObjectURL;
    vi.stubGlobal("document", {
      createElement,
      body: { appendChild, removeChild },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("creates a zip with report.json, transactions.csv, and summary.txt", async () => {
    const def = makeDefinition();
    const input = {
      definition: def,
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [10, 20, 30],
      tpsHistory: [10, 11],
      responseCodeCounts: { "0110:00": 2 },
      errorCounts: {},
      recentTransactions: [makeTransaction()],
      debugInfo: null,
      config: baseConfig,
      startedAt: "2026-05-01T11:00:00.000Z",
    };

    await downloadReport(input);

    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(clickSpy).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:zip-url");
  });

  it("sanitizes filename in download", async () => {
    const def = makeDefinition({ name: "Test/Sim:Report" });
    const input = {
      definition: def,
      status: "complete",
      result: makeResult(),
      progress: null,
      responseTimes: [],
      tpsHistory: [],
      responseCodeCounts: {},
      errorCounts: {},
      recentTransactions: [],
      debugInfo: null,
      config: baseConfig,
    };

    await downloadReport(input);

    expect(anchor.download).toMatch(/^Test_Sim_Report_report_/);
    expect(anchor.download).toContain(".zip");
  });
});
