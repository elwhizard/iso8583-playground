<template>
  <div v-if="entries.length > 0 || errors.length > 0 || editable" class="tlv">
    <span class="title">TLV Breakdown</span>
    <div v-for="(t, idx) in entries" :key="idx" class="tlv-row">
      <span class="tag">{{ t.tag }}</span>
      <span class="tag-name">{{ t.tagDef?.name || "?" }}</span>
      <span class="length">[{{ t.length }}]</span>
      <template v-if="canEdit">
        <input
          type="text"
          class="value-input mono"
          :value="t.value"
          :aria-label="`Tag ${t.tag} value`"
          @input="onInput(idx, $event.target as HTMLInputElement)"
          @blur="onBlur(idx)"
        >
        <span v-if="t.tagDef" class="length" :class="{ warn: t.value.length !== t.tagDef.length }">
          {{ t.value.length }}/{{ t.tagDef.length }}
        </span>
        <button class="remove" title="Remove tag" @click="removeAt(idx)">✕</button>
      </template>
      <span v-else class="value mono">{{ t.value }}</span>
    </div>
    <select v-if="canEdit && addable.length > 0" class="add-select" aria-label="Add tag" @change="onAdd">
      <option value="">+ Add tag…</option>
      <option v-for="tag in addable" :key="tag" :value="tag">{{ tag }} {{ def.tlvTags![tag]!.name }}</option>
    </select>
    <p v-for="(err, idx) in errors" :key="`err-${idx}`" class="error">
      {{ err }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { encodeTlv, padTlvValue, parseTlv } from "#shared/utils/iso8583";
import type { DataElementDef } from "#shared/utils/iso8583-definitions";

const props = defineProps<{
  value: string;
  def: DataElementDef;
  editable?: boolean;
}>();

const emit = defineEmits<{
  update: [value: string];
  commit: [];
}>();

const parsed = computed(() => {
  if (!props.def.tlv || !props.def.tlvTags || !props.value) {
    return { entries: [], errors: [] };
  }
  return parseTlv(props.value, props.def.tlvTags);
});

const entries = computed(() => parsed.value.entries);
const errors = computed(() => parsed.value.errors);
// Editing a malformed parse would destroy data, so inputs only render for clean parses.
const canEdit = computed(() => !!props.editable && errors.value.length === 0);
const addable = computed(() => {
  const present = new Set(entries.value.map((e) => e.tag));
  return Object.keys(props.def.tlvTags ?? {}).filter((t) => !present.has(t));
});

// Returns false (and emits nothing) when the encoded TLV would not fit the DE or a 3-digit length.
function emitEntries(list: Array<{ tag: string; value: string }>): boolean {
  // No tagDefs: encode with each value's actual length (no padding while typing).
  const encoded = encodeTlv(list.map(({ tag, value }) => ({ tag, value })));
  if (encoded.length > props.def.maxLength || list.some((e) => e.value.length > 999)) return false;
  emit("update", encoded);
  return true;
}

function onInput(idx: number, input: HTMLInputElement) {
  const ok = emitEntries(entries.value.map((e, i) => (i === idx ? { ...e, value: input.value } : e)));
  // Rejected edit: the prop didn't change so no re-render; put the DOM back.
  if (!ok) input.value = entries.value[idx]!.value;
}

function onBlur(idx: number) {
  const e = entries.value[idx];
  if (!e) return; // row already removed
  const padded = e.value ? padTlvValue(e.value, e.tagDef) : e.value; // leave a new, empty tag empty
  if (padded !== e.value) emitEntries(entries.value.map((x, i) => (i === idx ? { ...x, value: padded } : x)));
  emit("commit");
}

function removeAt(idx: number) {
  if (emitEntries(entries.value.filter((_, i) => i !== idx))) emit("commit");
}

function onAdd(ev: Event) {
  const sel = ev.target as HTMLSelectElement;
  const tag = sel.value;
  sel.value = "";
  if (!tag) return;
  if (emitEntries([...entries.value, { tag, value: "" }])) emit("commit");
}
</script>

<style scoped>
.tlv {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.title {
  font-size: 0.78125rem;
  font-weight: 600;
  color: var(--p-primary-color);
}

.tlv-row {
  display: flex;
  gap: 0.375rem;
  font-size: 0.78125rem;
}

.tag {
  font-weight: 600;
  color: var(--p-primary-color);
}

.tag-name {
  color: var(--p-text-muted-color);
  opacity: 0.75;
}

.length {
  color: var(--p-text-muted-color);
  opacity: 0.5;
}

.value {
  color: var(--p-text-color);
  word-break: break-all;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, monospace;
}

.value-input {
  flex: 1;
  min-width: 0;
  font-size: 0.78125rem;
  padding: 0 0.25rem;
  color: var(--p-text-color);
  background: transparent;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.25rem;
}

.length.warn {
  color: var(--p-orange-500);
  opacity: 1;
}

.remove,
.add-select {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  background: transparent;
  border: none;
  cursor: pointer;
}

.add-select {
  align-self: flex-start;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.25rem;
}

.error {
  font-size: 0.78125rem;
  color: var(--p-red-500);
  margin: 0;
}
</style>
