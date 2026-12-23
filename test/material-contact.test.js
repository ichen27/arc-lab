import test from 'node:test'
import assert from 'node:assert/strict'
import { collide, groundStep, materials } from '../packages/physics/contact.js'
import { ballMass, ballRadius } from '../packages/physics/equipment.js'

const ball = {
  massKg: ballMass,
  radiusM: ballRadius,
  inertiaFactor: 0.4,
  material: materials.cover,
}
const zero = [0, 0, 0]
const moving = (velocity, omega = zero) => ({ position: [1, 2, 3], time: 4, velocity, omega })
const wall = { normal: [-1, 0, 0], material: materials.concrete }
const ground = { normal: [0, 0, 1], material: materials.wood }
function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-9, a + ' != ' + b)
}

test('Head-on rebound depends on both bodies and impact speed', () => {
  function rebound(speed, surface, material = ball.material) {
    const result = collide({ ...ball, material }, moving([speed, 0, 0]), {
      ...wall,
      material: surface,
    })
    close(result.state.velocity[0], -speed * result.restitution)
    close(result.lossJ, 0.5 * ballMass * speed ** 2 * (1 - result.restitution ** 2))
    return result.restitution
  }
  const hard = rebound(20, materials.concrete)
  assert.ok(hard > rebound(60, materials.concrete))
  assert.ok(hard > rebound(20, materials.wood))
  assert.ok(hard > rebound(20, materials.concrete, materials.foam))
  assert.ok(hard > rebound(20, { ...materials.concrete, stiffnessNPerM: 1e4 }))
  const elastic = { ...materials.cover, restitution: 1, ratePerMps: 0 }
  close(rebound(50, elastic, elastic), 1)
})

test('Moving club conserves pair momentum and reports recoil and net energy loss', () => {
  const face = {
    normal: [1, 0, 0],
    velocity: [35, 2, -4],
    massKg: 0.266,
    material: materials.steel,
  }
  const result = collide(ball, moving(zero), face)
  const { state, targetVelocity, beforeJ, afterJ, lossJ, restitution } = result
  for (let i = 0; i < 3; i++) {
    close(ballMass * state.velocity[i], face.massKg * (face.velocity[i] - targetVelocity[i]))
    close(result.impulse[i], ballMass * state.velocity[i])
  }
  close(state.velocity[0] - targetVelocity[0], restitution * 35)
  close(beforeJ, 0.5 * face.massKg * Math.hypot(...face.velocity) ** 2)
  close(
    afterJ,
    0.5 *
      (face.massKg * Math.hypot(...targetVelocity) ** 2 +
        ballMass *
          (Math.hypot(...state.velocity) ** 2 +
            ball.inertiaFactor * (ballRadius * Math.hypot(...state.omega)) ** 2)),
  )
  assert.ok(lossJ > 0)
  close(lossJ, beforeJ - afterJ)
  assert.ok(state.omega[1] < 0 && state.omega[2] < 0)
})

test('Friction limits sliding, sticks at zero slip and responds to pre-impact rotation', () => {
  const impact = (vx, wy) => collide(ball, moving([vx, 0, -10], [0, wy, 0]), ground)
  const { impulse } = impact(80, 0)
  close(-impulse[0], impulse[2] * Math.sqrt(ground.material.friction * ball.material.friction))
  const { state } = impact(2, 0)
  close(state.velocity[0], state.omega[1] * ballRadius)
  close(impact(2, 2 / ballRadius).impulse[0], 0)
  assert.ok(impact(2, 4 / ballRadius).impulse[0] > 0)
})

test('Lossy surfaces also dissipate tangential motion and spin in a distributed patch', () => {
  const incoming = moving([30, -8, 16], [70, -300, 50])
  const original = structuredClone(incoming)
  for (const material of [materials.pad, materials.screen, materials.fairway]) {
    const result = collide(ball, incoming, { ...wall, material })
    const rigidPatch = collide(ball, incoming, {
      ...wall,
      material: { ...material, shearLossPerMps: 0 },
    })
    assert.ok(result.lossJ > rigidPatch.lossJ)
    assert.ok(Math.abs(result.state.omega[0]) < 70)
    assert.ok(result.shearImpulse[2] < 0)
    close(result.shearImpulse[0], 0)
    for (let i = 0; i < 3; i++)
      close(result.impulse[i], ballMass * (result.state.velocity[i] - incoming.velocity[i]))
    assert.deepEqual(incoming, original)
  }
})

test('Surface and spin sweep always gives a passive rebound', () => {
  for (const material of Object.values(materials)) {
    for (const speed of [0.05, 3, 90]) {
      for (const spin of [-2000, 0, 2000]) {
        const result = collide(ball, moving([speed, 5, 1], [90, spin, 0]), { ...wall, material })
        assert.ok(result.state.velocity[0] < 0)
        assert.ok(result.afterJ <= result.beforeJ)
        assert.ok(result.lossJ >= 0)
      }
    }
  }
})

test('Splitting at skid, roll and stop is independent of step size', () => {
  const initial = moving([4, -2, 0], [30, -150, -50])
  const advance = (state, dt) => groundStep(ball, state, materials.fairway, 9.81, dt)
  const rolling = advance(initial, 1)
  close(rolling.velocity[0], ballRadius * rolling.omega[1])
  close(rolling.velocity[1], -ballRadius * rolling.omega[0])
  let fine = initial
  for (let i = 0; i < 500; i++) fine = advance(fine, 0.02)
  const coarse = advance(initial, 10)
  for (let i = 0; i < 3; i++) close(coarse.position[i], fine.position[i])
  close(fine.time, 14)
  close(fine.position[2], initial.position[2])
  close(Math.hypot(...fine.velocity, ...fine.omega), 0)
  const rough = groundStep(ball, initial, materials.rough, 9.81, 10)
  assert.ok(rough.position[0] < fine.position[0])
})

test('Pure spin can start translational motion and zero friction preserves sliding', () => {
  const initial = moving(zero, [0, -300, 0])
  const after = groundStep(ball, initial, materials.mat, 9.81, 0.1)
  assert.ok(after.velocity[0] < 0 && after.omega[1] > -300)
  const slide = groundStep(ball, moving([6, 0, 0]), { ...materials.mat, friction: 0 }, 9.81, 1)
  close(slide.position[0], 7)
  assert.deepEqual(slide.velocity, [6, 0, 0])
})

test('Invalid ball, surface, normal, separating, and unsupported states fail closed', () => {
  const incoming = moving([2, 1, 0])
  for (const field of ['massKg', 'inertiaFactor', 'radiusM'])
    assert.throws(() => collide({ ...ball, [field]: 0 }, incoming, wall), RangeError)
  for (const overrides of [
    { restitution: 1.1 },
    { stiffnessNPerM: 0 },
    { friction: -1 },
    { ratePerMps: NaN },
  ])
    assert.throws(
      () => collide(ball, incoming, { ...wall, material: { ...wall.material, ...overrides } }),
      RangeError,
    )
  for (const overrides of [
    { normal: [1, 0, 0] },
    { normal: [-2, 0, 0] },
    { velocity: [1, 0, 0] },
    { massKg: -1 },
    { grip: 2 },
  ])
    assert.throws(() => collide(ball, incoming, { ...wall, ...overrides }), RangeError)
  assert.throws(() => groundStep(ball, moving([0, 0, 1]), materials.mat, 9.81, 1), RangeError)
})
