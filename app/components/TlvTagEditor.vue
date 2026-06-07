<template>
  <div class="tlv-editor">
    <span class="title">TLV Tags</span>

    <div v-if="tagEntries.length > 0" class="tag-list">
      <div v-for="[id, tag] in tagEntries" :key="id" class="tag-row">
        <span class="tag-id">{{ id }}</span>
        <span class="tag-name">{{ tag.name }}</span>
        <span class="tag-meta">{{ tag.type }} [{{ tag.length }}]</span>
        <Button text size="small" severity="danger" icon="pi pi-times" @click="handleRemove(id)" />
      </div>
    </div>

    <div class="draft-grid">
      <InputText v-model="draft.tagId" placeholder="ID (hex)" maxlength="2" size="small" />
      <InputText v-model="draft.name" placeholder="Name" size="small" />
      <Select
        v-model="draft.type"
        :options="[{ value: 'an', label: 'an' }, { value: 'n', label: 'n' }]"
        option-label="label"
        option-value="value"
        size="small"
      />
      <InputText v-model="draft.length" type="number" placeholder="Length" :min="1" size="small" />
      <Button label="Add Tag" size="small" @click="handleAdd" />
    </div>

    <p v-if="error" class="error">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import type { TlvTagDef } from "#shared/utils/iso8583-definitions";

const props = defineProps<{
  tags: Record<string, TlvTagDef>;
}>();

const emit = defineEmits<{ update: [tags: Record<string, TlvTagDef>] }>();

const draft = reactive({
  tagId: "",
  name: "",
  type: "an" as "n" | "an",
  length: "",
  description: "",
});
const error = ref<string | null>(null);

const tagEntries = computed(() =>
  Object.entries(props.tags).sort(([a], [b]) => a.localeCompare(b)),
);

function reset() {
  draft.tagId = "";
  draft.name = "";
  draft.type = "an";
  draft.length = "";
  draft.description = "";
}

function handleAdd() {
  error.value = null;
  const id = draft.tagId.trim().toUpperCase();
  if (!/^[0-9A-F]{2}$/.test(id)) {
    error.value = "Tag ID must be 2 hex characters (00-FF)";
    return;
  }
  if (!draft.name.trim()) {
    error.value = "Name is required";
    return;
  }
  const len = parseInt(draft.length, 10);
  if (isNaN(len) || len < 1) {
    error.value = "Length must be a positive number";
    return;
  }
  if (props.tags[id]) {
    error.value = `Tag ${id} already exists`;
    return;
  }
  emit("update", {
    ...props.tags,
    [id]: {
      name: draft.name.trim(),
      type: draft.type,
      length: len,
      ...(draft.description.trim() && { description: draft.description.trim() }),
    },
  });
  reset();
}

function handleRemove(tagId: string) {
  const next = { ...props.tags };
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete next[tagId];
  emit("update", next);
}
</script>

<style scoped>
.tlv-editor {
  margin-top: 0.5rem;
  padding: 0.75rem;
  border-radius: var(--p-border-radius-md);
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--p-primary-color) 30%, transparent);
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.title {
  font-size: 0.78125rem;
  font-weight: 600;
  color: var(--p-primary-color);
}

.tag-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.tag-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.5rem;
  background: var(--p-content-background);
  border-radius: 4px;
  border: 1px solid color-mix(in srgb, var(--p-primary-color) 20%, transparent);
  font-size: 0.78125rem;
}

.tag-id {
  font-weight: 600;
  color: var(--p-primary-color);
  width: 2rem;
}

.tag-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tag-meta {
  opacity: 0.5;
}

.draft-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.375rem;
}

@media (min-width: 640px) {
  .draft-grid {
    grid-template-columns: repeat(5, 1fr);
  }
}

.error {
  font-size: 0.78125rem;
  color: var(--p-red-500);
  margin: 0;
}
</style>
