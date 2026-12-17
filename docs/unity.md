# Replay a saved test on the Dimple range

Unity is the only 3D player. Open **Unity** on a server with the player installed. A private library with paired flights opens its first comparison automatically. Choose **Tests → Examples → 7 iron · Opposite curves, same landing**. Comparisons start paused at Apex so you can see the paths. Press Play to start from address. Try Landing, Side and Top. Use **Free roam** to see how the two shots approach the same spot. The timeline reaches Rest after the last ball stops, including the orange reference when present.

The green line follows the current shot. The blue line and ring follow the pin. A paired offline test also has an amber diamond at the virtual reference landing. When the exporter supplies all five TrackMan inputs and their simulated path, the browser draws a dashed orange line and ring over Unity. The overlay projects the saved samples through the shared camera at the current time. Trail hides it. As a screen overlay it can remain visible through scenery. The ground is level even where the scenery shows a different lie. The charts and Unity use the supplied flight, bounce and roll. Changes to a saved calibrated comparison follow the [usual profile rules](tests.md). A body pose is illustrative, including when the ball data came from an actual shot.

In v3 the [2019 Woods player](portrait.md) swings the selected club. Select **Woods ’19** for the static model and the four swing study links. Keep the `portrait-v1` and `woods-v1` markers with the four runtime files. The server checks them locally to identify the static model and animated rig respectively. Older players continue to work with their own golfer.

## Run locally

