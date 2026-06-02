<template>
  <div class="ft-grid">
    <!-- Left: Configuration -->
    <div class="left-col">
      <div class="card">
        <h3 class="section-title">Connection</h3>
        <div class="conn-grid">
          <div class="field">
            <label class="lbl">Host</label>
            <InputText v-model="host" :disabled="running" size="small" class="full mono" />
          </div>
          <div class="field">
            <label class="lbl">Port</label>
            <InputText :model-value="port" :disabled="running" size="small" class="full mono"
              @update:model-value="(v) => port = (v ?? '').replace(/[^0-9]/g, '').slice(0, 5)" />
          </div>
          <div class="field">
            <label class="lbl">RTT (ms)</label>
            <InputText :model-value="rttMs" :disabled="running" size="small" class="full mono"
              @update:model-value="(v) => rttMs = (v ?? '').replace(/[^0-9]/g, '')" />
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="section-title">0100 Request Template</h3>

        <div class="raw-import">
          <label class="lbl">Import from Raw ISO 8583 Message</label>
          <Textarea v-model="rawImport" :rows="3" class="full mono small"
            placeholder="Paste a raw ISO 8583 message to extract data elements..."
            @input="rawImportError = null" />
          <div class="row">
            <Button size="small" severity="secondary" label="Parse & Import"
              :disabled="!rawImport.trim()" @click="handleRawImport" />
            <p v-if="rawImportError" class="err">{{ rawImportError }}</p>
          </div>
        </div>

        <div class="field">
          <label class="lbl">Add Data Element</label>
          <Select
            v-model="selectedDE"
            :options="selectableElements"
            option-label="label"
            option-value="id"
            :disabled="selectableElements.length === 0"
            filter
            size="small"
            class="full"
          />
          <div class="row">
            <InputText
              v-model="deValue"
              :maxlength="definition.definitions[selectedDE]?.maxLength"
              :placeholder="`Value for DE${selectedDE}`"
              size="small"
              class="flex-1 mono"
              @keydown.enter="deValue && addElement()"
            />
            <Button label="Add" size="small" :disabled="!deValue" @click="addElement" />
          </div>
        </div>

        <div v-if="elements0100.length > 0" class="elements-block">
          <h4 class="sub-title">Active Elements ({{ elements0100.length }})</h4>
          <DataElementTable
            :elements="elements0100"
            :definitions="definition.definitions"
            mode="edit"
            accent-color="blue"
            :editing-id="editingDE"
            id-prefix="ft-de-"
            max-height="16rem"
            @start-edit="startEditing"
            @update-value="updateElementValue"
            @commit-edit="commitEdit"
            @cancel-edit="cancelEdit"
            @remove="removeElement"
          />
        </div>
      </div>

      <div class="card">
        <button class="collapsible-head" @click="showFollowUp = !showFollowUp">
          <span>Follow-up 0200 (Add/Change Elements)</span>
          <i :class="['pi', showFollowUp ? 'pi-chevron-up' : 'pi-chevron-down']" />
        </button>
        <div v-if="showFollowUp" class="collapsible-body">
          <div class="conn-grid">
            <div class="field">
              <label class="lbl">Follow-up MTI</label>
              <InputText :model-value="followUpMti" maxlength="4" class="full mono"
                @update:model-value="(v) => followUpMti = (v ?? '').replace(/[^0-9]/g, '').slice(0, 4)" />
            </div>
            <div class="field">
              <label class="lbl">Delay (ms)</label>
              <InputNumber v-model="delayMs" :min="0" :max="60000" class="full" />
            </div>
          </div>

          <div class="field">
            <label class="lbl">Field to Add/Change</label>
            <div class="row">
              <Select
                v-model="followUpSelectedDE"
                :options="followUpSelectableElements"
                option-label="label"
                option-value="id"
                filter
                size="small"
                class="flex-1"
              />
              <InputText v-model="followUpDeValue" placeholder="Value" size="small"
                class="fup-input mono"
                :maxlength="definition.definitions[followUpSelectedDE]?.maxLength"
                @keydown.enter="followUpDeValue && addFollowUpElement()"
              />
              <Button size="small" label="Add"
                :disabled="!followUpDeValue" @click="addFollowUpElement" />
            </div>
          </div>

          <div v-if="followUpChanges.length > 0" class="changes-list">
            <div v-for="el in followUpChanges" :key="el.id" class="change-row">
              <span>
                <span class="mono accent">DE{{ el.id }}</span>
                <span class="hint inline">({{ definition.definitions[el.id]?.name || "Unknown" }})</span>
                <span class="mono"> = {{ el.value }}</span>
              </span>
              <Button size="small" text severity="danger" icon="pi pi-times" @click="removeFollowUpElement(el.id)" />
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <button class="collapsible-head" @click="showConditions = !showConditions">
            <span>Conditions ({{ conditions.length }})</span>
            <i :class="['pi', showConditions ? 'pi-chevron-up' : 'pi-chevron-down']" />
          </button>
          <Button size="small" icon="pi pi-plus" label="Add Condition"
            :disabled="conditions.length >= 10" @click="addCondition" />
        </div>
        <p class="hint" style="margin-top: 0.25rem">
          Apply rule: when DE in 0110 response matches a condition, set DE in 0200.
        </p>
        <div v-if="showConditions && conditions.length > 0" class="conditions-list">
          <div v-for="cond in conditions" :key="cond.id" class="condition-card">
            <div class="cond-grid">
              <Select
                :model-value="cond.sourceDE"
                :options="availableElements"
                option-label="label"
                option-value="id"
                filter
                size="small"
                @update:model-value="(v) => updateCondition(cond.id, { sourceDE: v })"
              />
              <Select
                :model-value="cond.operator"
                :options="[
                  { value: 'equals', label: '==' },
                  { value: 'not-equals', label: '!=' },
                ]"
                option-label="label"
                option-value="value"
                size="small"
                @update:model-value="(v) => updateCondition(cond.id, { operator: v })"
              />
              <InputText
                :model-value="cond.sourceValue"
                placeholder="Value to match"
                size="small"
                class="mono"
                @update:model-value="(v) => updateCondition(cond.id, { sourceValue: v ?? '' })"
              />
            </div>
            <div class="cond-grid">
              <span class="cond-arrow">⇒ Set</span>
              <Select
                :model-value="cond.targetDE"
                :options="availableElements"
                option-label="label"
                option-value="id"
                filter
                size="small"
                @update:model-value="(v) => updateCondition(cond.id, { targetDE: v })"
              />
              <Select
                :model-value="cond.targetAction"
                :options="[
                  { value: 'copy', label: 'Copy source value' },
                  { value: 'set', label: 'Set to' },
                ]"
                option-label="label"
                option-value="value"
                size="small"
                @update:model-value="(v) => updateCondition(cond.id, { targetAction: v })"
              />
            </div>
            <div v-if="cond.targetAction === 'set'" class="cond-grid">
              <InputText
                :model-value="cond.targetValue"
                placeholder="Target value"
                size="small"
                class="mono"
                @update:model-value="(v) => updateCondition(cond.id, { targetValue: v ?? '' })"
              />
            </div>
            <div class="cond-remove">
              <Button size="small" text severity="danger" icon="pi pi-trash" label="Remove"
                @click="removeCondition(cond.id)" />
            </div>
          </div>
        </div>
      </div>

      <div class="action-row">
        <Button
          label="Reset"
          size="small"
          severity="secondary"
          outlined
          @click="handleReset"
        />
        <Button
          :label="running ? 'Running...' : 'Run Flow Test'"
          size="small"
          icon="pi pi-play"
          :disabled="elements0100.length === 0 || running"
          :loading="running"
          @click="handleRun"
        />
      </div>
    </div>

    <!-- Right: Results -->
    <div class="right-col">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

      <div v-if="running && currentStep" class="card">
        <h3 class="section-title">Currently {{ STEP_LABELS[currentStep] }}</h3>
        <ProgressBar mode="indeterminate" style="height: 0.5rem" />
      </div>

      <div v-if="results" class="card">
        <h3 class="section-title">Flow Results</h3>
        <div class="stats-summary">
          <div><span class="hint">Total Time </span><strong class="mono">{{ results.totalTimeMs }}ms</strong></div>
          <div><span class="hint">RTT 0100 </span><strong class="mono">{{ results.rtt0100 }}ms</strong></div>
          <div><span class="hint">RTT 0200 </span><strong class="mono">{{ results.rtt0200 }}ms</strong></div>
          <div v-if="results.delayApplied > 0"><span class="hint">Delay </span><strong class="mono">{{ results.delayApplied }}ms</strong></div>
        </div>

        <div v-if="results.conditionsApplied.length > 0" class="conditions-applied">
          <h4 class="sub-title">Conditions Applied</h4>
          <ul>
            <li v-for="(c, i) in results.conditionsApplied" :key="i" class="mono small">{{ c }}</li>
          </ul>
        </div>

        <div class="steps">
          <div
            v-for="(step, idx) in results.steps"
            :key="`${step.step}-${idx}`"
            class="step"
            :class="{ error: !!step.error }"
          >
            <div class="step-head" @click="toggleStep(`${step.step}-${idx}`)">
              <span>
                <i class="pi pi-circle-fill step-dot" />
                <strong>{{ step.label }}</strong>
                <span v-if="step.responseTime" class="hint inline">{{ step.responseTime }}ms</span>
              </span>
              <i :class="['pi', expandedSteps.has(`${step.step}-${idx}`) ? 'pi-chevron-up' : 'pi-chevron-down']" />
            </div>
            <div v-if="expandedSteps.has(`${step.step}-${idx}`)" class="step-body">
              <div v-if="step.rawSent">
                <p class="hint">Sent:</p>
                <pre class="raw-msg">{{ step.rawSent }}</pre>
              </div>
              <div v-if="step.rawReceived">
                <p class="hint">Received:</p>
                <pre class="raw-msg">{{ step.rawReceived }}</pre>
              </div>
              <div v-if="step.parsed">
                <p class="hint">MTI: <span class="mono">{{ step.parsed.mti }}</span></p>
                <DataElementTable
                  :elements="parsedToElements(step.parsed)"
                  :definitions="definition.definitions"
                  mode="readonly"
                  accent-color="blue"
                  :id-prefix="`ft-step${idx}-`"
                  max-height="16rem"
                />
              </div>
              <div v-if="step.error" class="err">{{ step.error }}</div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="!results && !running && !error" class="empty-state">
        <p>Build a 0100 request, optionally configure conditions/follow-up, then click "Run Flow Test"</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import {
  generateMessage,
  parseMessage,
  type DataElementEntry,
  type MessageLengthType,
  type ParsedMessage,
} from "#shared/utils/iso8583";
import { sendTcpMessage, checkConnectivity } from "@/lib/tcp-service";
import { useDefinitionStore } from "@/stores/definition";

