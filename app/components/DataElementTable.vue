<template>
  <div class="det">
    <div class="det-header">
      <span class="col-chev" />
      <span class="col-id">ID</span>
      <span class="col-name">Name</span>
      <span class="col-value">Value</span>
      <span v-if="mode === 'edit'" class="col-actions" />
    </div>

    <div v-if="mode === 'compare' && compareGroups" :class="maxHeight ? 'scroll' : ''" :style="maxHeight ? { maxHeight } : {}">
      <template v-for="group in ['newDEs', 'changedDEs', 'similarDEs'] as const" :key="group">
        <div class="section-header">
          <span class="dot" :class="`dot-${group}`" />
          <span class="section-label" :class="`label-${group}`">
            {{ groupLabel(group) }} ({{ compareGroups[group].length }})
          </span>
        </div>
        <template v-if="compareGroups[group].length > 0">
          <DataElementRow
            v-for="el in compareGroups[group]"
            :key="el.id"
            :element="el"
            :def="definitions[el.id]"
            :mode="mode"
            :accent-color="accentColor"
            :is-editing="false"
            :is-highlighted="highlightedId === el.id"
            :expanded="expandedIds.has(el.id)"
            :accent-override="accentForGroup(group)"
            :show-sent="group === 'changedDEs'"
            :sent-value="sentElements?.[el.id]"
            :id-prefix="idPrefix"
            @toggle-expand="toggleExpand"
          />
        </template>
        <p v-else class="empty">None</p>
      </template>
    </div>

    <div v-else :class="maxHeight ? 'scroll rows' : 'rows'" :style="maxHeight ? { maxHeight } : {}">
      <DataElementRow
        v-for="el in sorted"
        :key="el.id"
        :element="el"
        :def="definitions[el.id]"
        :mode="mode"
        :accent-color="accentColor"
        :is-editing="mode === 'edit' && editingId === el.id"
        :is-highlighted="highlightedId === el.id"
        :expanded="expandedIds.has(el.id)"
        :id-prefix="idPrefix"
        @toggle-expand="toggleExpand"
        @start-edit="emitStartEdit"
        @update-value="emitUpdateValue"
        @commit-edit="emitCommitEdit"
        @cancel-edit="emitCancelEdit"
        @remove="emitRemove"
        @field-blur="emitFieldBlur"
        @commit-intent="emitCommitIntent"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive } from "vue";
import type { DataElementDef } from "#shared/utils/iso8583-definitions";
import DataElementRow from "./DataElementRow.vue";

export type AccentColor = "blue" | "purple" | "teal";

interface Props {
  elements: Array<{ id: number; value: string }>;
  definitions: Record<number, DataElementDef>;
  mode: "edit" | "readonly" | "compare";
  accentColor: AccentColor;
  editingId?: number | null;
  sentElements?: Record<number, string>;
  highlightedId?: number | null;
  idPrefix?: string;
  maxHeight?: string;
}

const props = withDefaults(defineProps<Props>(), {
  editingId: null,
  highlightedId: null,
  idPrefix: "de-",
});

const emit = defineEmits<{
  startEdit: [id: number];
  updateValue: [id: number, value: string];
  commitEdit: [id: number];
  cancelEdit: [id: number];
  remove: [id: number];
  fieldBlur: [id: number];
  commitIntent: [];
}>();

const expandedIds = reactive(new Set<number>());

function toggleExpand(id: number) {
  if (expandedIds.has(id)) expandedIds.delete(id);
  else expandedIds.add(id);
}

const sorted = computed(() =>
  [...props.elements].sort((a, b) => a.id - b.id),
);

const compareGroups = computed(() => {
  if (props.mode !== "compare" || !props.sentElements) return null;
  const sentIds = new Set(Object.keys(props.sentElements).map(Number));
  const newDEs: Array<{ id: number; value: string }> = [];
  const changedDEs: Array<{ id: number; value: string }> = [];
  const similarDEs: Array<{ id: number; value: string }> = [];

  for (const el of sorted.value) {
    if (!sentIds.has(el.id)) newDEs.push(el);
    else if (props.sentElements[el.id] !== el.value) changedDEs.push(el);
    else similarDEs.push(el);
  }
  return { newDEs, changedDEs, similarDEs };
});

function groupLabel(g: "newDEs" | "changedDEs" | "similarDEs"): string {
  return g === "newDEs" ? "New" : g === "changedDEs" ? "Changed" : "Similar";
}

function accentForGroup(g: "newDEs" | "changedDEs" | "similarDEs"): string {
  return g === "newDEs" ? "success" : g === "changedDEs" ? "warn" : "muted";
}

function emitStartEdit(id: number) { emit("startEdit", id); }
function emitUpdateValue(id: number, value: string) { emit("updateValue", id, value); }
function emitCommitEdit(id: number) { emit("commitEdit", id); }
function emitCancelEdit(id: number) { emit("cancelEdit", id); }
function emitRemove(id: number) { emit("remove", id); }
function emitFieldBlur(id: number) { emit("fieldBlur", id); }
function emitCommitIntent() { emit("commitIntent"); }
</script>

<style scoped>
.det {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.det-header,
.section-header {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.5rem;
  border-bottom: 1px solid var(--p-content-border-color);
  margin-bottom: 0.125rem;
}

.det-header {
  font-size: 0.78125rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--p-text-muted-color);
}

.section-header {
  border-bottom: none;
  margin-top: 0.375rem;
}

.section-header:first-child {
  margin-top: 0;
}

.col-chev {
  width: 1.25rem;
  flex-shrink: 0;
}

.col-id {
  width: 2.75rem;
  flex-shrink: 0;
}

.col-name {
  width: 7rem;
  flex-shrink: 0;
}

@media (min-width: 768px) {
  .col-name {
    width: 11rem;
  }
}

.col-value {
  flex: 1;
  min-width: 0;
}

.col-actions {
  width: 3.5rem;
  flex-shrink: 0;
}

.rows {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.scroll {
  overflow-y: auto;
}

.dot {
  display: inline-block;
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 9999px;
  flex-shrink: 0;
}

.dot-newDEs { background: var(--p-green-500); }
.dot-changedDEs { background: var(--p-yellow-500); }
.dot-similarDEs { background: var(--p-surface-400); }

.section-label {
  font-size: 0.78125rem;
  font-weight: 600;
}

.label-newDEs { color: var(--p-green-500); }
.label-changedDEs { color: var(--p-yellow-600); }
.label-similarDEs { color: var(--p-text-muted-color); }

.empty {
  font-size: 0.78125rem;
  font-style: italic;
  color: var(--p-text-muted-color);
  padding: 0.125rem 0 0.125rem 2.25rem;
  margin: 0;
  opacity: 0.5;
}
</style>
