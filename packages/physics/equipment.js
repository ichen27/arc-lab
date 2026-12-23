// Arc Lab input boundary. Meters, seconds and radians after conversion.
export const mph = 0.44704,
  rad = Math.PI / 180,
  yard = 0.9144
export const ballMass = 0.04593,
  ballRadius = 0.021335
// Head mass (kg), club speed (mph), dynamic loft, attack, gear effect (deg/mm).
export const profiles = {
  Driver: [0.203, 106, 15, 3, 0.5],
  '3 Wood': [0.216, 98, 17, 0, 0.5],
  '5 Wood': [0.222, 94, 19, -1, 0.5],
  '4 Iron': [0.245, 89, 18, -3, 0.12],
  '5 Iron': [0.252, 87, 20, -3, 0.12],
  '6 Iron': [0.259, 84, 22, -4, 0.12],
  '7 Iron': [0.266, 81, 25, -4, 0.12],
  '8 Iron': [0.273, 78, 28, -4, 0.12],
  '9 Iron': [0.28, 76, 31, -5, 0.12],
  'Pitching wedge': [0.291, 74, 35, -5, 0.12],
  'Gap wedge': [0.291, 71, 38, -5, 0.12],
  'Sand wedge': [0.291, 68, 42, -5, 0.12],
  'Lob wedge': [0.291, 64, 47, -5, 0.12],
}
export const deliveryLimits = {
  clubSpeed: [15, 135, 0.1],
  dynamicLoft: [4, 67, 0.1],
  attack: [-15, 12, 0.1],
  face: [-20, 20, 0.1],
  path: [-20, 20, 0.1],
}
export const unit = (yaw, pitch) => [
  Math.cos(yaw * rad) * Math.cos(pitch * rad),
  Math.sin(yaw * rad) * Math.cos(pitch * rad),
  Math.sin(pitch * rad),
]
export const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0)
export const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a]

function effectiveYaw({ face, side }, alignment) {
  return alignment ? face + alignment.faceDeg + alignment.faceDegPerMm * side : face
}

function deliveryFrame(delivery, alignment) {
  const { club, clubSpeed, dynamicLoft, attack, path, side, height } = delivery
  if (
    !Object.hasOwn(profiles, club) ||
    ![side, height].every(Number.isFinite) ||
    Math.abs(side) > 32 ||
    Math.abs(height) > 17 ||
    Math.hypot(side / 32, height / 17) > 1.04 ||
    Object.entries(deliveryLimits).some(
      ([k, [min, max]]) => !Number.isFinite(delivery[k]) || delivery[k] < min || delivery[k] > max,
    )
  )
    throw RangeError('Check club, strike and delivery inputs.')

  const [mass] = profiles[club]
  // Check raw angles first. Calibration cannot bring a rejected reading into range.
  if (alignment !== undefined && !validGroup(alignment, responseBounds.alignment))
    throw RangeError('Invalid face alignment.')
  const azimuth = effectiveYaw(delivery, alignment)
  const loft = alignment
    ? dynamicLoft + alignment.loftDeg + alignment.loftDegPerMm * height
    : dynamicLoft
  const normal = unit(azimuth, loft)
  const velocity = unit(path, attack).map((n) => n * clubSpeed * mph)
  if (dot(velocity, normal) <= 0)
    throw RangeError('No forward contact. Reduce dynamic loft or steepness.')
  return { normal, velocity, massKg: mass }
}

// Principal moments must be positive and satisfy the triangle inequality.
export function validMoments(moments) {
  return (
    Array.isArray(moments) &&
    moments.length === 3 &&
    [...moments].every((i) => Number.isFinite(i) && i > 0) &&
    2 * Math.max(...moments) <= moments.reduce((sum, x) => sum + x, 0)
  )
}
// A direct normal response describes the ball and face together.
export function validNormalResponse(pair) {
  return (
    pair &&
    Object.getPrototypeOf(pair) === Object.prototype &&
    Object.keys(pair).length === 2 &&
    Object.hasOwn(pair, 'restitution') &&
    Object.hasOwn(pair, 'ratePerMps') &&
    Number.isFinite(pair.restitution) &&
    pair.restitution >= 0 &&
    pair.restitution <= 1 &&
    Number.isFinite(pair.ratePerMps) &&
    pair.ratePerMps >= 0 &&
    pair.ratePerMps <= 0.2
  )
}

