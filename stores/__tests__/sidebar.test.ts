import { describe, it, expect, beforeEach } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { useSidebarStore } from "../sidebar";

describe("useSidebarStore", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it("has default state", () => {
    const store = useSidebarStore();
    expect(store.isExpanded).toBe(true);
    expect(store.isMobileOpen).toBe(false);
    expect(store.isHovered).toBe(false);
    expect(store.activeItem).toBeNull();
    expect(store.openSubmenu).toBeNull();
    expect(store.activeTab).toBe("create");
  });

  it("toggleSidebar toggles isExpanded", () => {
    const store = useSidebarStore();
    store.toggleSidebar();
    expect(store.isExpanded).toBe(false);
    store.toggleSidebar();
    expect(store.isExpanded).toBe(true);
  });

  it("toggleMobileSidebar toggles isMobileOpen", () => {
    const store = useSidebarStore();
    store.toggleMobileSidebar();
    expect(store.isMobileOpen).toBe(true);
    store.toggleMobileSidebar();
    expect(store.isMobileOpen).toBe(false);
  });

  it("setIsHovered sets isHovered", () => {
    const store = useSidebarStore();
    store.setIsHovered(true);
    expect(store.isHovered).toBe(true);
    store.setIsHovered(false);
    expect(store.isHovered).toBe(false);
  });

  it("setActiveItem sets activeItem", () => {
    const store = useSidebarStore();
    store.setActiveItem("test-item");
    expect(store.activeItem).toBe("test-item");
    store.setActiveItem(null);
    expect(store.activeItem).toBeNull();
  });

  it("toggleSubmenu toggles openSubmenu", () => {
    const store = useSidebarStore();
    store.toggleSubmenu("menu1");
    expect(store.openSubmenu).toBe("menu1");
    store.toggleSubmenu("menu1");
    expect(store.openSubmenu).toBeNull();
  });

  it("toggleSubmenu switches between different menus", () => {
    const store = useSidebarStore();
    store.toggleSubmenu("menu1");
    store.toggleSubmenu("menu2");
    expect(store.openSubmenu).toBe("menu2");
  });

  it("setActiveTab sets activeTab", () => {
    const store = useSidebarStore();
    store.setActiveTab("parse");
    expect(store.activeTab).toBe("parse");
    store.setActiveTab("simulator");
    expect(store.activeTab).toBe("simulator");
  });
});
