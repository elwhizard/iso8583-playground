# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.8] - 2026-10-16

### Security

- **Applied non-breaking dependency security fixes** (`npm audit fix`, lockfile only — no `package.json` range changes). Audit drops from 28 vulnerabilities (3 critical, 22 high, 2 moderate, 1 low) to 14 high. Notable updates: `vue` 3.5.44 (SSR XSS), `simple-git`, `shell-quote`, `devalue`, `seroval`, `undici`, `markdown-it`, `source-map-js`, `brace-expansion`, `postcss-selector-parser`, `esbuild`.
- **Remaining (not fixed):** the rest sit under `nuxt`'s dev/build toolchain (`nitropack`, `listhen`/`node-forge`, `@nuxt/vite-builder`) and `@primevue/nuxt-module` → `unplugin-vue-components` → `chokidar`/`braces`. npm's only offered fix is a semver-major change of `nuxt` (to 4.1.3) or none at all, so they are left for an intentional framework upgrade.

## [0.1.7] - 2026-10-15

### Added

- **Per-tag TLV value editing.** In edit mode, an expanded TLV data element shows an input for each sub-tag instead of only the raw string. Typing re-encodes with the actual length; blur pads to the tag's defined length. Tags can be added (from the spec's defined tags; a new tag starts empty) or removed. Unknown tags and tag order are preserved; malformed TLV stays raw-only.

### Fixed

- **Custom Spec TLV tag editor rejected real tags.** Tag IDs were validated as 2 hex characters, so 3-digit tags like `160` couldn't be added. IDs are now 3 decimal digits (left-padded), length is 1–999, a description field was added, existing tags can be edited, and the add row no longer overflows its container.

## [0.1.6] - 2026-09-15

### Fixed

- **Docker build failed on `npm install`.** The build stage ran on `node:22-slim`, which ships npm 10.9.8 — below the `engines` floor the project declares (`node >=24.12`, `npm >=11`). Resolving the tree without a lockfile on that npm crashed arborist with `Cannot read properties of null (reading 'edgesOut')`. Both stages now use `node:24-alpine3.24` (node 24.21.0 / npm 11.19.0), which satisfies `engines`.

### Changed

- The Docker build installs from the lockfile with `npm ci` again. It was switched to a lockfile-less `npm install` to work around npm cli#4828 skipping the Linux `oxc-parser` native binding; `oxc-parser` is no longer in the dependency tree, so the workaround — and the version drift it allowed — is no longer needed.

## [0.1.5] - 2026-09-12

### Added

- **Flow Test reversal.** An optional `0420` → `0430` exchange chained after the financial transaction. It inherits the financial request, so DE11 (STAN), DE37 (RRN) and DE4 (amount) already reference the transaction being reversed. When it fires is operator-selectable — **always**, **on decline** (DE39 differs from a configurable approved code), **on timeout**, or **never** — and a reversal that does not fire is reported with the reason rather than silently absent.
- **DE90 construction.** Optional "Build DE90 from the original" stamps the 42-character Original Data Elements field (original MTI + DE11 + DE7 + DE32 + DE33, each zero-filled to width).
- **Response verdicts in the Flow Test.** Every exchange is judged **OK** / **Declined** / **Wrong MTI** / **No response** — the first response-MTI validation in the app. A flow strip above the results shows each exchange with its request MTI, response MTI, verdict and RTT, and per-element provenance distinguishes inherited from rule-set and DE90-built fields.

### Fixed

- **Flow Test rule `Copy source` was dead under `When: Always`.** The rule engine only honoured `copy` for conditional rules, so an unconditional copy silently wrote the literal value instead. Unconditional copy now works as the user guide documents, the composer offers a source picker for it, and a copy whose source field is absent is skipped rather than writing an empty value.
- **A response too short to parse was silently discarded.** It now produces an explicit **No response** verdict — the condition an on-timeout reversal triggers on. A send that throws is caught and classified per exchange instead of aborting the run, so a timed-out financial transaction still reaches the reversal.

### Changed

- Flow Test configuration cards are named for what they are — **Authorization**, **Financial**, **Reversal** — each showing its own MTI pair, instead of numbered steps. All three MTIs are editable; previously the first was hard-coded to `0100`.
- The Flow Test engine moved to `app/lib/flow-test.ts` and runs as a chain of exchanges rather than hand-unrolled halves, with the rule composer extracted to a reusable component. This is the feature's first test coverage.

## [0.1.4] - 2026-09-11

### Added

