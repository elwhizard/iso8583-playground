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
        <h3 class="section-title">
          Authorization
          <span class="mti-pair mono">{{ authMti }} → {{ authResponseMti || "any" }}</span>
        </h3>

        <div class="conn-grid">
          <div class="field">
            <label class="lbl">Request MTI</label>
            <InputText :model-value="authMti" maxlength="4" size="small" class="full mono"
              @update:model-value="(v) => authMti = mti(v)" />
          </div>
          <div class="field">
            <label class="lbl">Expect Response</label>
            <InputText :model-value="authResponseMti" maxlength="4" size="small" class="full mono"
              placeholder="any"
              @update:model-value="(v) => authResponseMti = mti(v)" />
          </div>
        </div>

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
          <span>
            Financial
            <span class="mti-pair mono">{{ baseMti }} → {{ baseResponseMti || "any" }}</span>
            <span v-if="rules.length > 0" class="hint inline">{{ rules.length }} rules</span>
          </span>
          <i :class="['pi', showRules ? 'pi-chevron-up' : 'pi-chevron-down']" />
        </button>
        <div v-if="showRules" class="collapsible-body">
          <div class="conn-grid">
            <div class="field">
              <label class="lbl">Request MTI</label>
              <InputText :model-value="baseMti" maxlength="4" size="small" class="full mono"
                @update:model-value="(v) => baseMti = mti(v)" />
            </div>
            <div class="field">
              <label class="lbl">Expect Response</label>
              <InputText :model-value="baseResponseMti" maxlength="4" size="small" class="full mono"
                placeholder="any"
                @update:model-value="(v) => baseResponseMti = mti(v)" />
            </div>
            <div class="field">
              <label class="lbl">Delay (ms)</label>
              <InputNumber v-model="delayMs" :min="0" :max="60000" size="small" class="full" />
            </div>
          </div>

          <FlowRuleEditor
            :rules="rules"
            id-prefix="fin"
            hint="Rules run top-to-bottom against the authorization response to build this request. Fields no rule touches are inherited from the authorization."
            empty-text="No rules — this request mirrors the authorization."
            @update:rules="(v) => rules = v"
          />
        </div>
      </div>

      <div class="card">
        <button class="collapsible-head" @click="showReversal = !showReversal">
          <span>
            Reversal
            <span v-if="reversalEnabled" class="mti-pair mono">
              {{ reversalMti }} → {{ reversalResponseMti || "any" }}
            </span>
            <span v-else class="hint inline">not sent</span>
          </span>
          <i :class="['pi', showReversal ? 'pi-chevron-up' : 'pi-chevron-down']" />
        </button>
        <div v-if="showReversal" class="collapsible-body">
          <div class="check-row">
            <Checkbox v-model="reversalEnabled" :binary="true" input-id="ft-reversal-enabled" />
            <label for="ft-reversal-enabled">Send a reversal after the financial transaction</label>
          </div>

          <template v-if="reversalEnabled">
            <div class="conn-grid">
              <div class="field">
                <label class="lbl">Request MTI</label>
                <InputText :model-value="reversalMti" maxlength="4" size="small" class="full mono"
                  @update:model-value="(v) => reversalMti = mti(v)" />
              </div>
              <div class="field">
                <label class="lbl">Expect Response</label>
                <InputText :model-value="reversalResponseMti" maxlength="4" size="small" class="full mono"
                  placeholder="any"
                  @update:model-value="(v) => reversalResponseMti = mti(v)" />
              </div>
              <div class="field">
                <label class="lbl">Delay (ms)</label>
                <InputNumber v-model="reversalDelayMs" :min="0" :max="60000" size="small" class="full" />
              </div>
            </div>

            <div class="conn-grid">
              <div class="field span-2">
                <label class="lbl">Send reversal</label>
                <Select
                  v-model="reversalTrigger"
                  :options="TRIGGER_OPTIONS"
                  option-label="label"
                  option-value="value"
                  size="small"
                  class="full"
                />
              </div>
              <div class="field">
                <label class="lbl">Approved DE39</label>
                <InputText v-model="approvedCode" maxlength="3" size="small" class="full mono" />
              </div>
            </div>
            <p class="hint">{{ TRIGGER_HINTS[reversalTrigger] }}</p>

            <div class="check-row">
              <Checkbox v-model="reversalBuildDe90" :binary="true" input-id="ft-de90" />
              <label for="ft-de90">
                Build DE90 from the original message
                <span class="hint inline">MTI + DE11 + DE7 + DE32 + DE33</span>
              </label>
            </div>

            <FlowRuleEditor
              :rules="reversalRules"
              id-prefix="rev"
              hint="Rules run against the financial response. DE11, DE37 and DE4 are inherited from the financial request automatically — add rules only for what must differ."
              empty-text="No rules — the reversal inherits the financial request unchanged."
              @update:rules="(v) => reversalRules = v"
            />
          </template>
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
        <h3 class="section-title">Currently {{ currentStep }}</h3>
        <ProgressBar mode="indeterminate" style="height: 0.5rem" />
      </div>

      <div v-if="results" class="card">
        <h3 class="section-title">Flow Results</h3>

        <!-- Flow strip: the whole run at a glance, exchange by exchange. -->
        <div class="flow-strip">
          <template v-for="(exchange, i) in results.exchanges" :key="exchange.key">
            <i v-if="i > 0" class="pi pi-angle-right strip-sep" />
            <div class="strip-exchange" :class="exchange.verdict" :title="exchange.skipReason || exchange.label">
              <span class="strip-mti mono">{{ exchange.requestMti }}</span>
              <i class="pi pi-arrow-right strip-arrow" />
              <span class="strip-mti mono">{{ exchange.responseMti ?? "—" }}</span>
              <span class="strip-verdict">{{ VERDICT_LABELS[exchange.verdict] }}</span>
              <span v-if="exchange.rttMs > 0" class="strip-rtt mono">{{ exchange.rttMs }}ms</span>
            </div>
          </template>
        </div>

        <p v-for="exchange in skippedExchanges" :key="`skip-${exchange.key}`" class="skip-note">
          <i class="pi pi-info-circle" />
          <span>{{ exchange.label }} not sent — {{ exchange.skipReason }}</span>
        </p>

        <div class="stats-summary">
          <div><span class="hint">Total Time </span><strong class="mono">{{ results.totalTimeMs }}ms</strong></div>
          <div v-for="exchange in sentExchanges" :key="`rtt-${exchange.key}`">
            <span class="hint">RTT {{ exchange.requestMti }} </span>
            <strong class="mono">{{ exchange.rttMs }}ms</strong>
          </div>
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
            :key="`${step.key}-${idx}`"
            class="step"
            :class="{ error: !!step.error }"
          >
            <div class="step-head" @click="toggleStep(`${step.key}-${idx}`)">
              <span>
                <i class="pi pi-circle-fill step-dot" />
                <strong>{{ step.label }}</strong>
                <span v-if="step.responseTime" class="hint inline">{{ step.responseTime }}ms</span>
                <span v-if="step.verdict" class="verdict-chip" :class="step.verdict">
                  {{ VERDICT_LABELS[step.verdict] }}
                </span>
              </span>
              <i :class="['pi', expandedSteps.has(`${step.key}-${idx}`) ? 'pi-chevron-up' : 'pi-chevron-down']" />
            </div>
            <div v-if="expandedSteps.has(`${step.key}-${idx}`)" class="step-body">
              <div v-if="step.rawSent">
                <p class="hint">Sent:</p>
                <pre class="raw-msg">{{ step.rawSent }}</pre>
              </div>
              <div v-if="step.rawReceived">
                <p class="hint">Received:</p>
                <pre class="raw-msg">{{ step.rawReceived }}</pre>
              </div>
              <div v-if="step.provenance && step.provenance.size > 0" class="legend">
                <span class="prov-key rule" />Set by rule
                <span class="prov-key de90" />Built DE90
                <span class="prov-key inherited" />Inherited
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
              <div v-if="step.generateErrors && step.generateErrors.length > 0" class="err">
                <p v-for="(e, i) in step.generateErrors" :key="i">{{ e }}</p>
              </div>
              <div v-if="step.error" class="err">{{ step.error }}</div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="!results && !running && !error" class="empty-state">
        <p>Build an authorization request, optionally add rules and a reversal, then click "Run Flow Test"</p>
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
import {
  buildDe90,
  buildExchange,
  evaluateResponse,
  reversalSkipReason,
  shouldRunReversal,
  stripLengthHeader,
  type FieldSource,
  type FlowRule,
  type ExchangeKey,
  type ExchangeOutcome,
  type ExchangeVerdict,
  type ReversalTrigger,
} from "@/lib/flow-test";
import { sendTcpMessage, checkConnectivity } from "@/lib/tcp-service";
import { useDefinitionStore } from "@/stores/definition";