interface FlowCondition {
  id: string;
  sourceDE: number;
  operator: "equals" | "not-equals";
  sourceValue: string;
  targetDE: number;
  targetAction: "copy" | "set";
  targetValue?: string;
}

type FlowStepName =
  | "send-0100"
  | "recv-0110"
  | "delay"
  | "send-0200"
  | "recv-0210";

interface FlowStepResult {
  step: FlowStepName;
  label: string;
  timestamp: number;
  rawSent?: string;
  rawReceived?: string;
  parsed?: ParsedMessage;
  responseTime?: number;
  error?: string;
}

interface FlowResults {
  steps: FlowStepResult[];
  totalTimeMs: number;
  rtt0100: number;
  rtt0200: number;
  delayApplied: number;
  conditionsApplied: string[];
}

const STEP_LABELS: Record<FlowStepName, string> = {
  "send-0100": "Sending 0100...",
  "recv-0110": "Waiting for 0110...",
  delay: "Applying delay...",
  "send-0200": "Sending 0200...",
  "recv-0210": "Waiting for 0210...",
};

const definition = useDefinitionStore();
const host = ref("127.0.0.1");
const port = ref("4634");
const rttMs = ref("100");

const elements0100 = ref<DataElementEntry[]>([]);
const selectedDE = ref<number>(2);
const deValue = ref("");
const rawImport = ref("");
const rawImportError = ref<string | null>(null);
const editingDE = ref<number | null>(null);
const editOriginalValue = ref("");

