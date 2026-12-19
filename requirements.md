# Requirements — Cloud Chromium Browser

## Product requirements
- Provide an authenticated, dark-themed remote browser UI, usable in desktop browsers and iPhone Safari.
- Run real Chromium on the server, not a mock browser. Display and interact through a live interactive protocol, not periodic screenshots.
- Support URL navigation with a custom input panel, checkmark and Enter submit; back, forward, reload; pointer/touch, scroll and keyboard input; connection and error status.
- Isolate browser sessions by authenticated username and deny access to another user's browser.
- Restrict navigation to HTTP/HTTPS. Deny loopback, private, link-local, reserved and metadata IP addresses after DNS resolution, pin outbound connections to the validated address, and prevent direct browser egress around the proxy.
- Authenticate WebSocket upgrades; limit browser/session resources and request rates.
- Provide Docker/Render deployment, `PORT`, health checks, Chromium version log, graceful SIGTERM cleanup, and no persistent-filesystem assumptions.
- Include all source/config/test files needed for GitHub and Render deployment and document required environment variables and limitations.
- **WebRTC audio was added in saved Blueprint choices.** It is not delivered in this implementation: noVNC/RFB carries display and input but not audio, and a separately configured WebRTC audio gateway with ICE/TURN is required. README must state this plainly and explain a practical extension path.

## Explicit environment/setup facts
- Cloud workspace is a development Preview, not a Render deployment. Chromium deployment behavior must be verified in the Render Docker image/build environment separately.
- Authentication credentials and `SESSION_SECRET` must be set by the deployer; no default production credential is allowed.
- In-memory authentication sessions and browser sessions are ephemeral and are not multi-instance shared; deploy a single Render instance unless a shared session/broker design is added.
- Resource usage is bounded in-process, but Render plan sizing and egress behavior are operator responsibilities.


Runtime detail: successful logout terminates that user's browser session, display server, and Chromium; idle sessions also expire automatically. The default concurrency ceiling is one Chromium session to avoid unexpectedly exhausting a small container.