/** An exchange either ran and got a verdict, or never ran at all. */
type ExchangeStatus = ExchangeVerdict | "skipped";

interface FlowStepResult {
  key: string;
  label: string;
  timestamp: number;
  rawSent?: string;
  rawReceived?: string;
  parsed?: ParsedMessage;
  provenance?: Map<number, FieldSource>;
  responseTime?: number;
  verdict?: ExchangeVerdict;
  generateErrors?: string[];
  error?: string;
}

interface FlowExchangeResult {
  key: ExchangeKey;
  label: string;
  requestMti: string;
  responseMti: string | null;
  rttMs: number;
  verdict: ExchangeStatus;
  skipReason?: string;
}

interface FlowResults {
  steps: FlowStepResult[];
  exchanges: FlowExchangeResult[];
  totalTimeMs: number;
  delayApplied: number;
  conditionsApplied: string[];
}

/** What an exchange needs in order to run. One shape for all three. */
interface ExchangeSpec {
  key: ExchangeKey;
  label: string;
  mti: string;
  expectedResponseMti: string;
  rules: FlowRule[];
  delayMs: number;
  /** Reversal only: stamp DE90 from the original message. */
  de90From?: { mti: string; elements: DataElementEntry[] };
}

const VERDICT_LABELS: Record<ExchangeStatus, string> = {
  ok: "OK",
  declined: "Declined",
  "mti-mismatch": "Wrong MTI",
  "no-response": "No response",
  skipped: "Skipped",
};

