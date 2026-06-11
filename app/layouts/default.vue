<template>
  <div class="app-layout">
    <AppSidebar />
    <Backdrop />
    <div class="main-column" :class="contentClass">
      <AppHeader />
      <main class="main-content">
        <slot />
      </main>
    </div>
    <ConfirmDialog />
    <Toast />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted } from "vue";
import { useSidebarStore } from "@/stores/sidebar";
import { useSimulatorRunsStore } from "@/stores/simulatorRuns";

const sidebar = useSidebarStore();

// Poll running simulations app-wide so the sidebar badge stays current
// regardless of which tab is open. Only when the simulator feature is enabled.
const { enableSimulator } = useRuntimeConfig().public;
const simulatorRuns = useSimulatorRunsStore();
onMounted(() => {
  if (enableSimulator) simulatorRuns.startPolling();
});
onUnmounted(() => {
  if (enableSimulator) simulatorRuns.stopPolling();
});

const contentClass = computed(() => {
  if (sidebar.isMobileOpen) return "ml-0";
  return sidebar.isExpanded ? "ml-expanded" : "ml-collapsed";
});
</script>

<style scoped>
.app-layout {
  min-height: 100vh;
  background: var(--p-content-background);
}

.main-column {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  min-width: 0;
  transition: margin-left 0.25s ease-in-out;
  margin-left: 0;
}

@media (min-width: 1024px) {
  .main-column.ml-expanded {
    margin-left: 290px;
  }
  .main-column.ml-collapsed {
    margin-left: 90px;
  }
}

.main-content {
  flex: 1;
  padding: 1.25rem;
  max-width: 1536px;
  width: 100%;
  min-width: 0;
  margin: 0 auto;
}

@media (min-width: 768px) {
  .main-content {
    padding: 1.5rem;
  }
}
</style>
