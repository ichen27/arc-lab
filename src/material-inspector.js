import { simulateShot } from '../packages/physics/engine.js'
import { materialOptions, studyOptions } from './material-shot.js'
import { mph, yard } from '../packages/physics/equipment.js'
import { windLabel } from './engine-summary.js'

const $ = (id) => document.getElementById(id)
const speed = (value) => value.toFixed(1) + ' mph'
const rpm = (value) => Math.round(value).toLocaleString() + ' rpm'
const metres = (value) => value.toFixed(2) + ' m'

// Side projection of both recorded paths, including exact impact positions.
// The horizontal scale may extend behind the tee after a wall rebound.
export function chartPath({ positions_m, events, fps, summary }, view) {
  const [landing, next] = events.filter((e) => e.kind === 'ground')
  const hop = view === 'hop'
  const start = hop ? landing.time : 0
  const end = hop ? (next?.time ?? start) : view === 'flight' ? summary.hangS : Infinity
  const offset = hop ? landing.position[0] : 0
  return positions_m
    .map((position, i) => ({ position, time: i / fps }))
    .concat(events)
    .filter(({ time }) => time >= start && time <= end)
    .sort((a, b) => a.time - b.time)
    .map(({ position: [x, , z] }) => [x - offset, z])
}

function draw(chart, shots, distance, view) {
  chart.replaceChildren()
  function add(tag, attributes, label = '') {
    const el = document.createElementNS(chart.namespaceURI, tag)
    for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value)
    el.textContent = label
    chart.append(el)
  }
  let left = 0,
    right = distance || 0.1,
    top = 0.1
  const paths = shots.map((s) => chartPath(s, view))
  for (const path of paths)
    for (const [x, z] of path) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.max(top, z)
    }
  const X = (x) => 15 + (450 * (x - left)) / (right - left)
  const Y = (z) => 118 - (92 * z) / top
  add('line', { x1: 15, x2: 465, y1: 118, y2: 118, stroke: 'var(--dim)' })
  add('line', {
    x1: X(0),
    x2: X(0),
    y1: 24,
    y2: 118,
    stroke: 'var(--dim)',
    'stroke-dasharray': '3 4',
  })
  if (distance)
    add('line', {
      x1: X(distance),
      x2: X(distance),
      y1: 20,
      y2: 118,
      stroke: 'var(--orange)',
      'stroke-width': 3,
    })
  add(
    'text',
    { x: 15, y: 16 },
    (view === 'hop' ? 'First hop · height scale ' : 'Height scale · ') + metres(top),
  )
  add('text', { x: 15, y: 138 }, metres(left))
  add('text', { x: 465, y: 138, 'text-anchor': 'end' }, metres(right))
  paths.forEach((path, i) => {
    const stroke = i ? 'var(--blue)' : 'var(--lime)'
    const points = path.map(([x, z]) => X(x).toFixed(2) + ',' + Y(z).toFixed(2))
    add('polyline', {
      points: points.join(' '),
      stroke,
      fill: 'none',
      'stroke-width': 2.5,
      'stroke-dasharray': i ? '6 4' : 'none',
    })
    const [x, z] = path.at(-1)
    add('circle', { cx: X(x), cy: Y(z), r: 4, fill: stroke })
  })
}

// Keep the incoming horizontal direction as the reference even if a
// backspinning ball checks and reverses. Vertical impacts have no such axis.
export function reboundSpin({ incoming: [x, y], omegaOut: [a, b] }) {
  const h = Math.hypot(x, y)
  return h < 1e-8 ? null : (((a * y - b * x) / h) * 30) / Math.PI
}
function compareStudy(shots, row) {
  const contacts = shots.map((s) => s.events.find((e) => e.kind === 'ground'))
  if (contacts.some((e) => !e)) throw RangeError('No first ground contact for this shot.')
  const pair = (i, read) => {
    const e = contacts[i]
    return read(e.incoming).toFixed(1) + ' → ' + read(e.outgoing).toFixed(1)
  }
  row('Launch', (s) => speed(s.launch.speed))
  row('Spin', (s) => rpm(s.launch.spin))
  row('Spin axis', (s) => (Math.abs(s.launch.axis) < 0.05 ? '0.0' : s.launch.axis.toFixed(1)) + '°')
  row('Carry', (s) => (s.summary.carryM / yard).toFixed(1) + ' yd')
  row('Air time', (s) => s.summary.hangS.toFixed(2) + ' s')
  row('Forward · m/s', (_, i) => pair(i, ([x]) => x))
  row('Vertical · m/s', (_, i) => pair(i, ([, , z]) => z))
  row('Rebound spin', (_, i) => {
    const spin = reboundSpin(contacts[i])
    return spin === null ? '—' : (Math.round(spin) > 0 ? '+' : '') + rpm(spin)
  })
}

