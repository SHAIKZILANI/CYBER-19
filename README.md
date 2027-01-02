# CYBER-19

CYBER-19 is a team-based web application security assessment platform. It
provides a React dashboard, a Spring Boot API, controlled active checks, an
optional host-run headless browser DOM XSS detector, and an isolated OWASP ZAP
baseline scanner for local lab applications.

## Requirements

- **Java 21** (`JAVA_HOME` pointing to JDK 21; Maven itself is bundled via
  `backend/mvnw` / `backend/mvnw.cmd`)
- **Node.js 18 LTS or 20+ and npm** (CI uses Node 20)
- **MySQL 8.x**, reachable by the backend
- **Docker with Compose v2**, for the local vulnerable lab and ZAP
- **Google Chrome, Microsoft Edge, or Chromium** *(optional, Windows/Linux
  only)* for the host-run browser DOM XSS detector

The lab Compose file (`docker-compose.lab.yml`) starts ZAP, Juice Shop,
WebGoat, DVWA, and the ZAP egress firewall. It does **not** start MySQL.

## 1. MySQL setup

Ensure a MySQL 8.x server is listening on `DB_HOST:DB_PORT` (default
`localhost:3306`) and that you have a user with permissions to create and
migrate `DB_NAME` (default `cyber_vulnerability_db`).

The JDBC URL enables `createDatabaseIfNotExist=true` and `serverTimezone=UTC`
in `backend/src/main/resources/application.properties`. Keep
`serverTimezone=UTC`: `DATETIME(6)` scan and finding rows store UTC digits and
`UtcLocalDateTimeSerializer` emits them as UTC ISO-8601 strings ending in `Z`.

If you do not have MySQL installed locally, you can start one in Docker (replace
the placeholder password):

```sh
docker run -d \
  --name cyber19-mysql \
  -p 127.0.0.1:3306:3306 \
  -e MYSQL_ROOT_PASSWORD=replace-with-your-mysql-password \
  -e MYSQL_DATABASE=cyber_vulnerability_db \
  mysql:8.0
```

> **Back up any existing database before first start.** Backend startup runs
> Flyway migrations (`spring.flyway.enabled=true`,
> `baseline-on-migrate=true`, `baseline-version=1`) and Hibernate validates
> the schema (`spring.jpa.hibernate.ddl-auto=validate`).

## 2. Environment variables (`.env`)

Copy the template and replace every placeholder:

```sh
cp .env.example .env
```

Supported variables (from `.env.example`, `application.properties`, and
`application-dev.properties`):

| Variable | Default / Required | Notes |
| --- | --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_NAME` | `localhost`, `3306`, `cyber_vulnerability_db` | MySQL connection |
| `DB_USERNAME` | `root` | MySQL username |
| `DB_PASSWORD` | empty (set in `.env`) | No `root` default password |
| `SERVER_PORT` | `8081` | Spring Boot API port |
| `SESSION_COOKIE_SECURE` | `true` (`false` in `dev` profile & `.env.example`) | Use `false` for local HTTP; keep `true` with HTTPS |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins |
| `BOOTSTRAP_ADMIN_EMAIL` | required on empty DB | First user email (lowercased/trimmed) |
| `BOOTSTRAP_ADMIN_PASSWORD` | required on empty DB | At least 12 characters and at most 72 UTF-8 bytes |
| `ZAP_BASE_URL` | `http://localhost:8080` | ZAP API base URL |
| `ZAP_API_KEY` | **required (no default)** | Must match between Compose and backend |
| `ZAP_HEALTH_TIMEOUT_SECONDS` | `5` | Timeout for ZAP health check |
| `SCAN_EXECUTOR_CORE_POOL_SIZE` | `2` | Optional scan worker pool core size |
| `SCAN_EXECUTOR_MAX_POOL_SIZE` | `4` | Optional scan worker pool max size |
| `SCAN_EXECUTOR_QUEUE_CAPACITY` | `10` | Optional scan queue capacity |
| `SCAN_TIMEOUT_SECONDS` | `180` | Optional scan timeout |

Generate a random `ZAP_API_KEY` (for example, `openssl rand -hex 24`) and paste
the value into `.env`. Never commit `.env`.

Spring Boot does **not** load `.env` automatically; export it in your shell
before running Docker Compose or the backend:

```sh
set -a
. ./.env
set +a
```

*(For Windows PowerShell commands, see [TEAMMATE_SETUP.md](TEAMMATE_SETUP.md).)*

## 3. First admin user

There is no built-in default password or demo login. On startup (outside the
`test` profile), `BootstrapAdminRunner` checks `app_users`:

- If `app_users` is empty, it creates the first user from
  `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` (12+ chars, at most
  72 UTF-8 bytes).
- `DefaultTeamRunner` then ensures the `Default` team exists and assigns the
  first user as its `OWNER`.
- If at least one user already exists, `BOOTSTRAP_ADMIN_*` is ignored.

## 4. Docker local lab and ZAP

With `.env` exported in your shell, start the lab from the repository root:

```sh
docker compose -f docker-compose.lab.yml up -d --build
```

Services are bound to `127.0.0.1` loopback only:

- **OWASP Juice Shop:** `http://localhost:3000`
- **DVWA:** `http://localhost:8082`
- **OWASP WebGoat:** `http://localhost:8084/WebGoat`
- **OWASP ZAP API:** `http://localhost:8080` (requires `ZAP_API_KEY`; never
  allowed as a scan target)

