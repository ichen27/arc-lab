import { engineSummary, windLabel } from './engine-summary.js'
import {
  createElement,
  BookOpen,
  Map as MapIcon,
  Ruler,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Navigation,
  MapPin,
  Flag,
  Plane,
  Library,
  BookmarkPlus,
  Upload,
  Download,
  Play,
  Pause,
  SlidersHorizontal,
  RotateCcw,
  Box,
  Maximize,
  Minimize,
  Wind,
  Scan,
  ChevronDown,
  Pin,
  PinOff,
  X,
  MoveHorizontal,
  MoveVertical,
  Timer,
  Target,
  Route,
  StepBack,
  StepForward,
} from 'lucide'
import { predict, requestDelivery, requestAero } from './storage.js'
import { renderComparison, spinComparison } from './comparison.js'
import { materialShot, editorDefaults } from './material-shot.js'
import { clubs, surfaces, limits, foot, mph, sample } from './physics.js'
import { createScene } from './scene.js'
import { profiles, stock, deliveryLimits, example, chipExample, impactShot } from './impact.js'
import { enableStrike, showStrike, drawImpact, strikeLabel } from './diagrams.js'
import { createStudio } from './replay/studio.js'
import { address, replayEnd, replayPreview, swingEvents } from './replay/motion.js'
import { setupMaterials } from './material-inspector.js'
import { setupConditions, conditionDiff } from './conditions.js'
import { setupLibrary } from './library.js'
import { unpackShot } from '../packages/physics/contract.js'
import { csv } from './export.js'
const $ = (id) => document.getElementById(id)
const icons = {
  library: Library,
  map: MapIcon,
  ruler: Ruler,
  back: ArrowLeft,
  left: ChevronLeft,
  right: ChevronRight,
  compass: Navigation,
  location: MapPin,
  flag: Flag,
  plane: Plane,
  save: BookmarkPlus,
  import: Upload,
  route: Route,
  prev: StepBack,
  next: StepForward,
  target: Target,
  book: BookOpen,
  download: Download,
  play: Play,
  pause: Pause,
  settings: SlidersHorizontal,
  restart: RotateCcw,
  box: Box,
  expand: Maximize,
  shrink: Minimize,
  wind: Wind,
  focus: Scan,
  chevron: ChevronDown,
  pin: Pin,
  unpin: PinOff,
  close: X,
  carry: MoveHorizontal,
  total: Route,
  height: MoveVertical,
  hang: Timer,
  offline: Target,
}
function icon(name) {
  const el = createElement(icons[name])
  el.setAttribute('aria-hidden', 'true')
  el.setAttribute('stroke-width', '1.8')
  return el
}
for (const el of document.querySelectorAll('[data-icon]')) el.replaceWith(icon(el.dataset.icon))
const scene = createScene($('range'))
const hasUnity = Boolean(globalThis.ARC_UNITY)
if (globalThis.ARC_WOODS) {
  $('studyTitle').textContent = 'Tiger’s swing · ¼ speed'
  $('studyText').textContent =
    'Choose a swing, then press Play to start from setup. Poses and timing are approximate.'
  $('studyLinks').hidden = false
  $('ironStudy').lastChild.textContent = '8 iron'
  $('showPortrait').title = 'Tiger Woods · View model and swing studies'
}
const flightView = hasUnity ? 'Studio' : 'Side'
$('studioView').hidden = !hasUnity
let studio
const inStudio = () => view === 'Studio' && !inspect
const startTime = () => (inStudio() ? address : 0)
const endTime = () => replayEnd(shot, inStudio() ? pin : null, inStudio() ? trackman : null)
const settings = { ...editorDefaults }
const delivery = { ...example }
function setDelivery(preset) {
  delete delivery.chip
  Object.assign(delivery, preset)
}
const studies = new Map([
  ['#wood-study', '3 Wood'],
  ['#iron-study', '8 Iron'],
  ['#wedge-study', 'Sand wedge'],
  ['#chip-study', 'chip'],
])
function presetFor(name) {
  if (name === 'example') return example
  if (name === 'chip') return chipExample
  return stock(name)
}
let clubMode = false,
  inspect = false
const hasModel = document.body.dataset.model === 'enabled'
let predicting = false,
  reference,
  pending
let shot,
  pin = null,
  trackman = null,
  view = flightView,
  time = 0,
  playing = false,
  frame = 0,
  last = 0,
  preview = true
