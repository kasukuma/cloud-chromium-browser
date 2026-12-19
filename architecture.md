# Architecture & Design — Cloud Chromium Browser

## Product and design direction

Blueprint direction: real server-side Chromium, isolated authenticated sessions, noVNC live display over authenticated WebSockets, mobile/touch input, SSRF protections, Render Docker deployment. Three candidate styles considered: (A) graphite instrument panel with electric-cyan status cues (0.06), (B) pale editorial control room (0.05), (C) warm paper retro terminal (0.04). **Chosen: A, dark graphite instrument panel.**

- **Design Movement:** restrained industrial control-room UI; utilitarian browser chrome with polished product details.
- **Core Principles:** the remote page is the main surface; controls remain predictable; connectivity and security state are explicit; mobile touch targets are generous.
- **Color Philosophy:** charcoal surfaces reduce glare, cool cyan identifies active controls, muted gray recedes, amber/red communicates degraded/error state.
- **Layout Paradigm:** compact horizontal browser toolbar above an edge-to-edge remote viewport; on phones the toolbar wraps into touch-friendly controls and address entry uses a dedicated sheet.
- **Signature Elements:** a cyan connection pulse; thin inset viewport frame; compact monospaced URL and session metadata.
- **Interaction Philosophy:** keyboard Enter and explicit checkmark submit URLs; pointer/touch actions are delivered by noVNC to the actual remote Chromium; reconnect and errors remain visible.
- **Animation:** short opacity/translation transitions; restrained connection pulse; honor reduced motion.
- **Typography System:** system UI sans for controls and a system monospace stack for technical details and addresses.
- **Brand Essence:** a private, self-hosted browser workspace for safely viewing remote websites; calm, direct, technical.
- **Brand Voice:** concise and operational. Examples: “接続済み — Chromium を操作できます。” / “このURLは安全規則により開けません。”
- **Wordmark & Logo:** simple outlined window with a cyan focus edge, rendered as a tiny inline SVG mark.
- **Signature Brand Color:** electric cyan `#55d6c2`.

## Architecture

- Node.js 22 LTS, TypeScript, Express 5, Playwright, Chromium Stable, `@novnc/novnc`, `ws`, Docker.
- Xvfb provides one display per browser session; `x11vnc` exposes that display only on loopback. A WebSocket-to-TCP bridge authenticates the user and session before carrying the noVNC RFB protocol. Unlike screenshot polling, this is interactive VNC frame updates and pointer/keyboard events.
- One Playwright Chromium process per authenticated username, with a hard global session cap. Express memory sessions are ephemeral; configure all auth credentials and cookie signing secret through Render environment variables. No browser profiles or user data persist to disk.
- Chromium's HTTP proxy is a loopback-only Node proxy. It accepts only HTTP/HTTPS, resolves the hostname, rejects every non-public IP, and connects to the exact validated IP (preventing DNS rebinding between validation and connect). Playwright request routing rejects non-HTTP(S) requests. The proxy is not exposed externally.
- Express session cookie authenticates both APIs and WebSocket upgrades. Browser session ownership is checked on every operation. Rate limits apply to authentication/API routes; browser count, viewport dimensions, and message sizes are bounded.
- `GET /health` is an unauthenticated readiness endpoint. SIGTERM stops new sessions, closes Chromium, x11vnc and Xvfb processes, then closes HTTP/WebSocket servers.
- **Audio status:** noVNC's RFB transport does not carry Chromium audio. A secure WebRTC audio path needs an additional RTP/WebRTC bridge (for example a separately deployed Janus or GStreamer WebRTC gateway) and ICE/TURN policy. That service is not present in this project; the app does not claim to stream audio. The noVNC video/input path remains functional without it.

## Structure and dependencies

The requested TypeScript backend is compiled to `dist/`; browser JavaScript stays in `public/js`. Express serves HTML/CSS and the noVNC ES module package. Tests use Node's built-in test runner with compiled TypeScript modules. Render uses a Dockerfile that installs Chromium/Xvfb/x11vnc, npm dependencies, builds TypeScript, and runs the compiled server.
