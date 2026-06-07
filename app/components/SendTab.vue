<template>
  <div class="send-grid">
    <!-- Input Section -->
    <div class="input-col">
      <AppConfirmDialog
        :open="blurConfirmField !== null"
        title="Apply Edit"
        :message="`You have unsaved changes to DE${blurConfirmField}. Apply the edit?`"
        confirm-label="Apply"
        confirm-severity="primary"
        @confirm="onBlurConfirm"
        @cancel="onBlurCancel"
      />

      <div class="card">
        <label class="card-label">Server Connection</label>
        <div class="conn-row">
          <div class="flex-1">
            <label class="sub-label">Host</label>
            <InputText v-model="host" placeholder="127.0.0.1" class="full mono" />
          </div>
          <div class="port-col">
            <label class="sub-label">Port</label>
            <InputText :model-value="port" placeholder="4634" class="full mono"
              @update:model-value="(v) => port = (v ?? '').replace(/[^0-9]/g, '').slice(0, 5)" />
          </div>
        </div>
        <p class="hint">
          A 4-digit ASCII length header will be prepended automatically when sending.
        </p>
      </div>

      <div class="card">
        <label class="card-label">ISO 8583 Message</label>
        <Textarea
          v-model="message"
          placeholder="Paste the raw ISO 8583 message body to send (without length header)..."
          :rows="8"
          class="full mono"
          @input="onMessageChange"
        />
        <div class="msg-meta-row">
          <p class="hint">Length: {{ message.trim().length }} characters</p>
          <Button
            v-if="isValidMessage(message)"
            size="small"
            :severity="showEditElements ? 'info' : 'secondary'"
            :outlined="!showEditElements"
            :label="showEditElements ? 'Close Editor' : 'Edit Elements'"
            @click="toggleEditElements"
          />
        </div>
        <div class="rtt-row">
          <label class="sub-label">Round Trip Time (ms)</label>
          <InputText :model-value="rttMs" class="rtt-input mono" placeholder="100"
            @update:model-value="(v) => rttMs = (v ?? '').replace(/[^0-9]/g, '')" />
        </div>
      </div>

      <div v-if="showEditElements" class="card edit-card">
        <div class="card-head">
          <div>
            <h3 class="section-title">Edit Elements</h3>
            <p class="mti-hint">MTI: {{ editMti }}</p>
          </div>
          <Button
            size="small"
            :severity="showAddDE ? 'secondary' : undefined"
            :outlined="showAddDE"
            :icon="showAddDE ? 'pi pi-times' : 'pi pi-plus'"
            :label="showAddDE ? 'Cancel' : 'Add Element'"
            @click="showAddDE = !showAddDE"
          />
        </div>

        <div v-if="showAddDE" class="add-form">
          <Select
            v-model="addSelectedDE"
            :options="availableToAdd"
            option-label="label"
            option-value="id"
            filter
            size="small"
            class="full"
          />
          <InputText
            v-model="addDEValue"
            :placeholder="`Enter value for DE${addSelectedDE}`"
            :maxlength="definition.definitions[addSelectedDE]?.maxLength"
            size="small"
            class="full mono"
            @keydown.enter="addDEValue && addElement()"
          />
          <p v-if="definition.definitions[addSelectedDE]" class="hint">
            Format: {{ definition.definitions[addSelectedDE].format }} | Type:
            {{ definition.definitions[addSelectedDE].lengthType }} | Max:
            {{ definition.definitions[addSelectedDE].maxLength }}
          </p>
          <Button
            size="small"
            :label="`Add DE${addSelectedDE}`"
            :disabled="!addDEValue"
            @click="addElement"
          />
        </div>

        <DataElementTable
          :elements="elementsList"
          :definitions="definition.definitions"
          mode="edit"
          accent-color="blue"
          :editing-id="editingField"
          id-prefix="send-edit-"
          max-height="20rem"
          @start-edit="startEditing"
          @update-value="updateElementValue"
          @commit-edit="commitEdit"
          @cancel-edit="cancelEdit"
          @remove="removeElement"
          @field-blur="handleFieldBlur"
          @commit-intent="commitIntent = true"
        />
      </div>

      <div class="action-row">
        <Button
          label="Reset"
          size="small"
          severity="secondary"
          outlined
          class="reset-btn"
          @click="handleReset"
        />
        <Button
          :label="sending ? 'Sending...' : 'Send Message'"
          size="small"
          icon="pi pi-send"
          :disabled="!message.trim() || !host || !port || sending"
          :loading="sending"
          class="send-btn"
          @click="handleSend"
        />
      </div>
    </div>

    <!-- Output Section -->
    <div class="output-col">
      <Message v-if="error" severity="error" :closable="false">
        <strong>Error</strong>
        <p class="mono break">{{ error }}</p>
      </Message>

      <div v-if="result" class="card">
        <Tabs v-model:value="responseTab">
          <TabList>
            <Tab value="parsed">Parsed Response</Tab>
            <Tab value="raw">Raw Response</Tab>
          </TabList>
          <TabPanels>
            <TabPanel value="parsed">
              <div v-if="parsed" class="stack">
                <Message v-if="parsed.errors.length > 0" severity="warn" :closable="false">
                  <strong>Parse Warnings</strong>
                  <p v-for="(err, i) in parsed.errors" :key="i" class="small">{{ err }}</p>
                </Message>

                <div class="stack">
                  <div class="row-between">
                    <span class="hint">MTI:</span>
                    <span class="mti-pill">{{ parsed.mti }}</span>
                  </div>
                  <div class="row-between">
                    <span class="hint">Response time:</span>
                    <span class="mono">{{ result.responseTime }}ms</span>
                  </div>
                </div>

                <div class="bitmap-section">
                  <div class="card-head">
                    <h3 class="section-title">Bitmap Visualization</h3>
                    <Button
                      size="small"
                      text
                      severity="secondary"
                      :label="showBitmap ? 'Hide' : 'Show'"
                      @click="showBitmap = !showBitmap"
                    />
                  </div>
                  <div v-if="showBitmap" class="bitmap-grid">
                    <div
                      v-for="(bit, i) in parsed.bitmapBinary.split('')"
                      :key="i"
                      class="bitmap-cell"
                      :class="{ active: bit === '1', inactive: bit !== '1' }"
                      :title="`DE${i + 1}${
                        definition.definitions[i + 1]
                          ? ' - ' + definition.definitions[i + 1].name
                          : ''
                      }`"
                    >
                      {{ i + 1 }}
                    </div>
                  </div>
                </div>

                <div>
                  <div class="card-head">
                    <h3 class="section-title">
                      Response Data Elements ({{ Object.keys(parsed.dataElements).length }})
                    </h3>
                    <Button
                      v-if="sentParsed"
                      size="small"
                      :severity="showCompare ? 'primary' : 'secondary'"
                      :outlined="!showCompare"
                      :label="showCompare ? 'Hide Comparison' : 'Compare with Sent'"
                      @click="showCompare = !showCompare"
                    />
                  </div>
                  <DataElementTable
                    v-if="showCompare && sentParsed"
                    :elements="responseElements"
                    :definitions="definition.definitions"
                    mode="compare"
                    accent-color="blue"
                    :sent-elements="sentParsed.dataElements"
                    id-prefix="send-resp-"
                  />
                  <DataElementTable
                    v-else
                    :elements="responseElements"
                    :definitions="definition.definitions"
                    mode="readonly"
                    accent-color="blue"
                    id-prefix="send-resp-"
                  />
                </div>
              </div>
              <p v-else class="hint italic">
                Response could not be parsed as ISO 8583. Try the Raw Response tab.
              </p>
            </TabPanel>
            <TabPanel value="raw">
              <pre class="raw-msg">{{ result.raw }}</pre>
              <div class="stack small">
                <div class="row-between">
                  <span class="hint">Total length:</span>
                  <span class="mono">{{ result.raw.length }} chars</span>
                </div>
                <div class="row-between">
                  <span class="hint">Header length value:</span>
                  <span class="mono">{{ result.headerLength }}</span>
                </div>
                <div v-if="parsed">
                  <span class="hint">Bitmap (Hex):</span>
                  <p class="mono small break">{{ parsed.bitmap }}</p>
                </div>
              </div>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </div>

      <div v-if="!result && !error" class="empty-state">
        <p>Enter a server address and ISO 8583 message, then click Send to transmit via TCP</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { parseMessage, generateMessage, type ParsedMessage } from "#shared/utils/iso8583";
import { sendTcpMessage, checkConnectivity, type TcpSendResult } from "@/lib/tcp-service";
import {
  MTI_VERSIONS,
  MTI_CLASSES,
  MTI_FUNCTIONS,
  MTI_ORIGINS,
} from "#shared/utils/iso8583-definitions";
import { useDefinitionStore } from "@/stores/definition";
import { useMessageTransferStore } from "@/stores/messageTransfer";

const definition = useDefinitionStore();
const messageTransfer = useMessageTransferStore();

const host = ref("127.0.0.1");
const port = ref("4634");
const message = ref("");
const rttMs = ref("100");
const sending = ref(false);
const result = ref<TcpSendResult | null>(null);
const parsed = ref<ParsedMessage | null>(null);
const sentParsed = ref<ParsedMessage | null>(null);
const error = ref<string | null>(null);
const showCompare = ref(true);
const responseTab = ref<"parsed" | "raw">("parsed");
const showBitmap = ref(false);

const showEditElements = ref(false);
const editMti = ref("");
const editElements = ref<Record<number, string>>({});
const editingField = ref<number | null>(null);
const editOriginalValue = ref("");
const blurConfirmField = ref<number | null>(null);
let commitIntent = false as boolean;

const showAddDE = ref(false);
const addSelectedDE = ref<number>(2);
const addDEValue = ref("");

const availableElements = computed(() =>
  Object.values(definition.definitions).sort((a, b) => a.id - b.id),
);

const availableToAdd = computed(() =>
  availableElements.value
    .filter((de) => !(de.id in editElements.value))
    .map((de) => ({
      id: de.id,
      label: `DE${de.id} - ${de.name} (${de.lengthType}, max ${de.maxLength})`,
    })),
);

const elementsList = computed(() =>
  Object.entries(editElements.value).map(([id, value]) => ({
    id: Number(id),
    value,
  })),
);

const responseElements = computed(() =>
  parsed.value
    ? Object.entries(parsed.value.dataElements).map(([id, value]) => ({
        id: Number(id),
        value,
      }))
    : [],
);

function isValidMessage(msg: string) {
  return msg.trim().length >= 20;
}

// React to pending message from the transfer store
watch(
  () => messageTransfer.pendingMessage,
  async (pending) => {
    if (pending) {
      const msg = messageTransfer.consumePendingMessage();
      if (msg) {
        message.value = msg;
        showEditElements.value = false;
        await nextTick();
        handleSend();
      }
    }
  },
  { immediate: true },
);

function rebuildFrom(mti: string, elements: Record<number, string>) {
  const entries = Object.entries(elements)
    .map(([id, value]) => ({ id: Number(id), value }))
    .sort((a, b) => a.id - b.id);
  const msg = generateMessage(mti, entries, "none", definition.definitions);
  const reparsed = parseMessage(msg.raw, "none", definition.definitions);
  message.value = msg.raw;
  editMti.value = reparsed.mti;
  editElements.value = { ...reparsed.dataElements };
  editingField.value = null;
}

function toggleEditElements() {
  if (showEditElements.value) {
    showEditElements.value = false;
  } else {
    openEditElements();
  }
}

function openEditElements() {
  const trimmed = message.value.trim();
  if (!isValidMessage(trimmed)) return;
  const p = parseMessage(trimmed, "none", definition.definitions);
  editMti.value = p.mti;
  editElements.value = { ...p.dataElements };
  editingField.value = null;
  editOriginalValue.value = "";
  blurConfirmField.value = null;
  showAddDE.value = false;
  showEditElements.value = true;
}

function startEditing(id: number) {
  if (blurConfirmField.value !== null) return;
  editingField.value = id;
  editOriginalValue.value = editElements.value[id] || "";
}

function commitEdit(_id: number) {
  editingField.value = null;
  blurConfirmField.value = null;
  rebuildFrom(editMti.value, editElements.value);
}

function cancelEdit(id: number) {
  editElements.value = { ...editElements.value, [id]: editOriginalValue.value };
  editingField.value = null;
  blurConfirmField.value = null;
}

function handleFieldBlur(id: number) {
  if (commitIntent) {
    commitIntent = false;
    return;
  }
  const currentValue = editElements.value[id] || "";
  if (currentValue !== editOriginalValue.value) {
    blurConfirmField.value = id;
  } else {
    editingField.value = null;
  }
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

async function handleSend() {
  const trimmed = message.value.trim();
  if (!trimmed || !host.value || !port.value) return;

  if (trimmed.length < 4 || !/^\d{4}/.test(trimmed)) {
    error.value = "Message must start with a 4-digit MTI";
    return;
  }
  const mti = trimmed.substring(0, 4);
  if (
    !(mti[0] in MTI_VERSIONS) ||
    !(mti[1] in MTI_CLASSES) ||
    !(mti[2] in MTI_FUNCTIONS) ||
    !(mti[3] in MTI_ORIGINS)
  ) {
    const parts = [
      mti[0] in MTI_VERSIONS ? MTI_VERSIONS[mti[0]] : `Unknown version "${mti[0]}"`,
      mti[1] in MTI_CLASSES ? MTI_CLASSES[mti[1]] : `Unknown class "${mti[1]}"`,
      mti[2] in MTI_FUNCTIONS ? MTI_FUNCTIONS[mti[2]] : `Unknown function "${mti[2]}"`,
      mti[3] in MTI_ORIGINS ? MTI_ORIGINS[mti[3]] : `Unknown origin "${mti[3]}"`,
    ];
    error.value = `Invalid MTI "${mti}": ${parts.filter((p) => p.startsWith("Unknown")).join(", ")}`;
    return;
  }

  sending.value = true;
  result.value = null;
  parsed.value = null;
  sentParsed.value = null;
  error.value = null;

  const portNum = parseInt(port.value, 10);
  const rtt = parseInt(rttMs.value, 10) || 100;

  try {
    const conn = await checkConnectivity(host.value.trim(), portNum, Math.min(rtt, 5000));
    if (!conn.ok) {
      error.value = `Connection failed to ${host.value}:${port.value} — ${conn.error}`;
      sending.value = false;
      return;
    }
  } catch {
    error.value = `Connection failed to ${host.value}:${port.value} — unable to reach server`;
    sending.value = false;
    return;
  }

  const outgoing = parseMessage(trimmed, "none", definition.definitions);

  try {
    const data = await sendTcpMessage(host.value.trim(), portNum, trimmed, rtt);
    result.value = data;
    sentParsed.value = outgoing;

    const responseBody = data.raw.length > 4 ? data.raw.substring(4) : data.raw;
    if (responseBody.length >= 20) {
      parsed.value = parseMessage(responseBody, "none", definition.definitions);
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Failed to send message";
  } finally {
    sending.value = false;
  }
}

function handleReset() {
  message.value = "";
  result.value = null;
  parsed.value = null;
  sentParsed.value = null;
  error.value = null;
  showCompare.value = false;
  showEditElements.value = false;
  editMti.value = "";
  editElements.value = {};
  editingField.value = null;
  editOriginalValue.value = "";
  blurConfirmField.value = null;
  showAddDE.value = false;
}

function onMessageChange() {
  if (showEditElements.value) {
    showEditElements.value = false;
  }
}

function onBlurConfirm() {
  if (blurConfirmField.value !== null) commitEdit(blurConfirmField.value);
}

function onBlurCancel() {
  if (blurConfirmField.value !== null) cancelEdit(blurConfirmField.value);
}
</script>

<style scoped>
.send-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
}

@media (min-width: 1024px) {
  .send-grid {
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
  border-radius: 10px;
  padding: 0.875rem 1rem;
}

.edit-card {
  border-color: color-mix(in srgb, var(--p-primary-color) 30%, transparent);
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

.sub-label {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  display: block;
  margin-bottom: 0.25rem;
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
  color: var(--p-text-color);
}

.mti-hint {
  font-size: 0.78125rem;
  color: var(--p-primary-color);
  font-family: ui-monospace, SFMono-Regular, monospace;
  margin: 0.125rem 0 0;
}

.full {
  width: 100%;
}

.flex-1 {
  flex: 1;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, monospace;
}

.small {
  font-size: 0.9375rem;
}

.break {
  word-break: break-all;
}

.italic {
  font-style: italic;
}

.hint {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  margin: 0.25rem 0 0;
}

.conn-row {
  display: flex;
  gap: 0.5rem;
}

.port-col {
  width: 7rem;
}

.msg-meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 0.25rem;
}

.rtt-row {
  margin-top: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.rtt-input {
  width: 7rem;
}

.add-form {
  margin-bottom: 0.75rem;
  padding: 0.625rem 0.75rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  border: 1px solid color-mix(in srgb, var(--p-primary-color) 30%, transparent);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.action-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-top: 0.25rem;
}

.send-btn {
  font-weight: 600;
}

.reset-btn {
  font-weight: 500;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.row-between {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.mti-pill {
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 1.05rem;
  font-weight: 700;
  padding: 0.25rem 0.75rem;
  border-radius: var(--p-border-radius-md);
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
  color: var(--p-primary-color);
  border: 1px solid color-mix(in srgb, var(--p-primary-color) 30%, transparent);
}

.bitmap-section {
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  padding: 0.75rem;
}

.bitmap-grid {
  display: grid;
  grid-template-columns: repeat(16, minmax(0, 1fr));
  gap: 1px;
  font-size: 0.78125rem;
  font-family: ui-monospace, SFMono-Regular, monospace;
  margin-top: 0.5rem;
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
}

.bitmap-cell.inactive {
  background: color-mix(in srgb, var(--p-content-background) 88%, var(--p-text-color) 12%);
  opacity: 0.4;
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
  margin: 0 0 0.75rem;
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
