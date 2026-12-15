# Validation

Run `bash ci/run.sh` on Node 24. The GitHub-hosted Linux job runs the same command for pull requests, pushes to main and manual dispatch. The job uses no deployment credentials or external review service.

## Physics checks

The test suite compares five fixed cases with [Dimple's public simulation](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/course/physics.js). The fixtures use an origin of [0, 0], zero aim, flat fairway and the public defaults. Convert wind bearing from degrees to radians for that source. The reference records use meters and seconds. A separate local comparison on 100 synthetic launches matched carry, peak, offline, total and hang time within 1e-7 in SI. Run `node scripts/compare.js PATH_TO_SWINGSCOPE` with a Git checkout containing b877b4e to repeat it.

The same comparison script exercises 520 synthetic deliveries against the [public contact model](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/course/range/impact.js) at that revision. The largest observed absolute difference was zero across launch speed, elevation, direction, rpm and axis in the local run. The 13 club presets, off-center speed loss, mirrored strikes, attack angle, face to path, 3D spin loft and mixed CSV outputs also have regression tests.

The suite also checks both engines against the analytic gravity-only trajectory, mirrored spin and wind, landing and roll across presets, invalid inputs, timeline interpolation, comparison CSV, control IDs and server asset boundaries. These tests establish numerical consistency. They do not measure errors against physical landings.

## Browser checks

1. Open the production server and confirm the driver shows 235.5 yd carry. Check the 3D, Side and Top views. Drag to orbit, reset the camera and expand the view. Escape should restore the dashboard.
2. Pin the shot. Change Physics to Cannon and confirm 234.7 yd. Return to Dimple, set lift and drag to zero and confirm 226.3 yd. Restore drag to 100% and confirm 148.1 yd. Compare with [the exported example](../examples/no-lift.csv).
3. Change club, spin axis, wind, gravity and surface. Check that Reset restores the default shot and keeps the pin. Unpin and check that the second path disappears.
4. Play at 2×, pause and scrub the timeline. Inspect the readout. Repeat at narrow screen widths and check that the controls stay within the viewport.
5. Open the standalone HTML without a server. Check metrics and playback. Neither build should need a network service to calculate a shot.


## Club impact checks

1. Load `#impact` directly. The 7 iron example starts with club speed 92.2 mph, dynamic loft 24.9°, attack −5.4°, face 0.2° right and club path 1.4° left. Check 1.6° open to path, 30.3° spin loft, 122.5 mph ball speed and 4,948 rpm.
2. Pin it and drag to 20 mm toe. Check the two markers, 186.0 yd carry and the [export](../examples/strike.csv). Move up 1 mm with the keyboard, recenter with Home and tap below center on the heel side. Recenter and change all five delivery inputs. Check the angle signs and the two paths in Top. Play, pause, return to Impact and expand.
3. Change wind and engine, then alternate between Ball launch and Club impact. Check that delivery and manual launch settings persist independently, conditions are shared, and both kinds of shots can be pinned.
4. Try the driver with face set to 20°. The unsupported spin axis should leave the delivery diagrams editable and disable playback and export. Reset should restore a valid launch with the pin intact.
5. Repeat at phone width. Tap the face, check the summary and use View impact. Open the standalone file with networking disabled and verify launch, pinning and playback.
