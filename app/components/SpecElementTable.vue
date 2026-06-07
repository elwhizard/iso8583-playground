<template>
  <p v-if="sorted.length === 0" class="empty">
    No elements defined yet. Use the form above to add elements.
  </p>

  <div v-else>
    <div class="det-header">
      <span class="col-chev" />
      <span class="col-id">ID</span>
      <span class="col-name">Name</span>
      <span class="col-format">Format</span>
      <span class="col-actions" />
    </div>

    <div class="rows scroll">
      <template v-for="el in sorted" :key="el.id">
        <div v-if="editingId === el.id" class="editing-row">
          <div class="edit-head">
            <span class="edit-title">Editing DE{{ el.id }}</span>
            <div class="edit-actions">
              <Button size="small" label="Save" icon="pi pi-check" @click="emit('commitEdit')" />
              <Button size="small" text severity="secondary" label="Cancel" @click="emit('cancelEdit')" />
            </div>
          </div>
          <div class="edit-grid">
            <div class="field">
              <label class="lbl">Name</label>
              <InputText :model-value="el.name" size="small" class="full"
                @update:model-value="(v) => emit('updateElement', el.id, { name: v ?? '' })" />
            </div>
            <div class="field">
              <label class="lbl">Description</label>
              <InputText :model-value="el.description" size="small" class="full"
                @update:model-value="(v) => emit('updateElement', el.id, { description: v ?? '' })" />
            </div>
            <div class="field">
              <label class="lbl">Format</label>
              <Select :model-value="el.format" :options="FORMAT_OPTIONS" size="small" class="full"
                @update:model-value="(v) => emit('updateElement', el.id, { format: v })" />
            </div>
            <div class="field">
              <label class="lbl">Length Type</label>
              <Select :model-value="el.lengthType" :options="LENGTH_TYPE_OPTIONS" size="small" class="full"
                @update:model-value="(v) => emit('updateElement', el.id, { lengthType: v })" />
            </div>
            <div class="field">
              <label class="lbl">Max Length</label>
              <InputNumber :model-value="el.maxLength" :min="1" size="small" class="full"
                @update:model-value="(v) => emit('updateElement', el.id, { maxLength: v ?? 0 })" />
            </div>
            <div class="field tlv-toggle">
              <Checkbox :model-value="!!el.tlv" :binary="true" input-id="tlv-toggle"
                @update:model-value="(v) => emit('updateElement', el.id, { tlv: v })" />
              <label for="tlv-toggle" class="lbl">TLV Field</label>
            </div>
          </div>
          <TlvTagEditor
            v-if="el.tlv"
            :tags="el.tlvTags || {}"
            @update="(tags) => emit('updateElement', el.id, { tlvTags: tags })"
          />
        </div>

        <div v-else class="display-row">
          <div class="row-main">
            <button
              class="chev"
              :class="{ active: !!el.description, disabled: !el.description }"
              :tabindex="el.description ? 0 : -1"
              @click="el.description && toggleExpand(el.id)"
            >
              {{ el.description ? (expandedIds.has(el.id) ? "▾" : "▸") : "·" }}
            </button>
            <span class="id-text">DE{{ el.id }}</span>
            <div class="name-cell" :title="el.name">
              <span class="name-line">{{ el.name }}</span>
            </div>
            <span class="format-line">
              {{ el.format }} | {{ el.lengthType }} | max {{ el.maxLength }}
              <span v-if="el.tlv" class="tlv-tag">TLV</span>
            </span>
            <div class="actions">
              <button class="edit-btn" title="Edit" @click="emit('startEdit', el.id)">✎</button>
              <button class="remove-btn" title="Remove" @click="emit('remove', el.id)">✕</button>
            </div>
          </div>
          <div v-if="expandedIds.has(el.id) && el.description" class="detail-panel">
            <span class="detail-text">{{ el.description }}</span>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from "vue";
import type { DataElementDef } from "#shared/utils/iso8583-definitions";

const props = defineProps<{
  elements: DataElementDef[];
  editingId: number | null;
}>();

const emit = defineEmits<{
  startEdit: [id: number];
  updateElement: [id: number, updates: Partial<DataElementDef>];
  commitEdit: [];
  cancelEdit: [];
  remove: [id: number];
}>();

