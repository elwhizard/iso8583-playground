# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Project documentation: CONTRIBUTING, LICENSE, SECURITY, CODE_OF_CONDUCT, RELEASING, CHANGELOG
- OpenAPI 3.1 specification for all server endpoints
- Configuration deduplication across README and User Guide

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
- AWS ECS Fargate deployment guide
- Environment-configurable TCP and worker thread constants
- Security hardening: buffer size limits, idle timeouts, worker concurrency cap, port validation

### Changed

- Migrated from Next.js to Nuxt 4 + Vue 3 + PrimeVue
- Renamed package to `iso8583-playground`
