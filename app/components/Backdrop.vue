<!-- eslint-disable vue/multi-word-component-names -->
<template>
  <div
    v-if="sidebar.isMobileOpen"
    class="backdrop"
    @click="sidebar.toggleMobileSidebar()"
  />
</template>

<script setup lang="ts">
import { useSidebarStore } from "@/stores/sidebar";

const sidebar = useSidebarStore();
</script>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 40;
}

@media (min-width: 1024px) {
  .backdrop {
    display: none;
  }
}
</style>
