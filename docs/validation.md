# Validation

Run `bash ci/run.sh` on Node 24. The GitHub-hosted Linux job runs the same command for pull requests, pushes to main and manual dispatch. The job uses no deployment credentials or external review service.

## Physics checks

The test suite compares five fixed cases with [Dimple's public simulation](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/course/physics.js). The fixtures use an origin of [0, 0], zero aim, flat fairway and the public defaults. Convert wind bearing from degrees to radians for that source. The reference records use meters and seconds. A separate local comparison on 100 synthetic launches matched carry, peak, offline, total and hang time within 1e-7 in SI. Run `node scripts/compare.js PATH_TO_SWINGSCOPE` with a Git checkout containing b877b4e to repeat it.

The suite also checks both engines against the analytic gravity-only trajectory, mirrored spin and wind, landing and roll across presets, invalid inputs, timeline interpolation, comparison CSV, control IDs and server asset boundaries. These tests establish numerical consistency. They do not measure errors against physical landings.

## Browser checks

1. Open the production server and confirm the driver shows 235.5 yd carry. Check the 3D, Side and Top views. Drag to orbit, reset the camera and expand the view. Escape should restore the dashboard.
2. Pin the shot. Change Physics to Cannon and confirm 234.7 yd. Return to Dimple, set lift and drag to zero and confirm 226.3 yd. Restore drag to 100% and confirm 148.1 yd. Compare with [the exported example](../examples/no-lift.csv).
3. Change club, spin axis, wind, gravity and surface. Check that Reset restores the default shot and keeps the pin. Unpin and check that the second path disappears.
4. Play at 2×, pause and scrub the timeline. Inspect the readout. Repeat at narrow screen widths and check that the controls stay within the viewport.
5. Open the standalone HTML without a server. Check metrics and playback. Neither build should need a network service to calculate a shot.
