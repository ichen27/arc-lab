# How Arc Lab calculates a shot

New manual shots and material reviews use the [shared material engine](materials.md). Its contact, air and ground response differ from the older presets.

## Legacy benchmark equations

The rest of this page documents the Dimple and Cannon comparison settings. These are deprecated for new material work. Both use the same historical forces.

## Club impact

Ball launch accepts speed, elevation, direction, spin rate and spin axis directly. Club impact derives all five using the [right-handed Shot Lab model](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/course/range/impact.js). Both routes then feed the same flight simulation. Each club has an illustrative head mass and delivery preset. The two modes have independent presets, so switching modes does not convert one preset into the other.

- Side view shows dynamic loft (the upward angle of the face normal) and attack angle (upward club motion is positive). Top view shows face orientation and path relative to the target line. Right is positive. With the target pointing across the screen to the right, a rightward miss goes down the top view.
- Face to path equals face angle minus club path. Open is positive. Spin loft is the 3D angle between face normal and clubhead velocity. It can exceed the vertical angle drawn in the side view when face and path differ. The diagrams keep the angle scale uniform. Their club shapes and ball positions are illustrative.
- The strike map faces a right-handed club. Toe is on the left and positive in the export. High strikes are positive. The shared elliptical area extends 32 mm horizontally and 17 mm vertically from center, rounded to whole millimeters. It approximates a strike region across all clubs.

For dynamic loft L, attack A, face F and path P, the solver forms the unit face normal **n** and velocity direction **u** with the following equations. Angles enter trigonometric functions in radians.

```text
direction(yaw, pitch) = (cos(yaw) cos(pitch), sin(yaw) cos(pitch), sin(pitch))
n = direction(F, L)
u = direction(P, A)
spin loft = acos(n · u)
effective head mass = head mass / (1 + (toe_mm/50)² + (high_mm/38)²)
```

[The contact calculation](../src/impact.js) uses a normal restitution coefficient of 0.8. It scales the tangential impulse by 0.78 and caps its magnitude at 23% of the normal impulse. The combined impulse determines launch velocity. Smash factor is ball speed divided by club speed. The spin calculation uses the tangential impulse, a solid-sphere inertia approximation and two empirical adjustments. Each millimeter toward the toe subtracts 0.5° of axis tilt on a wood or 0.12° on an iron or wedge. Each millimeter high subtracts 35 rpm. These fixed adjustments omit detailed club geometry, face flex and ball construction. In particular, spin can differ substantially from real shots.

A calculated launch outside the [flight control bounds](../src/physics.js) shows guidance and disables flight and export until corrected. Direct launch supports spin tilt to ±90°. The club delivery model retains a ±45° limit. CSV includes atmospheric settings, profile and available spin diagnostics. Comparisons containing club impact append the delivery, signed offsets, face to path, spin loft and smash factor. The corresponding columns stay blank for a manual shot. Full precision is retained for the calculations and CSV.

## Optional experiments

Both solvers support [moist air and wind shear](weather.md) and [multi-contact turf](ground.md). Standard mode preserves the original parameters. Extremely shallow launches shorten only the first step to resolve a positive flight interval. [Saved tests](tests.md) can also preserve external paths without recomputing them.

## Two ways to step forward

- **Dimple** computes the acceleration, predicts velocity halfway through a 10 ms step, then uses that midpoint to advance position and velocity.
- **Cannon** creates a dynamic body of the same mass in a cannon-es world. On each 10 ms step it applies the aerodynamic force to that body. The world supplies gravity. Linear damping is zero to avoid counting drag twice. The stepper updates velocity before position.

Both detect first contact by interpolating across the ground plane. Both use the same golf-specific ground response. This isolates the airborne integrators. The comparison does not exercise Cannon collision handling or Unity PhysX.

## Inputs and forces