const followUpMti = ref("0200");
const followUpChanges = ref<DataElementEntry[]>([]);
const followUpSelectedDE = ref<number>(39);
const followUpDeValue = ref("");
const delayMs = ref(0);
const showFollowUp = ref(true);

const conditions = ref<FlowCondition[]>([]);
const showConditions = ref(true);
let conditionId = 0;

const running = ref(false);
const currentStep = ref<FlowStepName | null>(null);
const results = ref<FlowResults | null>(null);
const error = ref<string | null>(null);

const expandedSteps = ref(new Set<string>());

const availableElements = computed(() =>
  Object.values(definition.definitions)
    .sort((a, b) => a.id - b.id)
    .map((de) => ({ id: de.id, label: `DE${de.id} - ${de.name}` })),
);

const selectableElements = computed(() => {
  const used = new Set(elements0100.value.map((e) => e.id));
  return Object.values(definition.definitions)
    .filter((de) => !used.has(de.id))
    .sort((a, b) => a.id - b.id)
    .map((de) => ({
      id: de.id,
      label: `DE${de.id} - ${de.name} (${de.lengthType}, max ${de.maxLength})`,
    }));
});

const followUpSelectableElements = computed(() => {
  const used = new Set(followUpChanges.value.map((e) => e.id));
  return Object.values(definition.definitions)
    .filter((de) => !used.has(de.id))
    .sort((a, b) => a.id - b.id)
    .map((de) => ({ id: de.id, label: `DE${de.id} - ${de.name}` }));
});

