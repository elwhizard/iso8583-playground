<template>
  <div class="parse-grid">
    <!-- Input Section -->
    <div class="input-col">
      <div class="card">
        <div class="card-head">
          <label class="card-label">Raw ISO 8583 Message</label>
          <Button
            size="small"
            severity="secondary"
            text
            label="Load Sample"
            @click="loadSample"
          />
        </div>
        <Textarea
          v-model="rawInput"
          placeholder="Paste your raw ISO 8583 message here..."
          :rows="8"
          class="raw-textarea"
        />
        <div class="length-row">
          <span class="length-label">Message Length Header:</span>
          <SelectButton
            v-model="messageLengthType"
            :options="lengthTypeOptions"
            option-label="label"
            option-value="value"
            size="small"
          />
        </div>
        <p class="hint">
          {{
            messageLengthType === "none"
              ? "Hex-encoded bitmap format (MTI + Bitmap + Data Elements)"
              : `Expects a ${messageLengthType}-digit length prefix before the message body`
          }}
        </p>
      </div>

      <div class="action-row">
        <Button
          label="Reset"
          size="small"
          severity="secondary"
          outlined
          @click="showResetConfirm = true"
        />
        <div class="action-row-right">
          <Button
            v-if="sendEnabled && rawInput.trim()"
            label="Send"
            size="small"
            severity="secondary"
            outlined
            icon="pi pi-send"
            @mousedown="commitIntent = true"
            @click="onSendClicked"
          />
          <Button
            label="Parse Message"
            size="small"
            icon="pi pi-search"
            :disabled="!rawInput.trim()"
            @click="handleParse"
          />
        </div>
      </div>

      <AppConfirmDialog
        :open="showResetConfirm"
        title="Reset Parse Tab"
        message="This will clear the raw message input, parsed results, and all edits. Are you sure?"
        confirm-label="Reset"
        @confirm="handleReset"
        @cancel="showResetConfirm = false"
      />

      <AppConfirmDialog
        :open="blurConfirmField !== null"
        title="Apply Edit"
        :message="`You have unsaved changes to ${
          blurConfirmField === 'mti' ? 'MTI' : 'DE' + blurConfirmField
        }. Apply the edit?`"
        confirm-label="Apply"
        confirm-severity="primary"
        @confirm="onBlurConfirm"
        @cancel="onBlurCancel"
      />
    </div>

    <!-- Output Section -->
    <div class="output-col">
      <template v-if="result">
        <div v-if="result.errors.length > 0" class="alert alert-warning">
          <h3 class="alert-title">Warnings / Errors</h3>
          <p v-for="(err, i) in result.errors" :key="i" class="alert-text">
            {{ err }}
          </p>
          <div
            v-if="messageLengthType !== 'none' && looksLikeValidMti(rawInput.trim())"
            class="reparse-hint"
          >
            <p class="alert-text">
              The message appears to start with a valid MTI ({{
                rawInput.trim().substring(0, 4)
              }}). It may not have a message length header.
            </p>
            <Button
              size="small"
              label="Re-parse without header"
              @click="reparseWithoutHeader"
            />
          </div>
        </div>

        <div v-if="result.messageLength !== undefined" class="card">
          <h3 class="section-title">Message Length Header</h3>
          <p class="mono large">{{ result.messageLength }}</p>
          <p class="hint">
            {{ messageLengthType }}-digit length prefix indicating
            {{ result.messageLength }} characters in the message body
          </p>
        </div>

        <div class="card">
          <h3 class="section-title">Message Type Indicator</h3>
          <div v-if="editingField === 'mti'" class="mti-edit-row">
            <InputText
              ref="mtiInputEl"
              :model-value="editMti"
              maxlength="4"
              class="mti-input"
              @update:model-value="onMtiInput"
              @keydown.enter="commitIntent = true; commitEdit('mti')"
              @keydown.escape="commitIntent = true; cancelEdit('mti')"
              @blur="handleFieldBlur('mti')"
            />
            <Button
              size="small"
              text
              label="Done"
              @mousedown="commitIntent = true"
              @click="commitEdit('mti')"
            />
          </div>
          <div v-else class="mti-display" @click="startEditing('mti')">
            <span class="mono large">{{ editMti }}</span>
            <span class="hint inline">click to edit</span>
          </div>
          <p class="hint">{{ describeMti(editMti) }}</p>
        </div>

        <div class="card">
          <Tabs v-model:value="bitmapTab">
            <TabList>
              <Tab value="visualization">Visualization</Tab>
              <Tab value="details">Details</Tab>
            </TabList>
            <TabPanels>
              <TabPanel value="visualization">
                <div class="bitmap-grid">
                  <div
                    v-for="(bit, i) in result.bitmapBinary.split('')"
                    :key="i"
                    class="bitmap-cell"
                    :class="{ active: bit === '1', inactive: bit !== '1' }"
                    :title="`DE${i + 1}${
                      definition.definitions[i + 1]
                        ? ' - ' + definition.definitions[i + 1].name
                        : ''
                    }`"
                    @click="bit === '1' && scrollToDE(i + 1)"
                  >
                    {{ i + 1 }}
                  </div>
                </div>
              </TabPanel>
              <TabPanel value="details">
                <div class="bitmap-details">
                  <div><span class="hint">Hex: </span><span class="mono small">{{ result.bitmap }}</span></div>
                  <div><span class="hint">Binary: </span><span class="mono tiny break">{{ result.bitmapBinary }}</span></div>
                  <div>
                    <span class="hint">Active elements: </span>
                    <span class="small">
                      {{
                        Object.keys(editElements)
                          .sort((a, b) => Number(a) - Number(b))
                          .map((k) => "DE" + k)
                          .join(", ")
                      }}
                    </span>
                  </div>
                </div>
              </TabPanel>
            </TabPanels>
          </Tabs>
        </div>

        <div class="card">
          <div class="card-head">
            <h3 class="section-title">
              Data Elements ({{ Object.keys(editElements).length }})
            </h3>
            <Button
              size="small"
              :severity="showAddDE ? 'secondary' : undefined"
              :outlined="showAddDE"
              :icon="showAddDE ? 'pi pi-times' : 'pi pi-plus'"
              :label="showAddDE ? 'Cancel' : 'Add Element'"
              @click="showAddDE = !showAddDE"
            />
          </div>

          <div v-if="showAddDE" class="add-de-form">
            <Select
              v-model="addSelectedDE"
              :options="availableToAdd"
              option-label="label"
              option-value="id"
              filter
              show-clear
              size="small"
              class="full-width"
            />
            <InputText
              v-model="addDEValue"
              :placeholder="`Enter value for DE${addSelectedDE}`"
              :maxlength="definition.definitions[addSelectedDE]?.maxLength"
              size="small"
              class="full-width mono"
              @keydown.enter="addDEValue && addElement()"
            />
            <p v-if="definition.definitions[addSelectedDE]" class="hint">
              Format: {{ definition.definitions[addSelectedDE].format }} | Type:
              {{ definition.definitions[addSelectedDE].lengthType }} | Max:
              {{ definition.definitions[addSelectedDE].maxLength }}
            </p>
            <div class="add-btn-row">
              <Button
                size="small"
                :label="`Add DE${addSelectedDE}`"
                :disabled="!addDEValue"
                @click="addElement"
              />
            </div>
          </div>

          <DataElementTable
            :elements="elementsList"
            :definitions="definition.definitions"
            mode="edit"
            accent-color="blue"
            :editing-id="typeof editingField === 'number' ? editingField : null"
            :highlighted-id="highlightedDE"
            id-prefix="parse-de-"
            @start-edit="startEditing"
            @update-value="updateElementValue"
            @commit-edit="commitEdit"
            @cancel-edit="cancelEdit"
            @remove="removeElement"
            @field-blur="handleFieldBlur"
            @commit-intent="commitIntent = true"
          />
        </div>
      </template>

      <div v-else class="empty-state">
        <p>Paste a raw ISO 8583 message and click Parse to decode it</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import {
  MTI_VERSIONS,
  MTI_CLASSES,
  MTI_FUNCTIONS,
  MTI_ORIGINS,
} from "#shared/utils/iso8583-definitions";
import {
  parseMessage,
  generateMessage,
  type ParsedMessage,
  type MessageLengthType,
} from "#shared/utils/iso8583";
import { useDefinitionStore } from "@/stores/definition";
import { useMessageTransferStore } from "@/stores/messageTransfer";

const definition = useDefinitionStore();
const messageTransfer = useMessageTransferStore();
const runtime = useRuntimeConfig();

const sendEnabled = runtime.public.enableSend;

const lengthTypeOptions = [
  { value: "none", label: "None" },
  { value: "4", label: "4-digit" },
];

const rawInput = ref("");
const result = ref<ParsedMessage | null>(null);
const messageLengthType = ref<MessageLengthType>("none");

const editMti = ref("");
const editElements = ref<Record<number, string>>({});
const editingField = ref<number | "mti" | null>(null);
const editOriginalValue = ref("");
const blurConfirmField = ref<number | "mti" | null>(null);
let commitIntent = false as boolean;

const showAddDE = ref(false);
const addSelectedDE = ref<number>(2);
const addDEValue = ref("");
const bitmapTab = ref<"visualization" | "details">("visualization");
const highlightedDE = ref<number | null>(null);
let highlightTimer: ReturnType<typeof setTimeout> | null = null;

const showResetConfirm = ref(false);

const availableElements = computed(() =>
  Object.values(definition.definitions).sort((a, b) => a.id - b.id),
);

const elementsList = computed(() =>
  Object.entries(editElements.value).map(([id, value]) => ({
    id: Number(id),
    value,
  })),
);

const availableToAdd = computed(() =>
  availableElements.value
    .filter((de) => !(de.id in editElements.value))
    .map((de) => ({
      id: de.id,
      label: `DE${de.id} - ${de.name} (${de.lengthType}, max ${de.maxLength})`,
    })),
);

function describeMti(mti: string): string {
  if (mti.length !== 4) return "Invalid MTI";
  const parts = [
    MTI_VERSIONS[mti[0]] || "Unknown version",
    MTI_CLASSES[mti[1]] || "Unknown class",
    MTI_FUNCTIONS[mti[2]] || "Unknown function",
    MTI_ORIGINS[mti[3]] || "Unknown origin",
  ];
  return parts.join(" / ");
}

function looksLikeValidMti(s: string): boolean {
  if (s.length < 4) return false;
  const mti = s.substring(0, 4);
  return (
    /^\d{4}$/.test(mti) &&
    mti[0] in MTI_VERSIONS &&
    mti[1] in MTI_CLASSES &&
    mti[2] in MTI_FUNCTIONS &&
    mti[3] in MTI_ORIGINS
  );
}

function scrollToDE(id: number) {
  if (typeof document === "undefined") return;
  const el = document.getElementById(`parse-de-${id}`);
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    highlightedDE.value = id;
    if (highlightTimer) clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => (highlightedDE.value = null), 2000);
  }
}

function handleParse() {
  const trimmed = rawInput.value.trim();
  if (!trimmed) return;
  const parsed = parseMessage(trimmed, messageLengthType.value, definition.definitions);
  result.value = parsed;
  editMti.value = parsed.mti;
  editElements.value = { ...parsed.dataElements };
  editingField.value = null;
  blurConfirmField.value = null;
  editOriginalValue.value = "";
  showAddDE.value = false;
}

function loadSample() {
  const sampleElements = [
    { id: 2, value: "4761739001010119" },
    { id: 3, value: "000000" },
    { id: 4, value: "000000001000" },
    { id: 7, value: "0110123456" },
    { id: 11, value: "123456" },
    { id: 12, value: "123456" },
    { id: 13, value: "0110" },
    { id: 14, value: "2512" },
    { id: 22, value: "051" },
    { id: 25, value: "00" },
    { id: 32, value: "123456" },
    { id: 37, value: "012345678901" },
    { id: 41, value: "TERM0001" },
    { id: 42, value: "MERCHANT0000001" },
    { id: 43, value: "Test Merchant            City         US" },
    { id: 49, value: "840" },
  ];
  const msg = generateMessage(
    "0100",
    sampleElements,
    messageLengthType.value,
    definition.definitions,
  );
  rawInput.value = msg.raw;
}

function rebuildFrom(mti: string, elements: Record<number, string>) {
  const entries = Object.entries(elements)
    .map(([id, value]) => ({ id: Number(id), value }))
    .sort((a, b) => a.id - b.id);
  const msg = generateMessage(
    mti,
    entries,
    messageLengthType.value,
    definition.definitions,
  );
  const reparsed = parseMessage(
    msg.raw,
    messageLengthType.value,
    definition.definitions,
  );
  result.value = reparsed;
  editMti.value = reparsed.mti;
  editElements.value = { ...reparsed.dataElements };
  rawInput.value = msg.raw;
  editingField.value = null;
}

function startEditing(id: number | "mti") {
  if (blurConfirmField.value !== null) return;
  editingField.value = id;
  editOriginalValue.value =
    id === "mti" ? editMti.value : editElements.value[id] || "";
}

function commitEdit(_id: number | "mti") {
  editingField.value = null;
  blurConfirmField.value = null;
  rebuildFrom(editMti.value, editElements.value);
}

function cancelEdit(id: number | "mti") {
  if (id === "mti") {
    editMti.value = editOriginalValue.value;
  } else {
    editElements.value = {
      ...editElements.value,
      [id]: editOriginalValue.value,
    };
  }
  editingField.value = null;
  blurConfirmField.value = null;
}

function handleFieldBlur(id: number | "mti") {
  if (commitIntent) {
    commitIntent = false;
    return;
  }
  const currentValue =
    id === "mti" ? editMti.value : editElements.value[id] || "";
  if (currentValue !== editOriginalValue.value) {
    blurConfirmField.value = id;
  } else {
    editingField.value = null;
  }
}

function onMtiInput(value: string | undefined) {
  editMti.value = (value || "").replace(/[^0-9]/g, "").slice(0, 4);
}

function updateElementValue(id: number, value: string) {
  editElements.value = { ...editElements.value, [id]: value };
}

function removeElement(id: number) {
  const next = { ...editElements.value };
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete next[id];
  if (editingField.value === id) editingField.value = null;
  rebuildFrom(editMti.value, next);
}

function addElement() {
  if (!addDEValue.value) return;
  const next = {
    ...editElements.value,
    [addSelectedDE.value]: addDEValue.value,
  };
  addDEValue.value = "";
  showAddDE.value = false;
  rebuildFrom(editMti.value, next);
}

function handleReset() {
  rawInput.value = "";
  result.value = null;
  editMti.value = "";
  editElements.value = {};
  editingField.value = null;
  editOriginalValue.value = "";
  blurConfirmField.value = null;
  showAddDE.value = false;
  addSelectedDE.value = 2;
  addDEValue.value = "";
  messageLengthType.value = "none";
  showResetConfirm.value = false;
}

function onSendClicked() {
  const entries = Object.entries(editElements.value)
    .map(([id, value]) => ({ id: Number(id), value }))
    .sort((a, b) => a.id - b.id);
  const msg = generateMessage(
    editMti.value,
    entries,
    messageLengthType.value,
    definition.definitions,
  );
  messageTransfer.transferMessage(msg.raw);
}

function reparseWithoutHeader() {
  messageLengthType.value = "none";
  const trimmed = rawInput.value.trim();
  const parsed = parseMessage(trimmed, "none", definition.definitions);
  result.value = parsed;
  editMti.value = parsed.mti;
  editElements.value = { ...parsed.dataElements };
  editingField.value = null;
  blurConfirmField.value = null;
}

function onBlurConfirm() {
  if (blurConfirmField.value !== null) commitEdit(blurConfirmField.value);
}

function onBlurCancel() {
  if (blurConfirmField.value !== null) cancelEdit(blurConfirmField.value);
}
</script>

<style scoped>
.parse-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
}

@media (min-width: 1024px) {
  .parse-grid {
    grid-template-columns: 1fr 1fr;
  }
}

.input-col,
.output-col {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
}

.card {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  padding: 1rem;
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
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0 0 0.5rem;
}

.raw-textarea {
  width: 100%;
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 0.9375rem;
  resize: vertical;
}

.length-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-top: 0.5rem;
}

.length-label {
  font-size: 0.78125rem;
  font-weight: 500;
  opacity: 0.7;
}

.hint {
  font-size: 0.78125rem;
  opacity: 0.75;
  margin: 0.25rem 0 0;
  color: var(--p-text-muted-color);
}

.hint.inline {
  display: inline;
  margin-left: 0.5rem;
  opacity: 0;
  transition: opacity 0.2s;
}

.mti-display:hover .hint.inline {
  opacity: 0.75;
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

.primary-btn {
  flex: 1;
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

.reparse-hint {
  margin-top: 0.5rem;
  padding: 0.5rem;
  background: color-mix(in srgb, var(--p-cyan-500) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-cyan-500) 30%, transparent);
  border-radius: var(--p-border-radius-md);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, monospace;
}

.large {
  font-size: 1.5rem;
  margin: 0;
}

.small {
  font-size: 0.9375rem;
}

.tiny {
  font-size: 0.78125rem;
  opacity: 0.8;
}

.break {
  word-break: break-all;
}

.mti-edit-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.mti-input {
  width: 7rem;
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 1.5rem;
}

.mti-display {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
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

.bitmap-details {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.add-de-form {
  margin-bottom: 0.75rem;
  padding: 0.75rem;
  background: color-mix(in srgb, var(--p-cyan-500) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-cyan-500) 30%, transparent);
  border-radius: var(--p-border-radius-md);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.full-width {
  width: 100%;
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
