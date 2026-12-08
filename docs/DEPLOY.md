# Deploying to stepwise.zilpelwar.com

Stepwise runs on one Linux host with Docker: the compose stack (Postgres, API, nginx) behind the host's own reverse
proxy, which terminates TLS for `stepwise.zilpelwar.com` (NFR-7, D-045, D-052). The proxy is the only way in. Port
8080 (nginx) is bound to the host's loopback and port 3000 (API) is not published.

```
visitor ──HTTPS──▶ host proxy (:443, Caddy or nginx) ──HTTP──▶ 127.0.0.1:8080 ──▶ web (nginx) ──▶ app (:3000) ──▶ db
                                                                      └─ peer seen by nginx: 172.30.240.1 (compose gateway)
```

## Steps

Run these on the host as a user that can run Docker.

1. **DNS.** Point an `A` record for `stepwise.zilpelwar.com` at the host's public IPv4 address (and an `AAAA` record
   if the host has IPv6). If the record is proxied through a CDN such as Cloudflare, see "Behind a CDN" below.

2. **Firewall.** Allow only SSH, HTTP and HTTPS from outside:

   ```sh
   sudo ufw default deny incoming
   sudo ufw allow 22/tcp
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw enable
   ```

   ufw alone does not close a port that Docker publishes on `0.0.0.0` (Docker's iptables rules run before ufw's).
   That is why step 3 binds port 8080 to loopback instead of relying on the firewall.

3. **Start the stack with the production override.**

   ```sh
   git clone https://github.com/azilpelwar/stepwise.git && cd stepwise
   export HOST_PROXY_CIDR=172.30.240.1/32
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
   ```

   `docker-compose.prod.yml` publishes nginx as `127.0.0.1:8080:80` and removes the API's `3000:3000`. Everything
   else is the base file that `make fresh-clone` proves in CI.

   **`HOST_PROXY_CIDR=172.30.240.1/32`** is the address nginx accepts `X-Forwarded-For` from. A proxy on the host
   that connects to `127.0.0.1:8080` reaches nginx from the compose network's gateway, `172.30.240.1` (the network is
   fixed at `172.30.240.0/24` in `docker-compose.yml`). This is also the default, so the `export` only makes it
   explicit. Do not widen it (for example to `0.0.0.0/0`): anyone who can reach nginx from an address inside the
   range could then choose their own rate-limit bucket.

   Two setups where the value must change:
   - **Rootless Docker** (or `"userland-proxy"` set so that every client appears as the gateway): every connection
     comes from the gateway, so the gateway can't tell the proxy from anyone else. Since 8080 is loopback-only here,
     only processes on the host can reach it; if that is acceptable keep the default, otherwise set
     `HOST_PROXY_CIDR=127.0.0.1/32`, which trusts no one (one shared rate-limit bucket for all visitors).
   - **The proxy runs in another container** on a different network: set the CIDR to that container's address.

4. **Host reverse proxy.** Use whichever the host already runs.

   Caddy (gets and renews the TLS certificate itself):

   ```caddyfile
   stepwise.zilpelwar.com {
       encode zstd gzip
       reverse_proxy 127.0.0.1:8080
   }
   ```

   Caddy replaces any `X-Forwarded-For` a visitor sends with the visitor's address (no `trusted_proxies` set).
   Reload with `sudo systemctl reload caddy`.

   nginx (certificate from certbot: `sudo certbot --nginx -d stepwise.zilpelwar.com`):

   ```nginx
   server {
       listen 80;
       listen [::]:80;
       server_name stepwise.zilpelwar.com;
       return 301 https://$host$request_uri;
   }

   server {
       listen 443 ssl;
       listen [::]:443 ssl;
       http2 on;
       server_name stepwise.zilpelwar.com;
       # ssl_certificate / ssl_certificate_key lines are added by certbot.

       location / {
           proxy_pass http://127.0.0.1:8080;
           proxy_set_header Host $host;
           # Overwrite, don't append: the visitor's own header is dropped and nginx in the stack sees one address.
           proxy_set_header X-Forwarded-For $remote_addr;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```

   Test and reload with `sudo nginx -t && sudo systemctl reload nginx`.

5. **Check it.** On the host:

   ```sh
   ss -ltn | grep -E ':(8080|3000)\b'
   ```

   Expect exactly one line, `127.0.0.1:8080`. No `0.0.0.0:8080`, no `[::]:8080`, and nothing on 3000.

   From another machine (not the host):

   ```sh
   curl -sS -m 5 https://stepwise.zilpelwar.com/health          # → {"status":"ok"}
   curl -sS -m 5 https://stepwise.zilpelwar.com/api/problems | head -c 80   # → JSON
   curl -sS -m 5 http://<host-public-ip>:8080/health             # → connection refused or timeout
   curl -sS -m 5 http://<host-public-ip>:3000/health             # → connection refused or timeout
   ```

   Then confirm visitors keep their own address: open the site once, and on the host run
   `docker compose logs --tail 5 web`. The first field of each access-log line is the client address after nginx's
   `real_ip` step. It must be your own public IP, not `172.30.240.1`. If it shows `172.30.240.1`, the proxy is not
   sending `X-Forwarded-For` or `HOST_PROXY_CIDR` does not match the proxy's address.

## Updating

```sh
git pull
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

Migrations run when the API starts. The Postgres volume (`db-data`) is kept; `down -v` would delete it.

## Behind a CDN

If `stepwise.zilpelwar.com` is proxied through Cloudflare (orange cloud), the host proxy's peer is a Cloudflare edge,
not the visitor. The host proxy then has to trust Cloudflare's ranges and take the visitor's address from
`CF-Connecting-IP` (Caddy: `trusted_proxies` with Cloudflare's published ranges; nginx: `set_real_ip_from` for each
range and `real_ip_header CF-Connecting-IP` in the host server block). `HOST_PROXY_CIDR` stays `172.30.240.1/32`,
because nginx in the stack still only talks to the host proxy. With DNS only (grey cloud), nothing changes.

## What CI proves and what it can't

- `make fresh-clone` runs in CI on a normal GitHub runner (job `fresh-clone`): a clean clone of the pull request
  starts with only `docker compose up --build` and answers `/health` (API and through nginx) within `BOOT_TIMEOUT`.
- The same job checks that `docker-compose.prod.yml` publishes nginx on `127.0.0.1:8080` only and the API not at all.
- CI cannot see the real host: DNS, TLS, the proxy and the firewall are checked by hand with step 5.
