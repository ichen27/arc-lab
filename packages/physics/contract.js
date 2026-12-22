import { normalizeAtmosphere } from './weather.js'
import { initial, limits, surfaces, simulate, yard, foot } from '../../src/physics.js'
import { angles, deliveryLimits, example, impactShot, profiles } from '../../src/impact.js'

const schema = 'arc-lab/test-v1'
const defaultProfile = 'Arc Lab'

// Imported flights can be outside the editor's control ranges. Keep their
// original launch and samples. Never re-solve a recorded flight on import.
const launchBounds = {
  speed: [0, 300],
  loft: [-90, 90],
  direction: [-180, 180],
  spin: [0, 30000],
  axis: [-180, 180],
}
const replayBounds = { ...limits, ...launchBounds }

function object(value, label) {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype)
    throw Error('Expected an object for ' + label + '.')
  return value
}

function text(value, label, max, multiline = false) {
  if (typeof value !== 'string' || value.length > max || (!multiline && !value.trim()))
    throw Error(`Check ${label} (up to ${max} characters).`)
  const body = multiline ? value.replace(/[\r\n\t]/g, '') : value
  if (/[\u0000-\u001f\u007f]/.test(body))
    throw Error('Remove control characters from ' + label + '.')
  return value.trim()
}

function number(value, min, max, label) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw Error(`Check ${label}. Expected a number between ${min} and ${max}.`)
  return value
}

// Construct fresh objects from public fields only. Private model parameters,
// extra metadata and fields such as __proto__ must not survive a round trip.
function fields(raw, bounds) {
  const result = {}
  for (const [key, [min, max]] of Object.entries(bounds))
    result[key] = number(raw[key], min, max, key)
  return result
}

function input(raw, profile) {
  object(raw, 'launch settings')
  const { engine, surface } = raw
  if (!['Materials', 'Dimple', 'Cannon'].includes(engine)) throw Error('Unknown flight engine.')
  if (typeof surface !== 'string' || !Object.hasOwn(surfaces, surface))
    throw Error('Unknown landing surface.')
  return { ...fields(raw, profile === defaultProfile ? limits : replayBounds), surface, engine }
}

function delivery(raw) {
  object(raw, 'club delivery')
  const { club } = raw
  if (typeof club !== 'string' || !Object.hasOwn(profiles, club)) throw Error('Unknown club.')
  const { side, height } = fields(raw, { side: [-32, 32], height: [-17, 17] })
  if (Math.hypot(side / 32, height / 17) > 1.04) throw Error('Strike is outside the clubface.')
  if (raw.chip !== undefined && (raw.chip !== true || club !== 'Sand wedge'))
    throw Error('Invalid chip preset.')
  return { club, ...fields(raw, deliveryLimits), side, height, ...(raw.chip ? { chip: true } : {}) }
}

// SI samples use seconds from launch and meters forward, right and up.
// Accommodate 90 s of 10 ms flight steps plus 1,600 ground steps.
function checkLength(path) {
  if (!Array.isArray(path) || path.length < 2 || path.length > 12000)
    throw Error('A shot needs between 2 and 12,000 path samples.')
}

function groundHistory(raw, path, first, materials) {
  object(raw, 'ground response')
  if (!Array.isArray(raw.contacts) || !raw.contacts.length || raw.contacts.length > 64)
    throw Error('Check the bounce count.')
  let last = -1
  const contacts = raw.contacts.map((event, index) => {
    object(event, 'contact')
    const t = number(event.t, path[first][0], path.at(-1)[0], 'contact time')
    if (t <= last || (!index && t !== path[first][0]))
      throw Error('Check the order of ground contacts.')
    last = t
    const entry = {
      t,
      ...fields(event, { beforeJ: [0, 5000], afterJ: [0, 5000], absorbedJ: [-1e-9, 5000] }),
    }
    for (const key of ['incomingVelocity', 'incomingOmega', 'velocity', 'omega']) {
      const vector = event[key]
      if (!Array.isArray(vector) || vector.length !== 3) throw Error('Check the contact vector.')
      entry[key] = vector.map((v) => number(v, -10000, 10000, key))
    }
    return entry
  })
  if (materials) {
    const spin = raw.airborneSpinRpm
    if (!Array.isArray(spin) || spin.length !== first + 1)
      throw Error('Missing airborne spin samples.')
    return {
      contacts,
      airborneSpinRpm: spin.map((n) => number(n, 0, 30001, 'airborne spin')),
      ...fields(raw, { postContactLossJ: [0, 5000] }),
    }
  }
  return { contacts, ...fields(raw, { skidLossJ: [-1e-9, 5000], rollLossJ: [0, 5000] }) }
}