const fields = {
  clubSpeed: ['Club speed', 'mph'],
  dynamicLoft: ['Dynamic loft', '°'],
  attack: ['Attack angle', '°'],
  face: ['Face angle', '°'],
  path: ['Club path', '°'],
  speed: ['Ball speed', 'mph'],
  loft: ['Launch angle', '°'],
  direction: ['Launch direction', '°'],
  spin: ['Spin rate', 'rpm'],
  axis: ['Spin axis', '°'],
  wind: ['Wind speed', 'mph'],
  bearing: ['Wind toward', '°'],
  gravity: ['Gravity', 'm/s²'],
  drag: ['Drag strength', '%'],
  lift: ['Lift strength', '%'],
  decay: ['Spin decay', '%/s'],
}
const edits = {}
const controls = {
  delivery: Object.keys(deliveryLimits),
  launch: ['speed', 'loft', 'direction', 'spin', 'axis'],
  conditions: ['wind', 'bearing', 'surface', 'gravity'],
  physics: ['engine', 'drag', 'lift', 'decay'],
}
const paint = (input) =>
  input.style.setProperty(
    '--val',
    (100 * (+input.value - input.min)) / (+input.max - input.min) + '%',
  )
function option(select, items) {
  for (const name of items) select.add(new Option(name, name))
}
enableStrike(delivery, update)
$('profile').add(new Option('7 Iron · Example', 'example'))
option($('profile'), Object.keys(profiles))
$('profile').add(new Option('Sand wedge · Chip', 'chip'))
$('profile').onchange = () => {
  const name = $('profile').value
  setDelivery(presetFor(name))
  update()
}
option($('club'), Object.keys(clubs))
const custom = new Option('Custom shot', 'custom')
custom.disabled = true
$('club').add(custom)
$('club').onchange = () => {
  const [speed, loft, spin] = clubs[$('club').value]
  Object.assign(settings, { speed, loft, spin, direction: 0, axis: 0 })
  update()
}
for (const [panel, keys] of Object.entries(controls))
  for (const key of keys) {
    const block = document.createElement('div')
    $(panel).append(block)
    if (key === 'engine' || key === 'surface') {
      block.className = 'labeled'
      block.innerHTML =
        '<label for="' +
        key +
        '">' +
        (key === 'engine' ? 'Flight engine' : 'Landing surface') +
        '</label><div class="selectrow"><select id="' +
        key +
        '"></select></div>'
      block.lastChild.append(icon('chevron'))
      const sel = $(key)
      if (key === 'engine') {
        sel.add(new Option('Arc Lab · Materials', 'Materials'))
        sel.add(new Option('Dimple · Legacy', 'Dimple'))
        sel.add(new Option('Cannon · Legacy', 'Cannon'))
      } else option(sel, Object.keys(surfaces))
      sel.onchange = () => {
        settings[key] = sel.value
        conditionsChanged()
      }
      edits[key] = () => {
        sel.value = settings[key]
      }
      continue
    }
    const apply = ['conditions', 'physics'].includes(panel) ? conditionsChanged : update
    const source = panel === 'delivery' ? delivery : settings
    const [label, unit] = fields[key],
      [min, max, step] = deliveryLimits[key] || limits[key]
    block.innerHTML =
      '<div class="fieldhead"><label for="' +
      key +
      '">' +
      label +
      '</label><div class="value"><input type="number" inputmode="decimal" aria-label="' +
      label +
      ' in ' +
      unit +
      '"><span class="unit">' +
      unit +
      '</span></div></div><input type="range" id="' +
      key +
      '">'
    const slider = $(key),
      number = block.querySelector('input[type=number]')
    Object.assign(slider, { min, max, step })
    Object.assign(number, { min, max, step: 'any' })
    if (key === 'gravity') number.style.width = '76px'
    number.onfocus = () => number.select()
    number.onkeydown = (e) => {
      if (e.key === 'Enter') number.blur()
      if (e.key === 'Escape') {
        number.value = source[key]
        number.blur()
      }
    }
    number.onchange = () => {
      if (number.value === '') {
        number.value = source[key]
        return
      }
      source[key] = Math.max(min, Math.min(max, Number(number.value)))
      apply()
    }
    slider.oninput = () => {
      source[key] = Number(slider.value)
      apply()
    }
    edits[key] = () => {
      number.value = Number(source[key].toFixed(panel === 'launch' ? 2 : 5))
      number.title = String(source[key])
      slider.value = source[key]
      paint(slider)
      slider.setAttribute('aria-valuetext', number.value + ' ' + unit)
    }
  }
