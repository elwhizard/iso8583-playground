<template>
  <div class="run-stack">
    <div class="run-grid">
      <div class="card">
        <h3 class="section-title">Connection</h3>
        <div class="conn-grid">
          <div class="field">
            <label class="lbl">Host</label>
            <InputText v-model="host" :disabled="isRunning" size="small" class="full mono" />
          </div>
          <div class="field">
            <label class="lbl">Port</label>
            <InputText :model-value="port" :disabled="isRunning" size="small" class="full mono"
              @update:model-value="(v) => port = (v ?? '').replace(/[^0-9]/g, '').slice(0, 5)" />
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="section-title">Simulator Definition</h3>
        <template v-if="definition">
          <div class="def-card">
            <p class="def-name">{{ definition.name }}</p>
            <div class="def-grid">
              <div><span class="hint">TPS </span><strong class="mono">{{ definition.loadParams.tps }}</strong></div>
              <div><span class="hint">Duration </span><strong class="mono">{{ definition.loadParams.durationMinutes }}m</strong></div>
              <div><span class="hint">RTT </span><strong class="mono">{{ definition.loadParams.rttMs ?? 100 }}ms</strong></div>
              <div><span class="hint">MTI </span><strong class="mono">{{ definition.request.mti }}</strong></div>
              <div>
                <span class="hint">Profile </span>
                <strong class="mono">
                  {{ definition.loadParams.loadProfile === "rampup"
                    ? `Ramp (${definition.loadParams.rampUpMinutes}m)`
                    : "Fixed" }}
                </strong>
              </div>
              <div v-if="definition.responseFlow.enabled">
                <span class="hint">Flow </span>
                <strong class="mono">
                  {{ definition.request.mti }}→{{ definition.responseFlow.responseMti }}→{{ definition.responseFlow.followUp.mti }}
                </strong>
              </div>
            </div>
          </div>
          <div class="def-actions">
            <Button label="Change File" size="small" severity="secondary" outlined
              icon="pi pi-folder-open"
              :disabled="isRunning" @click="fileInputEl?.click()" />
            <Button label="Design New" size="small" severity="secondary" outlined
              icon="pi pi-pencil"
              :disabled="isRunning" @click="emit('switchToDesign')" />
          </div>
        </template>
        <template v-else>
          <Button label="Load Definition File (.json)" size="small" severity="secondary" outlined icon="pi pi-upload" class="full" @click="fileInputEl?.click()" />
          <Button label="Or design a new simulation" size="small" text class="full" @click="emit('switchToDesign')" />
        </template>
        <p v-if="loadError" class="err">{{ loadError }}</p>
        <input ref="fileInputEl" type="file" accept=".json" style="display: none" @change="handleLoadFile" >
      </div>
    </div>

    <div v-if="activeRuns.length" class="card running-card">
      <button class="collapsible-head" @click="showRunning = !showRunning">
        <span>Running simulations ({{ activeRuns.length }} / {{ maxRuns }})</span>
        <i :class="['pi', showRunning ? 'pi-chevron-up' : 'pi-chevron-down']" />
      </button>
      <div v-if="showRunning" class="running-list">
        <div
          v-for="run in activeRuns"
          :key="run.runId"
          class="running-row"
          :class="{ mine: run.runId === currentRunId }"
        >
          <div class="running-info">
            <span class="run-name">{{ run.name || "Simulation" }}</span>
            <span v-if="run.runId === currentRunId" class="run-tag">this tab</span>
            <span class="run-meta mono">{{ run.host }}:{{ run.port }}</span>
            <span class="hint">{{ Math.round(run.elapsedMs / 1000) }}s · {{ run.sent }} sent · {{ run.tps }} tps</span>
          </div>
          <Button
            :label="run.stopping ? 'Stopping…' : 'Force stop'"
            size="small"
            severity="danger"
            outlined
            icon="pi pi-stop"
            :disabled="run.stopping"
            :loading="run.stopping"
            @click="confirmForceStop(run)"
          />
        </div>
      </div>
    </div>

    <div class="card control-bar">
      <Button
        v-if="!isRunning"
        :label="connecting ? 'Connecting...' : 'Start'"
        size="small"
        icon="pi pi-play"
        :disabled="!definition || connecting || atCapacity"
        :loading="connecting"
        class="ctrl-btn"
        @click="handleStart"
      />
      <Button v-else label="Stop" size="small" icon="pi pi-stop" severity="danger" class="ctrl-btn" @click="handleStop" />

      <small v-if="!isRunning && atCapacity" class="cap-hint">
        Limit reached ({{ maxRuns }}). Stop a running simulation to start a new one.
      </small>

      <div class="ctrl-progress">
        <div v-if="isRunning || status === 'complete' || status === 'stopped'" class="progress-wrap">
          <div class="progress-meta">
            <span class="hint">{{ Math.round(elapsed) }}s elapsed</span>
            <span class="hint">{{ totalDuration }}s total</span>
          </div>
          <ProgressBar :value="progressPct" :show-value="false" />
        </div>
        <Tag :value="statusLabel" :severity="statusSeverity" />
      </div>

      <Button
        v-if="(status === 'complete' || status === 'stopped') && definition"
        label="Download Report"
        size="small"
        severity="secondary"
        outlined
        icon="pi pi-download"
        @click="onDownloadReport"
      />
      <Button
        v-if="status === 'complete' || status === 'stopped' || status === 'error'"
        label="Clear Results"
        size="small"
        text
        severity="secondary"
        @click="reset"
      />
    </div>

    <Message v-if="errorMessage || connectError" severity="error" :closable="false">
      {{ connectError || errorMessage }}
    </Message>

    <Message v-if="warningMessage" severity="warn" :closable="false">
      {{ warningMessage }}
    </Message>

    <template v-if="hasResults">
      <div class="stat-row" :class="{ five: definition?.responseFlow.enabled }">
        <StatCard label="Actual TPS" :value="currentTps" tone="info" :sub="tpsSub" />
        <StatCard label="Total Sent" :value="displayTotalSent.toLocaleString()" tone="info" :sub="sentBreakdown" />
        <StatCard label="Total Received" :value="displayTotalReceived.toLocaleString()" tone="success" :sub="receivedBreakdown" />
        <StatCard
          label="Error Rate"
          :value="`${errorRate}%`"
          :tone="parseFloat(errorRate) > 5 ? 'danger' : 'default'"
          :sub="`${totalErrors} errors`"
        />
        <StatCard
          v-if="definition?.responseFlow.enabled"
          label="Flow Completed"
          :value="totalFlowCompleted.toLocaleString()"
          tone="info"
          :sub="`${totalSent > 0 ? ((totalFlowCompleted / totalSent) * 100).toFixed(1) : '0.0'}%`"
        />
      </div>

      <Message v-if="shortfallHint" :severity="shortfallHint.severity" :closable="false">
        {{ shortfallHint.text }}
      </Message>

      <div v-if="latencyStats" class="card">
        <h3 class="section-title">Response Time (ms)</h3>
        <div class="latency-grid">
          <div v-for="item in latencyEntries" :key="item.label" class="latency-cell">
            <p class="hint">{{ item.label }}</p>
            <p class="latency-value">{{ item.value }}</p>
          </div>
        </div>
      </div>

      <TpsChart v-if="displayTpsHistory.length > 0" :data="displayTpsHistory" :peak-tps="result?.peakTps" />

      <div class="run-grid">
        <div v-if="responseCodeRows.length > 0" class="card">
          <h3 class="section-title">Response Code Distribution</h3>
          <table class="data-table">
            <thead>
              <tr>
                <th class="left">MTI</th>
                <th class="left">Code</th>
                <th class="right">Count</th>
                <th class="right">%</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, idx) in responseCodeRows" :key="`${row.mti}:${row.code}`">
                <td class="mono hint">{{ shouldShowMti(idx, row.mti) ? row.mti : "" }}</td>
                <td>
                  <span class="mono" :class="row.code === '00' ? 'success' : 'warn'">
                    {{ row.code }}
                  </span>
                </td>
                <td class="right mono">{{ row.count.toLocaleString() }}</td>
                <td class="right hint">{{ row.pct }}%</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="rttTotalCount > 0" class="card">
          <h3 class="section-title">RTT Distribution</h3>
          <div class="bar-list">
            <div v-for="(bucket, i) in RTT_BUCKETS" :key="bucket.label" class="bar-row">
              <span class="bar-label">{{ bucket.label }}</span>
              <div class="bar-track">
                <div class="bar-fill primary" :style="{ width: `${(rttBucketCounts[i] / Math.max(...rttBucketCounts, 1)) * 100}%` }" />
              </div>
              <span class="bar-meta">
                {{ rttBucketCounts[i] }} ({{ rttTotalCount > 0 ? ((rttBucketCounts[i] / rttTotalCount) * 100).toFixed(1) : "0" }}%)
              </span>
            </div>
          </div>
        </div>
      </div>

      <div v-if="sortedErrors.length > 0" class="card">
        <h3 class="section-title">Error Breakdown</h3>
        <div class="bar-list">
          <div v-for="err in sortedErrors" :key="err.category" class="bar-row">
            <span class="bar-label" :title="err.category">{{ err.category }}</span>
            <div class="bar-track">
              <div class="bar-fill danger" :style="{ width: `${err.barWidth}%` }" />
            </div>
            <span class="bar-meta">{{ err.count }} ({{ err.pct }}%)</span>
          </div>
        </div>
      </div>

      <div class="card">
        <button class="collapsible-head" @click="showLog = !showLog">
          <span>Transaction Log (Last {{ recentTransactions.length }})</span>
          <i :class="['pi', showLog ? 'pi-chevron-up' : 'pi-chevron-down']" />
        </button>
        <div v-if="showLog" ref="logEl" class="log-scroll" @scroll="handleLogScroll">
          <table class="data-table">
            <thead>
              <tr>
                <th class="left">#</th>
                <th class="left">Time</th>
                <th class="left">MTI</th>
                <th class="left">RC</th>
                <th class="right">RTT (ms)</th>
                <th class="center">Flow</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="tx in visibleTransactions" :key="`${tx.seq}-${tx.requestMti}`">
                <td class="mono hint">{{ tx.seq }}</td>
                <td class="mono hint">{{ new Date(tx.timestamp).toLocaleTimeString() }}</td>
                <td class="mono">{{ tx.requestMti }} → {{ tx.responseMti }}</td>
                <td class="mono" :class="tx.responseCode === '00' ? 'success' : 'warn'">
                  {{ tx.responseCode }}
                </td>
                <td class="right mono">{{ Math.round(tx.responseTime) }}</td>
                <td class="center hint">{{ tx.flowComplete ? "Y" : "-" }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <div v-if="!hasResults && status === 'idle'" class="empty-state">
      <p class="big">Ready to run</p>
      <p class="hint">Load a simulator definition and click Start to begin the simulation</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { storeToRefs } from "pinia";
import { useConfirm } from "primevue/useconfirm";
import { useSimulatorStream } from "@/composables/useSimulatorStream";
import { resolvePoolSize, sustainableTps } from "#shared/utils/simulator-pool";
import { loadSimulatorFile } from "@/lib/simulator-file";
import { downloadReport } from "@/lib/simulator-report";
import { checkConnectivity } from "@/lib/tcp-service";
import { checkLoadLimits } from "#shared/utils/simulator-limits";
import type { ActiveSimulation, SimulatorDefinition } from "#shared/utils/simulator-types";
import { useDefinitionStore } from "@/stores/definition";
import { useSimulatorRunsStore } from "@/stores/simulatorRuns";

const props = defineProps<{
  preloadedDefinition?: SimulatorDefinition | null;
}>();

const emit = defineEmits<{ switchToDesign: [] }>();

const RTT_BUCKETS = [
  { label: "<50ms", max: 50 },
  { label: "50-100ms", max: 100 },
  { label: "100-200ms", max: 200 },
  { label: "200-500ms", max: 500 },
  { label: "500ms+", max: Infinity },
];

const VISIBLE_ROW_LIMIT = 50;

const definitionStore = useDefinitionStore();
const host = ref("127.0.0.1");
const port = ref("4634");
const definition = ref<SimulatorDefinition | null>(props.preloadedDefinition ?? null);
const loadError = ref<string | null>(null);
const connectError = ref<string | null>(null);
const connecting = ref(false);
const showLog = ref(false);
const showRunning = ref(true);
const startedAt = ref<string | null>(null);
const isAtBottom = ref(true);
const fileInputEl = ref<HTMLInputElement | null>(null);
const logEl = ref<HTMLDivElement | null>(null);

const stream = useSimulatorStream();
const {
  status,
  progress,
  result,
  recentTransactions,
  tpsHistory,
  responseCodeCounts,
  responseTimes,
  errorCounts,
  errorMessage,
  warningMessage,
  debugInfo,
  currentRunId,
  start,
  stop,
  reset,
} = stream;

// Pool ceiling in effect for this deployment; shared with the worker so the
// explained pool size always matches the one actually opened.
const maxPoolSize = useRuntimeConfig().public.maxPoolSize as number;

const confirm = useConfirm();
const simulatorRuns = useSimulatorRunsStore();
const { runs: activeRuns, max: maxRuns, atCapacity } = storeToRefs(simulatorRuns);

function confirmForceStop(run: ActiveSimulation) {
  confirm.require({
    message: `Force stop "${run.name || "Simulation"}" (${run.host}:${run.port})?`,
    header: "Stop simulation",
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Force stop",
    rejectLabel: "Cancel",
    acceptProps: { severity: "danger" },
    accept: () => simulatorRuns.forceStop(run.runId),
  });
}

watch(
  () => props.preloadedDefinition,
  (p) => {
    if (p) definition.value = p;
  },
);

watch(
  recentTransactions,
  async () => {
    if (logEl.value && isAtBottom.value) {
      await nextTick();
      if (logEl.value) logEl.value.scrollTop = logEl.value.scrollHeight;
    }
  },
);

function handleLogScroll() {
  if (!logEl.value) return;
  const { scrollTop, scrollHeight, clientHeight } = logEl.value;
  isAtBottom.value = scrollHeight - scrollTop - clientHeight < 30;
}

async function handleLoadFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  loadError.value = null;
  try {
    definition.value = await loadSimulatorFile(file);
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : "Failed to load file";
  }
  input.value = "";
}

