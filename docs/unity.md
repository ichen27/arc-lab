# Replay a saved test on the Dimple range

Open **3D replay → Unity** on a server that has the player installed. Choose **Tests → Examples → 7 iron · Opposite curves, same landing**. Try Apex and Landing, then switch Unity off. The ball stays at the same instant. Use **Free roam** to see how the two shots approach the same spot. The timeline reaches Rest after the last ball stops, including the orange reference when present.

The green line follows the current shot. The blue line and ring follow the pin. A paired offline test also has an amber diamond at the virtual reference landing. When the exporter supplies all five TrackMan inputs and their simulated path, the browser draws a dashed orange line and ring over either 3D viewer. The overlay projects the saved samples through the shared camera at the current time. Trail hides it. As a screen overlay it can remain visible through scenery. The ground is level even where the scenery shows a different lie. Both views use the supplied flight, bounce and roll. Changes to a saved calibrated comparison follow the [usual profile rules](tests.md). A body pose is illustrative, including when the ball data came from an actual shot.

## Run locally

Use Node 24 and a browser with WebGL 2. Download the [Dimple web player](https://github.com/ichen27/golf-launch-monitor-ios/releases/tag/arc-replay-v1) and extract it beside this checkout. Alternatively [build from the Unity project](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/docs/ARC-LAB.md#unity-replay) and set the path to its `Unity/Builds/range/Build` directory.

```sh
npm ci
npm run build
ARC_UNITY_DIR="$PWD/../arc-replay-v1/Build" npm start
```

Open [the replay](http://127.0.0.1:8962/#unity). Without the environment variable the server omits Unity and its extra browser permissions. An unavailable player returns the viewer to the standard scene. The portable HTML never requests Unity. Reload the page to release a loaded player completely.

## Integration and validation

The [browser adapter](../src/replay/unity.js) sends just geometry, the active camera, optional reference and the [pose](../src/replay/unity-pose.js) to the embedded player. No test names, notes, recordings or private model coefficients are sent to Unity. The host still supplies each change in time or shot. Both ball centres use the interpolated sample at that instant. Display trails are limited to 201 points each including the tip. The flight samples that were saved or exported stay intact.

Use only a trusted release directory. [The server](../unity-assets.js) explicitly reads four assets, serves WebAssembly with its MIME type, and changes the URL prefix when the build changes. The browser may cache these files. The Unity build, including its runtime, third-party materials and Dimple artwork, remains separate from Arc Lab’s MIT-licensed code. See [Dimple’s terms and data notes](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/Unity/README.md#data-and-limits).

Run `npm run ci` to check coordinate conversion, both paths, the longer pinned rollout, the camera, missing data, loading failures and the server allowlist. The unit tests do not require Unity. For an actual player, use [the browser checks](validation.md#unity-replay-checks).
