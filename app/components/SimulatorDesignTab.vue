<template>
  <div class="sd-grid">
    <!-- Left: Configuration -->
    <div class="left-col">
      <div class="card">
        <label class="card-label">Simulation Name</label>
        <InputText v-model="simName" size="small" class="full" />
      </div>

      <div class="card">
        <label class="card-label">Simulation Parameters</label>
        <div class="param-grid">
          <div class="field">
            <label class="lbl">TPS (Transactions/sec) <span class="lbl-hint">max {{ maxTps }}</span></label>
            <InputNumber v-model="tps" :min="1" :max="maxTps" size="small" class="full" />
          </div>
          <div class="field">
            <label class="lbl">Duration (minutes) <span class="lbl-hint">max {{ maxDurationMinutes }}</span></label>
            <InputNumber v-model="durationMinutes" :min="1" :max="maxDurationMinutes" size="small" class="full" />
          </div>
          <div class="field">
            <label class="lbl">RTT Timeout (ms)</label>
            <InputNumber v-model="rttMs" :min="1" :max="30000" size="small" class="full" />
          </div>
        </div>
        <p class="hint">
          Total transactions: <strong>{{ totalTransactions.toLocaleString() }}</strong>
        </p>

        <div class="divider" />
        <label class="sub-label">Load Profile</label>
        <div class="radio-row">
          <div class="radio-item">
            <RadioButton v-model="loadProfile" input-id="lp-fixed" name="loadProfile" value="fixed" />
            <label for="lp-fixed">Fixed</label>
          </div>
          <div class="radio-item" :class="{ disabled: durationMinutes <= 1 }">
            <RadioButton
              v-model="loadProfile"
              input-id="lp-rampup"
              name="loadProfile"
              value="rampup"
              :disabled="durationMinutes <= 1"
            />
            <label for="lp-rampup">Ramp Up</label>
          </div>
        </div>
        <div v-if="loadProfile === 'rampup'" class="ramp-section">
          <label class="lbl">
            Ramp Up Time: <strong>{{ rampUpMinutes }} min</strong>
            <span class="hint inline">
              ({{ Math.round((rampUpMinutes / durationMinutes) * 100) }}% of duration)
            </span>
          </label>
          <Slider
            v-model="rampUpMinutes"
            :min="1"
            :max="Math.max(1, durationMinutes - 1)"
          />
          <div class="ramp-meta">
            <span class="hint">Starts at 1 TPS</span>
            <span class="hint">Reaches {{ tps }} TPS at {{ rampUpMinutes }} min</span>
          </div>
        </div>
      </div>

      <div class="card">
        <label class="card-label">Request Template</label>
        <div class="field">
          <label class="lbl">MTI</label>
          <InputText
            :model-value="mti"
            maxlength="4"
            placeholder="e.g. 0100"
            size="small"
            class="full mono"
            @update:model-value="onMtiInput"
          />
        </div>

        <div class="raw-import">
          <label class="lbl">Import from Raw ISO 8583 Message</label>
          <Textarea
            v-model="rawImport"
            placeholder="Paste a raw ISO 8583 message to extract MTI and data elements..."
            :rows="3"
            class="full mono"
            @input="rawImportError = null"
          />
          <div class="row">
            <Button
              size="small"
              severity="secondary"
              label="Parse & Import"
              :disabled="!rawImport.trim()"
              @click="handleRawImport"
            />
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
            :placeholder="selectableElements.length === 0 ? 'All data elements added' : 'Select element'"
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
          <p v-if="definition.definitions[selectedDE]" class="hint">
            Format: {{ definition.definitions[selectedDE].format }} |
            Type: {{ definition.definitions[selectedDE].lengthType }} |
            Max: {{ definition.definitions[selectedDE].maxLength }}
          </p>
        </div>
      </div>

      <div v-if="elements.length > 0" class="card">
        <h3 class="section-title">Active Data Elements ({{ elements.length }})</h3>
        <DataElementTable
          :elements="elements"
          :definitions="definition.definitions"
          mode="edit"
          accent-color="blue"
          :editing-id="editingDE"
          :highlighted-id="highlightedDE"
          id-prefix="lt-de-"
          max-height="16rem"
          @start-edit="startEditing"
          @update-value="updateElementValue"
          @commit-edit="commitEdit"
          @cancel-edit="cancelEdit"
          @remove="removeElement"
        />

        <div class="autogen-section">
          <h4 class="autogen-title">Auto-Generate Fields</h4>
          <div class="autogen-list">
            <div v-for="el in elements" :key="el.id" class="autogen-row">
              <template v-if="definition.definitions[el.id]">
                <Checkbox
                  :binary="true"
                  :model-value="isAutoGen(el.id)"
                  :input-id="`ag-${el.id}`"
                  @update:model-value="(v) => toggleAutoGen(el.id, !!v)"
                />
                <label :for="`ag-${el.id}`" class="autogen-label">
                  <span class="mono accent">DE{{ el.id }}</span>
                  <span class="hint inline">{{ definition.definitions[el.id].name }}</span>
                </label>
                <div v-if="isAutoGen(el.id)" class="autogen-controls">
                  <Select
                    :model-value="getConfig(el.id)?.strategy"
                    :options="getAvailableStrategies(definition.definitions[el.id])"
                    size="small"
                    @update:model-value="(v) => updateAutoGenStrategy(el.id, v)"
                  />
                  <InputText
                    v-if="getConfig(el.id)?.strategy === 'luhn-pan'"
                    :model-value="getConfig(el.id)?.bin || ''"
                    placeholder="BIN (6-8 digits)"
                    maxlength="8"
                    size="small"
                    class="bin-input mono"
                    @update:model-value="(v) => updateAutoGenBin(el.id, (v || '').replace(/\D/g, '').slice(0, 8))"
                  />
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <button class="collapsible-head" @click="showFlowSection = !showFlowSection">
          <span>Response Flow (0100 → 0110 → 0200)</span>
          <i :class="['pi', showFlowSection ? 'pi-chevron-up' : 'pi-chevron-down']" />
        </button>
        <div v-if="showFlowSection" class="flow-body">
          <div class="checkbox-row">
            <Checkbox v-model="flowEnabled" :binary="true" input-id="flow-enabled" />
            <label for="flow-enabled">Enable full transaction flow</label>
          </div>
          <template v-if="flowEnabled">
            <div class="param-grid two-col">
              <div class="field">
                <label class="lbl">Expected Response MTI</label>
                <InputText :model-value="responseMti" maxlength="4" size="small" class="full mono"
                  @update:model-value="(v) => responseMti = (v ?? '').replace(/[^0-9]/g, '').slice(0, 4)" />
              </div>
              <div class="field">
                <label class="lbl">Follow-up MTI</label>
                <InputText :model-value="followUpMti" maxlength="4" size="small" class="full mono"
                  @update:model-value="(v) => followUpMti = (v ?? '').replace(/[^0-9]/g, '').slice(0, 4)" />
              </div>
            </div>
            <div class="field">
              <label class="lbl">Fields to Add/Change on {{ followUpMti }}</label>
              <div class="row">
                <Select
                  v-model="followUpSelectedDE"
                  :options="followUpSelectableElements"
                  option-label="label"
                  option-value="id"
                  :disabled="followUpSelectableElements.length === 0"
                  filter
                  size="small"
                  class="flex-1"
                />
                <InputText
                  v-model="followUpDeValue"
                  :maxlength="definition.definitions[followUpSelectedDE]?.maxLength"
                  placeholder="Value"
                  size="small"
                  class="fup-input mono"
                  @keydown.enter="followUpDeValue && addFollowUpElement()"
                />
                <Button
                  size="small"
                  label="Add"
                  :disabled="!followUpDeValue"
                  @click="addFollowUpElement"
                />
              </div>
            </div>
            <div v-if="followUpElements.length > 0" class="fup-list">
              <div v-for="el in followUpElements" :key="el.id" class="fup-row">
                <span>
                  <span class="mono accent">DE{{ el.id }}</span>
                  <span class="hint inline">
                    ({{ definition.definitions[el.id]?.name || "Unknown" }})
                  </span>
                  <span class="mono"> = {{ el.value }}</span>
                </span>
                <div class="fup-actions">
                  <div class="checkbox-row">
                    <Checkbox
                      :binary="true"
                      :model-value="followUpAutoGenFields.includes(el.id)"
                      :input-id="`fup-ag-${el.id}`"
                      @update:model-value="(v) => toggleFollowUpAutoGen(el.id, !!v)"
                    />
                    <label :for="`fup-ag-${el.id}`" class="hint">auto-gen</label>
                  </div>
                  <Button
                    size="small"
                    text
                    severity="danger"
                    icon="pi pi-times"
                    @click="removeFollowUpElement(el.id)"
                  />
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>

      <div class="action-row">
        <Button
          label="Reset"
          severity="secondary"
          outlined
          size="small"
          @click="showResetConfirm = true"
        />
        <div class="action-row-right">
          <Button
            label="Save Definition"
            severity="secondary"
            outlined
            size="small"
            :disabled="elements.length === 0"
            @click="handleSave"
          />
          <Button
            label="Run Simulation"
            size="small"
            :disabled="elements.length === 0"
            @click="handleRunTest"
          />
        </div>
      </div>

      <p v-if="limitError" class="err">{{ limitError }}</p>

      <AppConfirmDialog
        :open="showResetConfirm"
        title="Reset Simulator Design"
        message="This will clear all simulation configuration, data elements, and response flow settings. Are you sure?"
        @confirm="handleReset"
        @cancel="showResetConfirm = false"
      />
    </div>

    <!-- Right: Preview -->
    <div class="right-col">
      <div class="card">
        <h3 class="section-title">Load Existing</h3>
        <input
          ref="fileInputEl"
          type="file"
          accept=".json"
          style="display: none"
          @change="handleLoad"
        >
        <Button
          label="Load Definition File (.json)"
          severity="secondary"
          outlined
          size="small"
          icon="pi pi-upload"
          class="full"
          @click="fileInputEl?.click()"
        />
        <p v-if="loadError" class="err">{{ loadError }}</p>
      </div>

      <div class="card">
        <h3 class="section-title">Simulation Summary</h3>
        <div class="summary">
          <div class="sum-row"><span class="hint">Name:</span><span>{{ simName }}</span></div>
          <div class="sum-row"><span class="hint">Target TPS:</span><span class="mono">{{ tps }}</span></div>
          <div class="sum-row">
            <span class="hint">Load Profile:</span>
            <span class="mono cap">
              {{ loadProfile === "rampup" ? `Ramp Up (${rampUpMinutes} min)` : "Fixed" }}
            </span>
          </div>
          <div class="sum-row"><span class="hint">Duration:</span><span class="mono">{{ durationMinutes }} min</span></div>
          <div class="sum-row"><span class="hint">RTT Timeout:</span><span class="mono">{{ rttMs }} ms</span></div>
          <div class="sum-row"><span class="hint">Total Transactions:</span><strong>{{ totalTransactions.toLocaleString() }}</strong></div>
          <div class="sum-row"><span class="hint">Request MTI:</span><span class="mono">{{ mti }}</span></div>
          <div class="sum-row"><span class="hint">Data Elements:</span><span>{{ elements.length }}</span></div>
          <div class="sum-row"><span class="hint">Auto-Gen Fields:</span><span>{{ autoGenFields.length }}</span></div>
          <div class="sum-row">
            <span class="hint">Response Flow:</span>
            <span :class="flowEnabled ? 'success' : 'muted'">
              {{ flowEnabled ? `${mti} → ${responseMti} → ${followUpMti}` : "Disabled" }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="samplePreview" class="card">
        <h3 class="section-title">Sample Message Preview</h3>
        <Message v-if="samplePreview.errors.length > 0" severity="warn" :closable="false">
          <p v-for="(err, i) in samplePreview.errors" :key="i" class="small">{{ err }}</p>
        </Message>
        <pre class="raw-msg">{{ samplePreview.raw }}</pre>
        <p class="hint">Length: {{ samplePreview.raw.length }} characters</p>
      </div>
      <div v-else class="empty-state">
        <p>Add data elements to see a sample message preview</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { checkLoadLimits } from "#shared/utils/simulator-limits";
import {
  generateMessage,
  parseMessage,
  type DataElementEntry,
  type MessageLengthType,
} from "#shared/utils/iso8583";
import {
  generateFieldValue,
  getDefaultStrategy,
  getAvailableStrategies,
} from "#shared/utils/field-generators";
import { saveSimulatorFile, loadSimulatorFile } from "@/lib/simulator-file";
import type {
  SimulatorDefinition,
  AutoGenFieldConfig,
  AutoGenStrategy,
} from "#shared/utils/simulator-types";
import { useDefinitionStore } from "@/stores/definition";

const emit = defineEmits<{ runSimulation: [definition: SimulatorDefinition] }>();
const definition = useDefinitionStore();

const simName = ref("Simulation 1");
const { maxTps, maxDurationMinutes } = useRuntimeConfig().public;

const tps = ref(10);
const durationMinutes = ref(1);
const loadProfile = ref<"fixed" | "rampup">("fixed");
const rampUpMinutes = ref(1);
const rttMs = ref(100);
const limitError = ref<string | null>(null);

watch([durationMinutes, loadProfile, rampUpMinutes], () => {
  if (durationMinutes.value <= 1 && loadProfile.value === "rampup") {
    loadProfile.value = "fixed";
  }
  if (rampUpMinutes.value >= durationMinutes.value) {
    rampUpMinutes.value = Math.max(1, durationMinutes.value - 1);
  }
});

const mti = ref("0100");
const elements = ref<DataElementEntry[]>([]);
const selectedDE = ref<number>(2);
const deValue = ref("");
const rawImport = ref("");
const rawImportError = ref<string | null>(null);

const autoGenFields = ref<AutoGenFieldConfig[]>([]);

const flowEnabled = ref(true);
const responseMti = ref("0110");
const followUpMti = ref("0200");
const followUpElements = ref<DataElementEntry[]>([]);
const followUpAutoGenFields = ref<number[]>([]);
const followUpSelectedDE = ref<number>(39);
const followUpDeValue = ref("");

const editingDE = ref<number | null>(null);
const editOriginalValue = ref("");
const highlightedDE = ref<number | null>(null);
const showResetConfirm = ref(false);
const showFlowSection = ref(true);
const loadError = ref<string | null>(null);
const fileInputEl = ref<HTMLInputElement | null>(null);

const availableElements = computed(() =>
  Object.values(definition.definitions).sort((a, b) => a.id - b.id),
);

const selectableElements = computed(() => {
  const used = new Set(elements.value.map((e) => e.id));
  return availableElements.value
    .filter((de) => !used.has(de.id))
    .map((de) => ({
      id: de.id,
      label: `DE${de.id} - ${de.name} (${de.lengthType}, max ${de.maxLength})`,
    }));
});

const followUpSelectableElements = computed(() => {
  const used = new Set(followUpElements.value.map((e) => e.id));
  return availableElements.value
    .filter((de) => !used.has(de.id))
    .map((de) => ({ id: de.id, label: `DE${de.id} - ${de.name}` }));
});

const totalTransactions = computed(() =>
  loadProfile.value === "rampup"
    ? Math.round(
        ((1 + tps.value) / 2) * rampUpMinutes.value * 60 +
          tps.value * (durationMinutes.value - rampUpMinutes.value) * 60,
      )
    : tps.value * durationMinutes.value * 60,
);

const samplePreview = computed(() => {
  if (elements.value.length === 0) return null;
  const sampleElements = elements.value.map((el) => {
    const ag = autoGenFields.value.find((a) => a.deId === el.id);
    if (ag && definition.definitions[el.id]) {
      return { id: el.id, value: generateFieldValue(ag, 1, definition.definitions[el.id]) };
    }
    return el;
  });
  return generateMessage(mti.value, sampleElements, "none", definition.definitions);
});

function onMtiInput(value: string | undefined) {
  const val = (value || "").replace(/[^0-9]/g, "").slice(0, 4);
  mti.value = val;
  if (val.length === 4) {
    const fn = parseInt(val[2]);
    responseMti.value = val.slice(0, 2) + String(fn + 1) + val[3];
  }
}

function startEditing(id: number) {
  editingDE.value = id;
  const el = elements.value.find((e) => e.id === id);
  editOriginalValue.value = el?.value || "";
}

function addElement() {
  if (!deValue.value) return;
  const updated = [...elements.value, { id: selectedDE.value, value: deValue.value }];
  elements.value = updated;
  deValue.value = "";
  const usedIds = new Set(updated.map((e) => e.id));
  const next = availableElements.value.find((de) => !usedIds.has(de.id));
  if (next) selectedDE.value = next.id;
}

function removeElement(id: number) {
  elements.value = elements.value.filter((e) => e.id !== id);
  autoGenFields.value = autoGenFields.value.filter((ag) => ag.deId !== id);
  if (editingDE.value === id) editingDE.value = null;
}

function updateElementValue(id: number, value: string) {
  elements.value = elements.value.map((e) => (e.id === id ? { ...e, value } : e));
}

function commitEdit() {
  editingDE.value = null;
}

function cancelEdit(id: number) {
  elements.value = elements.value.map((e) =>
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
      mti.value = parsed.mti;
      const entries = Object.entries(parsed.dataElements).map(([id, value]) => ({
        id: Number(id),
        value,
      }));
      elements.value = entries;
      autoGenFields.value = [];
      rawImport.value = "";
      if (parsed.mti.length === 4) {
        const fn = parseInt(parsed.mti[2]);
        responseMti.value = parsed.mti.slice(0, 2) + String(fn + 1) + parsed.mti[3];
      }
      return;
    }
  }
  rawImportError.value = "Failed to parse message. Check that the raw ISO 8583 message is valid.";
}

