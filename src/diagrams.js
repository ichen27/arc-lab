import { rad } from './physics.js'
import { angles, contact } from './impact.js'

const $ = (id) => document.getElementById(id)
const wood = (club) => club === 'Driver' || club.endsWith('Wood')
const angle = (value) => (Math.abs(value) < 0.05 ? '0.0' : value.toFixed(1)) + '°'
const lateral = (value) =>
  angle(Math.abs(value)) + (Math.abs(value) < 0.05 ? '' : value > 0 ? ' R' : ' L')

export function enableStrike(delivery, update) {
  const face = $('faceMap')
  function move(side, height) {
    const point = contact(side, height)
    if (point.side === delivery.side && point.height === delivery.height) return
    Object.assign(delivery, point)
    update()
  }
  function position(event) {
    const pt = new DOMPoint(event.clientX, event.clientY).matrixTransform(
      face.getScreenCTM().inverse(),
    )
    move((150 - pt.x) / 2.25, (57 - pt.y) / 2.25)
  }
  face.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    face.setPointerCapture(e.pointerId)
    position(e)
  }
  face.onpointermove = (e) => {
    if (face.hasPointerCapture(e.pointerId)) position(e)
  }
  face.onkeydown = (e) => {
    const keys = {
      ArrowLeft: [1, 0],
      ArrowRight: [-1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
      Home: [-delivery.side, -delivery.height],
    }
    if (!Object.hasOwn(keys, e.key)) return
    e.preventDefault()
    const [x, y] = keys[e.key]
    move(delivery.side + x, delivery.height + y)
  }
  $('center').onclick = () => move(0, 0)
}

export function strikeLabel({ side, height }) {
  return (
    [
      side && Math.abs(side) + ' mm ' + (side > 0 ? 'toe' : 'heel'),
      height && Math.abs(height) + ' mm ' + (height > 0 ? 'high' : 'low'),
    ]
      .filter(Boolean)
      .join(' · ') || 'Center'
  )
}

export function showStrike(delivery, pin) {
  for (const id of ['head', 'maskBlade'])
    $(id).setAttribute('href', wood(delivery.club) ? '#wood' : '#iron')
  const x = (point) => 150 - 2.25 * point.side
  const y = (point) => 57 - 2.25 * point.height
  $('marker').setAttribute('transform', `translate(${x(delivery)} ${y(delivery)})`)
  const previous = pin?.delivery
  $('oldStrike').toggleAttribute('hidden', !previous)
  if (previous) {
    $('oldStrike').setAttribute('cx', x(previous))
    $('oldStrike').setAttribute('cy', y(previous))
  }
  $('strikeText').textContent = strikeLabel(delivery) + ' · Drag to adjust'
}