// Optional calibration of the effective contact frame, normal rebound
// and relative slip. Coefficients belong to the whole ball/head pair.
const responseBounds = {
  alignment: {
    faceDeg: [-1, 1],
    loftDeg: [-1.5, 1.5],
    faceDegPerMm: [-0.1, 0.1],
    loftDegPerMm: [-0.1, 0.1],
  },
  normalLoss: {
    spinLoftOffsetDeg: [-15, 15],
    maxDeficitDeg: [1, 60],
    lossPerDeg: [0, 0.05],
    highStartMm: [-17, 17],
    highSpanMm: [1, 34],
    highLossPerDegMm: [0, 0.01],
    sideLossPerMm2: [0, 0.002],
    attackReferenceDeg: [-15, 12],
    lossPerAttackDeg: [-0.04, 0.04],
    minRestitution: [0, 1],
  },
  tangent: { toe: [-1, 1], up: [-1, 1], upPerMm: [-0.05, 0.05] },
  slipSlope: {
    referenceDeg: [0, 70],
    spanDeg: [0.1, 60],
    toePerDeg: [-0.1, 0.1],
    upPerDeg: [-0.1, 0.1],
  },
}
const plain = (x) => x && Object.getPrototypeOf(x) === Object.prototype
function validGroup(values, bounds) {
  return (
    plain(values) &&
    Object.keys(values).length === Object.keys(bounds).length &&
    Object.entries(bounds).every(
      ([key, [low, high]]) =>
        Object.hasOwn(values, key) &&
        Number.isFinite(values[key]) &&
        values[key] >= low &&
        values[key] <= high,
    )
  )
}
// A ball specification is independent of the aerodynamic fit. Keep its
// dimensions and material consistent through impact, flight, and ground roll.
export function withBallProperties(ball, spec) {
  if (spec === undefined) return ball
  if (
    !validGroup(spec, {
      massKg: [0.03, 0.06],
      radiusM: [0.018, 0.025],
      inertiaFactor: [0.1, 2 / 3],
      friction: [0.05, 2],
      stiffnessNPerM: [5e5, 1e8],
      restitution: [0, 1],
      ratePerMps: [0, 0.2],
    })
  )
    throw RangeError('Invalid golf ball properties.')
  const { massKg, radiusM, inertiaFactor, friction, stiffnessNPerM, restitution, ratePerMps } = spec
  return {
    ...ball,
    massKg,
    radiusM,
    inertiaFactor,
    material: { ...ball.material, friction, stiffnessNPerM, restitution, ratePerMps },
  }
}
function validStrike(strike, pair) {
  return (
    pair &&
    plain(strike) &&
    Object.keys(strike).length > 0 &&
    Object.entries(strike).every(([key, values]) => {
      if (!Object.hasOwn(responseBounds, key)) return false
      const bounds = responseBounds[key]
      if (key === 'normalLoss' && plain(values) && Object.hasOwn(values, 'attackSpanDeg'))
        return validGroup(values, { ...bounds, attackSpanDeg: [0.1, 27] })
      return validGroup(values, bounds)
    }) &&
    (!strike.slipSlope || strike.tangent) &&
    (!strike.normalLoss || strike.normalLoss.minRestitution <= pair.restitution)
  )
}
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
function applyStrike(delivery, { alignment, normalLoss: loss, tangent, slipSlope }, head, pair) {
  if (alignment) head.alignment = { ...alignment }
  const { side, height, dynamicLoft, attack, club } = delivery
  if (tangent) {
    // Both slopes use the vertical difference measured at delivery.
    const delta = slipSlope
      ? clamp(dynamicLoft - attack - slipSlope.referenceDeg, -slipSlope.spanDeg, slipSlope.spanDeg)
      : 0
    head.tangent = {
      toe: clamp(tangent.toe + delta * (slipSlope?.toePerDeg ?? 0), -1, 1),
      up: clamp(tangent.up + tangent.upPerMm * height + delta * (slipSlope?.upPerDeg ?? 0), -1, 1),
    }
  }
  if (!loss) return
  // This uses the vertical loft difference in the raw delivery, before
  // frame alignment. The 3D approach velocity still sets the rate response.
  const reference = profiles[club][2] + loss.spinLoftOffsetDeg
  const deficit = clamp(reference - (dynamicLoft - attack), 0, loss.maxDeficitDeg)
  const high = clamp(height - loss.highStartMm, 0, loss.highSpanMm)
  const span = loss.attackSpanDeg ?? 27
  const reduction =
    deficit * (loss.lossPerDeg + high * loss.highLossPerDegMm) +
    loss.sideLossPerMm2 * side ** 2 +
    loss.lossPerAttackDeg * clamp(attack - loss.attackReferenceDeg, -span, span)
  pair.restitution = clamp(pair.restitution - reduction, loss.minRestitution, 1)
}

