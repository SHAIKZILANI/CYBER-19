# CYBER-19 — Teammate Setup Guide

Step-by-step instructions to run CYBER-19 locally on **Windows PowerShell** or
**macOS / Linux**. For background details and the full limitations list, see
[README.md](README.md).

> **Local use only.** Scan only applications you own or have explicit
> authorization to assess.

---

## 1. Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Git | 2.40+ | Clone the repository (do not download a ZIP) |
| Java JDK | **21 LTS** | `JAVA_HOME` must point to JDK 21 |
| Node.js & npm | **18 LTS or 20+** | CI uses Node 20 |
| MySQL | **8.x** | Native install or Docker container (`docker-compose.lab.yml` does **not** start MySQL) |
| Docker + Compose v2 | Current | Hosts ZAP, Juice Shop, WebGoat, DVWA, and `zap-egress` |
| Maven | Bundled | Use `backend/mvnw` (`sh`) or `backend\mvnw.cmd` |
| Chrome / Edge / Chromium | Optional | Needed only for the host-run browser DOM XSS detector (Windows/Linux paths checked) |

Verify quickly:

```sh
git --version
java -version
node -v && npm -v
docker --version && docker compose version
```

---

## 2. Clone and create `.env`

```sh
git clone https://github.com/SHAIKZILANI/CYBER-19.git
cd CYBER-19
cp .env.example .env
```

*(Windows PowerShell: `Copy-Item .env.example .env`)*

Edit `.env` and replace every placeholder. **Never commit `.env`.**

- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD` — MySQL
  connection. `DB_PASSWORD` has **no** default `root` password.
- `SERVER_PORT` — backend port (default `8081`).
- `SESSION_COOKIE_SECURE` — `false` for local HTTP (also set by the `dev`
  profile); keep `true` with HTTPS.
- `CORS_ALLOWED_ORIGINS` — default
  `http://localhost:5173,http://127.0.0.1:5173`.
- `BOOTSTRAP_ADMIN_EMAIL` & `BOOTSTRAP_ADMIN_PASSWORD` — first account created
  only when `app_users` is empty. Password must be **12+ characters** and **at
  most 72 UTF-8 bytes**. This user becomes `OWNER` of the `Default` team.
  There is no default login or demo user.
- `ZAP_BASE_URL` — default `http://localhost:8080`.
- `ZAP_API_KEY` — **required (no default)** by both Docker Compose and the
  backend. Generate one (for example `openssl rand -hex 24`, or in PowerShell
  `[guid]::NewGuid().ToString("N")`) and set it in `.env`.
- `ZAP_HEALTH_TIMEOUT_SECONDS` — default `5`.

---

## 3. Start MySQL 8

If MySQL 8 is already running on `localhost:3306`, verify your credentials in
`.env` and skip creating a container. Otherwise, start one in Docker (replace
the placeholder password):

```sh
docker run -d \
  --name cyber19-mysql \
  -p 127.0.0.1:3306:3306 \
  -e MYSQL_ROOT_PASSWORD=replace-with-your-mysql-password \
  -e MYSQL_DATABASE=cyber_vulnerability_db \
  mysql:8.0
```

> **Back up any existing database before starting the backend.** Startup runs
> Flyway migrations automatically (`spring.flyway.enabled=true`) and Hibernate
> runs with `ddl-auto=validate` (not `update`). The JDBC URL uses
> `createDatabaseIfNotExist=true` and `serverTimezone=UTC`.

---

## 4. Load `.env` into your shell

Spring Boot does **not** read `.env` automatically. Load it in the terminal
that starts Docker Compose and the backend.

**macOS / Linux (`bash` / `zsh`):**

```sh
set -a
. ./.env
set +a
```

**Windows PowerShell:**

```powershell
Get-Content .env | ForEach-Object {
  $line = $_.Trim()
  if ($line -and -not $line.StartsWith('#')) {
    $parts = $line -split '=', 2
    [Environment]::SetEnvironmentVariable($parts[0].Trim(), $parts[1].Trim(), 'Process')
  }
}
```

---

## 5. Start the Docker lab

From the repository root (with `.env` loaded so `ZAP_API_KEY` is set):

```sh
docker compose -f docker-compose.lab.yml up -d --build
docker compose -f docker-compose.lab.yml ps
```

Published loopback URLs:

- Juice Shop: `http://localhost:3000`
- DVWA: `http://localhost:8082`
- WebGoat: `http://localhost:8084/WebGoat`
- ZAP API: `http://localhost:8080` (API key required; blocked as a scan target)

