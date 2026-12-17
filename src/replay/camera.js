import { Vector3, MathUtils } from 'three'
import { ballAt, smooth } from './motion.js'
const vec = (...a) => new Vector3(...a)
const { clamp } = MathUtils
const up = vec(0, 1, 0)
const limit = (p) => {
  p.y = clamp(p.y, 0.035, 1400)
  p.x = clamp(p.x, -1700, 1700)
  p.z = clamp(p.z, -1700, 1700)
  return p
}
function forward(yaw, pitch) {
  return vec(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch))
}

// Always evaluate from shot time. Seeking backwards, pausing and changing
// playback speed therefore produce the same automatic camera at a given frame.
export function framing(mode, shot, t, ratio) {
  // These cameras inspect a fixed sculpture at the origin, independently of the shot.
  if (mode === 'Portrait' || mode === 'Rear' || mode === 'Face') {
    const detail = mode === 'Face'
    const target = detail ? vec(0.075, 1.65, -0.082) : vec(0, 1.05, 0)
    const offset =
      mode === 'Rear'
        ? vec(-3.36, 0.25, 0)
        : detail
          ? vec(0.89, 0.097, -0.17)
          : vec(3.4, 0.19, -0.28)
    return {
      target,
      offset: offset.multiplyScalar(
        Math.max(ratio < 1.25 ? 1.2 : 1, (detail ? 0.9 : 0.57) / ratio),
      ),
    }
  }
  if (mode === 'Line')
    return {
      target: vec(0, 1.21, -0.68),
      offset: vec(-3.79, 0, 0).multiplyScalar(Math.max(1, 0.85 / ratio)),
    }
  const ball = ballAt(shot, t)
  const distance = ratio < 1.15 ? 1.26 : 1
  const center = vec(0.38, 0.97, -0.28)
  const tee = vec(-3.18, 1.45, 1.33).sub(center).multiplyScalar(distance)
  if (mode === 'Golfer')
    return {
      target: vec(0.02, 1.14, -0.55),
      offset: vec(0, 0, 4.1).multiplyScalar(Math.max(1, 1.2 / ratio)),
    }
  if (mode === 'Ball') return { target: ball, offset: vec(-0.38, 0.23, 0.82) }
  if (mode === 'Tee') return { target: center, offset: tee }
  const mix = smooth(t, 0, 1)
  const past = ballAt(shot, t - 0.38)
  const dx = ball.x - past.x,
    dz = ball.z - past.z
  const length = Math.hypot(dx, dz)
  const yaw = Math.atan2(dz + ball.z * 0.07, dx + ball.x * 0.07) - 0.32
  const behind = (8 + length * 0.9) * distance
  const offset = vec(-behind * Math.cos(yaw), 2.75 + 0.095 * ball.y, -behind * Math.sin(yaw))
  const anchor = ball.clone().add(
    center
      .clone()
      .sub(ballAt(shot, 0))
      .multiplyScalar(1 - smooth(t, 0, 0.36)),
  )
  const camera = center.clone().add(tee).lerp(ball.clone().add(offset), mix)
  return { target: anchor, offset: camera.sub(anchor) }
}
export class CameraRig {
  constructor() {
    this.eye = vec()
    this.aim = vec()
    this.reset('Follow')
  }
  reset(mode = this.mode) {
    this.mode = mode
    this.yaw = 0
    this.pitch = 0
    this.zoom = 1
    this.lock = false
    if (mode === 'Free') {
      this.eye.set(-3.45, 1.32, 1.5)
      this.lookAt(vec(0, 0.88, -0.5))
    }
  }
  lookAt(point) {
    const dir = point.clone().sub(this.eye).normalize()
    this.yaw = Math.atan2(dir.z, dir.x)
    this.pitch = Math.asin(dir.y)
  }
  select(mode) {
    if (mode === 'Free' && this.mode !== 'Free') {
      this.zoom = 1
      this.lock = false
      this.lookAt(this.aim)
      this.mode = 'Free'
    } else this.reset(mode)
  }
  turn(x, y) {
    if (this.mode === 'Free') {
      this.lock = false
      this.yaw += x
      this.pitch = clamp(this.pitch - y, -1.55, 1.55)
    } else {
      this.yaw -= x
      this.pitch = clamp(this.pitch + y, -1.5, 1.5)
    }
  }
  dolly(amount) {
    if (this.mode === 'Free') {
      limit(this.eye.addScaledVector(this.aim.clone().sub(this.eye).normalize(), -amount * 5))
    } else this.zoom = clamp(this.zoom * Math.exp(amount), 0.055, 32)
  }
  move(right, rise, ahead, distance) {
    const front = this.aim.clone().sub(this.eye).normalize()
    const side = front.clone().cross(up).normalize()
    const step = front.multiplyScalar(ahead).addScaledVector(side, right)
    step.y += rise
    if (step.length() > 1) step.normalize()
    limit(this.eye.addScaledVector(step, distance))
  }
  update(shot, t, aspect) {
    if (this.mode === 'Free') {
      if (this.lock) this.lookAt(ballAt(shot, t))
      this.aim.copy(this.eye).add(forward(this.yaw, this.pitch))
    } else {
      const { offset, target } = framing(this.mode, shot, t, aspect)
      const radius = clamp(offset.length() * this.zoom, 0.085, 1150)
      const pitch = clamp(Math.asin(offset.y / offset.length()) + this.pitch, -1.55, 1.55)
      const yaw = Math.atan2(offset.z, offset.x) + this.yaw
      this.aim.copy(target)
      this.eye.copy(target).addScaledVector(forward(yaw, pitch), radius)
      limit(this.eye)
    }
    return this
  }
}

