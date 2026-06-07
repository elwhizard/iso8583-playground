# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in ISO 8583 Playground, please report it responsibly.

**Email:** elluis@inven.to

Please include:

- Description of the vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

We will acknowledge receipt within 48 hours and aim to provide a fix or mitigation within 7 days for critical issues.

**Do not** open a public GitHub issue for security vulnerabilities.

## Security Considerations

ISO 8583 Playground is a **development and testing tool**. It is designed for use in internal and lab environments, not for production payment processing.

### Network

- The app makes outbound TCP connections to user-supplied host:port endpoints.
- Deploy behind an internal network or VPN only (see [DEPLOY.md](./DEPLOY.md)).
- Restrict egress to known ISO 8583 test endpoints via security groups or firewall rules.

### No Secrets

- The application has no authentication, no database, and no server-side persistence.
- No credentials or API keys are required.
- All `NUXT_PUBLIC_*` configuration values are non-sensitive feature flags.

### Input Handling

- TCP response buffer is capped at `MAX_RESPONSE_SIZE_BYTES` (default 1 MB).
- Socket connections have idle timeouts (`SOCKET_IDLE_TIMEOUT_MS`).
- Simulator worker threads are terminated after a grace period (`WORKER_TERMINATE_GRACE_MS`).
- Concurrent simulator workers are capped at `MAX_CONCURRENT_WORKERS`.
- Port numbers are validated to the 1-65535 range on all endpoints.

## Supported Versions

| Version | Supported |
|---------|-----------|
| 0.1.x   | Yes       |