function isAutoGen(deId: number) {
  return autoGenFields.value.some((ag) => ag.deId === deId);
}

function getConfig(deId: number) {
  return autoGenFields.value.find((ag) => ag.deId === deId);
}

function toggleAutoGen(deId: number, checked: boolean) {
  if (checked) {
    const el = elements.value.find((e) => e.id === deId);
    autoGenFields.value = [
      ...autoGenFields.value,
      { deId, strategy: getDefaultStrategy(deId), baseValue: el?.value || "" },
    ];
  } else {
    autoGenFields.value = autoGenFields.value.filter((ag) => ag.deId !== deId);
  }
}

function updateAutoGenStrategy(deId: number, strategy: AutoGenStrategy) {
  autoGenFields.value = autoGenFields.value.map((ag) =>
    ag.deId === deId ? { ...ag, strategy } : ag,
  );
}

function updateAutoGenBin(deId: number, bin: string) {
  autoGenFields.value = autoGenFields.value.map((ag) =>
    ag.deId === deId ? { ...ag, bin: bin || undefined } : ag,
  );
}

function addFollowUpElement() {
  if (!followUpDeValue.value) return;
  followUpElements.value = [
    ...followUpElements.value,
    { id: followUpSelectedDE.value, value: followUpDeValue.value },
  ];
  followUpDeValue.value = "";
  const usedIds = new Set([
    ...followUpElements.value.map((e) => e.id),
    followUpSelectedDE.value,
  ]);
  const next = availableElements.value.find((de) => !usedIds.has(de.id));
  if (next) followUpSelectedDE.value = next.id;
}

