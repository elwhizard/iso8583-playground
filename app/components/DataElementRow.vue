<template>
  <div :id="`${idPrefix}${element.id}`">
    <div
      class="row"
      :class="{
        editing: isEditing,
        highlighted: isHighlighted && !isEditing,
      }"
    >
      <button
        class="chev"
        :class="{ active: expandable, disabled: !expandable }"
        :tabindex="expandable ? 0 : -1"
        :aria-label="expanded ? 'Collapse' : 'Expand'"
        @click="expandable && emit('toggleExpand', element.id)"
      >
        {{ expandable ? (expanded ? "▾" : "▸") : "·" }}
      </button>

      <span class="id-text" :class="`accent-${accentForId}`">
        DE{{ element.id }}
      </span>

      <div class="name-cell" :title="def?.description || def?.name">
        <span class="name-line">{{ def?.name || "Unknown" }}</span>
        <span v-if="def" class="meta-line">
          {{ def.format }} | {{ def.lengthType }} | max {{ def.maxLength }}
        </span>
      </div>

      <input
        v-if="isEditing"
        ref="inputEl"
        type="text"
        :value="element.value"
        :maxlength="def?.maxLength"
        class="value-input"
        @input="emit('updateValue', element.id, ($event.target as HTMLInputElement).value)"
        @keydown.enter="onEnter"
        @keydown.escape="onEscape"
        @blur="emit('fieldBlur', element.id)"
      >
      <span
        v-else
        class="value-text"
        :class="{ editable: mode === 'edit' }"
        :title="element.value"
        @click="mode === 'edit' && emit('startEdit', element.id)"
      >
        <span v-if="hasTlv" class="tlv-badge">TLV</span>
        <template v-if="showSent && sentValue !== undefined">
          <span class="strike">
            {{ sentValue.length > 16 ? sentValue.slice(0, 16) + "…" : sentValue }}
          </span>
          <span class="arrow">→</span>
        </template>
        {{ element.value }}
      </span>

      <div v-if="mode === 'edit'" class="actions">
        <button
          v-if="isEditing"
          class="done-btn"
          @mousedown="emit('commitIntent')"
          @click="emit('commitEdit', element.id)"
        >
          Done
        </button>
        <button
          v-else
          class="edit-btn"
          :class="`accent-${accentColor}`"
          title="Edit"
          @click="emit('startEdit', element.id)"
        >
          ✎
        </button>
        <button
          class="remove-btn"
          title="Remove"
          @mousedown="emit('commitIntent')"
          @click="emit('remove', element.id)"
        >
          ✕
        </button>
      </div>
    </div>

    <div v-if="expanded" class="detail-panel">
      <div v-if="element.value.length > 40" class="detail-line">
        <span class="detail-label">Value: </span>
        <span class="detail-value mono">{{ element.value }}</span>
      </div>
      <div v-if="showSent && sentValue !== undefined" class="detail-line">
        <span class="detail-label">Sent: </span>
        <span class="detail-value mono strike opacity-50">{{ sentValue }}</span>
      </div>
      <TlvDetail
        v-if="def && hasTlv"
        :value="element.value"
        :def="def"
        :editable="mode === 'edit'"
        @update="emit('updateValue', element.id, $event)"
        @commit="!isEditing && emit('commitEdit', element.id)"
      />
      <div v-if="def" class="meta-detail">
        {{ def.format }} / {{ def.lengthType }} / max {{ def.maxLength }} / len
        {{ element.value.length }}
        <template v-if="def.description"> — {{ def.description }}</template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, watch, ref } from "vue";
import type { DataElementDef } from "#shared/utils/iso8583-definitions";
import TlvDetail from "./TlvDetail.vue";

const props = defineProps<{
  element: { id: number; value: string };
  def: DataElementDef | undefined;
  mode: "edit" | "readonly" | "compare";
  accentColor: "blue" | "purple" | "teal";
  isEditing: boolean;
  isHighlighted: boolean;
  expanded: boolean;
  accentOverride?: string;
  showSent?: boolean;
  sentValue?: string;
  idPrefix?: string;
}>();

const emit = defineEmits<{
  toggleExpand: [id: number];
  startEdit: [id: number];
  updateValue: [id: number, value: string];
  commitEdit: [id: number];
  cancelEdit: [id: number];
  remove: [id: number];
  fieldBlur: [id: number];
  commitIntent: [];
}>();

