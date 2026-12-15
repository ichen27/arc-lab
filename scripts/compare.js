import { strike, profiles, stock, contact } from '../src/impact.js'
import { simulate, initial } from '../src/physics.js'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const checkout = process.argv[2]
if (!checkout) throw Error('Pass the path to a trusted SwingScope checkout')
const load = (file) =>
  execFileSync(
    'git',
    ['-C', checkout, 'show', 'b877b4ecf0d75408a2932506815f94d91b61069a:course/' + file],
    { encoding: 'utf8' },
  )
const data = (source) => 'data:text/javascript;base64,' + Buffer.from(source).toString('base64')
const scale = data(load('scale.js'))
const physics = data(load('physics.js').replace('./scale.js', scale))
const { simulate: reference } = await import(physics)
const { strike: originalStrike, profiles: originals } = await import(
  data(load('range/impact.js').replace('../scale.js', scale).replace('../physics.js', physics))
)
const names = Object.keys(profiles),
  originalNames = Object.keys(originals)
assert.deepEqual(Object.values(profiles), Object.values(originals))
let impactError = 0
for (let i = 0; i < 520; i++) {
  const j = i % names.length
  const d = {
    ...stock(names[j]),
    clubSpeed: 40 + ((i * 37) % 75),
    face: ((i * 3.73) % 20) - 10,
    path: ((i * 1.53) % 16) - 8,
    attack: ((i * 2.8) % 14) - 8,
    ...contact(((i * 23) % 64) - 32, ((i * 13) % 34) - 17),
  }
  const expected = originalStrike({
    ...d,
    club: originalNames[j],
    speed: d.clubSpeed,
    loft: d.dynamicLoft,
  })
  for (const [key, val] of Object.entries(strike(d)))
    impactError = Math.max(impactError, Math.abs(val - expected[key]))
}
console.log('Maximum absolute difference across 520 strikes', impactError)
assert.ok(impactError < 1e-7)
const course = { height: () => 0, surface: () => 'fairway' }
let max = { carry: 0, total: 0, hang: 0, peak: 0, offline: 0 }
let samples = []
for (let i = 0; i < 100; i++) {
  const input = {
    ...initial,
    speed: 45 + ((i * 67) % 140),
    loft: 6 + ((i * 17) % 39),
    spin: (i * 517) % 10300,
    axis: -22 + (i % 45),
    wind: (i * 3) % 17,
    bearing: ((i * 17) % 360) - 180,
    direction: (i % 13) - 6,
  }
  const r = reference(course, [0, 0], 0, { ...input, bearing: (input.bearing * Math.PI) / 180 }),
    s = simulate(input)
  for (const k in max) {
    const ref = k === 'offline' ? r.first[1] : r[k],
      v = k === 'peak' ? s.height * 0.3048 : k === 'hang' ? s.hang : s[k] * 0.9144
    max[k] = Math.max(max[k], Math.abs(v - ref))
  }
  if (i % 24 === 0)
    samples.push({
      launch: {
        speed: input.speed,
        loft: input.loft,
        spin: input.spin,
        axis: input.axis,
        wind: input.wind,
        bearing: input.bearing,
        direction: input.direction,
      },
      carry: r.carry,
      total: r.total,
      hang: r.hang,
      offline: r.first[1],
      peak: r.peak,
    })
}
console.log(max)
assert.ok(Object.values(max).every((error) => error < 1e-7))
if (process.argv.includes('--fixtures')) console.log(JSON.stringify(samples, null, 2))