export function bindControls(canvas, rig, render, sync, onSpace, canFly = () => true) {
  let request = 0,
    last = 0
  const dialog = canvas.closest('dialog')
  const down = new Set(),
    touches = new Map()
  const held = (key) => Number(down.has(key))
  function run(now) {
    request = 0
    if (!down.size) return
    const dt = clamp((now - last) / 1000, 0, 0.06)
    last = now
    const x = held('ArrowRight') - held('ArrowLeft'),
      y = held('ArrowDown') - held('ArrowUp')
    if (x || y) rig.turn(x * dt * 1.55, y * dt * 1.55)
    if (rig.mode === 'Free')
      rig.move(
        held('KeyD') - held('KeyA'),
        held('KeyE') - held('KeyQ'),
        held('KeyW') - held('KeyS'),
        dt * (held('ShiftLeft') || held('ShiftRight') ? 65 : 6),
      )
    render()
    request = requestAnimationFrame(run)
  }
  function start(key) {
    down.add(key)
    if (!request) {
      last = performance.now()
      request = requestAnimationFrame(run)
    }
  }
  function stop() {
    down.clear()
    touches.clear()
    cancelAnimationFrame(request)
    request = 0
  }
  window.addEventListener('blur', stop)
  canvas.onblur = stop
  const free = () => {
    if (rig.mode !== 'Free') {
      rig.select('Free')
      sync()
    }
  }
  canvas.onkeydown = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'Space') {
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) onSpace()
      return
    }
    if (!/^(Key[WASDEQ]|Shift(Left|Right)|Arrow(Left|Right|Up|Down))$/.test(e.code)) return
    e.preventDefault()
    if (e.code.startsWith('Key')) {
      if (!canFly()) return
      free()
    }
    start(e.code)
  }
  // Keep movement keys usable after pressing the transport controls.
  window.addEventListener('keydown', (e) => {
    if (
      e.target === canvas ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      canvas.closest('[hidden], [inert]') ||
      (dialog ? !dialog.open : document.querySelector('dialog[open]')) ||
      !/^(Key[WASDEQ]|Shift(Left|Right))$/.test(e.code)
    )
      return
    if (
      e.target !== document.body &&
      !e.target.closest('#display button, #launchShot, #pebble button')
    )
      return
    canvas.focus({ preventScroll: true })
    canvas.onkeydown(e)
  })
  window.addEventListener('keyup', (e) => down.delete(e.code))
  for (const item of (dialog ?? document.getElementById('roam')).querySelectorAll('[data-move]')) {
    const key = item.dataset.move
    function nudge(distance) {
      rig.move(
        Number(key === 'KeyD') - Number(key === 'KeyA'),
        Number(key === 'KeyE') - Number(key === 'KeyQ'),
        Number(key === 'KeyW') - Number(key === 'KeyS'),
        distance,
      )
      render()
    }
    item.onpointerdown = (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      item.setPointerCapture(e.pointerId)
      nudge(0.12)
      start(key)
    }
    item.onlostpointercapture = () => down.delete(key)
    item.onclick = (e) => {
      if (e.detail === 0) nudge(0.3)
    }
  }
  const separation = () => {
    const [a, b] = touches.values()
    return Math.hypot(b.x - a.x, b.y - a.y)
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(e.pointerId)
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  canvas.onlostpointercapture = (e) => touches.delete(e.pointerId)
  canvas.onpointermove = (e) => {
    const pt = touches.get(e.pointerId)
    if (!pt) return
    const before = touches.size > 1 ? separation() : 0
    const dx = e.clientX - pt.x,
      dy = e.clientY - pt.y
    pt.x = e.clientX
    pt.y = e.clientY
    if (before) {
      const [a, b] = touches.values()
      const bounds = canvas.getBoundingClientRect()
      rig.dolly(
        (before - separation()) * 0.007,
        (a.x + b.x) / 2 - bounds.left,
        (a.y + b.y) / 2 - bounds.top,
      )
    } else {
      const locked = rig.lock
      rig.turn(dx * 0.005, dy * 0.005)
      if (locked) sync()
    }
    render()
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey && e.deltaMode !== 0) return
      e.preventDefault()
      rig.dolly(
        clamp(e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.0018), -0.55, 0.55),
        e.offsetX,
        e.offsetY,
      )
      render()
    },
    { passive: false },
  )
  if (!dialog)
    canvas.ondblclick = () => {
      rig.reset()
      sync()
      render()
    }
  return stop
}
