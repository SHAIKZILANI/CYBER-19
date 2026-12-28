# CYBER-19 project overview

CYBER-19 is a web application security assessment platform for authorized
testing. This document describes the current implementation; setup commands
and environment configuration are in the [README](README.md).

## Architecture

- **Frontend:** React 18 and Vite provide the dashboard and login flow. The
  Vite development server listens on port 5173 and proxies `/api` to the
  backend on port 8081.
- **Backend:** Java 21 and Spring Boot expose the API, manage session-based
  authentication and CSRF protection, enforce team membership and data
  ownership, and orchestrate scan work.
- **Persistence:** MySQL stores users, teams, targets, scans, and benchmark
  runs. Flyway applies versioned schema migrations at backend startup;
  Hibernate is configured to validate the schema.
- **Assessment:** The scan pipeline discovers endpoints and runs CYBER-19
  checks. ZAP is separately run in baseline/passive mode for local lab targets.
- **Lab:** Docker Compose starts Juice Shop, WebGoat, DVWA, ZAP, and a
  deny-by-default egress firewall. The target applications and ZAP API are
  published on host loopback ports only.

## Authentication and ownership

The first user is bootstrapped from `BOOTSTRAP_ADMIN_EMAIL` and
`BOOTSTRAP_ADMIN_PASSWORD` only when there are no users. The startup runner
does not provide a default password. That user becomes the owner of the
`Default` team. Memberships carry the `VIEWER`, `ANALYST`, `ADMIN`, or `OWNER`
role, and targets, scans, and benchmark runs have team ownership. Benchmark
cases are shared.

Use the development profile only for local lab work. It enables an explicit
loopback host-and-port allowlist; it is not a production configuration.

## Benchmark and security boundaries

The benchmark documented for this project is the 8-case Juice Shop
`JUICE_SHOP_CORE` suite. CYBER-19 performs active checks, whereas ZAP uses
passive baseline scanning; the two tools therefore do not perform equivalent
tests.

The ZAP container can reach only the configured local lab services, so this
setup intentionally disables ZAP scans of public sites. That Docker boundary
does not protect the browser detector, which runs on the host. DNS rebinding
and browser connection pinning are not fully mitigated or verified.

Other known limitations are bounded crawling (depth 3 and 100 pages for the
CYBER-19 crawler; depth 5 and a one-minute maximum for the ZAP spider, with a
50-second backend wait limit), slow loading of large historical results, and
pending final end-to-end testing.
Refer to the [README](README.md) for prerequisites, startup, and test
commands.
