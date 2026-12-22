import { simulateShot } from '../packages/physics/engine.js'
import { materialOptions } from './material-shot.js'
import { mph } from '../packages/physics/equipment.js'
import { windLabel } from './engine-summary.js'

const $ = (id) => document.getElementById(id)
const speed = (value) => value.toFixed(1) + ' mph'
const rpm = (value) => Math.round(value).toLocaleString() + ' rpm'
const metres = (value) => value.toFixed(2) + ' m'

// Side projection of both recorded paths, including exact impact positions.
// The horizontal scale may extend behind the tee after a wall rebound.
function draw(chart, shots, distance) {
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
  const paths = shots.map(({ positions_m, events, fps }) => {
    const points = positions_m.map((position, i) => ({ position, time: i / fps })).concat(events)
    return points
      .sort((a, b) => a.time - b.time)
      .map(({ position: [x, , z] }) => {
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.max(top, z)
        return [x, z]
      })
  })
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
  add('text', { x: 15, y: 16 }, 'Height scale · ' + metres(top))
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

function compare(shots, wall) {
  const body = $('materialResults').tBodies[0]
  body.replaceChildren()
  function row(name, read) {
    const line = body.insertRow()
    const title = document.createElement('th')
    title.scope = 'row'
    title.textContent = name
    line.append(title)
    for (const shot of shots) line.insertCell().textContent = read(shot)
  }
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
  // A private offline comparison may supply five golf coefficients. Keep
  // them out of normal shots, saved tests, foam and the public build.
  const calibration = $('materialAero')
  const available = dialog.dataset.golfAero !== undefined
  $('materialCalibration').hidden = !available
  calibration.onchange = render
  function render() {
    const { input, delivery, atmosphere } = sourceShot()
    const { wind, bearing, surface } = input
    const source = delivery
      ? delivery.club + ' · Same club delivery'
      : 'Fixed launch · Club impact skipped'
    $('materialSource').textContent = source + ' · ' + surface + ' · ' + windLabel(wind, bearing)
    const wall = barrier.value !== 'open'
    distance.disabled = !wall
    try {
      if (wall && !distance.validity.valid) throw RangeError('Enter a distance from 0.1 to 500 m.')
      const bound = wall ? distance.valueAsNumber : null
      const golfAero =
        available && calibration.value === 'private'
          ? JSON.parse(dialog.dataset.golfAero)
          : undefined
      const shots = ['golf', 'foam'].map((ball) =>
        simulateShot({
          ...materialOptions({ input, delivery, atmosphere }, ball, golfAero),
          barrier: wall
            ? { material: barrier.value, point: [bound, 0, 0], normal: [-1, 0, 0] }
            : null,
        }),
      )
      $('materialSource').textContent +=
        ' · ' + shots[0].properties.air.density.toFixed(3) + ' kg/m³'
      draw(chart, shots, bound)
      compare(shots, wall)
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
