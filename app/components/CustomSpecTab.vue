<template>
  <div class="cs-grid">
    <!-- Left column: editor -->
    <div class="left-col">
      <div class="card">
        <label class="card-label">Specification Title</label>
        <InputText v-model="specTitle" placeholder="e.g., ACME Payment Network v2.1" class="full" />
      </div>

      <div class="card">
        <div class="card-head">
          <h3 class="section-title">Add Element</h3>
          <div class="import-row">
            <label class="hint">Import from base:</label>
            <Select
              v-model="baseImportId"
              :options="availableBaseElements"
              option-label="label"
              option-value="id"
              placeholder="Select..."
              size="small"
              filter
              show-clear
              class="import-select"
              @update:model-value="handleBaseImport"
            />
          </div>
        </div>

        <div class="form-grid">
          <div class="field">
            <label class="lbl">Element ID (1-128)</label>
            <InputNumber v-model="addForm.id" :min="1" :max="128" :use-grouping="false" size="small" class="full" />
          </div>
          <div class="field name-field">
            <label class="lbl">Name</label>
            <InputText v-model="addForm.name" placeholder="e.g., Primary Account Number" size="small" class="full" />
          </div>
          <div class="field">
            <label class="lbl lbl-with-help">
              Format
              <button
                type="button"
                class="help-icon"
                title="Format Types reference"
                @click="openGuide('format-types')"
              >
                <i class="pi pi-question-circle" />
              </button>
            </label>
            <Select v-model="addForm.format" :options="formatOptions" option-label="label" option-value="value" size="small" class="full" />
          </div>
          <div class="field">
            <label class="lbl lbl-with-help">
              Length Type
              <button
                type="button"
                class="help-icon"
                title="Length Types reference"
                @click="openGuide('length-types')"
              >
                <i class="pi pi-question-circle" />
              </button>
            </label>
            <Select v-model="addForm.lengthType" :options="lengthTypeOptions" option-label="label" option-value="value" size="small" class="full" />
          </div>
          <div class="field">
            <label class="lbl">Max Length</label>
            <InputNumber v-model="addForm.maxLength" :min="1" :use-grouping="false" size="small" class="full" />
          </div>
        </div>

        <div class="field">
          <label class="lbl">Description (optional)</label>
          <InputText v-model="addForm.description" placeholder="Short description of the field" size="small" class="full" />
        </div>

        <p v-if="addError" class="err">{{ addError }}</p>

        <div class="add-btn-row">
          <Button label="Add Element" size="small" icon="pi pi-plus" @click="handleAdd" />
        </div>
      </div>

      <div class="card">
        <h3 class="section-title">Defined Elements ({{ specElements.length }})</h3>
        <SpecElementTable
          :elements="specElements"
          :editing-id="editingId"
          @start-edit="handleStartEdit"
          @update-element="handleUpdateElement"
          @commit-edit="handleCommitEdit"
          @cancel-edit="handleCancelEdit"
          @remove="handleRemove"
        />
      </div>
    </div>

    <!-- Right column: preview + actions -->
    <div class="right-col">
      <div class="card">
        <div class="card-head">
          <h3 class="section-title">JSON Preview</h3>
          <Button
            v-if="specJson"
            size="small"
            severity="secondary"
            outlined
            icon="pi pi-copy"
            :label="copied ? 'Copied!' : 'Copy JSON'"
            @click="handleCopy"
          />
        </div>
        <pre v-if="specJson" class="json-preview">{{ jsonString }}</pre>
        <p v-else class="hint italic">Add a title and elements to see the JSON preview.</p>
      </div>

      <div class="card stack">
        <h3 class="section-title">Actions</h3>
        <div class="action-row">
          <Button
            label="Reset"
            size="small"
            severity="secondary"
            outlined
            :disabled="!hasContent"
            @click="showReset = true"
          />
          <div class="action-row-right">
            <Button
              label="Export as JSON"
              size="small"
              severity="secondary"
              outlined
              icon="pi pi-download"
              :disabled="!specJson || !specTitle.trim()"
              @click="handleExport"
            />
            <Button
              :label="applied ? 'Applied!' : 'Apply Specification'"
              size="small"
              icon="pi pi-check"
              :disabled="!specJson || !specTitle.trim() || specElements.length === 0"
              @click="handleApply"
            />
          </div>
        </div>
      </div>

      <div class="card stack">
        <h3 class="section-title">Import Existing Spec</h3>
        <p class="card-hint">Load a previously exported JSON file to continue editing.</p>
        <Button
          label="Import JSON File"
          size="small"
          severity="secondary"
          outlined
          icon="pi pi-upload"
          class="full"
          @click="triggerImport"
        />
        <input
          ref="fileInputEl"
          type="file"
          accept=".json"
          style="display: none"
          @change="handleFileImport"
        >
        <p v-if="importError" class="err">{{ importError }}</p>
      </div>
    </div>

    <AppConfirmDialog
      :open="showReset"
      title="Reset Specification"
      message="This will clear all elements and the title. This cannot be undone."
      confirm-label="Reset"
      @confirm="handleReset"
      @cancel="showReset = false"
    />

    <DefinitionGuideModal
      :open="showGuide"
      :scroll-to-section="guideSection"
      @close="closeGuide"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import {
  DATA_ELEMENTS,
  type DataElementDef,
} from "#shared/utils/iso8583-definitions";
import { validateCustomDefinition, type CustomDefinitionFile } from "@/lib/definition-spec";
import { useDefinitionStore } from "@/stores/definition";

