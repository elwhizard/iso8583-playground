import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["server/workers/src/simulator-worker.ts"],
  outDir: "server/workers/dist",
  format: ["esm"],
  target: "node20",
  platform: "node",
  bundle: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  outExtension: () => ({ js: ".mjs" }),
  external: [],
  noExternal: [/.*/],
  tsconfig: "tsconfig.worker.json",
});