function removeFollowUpElement(id: number) {
  followUpElements.value = followUpElements.value.filter((e) => e.id !== id);
  followUpAutoGenFields.value = followUpAutoGenFields.value.filter((d) => d !== id);
}

function toggleFollowUpAutoGen(id: number, checked: boolean) {
  if (checked) {
    followUpAutoGenFields.value = [...followUpAutoGenFields.value, id];
  } else {
    followUpAutoGenFields.value = followUpAutoGenFields.value.filter((d) => d !== id);
  }
}

function buildDefinition(): SimulatorDefinition {
  return {
    version: 1,
    name: simName.value,
    createdAt: new Date().toISOString(),
    request: {
      mti: mti.value,
      elements: elements.value.map((e) => ({ id: e.id, value: e.value })),
      messageLengthType: "none" as MessageLengthType,
    },
    responseFlow: {
      enabled: flowEnabled.value,
      responseMti: responseMti.value,
      followUp: {
        mti: followUpMti.value,
        addOrChangeElements: followUpElements.value.map((e) => ({
          id: e.id,
          value: e.value,
        })),
        autoGenFields: followUpAutoGenFields.value,
      },
    },
    autoGenFields: autoGenFields.value,
    loadParams: {
      tps: tps.value,
      durationMinutes: durationMinutes.value,
      loadProfile: loadProfile.value,
      ...(loadProfile.value === "rampup" && { rampUpMinutes: rampUpMinutes.value }),
      rttMs: rttMs.value,
    },
  };
}

