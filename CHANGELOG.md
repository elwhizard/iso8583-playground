# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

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