function addElement() {
  if (!deValue.value) return;
  const updated = [...elements0100.value, { id: selectedDE.value, value: deValue.value }];
  elements0100.value = updated;
  deValue.value = "";
  const used = new Set(updated.map((e) => e.id));
  const next = Object.values(definition.definitions).find((de) => !used.has(de.id));
  if (next) selectedDE.value = next.id;
}

function removeElement(id: number) {
  elements0100.value = elements0100.value.filter((e) => e.id !== id);
  if (editingDE.value === id) editingDE.value = null;
}

function startEditing(id: number) {
  editingDE.value = id;
  const el = elements0100.value.find((e) => e.id === id);
  editOriginalValue.value = el?.value || "";
}

function updateElementValue(id: number, value: string) {
  elements0100.value = elements0100.value.map((e) =>
    e.id === id ? { ...e, value } : e,
  );
}

function commitEdit() {
  editingDE.value = null;
}

function cancelEdit(id: number) {
  elements0100.value = elements0100.value.map((e) =>
    e.id === id ? { ...e, value: editOriginalValue.value } : e,
  );
  editingDE.value = null;
}

function handleRawImport() {
  rawImportError.value = null;
  const trimmed = rawImport.value.trim();
  if (!trimmed) return;
  const lengthTypes: MessageLengthType[] = ["none", "4"];
  for (const lt of lengthTypes) {
    const parsed = parseMessage(trimmed, lt, definition.definitions);
    if (parsed.errors.length === 0 && parsed.mti) {
      const entries = Object.entries(parsed.dataElements).map(([id, value]) => ({
        id: Number(id),
        value,
      }));
      elements0100.value = entries;
      rawImport.value = "";
      return;
    }
  }
  rawImportError.value = "Failed to parse. Check that the raw ISO 8583 message is valid.";
}

function addFollowUpElement() {
  if (!followUpDeValue.value) return;
  const updated = [
    ...followUpChanges.value,
    { id: followUpSelectedDE.value, value: followUpDeValue.value },
  ];
  followUpChanges.value = updated;
  followUpDeValue.value = "";
  const used = new Set(updated.map((e) => e.id));
  const next = Object.values(definition.definitions).find((de) => !used.has(de.id));
  if (next) followUpSelectedDE.value = next.id;
}

function removeFollowUpElement(id: number) {
  followUpChanges.value = followUpChanges.value.filter((e) => e.id !== id);
}

function addCondition() {
  if (conditions.value.length >= 10) return;
  conditions.value = [
    ...conditions.value,
    {
      id: `cond-${++conditionId}`,
      sourceDE: 39,
      operator: "equals",
      sourceValue: "",
      targetDE: 39,
      targetAction: "copy",
      targetValue: "",
    },
  ];
}

function updateCondition(id: string, patch: Partial<FlowCondition>) {
  conditions.value = conditions.value.map((c) =>
    c.id === id ? { ...c, ...patch } : c,
  );
}

function removeCondition(id: string) {
  conditions.value = conditions.value.filter((c) => c.id !== id);
}

