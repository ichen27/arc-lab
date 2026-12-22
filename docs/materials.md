# Shared material physics

Fresh manual shots use **Arc Lab · Materials**. Open **Club impact → Physics → Compare materials** or append `#materials` to the app URL. Select a screen, pad, concrete wall or open space. The two paths use the same club delivery. Starting in Ball launch instead holds all five launch values fixed and skips the club. The inspector leaves the editor replay and pinned shot intact. Both views use the same air settings and surface. The barrier is an infinite plane in the inspector only.

![Illustrative 7 iron shot into a screen](../examples/materials.png)

## One source of motion

The browser imports [the engine](../packages/physics/engine.js) directly. Dimple's review bridge loads a pinned copy from a trusted checkout of this same package. It sends scene geometry and club delivery, then records the result in OpenUSD. The stage includes descriptive material metadata. Moving an object after recording requires another solve. No second solver should apply forces to the recorded sphere.

The module has no browser, GPU or npm dependencies. Run this example from the repository root with Node 24.

```sh
node --input-type=module <<'JS'
import {createShot, simulateShot} from './packages/physics/engine.js'
const delivery = {club:'7 Iron', clubSpeed:81, path:0, attack:-4,
  face:0, dynamicLoft:25, side:0, height:0}
const barrier = {normal:[-1,0,0], point:[3,0,0], material:'screen'}
const input = {delivery, ball:'golf', surface:'mat', barrier, fps:240}
const replay = simulateShot(input)
console.log(replay.launch, replay.events[1], replay.summary)
const live = createShot(input)
live.step()
live.setBarrier({...barrier, point:[2,0,0]})
while (!live.done) live.step()
console.log(live.events[1].time)
JS
```

Each step advances 1/480 simulated second. A host may choose a different display rate. Recording subsamples the same steps and includes a separate contact log for subframe keys. The last position holds after rest. Changing a barrier between steps is supported while the ball is clear of it. A moving wall's work and arbitrary scene meshes are outside this interface.

## Inputs, assumptions and checks

* Delivery accepts mph, degrees and strike offsets in mm, positive toward the toe and up. A direct launch accepts mph, degrees and rpm. Internal vectors use metres, seconds and radians in forward, right, up order. An incoming wall normal points toward the ball. The origin is the initial ball center.
* [Equipment](../packages/physics/equipment.js) supplies head mass and off-center effective mass. The head recoils against the ball. The swing animation is fixed. Toe and heel offsets of equal magnitude currently reduce effective mass equally. Club twist, face curvature, shaft work and gear effect need separate evidence.
* [Contact](../packages/physics/contact.js) combines both materials' effective compliance, speed-dependent restitution and friction. A distributed contact patch dissipates tangential motion on compliant targets. Point slip drives a friction-limited impulse and changes spin. The energy log includes head recoil for the club. This is an instantaneous approximation. It does not resolve the time history of compression, dimple deformation, net tension or damage.
* [Air](../packages/physics/air.js) uses relative wind, frontal area over mass, air density, speed, spin ratio and spin direction. Change the weather or supply density directly. The decay rate scales with density. Mass alone cannot determine drag and lift. The 45.93 g, 42.67 mm example and 7 g, 42.6 mm practice ball use different illustrative response curves. Custom balls can supply the same fields as `balls.golf`.
* Bounces retain velocity and spin. Hops below 0.1 mm become supported motion. Ground resistance and contact slip control skid and roll. The editor is level. A venue can supply a [longitudinal section](../packages/physics/terrain.js) of forward distance and supported center height. There is no cross slope. The adapter must stop playback where measured geometry ends.
* [Tests](../test/material-engine.test.js) compare stepped motion with recorded positions, an analytic high-speed wall interception, changed surfaces and uphill landing. [Editor checks](../test/material-editor.test.js) cover all club presets and saved contacts. Run `npm test` after the build.

## What would validate it

For launch, withhold every ball outcome and supply only the measured club delivery and strike. For flight, use the measured launch and score first landing separately. Never call a normalized monitor carry a surveyed landing. For contact, measure incoming and outgoing velocity, spin, angle and time for each ball and surface, across speeds and tensions. Hold out complete sessions and report misses. Neither a matching export nor an energy check establishes agreement with real materials.

The legacy Dimple and Cannon controls preserve numerical comparisons and older saved tests. Private calibrated prediction studies retain their original assumptions. They are deprecated for new material work. The browser experiment and the USD review layers are ineligible for Dimple model training or evaluation.