const definition = useDefinitionStore();

const STORAGE_KEY = "iso8583-custom-spec-draft";

const formatOptions = [
  { value: "n", label: "n - Numeric" },
  { value: "an", label: "an - Alphanumeric" },
  { value: "ans", label: "ans - Alphanumeric + Special" },
  { value: "b", label: "b - Binary" },
  { value: "z", label: "z - Track Data" },
];

const lengthTypeOptions = [
  { value: "fixed", label: "fixed - Fixed Length" },
  { value: "llvar", label: "llvar - Variable (2-digit)" },
  { value: "lllvar", label: "lllvar - Variable (3-digit)" },
];

const specTitle = ref("");
const specElements = ref<DataElementDef[]>([]);
const editingId = ref<number | null>(null);
const editSnapshot = ref<DataElementDef | null>(null);
const showGuide = ref(false);
const guideSection = ref<string | undefined>(undefined);

function openGuide(section?: string) {
  guideSection.value = section;
  showGuide.value = true;
}

function closeGuide() {
  showGuide.value = false;
  guideSection.value = undefined;
}

const addForm = reactive({
  id: null as number | null,
  name: "",
  format: "n" as DataElementDef["format"],
  lengthType: "fixed" as DataElementDef["lengthType"],
  maxLength: null as number | null,
  description: "",
});
const addError = ref<string | null>(null);
const baseImportId = ref<number | null>(null);

const showReset = ref(false);
const copied = ref(false);
const applied = ref(false);
const importError = ref<string | null>(null);
const fileInputEl = ref<HTMLInputElement | null>(null);
let hydrated = false;

onMounted(() => {
  if (typeof localStorage === "undefined") return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data.title) specTitle.value = data.title;
      if (Array.isArray(data.elements)) specElements.value = data.elements;
    }
  } catch {
    // ignore corrupt
  }
  hydrated = true;
});

watch(
  [specTitle, specElements],
  () => {
    if (!hydrated || typeof localStorage === "undefined") return;
    setTimeout(() => {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ title: specTitle.value, elements: specElements.value }),
      );
    }, 500);
  },
  { deep: true },
);

const existingIds = computed(() => new Set(specElements.value.map((el) => el.id)));

const specJson = computed<CustomDefinitionFile | null>(() => {
  if (!specTitle.value.trim() && specElements.value.length === 0) return null;
  return buildCustomDefinitionFile(
    specTitle.value.trim() || "Untitled",
    specElements.value,
  );
});

const jsonString = computed(() =>
  specJson.value ? JSON.stringify(specJson.value, null, 2) : "",
);

const availableBaseElements = computed(() =>
  Object.values(DATA_ELEMENTS)
    .filter((el) => !existingIds.value.has(el.id))
    .sort((a, b) => a.id - b.id)
    .map((el) => ({ id: el.id, label: `DE${el.id} - ${el.name}` })),
);

const hasContent = computed(
  () => !!specTitle.value.trim() || specElements.value.length > 0,
);

function buildCustomDefinitionFile(
  title: string,
  elements: DataElementDef[],
): CustomDefinitionFile {
  const elementsMap: CustomDefinitionFile["elements"] = {};
  for (const el of elements) {
    elementsMap[String(el.id)] = {
      name: el.name,
      format: el.format,
      lengthType: el.lengthType,
      maxLength: el.maxLength,
      description: el.description,
      ...(el.tlv && { tlv: el.tlv }),
      ...(el.tlvTags && Object.keys(el.tlvTags).length > 0 && { tlvTags: el.tlvTags }),
    };
  }
  return { title, elements: elementsMap };
}

function resetForm() {
  addForm.id = null;
  addForm.name = "";
  addForm.format = "n";
  addForm.lengthType = "fixed";
  addForm.maxLength = null;
  addForm.description = "";
}

function handleAdd() {
  addError.value = null;
  const id = addForm.id;
  if (id === null || isNaN(id) || id < 1 || id > 128) {
    addError.value = "Element ID must be between 1 and 128";
    return;
  }
  if (existingIds.value.has(id)) {
    addError.value = `Element ${id} is already defined`;
    return;
  }
  if (!addForm.name.trim()) {
    addError.value = "Name is required";
    return;
  }
  const maxLen = addForm.maxLength;
  if (maxLen === null || isNaN(maxLen) || maxLen < 1) {
    addError.value = "Max length must be a positive number";
    return;
  }
  specElements.value = [
    ...specElements.value,
    {
      id,
      name: addForm.name.trim(),
      format: addForm.format,
      lengthType: addForm.lengthType,
      maxLength: maxLen,
      description: addForm.description.trim(),
    },
  ];
  resetForm();
  baseImportId.value = null;
}

