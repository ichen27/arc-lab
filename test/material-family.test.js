import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createShot } from '../packages/physics/engine.js'
import { materials } from '../packages/physics/contact.js'
import { impactOptions, profiles } from '../packages/physics/equipment.js'
import { stock } from '../src/impact.js'

// Synthetic test properties. The calibrated profiles stay outside the repository.
const wood = {
  depthM: 0.03,
  centerToeM: 0.002,
  centerUpM: -0.003,
  inertiaKgM2: [3e-4, 3.4e-4, 4.8e-4],
  stiffnessNPerM: 9e6,
}
const iron = {
  ...wood,
  depthM: 0.006,
  inertiaKgM2: [2.6e-4, 1.1e-4, 2.2e-4],
  stiffnessNPerM: 3e7,
}

test('The golf family profile uses common geometry and leaves each club mass intact', () => {
  const families = { wood, iron }
  for (const club of Object.keys(profiles)) {
    const delivery = { ...stock(club), side: 12, height: -4 }
    const woods = ['Driver', '3 Wood', '5 Wood'].includes(club)
    const { stiffnessNPerM, ...head } = woods ? wood : iron
    const options = impactOptions(delivery, families, materials)
    assert.deepEqual(options.head, head)
    assert.deepEqual(options.faceMaterial, {
      ...(woods ? materials.titanium : materials.steel),
      stiffnessNPerM,
    })
    const shot = createShot({ delivery, ...options })
    assert.equal(shot.properties.club.massKg, profiles[club][0])
    assert.ok(shot.events[0].targetRotationJ > 0)
    assert.notEqual(options.head.inertiaKgM2, head.inertiaKgM2)
  }
})

test('A missing family retains the exact standard impact, including the wedge family', () => {
  for (const [club, families] of [
    ['7 Iron', { wood }],
    ['Sand wedge', { wood }],
    ['3 Wood', { iron }],
    ['Driver', undefined],
  ]) {
    const delivery = { ...stock(club), side: -10 }
    const options = impactOptions(delivery, families, materials)
    assert.deepEqual(options, {})
    assert.deepEqual(createShot({ delivery, ...options }).events, createShot({ delivery }).events)
  }
})

test('Reject non-family profiles and invalid properties even on the unused family', () => {
  const delivery = stock('Driver')
  const { centerToeM, ...missing } = iron
  for (const families of [
    null,
    [],
    {},
    { Driver: wood },
    { wood, '7 Iron': iron },
    { wood, launch: {} },
    { wood, iron: null },
    { wood, iron: missing },
    { wood, iron: { ...iron, massKg: 0.4 } },
    { wood, iron: { ...iron, spin: 1000 } },
    ...[
      { depthM: NaN },
      { depthM: -0.001 },
      { depthM: 0.081 },
      { centerToeM: -0.031 },
      { centerUpM: 0.021 },
      { inertiaKgM2: [1e-4, 1e-4, 3e-4] },
      { inertiaKgM2: [1e-6, 1e-6, 1e-6] },
      { inertiaKgM2: [0.1, 0.1, 0.1] },
      { inertiaKgM2: [1e-4, 1e-4] },
      { stiffnessNPerM: Infinity },
      { stiffnessNPerM: 1e9 },
      { stiffnessNPerM: 1e4 },
      { stiffnessNPerM: '1e6' },
    ].map((change) => ({ wood, iron: { ...iron, ...change } })),
  ])
    assert.throws(
      () => impactOptions(delivery, families, materials),
      /Invalid golf impact calibration/,
    )
  assert.throws(
    () => impactOptions({ club: 'Hybrid' }, { wood, iron }, materials),
    /supported club/,
  )
})

test('A measured pair replaces the stiffness estimate while preserving recoil and passivity', () => {
  const { stiffnessNPerM, ...shape } = wood
  const normalResponse = { restitution: 0.89, ratePerMps: 0.004 }
  const settings = { wood: { ...shape, normalResponse } }
  let low
  for (const clubSpeed of [50, 110]) {
    const delivery = { ...stock('Driver'), clubSpeed, side: 18, height: 7 }
    const options = impactOptions(delivery, settings, materials)
    const shot = createShot({ delivery, ...options })
    const { velocity, normal } = shot.properties.club
    const speed = normal.reduce((s, x, i) => s + x * velocity[i], 0)
    const hit = shot.events[0]
    assert.equal(
      hit.restitution,
      normalResponse.restitution / (1 + speed * normalResponse.ratePerMps),
    )
    if (low) assert.ok(hit.restitution < low)
    low = hit.restitution
    assert.ok(hit.targetRotationJ > 0 && hit.afterJ <= hit.beforeJ)
    assert.notEqual(options.faceMaterial.normalResponse, normalResponse)
    assert.deepEqual(
      createShot({
        delivery,
        ...options,
        faceMaterial: { ...options.faceMaterial, stiffnessNPerM },
      }).events,
      shot.events,
    )
  }
  assert.equal(materials.titanium.normalResponse, undefined)
})

test('Each family requires exactly one complete normal response or stiffness', () => {
  const { stiffnessNPerM, ...shape } = iron
  const pair = { restitution: 0.7, ratePerMps: 0.02 }
  const delivery = stock('Driver')
  for (const v of [
    shape,
    { ...iron, normalResponse: pair },
    ...[
      undefined,
      null,
      {},
      [1, 0],
      { ...pair, spin: 0 },
      { ...pair, ratePerMps: -1 },
      { ...pair, ratePerMps: 0.201 },
      { ...pair, restitution: 1.01 },
      { ...pair, restitution: '1' },
      { ...pair, restitution: NaN },
    ].map((normalResponse) => ({ ...shape, normalResponse })),
  ]) {
    assert.throws(() => impactOptions(delivery, { wood, iron: v }, materials), RangeError)
  }
  const { faceMaterial } = impactOptions(delivery, { wood }, materials)
  for (const normalResponse of [pair, { ...pair, restitution: Infinity }]) {
    assert.throws(
      () => createShot({ delivery, faceMaterial: { ...faceMaterial, normalResponse } }),
      RangeError,
    )
  }
})
