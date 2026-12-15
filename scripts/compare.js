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
const { simulate: reference } = await import(
  data(load('physics.js').replace('./scale.js', data(load('scale.js'))))
)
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
