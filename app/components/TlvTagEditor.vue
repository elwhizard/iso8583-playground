<template>
  <div class="tlv-editor">
    <span class="title">TLV Tags</span>

    <div v-if="tagEntries.length > 0" class="tag-list">
      <div v-for="[id, tag] in tagEntries" :key="id" class="tag-row">
        <span class="tag-id">{{ id }}</span>
        <span class="tag-name">{{ tag.name }}</span>
        <span v-if="tag.description" class="tag-desc" :title="tag.description">{{ tag.description }}</span>
        <span class="tag-meta">{{ tag.type }} [{{ tag.length }}]</span>
        <Button
          text
          size="small"
          icon="pi pi-pencil"
          aria-label="Edit tag"
          class="edit-btn"
          @click="handleEdit(id)"
        />
        <Button
          text
          size="small"
          severity="danger"
          icon="pi pi-times"
          aria-label="Remove tag"
          class="remove-btn"
          @click="handleRemove(id)"
        />
      </div>
    </div>

    <div class="draft-grid" @keydown.enter="onEnter">
      <InputText v-model="draft.tagId" class="f-tag" placeholder="Tag (3 digits)" maxlength="3" size="small" />
      <InputText v-model="draft.name" class="f-name" placeholder="Name" size="small" />
      <Select
        v-model="draft.type"
        class="f-type"
        :options="[{ value: 'an', label: 'an' }, { value: 'n', label: 'n' }]"
        option-label="label"
        option-value="value"
        size="small"
      />
      <InputText v-model="draft.length" class="f-length" type="number" placeholder="Length" :min="1" :max="999" size="small" />
      <InputText v-model="draft.description" class="f-desc" placeholder="Description (optional)" size="small" />
      <div class="f-actions">
        <Button :label="editingId ? 'Save Tag' : 'Add Tag'" size="small" class="submit-btn" @click="handleSubmit" />
        <Button v-if="editingId" label="Cancel" size="small" severity="secondary" class="cancel-btn" @click="reset" />
      </div>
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
// Tag id currently being edited (null = adding a new tag)
const editingId = ref<string | null>(null);

const tagEntries = computed(() =>
  Object.entries(props.tags).sort(([a], [b]) => a.localeCompare(b)),
);

function reset() {
  draft.tagId = "";
  draft.name = "";
  draft.type = "an";
  draft.length = "";
  draft.description = "";
  editingId.value = null;
  error.value = null;
}

function handleEdit(id: string) {
  const tag = props.tags[id];
  if (!tag) return;
  error.value = null;
  editingId.value = id;
  draft.tagId = id;
  draft.name = tag.name;
  draft.type = tag.type;
  draft.length = String(tag.length);
  draft.description = tag.description ?? "";
}

// Only text inputs submit on Enter; Enter on Cancel/Select/Button keeps its own behavior.
function onEnter(ev: KeyboardEvent) {
  if ((ev.target as HTMLElement).tagName !== "INPUT") return;
  ev.preventDefault();
  handleSubmit();
}

function handleSubmit() {
  error.value = null;
  const raw = draft.tagId.trim();
  if (!/^\d{1,3}$/.test(raw)) {
    error.value = "Tag ID must be 1-3 digits (e.g. 017)";
    return;
  }
  const id = raw.padStart(3, "0");
  if (!draft.name.trim()) {
    error.value = "Name is required";
    return;
  }
  const lenStr = String(draft.length).trim();
  const len = Number(lenStr);
  if (!/^\d+$/.test(lenStr) || len < 1 || len > 999) {
    error.value = "Length must be an integer between 1 and 999";
    return;
  }
  if (props.tags[id] && id !== editingId.value) {
    error.value = `Tag ${id} already exists`;
    return;
  }
  const next = { ...props.tags };
  if (editingId.value) {
    // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
    delete next[editingId.value];
  }
  const description = draft.description.trim();
  next[id] = {
    name: draft.name.trim(),
    type: draft.type,
    length: len,
    ...(description && { description }),
  };
  emit("update", next);
  reset();
}

function handleRemove(tagId: string) {
  const next = { ...props.tags };
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete next[tagId];
  if (editingId.value === tagId) reset();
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
  width: 2.25rem;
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

.tag-desc {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  opacity: 0.5;
}

.tag-meta {
  white-space: nowrap;
}

.draft-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 0.375rem;
}

.draft-grid > * {
  min-width: 0;
}

.f-name,
.f-desc,
.f-actions {
  grid-column: 1 / -1;
}

.f-actions {
  display: flex;
  gap: 0.375rem;
  justify-content: flex-end;
}

@media (min-width: 640px) {
  .draft-grid {
    grid-template-columns: 6.5rem minmax(0, 1fr) 4.5rem 5.5rem;
  }

  .f-name {
    grid-column: auto;
  }

  .f-actions {
    grid-column: 1 / -1;
  }
}

.error {
  font-size: 0.78125rem;
  color: var(--p-red-500);
  margin: 0;
}
</style>