Launch speed is ball speed in mph. Launch angle is degrees above level. Positive direction starts right and positive spin axis curves right. Wind bearing is the direction air travels relative to the target. A positive 90° wind moves the ball right. Angular inputs use degrees in the UI and CSV. Internally distance is in meters and time in seconds.

The reference equations and public defaults come from [SwingScope research](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/docs/RESEARCH.md#flight-model) and [its course simulation](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/course/physics.js#L116-L226). Launch presets and ground parameters come from [the same revision](https://github.com/ichen27/golf-launch-monitor-ios/blob/b877b4e/course/physics.js#L82-L114). The app does not load private fitted coefficients.

For air-relative velocity **v** and speed U, radius R = 0.021335 m, mass m = 0.04593 kg, air density ρ = 1.184 kg/m³ and spin axis unit vector **s**, the default coefficients are

```text
ω(t) = rpm × π/30 × exp(−0.04 t)
S    = min(0.6, ω(t) R/U)
Cd   = 0.21 + 0.18 S + 0.10 / (1 + (U/28)^6)
Cl   = 1.6 S / (1 + 3 S)
a    = gravity + ρ π R² U / (2m) × [Cl (s × v) − Cd v]
```

Lift and drag controls multiply Cl and Cd. The decay control changes the exponential rate in percent per second. The axis stays fixed. When both forces are zero, airborne motion depends only on launch velocity and gravity. The model stops an unresolved flight after 90 seconds.

## Landing and playback

On first contact, the [surface preset](../src/physics.js) scales upward and horizontal rebound speed. The first hop accounts for downward speed and surviving backspin. A weak hop goes straight to roll. The second contact removes vertical motion. Rolling slows in 20 ms steps using surface resistance and a speed-squared term. This model does not simulate backspin pulling a ball backward or different soil moisture. The nominal rebound gravity rounds to two decimals, matching the reference at Earth gravity.

Carry and total measure straight-line ground distance from the tee to first landing and rest, respectively. Offline is signed displacement at first landing. Hang time excludes the roll. The timeline includes it. The CSV stores those phases at simulation resolution, with height relative to the initial center of the ball. First-contact speed uses the crossing step's outgoing integration velocity before the bounce response.

The Range overview enlarges the displayed ball and flag. The camera automatically fits the paths. The flag is a distance marker that moves with the scale. The decorative hills have no effect on collisions. Top preserves horizontal proportions. Side scales height independently. Pin a shot to compare both on the same axes.


## 3D replay

[Motion](../src/replay/motion.js) samples the existing result at shot time. The solver uses forward, right and up. The scene uses forward, up and right. It adds a 21.335 mm radius to the vertical coordinate so the ball rests on the ground. A screen-space ring helps locate the small white sphere at a distance. The flagsticks, trees, greens and sand are visual landmarks. Ball flight, bounce and roll use the selected uniform surface and wind profile. The course has no obstacle collisions.

The presentation clock starts at −1.4 s. The ball stays still until impact at 0 s. The golfer uses a keyframed grip, club rotation, shoulder and hip turn, weight transfer and follow-through. In Club impact, the clubface center at zero is one ball radius back along the delivered normal, adjusted for the strike offsets along the face. The club and grip receive a smooth position correction over ±18 ms whose derivative at zero matches the specified clubhead velocity. The resulting pose illustrates the inputs. It does not measure a human swing, solve body dynamics or drive a second club collision. With a manually supplied launch, the visual swing is only an example. Some poses can intersect the flat turf, particularly with extreme delivery settings.

[Camera controls](../src/replay/camera.js) run independently of the ball clock. Follow shot frames the golfer first, then blends into a trailing camera based on the prior 380 ms of flight. Free roam keeps its own position across timeline changes. Track ball updates its aim from the same sampled ball position. Seeking works during the backswing and after impact. The time step buttons move by 10 ms, while the timeline interpolates between samples. The CSV continues to describe the simulated ball from zero onward, with launch metadata and no synthetic human measurements.
