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
        <button class="collapsible-head" @click="showRules = !showRules">
          <span>0200 Rules ({{ rules.length }})</span>
          <i :class="['pi', showRules ? 'pi-chevron-up' : 'pi-chevron-down']" />
        </button>
        <div v-if="showRules" class="collapsible-body">
          <div class="conn-grid">
            <div class="field">
              <label class="lbl">Base MTI</label>
              <InputText :model-value="baseMti" maxlength="4" size="small" class="full mono"
                @update:model-value="(v) => baseMti = (v ?? '').replace(/[^0-9]/g, '').slice(0, 4)" />
            </div>
            <div class="field">
              <label class="lbl">Delay (ms)</label>
              <InputNumber v-model="delayMs" :min="0" :max="60000" size="small" class="full" />
            </div>
          </div>

          <p class="hint">
            Rules run top-to-bottom on the 0110 response to build the 0200.
            <span class="mono">Always</span> rules apply unconditionally;
            <span class="mono">When</span> rules apply on match.
          </p>

          <!-- Composer -->
          <div class="rule-composer">
            <span class="composer-title">{{ editingRuleId ? "Edit rule" : "Build rule" }}</span>
            <div class="composer-row">
              <span class="rule-chip">When</span>
              <Select
                v-model="draft.when"
                :options="[
                  { value: 'always', label: 'Always' },
                  { value: 'match', label: 'When…' },
                ]"
                option-label="label"
                option-value="value"
                size="small"
                class="rule-when"
              />

              <template v-if="draft.when === 'match'">
                <Select
                  :model-value="fieldToken(draft.sourceKind, draft.sourceDE)"
                  :options="fieldOptions"
                  option-label="label"
                  option-value="value"
                  filter
                  size="small"
                  class="rule-field"
                  @update:model-value="(v) => setDraftField('source', v)"
                />
                <Select
                  v-model="draft.operator"
                  :options="[
                    { value: 'equals', label: '==' },
                    { value: 'not-equals', label: '!=' },
                  ]"
                  option-label="label"
                  option-value="value"
                  size="small"
                  class="rule-op"
                />
                <InputText
                  v-model="draft.sourceValue"
                  placeholder="value"
                  size="small"
                  class="rule-val mono"
                />
              </template>

              <span class="rule-chip">Set</span>
              <Select
                :model-value="fieldToken(draft.targetKind, draft.targetDE)"
                :options="fieldOptions"
                option-label="label"
                option-value="value"
                filter
                size="small"
                class="rule-field"
                @update:model-value="(v) => setDraftField('target', v)"
              />

              <Select
                v-if="draft.when === 'match'"
                v-model="draft.action"
                :options="[
                  { value: 'set', label: 'Set to' },
                  { value: 'copy', label: 'Copy source' },
                ]"
                option-label="label"
                option-value="value"
                size="small"
                class="rule-action"
              />
              <span v-else class="rule-eq">=</span>

              <InputText
                v-if="draft.when === 'always' || draft.action === 'set'"
                v-model="draft.value"
                placeholder="value"
                size="small"
                class="rule-val mono"
              />
            </div>
            <div class="composer-actions">
              <Button v-if="editingRuleId" size="small" severity="secondary" outlined
                label="Cancel" @click="cancelRuleEdit" />
              <Button size="small"
                :icon="editingRuleId ? 'pi pi-check' : 'pi pi-plus'"
                :label="editingRuleId ? 'Save' : 'Add Rule'"
                @click="saveDraft" />
            </div>
          </div>

          <!-- Committed rules -->
          <div v-if="rules.length > 0" class="rules-list">
            <div
              v-for="(rule, idx) in rules"
              :key="rule.id"
              class="rule-row"
              :class="{ editing: editingRuleId === rule.id }"
            >
              <span class="rule-num">#{{ idx + 1 }}</span>
              <span class="rule-text">
                <template v-if="rule.when === 'always'">
                  <span class="rule-chip">Always</span>
                </template>
                <template v-else>
                  <span class="rule-chip">When</span>
                  <span class="mono accent">{{ fieldLabel(rule.sourceKind, rule.sourceDE) }}</span>
                  <span class="rule-op-text">{{ rule.operator === "equals" ? "==" : "!=" }}</span>
                  <span class="mono">"{{ rule.sourceValue }}"</span>
                </template>
                <i class="pi pi-arrow-right rule-sep" />
                <span class="rule-chip">Set</span>
                <span class="mono accent">{{ fieldLabel(rule.targetKind, rule.targetDE) }}</span>
                <span class="rule-eq">=</span>
                <template v-if="rule.when === 'match' && rule.action === 'copy'">
                  <span class="hint inline">copy source</span>
                </template>
                <template v-else>
                  <span class="mono">"{{ rule.value }}"</span>
                </template>
              </span>
              <span class="rule-actions">
                <Button size="small" text icon="pi pi-pencil" @click="startEditRule(rule.id)" />
                <Button size="small" text severity="danger" icon="pi pi-trash" @click="removeRule(rule.id)" />
              </span>
            </div>
          </div>
          <p v-else class="empty-rules">
            No rules — output 0200 mirrors the 0100 template.
          </p>

          <div v-if="ruleWarnings.length > 0" class="rule-warnings">
            <div
              v-for="(w, i) in ruleWarnings"
              :key="i"
              class="rule-warn"
              :class="w.severity"
            >
              <i :class="['pi', w.severity === 'dead' ? 'pi-exclamation-triangle' : 'pi-info-circle']" />
              <span>{{ w.message }}</span>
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
          <h4 class="sub-title">Rules Applied</h4>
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
        <p>Build a 0100 request, optionally add 0200 rules, then click "Run Flow Test"</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import {
  generateMessage,
  parseMessage,
  type DataElementEntry,
  type MessageLengthType,
  type ParsedMessage,
} from "#shared/utils/iso8583";
import { sendTcpMessage, checkConnectivity } from "@/lib/tcp-service";
import { useDefinitionStore } from "@/stores/definition";