function validateLimits(): boolean {
  limitError.value = checkLoadLimits(
    { tps: tps.value, durationMinutes: durationMinutes.value },
    { maxTps, maxDurationMinutes },
  );
  return limitError.value === null;
}

function handleSave() {
  if (!validateLimits()) return;
  saveSimulatorFile(buildDefinition());
}

async function handleLoad(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  loadError.value = null;
  try {
    const def = await loadSimulatorFile(file);
    simName.value = def.name;
    tps.value = def.loadParams.tps;
    durationMinutes.value = def.loadParams.durationMinutes;
    loadProfile.value = def.loadParams.loadProfile ?? "fixed";
    if (def.loadParams.rampUpMinutes) rampUpMinutes.value = def.loadParams.rampUpMinutes;
    rttMs.value = def.loadParams.rttMs ?? 100;
    mti.value = def.request.mti;
    elements.value = def.request.elements;
    autoGenFields.value = def.autoGenFields;
    flowEnabled.value = def.responseFlow.enabled;
    responseMti.value = def.responseFlow.responseMti;
    followUpMti.value = def.responseFlow.followUp.mti;
    followUpElements.value = def.responseFlow.followUp.addOrChangeElements;
    followUpAutoGenFields.value = def.responseFlow.followUp.autoGenFields;
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : "Failed to load file";
  }
  input.value = "";
}

