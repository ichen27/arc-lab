# Arc Lab

Move the strike on a clubface, change the delivery angles or edit ball launch directly and see where the ball lands. Pin one shot, change a single setting, then compare both paths and export the samples. Arc Lab runs locally in a browser and needs no camera, account or server-side calculation.

**[Download the standalone playground](https://github.com/ichen27/arc-lab/raw/refs/heads/main/examples/arc-lab.html)** · [How the physics works](docs/model.md) · [Comparison data](examples/no-lift.csv)

![A golfer at address before a 7 iron replay in Arc Lab](examples/studio.png)

[Shared Dimple engine](docs/tests.md#shared-dimple-engine) · Replay exported Physics Lab tests or configure swing, club, flight and turf experiments on the private server.

## Try it

Save [arc-lab.html](examples/arc-lab.html) with GitHub’s Download raw file button. Open the saved file in a modern browser. The script, typeface and graphics are included.

### Replay the same shot in Unity

[Dimple’s Unity range](docs/unity.md) is the only 3D player. With the Unity build installed, open **Unity** to see a shot. Saved comparisons open at the apex and **Play** starts from address. A private server with a [prediction model](docs/predictions.md) opens the interactive simulator by default. It accepts any supported launch or club delivery. The comparison shows three simulated paths and a separate landing estimate. A server with only a paired Dimple archive opens its first comparison. The portable HTML and servers without Unity offer Side, Top and impact analysis charts.

[View a seven iron at address](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/examples/range/unity/arc-address.png) · [Compare the two ball paths](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/examples/range/unity/arc-flight.png)

### Explore Dimple’s maps

With the [Dimple v6 web player](docs/unity.md#run-locally), open **Explore maps**. Switch locations using the map name in the upper left.

| Map | What to explore | Local link |
| --- | --- | --- |
| Pebble Beach | All 18 holes and the surrounding coast | [All 18](http://127.0.0.1:8962/#pebble/map) |
| Range | Five practice greens at 52, 102, 151, 226 and 307 yards | [Range map](http://127.0.0.1:8962/#range/map) |
| Closest to the Pin | Ten targets from 50 to 300 yards | [Target map](http://127.0.0.1:8962/#pins/map) |

Select **Map** or **All 18** and click a distance, hole number or any point on the terrain. Switch between **Tee**, **Aerial** and **Green**. Drag to look, scroll to fly, use WASD to move and Q/E to change height. Escape returns to the paused shot. Exploration leaves scoring and physics untouched.

**Aerial** centers the selected flag. Its label gives the modeled horizontal distance from the tee and the elevation change in feet. Pebble Beach also shows the [2026 blue scorecard](https://www.pebblebeach.com/content/uploads/PebbleBeach-Scorecard.pdf) in the header. Choose the ruler in the overhead view to [measure a layup](docs/unity.md#measure-distances) on any of the three maps.

[Seventh hole](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/examples/pebble/unity/arc-course.png) · [Course overview](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/examples/pebble/unity/arc-map.png)

### Inspect the 2019 finish

The [Unity v3 player](docs/unity.md) features a stylized 2019 Tiger Woods swing. Open `#wood-study`, `#iron-study`, `#wedge-study` or `#chip-study` and press Play. Full wedges share the iron action. **Sand wedge · Chip** selects the shorter stroke explicitly. The poses are illustrative. [Half-speed preview](examples/woods-swings.mp4) · [Sources and controls](docs/portrait.md).

### Save and revisit tests

Pin a shot, change one variable and choose **Save test**. Add a name and notes. **Tests → Saved** restores both paths and inputs, even after reloading. Use **Restore** to discard edits or save a separate copy. Open **Examples** for eight experiments, or **Strikes** to compare the distribution of 300,000 simulated contacts.

The portable app stores tests in the current browser. Use JSON to transfer them. Try importing [a seven-iron comparison](examples/opposite-curves.json). The [test library guide](docs/tests.md) explains Dimple imports, the optional single-owner server and how original paths stay separate from edits.

![The test library with synthetic comparisons](examples/tests.png)

### Watch a swing in 3D

On a Unity server, select **Club impact → Unity** or append `#studio` to the URL. Change delivery or wind, then press **Play shot**. The first 1.4 seconds show an illustrative swing. Impact is at zero. For a close look, choose **Orbit ball**, jump to **Impact**, step back a few times and play at 0.05×. Select **Follow shot** to fly downrange with the ball. The 3D view needs WebGL 2. The Side, Top and Impact views work independently.

| Control | Effect |
| --- | --- |
| Follow shot · Tee view · Face on · Down the line · Orbit ball | Follow the flight, stay on the tee, watch from the front or along the target line, or circle the ball |
| Drag · scroll or pinch · double-click | Orbit, zoom or reset the current camera |
| Free roam | Drag to look. Move with WASD, descend with Q, rise with E and hold Shift for speed. Use the pad on touchscreens. |
| Track ball | Keep the free camera aimed at the ball while moving. Drag to release the lock. |
| Setup · Top · Impact · Finish · Apex · Landing · Rest | Pause at an event. Use the step buttons to move 10 ms at a time. |
| Timeline · speed · Space | Scrub, play at 0.05× through 8×, or pause with the scene focused. Move the camera while paused. |
| Trail · Pin shot | Toggle the tracer and compare a previous path in blue against the current shot. |

The **Ball launch** inputs also work with 3D replay at `#studio-launch`. Setting an input returns the shot to the start. A custom launch uses a generic swing because several different deliveries could produce the same launch. The trajectory in every view comes from the same solver samples.

![Following the 7 iron at the apex of the shot](examples/chase.png)

### Explore club impact

Choose **Club impact** or append `#impact` to the app URL. Pin the 7 iron example. Drag the strike point toward the toe or use the arrow keys in 1 mm steps. Home recenters it. Try a 20 mm toe strike and compare the lime marker with the original blue one. Estimated carry changes from 191.7 to 186.0 yards. The inputs match except for the strike location.

![Comparing a 20 mm toe strike with a centered 7 iron in the two delivery diagrams](examples/strike.png)

Recenter, then set face angle to +2° and club path to +5°. The face points right of target and sits 3° closed to the path. Switch to **Top** to compare the two trajectories. Return to **Impact** to change attack angle or dynamic loft. The diagrams show delivery and calculated launch. The spin, ball speed and distances are model estimates. Arc Lab has no sensors.

### Experiment with ball flight

Select **Ball launch** and Reset. The two modes share wind, surface, physics and the pinned shot. Each keeps its own inputs until reset.

1. **Compare engines.** Pin the default driver. Under Physics change Dimple to Cannon. With identical aerodynamic forces the example carries 235.5 and 234.7 yards respectively.
2. **Remove lift.** Switch back to Dimple, set lift strength to 0% and select Side. The example now carries 148.1 yards. Turning off drag as well produces a gravity-only airborne path.
3. **Bend a shot.** Reset, select Top and change spin axis to +15°. Compare with −15°. Launch direction changes the starting line. Spin axis changes the direction of lift.
4. **Compare surfaces.** Pin a fairway shot and change Conditions to Bunker. Check the total distance after the bounce and roll.

![Pinned baseline in blue and the same shot without lift in green](examples/no-lift.png)

**Play shot** animates the current shot. Use the timeline to scrub, the speed menu for slow motion, and Space to play or pause when the range has focus. In Unity, drag to orbit, scroll to zoom and use Reset camera to return to Follow. The reference stays pinned until you unpin it. Export CSV saves all displayed paths. Reloading clears unsaved changes.

## Run from source

Use Node.js 24, npm and a current browser. The first install fetches packages from npm.

```sh
git clone https://github.com/ichen27/arc-lab.git
cd arc-lab
npm ci
npm run build
npm start
```

Open [the local app](http://127.0.0.1:8962). The server reads built files at startup. Rebuild and restart after edits. For static hosting, serve the contents of `dist/`. To produce the portable file, run `npm run offline`.

## Status and limits

The playground simulates one regulation ball over level ground using public example coefficients. The club presets are illustrative. The standard ground response approximates one bounce and roll. Try [atmosphere and wind shear](docs/weather.md) in Conditions and [experimental turf](docs/ground.md) in Physics for repeated impacts, spin and skid. High winds and extreme force settings are experiments. Agreement between solvers does not verify real landing accuracy. See the [model and input conventions](docs/model.md) and [validation notes](docs/validation.md).

## Files

| Artifact | Contents |
| --- | --- |
| [Standalone HTML](examples/arc-lab.html) | One-file offline app with dependency notices |
| [Desktop](examples/arc-lab.png) and [phone](examples/phone.png) | Browser screenshots of the default shot |
| [3D setup](examples/studio.png), [flight](examples/chase.png) and [mobile free roam](examples/roam.png) | Camera and timeline examples for the 7 iron |
| [2019 sculpture](examples/woods-2019.glb) · [Unity preview](examples/woods-2019.png) · [source](src/portrait/) | Static model, unrigged, dimensions in metres |
| [Mid-iron example](examples/mid-iron.png) | 2019 player at the top of the swing |
| [Impact desktop](examples/impact.png) and [phone](examples/impact-mobile.png) | 7 iron example with side and overhead views |
| [Strike comparison](examples/strike.png) and [CSV](examples/strike.csv) | 20 mm toe impact and the centered baseline with both delivery inputs and paths |
| [No lift](examples/no-lift.png) and [CSV](examples/no-lift.csv) | Comparison and full time series exported from the app |
| [Strike maps](examples/coverage.png) and [data](examples/strike-coverage.json) | Joint sampling comparisons across nine clubs |
| [Turf study](examples/ground.png) | Backspin, repeated contacts and energy diagnostics |
| [Reference fixtures](test/reference.json) | Five synthetic launches and expected outputs in SI |
| [Source](src/) | Impact and flight equations, controls, diagrams, 3D projection and export |

## Checks and contributions

Run `bash ci/run.sh` for a clean install, build, tests and formatting checks. Run `npm test` after a build for a faster pass. See [browser checks](docs/validation.md) for the expected user flow.

Open an issue with your browser version, launch parameters, expected result and a synthetic example. Keep individual recordings and private calibration files out of issues and pull requests. Include tests for changed behavior and update affected examples.

## Credits and license

Project code is [MIT licensed](LICENSE). Arc Lab implements the public [SwingScope flight model](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/docs/RESEARCH.md#flight-model) and compares it with [cannon-es](https://github.com/pmndrs/cannon-es). Unity renders the 3D replay. [Three.js](https://github.com/mrdoob/three.js) supplies camera math, procedural poses and the static model exporter. The app uses [Lucide](https://lucide.dev) icons and [Inter](https://rsms.me/inter/). See [third-party notices](NOTICE.txt).
