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
* [Equipment](../packages/physics/equipment.js) supplies head mass and off-center effective mass. The head recoils against the ball. The swing animation is fixed. With unknown inertia, the editor uses a symmetric effective mass adjustment. Supplying a measured head enables an experimental rotating contact in the same engine.
* [Contact](../packages/physics/contact.js) combines both materials' effective compliance, speed-dependent restitution and friction. A distributed contact patch dissipates tangential motion on compliant targets. Point slip drives a friction-limited impulse and changes spin. The energy log includes head recoil for the club. This is an instantaneous approximation. It does not resolve the time history of compression, dimple deformation, net tension or damage.
* [Air](../packages/physics/air.js) uses relative wind, frontal area over mass, air density, speed, spin ratio and spin direction. Change the weather or supply density directly. The decay rate scales with density. Mass alone cannot determine drag and lift. The 45.93 g, 42.67 mm example and 7 g, 42.6 mm practice ball use different illustrative response curves. Custom balls can supply the same fields as `balls.golf`.
* Bounces retain velocity and spin. Hops below 0.1 mm become supported motion. Ground resistance and contact slip control skid and roll. The editor is level. A venue can supply a [longitudinal section](../packages/physics/terrain.js) of forward distance and supported center height. There is no cross slope. The adapter must stop playback where measured geometry ends.
* [Tests](../test/material-engine.test.js) compare stepped motion with recorded positions, an analytic high-speed wall interception, changed surfaces and uphill landing. [Editor checks](../test/material-editor.test.js) cover all club presets and saved contacts. Run `npm test` after the build.

## Optional measured properties in materials v2

For a club delivery, pass a `head` object to `createShot` or `simulateShot`. For example, these are synthetic test values.

```js
const head = { massKg: 0.2, depthM: 0.03, centerToeM: 0, centerUpM: 0,
  inertiaKgM2: [0.0003, 0.00034, 0.00048] }
const hit = createShot({delivery, head}).events[0]
console.log(hit.targetOmega, hit.targetRotationJ, hit.lossJ)
```