- **Connection-pool sizing derived from Little's law.** Pool size is now `tps × rttMs` with variance headroom instead of `min(tps, 50)`, which ignored latency entirely and could not reach the target rate against a slow host. Floored at the previous heuristic so no existing run profile gets a smaller pool, and capped by `NUXT_PUBLIC_MAX_POOL_SIZE` (default **64**) — the cap keeps `MAX_CONCURRENT_WORKERS` × pool size under a default `ulimit -n`, since exceeding it fails socket creation with `EMFILE`. A clamped pool is announced up front, over a new non-fatal `warning` SSE event, with the throughput ceiling it implies.
- **Throughput shortfall attribution.** The simulator counts `skipped` sends — scheduled sends dropped because every pooled socket was busy — and reports `offeredTps` (sent + skipped) alongside `actualTps`, per second and for the run. Offered at target with achieved below it isolates the bottleneck to the pool; offered also below target means the send scheduler is behind. The run tab states that attribution directly and, when pool-bound, the ceiling the current pool and service time imply. Reports carry `offeredTps`, `skipped` and `skipRate`.
- `engines` in `package.json`: Node >= 24.12, npm >= 11.

### Fixed

- The `h3` override is scoped to `devframe` rather than applied globally. `devframe` hard-pins the h3 v2 release candidate, which makes Nitro bind to v2's `readBody` and surfaces to clients as `{"error":"Invalid JSON body"}` on `/api/*`. Scoping confines the workaround to the package that needs it instead of forcing every consumer onto 1.x.

## [0.1.3] - 2026-06-12

### Added

- Configurable limit on concurrent simulations (`MAX_CONCURRENT_WORKERS`, default **3**), enforced server-side.
- Simulator page now shows currently-running simulations (discovered from the server, across tabs) with a per-run **Force stop** button, and a running-count badge on the sidebar Simulator entry. New `GET /api/simulator/active` endpoint backs this.
- Configurable per-simulation limits on **TPS** (`NUXT_PUBLIC_MAX_TPS`, default **300**) and **duration** (`NUXT_PUBLIC_MAX_DURATION_MINUTES`, default **180** / 3h), validated in the design form and run tab and enforced server-side (400) — with a clear message when exceeded.

### Changed

- `MAX_CONCURRENT_WORKERS` default lowered from `20` to `3`.
- Simulator duration is no longer hard-capped at 60 min in the form; the cap now follows `NUXT_PUBLIC_MAX_DURATION_MINUTES` (default 180).

## [0.1.2] - 2026-06-11

### Added

- Project documentation: CONTRIBUTING, LICENSE, SECURITY, CODE_OF_CONDUCT, RELEASING, CHANGELOG
- OpenAPI 3.1 specification for all server endpoints
- Configuration deduplication across README and User Guide
- `POST /api/simulator/stop` endpoint and a per-run `runId` to stop a simulation explicitly

### Fixed

- Simulator: **Stop** (and closing the tab / navigating away) now reliably halts the worker. Previously stopping relied on the SSE connection-close being detected server-side, which fails behind dev and reverse proxies, so the worker kept sending transactions to the target. The client now issues an explicit `POST /api/simulator/stop` (via `sendBeacon` on tab close), and the worker reacts to abort immediately instead of on the next progress tick.

## [0.1.1] - 2026-06-08

### Added

- ISO 8583 ↔ ISO 20022 bidirectional converter across three payment message families:
  - `cain` — Acquirer ↔ Issuer (interbank interchange)
  - `caaa` — Acceptor ↔ Acquirer (POS terminal traffic)
  - `catp` — ATM (cash withdrawal cycle)
- Converter UI tab with direction/family selector, raw hex and XML inputs, sample loader, and Parse & Import integration
- Mapping report categorizing fields as Mapped, Partial, or Unmapped with per-field detail
- 14 bidirectional value transforms (amounts, dates, processing codes, PAN, response codes, POS entry mode, etc.)
- DOM-based XML builder with namespace support and per-family XPath patterns
- 784-line test suite covering all three families in both directions with round-trip assertions
- Pinia `converter` store and `transferToConverter()` for cross-tab message transfer
- Sidebar "Tools" section with ISO 20022 Converter entry
- User Guide section: "Convert Between ISO 8583 and ISO 20022" with samples table and message family MTI reference
- `currency-codes` dependency (v2.2.0)

## [0.1.0] - 2026-06-03

### Added

- ISO 8583 message builder with MTI input, data element picker, and TLV sub-field support
- Message parser with inline editing and live regeneration
- TCP send with response diff view (new, changed, similar elements)
- Message Flow Test: `0100 -> 0110 -> 0200 -> 0210` with conditional rule engine
- Transaction Simulator with configurable TPS, duration, and load profiles (fixed/ramp-up)
- Real-time SSE dashboard with latency histograms, TPS charts, and response code distribution
- Downloadable ZIP reports (JSON + CSV + TXT summary)
- Custom specification editor with JSON import/export
- Auto-generation strategies: sequential, random, timestamp, Luhn PAN
- Bitmap visualization (16x8 grid with clickable active bits)
- Dark/light theme with localStorage persistence
- Docker multi-stage build (`node:22-alpine`)
- Environment-configurable TCP and worker thread constants
- Security hardening: buffer size limits, idle timeouts, worker concurrency cap, port validation

### Changed

- Migrated from Next.js to Nuxt 4 + Vue 3 + PrimeVue
- Renamed package to `iso8583-playground`
