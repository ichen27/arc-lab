// Independent, right-handed club delivery regression. There is deliberately
// no dependency on the impact solver, launch calibration, or flight integrator.
const fields = ['clubSpeed', 'dynamicLoft', 'attack', 'face', 'path', 'side', 'height']
const supported = new Set([
  'Driver',
  '3 Wood',
  '5 Wood',
  '4 Iron',
  '5 Iron',
  '6 Iron',
  '7 Iron',
  '8 Iron',
  '9 Iron',
  'Pitching wedge',
  'Gap wedge',
  'Sand wedge',
  'Lob wedge',
])
const bounds = [
  [15, 135],
  [4, 67],
  [-15, 12],
  [-20, 20],
  [-20, 20],
  [-32, 32],
  [-17, 17],
]
const rad = Math.PI / 180
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const dot = (v, w) => v.reduce((sum, x, i) => sum + x * w[i], 0)

// Shared by the offline fit and inference. Each target has a deterministic
// engineering prior and a scale for the learned correction. All are functions
// of club delivery alone, including the range and bearing priors.
export function deliveryBasis(delivery) {
  if (!supported.has(delivery?.club)) throw RangeError('Unsupported delivery club.')
  const values = fields.map((k) => delivery[k])
  const [v, loft, attack, face, path, side, height] = values
  if (
    values.some((x, i) => !Number.isFinite(x) || x < bounds[i][0] || x > bounds[i][1]) ||
    Math.hypot(side / 32, height / 17) > 1.04
  )
    throw RangeError('Invalid delivery or strike location.')
  const driver = Number(delivery.club === 'Driver')
  const wood = Number(driver || delivery.club.endsWith('Wood'))
  const wedge = Number(delivery.club.endsWith('wedge'))
  const u = (v - 70) / 20,
    h = height / 12,
    s = side / 20
  const vertical = loft - attack
  const gap = face - path
  const d = gap / 8
  const normal =
    Math.cos(loft * rad) * Math.cos(attack * rad) * Math.cos(gap * rad) +
    Math.sin(loft * rad) * Math.sin(attack * rad)
  const obliquity = Math.acos(clamp(normal, -1, 1))
  const ratio =
    (1.47 + 0.03 * wood) * Math.max(0.25, normal) ** 0.85 * (1 - 0.045 * s * s - 0.05 * h * h)
  const elevation = loft - (0.19 - 0.05 * wood) * vertical
  const start = face - (0.2 - 0.06 * wood) * gap
  const back = Math.max(0.045, Math.sin(rad * vertical))
  const lateral = Math.sin(rad * gap) * Math.cos(rad * attack)
  const spin = v * 151 * Math.sin(obliquity)
  const axis = Math.atan2(lateral, back) / rad - side * (0.13 + 0.38 * wood)
  const distance = 0.167 * (v * ratio) ** 1.5 * (1 - Math.exp(-Math.max(1, elevation) / 9))
  const bearing = start + 0.19 * axis * (v / 70)
  const z = (vertical - 25) / 15
  // Mirror symmetry makes scalar targets even and lateral targets odd.
  const even = [
    1,
    u,
    z,
    attack / 6,
    h,
    s * s,
    h * h,
    d * d,
    s * d,
    wood,
    wedge,
    driver,
    h * wood,
    h * z,
    u * z,
    z * z,
    Math.abs(s),
    Math.abs(h),
    Math.abs(d),
  ]
  const odd = [
    s,
    d,
    s * wood,
    d * wood,
    s * z,
    d * z,
    s * u,
    d * u,
    h * s,
    h * d,
    s * wedge,
    d * wedge,
  ]
  const prior = [v * ratio, elevation, start, spin, axis, distance, bearing]
  const scale = [v, 1, 1, v, 1, distance, 1]
  return { values, even, odd, prior, scale }
}

export function predictDelivery(delivery, model) {
  if (model?.schema !== 'arc-lab/delivery-v1') throw Error('Missing delivery model.')
  const { values, even, odd, prior, scale } = deliveryBasis(delivery)
  const domain = model.support[delivery.club]
  let outside =
    !domain || domain.count < 10 || values.some((v, i) => v < domain.low[i] || v > domain.high[i])
  // As inputs leave the observed domain, regress toward the physical prior.
  const excess = Math.max(
    0,
    ...values.map((x, i) => {
      // The fitted features encode left/right symmetry even when a session
      // happens to have more misses on one side. Preserve it in the taper.
      const over =
        i >= 3 && i <= 5
          ? Math.abs(x) - Math.max(Math.abs(model.low[i]), Math.abs(model.high[i]))
          : Math.max(model.low[i] - x, x - model.high[i])
      return over / [20, 15, 6, 8, 8, 16, 10][i]
    }),
  )
  const discount = 1 / (1 + excess * excess)
  const estimates = prior.map(
    (base, i) =>
      base + discount * scale[i] * dot([2, 4, 6].includes(i) ? odd : even, model.weights[i]),
  )
  if (!estimates.every(Number.isFinite)) throw Error('Invalid delivery regression.')
  const ranges = [
    [10, 200],
    [1, 65],
    [-30, 30],
    [0, 14000],
    [-90, 90],
    [0.01, 600],
    [-89, 89],
  ]
  const [speed, loft, direction, spin, axis, carry, bearing] = estimates.map((n, i) => {
    const x = clamp(n, ...ranges[i])
    if (x !== n) outside = true
    return x
  })
  return {
    speed,
    loft,
    direction,
    spin,
    axis,
    carry,
    offline: carry * Math.sin(bearing * rad),
    prediction: outside ? 'extrapolated' : 'estimated',
  }
}
