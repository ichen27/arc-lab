# How Arc Lab calculates a shot

A golf simulation needs both a description of the forces and a way to advance the ball under those forces. Arc Lab holds the first part constant when you change the engine.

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

Only the displayed ball and flag are exaggerated in the 3D view. The camera automatically fits the paths. The flag is a distance marker that moves with the scale. The decorative hills have no effect on collisions. Top preserves horizontal proportions. Side scales height independently. Pin a shot to compare both on the same axes.