async function handleStart() {
  if (!definition.value) return;

  const { maxTps, maxDurationMinutes } = useRuntimeConfig().public;
  const limitMsg = checkLoadLimits(definition.value.loadParams, { maxTps, maxDurationMinutes });
  if (limitMsg) {
    loadError.value = limitMsg;
    return;
  }

  const rttMs = definition.value.loadParams.rttMs ?? 100;
  connectError.value = null;
  connecting.value = true;

  try {
    const conn = await checkConnectivity(host.value, parseInt(port.value), Math.min(rttMs, 5000));
    if (!conn.ok) {
      connectError.value = `Connection failed to ${host.value}:${port.value} — ${conn.error}`;
      connecting.value = false;
      return;
    }
  } catch {
    connectError.value = `Connection failed to ${host.value}:${port.value} — unable to reach server`;
    connecting.value = false;
    return;
  }

  connecting.value = false;
  startedAt.value = new Date().toISOString();
  // Collapse the running panel when this is the only run; keep it expanded if
  // other simulations were already running before this one started.
  showRunning.value = simulatorRuns.count > 0;
  start(host.value, parseInt(port.value), definition.value, definitionStore.definitions);
  // Reflect the new run in the active list / badge without waiting for the next poll.
  setTimeout(() => simulatorRuns.refresh(), 200);
}

