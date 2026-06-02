<template>
  <div v-if="entries.length > 0 || errors.length > 0" class="tlv">
    <span class="title">TLV Breakdown</span>
    <div v-for="(t, idx) in entries" :key="idx" class="tlv-row">
      <span class="tag">{{ t.tag }}</span>
      <span class="tag-name">{{ t.tagDef?.name || "?" }}</span>
      <span class="length">[{{ t.length }}]</span>
      <span class="value mono">{{ t.value }}</span>
    </div>
    <p v-for="(err, idx) in errors" :key="`err-${idx}`" class="error">
      {{ err }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { parseTlv } from "#shared/utils/iso8583";
import type { DataElementDef } from "#shared/utils/iso8583-definitions";

const props = defineProps<{
  value: string;
  def: DataElementDef;
}>();

const parsed = computed(() => {
  if (!props.def.tlv || !props.def.tlvTags || !props.value) {
    return { entries: [], errors: [] };
  }
  return parseTlv(props.value, props.def.tlvTags);
});

const entries = computed(() => parsed.value.entries);
const errors = computed(() => parsed.value.errors);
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

.error {
  font-size: 0.78125rem;
  color: var(--p-red-500);
  margin: 0;
}
</style>