function record(raw) {
  object(raw, 'shot')
  const profile = raw.profile === undefined ? defaultProfile : text(raw.profile, 'profile', 60)
  const shot = { profile, input: input(raw.input, profile) }
  if (raw.atmosphere !== undefined) shot.atmosphere = normalizeAtmosphere(raw.atmosphere)
  if (raw.delivery !== undefined) shot.delivery = delivery(raw.delivery)
  const { first, apex, path } = raw
  checkLength(path)
  if (
    !Number.isInteger(first) ||
    first < 1 ||
    first >= path.length ||
    !Number.isInteger(apex) ||
    apex < 0 ||
    apex > first
  )
    throw Error('Check the first landing and apex indices.')
  const samples = []
  let peak = 0
  for (let i = 0; i < path.length; i++) {
    const point = path[i]
    if (!Array.isArray(point) || point.length !== 5)
      throw Error('Each path sample needs time, three coordinates and speed.')
    const [t, x, y, z, speed] = point
    number(t, 0, 125, 'sample time')
    number(x, -20000, 20000, 'forward distance')
    number(y, -20000, 20000, 'lateral distance')
    number(z, 0, 10000, 'sample height')
    number(speed, 0, 300, 'sample speed')
    if (i === 0 && (t !== 0 || x !== 0 || y !== 0 || z !== 0))
      throw Error('Start the shot at the origin at time zero.')
    if (i && t <= samples[i - 1][0]) throw Error('Sample times must increase throughout the shot.')
    if (i > 0 && i < first && z === 0) throw Error('Mark the first ground contact as the landing.')
    if (i <= first) peak = Math.max(peak, z)
    samples.push([t, x, y, z, speed])
  }
  // The ground solver enters roll at any height below 1 mm after the hop.
  if (samples[first][3] !== 0 || samples.at(-1)[3] >= 0.001)
    throw Error('First landing and rest must be on the ground.')
  if (samples[apex][3] !== peak) throw Error('The apex must be the highest point before landing.')
  if (raw.ground !== undefined)
    shot.ground = groundHistory(raw.ground, samples, first, shot.input.engine === 'Materials')
  return { ...shot, path: samples, first, apex }
}

export function packShot(shot) {
  object(shot, 'shot')
  checkLength(shot.path)
  return record({
    ...(shot.ground ? { ground: shot.ground } : {}),
    ...(shot.atmosphere ? { atmosphere: shot.atmosphere } : {}),
    profile: shot.profile,
    input: shot.input,
    delivery: shot.delivery,
    first: shot.path.indexOf(shot.first),
    apex: shot.path.indexOf(shot.apex),
    path: shot.path.map((point) => {
      const { t, x, y, z, speed } = object(point, 'path sample')
      return [t, x, y, z, speed]
    }),
  })
}

export function unpackShot(value) {
  const shot = record(value)
  const path = shot.path.map(([t, x, y, z, speed]) => ({ t, x, y, z, speed }))
  // Playback and CSV use identity to find the marked samples.
  const first = path[shot.first],
    apex = path[shot.apex],
    end = path.at(-1)
  const result = {
    ...(shot.ground ? { ground: shot.ground } : {}),
    ...(shot.atmosphere ? { atmosphere: shot.atmosphere } : {}),
    profile: shot.profile,
    input: shot.input,
    path,
    first,
    apex,
    end,
    carry: Math.hypot(first.x, first.y) / yard,
    total: Math.hypot(end.x, end.y) / yard,
    height: apex.z / foot,
    offline: first.y / yard,
    hang: first.t,
  }
  if (shot.delivery)
    result.delivery = {
      ...shot.delivery,
      ...angles(shot.delivery),
      smash: shot.input.speed / shot.delivery.clubSpeed,
    }
  return result
}

function reference(raw) {
  object(raw, 'reference measurements')
  const metrics = fields(raw, {
    carry: [0, 2000],
    offline: [-2000, 2000],
    spin: launchBounds.spin,
    axis: launchBounds.axis,
  })
  if (Math.abs(metrics.offline) > metrics.carry)
    throw Error('The lateral distance cannot exceed the reference carry.')
  for (const key of ['speed', 'loft', 'direction']) {
    if (raw[key] !== undefined) metrics[key] = number(raw[key], ...launchBounds[key], key)
  }
  if (raw.prediction !== undefined) {
    if (!['estimated', 'extrapolated'].includes(raw.prediction))
      throw Error('Invalid prediction status.')
    metrics.prediction = raw.prediction
  }
  if (raw.method !== undefined) {
    if (!metrics.prediction || raw.method !== 'delivery') throw Error('Invalid prediction method.')
    metrics.method = 'delivery'
  }
  return metrics
}

