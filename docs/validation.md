# Validation

Run `bash ci/run.sh` on Node 24. The GitHub-hosted Linux job runs the same command for pull requests, pushes to main and manual dispatch. The job uses no deployment credentials or external review service.

## Physics checks

Start fresh shots with [Arc Lab · Materials](materials.md). Open #materials, switch among the four barrier settings, and compare carry in open space and speed and spin after impact. Verify the same club delivery in both columns. In private golf studies check that the impact option is disabled without a matching club family, air alone preserves launch and tee contact alone preserves the first landing. Switch to First bounce only to see the first hop. The fixture comparisons below exercise legacy compatibility. Run `node --test test/material*.test.js` for conservation of momentum, contact energy, friction limits, barrier changes, terrain crossings and grade timing. In private calibrated copies, switch the golf air profile in open space and verify that foam, launch and the original editor shot stay fixed.

Arc Lab uses a gravity-only path to check the integrator against a known answer. Comparing implementations of the same impact equations can catch software regressions. Measuring realism requires independent observations of club delivery, ball launch and the motion after contact with a surface.

**Deprecated for Dimple models.** The gravity-only venues, impact-only renders and older procedural scenes may be inspected as historical examples. Only [verified `coupled-7i-1` scenes and approved derivatives](../README.md#from-arc-lab-physics-to-omniverse) may supply synthetic training or evaluation data. Arc Lab’s browser experiments and Unity replays remain separate from those inputs.

For a TrackMan comparison, record which values came from the monitor. Supplying measured ball speed, launch angles and spin tests the flight calculation downstream of impact. To test impact itself, supply club delivery and strike location, then compare the predicted ball launch against withheld measurements. If you inferred the strike location from those same ball measurements, label the result as a reconstruction.

[Fitted predictions](predictions.md) and candidate calibration changes remain separate from the released solver. Test a proposed correction on independent sessions before considering it for adoption. A better fit to past shots does not change the approved scene.

The test suite compares five fixed cases with [Dimple's public simulation](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/course/physics.js). The fixtures use an origin of [0, 0], zero aim, flat fairway and the public defaults. Convert wind bearing from degrees to radians for that source. The reference records use meters and seconds. A separate local comparison on 100 synthetic launches matched carry, peak, offline, total and hang time within 1e-7 in SI. Run `node scripts/compare.js PATH_TO_SWINGSCOPE` with a Git checkout containing b877b4e to repeat it.

The same comparison script exercises 520 synthetic deliveries against the [public contact model](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/course/range/impact.js) at that revision. The largest observed absolute difference was zero across launch speed, elevation, direction, rpm and axis in the local run. The 13 club presets, off-center speed loss, mirrored strikes, attack angle, face to path, 3D spin loft and mixed CSV outputs also have regression tests.

The suite also checks both engines against the analytic gravity-only trajectory, mirrored spin and wind, landing and roll across presets, invalid inputs, timeline interpolation, comparison CSV, control IDs and server asset boundaries. These tests establish numerical consistency. They do not measure errors against physical landings.

## Browser checks

1. Open the production server and confirm the driver shows 235.5 yd carry. Check the Side and Top views and expand the view. Escape should restore the dashboard.
2. Pin the shot. Change Physics to Cannon and confirm 234.7 yd. Return to Dimple, set lift and drag to zero and confirm 226.3 yd. Restore drag to 100% and confirm 148.1 yd. Compare with [the exported example](../examples/no-lift.csv).
3. Change club, spin axis, wind, gravity and surface. Check that Reset restores the default shot and keeps the pin. Unpin and check that the second path disappears.
4. Play at 2×, pause and scrub the timeline. Inspect the readout. Repeat at narrow screen widths and check that the controls stay within the viewport.
5. Open the standalone HTML without a server. Check metrics and playback. Neither build should need a network service to calculate a shot.


## Club impact checks

1. Load `#impact` directly. The 7 iron example starts with club speed 92.2 mph, dynamic loft 24.9°, attack −5.4°, face 0.2° right and club path 1.4° left. Check 1.6° open to path, 30.3° spin loft, 122.7 mph ball speed and 6,343 rpm.
2. Pin it and drag to 20 mm toe. Check the two markers, 183.9 yd carry and the [export](../examples/strike.csv). Move up 1 mm with the keyboard, recenter with Home and tap below center on the heel side. Recenter and change all five delivery inputs. Check the angle signs and the two paths in Top. Play, pause, return to Impact and expand.
3. Change wind and engine, then alternate between Ball launch and Club impact. Check that delivery and manual launch settings persist independently, conditions are shared, and both kinds of shots can be pinned.
4. Try the driver with face set to 20°. The unsupported spin axis should leave the delivery diagrams editable and disable playback and export. Reset should restore a valid launch with the pin intact.
5. Repeat at phone width. Tap the face, check the summary and use View impact. Open the standalone file with networking disabled and verify launch, pinning and playback.


## 3D replay checks

The automated suite verifies the world and time mapping, contact point and face angles, club speed and direction around impact, fixed club length, reversible scrubbing, deterministic follow camera and independent free movement. Numerical checks establish the constraints imposed on the animation. They cannot validate a physical swing.

1. Open `#studio` on a Unity server without a private archive. Check the 7 iron in the address position at −1.40 s. Jump to Impact, step back 10 ms, play at 0.05× and then change to 4×. Pause and scrub. Verify that the golfer, club, ball and tracer all move together.
2. Jump to Apex at 3.14 s. Check 104.0 ft. In Free roam, enable Track ball. Move sideways and up while paused. The image must change while the clock stays put. Jump to Landing. The ring should stay centered. Drag to release the lock. Rest should report zero speed.
3. Try Tee view, Face on and Orbit ball. Check zoom, reset, expand, Escape and the trail toggle. Compare carry before and after changing cameras. Pin and change one input. Check the previous path, both engine options and the switch between Ball launch and Club impact.
4. Repeat on the Unity server at a narrow viewport. Check touch movement, pinch zoom, tracking, scrubbing and landscape expansion. With WebGL 2 disabled, check that 3D replay offers guidance and the other views remain functional.

## Saved test checks

1. Open `#examples` and select the seven-iron comparison with opposite curves. Use Top to inspect both paths. Save the pair with a name and note. Reload, choose **Tests → Saved** and check both deliveries and their metrics. Edit a value and press **Restore**. Save a separate version. Delete only the copy and confirm that the first test remains.
2. Export a test as JSON. Import it with networking disabled in the portable build. The current and pinned landing indices, event times and inputs must survive. Confirm that an incompatible schema, a non-increasing clock or invalid reference is rejected before it can replace the working shot.
3. Open the pressure, wind shear and experimental turf examples. Change weather, turn on turf, save and reopen. Inspect the ground contacts and compare the CSV rebound fields with the recorded events. Verify standard settings after reset.
4. In a private instance with a paired archive, search for a club. Check that counts and the mean of individual first-landing misses reflect the filtered rows. Advance with **Next test**. Compare a restored path with the recorded samples before any edits. Test a launch beyond 45° of spin tilt. On a prediction server, change wind and verify all three paths use it while the reported landing stays fixed. Changing launch should replace the reference with a labeled estimate. Restoring it must recover the archived calculation.
5. Repeat at phone widths and in the full-size viewer. Confirm storage location text. In the default static build verify that the library sends no test data over the network. On a private single-owner server verify access control, persistence across restarts and denial of archive deletion.

## Unity replay checks

1. Start the [Unity-enabled server](unity.md). Open `#studio` and verify the Unity player loads automatically. Check the first load and the next visit separately. Verify the golfer and club at Setup, Impact, Apex and Landing. Switch to Top and return to Unity at a paused instant. Time, aim, launch, carry and offline should agree.
2. Open the seven-iron opposite-curves example from within replay. Check the pinned and current paths, the Trail switch and backward seeking. Try the fairway and bunker example. At Rest the pinned ball should have finished rolling too. If working with an authorized paired archive, check its amber landing reference and preserve the original file.
3. Use the face-on, tracking and free cameras at desktop and phone widths. Check pause, zoom, expand and switching to a diagram. Resize while paused. Confirm that inputs remain usable after loading Unity.
4. Block the loader request and check the error message and the Side and Top controls. Confirm the offline HTML and a server without a player offer charts only.
5. On a private instance open the home page and verify Arc Lab Materials is selected. Open an archived comparison and check its apex. Open Next test and refresh. Check the same test returns, its legend matches its available paths and Play starts at address.

6. With v2 or later, enter **Woods ’19** while paused on a pair. Switch between all three sculpture cameras, zoom and return. Check that time, camera, pin and metrics survive. The timeline and shot data are hidden during inspection. Verify that v1 omits this control.
7. Open `#iron-study`, replay from Setup, step through Impact, and compare Top and Finish from both Down the line and Face on. On v3, confirm that the 2019 player appears in all four studies. Compare the tall 8-iron finish against the low chip finish, then change to each full wedge and check the iron sequence returns. Switch between comparisons and a single wood. Check the active delivery drives the corresponding swing. Save and reopen the chip to verify the choice persists. Check the portable GLB in Blender and verify that it has no animation or skin.
8. With private predictions enabled, open each of `#wood-study`, `#iron-study`, `#wedge-study` and `#chip-study` directly. Check the selected club, quarter speed, four comparison rows and three colored paths at the top. Click each path label to isolate it, then click the selected label again to restore all. Confirm that the numbers stay fixed. Switch studies during a pending prediction and verify the last study wins. Repeat without the private model and confirm that the study remains playable as a single shot.

## Pebble Beach checks

1. On v6, open `#pebble/map`. Check the coastline, all 18 buttons and the north-up layout at desktop and phone widths. Pan, zoom over a fairway and select an arbitrary location. Open the seventh and eighteenth holes and compare Tee, Aerial and Green. Check the selector wraps both ways.
2. Drag, move with WASD, change height with Q/E and try the touch pad. Click the inset map far from the current hole. Check the heading, altitude, nearest hole and scenery. Rotate the viewport and check the overview still fits.
3. At Apex on a pinned pair, open the explorer from the toolbar and leave with Escape. Check the same camera, time, metrics, paths and pin. Repeat from Side, Top and the sculpture. While the range is loading, open the course and leave again. The progress label should switch from **Loading range** to **Loading Pebble Beach** and back. No second player should load. With v4.1, the scene should appear without a splash screen.
4. Block the loader. Check the error and exit to the analysis charts. Verify that a v3 server and portable HTML omit the course button and explain the v4 requirement for direct links.

## Practice map checks

1. Start with the [v6 player](unity.md#run-locally). Visit `#range/map` and `#pins/map`. At desktop and phone widths check that the map proportions are 200 × 360, and all five Range greens and ten Closest to the Pin targets can be selected. The marker buttons show distances in yards.
2. Check **Tee**, **Aerial**, **Green** and **Map** on each layout. Try a map click, a minimap click, panning and zooming. The distance picker and its arrows wrap within the current layout. Moving across the shared mat should leave the selected target unchanged.
3. Pause a pinned replay at Apex. Use **Explore maps** to open the Range and switch between all three maps. Exit with Escape. Check pin, camera, time, metrics and URL. Repeat from Side, then return to the 3D replay.
4. With a v4 player, check that Pebble Beach opens and practice links report the missing v5 player. With no player, check that charts and saved examples remain usable.

## Map measurements

1. With v6, visit each hole and practice target in **Aerial**. The flag should stay centered horizontally. Change the viewport from desktop to portrait. Toggle the flag label and compare its yardage with the horizontal distance between the route endpoints. Flying the camera must leave both yardage and elevation change fixed for the selected pin.
2. Check hole 7 for 107 yards on the card and 106 yards direct, about 29 feet downhill. On hole 18 expect 541 yards on the card and 503 yards direct, about 11 feet uphill. On hole 15 expect 392 yards on the 2026 card and 393 to the modeled pin.
3. In each overview, turn the ruler on, tap a point and zoom around it. The two distances should stay fixed. On Closest to the Pin, select the 300-yard target and measure to the 150-yard button. Check for two 150-yard legs. Turn the ruler off and select a different target. The previous measurement should disappear.
4. Check the v5 player still shows three maps and no flag label. Test leaving during loading, a failed loader and restoring a paused shot.
