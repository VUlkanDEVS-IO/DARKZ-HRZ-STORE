# DARKZBLOX Web Client

The published GitHub Pages app is currently served from `/darkzblox/` to preserve the existing DARKZ HRZ Store URLs. This directory records the intended web package boundary; the implementation remains in `darkzblox/` until a coordinated Pages migration is approved.

- Portal: `darkzblox/index.html`, `app.js`, `styles.css`
- Studio: `darkzblox/studio.html`, `studio-engine.js`
- Web 3D game client: Three.js + WebGL under `darkzblox/`
- Shared lobby/HUD components: `darkzblox/platform-ui/`
- Runtime transport: `darkzblox/platform-ui/room-client.js`

Do not duplicate account/session code here. It uses the existing DARK LOGIN API and the same room-ticket protocol as the R36S client.