// Angles in SVG coordinates are clockwise. Draw from the center of the
// ball. Clip the ray lengths to the available height without stretching angles.
function distance(deg, max) {
  return Math.min(max, 82 / Math.max(0.01, Math.abs(Math.sin(deg * rad))))
}
function arrow(deg, color, reach, start = 0, dashed = false) {
  const end = distance(deg, reach)
  return `<g transform="rotate(${deg})" fill="${color}">
    <path d="M${start} 0H${end - 8}" stroke="${color}" stroke-width="${dashed ? 2.2 : 2.7}" ${dashed ? 'stroke-dasharray="6 5"' : ''}/>
    <path d="M${end} 0l-12 -5v10Z"/></g>`
}
function sector(a, b) {
  const r = Math.min(148, distance(a, 148), distance(b, 148))
  const point = (t) => [r * Math.cos(t * rad), r * Math.sin(t * rad)].join(' ')
  return `<path d="M0 0L${point(a)}A${r} ${r} 0 0 ${b > a ? 1 : 0} ${point(b)}Z" fill="#ffffff14"/>
  <path d="M${point(a)}A${r} ${r} 0 0 ${b > a ? 1 : 0} ${point(b)}" stroke="#ffffffaa" stroke-width="1.8" fill="none"/>`
}
function clubShape(sideView, isWood) {
  if (isWood)
    return sideView
      ? 'M-21 -30L-21 27Q-21 34 -41 33C-62 32 -116 17 -118 -5Q-120 -31 -41 -34Q-21 -36 -21 -30Z'
      : 'M-21 -49L-21 50C-22 85 -130 63 -133 0C-136 -60 -21 -82 -21 -49Z'
  return sideView
    ? 'M-21 -35V32Q-21 37 -46 33Q-50 32 -47 21L-38 10L-31 -34Q-29 -38 -21 -35Z'
    : 'M-21 -53V49Q-23 62 -34 58Q-48 54 -45 40L-35 -32Q-34 -43 -42 -49Q-38 -63 -21 -53Z'
}
function figure(id, d, shot) {
  const side = id === 'vertical'
  const face = side ? -d.dynamicLoft : d.face
  const path = side ? -d.attack : d.path
  const launch = shot && (side ? -shot.input.loft : shot.input.direction)
  const shift = side ? d.height : -d.side
  const half = side ? 31 : 47
  const shaft = side ? 'M-35 13L-15 -135' : 'M-35 -45L-83 -104'
  const shape = clubShape(side, wood(d.club))
  return `<svg viewBox="-205 -92 500 184" aria-hidden="true" class="projection">
   <defs>
     <radialGradient id="${id}Ball" cx=".3" cy=".24" r=".8">
       <stop stop-color="white"/><stop offset=".45" stop-color="#f6f6f6"/><stop offset=".85" stop-color="#bdbdbd"/><stop offset="1" stop-color="#7a7a7a"/>
     </radialGradient>
     <pattern id="${id}Dimples" width="7" height="8" patternUnits="userSpaceOnUse"><g fill="#444444" opacity=".17"><circle cx="1.5" cy="2" r="1.4"/><circle cx="5" cy="6" r="1.4"/></g></pattern>
     <linearGradient id="${id}Head" x1="0" y1="0" x2=".9" y2=".3">
       <stop stop-color="#969696"/><stop offset=".26" stop-color="#ececec"/><stop offset=".56" stop-color="#606060"/><stop offset=".8" stop-color="#9e9e9e"/><stop offset="1" stop-color="#4d4d4d"/>
     </linearGradient>
   </defs>
   <path d="M-198 0H286M0 -84V84" fill="none" stroke="#a8a8a8" opacity=".56" stroke-dasharray="4 6"/>
   ${sector(face, path)}
   ${arrow(path, 'var(--blue)', 278, -distance(path, 191))}
   <g transform="rotate(${face}) translate(0 ${shift})">
     <path d="${shaft}" stroke="#5e5e5e" stroke-width="10"/>
     <path d="${shaft}" stroke="#cdcdcd" stroke-width="3"/>
     <path d="${shape}" fill="url(#${id}Head)" stroke="#dcdcdc" stroke-width="1.3"/>
     <path d="M-25 -${half}V${half}" stroke="#ebebeb" stroke-width="2"/>
     <path d="M-21 -${half}V${half}" stroke="var(--amber)" stroke-width="3"/>
   </g>
   ${arrow(face, 'var(--amber)', 232)}
   ${shot ? arrow(launch, 'var(--lime)', 195, 0, true) : ''}
   <circle r="20" fill="url(#${id}Ball)"/><circle r="19.8" fill="url(#${id}Dimples)"/>
  </svg>`
}

function reading(label, value, pinned, kind = '') {
  return `<div class="reading ${kind}"><span>${label}</span><strong>${value}</strong>${pinned ? `<small>${pinned}</small>` : ''}</div>`
}

export function drawImpact(delivery, shot, pin) {
  const previous = pin?.delivery
  const current = { ...delivery, ...angles(delivery) }
  function metric(label, k, format, color) {
    return reading(label, format(current[k]), previous && format(previous[k]), color)
  }
  for (const id of ['vertical', 'horizontal']) {
    const side = id === 'vertical'
    const inputs = side
      ? metric('Dynamic loft', 'dynamicLoft', angle, 'normal') +
        metric('Attack angle', 'attack', angle, 'velocity')
      : metric('Face angle', 'face', lateral, 'normal') +
        metric('Club path', 'path', lateral, 'velocity')
    const result = side
      ? metric('Spin loft', 'spinLoft', angle)
      : metric('Face to path', 'faceToPath', lateral)
    const relation =
      Math.abs(current.faceToPath) < 0.05 ? 'Square' : current.faceToPath > 0 ? 'Open' : 'Closed'
    $(id).innerHTML = `<div class="pair">${inputs}</div>
      <div class="projectionBox"><b>${side ? 'Side view' : 'Top view'}</b>${figure(id, delivery, shot)}<span>Target →</span></div>
      <div class="derived">${result}<span>${side ? '3D angle' : relation + ' to path'}</span></div>`
  }
  const summary = (s) =>
    s.input.speed.toFixed(1) +
    ' mph · ' +
    Math.round(s.input.spin) +
    ' rpm · ' +
    s.carry.toFixed(1) +
    ' yd' +
    (Math.abs(s.offline) < 0.05
      ? ''
      : ' · ' + Math.abs(s.offline).toFixed(1) + ' yd ' + (s.offline > 0 ? 'R' : 'L'))
  $('quickResult').innerHTML = shot
    ? summary(shot) + (pin ? '<small>' + summary(pin) + '</small>' : '')
    : ''
  const launch = [
    ['Ball speed', (s) => s.input.speed.toFixed(1) + ' mph'],
    ['Smash factor', (s) => s.delivery?.smash.toFixed(2) ?? '—'],
    ['Launch angle', (s) => angle(s.input.loft)],
    ['Direction', (s) => lateral(s.input.direction)],
    ['Spin rate', (s) => Math.round(s.input.spin) + ' rpm'],
    ['Spin axis', (s) => lateral(s.input.axis)],
  ]
  $('launchData').innerHTML = launch
    .map(([label, format]) => reading(label, shot ? format(shot) : '—', pin && format(pin)))
    .join('')
}
