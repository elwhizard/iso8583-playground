<template>
  <aside
    class="app-sidebar"
    :class="{
      'is-expanded': showFull,
      'is-collapsed': !showFull,
      'mobile-open': sidebar.isMobileOpen,
    }"
    @mouseenter="!sidebar.isExpanded && sidebar.setIsHovered(true)"
    @mouseleave="sidebar.setIsHovered(false)"
  >
    <div class="sidebar-header" :class="{ centered: !showFull }">
      <Button
        text
        rounded
        aria-label="Toggle Sidebar"
        class="desktop-only"
        @click="sidebar.toggleSidebar()"
      >
        <i class="pi pi-bars" />
      </Button>
    </div>

    <nav class="sidebar-nav">
      <div
        v-for="category in visibleCategories"
        :key="category.label"
        class="nav-category"
      >
        <div class="category-label" :class="{ collapsed: !showFull }">
          <i :class="category.icon" />
          <span v-if="showFull" class="category-label-text">
            {{ category.label }}
          </span>
        </div>
        <ul class="category-items">
          <li v-for="item in category.items" :key="item.tab">
            <button
              class="nav-item"
              :class="{
                active: sidebar.activeTab === item.tab,
                collapsed: !showFull,
              }"
              :aria-label="item.name"
              @click="selectTab(item.tab)"
            >
              <i :class="item.icon" />
              <span v-if="showFull" class="nav-item-label">{{ item.name }}</span>
              <span
                v-if="item.badge"
                class="nav-badge"
                :class="{ collapsed: !showFull }"
                :title="`${item.badge} running`"
              >{{ item.badge }}</span>
            </button>
          </li>
        </ul>
      </div>
    </nav>
  </aside>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useSidebarStore, type TabId } from "@/stores/sidebar";
import { useSimulatorRunsStore } from "@/stores/simulatorRuns";

const sidebar = useSidebarStore();
const simulatorRuns = useSimulatorRunsStore();
const runtime = useRuntimeConfig();

const { enableSend: sendEnabled, enableSimulator: simulatorEnabled, enableFlowTest: flowTestEnabled } = runtime.public;

interface NavItem {
  name: string;
  icon: string;
  tab: TabId;
  badge?: number;
}

interface NavCategory {
  label: string;
  icon: string;
  items: NavItem[];
}

const visibleCategories = computed<NavCategory[]>(() => {
  const messaging: NavItem[] = [
    { name: "Create Message", icon: "pi pi-file-edit", tab: "create" },
    { name: "Parse Message", icon: "pi pi-file", tab: "parse" },
  ];
  if (sendEnabled) {
    messaging.push({ name: "Send Message", icon: "pi pi-send", tab: "send" });
  }
if (flowTestEnabled) {
    messaging.push({ name: "Flow Test", icon: "pi pi-bolt", tab: "flowTest" });
  }
  if (simulatorEnabled) {
    messaging.push({
      name: "Simulator",
      icon: "pi pi-th-large",
      tab: "simulator",
      badge: simulatorRuns.count || undefined,
    });
  }
  return [
    { label: "Messaging", icon: "pi pi-comments", items: messaging },
    {
      label: "Specification",
      icon: "pi pi-clipboard",
      items: [
        { name: "Create Custom Spec", icon: "pi pi-list", tab: "customSpec" },
      ],
    },
    {
      label: "Tools",
      icon: "pi pi-wrench",
      items: [
        { name: "ISO 20022 Converter", icon: "pi pi-arrow-right-arrow-left", tab: "converter" },
      ],
    },
  ];
});

const showFull = computed(
  () => sidebar.isExpanded || sidebar.isMobileOpen || sidebar.isHovered,
);

function selectTab(tab: TabId) {
  sidebar.setActiveTab(tab);
  if (sidebar.isMobileOpen) sidebar.toggleMobileSidebar();
}
</script>

<style scoped>
.app-sidebar {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  z-index: 50;
  background: var(--p-content-background);
  border-right: 1px solid var(--p-content-border-color);
  display: flex;
  flex-direction: column;
  transition: width 0.25s ease-in-out, transform 0.25s ease-in-out;
  width: 290px;
  transform: translateX(-100%);
}

.app-sidebar.is-collapsed {
  width: 90px;
}

@media (min-width: 1024px) {
  .app-sidebar {
    transform: translateX(0);
  }
}

.app-sidebar.mobile-open {
  transform: translateX(0);
}

.sidebar-header {
  padding: 0.875rem 0.75rem;
  display: flex;
  justify-content: flex-start;
  border-bottom: 1px solid var(--p-content-border-color);
}

.sidebar-header.centered {
  justify-content: center;
}

.desktop-only {
  display: none;
}

@media (min-width: 1024px) {
  .desktop-only {
    display: inline-flex;
  }
}

.sidebar-nav {
  flex: 1;
  overflow-y: auto;
  padding: 0.5rem 0.75rem;
}

.nav-category + .nav-category {
  margin-top: 1.25rem;
}

.category-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem 0.625rem;
  font-size: 0.78125rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--p-text-muted-color);
}

.category-label.collapsed {
  justify-content: center;
}

.category-label-text {
  white-space: nowrap;
}

.category-items {
  list-style: none;
  padding: 0;
  margin: 0.25rem 0 0;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.nav-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.625rem;
  padding: 0.5rem 0.75rem;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--p-text-color);
  cursor: pointer;
  font-size: 0.9375rem;
  text-align: left;
  transition: background-color 0.15s, color 0.15s;
}

.nav-item.collapsed {
  justify-content: center;
}

.nav-item:hover {
  background: color-mix(in srgb, var(--p-primary-color) 10%, transparent);
  color: var(--p-text-color);
}

.nav-item.active {
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}

.nav-item.active:hover {
  background: var(--p-primary-hover-color, var(--p-primary-color));
  color: var(--p-primary-contrast-color);
}

.nav-item > i {
  font-size: 0.9375rem;
}

.nav-item-label {
  white-space: nowrap;
}

.nav-badge {
  margin-left: auto;
  min-width: 1.25rem;
  height: 1.25rem;
  padding: 0 0.375rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  font-size: 0.6875rem;
  font-weight: 700;
  line-height: 1;
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}

/* On the active item the pill would clash with the filled background — invert it. */
.nav-item.active .nav-badge {
  background: var(--p-primary-contrast-color);
  color: var(--p-primary-color);
}

/* Collapsed rail: float a compact count over the icon. */
.nav-badge.collapsed {
  margin-left: 0;
  position: absolute;
  top: 0.25rem;
  right: 0.25rem;
  min-width: 1rem;
  height: 1rem;
  padding: 0 0.25rem;
  font-size: 0.625rem;
}

.nav-item {
  position: relative;
}
</style>