function handleStop() {
  stop();
  simulatorRuns.refresh();
}

const isRunning = computed(() => status.value === "running" || status.value === "draining");
const hasResults = computed(
  () => status.value === "complete" || status.value === "stopped" || (isRunning.value && progress.value),
);

const latencyStats = computed(() => {
  if (result.value) return result.value.latency;
  if (progress.value?.latencyStats) {
    const s = progress.value.latencyStats;
    return { min: s.min, max: s.max, mean: s.mean, median: s.median, p95: s.p95, p99: s.p99 };
  }
  return null;
});

const latencyEntries = computed(() => {
  if (!latencyStats.value) return [];
  return [
    { label: "Min", value: latencyStats.value.min },
    { label: "Mean", value: latencyStats.value.mean },
    { label: "Median", value: latencyStats.value.median },
    { label: "P95", value: latencyStats.value.p95 },
    { label: "P99", value: latencyStats.value.p99 },
    { label: "Max", value: latencyStats.value.max },
  ];
});

const rttBucketCounts = computed(() => {
  if (result.value?.latency?.bucketCounts && result.value.latency.bucketCounts.length > 0) {
    return result.value.latency.bucketCounts;
  }
  return progress.value?.latencyStats?.bucketCounts ?? RTT_BUCKETS.map(() => 0);
});