function compare(shots, wall, study) {
  const body = $('materialResults').tBodies[0]
  body.replaceChildren()
  function row(name, read) {
    const line = body.insertRow()
    const title = document.createElement('th')
    title.scope = 'row'
    title.textContent = name
    line.append(title)
    shots.forEach((shot, i) => {
      line.insertCell().textContent = read(shot, i)
    })
  }
  if (study) return compareStudy(shots, row)
  row('Mass', (s) => Number((s.properties.ball.massKg * 1000).toFixed(2)) + ' g')
  row('Launch', (s) => speed(s.launch.speed))
  row('Launch spin', (s) => rpm(s.launch.spin))
  if (wall) {
    const hit = (s) => s.events.find((e) => e.kind === 'barrier')
    row('At barrier', (s) => (hit(s) ? speed(Math.hypot(...hit(s).incoming) / mph) : 'No hit'))
    row('Rebound', (s) => (hit(s) ? speed(Math.hypot(...hit(s).outgoing) / mph) : '—'))
    row('Rebound spin', (s) =>
      hit(s) ? rpm((Math.hypot(...hit(s).omegaOut) * 30) / Math.PI) : '—',
    )
  } else row('Carry', (s) => metres(s.summary.carryM))
  row('Rest · forward', (s) => metres(s.positions_m.at(-1)[0]))
  row('Time to rest', (s) => s.summary.restS.toFixed(2) + ' s')
}

export function setupMaterials(pause, sourceShot) {
  const dialog = $('materialInspector'),
    barrier = $('materialBarrier'),
    distance = $('materialDistance')
  const chart = $('materialChart'),
    table = $('materialResults'),
    error = $('materialError')
  // Private comparisons are scoped to this dialog. They never modify the
  // current editor shot, saved tests, pinned paths or the public presets.
  const calibration = $('materialAero')
  const study = dialog.dataset.golfStudy !== undefined
  const paired = study && dialog.dataset.golfBaseline !== undefined
  const available = paired || dialog.dataset.golfAero !== undefined
  const stage = $('studyStage'),
    baseline = $('studyBaseline')
  $('materialCalibration').hidden = !available || study
  $('studyControls').hidden = !study
  $('materialBarrierFields').hidden = study
  if (study) {
    $('materialTitle').textContent = 'Golf ball physics'
    $('studyBaseLabel').hidden = !available
    if (paired) {
      $('studyBaseLabel').firstChild.textContent = 'Baseline '
      baseline.options[1].textContent = 'Previous study'
    }
    baseline.value = available ? 'prior' : 'standard'
    const columns = table.tHead.rows[0].cells
    columns[0].textContent = 'Golf ball'
    columns[1].textContent = 'Baseline'
    columns[2].textContent = 'Study'
  }
  calibration.onchange = stage.onchange = baseline.onchange = render
  function render() {
    const current = sourceShot()
    const { input, delivery } = current
    const { wind, bearing, surface } = input
    const source = delivery
      ? delivery.club + ' · Same club delivery'
      : 'Fixed launch · Club impact skipped'
    $('materialSource').textContent =
      source + ' · ' + (study ? 'Level fairway' : surface) + ' · ' + windLabel(wind, bearing)
    const wall = !study && barrier.value !== 'open'
    distance.disabled = !wall
    try {
      if (wall && !distance.validity.valid) throw RangeError('Enter a distance from 0.1 to 500 m.')
      const bound = wall ? distance.valueAsNumber : null
      const golfAero =
        available &&
        !paired &&
        (study ? baseline.value === 'prior' : calibration.value === 'private')
          ? JSON.parse(dialog.dataset.golfAero)
          : undefined
      let shots
      if (study) {
        const profile = JSON.parse(dialog.dataset.golfStudy)
        const canChangeImpact = !!delivery && !!studyOptions(current, profile, 'impact')[1].head
        $('studyImpact').disabled = !canChangeImpact
        stage.options[0].textContent =
          delivery || profile.ballProperties ? 'All stages' : 'Flight + bounce'
        if (!canChangeImpact && stage.value === 'impact') stage.value = 'all'
        const previous =
          paired && baseline.value === 'prior' ? JSON.parse(dialog.dataset.golfBaseline) : undefined
        const options = studyOptions(current, profile, stage.value, golfAero, previous)
        shots = options.map(simulateShot)
        const turf = options[0].surface.teeResponse
          ? options[1].surface.teeResponse
            ? 'Both use tee turf on level ground. '
            : 'Study substitutes fairway for tee turf. '
          : options[1].surface.teeResponse
            ? 'Study substitutes tee turf for fairway. '
            : 'Both use fairway. '
        const impact =
          profile.ballProperties || previous?.ballProperties
            ? 'Single-stage comparisons keep the baseline ball. '
            : delivery && !options[1].head
              ? 'Standard impact for this club. '
              : ''
        $('materialTip').textContent =
          impact +
          turf +
          'Before → after first bounce. Negative forward speed means a backward exit. Positive spin means backspin. ' +
          (stage.value === 'ground'
            ? 'The chart starts at landing and shows the first hop.'
            : 'Choose First bounce only to see the hop.')
      } else {
        shots = ['golf', 'foam'].map((ball) =>
          simulateShot({
            ...materialOptions(current, ball, golfAero),
            barrier: wall
              ? { material: barrier.value, point: [bound, 0, 0], normal: [-1, 0, 0] }
              : null,
          }),
        )
      }
      $('materialSource').textContent +=
        ' · ' + shots[0].properties.air.density.toFixed(3) + ' kg/m³'
      draw(chart, shots, bound, study ? (stage.value === 'ground' ? 'hop' : 'flight') : 'full')
      compare(shots, wall, study)
      error.hidden = true
      chart.removeAttribute('hidden')
      table.hidden = false
    } catch (e) {
      error.textContent = e.message
      error.hidden = false
      chart.setAttribute('hidden', '')
      table.hidden = true
    }
  }
  $('materials').onclick = () => {
    pause()
    render()
    dialog.showModal()
  }
  $('closeMaterials').onclick = () => dialog.close()
  barrier.onchange = distance.oninput = render
}