function handleReset() {
  simName.value = "Simulation 1";
  tps.value = 10;
  durationMinutes.value = 1;
  loadProfile.value = "fixed";
  rampUpMinutes.value = 1;
  rttMs.value = 100;
  mti.value = "0100";
  elements.value = [];
  selectedDE.value = 2;
  deValue.value = "";
  autoGenFields.value = [];
  flowEnabled.value = true;
  responseMti.value = "0110";
  followUpMti.value = "0200";
  followUpElements.value = [];
  followUpAutoGenFields.value = [];
  followUpSelectedDE.value = 39;
  followUpDeValue.value = "";
  editingDE.value = null;
  rawImport.value = "";
  rawImportError.value = null;
  showResetConfirm.value = false;
  loadError.value = null;
}

function handleRunTest() {
  if (!validateLimits()) return;
  emit("runSimulation", buildDefinition());
}
</script>

<style scoped>
.sd-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

@media (min-width: 1024px) {
  .sd-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.left-col,
.right-col {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  min-width: 0;
}

.card {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
  padding: 0.875rem 1rem;
}

.card-label {
  display: block;
  font-weight: 600;
  font-size: 1rem;
  margin-bottom: 0.5rem;
  color: var(--p-text-color);
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0 0 0.5rem;
  color: var(--p-text-color);
}

.sub-label {
  font-size: 0.78125rem;
  font-weight: 600;
  color: var(--p-text-muted-color);
  display: block;
  margin-bottom: 0.5rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.lbl {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  display: block;
  margin-bottom: 0.25rem;
  font-weight: 500;
}

.lbl-hint {
  font-weight: 400;
  opacity: 0.7;
}

.full { width: 100%; }
.flex-1 { flex: 1; }
.mono { font-family: ui-monospace, SFMono-Regular, monospace; }
.small { font-size: 0.78125rem; }
.accent { color: var(--p-primary-color); font-weight: 600; }
.success { color: var(--p-green-500); }
.muted { color: var(--p-text-muted-color); opacity: 0.5; }
.cap { text-transform: capitalize; }

.param-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.625rem;
}

.param-grid.two-col {
  grid-template-columns: repeat(2, 1fr);
}

.field {
  display: flex;
  flex-direction: column;
  margin-top: 0.625rem;
  min-width: 0;
}

.field:first-child {
  margin-top: 0;
}

.hint {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  margin: 0.25rem 0 0;
}

.hint.inline {
  display: inline;
  margin-left: 0.25rem;
}

.divider {
  height: 1px;
  background: var(--p-content-border-color);
  margin: 0.875rem 0 0.5rem;
}

.radio-row {
  display: flex;
  gap: 1rem;
  margin-bottom: 0.5rem;
}

.radio-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9375rem;
}

