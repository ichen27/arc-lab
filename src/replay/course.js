// One north-up metre grid throughout. Unity samples the terrain beneath the camera.
const rad = Math.PI / 180
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi))
const heading = (a, b) => Math.atan2(b.x - a.x, a.y - b.y) / rad

function distanceToRoute({ x, y }, route) {
  let distance = Infinity
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1],
      b = route[i],
      dx = b.x - a.x,
      dy = b.y - a.y
    const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
    distance = Math.min(distance, Math.hypot(x - a.x - t * dx, y - a.y - t * dy))
  }
  return distance
}

export class CourseCamera {
  mode = 'Free'
  constructor(map, scene = 'pebble') {
    this.resize(1280, 800)
    this.setMap(map, scene)
  }
  setMap(map, scene, hole, overview = false) {
    this.map = map
    this.scene = scene
    this.practice = scene !== 'pebble'
    const initial = { pebble: 7, range: 3, pins: 5 }[scene]
    this.jump(overview ? 'Overview' : 'Aerial', hole ?? initial)
  }
  get route() {
    return this.map.holes[this.frame.hole - 1].route
  }
  get overhead() {
    return this.frame.pitch === -90
  }
  get ceiling() {
    if (!this.overhead) return 5000
    return Math.min(5000, this.span / (2 * Math.tan((this.frame.fov * rad) / 2)))
  }
  get span() {
    // The long practice layouts need clearance below the map picker and
    // above the camera controls, especially when the phone is horizontal.
    if (this.practice) {
      const padding = this.h <= 530 ? 72 : 118
      const usable = Math.max(this.h * 0.5, this.h - 2 * padding)
      return Math.max(
        (this.map.height * this.h) / usable,
        (1.06 * this.map.width * this.h) / this.w,
      )
    }
    return 1.06 * Math.max(this.map.height, (this.map.width * this.h) / this.w)
  }
  get scale() {
    return this.h / (2 * this.frame.height * Math.tan((this.frame.fov * rad) / 2))
  }
  resize(w, h) {
    this.w = w
    this.h = h
    if (this.preset === 'Overview' || this.preset === 'Aerial') this.jump(this.preset)
    else if (this.frame) this.limit()
  }
  jump(preset, hole = this.frame.hole) {
    const { width, height, holes } = this.map
    const { route } = holes[hole - 1]
    const tee = route[0],
      pin = route.at(-1)
    this.preset = preset
    if (preset === 'Overview') {
      // Fit both axes, even on a portrait phone. North stays at the top.
      const span = this.span
      const fov = clamp((2 * Math.atan(span / 10000)) / rad, 62, 80)
      this.frame = {
        hole,
        east: width / 2,
        south: height / 2,
        height: Math.min(5000, span / (2 * Math.tan((fov * rad) / 2))),
        yaw: 0,
        pitch: -90,
        fov,
      }
      return
    }
    const green = preset === 'Green',
      aerial = preset === 'Aerial'
    const length = Math.hypot(tee.x - pin.x, tee.y - pin.y)
    // Back up along the final approach instead of looking across a
    // dogleg from the first tee. Keep the selected flag in the centre
    // of narrow views while revealing more of the coast on a wide screen.
    const approach = heading(route.at(-2), pin)
    const offset = clamp((this.w / this.h - 0.5) * 10, 0, 14)
    const yaw = aerial ? approach + offset : green ? approach : heading(tee, route[1])
    const target = green || aerial ? pin : tee
    const aerialDistance = this.practice
      ? clamp(length * 0.72, 40, 174)
      : clamp(length * 0.67, 73, 224)
    const distance = green ? (this.practice ? 19 : 24) : aerial ? aerialDistance : 5.8
    this.frame = {
      hole,
      east: target.x - Math.sin(yaw * rad) * distance,
      south: target.y + Math.cos(yaw * rad) * distance,
      height: green ? 7 : aerial ? distance * 0.53 : 2.25,
      yaw,
      pitch: green ? -14 : aerial ? -33 : -10,
      fov: aerial ? 60 : 51,
    }
    this.limit()
    if (aerial) {
      // A field edge can shorten the offset. Aim from the actual eye.
      const eye = { x: this.frame.east, y: this.frame.south }
      this.frame.yaw = (heading(eye, pin) + 360) % 360
    }
  }
  limit(travel = false) {
    const p = this.frame
    p.height = clamp(p.height, this.overhead ? 30 : 1.7, this.ceiling)
    if (this.overhead) {
      // Leave a small gutter at the edge for dragging and pinch gestures.
      // Beyond that, avoid panning the survey out of the viewport.
      const pan = (value, size, pixels) => {
        const half = pixels / (2 * this.scale)
        const margin = Math.max(0, Math.min(half, size - half) - 16 / this.scale)
        return clamp(value, margin, size - margin)
      }
      p.east = pan(p.east, this.map.width, this.w)
      p.south = pan(p.south, this.map.height, this.h)
    } else {
      p.east = clamp(p.east, 0, this.map.width)
      p.south = clamp(p.south, 0, this.map.height)
    }
    p.yaw = ((p.yaw % 360) + 360) % 360
    if (travel && !this.overhead && p.height < 55)
      p.hole = this.practice
        ? this.nearest({ x: p.east, y: p.south }, 4, 18)
        : this.nearest({ x: p.east, y: p.south }, 35, 35)
  }
  // Select the detailed mesh by proximity to the entire route. A margin
  // prevents repeated rebuilds while flying along the edge between two holes.
  nearest(point, margin = 0, radius = Infinity) {
    // Practice routes share one tee. Use flag distances there so crossing
    // another target line doesn't change the selected green.
    const distances = this.map.holes.map(({ route }) => {
      if (!this.practice) return distanceToRoute(point, route)
      const pin = route.at(-1)
      return Math.hypot(point.x - pin.x, point.y - pin.y)
    })
    const best = Math.min(...distances)
    return best > radius || distances[this.frame.hole - 1] <= best + margin
      ? this.frame.hole
      : distances.indexOf(best) + 1
  }
  locate({ x, y }) {
    const hole = this.nearest({ x, y }, 0, this.practice ? 28 : Infinity)
    this.preset = null
    this.frame = {
      hole,
      east: x,
      south: y,
      height: this.practice ? 36 : 95,
      yaw: this.overhead
        ? heading(this.map.holes[hole - 1].route[0], this.map.holes[hole - 1].route.at(-1))
        : this.frame.yaw,
      pitch: -82,
      fov: 56,
    }
    this.limit()
  }
  project({ x, y }) {
    return {
      x: this.w / 2 + (x - this.frame.east) * this.scale,
      y: this.h / 2 + (y - this.frame.south) * this.scale,
    }
  }
  unproject(x, y) {
    return {
      x: this.frame.east + (x - this.w / 2) / this.scale,
      y: this.frame.south + (y - this.h / 2) / this.scale,
    }
  }
  turn(x, y) {
    this.preset = null
    const p = this.frame
    if (this.overhead) {
      // bindControls reports drag deltas in radians at .005 radians per pixel.
      p.east -= x / 0.005 / this.scale
      p.south -= y / 0.005 / this.scale
    } else {
      p.yaw += x / rad
      p.pitch = clamp(p.pitch - y / rad, -89, 75)
    }
    this.limit()
  }
  move(right, rise, ahead, distance) {
    if (!(right || rise || ahead)) return
    this.preset = null
    const p = this.frame
    const step = (distance * (1 + p.height * 0.14)) / Math.hypot(right, rise, ahead)
    const a = p.yaw * rad
    p.east += (Math.cos(a) * right + Math.sin(a) * ahead) * step
    p.south += (Math.sin(a) * right - Math.cos(a) * ahead) * step
    p.height += rise * step
    this.limit(right || ahead)
  }
  dolly(amount, x = this.w / 2, y = this.h / 2) {
    if (!amount) return
    this.preset = null
    const p = this.frame
    if (this.overhead) {
      const anchor = this.unproject(x, y)
      p.height = clamp(p.height * Math.exp(amount), 30, this.ceiling)
      const after = this.unproject(x, y)
      p.east += anchor.x - after.x
      p.south += anchor.y - after.y
    } else {
      const d = (p.height + 8) * (1 - Math.exp(amount))
      p.east += Math.sin(p.yaw * rad) * Math.cos(p.pitch * rad) * d
      p.south -= Math.cos(p.yaw * rad) * Math.cos(p.pitch * rad) * d
      p.height += Math.sin(p.pitch * rad) * d
    }
    this.limit(true)
  }
}
