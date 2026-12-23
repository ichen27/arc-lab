# Arc Lab

Arc Lab is a browser-based golf physics lab and replay viewer for [Dimple](https://github.com/ichen27/golf-launch-monitor-ios). Move a strike across the clubface, change the wind or compare the same swing with two different balls. Pin the original shot to see where the paths diverge and how much of the difference comes after the first bounce.

**[Download the standalone app](https://github.com/ichen27/arc-lab/raw/refs/heads/main/examples/arc-lab.html)** · [Import a Dimple shot](#replay-a-dimple-export) · [Omniverse videos](#from-arc-lab-physics-to-omniverse) · [Set up Unity](docs/unity.md#run-locally) · [Physics model](docs/model.md) · [Validation](docs/validation.md)

![Centered and 20 mm toe strikes on the same seven-iron delivery](examples/strike.png)

## Try it

Save [arc-lab.html](examples/arc-lab.html) with GitHub’s **Download raw file** button and open it locally. The file includes its scripts, graphics and typeface. No camera, account or network connection is needed to run the simulation.

Open **Club impact → Physics → Compare materials** to try a golf ball and a foam ball against a screen, padded wall or concrete, or compare their carry in open space. [Shared engine, examples and limitations](docs/materials.md). [Golf studies](docs/materials.md#golf-studies) isolate clubhead recoil, aerodynamic drag and the first bounce with independent property inputs.

1. Choose **Club impact** and pin the centered **7 Iron · Example**. The simulated carry is **189.3 yd**.
2. Drag the strike **20 mm toward the toe**. For an exact offset, focus the clubface, press Home, then press the left arrow 20 times. All other inputs stay fixed.
3. Carry drops to **183.9 yd** in this model. Switch to **Top** to compare the curves. **Save test** preserves both paths. [Download the comparison CSV](examples/strike.csv).

| Setup | What you can do |
| --- | --- |
| [Standalone HTML](examples/arc-lab.html) or [local server](#run-from-source) | Edit club delivery or launch, compare Side and Top views, test weather and turf, save shots locally, import JSON and export CSV. |
| [Local server with Dimple’s Unity v6 player](docs/unity.md#run-locally) | Scrub a 3D swing from address to rest, follow multiple paths and explore three maps. The downloadable player is separate from the HTML. |
| [Optional private server](docs/tests.md#optional-private-server) | Browse a personal archive. With the corresponding models and engine bundle, edit [Physics Lab](docs/tests.md#shared-dimple-engine) experiments or generate [predictions](docs/predictions.md). Personal shots and fitted models stay outside this repository. |

## Replay a Dimple export

Download [a synthetic Dimple range shot](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/examples/arc-lab/range-replay.json). Choose **Tests → Import JSON** and select `range-replay.json`. Look for **Range · #1**. The saved path carries **100.4 yd** and finishes at **103.7 yd**. [Reproduce the export](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/docs/ARC-LAB.md#try-a-synthetic-saved-shot) or use **Export test** in [Dimple’s Physics Lab](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/docs/ENGINE.md) to bring in a different shot.

Arc Lab replays the supplied samples, including first landing and rollout. Save a copy before changing the inputs if you want to compare versions. The [test library](docs/tests.md#import-dimple-results) also accepts paired offline replays. Use the colors below when the export includes all three paths.

| Paired comparison | What it shows |
| --- | --- |
| Blue | Dimple’s offline launch and spin estimates through the flight model |
| Green | The same speed and launch angles with TrackMan spin rate and axis |
| Dashed orange | All five TrackMan launch inputs through the same flight model |
| Diamond | TrackMan’s reported virtual landing |

Compare blue with green to isolate sensitivity to spin. Compare orange with the diamond to see how the two flight models differ given the same launch. The three curves are simulations. The diamond is a virtual reference. In [prediction mode](docs/predictions.md) a model estimates the comparison values and landing instead. Neither comparison establishes live camera accuracy.

## From Arc Lab physics to Omniverse

**Dimple accepts synthetic training and evaluation data only from the verified [`coupled-7i-1` release](https://github.com/ichen27/golf-launch-monitor-ios/blob/6b629f6c67232c9412e68c06588a5b59f4fe233b/docs/OMNI-FULL-SCENE.md) and its approved derivatives.** The release covers the fairway, driving range, practice room and simulator bay. Check the complete scene and motion package before rendering. The same golfer and venue names appear in older exports.

In the [seven-iron experiment](https://github.com/ichen27/golf-launch-monitor-ios/blob/5fb5d89f0a9a9aff82860af0f0e63f1c5f829090/docs/FAIRWAY-DIVOT.md), a moving clubface supplies the impact inputs. The solver computes launch, spin and flight, then follows first bounce, skid and roll. Omniverse RTX renders the positions saved in OpenUSD. The indoor pad and screen use assumed energy losses and friction. See [what the physics checks establish](docs/validation.md#physics-checks).

### Deprecated Omniverse examples

The gravity-only venues, procedural pilot, impact-only scenes and all earlier camera studies are archived for visual comparison. Keep these clips, review overlays and held frames out of model training and evaluation.

**Deprecated · Impact and full-swing reviews.** The first video plays a driver strike, seven-iron strike and whiff in two simulated cameras. Dimple is on the left and RTX on the right. The colored masks show the visible parts of the ball, clubhead and shaft.

[![Dimple and Omniverse comparison in slow motion, including a driver whiff](https://raw.githubusercontent.com/ichen27/golf-launch-monitor-ios/main/examples/omniverse/rtx-review.gif)](https://raw.githubusercontent.com/ichen27/golf-launch-monitor-ios/main/examples/omniverse/rtx-review.mp4)

[Watch the impact comparison · 12 s](https://raw.githubusercontent.com/ichen27/golf-launch-monitor-ios/main/examples/omniverse/rtx-review.mp4) · [Full-swing RTX review · 18 s](https://raw.githubusercontent.com/ichen27/golf-launch-monitor-ios/main/examples/omniverse/rtx/review.mp4)

**Deprecated · Impact-only detector study.** A pitching wedge passes a ball, then hits another. Follow the yellow ball across Behind, Trail and Lead, left to right.

[![Two synchronized attempts seen by three simulated training cameras](https://raw.githubusercontent.com/ichen27/golf-launch-monitor-ios/main/examples/omniverse/training/address.gif)](https://raw.githubusercontent.com/ichen27/golf-launch-monitor-ios/main/examples/omniverse/training/address.mp4)

[Watch both attempts · 14 s](https://raw.githubusercontent.com/ichen27/golf-launch-monitor-ios/main/examples/omniverse/training/address.mp4) · [See the same attempts with extra obstruction](https://raw.githubusercontent.com/ichen27/golf-launch-monitor-ios/main/examples/omniverse/training/cover.mp4) · [Dimple’s gallery, training results and credits](https://github.com/ichen27/golf-launch-monitor-ios/tree/main/examples/omniverse)

The experimental detector trained on synthetic image sequences. It struggled on saved phone video. Its predictions have no role in Arc Lab’s trajectories or the iPhone app’s scoring.

## Unity replay and maps

With the [Unity player installed](docs/unity.md), select **Unity**. Saved comparisons open at the apex. Press **Play** to start from address. Jump to **Landing** to compare first contact, then **Rest** to include roll. Changing cameras leaves the saved trajectories intact.

![A golfer at address before a seven-iron replay in Unity](examples/studio.png)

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

### Compare full swings and chips

The [animated golfer](docs/portrait.md) introduced in Unity player v3 uses hand-authored poses inspired by Tiger Woods in 2019. Open `#wood-study`, `#iron-study`, `#wedge-study` or `#chip-study` and press Play. Full wedges share the iron action. **Sand wedge · Chip** selects the shorter stroke explicitly. The animation illustrates timing and does not reconstruct the golfer who hit an imported shot. [Half-speed preview](examples/woods-swings.mp4) · [Sources and controls](docs/portrait.md).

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

## Save and revisit tests

Pin a shot, change one variable and choose **Save test**. Add a name and notes. **Tests → Saved** restores both paths and inputs, even after reloading. Use **Restore** to discard edits or save a separate copy. Open **Examples** for eight experiments, or **Strikes** to compare the distribution of 300,000 simulated contacts.

The portable app stores tests in the current browser. Use JSON to transfer them. Try importing [a seven-iron comparison](examples/opposite-curves.json). The [test library guide](docs/tests.md) explains Dimple imports, the optional single-owner server and how original paths stay separate from edits.

![The test library with synthetic comparisons](examples/tests.png)

## Explore club impact

Choose **Club impact** or append `#impact` to the app URL. Recenter the strike, then set face angle to +2° and club path to +5°. The face points right of target and sits 3° closed to the path. Switch to **Top** to compare the two trajectories. Return to **Impact** to change attack angle or dynamic loft. The diagrams show delivery and calculated launch. The spin, ball speed and distances are model estimates. Arc Lab has no sensors.

## Experiment with ball flight

Select **Ball launch** and Reset. The two modes share wind, surface, physics and the pinned shot. Each keeps its own inputs until reset.

1. **Compare engines.** Pin the default driver. Under Physics select Dimple and then Cannon for a legacy benchmark. With identical aerodynamic forces those two presets carry 235.5 and 234.7 yards respectively.
2. **Remove lift.** Switch back to Dimple, set lift strength to 0% and select Side. The example now carries 148.1 yards. Turning off drag as well produces a gravity-only airborne path for checking the solver. Gravity-only scenes are [deprecated for Dimple models](#deprecated-omniverse-examples).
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

New shots use the shared material engine over level ground. The two legacy reference modes remain available for earlier comparisons. The editor uses illustrative coefficients. The [material API](docs/materials.md#optional-measured-properties-in-materials-v2) accepts measured head inertia and a separate golf flight calibration for controlled tests. The Unity map explorer shows terrain and elevation separately. Flying over a slope leaves the replay surface level. The standard ground response approximates one bounce and roll. Try [atmosphere and wind shear](docs/weather.md) in Conditions and [experimental turf](docs/ground.md) in Physics for repeated impacts, spin and skid. High winds and extreme force settings are experiments. Agreement between solvers does not verify real landing accuracy. See the [model and input conventions](docs/model.md) and [validation notes](docs/validation.md).

## Files

| Artifact | Contents |
| --- | --- |
| [Standalone HTML](examples/arc-lab.html) | One-file offline app with dependency notices |
| [Seven-iron JSON](examples/opposite-curves.json) | Two simulated shots that curve in opposite directions and land within two inches of each other |
| [Unity v6 player](https://github.com/ichen27/golf-launch-monitor-ios/releases/tag/arc-replay-v6) | WebGL replay and map assets for the local server |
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

Project code is [MIT licensed](LICENSE). Arc Lab implements the public [Dimple flight model (SwingScope)](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/docs/RESEARCH.md#flight-model) and compares it with [cannon-es](https://github.com/pmndrs/cannon-es). Unity renders the 3D replay. [Three.js](https://github.com/mrdoob/three.js) supplies camera math, procedural poses and the static model exporter. The app uses [Lucide](https://lucide.dev) icons and [Inter](https://rsms.me/inter/). See [third-party notices](NOTICE.txt).
