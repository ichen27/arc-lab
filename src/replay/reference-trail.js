import { Vector3 } from 'three'
import { ballRadius, sample } from '../physics.js'

// The WebGL scene and Unity use this same camera pose and vertical field of view.
// Draw one transparent comparison layer so older Unity players can show it too.
export function referenceTrail(canvas) {
  const ctx = canvas.getContext('2d')
  const point = new Vector3()
  return function draw(shot, camera, time, enabled, width, height) {
    if (!shot || !enabled || time <= 0) {
      canvas.hidden = true
      return
    }
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1)
    const w = Math.round(width * ratio),
      h = Math.round(height * ratio)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    canvas.hidden = false
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.beginPath()
    let last = null
    function project(p) {
      point.set(p.x, p.z + ballRadius, p.y).project(camera)
      // Break the trail when it crosses the camera, including during free roam.
      if (!(point.z >= -1 && point.z <= 1)) {
        last = null
        return
      }
      const x = ((point.x + 1) * width) / 2,
        y = ((1 - point.y) * height) / 2
      if (last) ctx.lineTo(x, y)
      else ctx.moveTo(x, y)
      last = [x, y]
    }
    for (const p of shot.path) {
      if (p.t >= time) break
      project(p)
    }
    project(sample(shot.path, time))
    ctx.lineJoin = 'round'
    ctx.setLineDash([9, 4])
    ctx.strokeStyle = '#45250d99'
    ctx.lineWidth = 4
    ctx.stroke()
    ctx.strokeStyle = '#ff913b'
    ctx.lineWidth = 2.6
    ctx.stroke()
    if (last) {
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.arc(...last, 5, 0, Math.PI * 2)
      ctx.strokeStyle = '#45250d99'
      ctx.lineWidth = 4
      ctx.stroke()
      ctx.strokeStyle = '#ff913b'
      ctx.lineWidth = 2
      ctx.stroke()
    }
  }
}
