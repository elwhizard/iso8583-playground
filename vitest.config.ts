import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: [
      { find: /^#shared\//, replacement: fileURLToPath(new URL("./shared/", import.meta.url)) },
      { find: /^@\/server/, replacement: fileURLToPath(new URL("./server", import.meta.url)) + "/" },
      { find: "@", replacement: fileURLToPath(new URL("./app", import.meta.url)) },
    ],
  },
  test: {
    environment: "happy-dom",
    globals: true,
    setupFiles: ["./test/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      exclude: [
        "node_modules/**",
        ".nuxt/**",
        ".output/**",
        "server/workers/dist/**",
        "**/*.config.*",
        "**/*.d.ts",
      ],
    },
  },
});
