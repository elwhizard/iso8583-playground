<template>
  <div class="stat-card" :class="`tone-${tone}`">
    <div class="stat-label">{{ label }}</div>
    <div class="stat-value">{{ value }}</div>
    <div v-if="sub" class="stat-sub">{{ sub }}</div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  label: string;
  value: string | number;
  sub?: string;
  tone?: "default" | "success" | "warn" | "info" | "danger";
}>();
</script>

<style scoped>
.stat-card {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: 10px;
  padding: 0.75rem 0.875rem;
  min-width: 0;
}

.stat-label {
  font-size: 0.78125rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--p-text-muted-color);
}

.stat-value {
  font-size: 1.375rem;
  font-weight: 700;
  font-family: ui-monospace, SFMono-Regular, monospace;
  margin-top: 0.25rem;
  color: var(--p-text-color);
}

.stat-sub {
  font-size: 0.78125rem;
  color: var(--p-text-muted-color);
  margin-top: 0.125rem;
}

.tone-success .stat-value { color: var(--p-green-500); }
.tone-warn .stat-value { color: var(--p-yellow-600); }
.tone-info .stat-value { color: var(--p-primary-color); }
.tone-danger .stat-value { color: var(--p-red-500); }
</style>
