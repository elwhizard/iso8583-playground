<template>
  <div class="definition-loader">
    <input
      ref="fileInputEl"
      type="file"
      accept=".json,application/json"
      style="display: none"
      @change="onFileChange"
    >
    <Button
      v-if="!definition.customTitle"
      size="small"
      severity="secondary"
      outlined
      label="Load Spec"
      icon="pi pi-upload"
      @click="triggerFileInput"
    />
    <div v-else class="loaded">
      <Tag :value="definition.customTitle" severity="info" icon="pi pi-check" />
      <Button
        size="small"
        text
        severity="secondary"
        icon="pi pi-times"
        aria-label="Clear custom spec"
        @click="definition.clearCustomDefinition"
      />
    </div>
    <Toast />
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useToast } from "primevue/usetoast";
import { useDefinitionStore } from "@/stores/definition";
import { validateCustomDefinition } from "@/lib/definition-spec";

const definition = useDefinitionStore();
const toast = useToast();
const fileInputEl = ref<HTMLInputElement | null>(null);

function triggerFileInput() {
  fileInputEl.value?.click();
}

async function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const result = validateCustomDefinition(data);
    if (!result.valid) {
      toast.add({
        severity: "error",
        summary: "Invalid custom spec",
        detail: result.error,
        life: 6000,
      });
      return;
    }
    definition.loadCustomDefinition(result.parsed);
    toast.add({
      severity: "success",
      summary: "Custom spec loaded",
      detail: result.parsed.title,
      life: 3000,
    });
  } catch (err) {
    toast.add({
      severity: "error",
      summary: "Failed to read file",
      detail: err instanceof Error ? err.message : String(err),
      life: 5000,
    });
  } finally {
    input.value = "";
  }
}
</script>

<style scoped>
.definition-loader {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.loaded {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
}
</style>