// Validate every entry, even when the batch doesn't use that particular
// club. Overrides describe a complete head, never individual shot outcomes.
function checkHead(value, specific) {
  const bounded = (n, min, max) => Number.isFinite(n) && n >= min && n <= max
  const keys = ['depthM', 'centerToeM', 'centerUpM', 'inertiaKgM2']
  const optional = ['strike']
  if (specific) optional.push('massKg', 'friction')
  if (
    !plain(value) ||
    !keys.every((key) => Object.hasOwn(value, key)) ||
    Object.keys(value).length !==
      keys.length + 1 + optional.filter((key) => Object.hasOwn(value, key)).length ||
    (Object.hasOwn(value, 'strike') && !validStrike(value.strike, value.normalResponse)) ||
    (Object.hasOwn(value, 'massKg') && !bounded(value.massKg, 0.1, 0.5)) ||
    (Object.hasOwn(value, 'friction') && !bounded(value.friction, 0, 2)) ||
    !bounded(value.depthM, 0, 0.08) ||
    !bounded(value.centerToeM, -0.03, 0.03) ||
    !bounded(value.centerUpM, -0.02, 0.02) ||
    !validMoments(value.inertiaKgM2) ||
    !value.inertiaKgM2.every((i) => bounded(i, 1e-5, 0.002)) ||
    !(Object.hasOwn(value, 'normalResponse')
      ? validNormalResponse(value.normalResponse)
      : Object.hasOwn(value, 'stiffnessNPerM') && bounded(value.stiffnessNPerM, 1e5, 1e8))
  )
    throw RangeError('Invalid golf impact calibration. Check head properties.')
}

export function impactOptions(delivery, families, materials) {
  if (families === undefined) return {}
  if (!plain(families) || !Object.keys(families).length)
    throw RangeError('Invalid golf impact calibration. Supply family or club properties.')
  for (const [family, value] of Object.entries(families)) {
    if (family === 'wood' || family === 'iron') checkHead(value, false)
    else if (family === 'byClub' && plain(value) && Object.keys(value).length) {
      for (const [name, head] of Object.entries(value)) {
        if (!Object.hasOwn(profiles, name))
          throw RangeError('Invalid golf impact calibration. Unknown club.')
        checkHead(head, true)
      }
    } else throw RangeError('Invalid golf impact calibration. Check family properties.')
  }
  const club = delivery?.club
  if (typeof club !== 'string' || !Object.hasOwn(profiles, club))
    throw RangeError('Golf impact calibration requires a supported club.')
  const wood = club === 'Driver' || club.endsWith(' Wood')
  const family = wood ? 'wood' : 'iron'
  const selected = families.byClub?.[club] ?? families[family]
  if (!selected) return {}
  const {
    normalResponse,
    stiffnessNPerM,
    inertiaKgM2,
    depthM,
    centerToeM,
    centerUpM,
    massKg,
    friction,
  } = selected
  const response = normalResponse ? { normalResponse: { ...normalResponse } } : { stiffnessNPerM }
  const head = { depthM, centerToeM, centerUpM, inertiaKgM2: [...inertiaKgM2] }
  if (massKg !== undefined) head.massKg = massKg
  if (friction !== undefined) response.friction = friction
  if (selected.strike) applyStrike(delivery, selected.strike, head, response.normalResponse)
  return {
    head,
    faceMaterial: { ...(wood ? materials.titanium : materials.steel), ...response },
  }
}

export function clubContact(delivery, head) {
  const frame = deliveryFrame(delivery, head?.alignment)
  if (head === undefined) {
    frame.massKg /= 1 + (delivery.side / 50) ** 2 + (delivery.height / 38) ** 2
    return frame
  }
  if (!head || typeof head !== 'object') throw RangeError('Expected head properties.')
  const { depthM, inertiaKgM2, centerToeM = 0, centerUpM = 0, massKg = frame.massKg } = head
  if (
    !Number.isFinite(massKg) ||
    massKg <= 0 ||
    ![depthM, centerToeM, centerUpM].every(Number.isFinite) ||
    depthM < 0 ||
    !validMoments(inertiaKgM2)
  )
    throw RangeError('Check head depth, center and principal moments.')
  const toe = unit(effectiveYaw(delivery, head.alignment) + 90, 0)
  const armM = [depthM, delivery.side / 1000 - centerToeM, delivery.height / 1000 - centerUpM]
  const rotation = { toe, armM, inertiaKgM2: [...inertiaKgM2] }
  if (head.tangent !== undefined) rotation.tangent = head.tangent
  return { ...frame, massKg, rotation }
}

export function launchAngles({ velocity: v, omega }) {
  const magnitude = Math.hypot(...v)
  if (!magnitude) throw RangeError('Expected a moving ball.')
  const direction = Math.atan2(v[1], v[0]) / rad
  const right = unit(direction + 90, 0)
  const up = cross(
    v.map((x) => x / magnitude),
    right,
  )
  const rotation = Math.hypot(...omega)
  return {
    speed: magnitude / mph,
    loft: Math.asin(v[2] / magnitude) / rad,
    direction,
    spin: (rotation * 30) / Math.PI,
    axis: rotation < 1e-8 ? 0 : Math.atan2(dot(omega, up), -dot(omega, right)) / rad,
  }
}