function experiment(raw) {
  object(raw, 'physics experiment')
  if (raw.version !== 1) throw Error('Unknown physics experiment version.')
  const limits = {
    body: [0, 1],
    groundForce: [450, 1200],
    trunkTorque: [95, 330],
    armTorque: [75, 275],
    wristTorque: [5, 65],
    release: [70, 225],
    shaftHz: [4, 11],
    twistHz: [35, 95],
    damping: [3, 30],
    headMassScale: [80, 120],
    moiScale: [60, 150],
    core: [60, 150],
    cover: [60, 150],
    moisture: [0, 100],
    grass: [0, 30],
    depth: [0, 18],
    bounce: [0, 18],
    temperature: [0, 50],
    altitude: [-400, 4500],
    pressure: [0, 1100],
    humidity: [0, 100],
    wind: [0, 35],
    bearing: [-180, 180],
    shear: [0, 0.5],
    drag: [30, 150],
    lift: [0, 150],
    decay: [0, 12],
    grade: [-8, 8],
    crossGrade: [-8, 8],
    firmness: [25, 175],
    wetness: [0, 100],
  }
  const settings = fields(object(raw.settings, 'engine settings'), limits)
  const { surface } = raw.settings
  if (
    !Number.isInteger(settings.body) ||
    (settings.pressure && settings.pressure < 500) ||
    typeof surface !== 'string' ||
    !Object.hasOwn(surfaces, surface)
  )
    throw Error('Invalid physics settings.')
  return { version: 1, delivery: delivery(raw.delivery), settings: { ...settings, surface } }
}

export function validateTest(value) {
  object(value, 'saved test')
  if (value.schema !== schema) throw Error('Choose an Arc Lab test in the test-v1 format.')
  const result = { schema, name: text(value.name, 'test name', 80), current: record(value.current) }
  if (value.notes !== undefined) result.notes = text(value.notes, 'notes', 500, true)
  if (value.source !== undefined) result.source = text(value.source, 'source', 60)
  if (value.experiment !== undefined) {
    if (result.current.profile !== 'Dimple engine v1') throw Error('Invalid engine profile.')
    result.experiment = experiment(value.experiment)
  }
  if (value.pinned !== undefined) result.pinned = record(value.pinned)
  if (value.reference !== undefined) result.reference = reference(value.reference)
  if (value.trackman !== undefined) {
    const flight = record(value.trackman)
    const keys = ['speed', 'loft', 'direction', 'spin', 'axis']
    if (flight.delivery || keys.some((key) => result.reference?.[key] !== flight.input[key]))
      throw Error('Full TrackMan requires all five matching reference launch values.')
    result.trackman = flight
  }
  if (result.reference?.prediction && (!result.pinned || !result.trackman))
    throw Error('Predictions require all three flight paths.')
  return result
}

export function demoTests() {
  const make = (name, notes, current, pinned) => ({
    schema,
    name,
    notes,
    source: 'Synthetic',
    current: packShot(current),
    pinned: packShot(pinned),
  })
  const iron = impactShot(initial, example)
  const driver = simulate(initial)
  return [
    make(
      '7 iron · Opposite curves, same landing',
      'The shots land within two inches of each other. Compare their starting lines and spin axes after changing face angle and path together.',
      impactShot(initial, { ...example, face: 2.3, path: 4 }),
      iron,
    ),
    make(
      '7 iron · Center vs. 20 mm toe',
      'Only the strike moves. Compare ball speed, spin axis and carry with the centered strike pinned.',
      impactShot(initial, { ...example, side: 20 }),
      iron,
    ),
    make(
      'Driver · No lift',
      'The launch and drag stay fixed. Switch off lift to isolate its contribution to hang time and carry.',
      simulate({ ...initial, lift: 0 }),
      driver,
    ),
    make(
      'Driver · Crosswind',
      'A 15 mph wind blows to the right. Compare the landing point with the same launch in still air.',
      simulate({ ...initial, wind: 15, bearing: 90 }),
      driver,
    ),
    make(
      'Driver · Fairway vs. bunker',
      'The ball lands in the same spot. Follow the bounce and roll to see how surface resistance changes the distance to rest.',
      simulate({ ...initial, surface: 'Bunker' }),
      driver,
    ),
  ]
}