The arm runs from the center of mass to the actual strike. Depth is the normal distance to the face. The other two center offsets are measured from the face origin, positive toward the toe and up. Supply moments about the center along the face normal, toe and up-face axes, assumed principal. The delivery velocity is at the head center and the normal is local to the strike. [TrackMan’s club definitions](https://www.trackman.com/blog/club-data-definitions) explain the distinction. Avoid applying a second curvature correction to the reported face angle.

The [impulse solve](../packages/physics/head.js) assumes zero incoming head rotation, no shaft work and a single contact. The same impulse generates opposite changes of momentum and torques on both bodies. Sliding uses a friction-limited fraction of the sticking impulse. For a near-elastic eccentric collision, the requested rebound may add energy. In that case the solver reduces restitution, recomputes the impulse, and records both `requestedRestitution` and `restitution`. The predicted twist is an instantaneous response. Measuring inertia, impact location and club motion is still necessary to validate it. The editor and the standard scene use the effective mass setting.

To test a different golf flight calibration, import `golfWithAero` from the same engine and pass `ball: golfWithAero(values)`. Use five required numeric fields with optional drag saturation and low-spin lift terms described below. The input limits are 0–1 for `dragBase` (strictly positive) and `dragSlow`, 0–2 for `dragSpin`, 0–8 for `liftSpin` and 0–20 for `liftLimit`. These are validation limits. Fit and test on separate sessions. A private offline copy may set the inspector's `data-golf-aero` to HTML-escaped JSON for a comparison switch. This affects only the golf column in that dialog. A file with these coefficients contains private data and must stay outside the repository.

The solver checks intervening terrain vertices between ticks. On straight grades it integrates constant acceleration over the tick and accounts for rolling inertia. Changing grades, speed-dependent drag, slip transitions, and simultaneous supported contacts remain numerical approximations. [Crossing and grade checks](../test/material-crossings.test.js) and [contact checks](../test/material-head.test.js) cover these boundaries.

## Golf studies

To isolate a stage, call `golfStudy(input, profile)` and pass the resulting options to the same `createShot` or `simulateShot` as above. Keep the golf ball, input delivery, weather, sample clock and geometry fixed between runs. All entries in this example are synthetic. They illustrate the interface and carry no accuracy claim.

```js
import {golfStudy, simulateShot} from './packages/physics/engine.js'
const input = {delivery:{club:'Driver',clubSpeed:100,path:0,attack:3,
  dynamicLoft:15,face:0,side:10,height:0},surface:'fairway'}
const profile = {
  impact: {wood: {depthM:0.03,centerToeM:0,centerUpM:0,
    inertiaKgM2:[0.0003,0.00034,0.00048],stiffnessNPerM:8e6}},
  aero: {dragBase:0.24,dragSpin:0.18,dragSlow:0.1,liftSpin:1.6,liftLimit:3,dragLimit:1},
  tee: {restitution:0.45,ratePerMps:0.03,rollLossPerMps:0.04,friction:0.4,
    tangentialRestitution:0.1,slipLossPerMps:0.01,pitchPerMps:0.01}
}
for (const config of [{impact:profile.impact},{aero:profile.aero},{tee:profile.tee},profile]){
  const shot = simulateShot(golfStudy(input,config))
  const first = shot.events.find(e => e.kind === 'ground')
  console.log(shot.launch,first.incoming,first.outgoing,first.omegaOut)
}
```

- **Impact** accepts `wood` (driver and fairway woods), `iron` (irons and wedges) or both. A club without a named or family entry keeps its effective mass response. Supply the geometry above and choose one normal contact law. With `stiffnessNPerM` the rebound combines both materials. With `normalResponse: {restitution: 0.88, ratePerMps: 0.003}` the two coefficients represent the pair directly. Normal restitution at approach speed u is `restitution / (1 + ratePerMps * u)`. The allowed ranges are 0–1 and 0–0.2 s/m respectively. Both laws retain rotational recoil, friction and the energy limit. A fit to launch results cannot identify face stiffness, mass distribution or shaft forces individually. The club preset supplies mass unless a named head overrides it. Impact settings require a delivery. Never use measured launch outcomes as impact inputs.
- **Air** keeps the five required settings. Optional `dragLimit` ranges from 0 through 6. At spin ratio s the spin drag term becomes `dragSpin * s / (1 + dragLimit * s)`. Zero keeps the linear curve. This allows the drag increment to level off while preserving zero spin drag at zero spin. Optional `liftLow` (0–6) and `liftScale` (0.005–0.05) must appear together. The additional lift coefficient is `liftLow * s * exp(-s / liftScale)`. It peaks at the specified spin ratio and vanishes at zero spin. Validate height, time, side and descent in addition to carry. Check low-spin and ordinary launches separately.
- **Tee** specifies a golf ball and turf pair. It replaces the contact response of the fairway control, leaving rolling resistance unchanged. It cannot be applied to other surface presets. The [contact calculation](../packages/physics/turf.js) tips the effective normal toward the incoming ball while the geometric normal continues to define the ground. The tilt tangent is `pitchPerMps * downwardSpeed * tangentialSpeed / speed`. Normal restitution at approach speed u is `restitution / (1 + (ratePerMps * u)²)`. Rolling and slipping components decay exponentially with their separate loss rates times u. The friction-limited impulse permits a bounded reversal of slip. Optional `shearPerMps2` (0–0.005 s²/m²) adds `shearPerMps2 * slipSpeed` to both loss rates before exponentiation. This adds dissipation when a sliding ball compresses the turf. At zero slip the extra loss vanishes. Other rate coefficients use seconds per metre. The returned `contactNormal` defines the frame for restitution. The logged `supportImpulse` removes any remaining motion into the geometric surface.
- **Evidence** for testing the last stage includes the filmed incoming and outgoing velocities and spin in [Biber et al. (2023), Online Resource 2](https://doi.org/10.1007/s12283-023-00442-4). Their natural tee and artificial turf require separate fits. This implementation uses its own dissipative contact law. A two-dimensional first-bounce test cannot validate lateral deflection, subsequent small hops, green speed, rough, sand or stopping distance. The same pair law continues during later hops as an extrapolation.

For a dated comparison, fit contact on earlier deliveries, hold out entire dates and test transfer between range and course separately. Account for missing deliveries, invalid strikes and any regression in speed or spin axis before adopting a fit. The normal response, low-spin lift and tee shear are optional research controls. Omitting them preserves prior profiles.

A private offline copy can supply a complete HTML-escaped profile in `data-golf-study` on the material dialog and optionally the previous calibration in `data-golf-aero`. Alternatively set `data-golf-baseline` to a complete earlier study. This takes precedence over the air-only baseline. Single-stage comparisons keep every unselected stage at its previous setting. A full comparison evaluates the proposed profile independently. Omitted settings revert to the engine defaults. Open `#materials` to compare golf against golf. **First bounce only** expands the segment from first contact through the next landing, with the horizontal origin at first contact. A ball that stays on the ground has no hop. Choose a configured club in Delivery to enable **Club impact only**. Fixed launch bypasses impact. The inspector keeps the editor and pinned samples unchanged. Keep files containing private coefficients outside the repository.

## What would validate it

For launch, withhold every ball outcome and supply only the measured club delivery and strike. For flight, use the measured launch and score first landing separately. Never call a normalized monitor carry a surveyed landing. For contact, measure incoming and outgoing velocity, spin, angle and time for each ball and surface, across speeds and tensions. Hold out complete sessions and report misses. Neither a matching export nor an energy check establishes agreement with real materials.

The legacy Dimple and Cannon controls preserve numerical comparisons and older saved tests. Private calibrated prediction studies retain their original assumptions. They are deprecated for new material work. The browser experiment and the USD review layers are ineligible for Dimple model training or evaluation.

### Optional strike calibration

A family with a direct `normalResponse` may add a `strike` object. Supply one or more complete groups. Missing groups retain the original solver behavior. Use the same coefficients for every strike in a group. These are empirical responses of the system, including measurement conventions. They do not identify the physical curvature, moment of inertia or friction of a particular club.

- `alignment` adjusts the effective normal and toe basis after validating the measured delivery. Add `faceDeg + faceDegPerMm * side` to face angle and `loftDeg + loftDegPerMm * height` to loft. Velocity and impact location stay fixed.
- `normalLoss` changes the zero-speed restitution before the normal approach rate law. Compute the deficit as preset dynamic loft plus `spinLoftOffsetDeg` minus the raw vertical difference between delivered loft and attack. Clamp to zero through `maxDeficitDeg`. Clamp height minus `highStartMm` to zero through `highSpanMm`. Subtract the reduction below and clamp restitution to `minRestitution` through one.
- `tangent` specifies signed tangential restitution on two local axes. Across the face use `toe`. Up the face use `up + upPerMm * height` clamped to −1 through +1. The desired post-contact slip on each axis is the negative coefficient times its incoming slip. Zero targets sticking. The coupled impulse still respects head recoil, the shared Coulomb limit and the energy check. A saturated contact can miss the requested slip.

```text
reduction = deficit * (lossPerDeg + high * highLossPerDegMm)
          + sideLossPerMm2 * side²
          + lossPerAttackDeg * (attack - attackReferenceDeg)
```

See [synthetic strike tests](../test/material-strike.test.js) for the exact shape and [coefficient bounds](../packages/physics/equipment.js) for accepted units and ranges. Assess launch and landing errors separately and withhold complete sessions when fitting. A low error on previously fitted strikes does not establish accuracy for new equipment or sensors.

### Equipment for a golf study

Use one profile per physical setup. The optional `impact.byClub` table uses exact supported club names. Each entry supplies a complete head with the same geometry and response fields as a family. Only a named head can set `massKg` and face `friction`. Omit those fields to retain the preset values. A named entry takes precedence over its family. Validation includes all unused entries.

The optional top-level `ballProperties` object specifies one ball for the entire simulation. Supply mass in kg, radius in metres, the dimensionless inertia factor I/(mr²), friction, effective stiffness in N/m, restitution and the rebound rate coefficient in s/m. In the browser comparison, All stages applies the proposed ball. Individual stage comparisons keep the control ball fixed. For an isolated contact test use a direct delivery and record the launch before evaluating flight.

The following synthetic example runs from the repository root. Its values illustrate the units and are unsuitable as specifications of a particular product.

```sh
node --input-type=module <<'JS'
import {createShot, golfStudy} from './packages/physics/engine.js'
const delivery = {club:'7 Iron',clubSpeed:80,dynamicLoft:23,face:2,path:0,attack:-4,side:8,height:2}
const head = {massKg:0.26,friction:0.13,depthM:0.005,centerToeM:0,centerUpM:0,
  inertiaKgM2:[0.0003,0.00015,0.00031],stiffnessNPerM:30000000}
const ballProperties = {massKg:0.0457,radiusM:0.0214,inertiaFactor:0.39,
  friction:0.40,stiffnessNPerM:1800000,restitution:0.89,ratePerMps:0.003}
const study = {ballProperties,impact:{byClub:{'7 Iron':head}}}
const shot = createShot(golfStudy({delivery},study))
console.log(shot.initial, shot.events[0].compressionEstimate)
JS
```

For a rotating head with specified stiffness the club event reports a normal compression estimate. The two compliant bodies carry the same force. The estimate equates incoming normal kinetic energy with elastic energy stored in the two springs, using the eccentric effective mass. It omits tangential coupling and loading losses. It neither measures deflection nor resolves a force history. A direct `normalResponse` replaces the stiffness calculation and omits this estimate. Changing balls with a direct pair calibration requires rechecking that calibration.

Two further bounded terms are available in `strike`. The optional `normalLoss.attackSpanDeg` limits the signed attack difference on either side of its reference. With `tangent`, a `slipSlope` group can change toe and upward slip response with vertical spin loft. Subtract `referenceDeg` from dynamic loft minus attack, limit the signed difference to ±`spanDeg`, and multiply by `toePerDeg` and `upPerDeg`. Add each result to the corresponding coefficient and clamp to [−1, 1] before solving the coupled impulse. The same friction and energy constraints apply.

See [equipment tests](../test/material-equipment.test.js) for precedence, validation, force balance and the comparison controls.