const TRIGGER_OPTIONS: { value: ReversalTrigger; label: string }[] = [
  { value: "always", label: "Always" },
  { value: "on-decline", label: "On decline" },
  { value: "on-timeout", label: "On timeout" },
  { value: "never", label: "Never" },
];

const TRIGGER_HINTS: Record<ReversalTrigger, string> = {
  always: "The reversal is sent after every financial transaction, whatever the response.",
  "on-decline": "The reversal is sent only when DE39 comes back different from the approved code.",
  "on-timeout": "The reversal is sent only when the financial transaction got no usable response.",
  never: "The reversal is never sent — useful for comparing runs without changing the rest of the setup.",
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

const authMti = ref("0100");
const authResponseMti = ref("0110");

const baseMti = ref("0200");
const baseResponseMti = ref("0210");
const delayMs = ref(0);
const rules = ref<FlowRule[]>([]);
const showRules = ref(true);

const reversalEnabled = ref(false);
const reversalMti = ref("0420");
const reversalResponseMti = ref("0430");
const reversalTrigger = ref<ReversalTrigger>("always");
const approvedCode = ref("00");
const reversalDelayMs = ref(0);
const reversalBuildDe90 = ref(true);
const reversalRules = ref<FlowRule[]>([]);
const showReversal = ref(false);

const running = ref(false);
const currentStep = ref<string | null>(null);
const results = ref<FlowResults | null>(null);
const error = ref<string | null>(null);

const expandedSteps = ref(new Set<string>());

const sentExchanges = computed(() =>
  (results.value?.exchanges ?? []).filter((e) => e.verdict !== "skipped"),
);
const skippedExchanges = computed(() =>
  (results.value?.exchanges ?? []).filter((e) => e.verdict === "skipped"),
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

/** MTI inputs accept digits only, four at most. */
function mti(v: string | undefined): string {
  return (v ?? "").replace(/[^0-9]/g, "").slice(0, 4);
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

function toggleStep(key: string) {
  const next = new Set(expandedSteps.value);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  expandedSteps.value = next;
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
  const exchanges: FlowExchangeResult[] = [];
  const conditionsApplied: string[] = [];
  const startTime = performance.now();
  let delayApplied = 0;

  const parse = (body: string) => parseMessage(body, "none", definition.definitions);

  /**
   * Runs one exchange end to end: delay, build, send, judge, record.
   *
   * A send failure is caught and classified as "no-response" rather than
   * thrown, because a timed-out financial transaction is exactly the condition an
   * on-timeout reversal fires on — it has to be an outcome, not an abort.
   */
  async function runExchange(
    spec: ExchangeSpec,
    prevElements: DataElementEntry[],
    prevResponse: ParsedMessage | null,
    inherit: boolean,
  ): Promise<{ elements: DataElementEntry[]; outcome: ExchangeOutcome }> {
    if (spec.delayMs > 0) {
      currentStep.value = "applying delay...";
      await new Promise((resolve) => setTimeout(resolve, spec.delayMs));
      delayApplied += spec.delayMs;
      steps.push({
        key: `${spec.key}-delay`,
        label: `Delay ${spec.delayMs}ms`,
        timestamp: performance.now(),
      });
    }

    // The authorization is the template itself; later exchanges derive from the
    // previous request.
    const built = inherit
      ? buildExchange(prevElements, spec.rules, spec.mti, prevResponse)
      : {
          elements: prevElements,
          mti: spec.mti,
          applied: [] as string[],
          provenance: new Map<number, FieldSource>(
            prevElements.map((e) => [e.id, "inherited" as FieldSource]),
          ),
        };
    conditionsApplied.push(...built.applied);

    let elements = built.elements;
    if (spec.de90From) {
      const value = buildDe90(spec.de90From.mti, spec.de90From.elements);
      elements = [...elements.filter((e) => e.id !== 90), { id: 90, value }].sort(
        (a, b) => a.id - b.id,
      );
      built.provenance.set(90, "de90");
    }

    currentStep.value = `sending ${built.mti}...`;
    const generated = generateMessage(built.mti, elements, "none", definition.definitions);
    steps.push({
      key: `${spec.key}-send`,
      label: `Send ${built.mti} (${spec.label})`,
      timestamp: performance.now(),
      rawSent: generated.raw,
      parsed: parse(generated.raw),
      provenance: built.provenance,
      generateErrors: generated.errors.length > 0 ? generated.errors : undefined,
    });

    currentStep.value = `waiting for ${spec.expectedResponseMti || "response"}...`;
    let outcome: ExchangeOutcome = { parsed: null, verdict: "no-response" };
    let responseTime = 0;
    let rawReceived: string | undefined;
    let sendError: string | undefined;

    try {
      const resp = await sendTcpMessage(host.value.trim(), portNum, generated.raw, rtt);
      rawReceived = resp.raw;
      responseTime = resp.responseTime;
      outcome = evaluateResponse(stripLengthHeader(resp.raw), parse, {
        expectedResponseMti: spec.expectedResponseMti,
        approvedCode: approvedCode.value,
      });
    } catch (err) {
      sendError = err instanceof Error ? err.message : "Send failed";
    }

    steps.push({
      key: `${spec.key}-recv`,
      label: `Receive ${outcome.parsed?.mti ?? (spec.expectedResponseMti || "response")}`,
      timestamp: performance.now(),
      rawReceived,
      parsed: outcome.parsed ?? undefined,
      responseTime,
      verdict: outcome.verdict,
      error: sendError,
    });

    exchanges.push({
      key: spec.key,
      label: spec.label,
      requestMti: built.mti,
      responseMti: outcome.parsed?.mti ?? null,
      rttMs: responseTime,
      verdict: outcome.verdict,
    });

    return { elements, outcome };
  }

  try {
    const conn = await checkConnectivity(host.value.trim(), portNum, Math.min(rtt, 5000));
    if (!conn.ok) {
      error.value = `Connection failed: ${conn.error}`;
      return;
    }

    const auth = await runExchange(
      {
        key: "auth",
        label: "Authorization",
        mti: authMti.value,
        expectedResponseMti: authResponseMti.value,
        rules: [],
        delayMs: 0,
      },
      elements0100.value,
      null,
      false,
    );

    // Without a first response there is nothing to chain from; stop and let the
    // verdict on the authorization explain why rather than sending a financial
    // request blind.
    if (auth.outcome.verdict !== "no-response") {
      const financial = await runExchange(
        {
          key: "financial",
          label: "Financial",
          mti: baseMti.value,
          expectedResponseMti: baseResponseMti.value,
          rules: rules.value,
          delayMs: delayMs.value,
        },
        auth.elements,
        auth.outcome.parsed,
        true,
      );

      if (reversalEnabled.value) {
        if (shouldRunReversal(reversalTrigger.value, financial.outcome)) {
          await runExchange(
            {
              key: "reversal",
              label: "Reversal",
              mti: reversalMti.value,
              expectedResponseMti: reversalResponseMti.value,
              rules: reversalRules.value,
              delayMs: reversalDelayMs.value,
              de90From: reversalBuildDe90.value
                ? { mti: baseMti.value, elements: financial.elements }
                : undefined,
            },
            financial.elements,
            financial.outcome.parsed,
            true,
          );
        } else {
          exchanges.push({
            key: "reversal",
            label: "Reversal",
            requestMti: reversalMti.value,
            responseMti: null,
            rttMs: 0,
            verdict: "skipped",
            skipReason: reversalSkipReason(reversalTrigger.value, financial.outcome),
          });
        }
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Flow test failed";
    if (steps.length > 0) steps[steps.length - 1].error = msg;
    else error.value = msg;
  } finally {
    if (steps.length > 0) {
      results.value = {
        steps,
        exchanges,
        totalTimeMs: Math.round((performance.now() - startTime) * 10) / 10,
        delayApplied,
        conditionsApplied,
      };
    }
    running.value = false;
    currentStep.value = null;
  }
}

function handleReset() {
  elements0100.value = [];
  selectedDE.value = 2;
  deValue.value = "";
  authMti.value = "0100";
  authResponseMti.value = "0110";
  baseMti.value = "0200";
  baseResponseMti.value = "0210";
  delayMs.value = 0;
  rules.value = [];
  reversalEnabled.value = false;
  reversalMti.value = "0420";
  reversalResponseMti.value = "0430";
  reversalTrigger.value = "always";
  reversalRules.value = [];
  reversalDelayMs.value = 0;
  reversalBuildDe90.value = true;
  approvedCode.value = "00";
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

.field.span-2 {
  grid-column: span 2;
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

/* MTI pair beside an exchange's name: identifies it without a counter. */
.mti-pair {
  font-size: 0.8125rem;
  font-weight: 500;
  color: var(--p-text-muted-color);
  margin-left: 0.4rem;
}

.row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  margin-top: 0.5rem;
}

.check-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9375rem;
}

.raw-import {
  margin-top: 0.75rem;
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
  text-align: left;
}

.collapsible-body {
  margin-top: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-top: 0.25rem;
}

/* Flow strip — the whole run, exchange by exchange, above the detail. */
.flow-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  margin-bottom: 0.75rem;
}

.strip-sep {
  color: var(--p-text-muted-color);
  font-size: 0.875rem;
}

.strip-exchange {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0.55rem;
  border-radius: 999px;
  border: 1px solid var(--p-content-border-color);
  font-size: 0.8125rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
}

.strip-exchange.ok {
  border-color: color-mix(in srgb, var(--p-green-500) 45%, transparent);
  background: color-mix(in srgb, var(--p-green-500) 12%, transparent);
}

.strip-exchange.declined,
.strip-exchange.mti-mismatch {
  border-color: color-mix(in srgb, var(--p-yellow-500) 45%, transparent);
  background: color-mix(in srgb, var(--p-yellow-500) 12%, transparent);
}

.strip-exchange.no-response {
  border-color: color-mix(in srgb, var(--p-red-500) 45%, transparent);
  background: color-mix(in srgb, var(--p-red-500) 12%, transparent);
}

.strip-exchange.skipped {
  opacity: 0.55;
  border-style: dashed;
}

.strip-arrow,
.strip-rtt,
.strip-verdict {
  font-size: 0.7rem;
  color: var(--p-text-muted-color);
}

.strip-verdict {
  font-weight: 700;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}

.strip-mti {
  font-weight: 600;
}

.skip-note {
  display: flex;
  align-items: flex-start;
  gap: 0.4rem;
  font-size: 0.8125rem;
  color: var(--p-text-muted-color);
  margin: 0 0 0.5rem;
}

.verdict-chip {
  margin-left: 0.5rem;
  font-size: 0.65rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 0.1rem 0.4rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--p-text-color) 12%, transparent);
}

.verdict-chip.ok {
  background: color-mix(in srgb, var(--p-green-500) 18%, transparent);
  color: var(--p-green-600);
}

.verdict-chip.declined,
.verdict-chip.mti-mismatch {
  background: color-mix(in srgb, var(--p-yellow-500) 20%, transparent);
  color: var(--p-yellow-600);
}

.verdict-chip.no-response {
  background: color-mix(in srgb, var(--p-red-500) 18%, transparent);
  color: var(--p-red-500);
}

.legend {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.7rem;
  color: var(--p-text-muted-color);
}

.prov-key {
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 2px;
  display: inline-block;
  margin-left: 0.5rem;
}

.prov-key.rule { background: var(--p-primary-color); }
.prov-key.de90 { background: var(--p-cyan-500); }
.prov-key.inherited { background: color-mix(in srgb, var(--p-text-color) 25%, transparent); }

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
