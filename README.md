# ISO 8583 Playground

Build, parse, send, and load-test ISO 8583 messages — a developer workbench for payment transaction testing.

**QA engineers** use it to compose and validate transaction flows against test endpoints without writing code. **Developers** use it to prototype message formats, debug data elements, and load-test ISO 8583 integrations.

---

## Features

| Feature | What it does |
|---------|-------------|
| **Message Builder** | Compose ISO 8583 messages from scratch — set the MTI, add data elements with TLV sub-fields, and visualize the bitmap |
| **Message Parser** | Paste a raw hex message to decode every field. Edit values inline and see the message regenerate in real time |
| **Send Message** | Transmit messages over TCP and compare sent vs. received elements with a color-coded diff view |
| **Flow Test** | Run a full `0100 → 0110 → 0200 → 0210` authorization-to-financial flow with conditional rules |
| **Simulator** | Load-test at 1-1000 TPS with real-time latency histograms, TPS charts, and downloadable ZIP reports |
| **Custom Specs** | Define or override data element definitions (DEs 1-128) and export/import as JSON |

See the [User Guide](./docs/USER_GUIDE.md) for step-by-step walkthroughs with real ISO 8583 examples.

---

## Quick Start

```bash
npm install          # runs nuxt prepare postinstall
npm run build:workers # bundle the simulator worker
npm run dev          # build:workers + nuxt dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Configuration

Copy `.env.example` to `.env`. All variables have sensible defaults.

### Feature Flags

| Variable | Default | Description |
|---|---|---|
| `NUXT_PUBLIC_ENABLE_SEND` | `true` | Show the Send Message tab |
| `NUXT_PUBLIC_ENABLE_SIMULATOR` | `true` | Show the Transaction Simulator tab |
| `NUXT_PUBLIC_ENABLE_FLOW_TEST` | `true` | Show the Message Flow Test tab |

### TCP Socket

| Variable | Default | Description |
|---|---|---|
| `SOCKET_IDLE_TIMEOUT_MS` | `30000` | Socket idle timeout (ms) |
| `MAX_RESPONSE_SIZE_BYTES` | `1048576` | Max TCP response buffer (1 MB) |
| `DEFAULT_RTT_MS` | `100` | Default round-trip time limit (ms) |

### Worker Threads

| Variable | Default | Description |
|---|---|---|
| `MAX_CONCURRENT_WORKERS` | `20` | Max concurrent simulator workers |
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

## Deployment

See [DEPLOY.md](./DEPLOY.md) for AWS ECS Fargate deployment instructions. Docker image built via two-stage `Dockerfile` (`node:22-alpine`).

---

## Documentation

| Document | Audience |
|----------|----------|
| [User Guide](./docs/USER_GUIDE.md) | QA testers and developers — task-oriented walkthroughs |
| [API Specification](./docs/openapi.yaml) | Developers — OpenAPI 3.1 schema for all server endpoints |
| [Deployment Guide](./DEPLOY.md) | DevOps — AWS ECS Fargate and Docker instructions |
| [Contributing](./CONTRIBUTING.md) | Contributors — setup, workflow, and PR guidelines |
| [Security](./SECURITY.md) | Everyone — vulnerability reporting and security context |
| [Releasing](./RELEASING.md) | Maintainers — versioning and release process |
| [Changelog](./CHANGELOG.md) | Everyone — version history |

---

## License

MIT — see [LICENSE](./LICENSE).