function handleBaseImport(idValue: number | null) {
  if (idValue === null || idValue === undefined) return;
  const base = DATA_ELEMENTS[idValue];
  if (!base) return;
  addForm.id = base.id;
  addForm.name = base.name;
  addForm.format = base.format;
  addForm.lengthType = base.lengthType;
  addForm.maxLength = base.maxLength;
  addForm.description = base.description;
}

function handleStartEdit(id: number) {
  const el = specElements.value.find((e) => e.id === id);
  if (el) {
    editSnapshot.value = { ...el };
    editingId.value = id;
  }
}

function handleUpdateElement(id: number, updates: Partial<DataElementDef>) {
  specElements.value = specElements.value.map((el) =>
    el.id === id ? { ...el, ...updates } : el,
  );
}

function handleCommitEdit() {
  editingId.value = null;
  editSnapshot.value = null;
}

function handleCancelEdit() {
  if (editSnapshot.value) {
    const snap = editSnapshot.value;
    specElements.value = specElements.value.map((el) =>
      el.id === snap.id ? snap : el,
    );
  }
  editingId.value = null;
  editSnapshot.value = null;
}

function handleRemove(id: number) {
  specElements.value = specElements.value.filter((el) => el.id !== id);
  editingId.value = null;
  editSnapshot.value = null;
}

function handleExport() {
  if (!specJson.value || typeof document === "undefined") return;
  const blob = new Blob([JSON.stringify(specJson.value, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(specTitle.value.trim() || "custom-spec")
    .replace(/\s+/g, "-")
    .toLowerCase()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function handleApply() {
  if (!specJson.value) return;
  definition.loadCustomDefinition(specJson.value);
  applied.value = true;
  setTimeout(() => (applied.value = false), 2000);
}

async function handleCopy() {
  if (!jsonString.value || typeof navigator === "undefined") return;
  await navigator.clipboard.writeText(jsonString.value);
  copied.value = true;
  setTimeout(() => (copied.value = false), 1500);
}

function handleReset() {
  specTitle.value = "";
  specElements.value = [];
  editingId.value = null;
  editSnapshot.value = null;
  resetForm();
  baseImportId.value = null;
  if (typeof localStorage !== "undefined") localStorage.removeItem(STORAGE_KEY);
  showReset.value = false;
}

function triggerImport() {
  fileInputEl.value?.click();
}

function handleFileImport(e: Event) {
  importError.value = null;
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (evt) => {
    try {
      const raw = JSON.parse(evt.target?.result as string);
      const result = validateCustomDefinition(raw);
      if (!result.valid) {
        importError.value = result.error;
        return;
      }
      specTitle.value = result.parsed.title;
      const elements: DataElementDef[] = [];
      for (const [key, val] of Object.entries(result.parsed.elements)) {
        const id = Number(key);
        if (val.name && val.format && val.lengthType && val.maxLength !== undefined) {
          elements.push({
            id,
            name: val.name,
            format: val.format,
            lengthType: val.lengthType,
            maxLength: val.maxLength,
            description: val.description ?? "",
            ...(val.tlv && { tlv: val.tlv }),
            ...(val.tlvTags && { tlvTags: val.tlvTags }),
          });
        }
      }
      specElements.value = elements;
      editingId.value = null;
      editSnapshot.value = null;
    } catch {
      importError.value = "Invalid JSON file";
    }
  };
  reader.readAsText(file);
  input.value = "";
}
</script>

<style scoped>
.cs-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
}

@media (min-width: 1024px) {
  .cs-grid {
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

.lbl-with-help {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}

.help-icon {
  background: transparent;
  border: none;
  padding: 0;
  cursor: pointer;
  color: var(--p-text-muted-color);
  opacity: 0.65;
  font-size: 0.9375rem;
  line-height: 1;
}

.help-icon:hover {
  opacity: 1;
  color: var(--p-primary-color);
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
  display: block;
  font-weight: 600;
  font-size: 1rem;
  margin-bottom: 0.5rem;
  color: var(--p-text-color);
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  margin: 0;
}

.import-row {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.import-select {
  max-width: 12.5rem;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.75rem;
}

@media (min-width: 640px) {
  .form-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-top: 0.75rem;
}

.name-field {
  grid-column: span 2;
}

.lbl {
  font-size: 0.78125rem;
  font-weight: 500;
  color: var(--p-text-muted-color);
}

.full {
  width: 100%;
}

.flex-1 {
  flex: 1;
}

.err {
  color: var(--p-red-500);
  font-size: 0.78125rem;
  margin-top: 0.5rem;
}

.add-btn-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 0.75rem;
}

.hint {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  margin: 0;
}

.card-hint {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  margin: 0;
  line-height: 1.4;
}

.italic {
  font-style: italic;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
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

.json-preview {
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 0.78125rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  padding: 0.75rem;
  overflow: auto;
  max-height: 31rem;
  margin: 0;
}
</style>
