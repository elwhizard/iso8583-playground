import { definePreset } from "@primeuix/themes";
import Aura from "@primeuix/themes/aura";

const AppPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: "{cyan.50}",
      100: "{cyan.100}",
      200: "{cyan.200}",
      300: "{cyan.300}",
      400: "{cyan.400}",
      500: "{cyan.500}",
      600: "{cyan.600}",
      700: "{cyan.700}",
      800: "{cyan.800}",
      900: "{cyan.900}",
      950: "{cyan.950}",
    },
    colorScheme: {
      light: {
        primary: {
          color: "{teal.600}",
          contrastColor: "#ffffff",
          hoverColor: "{teal.700}",
          activeColor: "{teal.800}",
        },
        highlight: {
          background: "{teal.50}",
          focusBackground: "{teal.100}",
          color: "{teal.700}",
          focusColor: "{teal.800}",
        },
      },
      dark: {
        primary: {
          color: "{cyan.400}",
          contrastColor: "{surface.900}",
          hoverColor: "{cyan.300}",
          activeColor: "{cyan.200}",
        },
        highlight: {
          background: "color-mix(in srgb, {cyan.400}, transparent 84%)",
          focusBackground: "color-mix(in srgb, {cyan.400}, transparent 76%)",
          color: "rgba(255,255,255,.87)",
          focusColor: "rgba(255,255,255,.87)",
        },
      },
    },
  },
});

export default defineNuxtConfig({
  compatibilityDate: "2026-05-01",
  devtools: { enabled: process.env.NODE_ENV === "dev" },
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
    tsConfig: {
      compilerOptions: {
        noUncheckedIndexedAccess: false,
      },
    },
  },

  app: {
    baseURL: process.env.NUXT_APP_BASE_URL || "/",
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

  runtimeConfig: {
    public: {
      enableSend: true,
      enableSimulator: true,
      enableFlowTest: true,
      // Simulator input limits. Override via NUXT_PUBLIC_MAX_TPS /
      // NUXT_PUBLIC_MAX_DURATION_MINUTES. Read on the client (input bounds +
      // messages) and on the server (enforcement) for a single source of truth.
      maxTps: 300,
      maxDurationMinutes: 120,
      // Ceiling on derived connection-pool size. Override via
      // NUXT_PUBLIC_MAX_POOL_SIZE. Keep MAX_CONCURRENT_WORKERS × this under the
      // process `ulimit -n`, or socket creation fails with EMFILE.
      maxPoolSize: 64,
    },
  },

  primevue: {
    options: {
      ripple: true,
      theme: {
        preset: AppPreset,
        options: {
          prefix: "p",
          darkModeSelector: ".app-dark",
          cssLayer: false,
        },
      },
    },
  },

  routeRules: {
    "/**": {
      headers: {
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
      },
    },
  },

  nitro: {
    typescript: {
      tsConfig: {
        exclude: ["../server/workers"],
        compilerOptions: {
          noUncheckedIndexedAccess: false,
        },
      },
    },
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
