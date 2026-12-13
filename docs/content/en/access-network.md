---
title: Access and network
description: Local, SSH, LAN and reverse-proxy access; TLS, desktop authentication, token handling and recovery.
tutorial: access-network
---

# Access and network

Start by opening `http://127.0.0.1:5099` on the same machine. To reach the console from another computer, use an SSH tunnel. For a shared entry, set up an HTTPS reverse proxy.

![Deployment diagnostics on the service settings page](/images/tutorials/deployment-diagnostics.png)

The console listens on localhost by default. The three entry modes below are ordered by use case.

## Three entry modes

| Entry                   | Suitable for                      | Key point                                            |
| ----------------------- | --------------------------------- | ---------------------------------------------------- |
| `http://127.0.0.1:5099` | Same machine                      | Default bind is `127.0.0.1`                          |
| SSH tunnel              | Remote server                     | Only a local port opens, traffic goes through SSH    |
| LAN / reverse proxy     | Trusted network or existing HTTPS | Strong access password, plus TLS and firewall if public |

The installer defaults to **Localhost/SSH (recommended)**, which binds `127.0.0.1`. **LAN** binds `0.0.0.0` and warns that HTTP is unencrypted. Public mode needs an explicit choice and a second confirmation, and publishes only the console port. The desktop is reachable through `/desktop/` on the same address, while OneBot ports and the backend VNC stay on loopback.

## SSH tunnel

```bash
ssh -L 5099:127.0.0.1:5099 -L 3001:127.0.0.1:3001 user@server
```

Keep the window open, then visit `http://127.0.0.1:5099`. Forward bot ports as needed. For a public entry, use public mode together with HTTPS and a firewall.

## LAN

- Change the bind address to `0.0.0.0` under Settings → `服务` → `服务监听`, or choose LAN during installation.
- Use a firewall to allow only trusted networks.
- Plain HTTP on a LAN is unencrypted, so passwords and sessions can be captured on the same network. Configure TLS or keep access inside an SSH tunnel.
- Public mode publishes only the console port. The desktop is reachable through `/desktop/` on the same address, while the backend VNC and bot ports stay on loopback. A remote bot still needs an SSH tunnel or controlled network, since exposing 3000/3001 opens the bot interface.
- Restart NowLuma after changing the listener.

## Reverse proxy

The proxy must preserve the client's Host header, forwarded protocol and WebSocket upgrade. Example (configure TLS first):

```nginx
location / {
    proxy_pass http://127.0.0.1:5099;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_read_timeout 3600s;
}
location /desktop/ {
    proxy_pass http://127.0.0.1:5099;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 3600s;
}
```

- Keep the `/desktop/` prefix and do not proxy it to the old 6080.
- Set `trust-proxy` to `1`, `loopback` or explicit IPs only behind a trusted proxy. Trusting every forwarded header defeats source checks.
- Proxy Basic Auth and the console access password are two separate layers, and they can coexist.

## HTTPS / TLS

- Under Settings → `服务` → `HTTPS / TLS`, paste a valid PEM certificate and private key. The key is written only to `config/key.pem` (0600).
- After TLS is enabled, a certificate that cannot load makes WebUI startup fail with an error. Fix the certificate and start again.
- A reverse proxy can terminate TLS and forward to loopback HTTP. Use HTTPS from the browser to the proxy, and keep the proxy-to-local hop on the same host or a trusted network.
- The browser rejects expired certificates, mismatched domains and incomplete chains. Verify the certificate in the browser first.

## Desktop authentication

The Docker desktop is served at `/desktop/` on the console address:

- Browsers use path-scoped HttpOnly, SameSite=Strict session cookies, which page scripts cannot read. Console tokens and VNC passwords never enter URLs.
- The gateway checks the console session server-side. The VNC backend listens only on loopback 5900 and keeps independent authentication, and its password is not returned to the browser.
- After logout, password change or session expiry, desktop operations stop. WebSocket also checks the request origin (Origin).
- To check whether **Open QQ desktop** is available, see [Open QQ desktop](qq-connection.md#open-qq-desktop).

## Tokens, passwords and sessions

- Sessions live in the browser. **Sign out** clears the token for the current browser.
- Changing the access password immediately invalidates sessions on other devices. The browser that completes the change receives a rotated session and keeps working.
- [Link sign-in](first-run.md#link-login) puts the access password in the URL, so keep that link private.
- With 2FA enabled, sign-in also needs a one-time code or recovery code. Recovery codes are shown once.

## Recovery

| Situation                 | Action                                                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Forgot access password    | Stop the service, back up and move `config/webui.json`, then restart to read a new initial password. 2FA and sessions are cleared too |
| Lost 2FA                  | Sign in with a recovery code. Without one, reset as above                                                        |
| Suspected session leak    | Change the access password to expire other sessions. Review proxy and network access                             |
| Insecure banner           | Non-loopback access without HTTPS. Use SSH or TLS                                                                 |
| Wrong source behind proxy | Check `trust-proxy` and forwarded headers. Do not trust all sources blindly                                      |

Recovery steps are in [First run](first-run.md#forgot-password-or-lost-2fa). Resetting authentication keeps accounts, messages and connection settings.

## Troubleshooting

- **Cannot open**: check the bind address, port, firewall, tunnel and proxy. Use `doctor` for container health.
- **Session expires immediately**: proxy rewrites cookies, Host mismatch or clock skew. Check the proxy and system clock.
- **Blank desktop**: the proxy drops `/desktop/` or the WebSocket upgrade. Check that the console session is valid.
- **Mixed content**: an HTTPS page blocks HTTP resources. Serve every entry over HTTPS or relative URLs.
- **LAN works but bots do not**: publish the bot ports, allow them in the firewall and check the token.