const inputEl = ref<HTMLInputElement | null>(null);

watch(
  () => props.isEditing,
  async (v) => {
    if (v) {
      await nextTick();
      inputEl.value?.focus();
      inputEl.value?.select();
    }
  },
);

const expandable = computed(
  () => props.element.value.length > 40 || !!(props.def?.tlv && props.def?.tlvTags),
);

const hasTlv = computed(() => !!(props.def?.tlv && props.def?.tlvTags));

const accentForId = computed(() => props.accentOverride ?? props.accentColor);

function onEnter() {
  emit("commitIntent");
  emit("commitEdit", props.element.id);
}

function onEscape() {
  emit("commitIntent");
  emit("cancelEdit", props.element.id);
}
</script>

<style scoped>
.row {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.5rem;
  border-radius: 4px;
  font-size: 0.9375rem;
  background: color-mix(in srgb, var(--p-content-background) 94%, var(--p-text-color) 6%);
  border: 1px solid transparent;
  transition: background-color 0.25s, border-color 0.25s;
}

.row.editing {
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
  border-color: color-mix(in srgb, var(--p-primary-color) 40%, transparent);
}

.row.highlighted {
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--p-primary-color) 50%, transparent);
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
  opacity: 0.85;
  background: color-mix(in srgb, var(--p-content-background) 88%, var(--p-text-color) 12%);
}

.chev.disabled {
  color: transparent;
}

.id-text {
  width: 2.75rem;
  flex-shrink: 0;
  font-weight: 600;
  font-size: 0.9375rem;
}

.accent-blue,
.accent-teal,
.accent-success {
  color: var(--p-primary-color);
}

.accent-purple {
  color: var(--p-purple-500);
}

.accent-warn {
  color: var(--p-yellow-600);
}

.accent-muted {
  color: var(--p-text-muted-color);
}

.name-cell {
  width: 7rem;
  flex-shrink: 0;
  overflow: hidden;
}

@media (min-width: 768px) {
  .name-cell {
    width: 11rem;
  }
}

.name-line {
  display: block;
  font-size: 0.9375rem;
  color: var(--p-text-muted-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.meta-line {
  display: block;
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  opacity: 0.6;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.value-input {
  flex: 1;
  min-width: 0;
  padding: 0.125rem 0.5rem;
  border: 1px solid color-mix(in srgb, var(--p-primary-color) 40%, transparent);
  border-radius: 4px;
  background: var(--p-content-background);
  color: var(--p-text-color);
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 0.9375rem;
  outline: none;
}

.value-input:focus {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--p-primary-color) 30%, transparent);
}

.value-text {
  flex: 1;
  min-width: 0;
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 0.9375rem;
  color: var(--p-text-color);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.value-text.editable {
  cursor: pointer;
}

.tlv-badge {
  display: inline-block;
  font-family: var(--p-font-family);
  font-size: 0.78125rem;
  font-weight: 500;
  color: var(--p-primary-color);
  margin-right: 0.25rem;
}

.strike {
  text-decoration: line-through;
  opacity: 0.5;
  margin-right: 0.25rem;
}

.opacity-50 {
  opacity: 0.5;
}

.arrow {
  opacity: 0.7;
  margin-right: 0.25rem;
}

.actions {
  display: flex;
  align-items: center;
  gap: 0.125rem;
  width: 3.5rem;
  flex-shrink: 0;
  justify-content: flex-end;
}

.done-btn,
.edit-btn,
.remove-btn {
  border: none;
  background: transparent;
  cursor: pointer;
  border-radius: 4px;
  padding: 0.125rem 0.375rem;
  font-size: 0.9375rem;
}

.done-btn {
  background: color-mix(in srgb, var(--p-content-background) 86%, var(--p-text-color) 14%);
  font-size: 0.78125rem;
  color: var(--p-text-color);
}

.done-btn:hover {
  background: color-mix(in srgb, var(--p-content-background) 78%, var(--p-text-color) 22%);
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
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.detail-line {
  word-break: break-all;
}

.detail-label {
  color: var(--p-text-muted-color);
  font-weight: 500;
}

.detail-value {
  color: var(--p-text-color);
}

.mono {
  font-family: ui-monospace, SFMono-Regular, monospace;
}

.meta-detail {
  color: var(--p-text-muted-color);
  opacity: 0.65;
}
</style>
