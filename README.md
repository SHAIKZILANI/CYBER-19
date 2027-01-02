# CYBER-19

CYBER-19 is a team-based web application security assessment platform. It
provides a React dashboard, a Spring Boot API, controlled active checks, and an
isolated OWASP ZAP baseline scanner for local lab applications.

## Requirements

- Java 21
- Node.js 18 LTS or 20+ and npm
- MySQL 8.x, reachable by the backend
- Docker with Compose v2, for the local lab

The lab Compose file starts ZAP, Juice Shop, WebGoat, DVWA, and the ZAP egress
firewall. It does not start MySQL.

## Environment settings

The root `.env.example` lists the supported local settings:

- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`: MySQL connection.
- `SERVER_PORT`: backend port (default `8081`).
- `SESSION_COOKIE_SECURE`: use `false` for local HTTP; use secure cookies with
  HTTPS outside local development.
- `CORS_ALLOWED_ORIGINS`: allowed frontend origins, comma-separated (default
  `http://localhost:5173,http://127.0.0.1:5173`).
- `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`: initial account values.
- `ZAP_BASE_URL`, `ZAP_API_KEY`, `ZAP_HEALTH_TIMEOUT_SECONDS`: ZAP API
  connection. `ZAP_API_KEY` is required (no default value) by both Docker
  Compose and the backend, and the ZAP API port (`8080`) is never permitted as
  a scan target.

## Configure and start

1. Copy the environment template and edit it with your MySQL credentials and a
   unique first-admin password:

   ```sh
   cp .env.example .env
   ```

   Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`. The password
   must be at least 12 characters and no more than 72 UTF-8 bytes. The first
   account is created only when the database has no users; it becomes the
   owner of the `Default` team. There is no built-in default password.

2. Before starting the backend, back up the database. **Backend startup runs
   Flyway migrations against the configured database.**

3. In a shell from the repository root, export `.env` and start the lab:

   ```sh
   set -a
   . ./.env
   set +a
   docker compose -f docker-compose.lab.yml up -d --build
   ```

4. In that same shell, start the backend with the local development profile:

   ```sh
   cd backend
   bash ./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
   ```

   The backend listens on `http://localhost:8081`. The `dev` profile permits
   only its configured local lab host-and-port list; it is not a production
   profile. Spring Boot does not load `.env` by itself, which is why the
   environment export above is needed.

5. In a separate terminal, start the frontend:

   ```sh
   cd frontend
   npm ci
   npm run dev
   ```

   Open `http://localhost:5173` and sign in with the bootstrap admin account.
   The Vite development server proxies `/api` requests to port 8081.

The lab apps are published on loopback: Juice Shop `:3000`, DVWA `:8082`,
WebGoat `:8084`, and the ZAP API `:8080`. ZAP runs in a filtered network
namespace; see [ZAP network isolation](docs/ZAP_NETWORK_ISOLATION.md) for
reachability checks. Stop the lab without removing its data with:

```sh
docker compose -f docker-compose.lab.yml stop
```

## Validation

Run the backend tests and build the frontend:

```sh
cd backend
bash ./mvnw test
cd ../frontend
npm ci
npm run build
```

The frontend package currently defines a build command but no separate test
script.

## Benchmark and limitations

The documented benchmark is the 8-case `JUICE_SHOP_CORE` suite for Juice Shop.
CYBER-19 performs active checks; ZAP is configured for passive baseline
scanning. Their results are not an equivalent active-versus-active comparison.

Known limitations:

- DNS rebinding is not fully mitigated. In particular, the host-run browser
  detector is not protected by ZAP's Docker firewall and does not have verified
  connection pinning.
- ZAP is restricted to the local lab applications; it cannot scan public
  websites with this Compose network setup.
- Crawling is bounded (CYBER-19: depth 3 and 100 pages; ZAP spider: depth 5
  and a one-minute maximum, with the backend stopping its wait at 50 seconds).
- Very large historical results and reports may take time to load.
- Final end-to-end testing is still pending; treat the application as
  development software.

Use the scanner only against targets you are authorized to assess.
