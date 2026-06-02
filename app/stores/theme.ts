import { defineStore } from "pinia";

export const useThemeStore = defineStore("theme", {
  state: () => ({
    isDark: false as boolean,
  }),
  actions: {
    setDark(value: boolean) {
      this.isDark = value;
      if (import.meta.client) {
        const root = document.documentElement;
        if (value) root.classList.add("app-dark");
        else root.classList.remove("app-dark");
      }
    },
    toggle() {
      this.setDark(!this.isDark);
    },
  },
  persist: {
    storage: import.meta.client ? window.localStorage : undefined,
  },
});