interface FlowRule {
  id: string;
  // WHEN (condition)
  when: "always" | "match";
  sourceKind: "mti" | "de";
  sourceDE: number; // used when sourceKind === "de"
  operator: "equals" | "not-equals";
  sourceValue: string;
  // SET (action)
  targetKind: "mti" | "de";
  targetDE: number; // used when targetKind === "de"
  action: "copy" | "set"; // "copy" only meaningful when when === "match"
  value: string; // used when action === "set"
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

const baseMti = ref("0200");
const delayMs = ref(0);

const rules = ref<FlowRule[]>([]);
const showRules = ref(true);
let ruleId = 0;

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

// MTI + every DE as a single Select option list (MTI first).
const fieldOptions = computed(() => [
  { label: "MTI", value: "mti" },
  ...availableElements.value.map((de) => ({
    label: de.label,
    value: `de:${de.id}`,
  })),
]);

function fieldToken(kind: "mti" | "de", de: number): string {
  return kind === "mti" ? "mti" : `de:${de}`;
}

function parseFieldToken(token: string): { kind: "mti" | "de"; de?: number } {
  return token === "mti"
    ? { kind: "mti" }
    : { kind: "de", de: Number(token.slice(3)) };
}

function fieldLabel(kind: "mti" | "de", de: number): string {
  return kind === "mti" ? "MTI" : `DE${de}`;
}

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

function nextUnusedDE(): number {
  const used = new Set(
    rules.value.filter((r) => r.targetKind === "de").map((r) => r.targetDE),
  );
  const next = Object.values(definition.definitions).find((de) => !used.has(de.id));
  return next ? next.id : 39;
}

function makeDraft(): Omit<FlowRule, "id"> {
  return {
    when: "always",
    sourceKind: "de",
    sourceDE: 39,
    operator: "equals",
    sourceValue: "",
    targetKind: "de",
    targetDE: nextUnusedDE(),
    action: "set",
    value: "",
  };
}

const draft = reactive(makeDraft());
const editingRuleId = ref<string | null>(null);

function resetDraft() {
  Object.assign(draft, makeDraft());
}

function setDraftField(slot: "source" | "target", token: string) {
  const parsed = parseFieldToken(token);
  if (slot === "source") {
    draft.sourceKind = parsed.kind;
    if (parsed.de !== undefined) draft.sourceDE = parsed.de;
  } else {
    draft.targetKind = parsed.kind;
    if (parsed.de !== undefined) draft.targetDE = parsed.de;
  }
}

function saveDraft() {
  if (editingRuleId.value) {
    const id = editingRuleId.value;
    rules.value = rules.value.map((r) => (r.id === id ? { ...draft, id } : r));
    editingRuleId.value = null;
  } else {
    rules.value = [...rules.value, { ...draft, id: `rule-${++ruleId}` }];
  }
  resetDraft();
}

function startEditRule(id: string) {
  const rule = rules.value.find((r) => r.id === id);
  if (!rule) return;
  const { id: _omit, ...rest } = rule;
  Object.assign(draft, rest);
  editingRuleId.value = id;
}

function cancelRuleEdit() {
  editingRuleId.value = null;
  resetDraft();
}

function removeRule(id: string) {
  rules.value = rules.value.filter((r) => r.id !== id);
  if (editingRuleId.value === id) cancelRuleEdit();
}

// Non-blocking static analysis: flag rules that target the same field.
// Rules run top-to-bottom, last write wins, and conditions read the 0110
// response — so a rule is "dead" only when a LATER unconditional ("Always")
// rule overwrites the same field every time.
const ruleWarnings = computed(() => {
  const warnings: { severity: "dead" | "overlap"; message: string }[] = [];
  const groups = new Map<string, number[]>();
  rules.value.forEach((r, i) => {
    const key = r.targetKind === "mti" ? "mti" : `de:${r.targetDE}`;
    const arr = groups.get(key) ?? [];
    arr.push(i);
    groups.set(key, arr);
  });

  for (const idxs of groups.values()) {
    if (idxs.length < 2) continue;
    const first = rules.value[idxs[0]];
    const field = fieldLabel(first.targetKind, first.targetDE);

    let lastAlwaysIdx = -1;
    for (const i of idxs) if (rules.value[i].when === "always") lastAlwaysIdx = i;

    for (const i of idxs.filter((i) => i < lastAlwaysIdx)) {
      warnings.push({
        severity: "dead",
        message: `Rule #${i + 1} never applies — ${field} is unconditionally overwritten by the later "Always" rule #${lastAlwaysIdx + 1}.`,
      });
    }

    const live = idxs.filter((i) => i >= lastAlwaysIdx);
    if (live.length >= 2) {
      const nums = live.map((i) => `#${i + 1}`).join(", ");
      warnings.push({
        severity: "overlap",
        message: `${field} is set by rules ${nums} — later matches override earlier ones.`,
      });
    }
  }
  return warnings;
});

function toggleStep(key: string) {
  const next = new Set(expandedSteps.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expandedSteps.value = next;
}

function buildFlow(
  base: DataElementEntry[],
  parsed0110: ParsedMessage,
): { elements: DataElementEntry[]; mti: string; applied: string[] } {
  const map = new Map<number, string>();
  for (const el of base) map.set(el.id, el.value);
  let mti = baseMti.value;

  const applied: string[] = [];
  for (const rule of rules.value) {
    const srcVal =
      rule.sourceKind === "mti"
        ? parsed0110.mti
        : parsed0110.dataElements[rule.sourceDE];

    let matches = rule.when === "always";
    if (rule.when === "match") {
      if (srcVal === undefined) continue;
      matches =
        rule.operator === "equals"
          ? srcVal === rule.sourceValue
          : srcVal !== rule.sourceValue;
    }
    if (!matches) continue;

    const setVal =
      rule.when === "match" && rule.action === "copy" ? srcVal ?? "" : rule.value;
    if (rule.targetKind === "mti") mti = setVal;
    else map.set(rule.targetDE, setVal);

    const target = fieldLabel(rule.targetKind, rule.targetDE);
    if (rule.when === "always") {
      applied.push(`Always → Set ${target} = "${setVal}"`);
    } else {
      const source = fieldLabel(rule.sourceKind, rule.sourceDE);
      const op = rule.operator === "equals" ? "==" : "!=";
      applied.push(
        `${source} ${op} "${rule.sourceValue}" → Set ${target} = "${setVal}"`,
      );
    }
  }

  const elements = Array.from(map.entries())
    .map(([id, value]) => ({ id, value }))
    .sort((a, b) => a.id - b.id);
  return { elements, mti, applied };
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
    const { elements: elems0200, mti: mti0200, applied } = buildFlow(
      elements0100.value,
      parsed0110 ??
        ({ mti: "", dataElements: {}, bitmap: "", bitmapBinary: "", raw: "", errors: [] } as ParsedMessage),
    );
    appliedConditions = applied;

    const msg0200 = generateMessage(mti0200, elems0200, "none", definition.definitions);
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
  baseMti.value = "0200";
  delayMs.value = 0;
  rules.value = [];
  editingRuleId.value = null;
  resetDraft();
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

.rules-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.rule-composer {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
  border-radius: 8px;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
}

.composer-title {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}

.composer-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
}

.composer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

.rules-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.rule-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.625rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
}

.rule-row.editing {
  border-color: var(--p-primary-color);
  box-shadow: 0 0 0 1px var(--p-primary-color);
}

.rule-num {
  font-size: 0.7rem;
  font-weight: 700;
  color: var(--p-text-muted-color);
  flex-shrink: 0;
  width: 1.5rem;
}

.rule-text {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.9375rem;
  min-width: 0;
}

.rule-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.rule-sep {
  font-size: 0.75rem;
  color: var(--p-text-muted-color);
  margin: 0 0.1rem;
}

.rule-op-text {
  color: var(--p-text-muted-color);
  font-weight: 600;
}

.rule-chip {
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--p-text-muted-color);
}

.rule-eq {
  font-weight: 600;
  color: var(--p-text-muted-color);
}

.rule-when { width: 7rem; }
.rule-field { flex: 1 1 9rem; min-width: 8rem; }
.rule-op { width: 4.5rem; }
.rule-action { width: 8rem; }
.rule-val { width: 7rem; }

.empty-rules {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  margin: 0;
  font-style: italic;
}

.rule-warnings {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.rule-warn {
  display: flex;
  align-items: flex-start;
  gap: 0.4rem;
  font-size: 0.8125rem;
  line-height: 1.35;
  padding: 0.4rem 0.55rem;
  border-radius: 6px;
}

.rule-warn i {
  margin-top: 0.1rem;
  flex-shrink: 0;
}

.rule-warn.dead {
  background: color-mix(in srgb, var(--p-red-500) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-red-500) 28%, transparent);
}

.rule-warn.dead i {
  color: var(--p-red-500);
}

.rule-warn.overlap {
  background: color-mix(in srgb, var(--p-yellow-500) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-yellow-500) 30%, transparent);
}

.rule-warn.overlap i {
  color: var(--p-yellow-600);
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