const rttTotalCount = computed(() => rttBucketCounts.value.reduce((a, b) => a + b, 0));

const displayTpsHistory = computed(() => result.value?.tpsHistory || tpsHistory.value);
const displayResponseCodes = computed(
  () => result.value?.responseCodeCounts || responseCodeCounts.value,
);

const totalSent = computed(() => result.value?.totalSent ?? progress.value?.sent ?? 0);
const totalReceived = computed(() => result.value?.totalReceived ?? progress.value?.received ?? 0);
const totalErrors = computed(() => result.value?.totalErrors ?? progress.value?.errors ?? 0);
const currentTps = computed(() => result.value?.actualTps ?? progress.value?.currentTps ?? 0);
const totalSkipped = computed(() => result.value?.totalSkipped ?? progress.value?.skipped ?? 0);
const offeredTps = computed(() => result.value?.offeredTps ?? progress.value?.offeredTps ?? 0);

/** Share of scheduled sends the pool could not accept. */
const skipRate = computed(() => {
  const offered = totalSent.value + totalSkipped.value;
  return offered > 0 ? (totalSkipped.value / offered) * 100 : 0;
});

const tpsSub = computed(() => {
  const target = definition.value?.loadParams.tps;
  if (!target) return undefined;
  const parts = [`target ${target}`];
  if (totalSkipped.value > 0) parts.push(`offered ${offeredTps.value}`);
  return parts.join(" | ");
});

