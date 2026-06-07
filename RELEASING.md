# Releasing

How to cut a new release of ISO 8583 Playground.

## Versioning

This project follows [Semantic Versioning](https://semver.org/):

- **Major** (1.0.0) — Breaking changes to the ISO 8583 engine API, configuration format, or OpenAPI contract
- **Minor** (0.2.0) — New features (new tab, new field generator strategy, new API endpoint)
- **Patch** (0.1.1) — Bug fixes, documentation updates, dependency bumps

## Pre-release Checklist

1. All tests pass: `npm test`
2. Linting clean: `npm run lint`
3. Type checking passes: `npm run typecheck`
4. Production build succeeds: `npm run build`
5. Docker image builds and runs:
   ```bash
   docker build -t iso8583-playground .
   docker run --rm -p 3000:3000 iso8583-playground
   ```

## Steps

1. Update `version` in `package.json`
2. Update `CHANGELOG.md`:
   - Move items from `[Unreleased]` to a new version section with today's date
   - Add an empty `[Unreleased]` section at the top
3. Commit:
   ```bash
   git commit -am "release: v<version>"
   ```
4. Tag:
   ```bash
   git tag v<version>
   ```
5. Push:
   ```bash
   git push && git push --tags
   ```
6. Build and push Docker image (see [DEPLOY.md](./DEPLOY.md) for ECR instructions)

## Docker Image Tagging

- Tag with both the version and `latest`: `v0.2.0` and `latest`
- For pre-releases, use the `-rc.N` suffix: `v0.2.0-rc.1`