Use Node 24 and a browser with WebGL 2. Download the [Dimple web player](https://github.com/ichen27/golf-launch-monitor-ios/releases/tag/arc-replay-v6) and extract it beside this checkout. Alternatively [build from the Unity project](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/docs/ARC-LAB.md#unity-replay) and set the path to its `Unity/Builds/range/Build` directory.

```sh
npm ci
npm run build
ARC_UNITY_DIR="$PWD/../arc-replay-v6/Build" npm start
```

Open [the replay](http://127.0.0.1:8962/#unity). Without the environment variable the server omits Unity and its extra browser permissions. If Unity fails to start, reload to retry or inspect the Side and Top charts. The portable HTML provides the analysis charts without loading a 3D player. Reload the page to release a loaded player completely.

## Explore Pebble Beach

Start the server above. Select **Explore maps → Pebble Beach** in the toolbar or open [the course](http://127.0.0.1:8962/#pebble). The opening view looks over the seventh hole. Link directly to any hole from `#pebble/1` through `#pebble/18`, or use [the full course map](http://127.0.0.1:8962/#pebble/map).

- Choose **All 18** for a north-up overview. Click a number for the aerial view of that hole, or select any point within the terrain. Drag to pan and scroll or pinch to zoom. In flight the small map shows your position and heading. Select a point on it to move there.
- Use the hole selector or the arrows to change holes. Choose **Tee**, **Aerial** or **Green**. The compass button faces north. Height is above the current terrain or water.
- Drag or use arrow keys to look around. Move horizontally with WASD, lower with Q, raise with E and hold Shift for speed. Scroll or pinch to fly along the viewing direction. The on-screen arrows and −/+ also work by touch.
- Select the back arrow or press Escape to return to Arc Lab. The course camera is separate from the replay camera. Opening the explorer pauses playback and never starts a round, hits a shot or writes a score.

Keep `pebble-v1` and `pebble.png` beside the four player files and earlier markers. The server extracts only dimensions, routes, par and blue-tee yardages from the v4 marker. The matching north-up chart uses two metres per pixel. The browser sends the selected hole and a camera in metres to `ArcReplay.ShowCourse`. Unity renders [Dimple’s course](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/docs/ARC-LAB.md#explore-pebble-beach), with the most detailed terrain, trees and flag around the selected hole. When you fly low near another hole, the player switches detail to it. The v6 player keeps distant tree cover across the course and samples the terrain at 1, 3, 7 or 14 metres depending on distance from the active hole. Trees and green contours are illustrative.

The map spans 2,300 × 2,200 metres. It uses USGS 3DEP elevations and data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [modified geographic database](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/course/layout.json) is available under ODbL 1.0. See the [input sources and limitations](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/docs/PEBBLE.md#scope-and-evidence). The standalone HTML and earlier web players omit the explorer.

## Explore the practice maps

Choose **Explore maps → Range** or **Explore maps → Closest to the Pin**. Use the map name next to the back arrow to switch locations. **Map** shows the whole practice field. Select a yardage to fly to its green, pick a point on the field, or click the minimap while flying. The tee, aerial and green cameras all follow the selected target. The camera controls above work here too.

- [Range](http://127.0.0.1:8962/#range) opens over the third green. The five distances are rounded straight-line yards from the mat to each flag. The painted distance lines measure downrange along the centerline, so their numbers can differ. [Full Range map](http://127.0.0.1:8962/#range/map).
- [Closest to the Pin](http://127.0.0.1:8962/#pins) opens at 150 yards. Its ten selectable flags span 50 to 300 yards. [Full target map](http://127.0.0.1:8962/#pins/map).
- Use `#range/1` through `#range/5` or `#pins/1` through `#pins/10` to share an aerial view by target number. The replay timeline and the practice simulation stay separate. Exploring a target never starts a challenge.

Both layouts are 200 yards wide and 360 yards long. Players from v5 onward supply `practice-v1`, `range.png` and `pins.png` alongside the v4 course files. Keep the files together. Each 400 × 720 chart uses half a yard per pixel. The browser sends a map key, a one-based target number and a metre-based camera pose to `ShowCourse`. The player converts metres to native practice yards. It restores the flat replay surface on exit. A v4 player still opens Pebble Beach directly and omits the practice choices.

## Measure distances

- **Aerial** looks along the final approach. The player uses the ground at the camera and the flag to frame the green. The flag button toggles the label. It hides when the flag is offscreen, too close or under the controls.
- **Tee to pin** gives horizontal yards from the tee or mat to the modeled pin. The arrow shows the change in ground elevation in feet. Neither value depends on the flying camera. The inset shows the tee in blue and the pin in white.
- In **Map** or **All 18**, turn on the ruler and tap a point to see the direct yardage from the tee to that point and from there to the selected pin. Zoom to measure a smaller feature. Tap again to reposition it. Practice yardage buttons snap to the corresponding flags. Turn off the ruler to resume navigation.

Pebble Beach’s header uses the [2026 blue-tee scorecard](https://www.pebblebeach.com/content/uploads/PebbleBeach-Scorecard.pdf), measured to green centers. The modeled tee locations still use the 2024 route fit, including hole 15 where the card has changed from 393 to 392 yards. On the 18th, the card reads 541 yards and the model measures 503 directly across the bend. The greens, daily pins and tees are approximate. Both practice layouts are fictional. The ruler does not predict carry, slope-adjusted distance or hazard clearance.

The v6 player emits `arc-pin-view` on the Unity canvas during `ShowCourse`. Arc Lab checks the horizontal distance against the map endpoints before accepting the projected flag position and rise. Players v4 and v5 omit this event. Their maps still support the ruler, with the original camera pitch and no flag label.

## Integration and validation

The [browser adapter](../src/replay/unity.js) sends just geometry, the active camera, optional reference and the [pose](../src/replay/unity-pose.js) to the embedded player. No test names, notes, recordings or private model coefficients are sent to Unity. The host still supplies each change in time or shot. Both ball centres use the interpolated sample at that instant. Display trails are limited to 201 points each including the tip. The flight samples that were saved or exported stay intact.

Use only a trusted release directory. [The server](../unity-assets.js) loads four runtime files, plus the optional navigation chart and validated route data, serves WebAssembly with its MIME type, and changes the URL prefix when the build changes. The browser may cache these files. The Unity build, including its runtime, third-party materials and Dimple artwork, remains separate from Arc Lab’s MIT-licensed code. See [Dimple’s terms and data notes](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/Unity/README.md#data-and-limits).

Run `npm run ci` to check coordinate conversion, both paths, the longer pinned rollout, the camera, missing data, loading failures and the server allowlist. The unit tests do not require Unity. For an actual player, use [the browser checks](validation.md#unity-replay-checks).
