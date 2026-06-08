import { defineStore } from "pinia";

export type TabId =
  | "create"
  | "parse"
  | "send"
  | "simulator"
  | "customSpec"
  | "flowTest"
  | "converter";

export const useSidebarStore = defineStore("sidebar", {
  state: () => ({
    isExpanded: true,
    isMobileOpen: false,
    isHovered: false,
    activeItem: null as string | null,
    openSubmenu: null as string | null,
    activeTab: "create" as TabId,
  }),
  actions: {
    toggleSidebar() {
      this.isExpanded = !this.isExpanded;
    },
    toggleMobileSidebar() {
      this.isMobileOpen = !this.isMobileOpen;
    },
    setIsHovered(value: boolean) {
      this.isHovered = value;
    },
    setActiveItem(item: string | null) {
      this.activeItem = item;
    },
    toggleSubmenu(item: string) {
      this.openSubmenu = this.openSubmenu === item ? null : item;
    },
    setActiveTab(tab: TabId) {
      this.activeTab = tab;
    },
  },
});
