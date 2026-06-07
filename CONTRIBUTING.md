# Contributing to ISO 8583 Playground

Thanks for your interest in contributing! This guide covers everything you need to get started.

## Getting Started

### Prerequisites

- **Node.js** (v22+) and **npm**

### Setup

```bash
# Fork and clone
git clone https://github.com/elwhizard/iso8583-playground.git
cd iso8583-playground

# Install dependencies
npm install

# Copy environment config
cp .env.example .env

# Bundle the simulator worker
npm run build:workers

# Start development server
npm run dev
```

The dev server runs at `http://localhost:3000` with hot module replacement.

## Development Workflow

See the [Commands](./README.md#commands) section in the README for the full command reference. The most common ones:

| Command | Purpose |
|---------|---------|
| `npm run dev` | Build workers + start Nuxt dev server |
| `npm run build` | Build workers + Nuxt production build |
| `npm run test` | Run all tests once |
| `npm run test:watch` | Watch mode |
| `npm run lint` | ESLint |
| `npm run typecheck` | `nuxt prepare` + `vue-tsc` |

## Testing

Tests run automatically on every commit via a pre-commit hook. All tests must pass before a commit is accepted.

```bash
npm test                    # run all tests once
npm run test:watch          # watch mode — reruns on file changes
npm run test:coverage       # coverage report
```

The test suite covers the ISO 8583 protocol engine, TCP socket and connection pool, Pinia stores, Vue components, and SSE utilities.

If you add a new feature, add tests for it. Test files are co-located with their source files (e.g. `tcp-pool.test.ts` next to `tcp-pool.ts`).

## Branch Naming

Branch off `main` and use one of these prefixes:

| Prefix | Use for |
|--------|---------|
| `feat/<name>` | New features or tools |
| `fix/<name>` | Bug fixes |
| `chore/<name>` | Maintenance, refactoring, docs |
| `ui/<name>` | UI-only changes |

## Project Structure

```
app/                 UI layer (Vue 3 components, pages, Pinia stores)
  components/        ~20 Vue components (one per tab + shared)
  composables/       SSE stream composable
  lib/               Client-side services (TCP, definitions, reports)
  pages/             Single-page app with tab views
  stores/            Pinia stores with persisted state
server/              Nitro API + TCP infrastructure
  api/               3 POST endpoints (connectivity, send, simulator)
  utils/             TCP socket, connection pool, constants
  workers/           Node worker_thread for simulation (bundled by tsup)
shared/              ISO 8583 protocol engine (shared between client and server)
  utils/             Message build/parse, definitions, simulator types
docs/                User-facing documentation
```

## Adding a New Tab

1. Create a Vue component in `app/components/<FeatureName>Tab.vue`
2. Register it in `app/pages/index.vue` with `v-show` and feature flag gating
3. Add a sidebar navigation entry in `app/components/AppSidebar.vue`
4. If the feature needs server-side processing, add a Nitro endpoint in `server/api/`
5. Add tests co-located with source files
6. Update `docs/USER_GUIDE.md` with a walkthrough of the new feature
7. Document any new API endpoints in `docs/openapi.yaml`

## Code Style

- **TypeScript** — Strict mode, no `any`
- **Vue** — Composition API with `<script setup lang="ts">`
- **UI** — PrimeVue components with the custom teal/cyan Aura preset
- **Linting** — `@nuxt/eslint`; run `npm run lint` before submitting

## Security

- Never commit `.env` files, private keys, or credentials
- TCP endpoints are user-supplied; always validate inputs server-side
- See [SECURITY.md](./SECURITY.md) for the vulnerability reporting process

## Pull Requests

1. Branch off `main` with the appropriate prefix
2. Keep PRs focused — one feature or fix per PR
3. Write a clear title and describe what changed and why
4. Ensure all tests pass (`npm test`) and linting is clean (`npm run lint`)
5. If you added UI changes, test in both dark and light themes

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
