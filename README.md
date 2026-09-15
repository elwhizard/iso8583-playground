# ISO 8583 Playground

Build, parse, send, and load-test ISO 8583 messages — a developer workbench for payment transaction testing.

**QA engineers** use it to compose and validate transaction flows against test endpoints without writing code. **Developers** use it to prototype message formats, debug data elements, and load-test ISO 8583 integrations.

---

## Features

| Feature | What it does |
|---------|-------------|
| [**Message Builder**](./docs/USER_GUIDE.md#build-and-send-your-first-message) | Compose ISO 8583 messages from scratch — set the MTI, add data elements with TLV sub-fields, and visualize the bitmap |
| [**Message Parser**](./docs/USER_GUIDE.md#parse-an-incoming-message) | Paste a raw hex message to decode every field. Edit values inline and see the message regenerate in real time |
| [**Send Message**](./docs/USER_GUIDE.md#build-and-send-your-first-message) | Transmit messages over TCP and compare sent vs. received elements with a color-coded diff view |
| [**Flow Test**](./docs/USER_GUIDE.md#test-an-authorization-to-financial-flow) | Run a full `0100 → 0110 → 0200 → 0210` authorization-to-financial flow with conditional rules, plus an optional `0420 → 0430` reversal that fires always, on decline, or on timeout |
| [**Simulator**](./docs/USER_GUIDE.md#run-a-load-test) | Load-test at 1-1000 TPS with real-time latency histograms, TPS charts, and downloadable ZIP reports. Attributes any shortfall against the target rate to either the connection pool or the send scheduler |
| [**Custom Specs**](./docs/USER_GUIDE.md#create-a-custom-specification) | Define or override data element definitions (DEs 1-128) and export/import as JSON |
| [**ISO 20022 Converter**](./docs/USER_GUIDE.md#convert-between-iso-8583-and-iso-20022) | Convert ISO 8583 messages to and from ISO 20022 XML &mdash; supports cain (interchange), caaa (acceptor&harr;acquirer), and catp (ATM) families with a side-by-side mapping report |

See the [User Guide](./docs/USER_GUIDE.md) for step-by-step walkthroughs with real ISO 8583 examples.

---

## Quick Start

Requires **Node 24.12+** and **npm 11+** (enforced by `engines` in `package.json`).

```bash
npm install          # runs nuxt prepare postinstall
npm run build:workers # bundle the simulator worker
npm run dev          # build:workers + nuxt dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Configuration

Copy `.env.example` to `.env`. All variables have sensible defaults.

### Hosting

| Variable | Default | Description |
|---|---|---|
| `NUXT_APP_BASE_URL` | `/` | Subpath prefix for assets, routes, and API calls. Set to `/iso8583-playground/` (etc.) when hosting behind a reverse proxy at a non-root path. See [DEPLOY.md](./DEPLOY.md#deploying-under-a-subpath). |

### Feature Flags

| Variable | Default | Description |
|---|---|---|
| `NUXT_PUBLIC_ENABLE_SEND` | `true` | Show the Send Message tab |
| `NUXT_PUBLIC_ENABLE_SIMULATOR` | `true` | Show the Transaction Simulator tab |
| `NUXT_PUBLIC_ENABLE_FLOW_TEST` | `true` | Show the Message Flow Test tab |

### Simulator Limits

| Variable | Default | Description |
|---|---|---|
| `NUXT_PUBLIC_MAX_TPS` | `300` | Max transactions/sec allowed per simulation |
| `NUXT_PUBLIC_MAX_DURATION_MINUTES` | `180` | Max simulation duration in minutes (3h) |
| `NUXT_PUBLIC_MAX_POOL_SIZE` | `64` | Ceiling on the connection-pool size derived per run. Keep `MAX_CONCURRENT_WORKERS` × this under the process `ulimit -n`, or socket creation fails with `EMFILE` |

### TCP Socket

| Variable | Default | Description |
|---|---|---|
| `SOCKET_IDLE_TIMEOUT_MS` | `30000` | Socket idle timeout (ms) |
| `MAX_RESPONSE_SIZE_BYTES` | `1048576` | Max TCP response buffer (1 MB) |
| `DEFAULT_RTT_MS` | `100` | Default round-trip time limit (ms) |

### Worker Threads

| Variable | Default | Description |
|---|---|---|
| `MAX_CONCURRENT_WORKERS` | `3` | Max concurrent simulator runs (per server process) |
| `WORKER_TERMINATE_GRACE_MS` | `2000` | Grace period before force-terminating (ms) |

---

## Commands

| Command | Action |
|---|---|
| `npm run dev` | Build workers + start Nuxt dev server |
| `npm run build` | Build workers + Nuxt production build |
| `npm run start` | Run production server |
| `npm run test` | Run all tests |
| `npm run test:watch` | Watch mode |
| `npm run test:coverage` | Coverage report |
| `npm run lint` | ESLint |
| `npm run typecheck` | Type checking |

---

## Tech Stack

Built with Nuxt 4 / Vue 3 / TypeScript / PrimeVue.

| Layer | Technology |
|---|---|
| Framework | Nuxt 4 (SSR), Vue 3.5 |
| Language | TypeScript 6 (strict) |
| UI | PrimeVue 4.5 with custom teal/cyan Aura preset |
| State | Pinia 3 with persisted state |
| Backend | Nitro, Node `worker_threads` |
| TCP | Raw Node `net` sockets with connection pooling |
| SSE | Server-Sent Events for simulator streaming |
| Reports | JSZip (ZIP bundles with JSON + CSV + TXT) |
| Testing | Vitest 4, happy-dom, Vue Test Utils |

---

## Documentation

| Document | Audience |
|----------|----------|
| [User Guide](./docs/USER_GUIDE.md) | QA testers and developers — task-oriented walkthroughs |
| [API Specification](./docs/openapi.yaml) | Developers — OpenAPI 3.1 schema for all server endpoints |
| [Contributing](./CONTRIBUTING.md) | Contributors — setup, workflow, and PR guidelines |
| [Security](./SECURITY.md) | Everyone — vulnerability reporting and security context |
| [Releasing](./RELEASING.md) | Maintainers — versioning and release process |
| [Changelog](./CHANGELOG.md) | Everyone — version history |

---

## License

MIT — see [LICENSE](./LICENSE).