ZAP runs inside a filtered network namespace (`zap-egress`). See
[ZAP network isolation](docs/ZAP_NETWORK_ISOLATION.md) for reachability
checks. Stop the lab without removing data using:

```sh
docker compose -f docker-compose.lab.yml stop
```

## 5. Browser DOM XSS detector (optional)

The dynamic browser detector lives in `backend/browser-detector` and uses
`puppeteer-core` with an existing local browser binary (no bundled browser is
downloaded):

```sh
cd backend/browser-detector
npm ci
```

The runner checks these fixed paths (`dom-detector.js`):
- Windows: Chrome and Edge under `Program Files` / `Program Files (x86)`
- Linux: `/usr/bin/google-chrome`, `/usr/bin/chromium-browser`,
  `/usr/bin/chromium`

It can be toggled via `browser.detector.enabled` (default `true`) and
`browser.detector.timeout-seconds` (default `20`). If no supported browser is
found, probes return status `UNAVAILABLE`.

## 6. Run backend and frontend

### Maven wrapper (`mvnw`) usage

`backend/mvnw` may not have the executable bit set in Git on macOS/Linux, so
invoke it through `sh` (without needing `chmod +x`):

- macOS / Linux (from repo root): `sh backend/mvnw -f backend/pom.xml ...`
  (or `cd backend && sh ./mvnw ...`)
- Windows PowerShell (from `backend\`): `.\mvnw.cmd ...`

### Start the backend

From the shell where `.env` is already exported:

```sh
sh backend/mvnw -f backend/pom.xml spring-boot:run -Dspring-boot.run.profiles=dev
```

The backend listens on `http://localhost:8081`. The `dev` profile enables only
its fixed local lab allowlist (`localhost`, `127.0.0.1`, `[::1]` on ports
`3000`, `8082`, and `8084`) and sets `SESSION_COOKIE_SECURE=false`. It is not
a production profile.

### Start the frontend

In a separate terminal:

```sh
cd frontend
npm ci
npm run dev
```

Vite binds strictly to `127.0.0.1:5173` and proxies `/api` requests to
`http://localhost:8081`. Open `http://localhost:5173` or
`http://127.0.0.1:5173` and sign in with your bootstrap admin account.

Note that API endpoints such as `/api/health` and `/api/targets` require an
authenticated session (unauthenticated calls return `401`). All state-changing
requests require a CSRF token (handled automatically by the frontend client).

## 7. Run tests and build

Backend tests use an in-memory H2 database (`@ActiveProfiles("test")`) and do
not connect to MySQL:

```sh
# Backend tests (H2 only)
sh backend/mvnw -f backend/pom.xml test

# Frontend unit tests (no npm "test" script is defined in frontend/package.json)
node --test frontend/src/utils/dashboardMetrics.test.mjs frontend/src/utils/loginError.test.mjs

# Frontend production build
npm --prefix frontend run build
```

On Windows PowerShell, run `.\mvnw.cmd test` inside `backend\`.

## Benchmark note

The documented core benchmark is the 8-case `JUICE_SHOP_CORE` suite for OWASP
Juice Shop (plus extended Juice Shop, WebGoat, and DVWA suites totaling 58
official cases seeded in code). CYBER-19 performs active checks while ZAP runs
passive baseline scanning, so their results are not an equivalent
active-versus-active comparison.

## Known limitations

- **DNS rebinding:** Not fully mitigated or verified with connection pinning.
  In particular, the host-run browser detector sits outside ZAP's Docker
  egress firewall.
- **ZAP is not counted on the Dashboard:** Dashboard metrics (`Vulnerabilities
  Found`, `Security Posture`, `Scans Completed`, and the 7-day trend chart)
  reflect CYBER-19 engine findings only and exclude `OWASP ZAP - ...` child
  scans so repeated passive alert instances do not inflate counts.
- **Browser detector setup and OS paths:** The detector runs on the host and
  requires `cd backend/browser-detector && npm ci`. Its executable lookup
  checks only fixed Windows and Linux Chrome/Edge/Chromium paths; macOS paths
  are not checked and there is no environment-variable override.
- **Vite dev dependency advisory:** `npm audit` in `frontend/` currently
  reports 4 advisories (2 moderate, 1 high, 1 critical). `vite` (critical,
  direct `devDependency`) and `esbuild` (moderate, transitive) require a major
  upgrade to `vite@8.4.6`; `source-map-js` (high) and `semver` (moderate) have
  non-breaking fixes. The Vite dev server is bound strictly to `127.0.0.1`.
- **Local use only:** Intended for local development and authorized targets
  only. The `dev` profile restricts lab scanning to its fixed host-and-port
  list, ZAP's Compose firewall allows only the three local lab services, and
  `SESSION_COOKIE_SECURE` should remain `true` over HTTPS outside local dev.
- **Bounded crawling:** CYBER-19 crawls up to depth 3 / 100 pages; ZAP spider
  is capped at depth 5 and 1 minute, with the backend waiting up to 50
  seconds.
- **CSV export error response:** `GET /api/evaluation/export/csv` declares
  `produces = "text/csv"`, so a rejected out-of-scope request attempting to
  return a `403` JSON error map can surface as `500`.

Use the scanner only against targets you are authorized to assess.