/** Pool size for this run, derived by the same rule the worker uses. */
const poolSizing = computed(() => {
  const lp = definition.value?.loadParams;
  if (!lp) return null;
  return resolvePoolSize(lp.tps, lp.rttMs ?? 100, maxPoolSize);
});

/**
 * Mean time a pool slot is occupied per transaction. Not the same as mean
 * response latency: latencyStats covers only *successful* responses, while a
 * timed-out transaction holds its slot for the full RTT budget, and with a
 * response flow enabled one slot spans both legs. Deriving service time from
 * slot occupancy instead of latency keeps the ceiling honest in both cases.
 */
const serviceTimeMs = computed(() => {
  const mean = latencyStats.value?.mean ?? 0;
  if (mean <= 0 || totalSent.value === 0) return 0;

  // A failed transaction held its slot for the full RTT budget but never entered
  // the latency mean, so blend it back in at its true cost.
  const errorShare = Math.min(1, totalErrors.value / totalSent.value);
  const rtt = definition.value?.loadParams.rttMs ?? 100;
  const perLeg = mean * (1 - errorShare) + rtt * errorShare;

  // With a response flow, one slot spans both legs before it is released.
  const legs = definition.value?.responseFlow.enabled ? 2 : 1;
  return perLeg * legs;
});

/**
 * Attributes a TPS shortfall to a cause. Skipped sends mean the pool was full,
 * so the ceiling is poolSize/serviceTime (Little's law) — not the scheduler.
 * With no skips the generator never blocked, so the shortfall is timer/CPU-bound.
 */
const shortfallHint = computed(() => {
  const lp = definition.value?.loadParams;
  const target = lp?.tps;
  if (!target || !lp || !hasResults.value) return null;
  if (currentTps.value >= target * 0.95) return null;

  // Ramp-up holds TPS below target on purpose; that is not a shortfall.
  if (lp.loadProfile === "rampup" && elapsed.value < (lp.rampUpMinutes ?? 1) * 60) {
    return null;
  }

  const poolSize = poolSizing.value?.poolSize ?? 0;

  if (skipRate.value >= 2) {
    const ceiling = sustainableTps(poolSize, serviceTimeMs.value);
    return {
      severity: "warn" as const,
      text:
        `Pool-bound: ${totalSkipped.value.toLocaleString()} of ` +
        `${(totalSent.value + totalSkipped.value).toLocaleString()} scheduled sends were dropped ` +
        `(${skipRate.value.toFixed(1)}%) because all ${poolSize} connections were busy.` +
        (ceiling
          ? ` At ${Math.round(serviceTimeMs.value)}ms mean slot occupancy, ${poolSize} connections ` +
            `cap throughput at ~${ceiling} TPS.`
          : "") +
        " Reduce latency on the target host, or lower the target TPS.",
    };
  }

  return {
    severity: "info" as const,
    text:
      `Generator-bound: the pool was never saturated (${totalSkipped.value} skipped), so the ` +
      `shortfall is not the target host — the send scheduler is not keeping up with the ` +
      `${(1000 / target).toFixed(2)}ms interval this target requires.`,
  };
});
const errorRate = computed(() =>
  totalSent.value > 0 ? ((totalErrors.value / totalSent.value) * 100).toFixed(1) : "0.0",
);
const elapsed = computed(() => result.value?.duration ?? progress.value?.elapsed ?? 0);
const totalDuration = computed(() =>
  definition.value ? definition.value.loadParams.durationMinutes * 60 : 0,
);
const progressPct = computed(() =>
  totalDuration.value > 0 ? Math.min(100, (elapsed.value / totalDuration.value) * 100) : 0,
);
const totalFlowCompleted = computed(
  () => result.value?.totalFlowCompleted ?? progress.value?.flowCompleted ?? 0,
);