function tip(id, content) {
  const p = document.createElement('p')
  p.className = 'tip'
  p.innerHTML = content
  $(id).append(p)
}
tip(
  'conditions',
  'Wind blows toward the selected angle. 0° is a tailwind, ±180° a headwind and +90° pushes right. The landing surface changes bounce and roll.',
)
tip(
  'physics',
  'Arc Lab uses the same contact and air physics as the Omniverse review. Coefficients are illustrative. Legacy options reproduce earlier comparisons.',
)
const metrics = {
  carry: ['Carry', 'yd'],
  total: ['Total', 'yd'],
  height: ['Apex', 'ft'],
  hang: ['Hang time', 's'],
  offline: ['Offline', 'yd'],
}
function results() {
  $('contactReport').hidden = !shot.ground
  if (shot.ground) {
    const { contacts } = shot.ground
    $('contactSummary').textContent =
      (shot.input.engine === 'Materials' ? 'Materials · ' : 'Experimental turf · ') +
      contacts.length +
      ' contacts · ' +
      contacts[0].velocity[2].toFixed(2) +
      ' m/s first rebound'
    $('contacts').replaceChildren(
      ...contacts.map((event, i) => {
        const row = document.createElement('div')
        const spin = (Math.hypot(...event.omega) * 30) / Math.PI
        row.textContent =
          i +
          1 +
          ' · ' +
          event.t.toFixed(3) +
          ' s  /  ' +
          event.velocity[2].toFixed(2) +
          ' m/s up  /  ' +
          Math.round(spin) +
          ' rpm  /  ' +
          event.absorbedJ.toFixed(3) +
          ' J lost'
        return row
      }),
    )
  }
  $('metrics').replaceChildren()
  for (const [k, [label, unit]] of Object.entries(metrics)) {
    const item = document.createElement('div')
    item.className = 'metric'
    const value = (s) => {
      const n = s[k],
        direction = k === 'offline' && Math.abs(n) >= 0.05 ? (n > 0 ? ' R' : ' L') : ''
      return [Math.abs(n).toFixed(k === 'hang' ? 2 : 1), unit + direction]
    }
    const [val, u] = value(shot)
    item.innerHTML =
      '<label>' + label + '</label><strong>' + val + '<small>' + u + '</small></strong>'
    item.firstChild.prepend(icon(k))
    if (pin) {
      const p = document.createElement('div')
      p.className = 'pinned'
      p.textContent = value(pin).join(' ')
      item.append(p)
    }
    $('metrics').append(item)
  }
  $('reference').hidden = $('comparison').hidden = !pin
  if (pin) {
    const changes = []
    const groundOnly =
      Math.abs(shot.carry - pin.carry) < 0.01 && Math.abs(shot.total - pin.total) > 0.05
    const diff = groundOnly ? shot.total - pin.total : shot.carry - pin.carry
    const compare = (before, after, keys) => {
      for (const key of keys) {
        if (before[key] === after[key]) continue
        const [label, u] = fields[key] || [key === 'engine' ? 'Engine' : 'Surface', '']
        const format = (x) => (typeof x === 'number' ? Number(x.toFixed(2)) : x)
        changes.push(label + ' ' + format(before[key]) + ' → ' + format(after[key]) + u)
      }
    }
    if (shot.delivery && pin.delivery) {
      if (Boolean(shot.delivery.chip) !== Boolean(pin.delivery.chip))
        changes.push(shot.delivery.chip ? 'Chip' : 'Full swing')
      if (shot.delivery.club !== pin.delivery.club)
        changes.push(pin.delivery.club + ' → ' + shot.delivery.club)
      if (strikeLabel(shot.delivery) !== strikeLabel(pin.delivery))
        changes.push('Strike ' + strikeLabel(pin.delivery) + ' → ' + strikeLabel(shot.delivery))
      compare(pin.delivery, shot.delivery, controls.delivery)
    } else if (shot.delivery || pin.delivery) {
      changes.push(
        (pin.delivery?.club || 'Ball launch') + ' → ' + (shot.delivery?.club || 'Ball launch'),
      )
    } else compare(pin.input, shot.input, controls.launch)
    compare(pin.input, shot.input, [...controls.conditions, ...controls.physics])
    changes.push(...conditionDiff(pin, shot))
    $('comparison').textContent = changes.length
      ? (diff > 0 ? '+' : '') +
        diff.toFixed(1) +
        (groundOnly ? ' yd total · ' : ' yd carry · ') +
        changes.join(' · ')
      : 'Shot pinned. Change a setting to compare both shots.'
  }
  $('pin').replaceChildren(icon(pin ? 'unpin' : 'pin'), pin ? 'Unpin' : 'Pin shot')
}
function pause() {
  playing = false
  cancelAnimationFrame(frame)
  $('toggle').replaceChildren(icon('play'))
  $('toggle').setAttribute('aria-label', 'Play')
  $('launchShot').replaceChildren(icon('play'), 'Play shot')
}
const clock = (value) => value.toFixed(2) + ' s'
function syncTimeline() {
  $('time').min = startTime()
  if (!shot) return
  $('time').max = endTime()
  $('duration').textContent = clock(endTime())
}
function seek(n, full = false) {
  time = Math.min(endTime(), Math.max(startTime(), n))
  preview = full
  $('time').value = time
  paint($('time'))
  $('elapsed').textContent = clock(time)
  $('time').setAttribute('aria-valuetext', clock(time))
  $('readout').hidden = full || inStudio()
  if (inStudio()) {
    studio.draw(time, full && time < 0)
    const events = eventTimes()
    for (const button of eventButtons)
      button.classList.toggle('atEvent', Math.abs(time - events[button.dataset.event]) < 0.001)
    return
  }
  if (!full) {
    const q = sample(shot.path, time)
    const stage =
      time >= shot.end.t ? 'Rest' : time < shot.hang ? 'Flight' : q.z > 0.001 ? 'Bounce' : 'Roll'
    $('readout').textContent =
      stage +
      ' · ' +
      (stage === 'Rest' ? 0 : q.speed / mph).toFixed(1) +
      ' mph · ' +
      (q.z / foot).toFixed(1) +
      ' ft'
  }
  if (!inspect) scene.draw(full ? null : time)
}
function busy(value) {
  for (const id of [
    'saveTest',
    'saveFromLibrary',
    'pin',
    'export',
    'launchShot',
    'jsonTest',
    'manualMode',
    'clubMode',
    'materials',
  ])
    $(id).disabled = value
  $('display').inert = value
  $('predict').textContent = value
    ? 'Predicting…'
    : predicting
      ? 'Prediction on · Exit comparison'
      : 'Predict TrackMan'
  $('predict').setAttribute('aria-pressed', predicting)
  $('board').style.opacity = value ? '.45' : ''
}
async function update(frozen = null, changed = true, sourceOverride) {
  studio?.leavePortrait()
  pending?.abort()
  pending = null
  busy(false)
  const recorded =
    !predicting &&
    !frozen &&
    (spinComparison(shot, pin, trackman) ||
      (!shot && spinComparison(library.active()?.current, pin, trackman)))
  const keepReference = recorded && controls.launch.every((k) => settings[k] === pin.input[k])
  if (hasModel && recorded && !keepReference) predicting = true

  pause()
  // Private calibrated comparisons have their own frozen benchmark settings.
  const benchmark = predicting || recorded
  $('engine').options[0].disabled = Boolean(benchmark)
  if (benchmark && settings.engine === 'Materials') settings.engine = 'Dimple'
  $('turf').parentElement.hidden = settings.engine === 'Materials'
  if (settings.engine === 'Materials') $('turf').checked = false
  for (const sync of Object.values(edits)) sync()
  const values = [settings.speed, settings.loft, settings.spin]
  $('club').value =
    (settings.direction === 0 &&
      settings.axis === 0 &&
      Object.keys(clubs).find((club) => clubs[club].every((value, i) => value === values[i]))) ||
    'custom'
  if (clubMode) showStrike(delivery, predicting ? null : pin)
  try {
    if (frozen) shot = frozen
    else if (!hasModel && (predicting || recorded)) {
      throw Error(
        'This comparison requires the private flight model. Restore it or close the test to experiment locally.',
      )
    } else if (predicting || keepReference) {
      const source =
        sourceOverride ??
        (clubMode ? impactShot(settings, delivery, (input) => ({ input })) : { input: settings })
      const task = new AbortController()
      pending = task
      busy(true)
      if (library.active()) $('restoreTest').disabled = false
      try {
        await new Promise((resolve) => setTimeout(resolve, 70))
        if (task.signal.aborted) return
        const result = await predict(
          {
            ...environment.options(),
            input: { ...source.input, engine: settings.engine },
            delivery: source.delivery,
            recorded: keepReference ? reference : undefined,
          },
          task.signal,
        )
        if (task.signal.aborted) return
        shot = unpackShot(result.current)
        pin = unpackShot(result.pinned)
        trackman = unpackShot(result.trackman)
        reference = result.reference
      } catch (e) {
        if (task.signal.aborted) return
        throw e
      } finally {
        if (!task.signal.aborted) {
          pending = null
          busy(false)
        }
      }
    } else {
      if (settings.engine === 'Materials') {
        const current = sourceOverride?.input ?? settings
        shot = materialShot(
          current,
          !sourceOverride && clubMode ? delivery : undefined,
          environment.options().atmosphere,
        )
        if (sourceOverride?.delivery) shot.delivery = sourceOverride.delivery
      } else
        shot = sourceOverride
          ? { ...environment.run(sourceOverride.input), delivery: sourceOverride.delivery }
          : clubMode
            ? impactShot(settings, delivery, environment.run)
            : environment.run(settings)
    }
  } catch (error) {
    $('board').hidden = true
    $('jsonTest').disabled = true
    $('warning').hidden = false
    $('warning').textContent = error.message
    shot = null
    $('contactReport').hidden = true
    library.refresh(changed)
    if (clubMode) {
      setView('Impact')
      drawImpact(delivery, null, pin)
      $('quickResult').textContent = error.message
    }
    $('metrics').replaceChildren()
    $('comparison').hidden = true
    $('reference').hidden = !pin
    $('display').inert = !clubMode
    $('display').style.opacity = clubMode ? '' : '.25'
    for (const el of $('views').children) el.disabled = true
    $('expand').disabled = !document.body.classList.contains('expanded')
    for (const id of ['launchShot', 'pin', 'export', 'materials']) $(id).disabled = true
    return
  }
  for (const el of $('views').children) el.disabled = false
  $('expand').disabled = false
  const compared = spinComparison(shot, pin, trackman)
  if (clubMode) drawImpact(delivery, compared ? pin : shot, compared ? null : pin)
  $('pin').hidden = compared
  $('current').textContent = compared
    ? reference?.prediction
      ? 'Predicted spin'
      : 'TrackMan spin'
    : 'Current'
  $('reference').textContent = compared ? 'Dimple' : 'Pinned'
  renderComparison(shot, pin, trackman, reference)
  $('display').inert = false
  $('display').style.opacity = ''
  $('warning').hidden = true
  for (const id of ['launchShot', 'pin', 'export', 'materials']) $(id).disabled = false
  $('windinfo').lastElementChild.textContent = windLabel(settings.wind, settings.bearing)
  results()
  library.refresh(changed)
  syncTimeline()
  if (inStudio()) studio.set(shot, pin, reference, trackman)
  else if (!inspect) scene.show(shot, pin, reference, trackman)
  // Show the comparison immediately. Play still starts at address.
  seek(inStudio() ? replayPreview(shot, pin, trackman) : 0, true)
  return shot
}
function animate(now) {
  const delta = (Math.max(0, now - last) / 1000) * Number($('playbackSpeed').value)
  last = now
  seek(time + delta)
  if (time >= endTime()) pause()
  else frame = requestAnimationFrame(animate)
}
function play(fromStart) {
  studio?.leavePortrait()
  if (!shot || pending) return
  if (inspect) setView(view)
  if (playing && !fromStart) {
    pause()
    return
  }
  if (fromStart || preview || time >= endTime()) seek(startTime())
  cancelAnimationFrame(frame)
  playing = true
  last = performance.now()
  $('toggle').replaceChildren(icon('pause'))
  $('toggle').setAttribute('aria-label', 'Pause')
  $('launchShot').replaceChildren(icon('pause'), 'Pause shot')
  frame = requestAnimationFrame(animate)
  if (window.innerWidth <= 960 && !document.body.classList.contains('expanded'))
    $('display').scrollIntoView({ block: 'start' })
}
$('toggle').onclick = $('launchShot').onclick = () => play(false)
$('replay').onclick = () => play(true)
$('time').oninput = () => {
  pause()
  seek(+$('time').value)
}
function eventTimes() {
  return {
    start: address,
    ...swingEvents(sourceShot() ?? shot),
    impact: 0,
    apex: shot.apex.t,
    landing: shot.hang,
    rest: endTime(),
  }
}
function scrub(t) {
  if (!shot) return
  pause()
  seek(t)
}
const eventButtons = document.querySelectorAll('[data-event]')
for (const el of eventButtons) el.onclick = () => scrub(eventTimes()[el.dataset.event])
$('prev').onclick = () => scrub(time - 0.01)
$('next').onclick = () => scrub(time + 0.01)
$('pin').onclick = () => {
  pin = pin ? null : shot
  update(shot)
}
$('reset').onclick = () => {
  if (library.active()) return library.restoreOriginal()
  environment.reset()
  Object.assign(settings, editorDefaults)
  setDelivery(example)
  $('profile').selectedIndex = 0
  $('club').selectedIndex = 0
  scene.reset()
  studio?.reset()
  update()
}
for (const el of $('tabs').children)
  el.onclick = () => {
    for (const item of $('tabs').children) {
      item.setAttribute('aria-pressed', item === el)
      $(item.dataset.panel).hidden = item !== el
    }
  }
