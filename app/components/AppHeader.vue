<template>
  <header class="app-header">
    <div class="header-row">
      <div class="header-left">
        <Button
          text
          rounded
          class="mobile-only"
          aria-label="Toggle Sidebar"
          @click="sidebar.toggleMobileSidebar()"
        >
          <i :class="sidebar.isMobileOpen ? 'pi pi-times' : 'pi pi-bars'" />
        </Button>
        <span class="header-title">ISO 8583 Playground</span>
      </div>
      <div class="header-right">
        <DefinitionLoader />
        <ThemeToggleButton />
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { useSidebarStore } from "@/stores/sidebar";

const sidebar = useSidebarStore();
</script>

<style scoped>
.app-header {
  position: sticky;
  top: 0;
  z-index: 30;
  background: var(--p-content-background);
  border-bottom: 1px solid var(--p-content-border-color);
}

.header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.625rem 1.25rem;
  gap: 0.75rem;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.header-title {
  font-size: 1rem;
  font-weight: 700;
  color: var(--p-text-color);
  letter-spacing: -0.01em;
}

.mobile-only {
  display: inline-flex;
}

@media (min-width: 1024px) {
  .mobile-only {
    display: none;
  }
}
</style>