const FORMAT_OPTIONS: DataElementDef["format"][] = ["n", "an", "ans", "b", "z"];
const LENGTH_TYPE_OPTIONS: DataElementDef["lengthType"][] = ["fixed", "llvar", "lllvar"];

const expandedIds = reactive(new Set<number>());

function toggleExpand(id: number) {
  if (expandedIds.has(id)) expandedIds.delete(id);
  else expandedIds.add(id);
}

const sorted = computed(() => [...props.elements].sort((a, b) => a.id - b.id));
</script>

<style scoped>
.empty {
  font-size: 0.9375rem;
  font-style: italic;
  opacity: 0.5;
  padding: 1rem 0;
  text-align: center;
}

.det-header {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.5rem;
  border-bottom: 1px solid var(--p-content-border-color);
  margin-bottom: 0.125rem;
  font-size: 0.78125rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--p-text-muted-color);
}

.col-chev { width: 1.25rem; flex-shrink: 0; }
.col-id { width: 2.75rem; flex-shrink: 0; }
.col-name { width: 7rem; flex-shrink: 0; }
.col-format { flex: 1; min-width: 0; }
.col-actions { width: 3.5rem; flex-shrink: 0; }

@media (min-width: 768px) {
  .col-name { width: 9rem; }
}

.rows {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.scroll {
  max-height: 38rem;
  overflow-y: auto;
}

.editing-row {
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-primary-color) 30%, transparent);
  border-radius: var(--p-border-radius-md);
  padding: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.edit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.edit-title {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--p-primary-color);
}

.edit-actions {
  display: flex;
  gap: 0.375rem;
}

.edit-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem;
}

@media (min-width: 768px) {
  .edit-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.lbl {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
}

.full {
  width: 100%;
}

.tlv-toggle {
  flex-direction: row;
  align-items: center;
  gap: 0.5rem;
  padding-bottom: 0.25rem;
  align-self: end;
}

.display-row {
  display: flex;
  flex-direction: column;
}

.row-main {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.9375rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  border: 1px solid transparent;
}

.chev {
  width: 1.25rem;
  height: 1.25rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: transparent;
  border-radius: 4px;
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  cursor: default;
  flex-shrink: 0;
}

.chev.active {
  opacity: 0.55;
  cursor: pointer;
}

.chev.active:hover {
  opacity: 1;
  background: color-mix(in srgb, var(--p-content-background) 88%, var(--p-text-color) 12%);
}

.chev.disabled {
  color: transparent;
}

.id-text {
  width: 2.75rem;
  flex-shrink: 0;
  font-weight: 600;
  color: var(--p-primary-color);
}

.name-cell {
  width: 7rem;
  flex-shrink: 0;
  overflow: hidden;
}

@media (min-width: 768px) {
  .name-cell { width: 9rem; }
}

.name-line {
  display: block;
  font-size: 0.9375rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.format-line {
  flex: 1;
  min-width: 0;
  font-size: 0.78125rem;
  opacity: 0.55;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tlv-tag {
  margin-left: 0.375rem;
  color: var(--p-primary-color);
  font-weight: 500;
}

.actions {
  display: flex;
  align-items: center;
  gap: 0.125rem;
  width: 3.5rem;
  flex-shrink: 0;
  justify-content: flex-end;
}

.edit-btn,
.remove-btn {
  border: none;
  background: transparent;
  cursor: pointer;
  border-radius: 4px;
  padding: 0.125rem 0.375rem;
  font-size: 0.9375rem;
}

.edit-btn {
  color: var(--p-primary-color);
}

.edit-btn:hover {
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
}

.remove-btn {
  color: var(--p-red-500);
}

.remove-btn:hover {
  background: color-mix(in srgb, var(--p-red-500) 10%, transparent);
}

.detail-panel {
  margin-left: 1.75rem;
  margin-right: 0.5rem;
  padding: 0.25rem 0.5rem;
  font-size: 0.78125rem;
  border-left: 2px solid var(--p-content-border-color);
}

.detail-text {
  opacity: 0.75;
}
</style>
