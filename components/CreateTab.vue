<template>
  <div class="create-grid">
    <!-- Input Section -->
    <div class="input-col">
      <div class="card">
        <label class="card-label">Message Type Indicator (MTI)</label>
        <InputText
          :model-value="mti"
          class="full-width mono"
          size="small"
          maxlength="4"
          placeholder="e.g. 0100"
          @update:model-value="onMtiInput"
        />
        <p class="hint">4 digits: Version + Class + Function + Origin</p>
      </div>

      <div class="card">
        <label class="card-label">Add Data Element</label>
        <div class="stack">
          <Select
            v-model="selectedDE"
            :options="selectableElements"
            option-label="label"
            option-value="id"
            :disabled="selectableElements.length === 0"
            :placeholder="
              selectableElements.length === 0 ? 'All data elements added' : 'Select element'
            "
            filter
            size="small"
            class="full-width"
          />

          <div v-if="isTlvField" class="tlv-box">
            <p class="tlv-title">TLV Sub-fields for DE{{ selectedDE }}</p>
            <Select
              v-model="tlvSelectedTag"
              :options="tlvOptions"
              option-label="label"
              option-value="tag"
              placeholder="Select TLV tag..."
              show-clear
              size="small"
              class="full-width"
            />
            <div v-if="tlvSelectedTag && selectedDef?.tlvTags?.[tlvSelectedTag]" class="row">
              <InputText
                v-model="tlvTagValue"
                :maxlength="selectedDef.tlvTags[tlvSelectedTag].length"
                :placeholder="`Value for TLV ${tlvSelectedTag} (max ${selectedDef.tlvTags[tlvSelectedTag].length})`"
                size="small"
                class="flex-1 mono"
                @keydown.enter="tlvTagValue && addTlvTag()"
              />
              <Button
                label="Add Tag"
                size="small"
                :disabled="!tlvTagValue"
                @click="addTlvTag"
              />
            </div>
            <div v-if="tlvEntries.length > 0" class="tlv-list">
              <div v-for="entry in tlvEntries" :key="entry.tag" class="tlv-row">
                <span>
                  <span class="tag-name">TLV {{ entry.tag }}</span>
                  <span class="hint inline">
                    ({{ selectedDef?.tlvTags?.[entry.tag]?.name || "Unknown" }})
                  </span>
                  <span class="mono"> = </span>
                  <span class="mono">{{ entry.value }}</span>
                </span>
                <Button
                  size="small"
                  text
                  severity="danger"
                  icon="pi pi-times"
                  @click="removeTlvTag(entry.tag)"
                />
              </div>
            </div>
            <p class="hint">Or enter raw TLV data directly:</p>
            <InputText
              v-model="deValue"
              :maxlength="selectedDef?.maxLength"
              placeholder="Raw TLV string (optional, overrides tags above)"
              size="small"
              class="full-width mono"
            />
          </div>

          <InputText
            v-else
            v-model="deValue"
            :maxlength="selectedDef?.maxLength"
            :placeholder="`Enter value for DE${selectedDE}`"
            size="small"
            class="full-width mono"
            @keydown.enter="deValue && addElement()"
          />

          <p v-if="selectedDef" class="hint">
            Format: {{ selectedDef.format }} | Type: {{ selectedDef.lengthType }} | Max:
            {{ selectedDef.maxLength }} | {{ selectedDef.description }}
          </p>
          <div class="add-btn-row">
            <Button
              :label="`Add DE${selectedDE}`"
              size="small"
              :disabled="!deValue && (!isTlvField || tlvEntries.length === 0)"
              @click="addElement"
            />
          </div>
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
          id-prefix="gen-de-"
          max-height="20rem"
          @start-edit="startEditing"
          @update-value="updateElementValue"
          @commit-edit="commitEdit"
          @cancel-edit="cancelEdit"
          @remove="removeElement"
        />
      </div>

      <div class="action-row">
        <Button
          label="Reset"
          size="small"
          severity="secondary"
          outlined
          @click="showResetConfirm = true"
        />
        <Button
          label="Create ISO 8583 Message"
          size="small"
          icon="pi pi-check"
          :disabled="elements.length === 0"
          @click="handleCreate"
        />
      </div>

      <AppConfirmDialog
        :open="showResetConfirm"
        title="Reset Create Tab"
        message="This will clear the MTI, all data elements, and the generated message. Are you sure?"
        @confirm="handleReset"
        @cancel="showResetConfirm = false"
      />
    </div>

    <!-- Output Section -->
    <div class="output-col">
      <template v-if="result">
        <div v-if="result.errors.length > 0" class="alert alert-warning">
          <h3 class="alert-title">Warnings</h3>
          <p v-for="(err, i) in result.errors" :key="i" class="alert-text">{{ err }}</p>
        </div>

        <div class="card">
          <div class="card-head">
            <h3 class="section-title">Raw Message</h3>
            <div class="row">
              <Button
                v-if="sendEnabled"
                label="Use in Send Message"
                size="small"
                severity="secondary"
                outlined
                @click="messageTransfer.transferMessage(result.raw)"
              />
              <Button
                label="Copy"
                size="small"
                severity="secondary"
                outlined
                icon="pi pi-copy"
                @click="copyToClipboard(result.raw)"
              />
            </div>
          </div>
          <pre class="raw-msg">{{ result.raw }}</pre>
          <p class="hint">Length: {{ result.raw.length }} characters</p>
          <div class="checkbox-row">
            <Checkbox
              v-model="lengthHeaderChecked"
              input-id="length-header"
              :binary="true"
              @update:model-value="onToggleLengthHeader"
            />
            <label for="length-header" class="hint">
              Append 4-Digit Message Length Header
            </label>
          </div>
        </div>

        <div class="card">
          <h3 class="section-title">Message Breakdown</h3>
          <div class="breakdown">
            <div class="break-row">
              <span class="hint">MTI:</span>
              <span class="mono">{{ mti }}</span>
            </div>
            <div>
              <div class="break-row">
                <span class="hint">Bitmap (Hex):</span>
                <span class="mono">{{ result.bitmap }}</span>
              </div>
              <div class="meta-line">
                <span class="hint">Bitmap (Binary):</span>
                <p class="mono tiny break">{{ result.bitmapBinary }}</p>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 class="section-title">Bitmap Visualization</h3>
          <div class="bitmap-grid">
            <div
              v-for="(bit, i) in result.bitmapBinary.split('')"
              :key="i"
              class="bitmap-cell"
              :class="{ active: bit === '1', inactive: bit !== '1' }"
              :title="`DE${i + 1}${
                definition.definitions[i + 1] ? ' - ' + definition.definitions[i + 1].name : ''
              }`"
              @click="bit === '1' && scrollToDE(i + 1)"
            >
              {{ i + 1 }}
            </div>
          </div>
        </div>
      </template>

      <div v-else class="empty-state">
        <p>Add data elements and click Create to build an ISO 8583 message</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import {
  generateMessage,
  encodeTlv,
  type DataElementEntry,
  type MessageLengthType,
  type TlvEntry,
} from "@/lib/iso8583";
import { useDefinitionStore } from "@/stores/definition";
import { isEnabled } from "@/lib/feature-flags";
import { useMessageTransferStore } from "@/stores/messageTransfer";

const definition = useDefinitionStore();
const messageTransfer = useMessageTransferStore();
const runtime = useRuntimeConfig();
const sendEnabled = computed(() => isEnabled(runtime.public.enableSend));

const mti = ref("0100");
const elements = ref<DataElementEntry[]>([]);
const selectedDE = ref<number>(2);
const deValue = ref("");
const messageLengthType = ref<MessageLengthType>("none");
const tlvEntries = ref<TlvEntry[]>([]);
const tlvSelectedTag = ref<string>("");
const tlvTagValue = ref("");
const result = ref<{
  raw: string;
  bitmap: string;
  bitmapBinary: string;
  errors: string[];
} | null>(null);
const highlightedDE = ref<number | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;
const editingDE = ref<number | null>(null);
const editOriginalValue = ref("");
const showResetConfirm = ref(false);
const lengthHeaderChecked = ref(false);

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

const selectedDef = computed(() => definition.definitions[selectedDE.value]);
const isTlvField = computed(
  () => !!(selectedDef.value?.tlv && selectedDef.value?.tlvTags),
);

const tlvOptions = computed(() => {
  if (!selectedDef.value?.tlvTags) return [];
  return Object.entries(selectedDef.value.tlvTags).map(([tag, def]) => ({
    tag,
    label: `TLV ${tag} - ${def.name} (${def.type}, len ${def.length})`,
  }));
});

function onMtiInput(value: string | undefined) {
  mti.value = (value || "").replace(/[^0-9]/g, "").slice(0, 4);
}

function scrollToDE(id: number) {
  if (typeof document === "undefined") return;
  const el = document.getElementById(`gen-de-${id}`);
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    highlightedDE.value = id;
    if (highlightTimer) clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => (highlightedDE.value = null), 2000);
  }
}

function autoGenerate(els: DataElementEntry[]) {
  if (els.length > 0) {
    result.value = generateMessage(
      mti.value,
      els,
      messageLengthType.value,
      definition.definitions,
    );
  } else {
    result.value = null;
  }
}

function addElement() {
  let value = deValue.value;
  if (isTlvField.value && tlvEntries.value.length > 0 && selectedDef.value?.tlvTags) {
    value = encodeTlv(tlvEntries.value, selectedDef.value.tlvTags);
  }
  if (!value) return;
  const updated = [...elements.value, { id: selectedDE.value, value }];
  elements.value = updated;
  deValue.value = "";
  tlvEntries.value = [];
  tlvTagValue.value = "";
  const usedIds = new Set(updated.map((e) => e.id));
  const next = availableElements.value.find((de) => !usedIds.has(de.id));
  if (next) selectedDE.value = next.id;
  autoGenerate(updated);
}

function addTlvTag() {
  if (!tlvSelectedTag.value || !tlvTagValue.value) return;
  const existing = tlvEntries.value.findIndex((e) => e.tag === tlvSelectedTag.value);
  if (existing >= 0) {
    const next = [...tlvEntries.value];
    next[existing] = { tag: tlvSelectedTag.value, value: tlvTagValue.value };
    tlvEntries.value = next;
  } else {
    tlvEntries.value = [
      ...tlvEntries.value,
      { tag: tlvSelectedTag.value, value: tlvTagValue.value },
    ];
  }
  tlvTagValue.value = "";
}

function removeTlvTag(tag: string) {
  tlvEntries.value = tlvEntries.value.filter((e) => e.tag !== tag);
}

function removeElement(id: number) {
  const updated = elements.value.filter((e) => e.id !== id);
  elements.value = updated;
  if (editingDE.value === id) editingDE.value = null;
  autoGenerate(updated);
}

function updateElementValue(id: number, value: string) {
  elements.value = elements.value.map((e) => (e.id === id ? { ...e, value } : e));
}

function startEditing(id: number) {
  editingDE.value = id;
  const el = elements.value.find((e) => e.id === id);
  editOriginalValue.value = el?.value || "";
}

function commitEdit(_id: number) {
  editingDE.value = null;
  autoGenerate(elements.value);
}

function cancelEdit(id: number) {
  const reverted = elements.value.map((e) =>
    e.id === id ? { ...e, value: editOriginalValue.value } : e,
  );
  elements.value = reverted;
  editingDE.value = null;
  autoGenerate(reverted);
}

function handleCreate() {
  result.value = generateMessage(
    mti.value,
    elements.value,
    messageLengthType.value,
    definition.definitions,
  );
}

function handleReset() {
  mti.value = "0100";
  elements.value = [];
  selectedDE.value = 2;
  deValue.value = "";
  result.value = null;
  messageLengthType.value = "none";
  lengthHeaderChecked.value = false;
  tlvEntries.value = [];
  tlvSelectedTag.value = "";
  tlvTagValue.value = "";
  editingDE.value = null;
  editOriginalValue.value = "";
  showResetConfirm.value = false;
}

function onToggleLengthHeader(checked: boolean) {
  const newType: MessageLengthType = checked ? "4" : "none";
  messageLengthType.value = newType;
  result.value = generateMessage(
    mti.value,
    elements.value,
    newType,
    definition.definitions,
  );
}

function copyToClipboard(text: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    navigator.clipboard.writeText(text);
  }
}
</script>

<style scoped>
.create-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

@media (min-width: 1024px) {
  .create-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.input-col,
.output-col {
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

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;
}

.card-label {
  font-weight: 600;
  font-size: 1rem;
  display: block;
  margin-bottom: 0.5rem;
  color: var(--p-text-color);
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0 0 0.5rem;
  color: var(--p-text-color);
}

.full-width {
  width: 100%;
}

.flex-1 {
  flex: 1;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, monospace;
}

.tiny {
  font-size: 0.78125rem;
  opacity: 0.8;
}

.break {
  word-break: break-all;
  margin: 0;
}

.hint {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  margin: 0.25rem 0 0;
}

.add-btn-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 0.25rem;
}

.hint.inline {
  display: inline;
  margin-left: 0.25rem;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.tlv-box {
  padding: 0.75rem;
  background: color-mix(in srgb, var(--p-cyan-500) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-cyan-500) 30%, transparent);
  border-radius: var(--p-border-radius-md);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.tlv-title {
  font-size: 0.78125rem;
  font-weight: 600;
  color: var(--p-primary-color);
  margin: 0;
}

.tlv-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.tlv-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.25rem 0.5rem;
  background: var(--p-content-background);
  border-radius: 4px;
  font-size: 0.9375rem;
}

.tag-name {
  font-weight: 600;
  color: var(--p-primary-color);
}

.action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-top: 0.25rem;
}

.alert {
  padding: 0.75rem 1rem;
  border-radius: var(--p-border-radius-md);
}

.alert-warning {
  background: color-mix(in srgb, var(--p-yellow-500) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-yellow-500) 35%, transparent);
}

.alert-title {
  margin: 0 0 0.25rem;
  font-weight: 600;
  font-size: 1rem;
}

.alert-text {
  margin: 0;
  font-size: 0.9375rem;
}

.raw-msg {
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 0.9375rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  padding: 0.75rem;
  border-radius: var(--p-border-radius-md);
  overflow-x: auto;
  word-break: break-all;
  white-space: pre-wrap;
  margin: 0;
}

.checkbox-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.5rem;
  cursor: pointer;
}

.breakdown {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  font-size: 0.9375rem;
}

.break-row {
  display: flex;
  justify-content: space-between;
}

.meta-line {
  margin-top: 0.25rem;
}

.bitmap-grid {
  display: grid;
  grid-template-columns: repeat(16, minmax(0, 1fr));
  gap: 1px;
  font-size: 0.78125rem;
  font-family: ui-monospace, SFMono-Regular, monospace;
}

.bitmap-cell {
  aspect-ratio: 1 / 1;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 2px;
}

.bitmap-cell.active {
  background: var(--p-cyan-500);
  color: white;
  cursor: pointer;
}

.bitmap-cell.active:hover {
  filter: brightness(0.9);
}

.bitmap-cell.inactive {
  background: color-mix(in srgb, var(--p-content-background) 88%, var(--p-text-color) 12%);
  opacity: 0.4;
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