const sentMtiCounts = computed(() => {
  if (!definition.value) return [];
  const counts: Array<{ mti: string; count: number }> = [
    { mti: definition.value.request.mti, count: totalSent.value },
  ];
  if (definition.value.responseFlow.enabled && totalReceived.value > 0) {
    counts.push({
      mti: definition.value.responseFlow.followUp.mti,
      count: totalReceived.value,
    });
  }
  return counts;
});

const receivedMtiCounts = computed(() => {
  const byMti: Record<string, number> = {};
  for (const [key, count] of Object.entries(displayResponseCodes.value)) {
    const mti = key.split(":")[0];
    byMti[mti] = (byMti[mti] || 0) + count;
  }
  return Object.entries(byMti)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mti, count]) => ({ mti, count }));
});

const displayTotalSent = computed(() =>
  sentMtiCounts.value.reduce((sum, e) => sum + e.count, 0),
);
const displayTotalReceived = computed(() =>
  receivedMtiCounts.value.reduce((sum, e) => sum + e.count, 0),
);
const sentBreakdown = computed(() =>
  sentMtiCounts.value.length > 0
    ? sentMtiCounts.value.map((e) => `MTI ${e.mti} - ${e.count.toLocaleString()}`).join(" | ")
    : undefined,
);
const receivedBreakdown = computed(() =>
  receivedMtiCounts.value.length > 0
    ? receivedMtiCounts.value
        .map((e) => `MTI ${e.mti} - ${e.count.toLocaleString()}`)
        .join(" | ")
    : undefined,
);

const responseCodeRows = computed(() => {
  const total = Object.values(displayResponseCodes.value).reduce((a, b) => a + b, 0);
  return Object.entries(displayResponseCodes.value)
    .map(([key, count]) => {
      const colonIdx = key.indexOf(":");
      const mti = colonIdx >= 0 ? key.substring(0, colonIdx) : "";
      const code = colonIdx >= 0 ? key.substring(colonIdx + 1) : key;
      return {
        mti,
        code,
        count,
        pct: total > 0 ? ((count / total) * 100).toFixed(1) : "0",
      };
    })
    .sort((a, b) => a.mti.localeCompare(b.mti) || b.count - a.count);
});

const sortedErrors = computed(() => {
  const entries = Object.entries(errorCounts.value).sort(([, a], [, b]) => b - a);
  const maxCount = entries.reduce((max, [, c]) => Math.max(max, c), 1);
  return entries.map(([category, count]) => ({
    category,
    count,
    pct: totalErrors.value > 0 ? ((count / totalErrors.value) * 100).toFixed(1) : "0",
    barWidth: (count / maxCount) * 100,
  }));
});

const visibleTransactions = computed(() => {
  if (isAtBottom.value && recentTransactions.value.length > VISIBLE_ROW_LIMIT) {
    return recentTransactions.value.slice(-VISIBLE_ROW_LIMIT);
  }
  return recentTransactions.value;
});

function shouldShowMti(idx: number, mti: string) {
  if (idx === 0) return true;
  return responseCodeRows.value[idx - 1].mti !== mti;
}

const statusLabel = computed(() => {
  switch (status.value) {
    case "draining":
      return "COMPLETING FLOWS";
    default:
      return status.value.toUpperCase();
  }
});

const statusSeverity = computed<"info" | "success" | "warn" | "danger" | "secondary">(() => {
  switch (status.value) {
    case "running":
      return "info";
    case "draining":
    case "stopped":
      return "warn";
    case "complete":
      return "success";
    case "error":
      return "danger";
    default:
      return "secondary";
  }
});

