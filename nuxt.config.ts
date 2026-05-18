import { fileURLToPath } from "node:url";
import Lara from "@primeuix/themes/lara";

export default defineNuxtConfig({
  compatibilityDate: "2025-01-01",
  devtools: { enabled: true },
  ssr: true,

  modules: [
    "@primevue/nuxt-module",
    "@pinia/nuxt",
    "pinia-plugin-persistedstate/nuxt",
  ],

  css: ["~/assets/css/main.css"],

  typescript: {
    strict: true,
    shim: false,
  },

  app: {
    head: {
      title: "ISO 8583 Playground",
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        {
          name: "description",
          content:
            "Create, parse, send, and simulate ISO 8583 financial messages",
        },
      ],
    },
  },

  alias: {
    "@": fileURLToPath(new URL("./", import.meta.url)),
  },

  runtimeConfig: {
    public: {
      enableSend: "true",
      enableSimulator: "true",
      enableFlowTest: "true",
    },
  },

  primevue: {
    options: {
      ripple: true,
      theme: {
        preset: Lara,
        options: {
          prefix: "p",
          darkModeSelector: ".app-dark",
          cssLayer: false,
        },
      },
    },
  },

  nitro: {
    serverAssets: [
      { baseName: "workers", dir: "server/workers" },
    ],
  },

  vite: {
    server: {
      watch: {
        ignored: ["**/dist/workers/**"],
      },
    },
  },
});