.radio-item.disabled {
  opacity: 0.4;
}

.ramp-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.ramp-meta {
  display: flex;
  justify-content: space-between;
}

.raw-import {
  margin-top: 0.625rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  border-radius: 8px;
  padding: 0.625rem 0.75rem;
}

.row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.5rem;
}

.err {
  color: var(--p-red-500);
  font-size: 0.78125rem;
}

.autogen-section {
  margin-top: 0.875rem;
  padding-top: 0.625rem;
  border-top: 1px solid var(--p-content-border-color);
}

.autogen-title {
  font-size: 0.78125rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin: 0 0 0.5rem;
  color: var(--p-text-muted-color);
}

.autogen-list {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.autogen-row {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  flex-wrap: wrap;
  font-size: 0.9375rem;
}

.autogen-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}

.autogen-controls {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.bin-input {
  width: 7.5rem;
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

.flow-body {
  margin-top: 0.625rem;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.9375rem;
}

.fup-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.fup-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.375rem 0.5rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  border-radius: 6px;
  font-size: 0.9375rem;
}

.fup-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.fup-input {
  width: 8rem;
}

.action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-top: 0.25rem;
}

.action-row-right {
  display: flex;
  gap: 0.5rem;
}

.summary {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  font-size: 0.9375rem;
}

.sum-row {
  display: flex;
  justify-content: space-between;
}

.raw-msg {
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 0.78125rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  padding: 0.625rem 0.75rem;
  border-radius: 6px;
  overflow-x: auto;
  word-break: break-all;
  white-space: pre-wrap;
  margin: 0;
}

.empty-state {
  background: var(--p-content-background);
  border: 1px dashed var(--p-content-border-color);
  border-radius: 10px;
  padding: 1.5rem;
  text-align: center;
  color: var(--p-text-muted-color);
  font-size: 0.9375rem;
}
</style>
