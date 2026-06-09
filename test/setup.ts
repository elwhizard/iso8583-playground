import { config } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import PrimeVue from "primevue/config";
import { beforeEach } from "vitest";

beforeEach(() => {
  setActivePinia(createPinia());
});

config.global.plugins = [PrimeVue];

// Survives vi.unstubAllGlobals() in individual tests.
(globalThis as { useRuntimeConfig?: () => unknown }).useRuntimeConfig = () => ({
  app: { baseURL: "/" },
});