function ensureStudio() {
  if (!studio) {
    try {
      studio = createStudio($('course'), () => play(false), pause)
    } catch (error) {
      $('studioError').textContent = error.message
      $('studioError').hidden = false
      return
    }
  }
  return studio
}
function setView(next) {
  studio?.leavePortrait()
  const wasInspecting = inspect
  const wasStudio = inStudio()
  const isStudio = next === 'Studio'
  $('studioError').hidden = true
  if (isStudio && !ensureStudio()) return
  inspect = next === 'Impact'
  if (!inspect) view = next
  for (const item of $('views').children)
    item.setAttribute('aria-pressed', item.dataset.view === next)
  $('analysis').hidden = !inspect
  $('transport').hidden = inspect
  $('home').hidden = !isStudio
  $('windinfo').hidden = inspect || isStudio
  $('world').hidden = $('cinema').hidden = !isStudio
  $('display').classList.toggle('studio', isStudio)
  $('range').style.visibility = inspect || isStudio ? 'hidden' : ''
  syncTimeline()
  studio?.visible(isStudio)
  if (inspect) {
    pause()
    if (shot) seek(0, true)
    $('readout').hidden = true
  } else if (isStudio) {
    $('readout').hidden = true
    if (shot) {
      studio.set(shot, pin, reference, trackman)
      seek(preview ? replayPreview(shot, pin, trackman) : time, preview)
    }
  } else {
    if ((wasInspecting || wasStudio) && shot) scene.show(shot, pin, reference, trackman)
    scene.view(view)
    if (shot) seek(time, preview)
    $('readout').hidden = preview
  }
}
for (const el of $('views').children) el.onclick = () => setView(el.dataset.view)

