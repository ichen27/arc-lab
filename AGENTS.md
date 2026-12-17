# Arc Lab

This repository contains a browser playground for comparing simulated golf trajectories. It can inspect sanitized offline Dimple exports. No player accounts, camera inputs, personal shot records or fitted models belong here.

## Shipping decisions

On December 15, 2026 the owner chose the name Arc Lab, a public GitHub repository under MIT, private deployment to Limelight Labs OS and no social announcement.

## Implementation

- Use Node 24. Install with `npm ci`. Run `npm run build && npm start` for the loopback server. Rebuild and restart after editing.
- The solver in `src/physics.js` operates in SI. Launch settings and display conversions sit at the boundaries. Both steppers receive identical forces and use the same turf function. Keep measured and illustrative inputs distinct.
- `src/impact.js` converts a right-handed club delivery to launch. `src/diagrams.js` handles the face editor and angular projections. Preserve the distinction between independent ball inputs, modeled launch and the frozen delivery on a pinned shot. Compare against the public reference with `node scripts/compare.js PATH_TO_SWINGSCOPE` when available.
- `src/scene.js` projects the recorded samples. Camera changes must never change simulation results. Browser controls live in `src/app.js`. Export format lives in `src/export.js`.
- `src/replay/` uses Unity as the only 3D player. Three.js supplies camera and vector math for the Unity poses and overlays. Keep the golfer, camera and tracer deterministic at a chosen time. World coordinates are meters with X forward, Y up and Z right. Only the presentation timeline includes the negative swing interval. Check direct test links, the Unity loading error, and standalone Side and Top charts when changing rendering.
- The default server serves only the static asset list in `server.js`. The opt-in private test API requires loopback, trusted single-owner authentication and separate APP_DATA_DIR storage. Keep real examples out of Git, dist and portable HTML. Keep the private launcher manifest and platform settings outside Git. The server accepts HOST and PORT and exposes /health.
- For saved test changes, test both browser storage and the server-backed library. Preserve exact path samples, profile information and event indices. See [the test contract](docs/tests.md).
- Before a PR run `bash ci/run.sh`, the [browser checks](docs/validation.md) and `npm run offline`. Update screenshots, the example export and dependency notices when affected. Inspect the standalone file before committing it.
- Use a focused branch and PR to main. Require a passing test on the current revision, review the diff and respect branch protection. Keep deployment separate from CI. Deploy only a tested revision and check health and authentication after deployment.
- The map explorer reuses the same Unity canvas. Keep camera and map coordinates in metres east and south with height above terrain. Preserve the shot, selected view and replay clock on exit. Keep the Dimple v4 Pebble Beach marker and chart compatible with v5 practice maps. Never embed these assets in the standalone app. See [the explorer contract](docs/unity.md#explore-pebble-beach).