function toggleStep(key: string) {
  const next = new Set(expandedSteps.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expandedSteps.value = next;
}

function buildFlowElements(
  base: DataElementEntry[],
  changes: DataElementEntry[],
  parsed0110: ParsedMessage,
): { elements: DataElementEntry[]; applied: string[] } {
  const map = new Map<number, string>();
  for (const el of base) map.set(el.id, el.value);
  for (const el of changes) map.set(el.id, el.value);

  const applied: string[] = [];
  for (const cond of conditions.value) {
    const val = parsed0110.dataElements[cond.sourceDE];
    if (val === undefined) continue;
    const matches =
      cond.operator === "equals" ? val === cond.sourceValue : val !== cond.sourceValue;
    if (matches) {
      const setVal = cond.targetAction === "copy" ? val : cond.targetValue || "";
      map.set(cond.targetDE, setVal);
      applied.push(
        `DE${cond.sourceDE} ${cond.operator} "${cond.sourceValue}" → Set DE${cond.targetDE} = "${setVal}"`,
      );
    }
  }

  const elements = Array.from(map.entries())
    .map(([id, value]) => ({ id, value }))
    .sort((a, b) => a.id - b.id);
  return { elements, applied };
}

function parsedToElements(parsed: ParsedMessage) {
  return Object.entries(parsed.dataElements).map(([id, value]) => ({
    id: Number(id),
    value,
  }));
}

async function handleRun() {
  if (elements0100.value.length === 0) return;
  running.value = true;
  results.value = null;
  error.value = null;
  expandedSteps.value = new Set();

  const portNum = parseInt(port.value, 10);
  const rtt = parseInt(rttMs.value, 10) || 100;
  const steps: FlowStepResult[] = [];
  const startTime = performance.now();
  let rtt0100 = 0;
  let rtt0200 = 0;
  let appliedConditions: string[] = [];

  try {
    currentStep.value = "send-0100";
    const conn = await checkConnectivity(host.value.trim(), portNum, Math.min(rtt, 5000));
    if (!conn.ok) {
      error.value = `Connection failed: ${conn.error}`;
      running.value = false;
      currentStep.value = null;
      return;
    }

    const msg0100 = generateMessage("0100", elements0100.value, "none", definition.definitions);
    steps.push({
      step: "send-0100",
      label: "Send 0100",
      timestamp: performance.now(),
      rawSent: msg0100.raw,
      parsed: parseMessage(msg0100.raw, "none", definition.definitions),
    });

    currentStep.value = "recv-0110";
    const resp0110 = await sendTcpMessage(host.value.trim(), portNum, msg0100.raw, rtt);
    const body0110 = resp0110.raw.length > 4 ? resp0110.raw.substring(4) : resp0110.raw;
    const parsed0110 =
      body0110.length >= 20
        ? parseMessage(body0110, "none", definition.definitions)
        : null;
    rtt0100 = resp0110.responseTime;
    steps.push({
      step: "recv-0110",
      label: "Receive 0110",
      timestamp: performance.now(),
      rawReceived: resp0110.raw,
      parsed: parsed0110 ?? undefined,
      responseTime: resp0110.responseTime,
    });

    if (delayMs.value > 0) {
      currentStep.value = "delay";
      await new Promise((resolve) => setTimeout(resolve, delayMs.value));
      steps.push({
        step: "delay",
        label: `Delay ${delayMs.value}ms`,
        timestamp: performance.now(),
      });
    }

    currentStep.value = "send-0200";
    const { elements: elems0200, applied } = buildFlowElements(
      elements0100.value,
      followUpChanges.value,
      parsed0110 ??
        ({ mti: "", dataElements: {}, bitmap: "", bitmapBinary: "", raw: "", errors: [] } as ParsedMessage),
    );
    appliedConditions = applied;

    const msg0200 = generateMessage(followUpMti.value, elems0200, "none", definition.definitions);
    steps.push({
      step: "send-0200",
      label: "Send 0200",
      timestamp: performance.now(),
      rawSent: msg0200.raw,
      parsed: parseMessage(msg0200.raw, "none", definition.definitions),
    });

    currentStep.value = "recv-0210";
    const resp0210 = await sendTcpMessage(host.value.trim(), portNum, msg0200.raw, rtt);
    const body0210 = resp0210.raw.length > 4 ? resp0210.raw.substring(4) : resp0210.raw;
    const parsed0210 =
      body0210.length >= 20
        ? parseMessage(body0210, "none", definition.definitions)
        : null;
    rtt0200 = resp0210.responseTime;
    steps.push({
      step: "recv-0210",
      label: "Receive 0210",
      timestamp: performance.now(),
      rawReceived: resp0210.raw,
      parsed: parsed0210 ?? undefined,
      responseTime: resp0210.responseTime,
    });

    results.value = {
      steps,
      totalTimeMs: Math.round((performance.now() - startTime) * 10) / 10,
      rtt0100,
      rtt0200,
      delayApplied: delayMs.value,
      conditionsApplied: appliedConditions,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Flow test failed";
    if (steps.length > 0) {
      steps[steps.length - 1].error = msg;
      results.value = {
        steps,
        totalTimeMs: Math.round((performance.now() - startTime) * 10) / 10,
        rtt0100,
        rtt0200,
        delayApplied: delayMs.value,
        conditionsApplied: appliedConditions,
      };
    } else {
      error.value = msg;
    }
  } finally {
    running.value = false;
    currentStep.value = null;
  }
}

function handleReset() {
  elements0100.value = [];
  selectedDE.value = 2;
  deValue.value = "";
  followUpMti.value = "0200";
  followUpChanges.value = [];
  followUpSelectedDE.value = 39;
  followUpDeValue.value = "";
  delayMs.value = 0;
  conditions.value = [];
  results.value = null;
  error.value = null;
  expandedSteps.value = new Set();
  rawImport.value = "";
  rawImportError.value = null;
}
</script>

<style scoped>
.ft-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
}

@media (min-width: 1024px) {
  .ft-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.left-col,
.right-col {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}

.card {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
  padding: 0.875rem 1rem;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0 0 0.625rem;
  color: var(--p-text-color);
}

.sub-title {
  font-size: 0.9375rem;
  font-weight: 600;
  margin: 0.5rem 0 0.25rem;
}

.conn-grid {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 0.625rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-top: 0.5rem;
  min-width: 0;
}

.field:first-child {
  margin-top: 0;
}

.lbl {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  font-weight: 500;
}

.full { width: 100%; }
.flex-1 { flex: 1; }
.mono { font-family: ui-monospace, SFMono-Regular, monospace; }
.small { font-size: 0.78125rem; }
.accent { color: var(--p-primary-color); font-weight: 600; }

.hint {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  margin: 0;
}

.hint.inline {
  display: inline;
  margin-left: 0.5rem;
}

.row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin-top: 0.5rem;
}

.raw-import {
  margin-top: 0;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  border-radius: 8px;
  padding: 0.625rem 0.75rem;
  margin-bottom: 0.75rem;
}

.err {
  color: var(--p-red-500);
  font-size: 0.78125rem;
}

.elements-block {
  margin-top: 0.75rem;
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

.collapsible-body {
  margin-top: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.fup-input {
  width: 8rem;
}

.changes-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.change-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.375rem 0.5rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  border-radius: 4px;
  font-size: 0.9375rem;
}

.conditions-list {
  margin-top: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.condition-card {
  padding: 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.cond-grid {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  gap: 0.5rem;
  align-items: center;
}

.cond-arrow {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  font-weight: 600;
}

.cond-remove {
  display: flex;
  justify-content: flex-end;
}

.action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-top: 0.25rem;
}

.stats-summary {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem 1rem;
  font-size: 0.9375rem;
  margin-bottom: 0.75rem;
}

.conditions-applied {
  background: color-mix(in srgb, var(--p-cyan-500) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-cyan-500) 30%, transparent);
  border-radius: var(--p-border-radius-md);
  padding: 0.5rem 0.75rem;
  margin-bottom: 0.75rem;
}

.conditions-applied ul {
  margin: 0.25rem 0 0;
  padding-left: 1.25rem;
}

.steps {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.step {
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  overflow: hidden;
}

.step.error {
  border-color: color-mix(in srgb, var(--p-red-500) 40%, transparent);
}

.step-head {
  padding: 0.5rem 0.75rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  font-size: 0.9375rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
}

.step-dot {
  font-size: 0.78125rem;
  margin-right: 0.5rem;
  color: var(--p-primary-color);
}

.step-body {
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.raw-msg {
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 0.78125rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  padding: 0.5rem;
  border-radius: 4px;
  overflow-x: auto;
  word-break: break-all;
  white-space: pre-wrap;
  margin: 0;
}

.empty-state {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  padding: 2rem;
  text-align: center;
  opacity: 0.5;
}
</style>
