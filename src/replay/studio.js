import * as T from 'three'
import { ballRadius, sample, foot, mph, yard } from '../physics.js'
import { ballAt, worldPoint, swingFor, phaseAt, address } from './motion.js'
import { course } from './course.js'
import { golfer } from './golfer.js'
import { createUnityReplay, framesFor } from './unity.js'
import { referenceTrail } from './reference-trail.js'
import { CameraRig, bindControls } from './camera.js'

const $ = (id) => document.getElementById(id)
function trace(scene, color) {
  const material = new T.LineBasicMaterial({ color, transparent: true, opacity: 0.9, fog: false })
  const line = new T.Line(new T.BufferGeometry(), material)
  const tip = new T.Vector3()
  scene.add(line)
  let samples = [],
    lastTime
  return {
    set(shot) {
      lastTime = undefined
      line.geometry.dispose()
      samples = shot?.path || []
      line.geometry = new T.BufferGeometry().setFromPoints(samples.map(worldPoint))
      line.visible = !!shot
    },
    reveal(t, enabled) {
      line.visible = enabled && samples.length > 0
      if (!line.visible || t === lastTime) return
      lastTime = t
      const positions = line.geometry.attributes.position
      // Restore the previously interpolated tip before changing direction.
      const previous = line.geometry.drawRange.count - 1
      if (samples[previous]) {
        tip.copy(worldPoint(samples[previous]))
        positions.setXYZ(previous, tip.x, tip.y, tip.z)
      }
      let index = samples.findIndex((p) => p.t >= t)
      if (index === -1) index = samples.length - 1
      tip.copy(worldPoint(sample(samples, t)))
      positions.setXYZ(index, tip.x, tip.y, tip.z)
      positions.needsUpdate = true
      line.geometry.setDrawRange(0, index + 1)
    },
  }
}

export function createStudio(canvas, onSpace) {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false })
  if (!context)
    throw Error('WebGL 2 is unavailable. Enable hardware acceleration or try the range view.')
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  course(scene)
  const player = golfer()
  scene.add(player.root)
  const camera = new T.PerspectiveCamera(41, 1, 0.012, 3900)
  const ball = new T.Mesh(
    new T.SphereGeometry(ballRadius, 24, 16),
    new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }),
  )
  ball.castShadow = true
  scene.add(ball)
  const shade = new T.Mesh(
    new T.CircleGeometry(0.028, 18),
    new T.MeshBasicMaterial({ color: 0x152a19, transparent: true }),
  )
  shade.rotation.x = -Math.PI / 2
  scene.add(shade)
  const current = trace(scene, 0xc4ff65),
    reference = trace(scene, 0x58bcff)
  const drawReference = referenceTrail($('referenceTrail'))
  const rig = new CameraRig()
  const unity = createUnityReplay(() => draw(time))
  let shot,
    swing,
    pinned,
    trackman,
    target,
    frames,
    time = address,
    active = false,
    trails = true
  function sync() {
    $('camera').value = rig.mode
    $('roam').hidden = $('track').hidden = rig.mode !== 'Free'
    $('track').setAttribute('aria-pressed', rig.lock)
    $('lensHint').textContent =
      rig.mode === 'Free' ? 'WASD · Q/E · Shift' : 'Drag to orbit · Scroll to zoom'
  }
  function render() {
    if (!active || !shot || !canvas.clientWidth || !canvas.clientHeight) return
    rig.update(shot, time, camera.aspect)
    camera.position.copy(rig.eye)
    camera.lookAt(rig.aim)
    camera.updateMatrixWorld()
    const point = ball.position.clone().project(camera)
    const marker = $('locator')
    marker.hidden =
      point.z > 1 ||
      point.z < -1 ||
      Math.abs(point.x) > 1 ||
      Math.abs(point.y) > 1 ||
      rig.eye.distanceTo(ball.position) < 2.1
    if (!marker.hidden) {
      marker.style.left = 50 * (point.x + 1) + '%'
      marker.style.top = 50 * (1 - point.y) + '%'
    }
    drawReference(trackman, camera, time, trails, canvas.clientWidth, canvas.clientHeight)
    if (unity?.draw(frames, time, rig, camera.fov, trails)) return
    player.draw(swing(time), time)
    current.reveal(time, trails)
    reference.reveal(time, trails)
    renderer.render(scene, camera)
  }
  function resize() {
    if (!active || !canvas.clientWidth || !canvas.clientHeight) return
    renderer.setPixelRatio(Math.min(1.65, devicePixelRatio || 1))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    camera.aspect = canvas.clientWidth / canvas.clientHeight
    camera.updateProjectionMatrix()
    render()
  }
  new ResizeObserver(resize).observe(canvas)
  const stop = bindControls(canvas, rig, render, sync, onSpace)
  function draw(t) {
    if (!shot || !active) return
    time = t
    const p = sample(shot.path, time)
    const position = ballAt(shot, time)
    ball.position.copy(position)
    shade.position.set(position.x, 0.003, position.z)
    shade.material.opacity = 0.53 / (1 + p.z * 1.8)
    shade.scale.setScalar(Math.min(4, 1 + p.z * 2))
    $('phase').textContent = phaseAt(shot, t)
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
    useUnity() {
      unity?.select(true)
    },
    set(s, pin, goal, full) {
      if (shot === s && pinned === pin && target === goal && trackman === full) return
      trackman = full
      shot = s
      pinned = pin
      target = goal
      swing = swingFor(s)
      if (unity) frames = framesFor(s, pin, goal, swing)
      current.set(s)
      reference.set(pin)
    },
    visible(value) {
      active = value
      unity?.visible(value)
      if (!active) stop()
      else resize()
    },
    reset() {
      rig.reset()
      sync()
      render()
    },
    draw,
  }
}