function selectMode(impact, replay = false, frozen = null) {
  clubMode = impact
  document.body.classList.toggle('impact', impact)
  $('manualMode').setAttribute('aria-pressed', !impact)
  $('clubMode').setAttribute('aria-pressed', impact)
  $('impactView').hidden = $('launchData').hidden = !impact
  $('setupTitle').lastChild.textContent = impact ? 'Club setup' : 'Shot setup'
  $('dataTitle').textContent = impact ? 'Estimated flight' : 'Flight data'
  const clubTab = document.querySelector('[data-panel=delivery]')
  const ballTab = document.querySelector('[data-panel=launch]')
  clubTab.hidden = !impact
  ballTab.hidden = impact
  const first = impact ? clubTab : ballTab
  first.click()
  setView(replay || frozen ? flightView : impact ? 'Impact' : view)
  return update(frozen, !frozen)
}
function sourceShot() {
  return predicting || spinComparison(shot, pin, trackman) ? pin : shot
}
function switchInputs(impact) {
  if (!library.active() && !predicting) {
    location.hash = impact
      ? inStudio()
        ? 'studio'
        : 'impact'
      : inStudio()
        ? 'studio-launch'
        : 'launch'
    return
  }
  const source = sourceShot()
  if (!shot || !source) {
    if (!impact) selectMode(false, true)
    return
  }
  if (impact && !source.delivery) {
    pause()
    $('clubExperiment').dataset.target = 'standard'
    $('experimentClub').value = ''
    $('clubExperiment').showModal()
    return
  }
  Object.assign(settings, source.input)
  selectMode(impact, true, shot)
}
option($('experimentClub'), Object.keys(profiles))
$('keepLaunch').onclick = () => $('clubExperiment').close()
$('experimentForm').onsubmit = (e) => {
  e.preventDefault()
  $('clubExperiment').close()
  const club = $('experimentClub').value
  if ($('clubExperiment').dataset.target === 'engine') return openEngine(stock(club))
  setDelivery(stock(club))
  $('profile').value = club
  predicting = hasModel
  reference = pin = trackman = null
  selectMode(true, true)
}
$('manualMode').onclick = () => {
  if (clubMode) switchInputs(false)
}
$('clubMode').onclick = () => {
  if (!clubMode) switchInputs(true)
  else setView('Impact')
}
$('predict').hidden = !hasModel
$('predict').onclick = () => {
  const source = sourceShot()
  if (source && !pending && !clubMode) Object.assign(settings, source.input)
  predicting = !predicting
  if (!predicting) settings.engine = editorDefaults.engine
  if (!library.active())
    history.replaceState(
      null,
      '',
      predicting ? (clubMode ? '#predict-club' : '#predict') : clubMode ? '#impact' : '#launch',
    )
  reference = pin = trackman = null
  update(
    null,
    true,
    predicting && source ? { input: source.input, delivery: source.delivery } : undefined,
  )
}
$('seeImpact').onclick = () => {
  setView('Impact')
  $('display').scrollIntoView({ block: 'start' })
}
const courseLink = /^#(pebble|range|pins)(?:\/(map|[1-9]|1[0-8]))?$/
let previousHash
const explore = $('explore')
const mapMenu = $('mapMenu')
explore.hidden = !globalThis.ARC_PEBBLE
function openMap(hash) {
  previousHash = location.hash
  history.replaceState(null, '', hash)
  route()
}
if (globalThis.ARC_PRACTICE && mapMenu.showPopover) {
  explore.setAttribute('popovertarget', 'mapMenu')
  function positionMenu() {
    const bounds = explore.getBoundingClientRect()
    mapMenu.style.left =
      Math.max(8, Math.min(bounds.left, innerWidth - mapMenu.offsetWidth - 8)) + 'px'
    mapMenu.style.top = bounds.bottom + 7 + 'px'
  }
  mapMenu.ontoggle = () => {
    if (mapMenu.matches(':popover-open')) positionMenu()
  }
  window.addEventListener('resize', () => {
    if (mapMenu.matches(':popover-open')) positionMenu()
  })
  for (const link of mapMenu.querySelectorAll('a'))
    link.onclick = (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      mapMenu.hidePopover()
      openMap(link.hash)
    }
} else {
  // Keep one-click access with older players and browsers.
  mapMenu.hidden = true
  if (!globalThis.ARC_PRACTICE) {
    explore.title = 'Explore Pebble Beach'
    explore.setAttribute('aria-label', explore.title)
    explore.querySelector('span').textContent = 'Pebble Beach'
  }
  explore.onclick = () => openMap('#pebble')
}
function returnFromCourse() {
  if (courseLink.test(location.hash)) {
    history.replaceState(null, '', previousHash || location.pathname + location.search)
    if (previousHash === undefined || (!shot && !pending && $('warning').hidden)) route()
  }
  previousHash = undefined
}
async function route() {
  const hash = location.hash
  const course = hash.match(courseLink)
  const map = course?.[1]
  const data = map === 'pebble' ? globalThis.ARC_PEBBLE : globalThis.ARC_PRACTICE?.[map]
  if (course && data) {
    const number = Number(course[2])
    const target = number <= data.holes.length ? number : undefined
    ensureStudio()?.explore(map, target, course[2] === 'map', returnFromCourse)
    return
  }
  studio?.leaveCourse()
  if (course) {
    selectMode(false)
    $('studioError').hidden = false
    $('studioError').textContent =
      map === 'pebble'
        ? 'Exploring Pebble Beach requires the Unity v4 player.'
        : 'Exploring practice maps requires the Dimple v5 player.'
    return
  }
  if (hash === '#materials') {
    if (library.active()) $('leaveTest').click()
    history.replaceState(null, '', hash)
    predicting = false
    reference = pin = trackman = null
    Object.assign(settings, editorDefaults)
    environment.reset()
    setDelivery(example)
    $('profile').value = 'example'
    await selectMode(true)
    if (location.hash === hash && shot) {
      document.querySelector('[data-panel="physics"]').click()
      $('materials').click()
      history.replaceState(null, '', '#impact')
    }
    return
  }
  if (hash === '#engine' && globalThis.DimpleEngine) {
    if (library.active()) $('leaveTest').click()
    predicting = hasModel
    await selectMode(true, true)
    $('engineLab').click()
    return
  }
  if (hash === '#woods-2019' || studies.has(hash)) {
    if (library.active()) $('leaveTest').click()
    predicting = hasModel
    reference = pin = trackman = null
    history.replaceState(null, '', hash)
    if (studies.has(hash)) {
      const name = studies.get(hash)
      setDelivery(presetFor(name))
      $('profile').value = name
    }
    // A private comparison can be in flight when the user changes studies.
    // Only position the study after that exact shot has finished loading.
    const loaded = await selectMode(true, true)
    if (!loaded || loaded !== shot || location.hash !== hash) return
    if (hash === '#woods-2019') {
      if (globalThis.ARC_PORTRAIT) studio?.showPortrait()
      else {
        $('studioError').hidden = false
        $('studioError').textContent = 'The 2019 model requires the Unity v2 player.'
      }
    } else if (inStudio()) {
      studio.selectCamera('Line')
      $('playbackSpeed').value = '.25'
      seek(swingEvents(sourceShot()).top, true)
    }
    return
  }
  if (hasModel && ['#predict', '#predict-club'].includes(hash)) {
    if (library.active()) $('leaveTest').click()
    predicting = true
    history.replaceState(null, '', hash === '#predict-club' ? '#predict-club' : '#predict')
    selectMode(hash === '#predict-club', true)
    return
  }
  const direct = hash.match(/^#replay\/(archive-\d+|[a-f0-9-]{36}|example-\d+)$/)
  if (
    direct ||
    (!shot &&
      hasUnity &&
      document.body.dataset.library === 'private' &&
      ['#unity', '#studio', '#studio-launch'].includes(hash))
  ) {
    const opened = await library.resume(direct?.[1], hash)
    if (opened || location.hash !== hash) return
    if (!shot) selectMode(false)
    if (direct) {
      await library.browse()
      $('libraryError').hidden = false
      $('libraryError').textContent = 'This test is unavailable. Choose another from the library.'
    }
    return
  }
  if (['#tests', '#dimple', '#examples', '#strikes'].includes(hash)) {
    if (!shot) selectMode(false)
    library.browse({ '#dimple': 'archive', '#examples': 'examples', '#strikes': 'coverage' }[hash])
    return
  }
  const studioView = hash === '#studio' || hash === '#unity'
  const impact = hash === '#impact' || studioView
  if (library.active() || predicting) {
    if (impact !== clubMode) switchInputs(impact)
    return
  }
  selectMode(impact, studioView || hash === '#studio-launch')
}
window.onhashchange = route
$('home').onclick = () => {
  if (inStudio()) {
    studio.reset()
    return
  }
  scene.reset()
}
$('expand').onclick = () => {
  const expanded = document.body.classList.toggle('expanded')
  $('expand').replaceChildren(icon(expanded ? 'shrink' : 'expand'))
  $('expand').title = expanded ? 'Exit expanded view' : 'Expand view'
  $('expand').setAttribute('aria-label', $('expand').title)
  for (const el of document.querySelectorAll('header,aside,.results,#loadedTest,#board'))
    el.inert = expanded
}
$('guide').onclick = () => {
  pause()
  $('notes').showModal()
}
$('close').onclick = () => $('notes').close()
$('notes').onclick = (e) => {
  if (e.target === $('notes')) $('notes').close()
}
document.onkeydown = (e) => {
  if ($('pebble').open) return
  if (e.key === 'Escape' && document.body.classList.contains('expanded')) $('expand').click()
  if (
    e.code === 'Space' &&
    !e.repeat &&
    !document.querySelector('dialog[open]') &&
    !$('display').inert &&
    ['BODY', 'CANVAS'].includes(e.target.tagName)
  ) {
    e.preventDefault()
    play(false)
  }
}
$('export').onclick = () => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([csv(shot, pin, trackman, reference)], { type: 'text/csv' }),
  )
  link.download = pin ? 'arc-lab-comparison.csv' : 'arc-lab-shot.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function conditionsChanged() {
  const current = sourceShot()
  if (pending || !current || (!library.active() && !predicting)) return update()
  // Conditions change flight only. Retain the launch even for an imported
  // impact experiment whose delivery was solved by a different model.
  const input = { ...settings }
  for (const key of controls.launch) input[key] = current.input[key]
  update(null, true, { input, delivery: current.delivery })
}
const environment = setupConditions(pause, conditionsChanged)
setupMaterials(pause, sourceShot)
const library = setupLibrary({
  pause,
  shots: () => ({ shot, pin, trackman, reference }),
  restore(test, id) {
    engineMode(test.experiment)
    const frozen = unpackShot(test.current)
    pin = test.pinned ? unpackShot(test.pinned) : null
    trackman = test.trackman ? unpackShot(test.trackman) : null
    reference = test.reference
    predicting = Boolean(test.reference?.prediction)
    const source = spinComparison(frozen, pin, trackman) ? pin : frozen
    environment.reset(source)
    Object.assign(settings, source.input)
    setDelivery(source.delivery ?? example)
    $('profile').value = Object.keys(example).every((k) => delivery[k] === example[k])
      ? 'example'
      : delivery.chip
        ? 'chip'
        : delivery.club
    const mode = !!source.delivery
    history.replaceState(
      null,
      '',
      id && !id.startsWith('import-') ? '#replay/' + id : mode ? '#impact' : '#launch',
    )
    scene.reset()
    studio?.reset()
    selectMode(mode, true, frozen)
  },
  exit() {
    engineMode(null)
    reference = null
    predicting = false
    trackman = null
    pin = null
    environment.reset()
    Object.assign(settings, editorDefaults)
    setDelivery(example)
    $('profile').selectedIndex = 0
    history.replaceState(null, '', '#launch')
    selectMode(false)
  },
})
function engineMode(experiment) {
  document.body.classList.toggle('engineExperiment', !!experiment)
  $('engineLab').textContent = experiment ? 'Edit in Physics Lab' : 'Physics Lab'
  $('engineInfo').hidden = !experiment
  if (!experiment) return
  $('engineInfo').textContent = [
    engineSummary(experiment),
    globalThis.DimpleEngine
      ? 'Save test to keep these settings and paths.'
      : 'Frozen replay. Open the shared engine to edit this test.',
  ].join('\n')
}
$('engineLab').hidden = !globalThis.DimpleEngine
$('engineLab').onclick = () => {
  pause()
  const original = sourceShot()?.delivery
  if (!original && !library.active()?.experiment) {
    $('clubExperiment').dataset.target = 'engine'
    $('experimentClub').value = ''
    $('clubExperiment').showModal()
    return
  }
  openEngine(original)
}
function openEngine(original) {
  const api = globalThis.DimpleEngine
  let config = library.active()?.experiment
  if (!config && original) {
    config = api.preset(original.club)
    for (const key of Object.keys(config.delivery)) config.delivery[key] = original[key]
    if (original.chip) config.delivery.chip = true
    for (const key of ['wind', 'bearing', 'drag', 'lift', 'decay', 'surface'])
      config.settings[key] = settings[key]
    config.settings.drag = Math.max(30, config.settings.drag)
    const a = environment.options().atmosphere
    if (a)
      Object.assign(config.settings, {
        altitude: Math.max(-400, Math.min(4500, a.altitudeM ?? 0)),
        pressure: a.pressureHpa ?? 0,
        temperature: a.temperatureC,
        humidity: a.humidityPct,
        shear: a.shearExponent,
      })
  }
  const editor = $('engineEditor')
  api.mount($('engineRoot'), {
    config,
    onFit: requestAero,
    onClose: () => editor.close(),
    async onApply(config, r) {
      const reference = await requestDelivery(api.localFromCenter(r.delivery))
      const test = api.experiment(config, r, reference)
      library.showExperiment(test)
      editor.close()
      $('board').scrollIntoView({ block: 'start' })
    },
  })
  editor.showModal()
}
route()
