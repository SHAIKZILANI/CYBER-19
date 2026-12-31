# ZAP network isolation

The lab Compose stack gives ZAP a dedicated network namespace shared with the
`zap-egress` firewall container. The namespace is attached to the
`internal: true` `cyber19-zap-isolated-net` target network and a separate
`cyber19-zap-api-net` used only to publish ZAP's API to the Mac. Its output
policy is deny by default; the only non-loopback exceptions are Docker DNS and
these lab destinations:

| Compose service | Container URL | Allowed destination |
|---|---|---|
| Juice Shop | `http://juice-shop:3000` | `172.30.19.11:3000/tcp` |
| DVWA | `http://dvwa:80` | `172.30.19.10:80/tcp` |
| WebGoat | `http://webgoat:8080` | `172.30.19.12:8080/tcp` |

`ZapScanService.resolveZapTargetUrl` maps only the three configured host-loopback
URLs to those Compose service names. Public URLs, `host.docker.internal`, other
private addresses, unsupported ports, and non-HTTP URLs are refused before a
ZAP scan record is created. This means ZAP scans of public sites are disabled,
even when the rest of CYBER-19 has consent to scan such a target.

The lab applications use a separate bridge for host-published ports; ZAP is not
attached to that network. The backend still calls the ZAP API at
`http://localhost:8080` using the required `ZAP_API_KEY` (`api.disablekey=false`);
that port is published on the firewall namespace and bound to host loopback only.
Neither the Compose stack nor the backend has a default API key, and port `8080`
(or any loopback URL matching `zap.base-url`) is excluded from the scan
allowlist so scanners cannot target the ZAP API. The firewall accepts API
traffic only on its `eth1` API network interface, not on `eth0`, which faces
the target network. The three lab applications retain their host-loopback
published ports, so they remain openable from the Mac.

## Start and verify the lab

Run these commands from the repository root on macOS:

```sh
docker compose -f docker-compose.lab.yml up -d --build
docker compose -f docker-compose.lab.yml ps
```

Check each target from ZAP's own network namespace:

```sh
docker compose -f docker-compose.lab.yml exec -T zap \
  curl --noproxy '*' -fsS http://juice-shop:3000/rest/admin/application-version
docker compose -f docker-compose.lab.yml exec -T zap \
  curl --noproxy '*' -fsS -o /dev/null -w 'DVWA HTTP %{http_code}\n' http://dvwa/login.php
docker compose -f docker-compose.lab.yml exec -T zap \
  curl --noproxy '*' -fsS -o /dev/null -w 'WebGoat HTTP %{http_code}\n' http://webgoat:8080/WebGoat
```

Each command should complete and report an HTTP response. Confirm ZAP's API
remains reachable from the Mac and that the lab apps remain published locally:

```sh
curl --fail "http://127.0.0.1:8080/JSON/core/view/version/?apikey=${ZAP_API_KEY}"
curl --fail --output /dev/null http://127.0.0.1:3000/
curl --fail --output /dev/null http://127.0.0.1:8082/login.php
curl --fail --output /dev/null http://127.0.0.1:8084/WebGoat
```

The following checks should fail to connect from ZAP. A failure is expected;
the shell prints `BLOCKED` only when curl fails:

```sh
docker compose -f docker-compose.lab.yml exec -T zap sh -c \
  'if curl --noproxy "*" -fsS --connect-timeout 2 --max-time 3 https://example.com >/dev/null; then echo UNEXPECTEDLY_REACHABLE; exit 1; else echo BLOCKED; fi'
docker compose -f docker-compose.lab.yml exec -T zap sh -c \
  'if curl --noproxy "*" -fsS --connect-timeout 2 --max-time 3 http://169.254.169.254/latest/meta-data/ >/dev/null; then echo UNEXPECTEDLY_REACHABLE; exit 1; else echo BLOCKED; fi'
docker compose -f docker-compose.lab.yml exec -T zap sh -c \
  'if curl --noproxy "*" -fsS --connect-timeout 2 --max-time 3 http://host.docker.internal:3000/ >/dev/null; then echo UNEXPECTEDLY_REACHABLE; exit 1; else echo BLOCKED; fi'
docker compose -f docker-compose.lab.yml exec -T zap sh -c \
  'if curl --noproxy "*" -fsS --connect-timeout 2 --max-time 3 http://10.0.0.5/ >/dev/null; then echo UNEXPECTEDLY_REACHABLE; exit 1; else echo BLOCKED; fi'
```

Inspect the effective packet rules and counters:

```sh
docker compose -f docker-compose.lab.yml exec -T zap-egress iptables -vnL INPUT
docker compose -f docker-compose.lab.yml exec -T zap-egress iptables -vnL OUTPUT
docker compose -f docker-compose.lab.yml exec -T zap-egress ip6tables -vnL OUTPUT
```

Use `docker compose -f docker-compose.lab.yml stop` to stop the services. Do not
use a volume-removal command as part of this verification.

## Host-run browser detector: separate boundary

The browser detector runs on the Mac host, not in ZAP's network namespace. The
Compose network and firewall rules above do not constrain it. Its possible
network access is governed by the detector's application-level URL checks and
the Mac's own routes and firewall; any host-reachable destination that passes
those checks remains a possible destination, including Mac services, private
LAN addresses, and internet hosts.

The delegated detector review returned no confirmed vulnerability, but it did
not provide code-path evidence about DNS resolution or connection pinning.
Therefore DNS-rebinding resistance is **not verified**. If the detector checks
a hostname once and Chromium resolves it again when connecting, an attacker
could potentially change the resolved destination between those operations.
Redirects and browser-initiated subrequests also need equivalent checks.
Do not treat this ZAP isolation as protection for Chromium. Before relying on
the detector against untrusted hosts, verify that it checks all resolved IPv4
and IPv6 addresses, blocks prohibited ranges on every navigation/request, and
pins the browser connection to the validated address; otherwise use host-level
egress controls or a separately isolated browser runtime.