function onDownloadReport() {
  if (!definition.value) return;
  downloadReport({
    definition: definition.value,
    status: status.value,
    result: result.value,
    progress: progress.value,
    responseTimes,
    tpsHistory: tpsHistory.value,
    responseCodeCounts: responseCodeCounts.value,
    errorCounts: errorCounts.value,
    recentTransactions: recentTransactions.value,
    debugInfo: debugInfo.value,
    config: {
      host: host.value,
      port: parseInt(port.value),
      rttMs: definition.value.loadParams.rttMs ?? 100,
      maxPoolSize,
    },
    startedAt: startedAt.value || undefined,
  });
}
</script>

<style scoped>
.run-stack {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.run-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

@media (min-width: 1024px) {
  .run-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.card {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  padding: 1rem;
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0 0 0.75rem;
}

.full { width: 100%; }
.flex-1 { flex: 1; }
.mono { font-family: ui-monospace, SFMono-Regular, monospace; }

.hint {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
}

.success { color: var(--p-green-500); }
.warn { color: var(--p-yellow-600); }

.conn-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.lbl {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
}

.def-card {
  padding: 0.75rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  margin-bottom: 0.5rem;
}

.def-name {
  font-weight: 700;
  font-size: 0.9375rem;
  margin: 0 0 0.5rem;
}

.def-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.25rem 1rem;
  font-size: 0.78125rem;
}

.def-actions {
  display: flex;
  gap: 0.5rem;
}

.err {
  color: var(--p-red-500);
  font-size: 0.78125rem;
  margin-top: 0.5rem;
}

.control-bar {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.cap-hint {
  color: var(--p-red-500);
  font-size: 0.78125rem;
}

.running-card {
  border-left: 3px solid var(--p-primary-color);
}

.running-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.running-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
}

.running-row.mine {
  border-color: var(--p-primary-color);
}

.running-info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  min-width: 0;
}

.run-name {
  font-weight: 600;
}

.run-tag {
  font-size: 0.625rem;
  font-weight: 700;
  text-transform: uppercase;
  padding: 0.0625rem 0.375rem;
  border-radius: 999px;
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}

.run-meta {
  color: var(--p-text-muted-color);
  font-size: 0.8125rem;
}

.ctrl-btn {
  padding-inline: 1.5rem;
  font-weight: 600;
}

.ctrl-progress {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 12rem;
}

.progress-wrap {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.progress-meta {
  display: flex;
  justify-content: space-between;
  font-size: 0.78125rem;
}

.stat-row {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1rem;
}

@media (min-width: 1024px) {
  .stat-row {
    grid-template-columns: repeat(4, 1fr);
  }
  .stat-row.five {
    grid-template-columns: repeat(5, 1fr);
  }
}

.latency-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.75rem;
}

@media (min-width: 1024px) {
  .latency-grid {
    grid-template-columns: repeat(6, 1fr);
  }
}

.latency-cell {
  text-align: center;
}

.latency-value {
  font-size: 1.125rem;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, monospace;
  margin: 0;
}

.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9375rem;
}

.data-table thead tr {
  border-bottom: 1px solid var(--p-content-border-color);
  color: var(--p-text-muted-color);
  font-size: 0.78125rem;
}

.data-table th {
  padding: 0.375rem;
  font-weight: 600;
}

.data-table td {
  padding: 0.375rem;
  border-bottom: 1px solid color-mix(in srgb, var(--p-content-background) 88%, var(--p-text-color) 12%);
}

.data-table .left { text-align: left; }
.data-table .right { text-align: right; }
.data-table .center { text-align: center; }

.bar-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.bar-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.bar-label {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  width: 5rem;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bar-track {
  flex: 1;
  background: color-mix(in srgb, var(--p-content-background) 88%, var(--p-text-color) 12%);
  border-radius: 4px;
  height: 1.25rem;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  transition: width 0.3s ease;
}

.bar-fill.primary {
  background: var(--p-primary-color);
}

.bar-fill.danger {
  background: var(--p-red-500);
}

.bar-meta {
  font-size: 0.78125rem;
  font-family: ui-monospace, SFMono-Regular, monospace;
  color: var(--p-text-muted-color);
  width: 4rem;
  text-align: right;
}

.collapsible-head {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: transparent;
  border: none;
  font-size: 1rem;
  font-weight: 600;
  color: var(--p-text-color);
  cursor: pointer;
  padding: 0;
}

.log-scroll {
  margin-top: 0.75rem;
  max-height: 16rem;
  overflow-y: auto;
}

.empty-state {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  padding: 3rem;
  text-align: center;
  opacity: 0.6;
}

.big {
  font-size: 1.125rem;
  margin: 0 0 0.5rem;
}
</style>