See [docs/ZAP_NETWORK_ISOLATION.md](docs/ZAP_NETWORK_ISOLATION.md) for the
egress-firewall rules and verification checks.

---

## 6. Install the browser detector (optional)

```sh
cd backend/browser-detector
npm ci
```

The runner (`dom-detector.js`) uses `puppeteer-core` with an existing browser
at fixed Windows or Linux paths (Chrome/Edge on Windows; `google-chrome`,
`chromium-browser`, or `chromium` on Linux). macOS paths are not currently
checked.

---

## 7. Start the backend

From the repository root (with `.env` loaded in the same terminal):

**macOS / Linux:**

```sh
sh backend/mvnw -f backend/pom.xml spring-boot:run -Dspring-boot.run.profiles=dev
```

*(Using `sh` avoids permission issues if `backend/mvnw` is not marked
executable in Git.)*

**Windows PowerShell:**

```powershell
cd backend
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"
```

The API listens on `http://localhost:8081`. The `dev` profile restricts lab
scanning to ports `3000`, `8082`, and `8084` on `localhost`, `127.0.0.1`, and
`[::1]`, and disables `Secure` cookies for local HTTP.

---

## 8. Start the frontend

In a second terminal:

```sh
cd frontend
npm ci
npm run dev
```

Vite binds strictly to `127.0.0.1:5173` and proxies `/api` to
`http://localhost:8081`.

Open `http://localhost:5173` (or `http://127.0.0.1:5173`) and sign in using
`BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD`.

---

## 9. Verify it works

1. Sign in via the browser UI — `/api/health`, `/api/targets`, and `/api/scans`
   all require an authenticated session (unauthenticated `curl` returns `401`).
2. Open **Settings** to view live backend, database, and ZAP health from
   `GET /api/health`.
3. Open **Targets** to confirm Juice Shop (`:3000`), DVWA (`:8082`), and
   WebGoat (`:8084`) are listed under the `Default` team.
4. Run a scan from **New Scan** against an authorized local lab target (e.g.
   Juice Shop) and inspect results in **Scan History**, **Findings**,
   **Dashboard** (CYBER-19 findings only), **Evaluation Metrics**, and
   **Research Reports**.

---

## 10. Run tests and build

Backend tests use H2 in memory (`@ActiveProfiles("test")`) and never touch
MySQL:

```sh
# Backend tests (macOS / Linux)
sh backend/mvnw -f backend/pom.xml test

# Frontend unit tests (there is no npm test script)
node --test frontend/src/utils/dashboardMetrics.test.mjs frontend/src/utils/loginError.test.mjs

# Frontend production build
npm --prefix frontend run build
```

On Windows PowerShell, run `.\mvnw.cmd test` inside `backend\`.

---

## 11. Common issues

- **Backend fails saying `ZAP_API_KEY` is unresolved or Compose errors on
  `Set ZAP_API_KEY`:** Load `.env` into your current shell (Step 4) before
  starting Compose or Spring Boot.
- **Backend fails on first start asking for `BOOTSTRAP_ADMIN_EMAIL` /
  `BOOTSTRAP_ADMIN_PASSWORD`:** `app_users` is empty. Set both in `.env` (with
  a password of 12–72 UTF-8 bytes) and re-export `.env`.
- **Login returns a CORS error on `127.0.0.1:5173`:** Ensure
  `CORS_ALLOWED_ORIGINS` is unset (uses the default
  `http://localhost:5173,http://127.0.0.1:5173`) or includes both addresses.
- **Browser shows `401` when calling `/api/health` or `/api/targets` directly:**
  Expected — sign in through the UI first.
- **`./mvnw: Permission denied` on macOS/Linux:** Run `sh backend/mvnw ...`
  instead of `./mvnw ...`.
- **Java version mismatch:** Ensure `JAVA_HOME` points to JDK 21 and restart
  the terminal.
- **Browser detector reports `UNAVAILABLE`:** Run `npm ci` in
  `backend/browser-detector` and confirm Chrome, Edge, or Chromium exists at
  one of the paths listed in Step 6.

---

## 12. Stop services

- Stop frontend and backend with `Ctrl+C`.
- Stop lab containers without deleting data:
  ```sh
  docker compose -f docker-compose.lab.yml stop
  ```
- Stop Docker MySQL (if used):
  ```sh
  docker stop cyber19-mysql
  ```
