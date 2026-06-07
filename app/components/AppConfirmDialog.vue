<template>
  <Dialog
    v-model:visible="visible"
    :header="title"
    modal
    :draggable="false"
    :style="{ width: '28rem' }"
    @hide="emit('cancel')"
  >
    <p class="confirm-message">{{ message }}</p>
    <template #footer>
      <Button
        label="Cancel"
        text
        severity="secondary"
        @click="onCancel"
      />
      <Button
        :label="confirmLabel"
        :severity="confirmSeverity"
        @click="onConfirm"
      />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed } from "vue";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    confirmSeverity?:
      | "primary"
      | "secondary"
      | "success"
      | "info"
      | "warn"
      | "danger"
      | "contrast";
  }>(),
  {
    confirmLabel: "Confirm",
    confirmSeverity: "danger",
  },
);

const emit = defineEmits<{
  confirm: [];
  cancel: [];
}>();

const visible = computed({
  get: () => props.open,
  set: (v) => {
    if (!v) emit("cancel");
  },
});

function onConfirm() {
  emit("confirm");
}

function onCancel() {
  emit("cancel");
}
</script>

<style scoped>
.confirm-message {
  margin: 0;
  font-size: 0.9375rem;
  color: var(--p-text-muted-color);
  line-height: 1.5;
}
</style>
