# Experimental turf

In the synthetic wedge example both balls land at **48.70 yd**. The pinned ball finishes at **48.89 yd**. The experimental ball hops backward and stops at **47.98 yd**. This deliberately steep launch (70 mph, 62°, 13,000 rpm) illustrates a direction change. It does not estimate how often a real wedge spins back.

After `npm ci`, run `node --test test/ground.test.js` or inspect the contacts directly in Node 24.

```sh
node --input-type=module <<'JS'
import { groundTests } from './packages/physics/ground.js'
const [{ current, pinned }] = groundTests()
console.log(current.carry, pinned.total, current.total)
console.table(current.ground.contacts.map(({ t, velocity, absorbedJ }) =>
  ({ t, forward: velocity[0], up: velocity[2], absorbedJ })))
JS
```

## What changes at landing

[groundShot(input, flight)](../packages/physics/ground.js) keeps the supplied flight, including its weather, through first contact. Omit the flight to use `simulate(input)`. With a supplied flight, only the surface is taken from the new input. Both flight engines work. Changing the surface preserves the landing point.

- Position samples over the final one or two steps estimate incoming velocity. A half-step gravity correction approximates the vertical velocity at impact. Spin follows the launch axis and exponential decay of the flight solver.
- The ball is a uniform sphere with moment of inertia `0.4 m r²`. A positive launch backspin points along negative Y for a straight shot. The velocity at the bottom of the ball is `(vx − r ωy, vy + r ωx)`. Friction opposes this signed slip. The same impulse affects translation and rotation. It is capped at the smaller of the Coulomb limit and the impulse needed to stop slip.
- Before friction, downward speed `d` becomes upward speed `d e / (1 + 0.03 d)`. Horizontal speed and angular velocity are scaled by `1 / (1 + k d)` to approximate turf deformation. The values of `e`, `k` and friction for fairway, green, rough and bunker are illustrative assumptions.
- Hops are ballistic on a flat surface. A hop under 1 mm transitions to sliding, then rolling under the standard model's speed-dependent resistance. Each impact reports velocities, angular velocities and energy before and after in joules. The remaining losses cover the suppressed hop, skid and final roll to rest. Portable replays store the path, profile and contact diagnostics. Expand the contact summary below Flight data to inspect each rebound.

## Comparison with measured first bounces

[Biber et al. (2023), Online Resource 2](https://link.springer.com/article/10.1007/s12283-023-00442-4) includes 693 impacts on a natural teeing area in Campaign B. We used the fairway preset as a proxy. Each calculation starts with measured incoming velocity and spin. The table compares raw first-contact outputs before either model decides whether to animate a hop.

| Quantity                                                                 | Measured |    Standard | Experimental |
| ------------------------------------------------------------------------ | -------: | ----------: | -----------: |
| Median upward speed (m/s)                                                |     4.58 |        0.84 |         4.74 |
| Mean magnitude of the velocity error in the forward–vertical plane (m/s) |        — |        4.74 |         2.87 |
| Mean absolute forward speed error (m/s)                                  |        — |        2.58 |         2.42 |
| Mean absolute vertical speed error (m/s)                                 |        — |        3.64 |         1.27 |
| Mean absolute outgoing spin error (rpm)                                  |        — | unavailable |          740 |
| Backward exits                                                           |       26 |           0 |           18 |

The experimental model caught 16 of the 26 backward exits and produced two false positives. Most of the improvement came from vertical motion. The paper also reports slip at lift-off where a rigid model can predict sticking. The remaining horizontal and spin errors matter. This comparison leaves subsequent hops, stopping distance and all four actual course surfaces unvalidated. No parameters were fitted to these rows.

### Reproduce the comparison

Extract `ESM_2/data_campaignB.csv` from the publisher's [supplement](https://static-content.springer.com/esm/art%3A10.1007%2Fs12283-023-00442-4/MediaObjects/12283_2023_442_MOESM2_ESM.zip) outside the repository. Replace the file path below. The columns use radii per second and radians per second with positive backspin. The standard formula is evaluated directly with signed spin from the measurement, before the rolling threshold.

```sh
node --input-type=module - /path/to/data_campaignB.csv <<'JS'
import { readFileSync } from 'node:fs'
import { ballRadius as r } from './src/physics.js'
import { rebound } from './packages/physics/ground.js'
const rows = readFileSync(process.argv[2], 'utf8').trim().split(/\r?\n/).map(line => {
  const [a,b,c,x,z,w] = line.split(',').map(Number)
  const u = a*r, d = -b*r
  const { velocity, omega } = rebound([u,0,-d], [0,-c,0])
  return {
    measured: [x*r,z*r,w],
    standard: [Math.min(u, 0.8*Math.max(0.07*u, u-0.42*d-0.28*c*r)), 0.06*d],
    experimental: [velocity[0],velocity[2],-omega[1]]
  }
})
for (const model of ['measured','standard','experimental']) {
  const pairs = rows.map(row => [row[model],row.measured])
  const errors = pairs.map(([p,q]) => p.map((v,i) => Math.abs(v-q[i])))
  const mean = fn => errors.reduce((sum,e) => sum+fn(e),0)/errors.length
  const up = pairs.map(([p]) => p[1]).sort((a,b) => a-b)
  const backward = pairs.filter(([p]) => p[0]<0)
  console.log(model, up[Math.floor(up.length/2)], mean(([x,z]) => Math.hypot(x,z)),
    mean(e => e[0]), mean(e => e[1]), model==='standard' ? null : mean(e => e[2]*30/Math.PI),
    backward.length, backward.filter(([,q]) => q[0]<0).length)
}
JS
```
