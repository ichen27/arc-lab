import { createExplorer } from './explorer.js'
import { spinComparison } from '../comparison.js'
import { PerspectiveCamera } from 'three'
import { sample, foot, mph, yard } from '../physics.js'
import { ballAt, swingFor, swingFamily, phaseAt, address } from './motion.js'
import { createUnityReplay, framesFor, portraitFrame } from './unity.js'
import { referenceTrail } from './reference-trail.js'
import { CameraRig, bindControls } from './camera.js'

const $ = (id) => document.getElementById(id)
// Unity owns the only 3D scene. This camera projects the comparison guide.
export function createStudio(canvas, onSpace, pause) {
  const camera = new PerspectiveCamera(41, 1, 0.012, 3900)
  const drawReference = referenceTrail($('referenceTrail'))
  const rig = new CameraRig()
  let explorer
  const exploring = () => $('pebble').open
  const unity = createUnityReplay(() => (exploring() ? explorer.draw() : draw(time)))
  let shot,
    motionSource,
    pinned,
    trackman,
    target,
    frames,
    time = address,
    active = false,
    trails = true,
    previewPaths = false,
    solo = null
  const keys = [$('pinKey'), $('shotKey'), $('orangeKey')]
  function isolate(button) {
    solo = button
    for (const key of keys) {
      key.disabled = !pinned && !trackman
      key.setAttribute('aria-pressed', key === solo)
      key.title = key.disabled
        ? ''
        : key === solo
          ? 'Show all paths'
          : 'Show only ' + key.textContent
    }
  }
  for (const button of keys)
    button.onclick = () => {
      isolate(solo === button ? null : button)
      render()
    }
  let previousRig
  const portraitCameras = document.querySelectorAll('[data-portrait]')
  const inspecting = () => Boolean(previousRig)
  function sync() {
    for (const button of portraitCameras)
      button.setAttribute('aria-pressed', button.dataset.portrait === rig.mode)
    $('portraitNotes').hidden = $('portraitControls').hidden = !inspecting()
    $('lenses').hidden = $('events').hidden = inspecting()
    $('display').classList.toggle('portrait', inspecting())
    document.body.classList.toggle('viewingModel', inspecting())
    $('camera').value = rig.mode
    $('roam').hidden = $('track').hidden = rig.mode !== 'Free'
    $('track').setAttribute('aria-pressed', rig.lock)
    $('lensHint').textContent =
      rig.mode === 'Free' ? 'WASD · Q/E · Shift' : 'Drag to orbit · Scroll to zoom'
  }
  function render() {
    if (exploring() || !active || !shot || !canvas.clientWidth || !canvas.clientHeight) return
    rig.update(shot, time, camera.aspect)
    if (inspecting()) {
      $('locator').hidden = $('pathKey').hidden = $('referenceTrail').hidden = true
      unity.draw(portraitFrame, rig, camera.fov)
      return
    }
    camera.position.copy(rig.eye)
    camera.lookAt(rig.aim)
    camera.updateMatrixWorld()
    const position = ballAt(shot, time)
    const point = position.clone().project(camera)
    const marker = $('locator')
    marker.hidden =
      point.z > 1 ||
      point.z < -1 ||
      Math.abs(point.x) > 1 ||
      Math.abs(point.y) > 1 ||
      rig.eye.distanceTo(position) < 2.1
    if (!marker.hidden) {
      marker.style.left = 50 * (point.x + 1) + '%'
      marker.style.top = 50 * (1 - point.y) + '%'
    }
    // Unity normally draws blue and green. Use the projected layer for a
    // single selected path or a paused preview before the launch.
    const preview = previewPaths && !!(pinned || trackman)
    const ready = unity.draw(frames, time, rig, camera.fov, trails && !solo && !preview)
    $('pathKey').hidden = !ready || !trails
    if (!ready) marker.hidden = true
    drawReference(
      trackman,
      camera,
      time,
      ready && trails,
      canvas.clientWidth,
      canvas.clientHeight,
      { pinned, current: shot, preview, solo: solo?.id },
    )
  }
  function resize() {
    if (!active || !canvas.clientWidth || !canvas.clientHeight) return
    camera.aspect = canvas.clientWidth / canvas.clientHeight
    camera.updateProjectionMatrix()
    render()
  }
  new ResizeObserver(resize).observe(canvas)
  const stop = bindControls(canvas, rig, render, sync, onSpace, () => !inspecting())
  function showPortrait(mode = 'Portrait') {
    if (!globalThis.ARC_PORTRAIT || !active) return
    pause()
    stop()
    if (!previousRig) previousRig = { ...rig, eye: rig.eye.clone(), aim: rig.aim.clone() }
    rig.reset(mode)
    sync()
    draw(time)
  }
  function leavePortrait() {
    if (!inspecting()) return
    stop()
    Object.assign(rig, previousRig)
    previousRig = null
    if (location.hash === '#woods-2019') history.replaceState(null, '', '#studio')
    sync()
    draw(time)
  }
  $('showPortrait').hidden = !globalThis.ARC_PORTRAIT
  $('showPortrait').onclick = () => showPortrait()
  $('leavePortrait').onclick = leavePortrait
  for (const button of portraitCameras) button.onclick = () => showPortrait(button.dataset.portrait)
  function draw(t, preview = previewPaths) {
    if (!shot || !active) return
    time = t
    previewPaths = preview
    if (inspecting()) {
      $('phase').textContent = 'Tiger Woods · 2019'
      $('telemetry').textContent = 'Static finish'
      render()
      return
    }
    const p = sample(shot.path, time)
    $('phase').textContent = phaseAt(shot, t, motionSource)
    const speed = t < 0 || t >= shot.end.t ? 0 : p.speed / mph
    $('telemetry').textContent =
      speed.toFixed(1) +
      ' mph · ' +
      (p.z / foot).toFixed(1) +
      ' ft · ' +
      (Math.hypot(p.x, p.y) / yard).toFixed(1) +
      ' yd'
    render()
  }
  $('camera').onchange = (e) => {
    rig.select(e.target.value)
    sync()
    render()
    canvas.focus({ preventScroll: true })
  }
  $('track').onclick = () => {
    rig.lock = !rig.lock
    sync()
    render()
    canvas.focus({ preventScroll: true })
  }
  $('trails').onclick = () => {
    trails = !trails
    $('trails').setAttribute('aria-pressed', trails)
    draw(time)
  }
  $('closer').onclick = () => {
    rig.dolly(-0.25)
    render()
  }
  $('farther').onclick = () => {
    rig.dolly(0.25)
    render()
  }
  sync()
  return {
    showPortrait,
    leavePortrait,
    explore(map, hole, overview, onClose) {
      pause()
      stop()
      explorer ??= createExplorer(unity, () => {
        unity.visible(active)
        onClose()
      })
      explorer.open(map, hole, overview)
      unity.visible(true)
    },
    leaveCourse() {
      explorer?.close()
    },
    selectCamera(mode) {
      rig.select(mode)
      sync()
      render()
    },
    set(s, pin, goal, full) {
      if (shot === s && pinned === pin && target === goal && trackman === full) return
      trackman = full
      shot = s
      pinned = pin
      target = goal
      const calibrated = spinComparison(s, pin, full)
      const contact = s.profile === 'Free head v1'
      $('pinKey').hidden = !pin
      $('pinKey').textContent =
        calibrated || pin?.profile === 'Dimple calibrated'
          ? 'Dimple'
          : pin?.profile === 'Dimple range v1'
            ? 'Range'
            : 'Pinned'
      $('shotKey').textContent = calibrated
        ? goal?.prediction
          ? 'Predicted spin'
          : 'TrackMan spin'
        : contact
          ? 'Free head'
          : pin || full
            ? 'Current'
            : 'Single shot'
      $('orangeKey').textContent = goal?.prediction ? 'Predicted launch' : 'Full TrackMan'
      $('orangeKey').hidden = !full
      isolate(null)
      motionSource = calibrated && pin.delivery ? pin : s
      const family = swingFamily(motionSource)
      if (globalThis.ARC_WOODS) $('lensHint').title = 'Tiger Woods · 2019 · ' + family
      frames = framesFor(s, pin, goal, swingFor(motionSource), family === 'Chip')
    },
    visible(value) {
      active = value
      unity.visible(value || exploring())
      if (!active) stop()
      else resize()
    },
    reset() {
      if (inspecting()) return showPortrait()
      rig.reset('Follow')
      isolate(null)
      trails = true
      $('trails').setAttribute('aria-pressed', 'true')
      sync()
      render()
    },
    draw,
  }
}
