import { targetPoint } from './summary.js'
import { yard, foot, sample } from './physics.js'

const lime = '#bcfa78',
  blue = '#86cbff',
  orange = '#ff913b',
  white = '#f1faf6',
  tau = Math.PI * 2
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
function line(ctx, points, color, width = 1, dash = []) {
  if (points.length < 2) return
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.setLineDash(dash)
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.stroke()
  ctx.setLineDash([])
}
function fill(c, points, color) {
  c.beginPath()
  for (const [x, y] of points) c.lineTo(x, y)
  c.closePath()
  c.fillStyle = color
  c.fill()
}
function dot(c, [x, y], r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}
function gradient(c, y1, y2, colors) {
  const g = c.createLinearGradient(0, y1, 0, y2)
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
  return g
}
function text(c, s, x, y, color, size = 11) {
  c.font = '500 ' + size + 'px Inter, sans-serif'
  c.textAlign = 'center'
  c.fillStyle = color
  c.fillText(s, x, y)
}
function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
function hill(x) {
  return (
    Math.sin(x * 4.9) * 0.29 +
    Math.cos(x * 8) * 0.22 +
    Math.sin(x * 18) * 0.14 +
    Math.cos(x * 36) * 0.09 +
    Math.sin(x * 64) * 0.04 +
    Math.cos(x * 123) * 0.023
  )
}
function horizon(c, w, h, base, rotation) {
  c.fillStyle = gradient(c, 0, base, ['#0f191f', '#152b35', '#315358'])
  c.fillRect(0, 0, w, h)
  const rng = random(39)
  for (let i = 0; i < 140; i++) dot(c, [rng() * w, rng() * base], rng() * 0.75, '#d2edff40')
  const colors = ['#29444b', '#223e43', '#19363a', '#122b2c']
  colors.forEach((color, i) => {
    const path = [],
      start = base - h * (0.15 - i * 0.046)
    for (let x = -2; x < w + 4; x += 2) {
      const y =
        start -
        h * (0.15 - i * 0.019) * hill((x / w) * 1.65 + rotation * 0.46 + i * 3.14) +
        rng() * (i + 1) * 0.6
      path.push([x, y])
    }
    fill(c, [[0, h], ...path, [w, h]], color)
    if (i > 1) {
      c.fillStyle = color
      c.beginPath()
      for (const [x, y] of path) {
        const n = h * (0.015 + rng() ** 2 * 0.044) * (i - 1) * 0.69
        for (let j = 0; j < 3; j++) {
          const v = (0.09 + j * 0.047) * n
          c.moveTo(x, y - n + j * n * 0.24)
          c.lineTo(x - v, y - n * 0.52 + j * n * 0.27)
          c.lineTo(x + v, y - n * 0.52 + j * n * 0.27)
          c.closePath()
        }
      }
      c.fill()
    }
  })
}

// A perspective camera in the target frame. Fit the union of both paths.
// Ground geometry and markers use the same transform as the airborne ball.
function camera(shots, w, h, view, yaw, pitch, zoom, goal) {
  const span = Math.max(15, ...shots.map((s) => s.total * yard)),
    side = view === 'Side',
    top = view === 'Top'
  const a = side || top ? 0 : yaw,
    b = top ? Math.PI / 2 : side ? 0 : pitch
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b)
  const center = span * 0.5
  function relative(x, y, z) {
    const dx = x - center
    const d = sa * dx - ca * y
    const depth = d * cb - sb * z
    const k = side || top ? 1 : 1 / Math.max(0.19, 1 + depth / (1.55 * span))
    return [(dx * ca + y * sa) * k, (-d * sb - z * cb) * k]
  }
  let left = Infinity,
    right = -Infinity,
    low = Infinity,
    high = -Infinity
  function include(x, y, z) {
    const [u, v] = relative(x, y, z)
    left = Math.min(u, left)
    right = Math.max(u, right)
    low = Math.min(v, low)
    high = Math.max(v, high)
  }
  for (const { path, end, apex } of shots) {
    for (let i = 0; i < path.length; i += 4) {
      const p = path[i]
      include(p.x, p.y, p.z)
      include(p.x, p.y, 0)
    }
    include(end.x, end.y, 0)
    include(apex.x, apex.y, apex.z)
  }
  if (goal) include(goal.x, goal.y, 0)
  const sx = (w * 0.77) / Math.max(right - left, span * 0.2),
    sy = (h * (top ? 0.57 : 0.55)) / Math.max(high - low, span * 0.055)
  const scale = Math.min(sx, sy) * zoom,
    vx = side ? sx : scale,
    vy = side ? sy : scale
  const ox = w * 0.5 - (left + right) * 0.5 * vx,
    oy = top
      ? h * 0.53 - (low + high) * 0.5 * vy
      : side
        ? h * 0.795 - high * vy
        : h * 0.535 - (low + high) * 0.5 * vy
  const project = (x, y = 0, z = 0) => {
    const [u, v] = relative(x, y, z)
    return [ox + u * vx, oy + v * vy]
  }
  return { project, span, scale, vx, vy, oy }
}
function tickSize(n) {
  const step = 10 ** Math.floor(Math.log10(n))
  return ([1, 2, 2.5, 5, 10].find((m) => m * step >= n) || 10) * step
}

function terrain(c, w, h, cam, yaw, pitch) {
  const { project: p, span: d, scale, oy } = cam
  const base = clamp(oy - scale * d * Math.sin(pitch) * 0.33, h * 0.22, h * 0.53)
  horizon(c, w, h, base, yaw)
  c.fillStyle = gradient(c, base - h * 0.03, h, ['#17303100', '#18392e', '#15372a', '#10221f'])
  c.fillRect(0, base - h * 0.03, w, h)
  const fade = h * 0.11
  c.save()
  c.beginPath()
  c.rect(0, base - 12, w, h)
  c.clip()
  // The measured practice strip is flat. The fine mesh on the sides
  // rises into decorative hills, clear of the target line.
  const band = d * 0.103
  const edge = (x, sign) =>
    sign * band * (1 + 0.13 * Math.sin((x / d) * 12 + sign) + 0.06 * Math.cos((x / d) * 22))
  const points = []
  for (let i = 0; i <= 180; i++) {
    const x = ((i - 60) * d) / 36
    points.push([x, p(x, edge(x, -1)), p(x, edge(x, 1))])
  }
  fill(c, [...points.map((row) => row[1]), ...points.map((row) => row[2]).reverse()], '#265c40cc')
  for (let i = 0; i < points.length - 1; i += 2) {
    const [, l, r] = points[i],
      [, nl, nr] = points[i + 1]
    fill(c, [l, r, nr, nl], '#a1db9b0b')
  }
  const mesh = (x, y) => {
    const r = Math.abs(y) / d
    const z =
      Math.min(0.075, Math.max(0, r - 0.15) * 0.29) *
      d *
      (0.58 +
        0.22 * Math.sin((x / d) * 13 + (y / d) * 8) +
        0.2 * Math.cos((x / d) * 7 - (y / d) * 13))
    return p(x, y, z)
  }
  for (let j = -38; j <= 38; j++) {
    const row = []
    for (let i = -39; i <= 91; i++) row.push(mesh((i * d) / 34, (j * d) / 34))
    line(c, row, '#79b79540', 0.7)
  }
  for (let i = -39; i <= 91; i++) {
    const col = []
    for (let j = -38; j <= 38; j++) col.push(mesh((i * d) / 34, (j * d) / 34))
    line(c, col, '#79b79540', 0.7)
  }
  c.fillStyle = gradient(c, base - 12, base + fade, ['#122b2c', '#153330a0', '#15333000'])
  c.fillRect(0, base - 12, w, fade + 12)
  c.restore()
}

function axes(c, w, h, view, cam) {
  const { span, project: p, vy, oy, vx } = cam
  const unit = tickSize(span / yard / 6.8),
    width = span * 0.115
  if (view !== '3D') {
    c.fillStyle = gradient(c, 0, h, ['#101d23', '#142a2d', '#101e20'])
    c.fillRect(0, 0, w, h)
    const size = (unit * yard * vx) / 2
    for (let x = p(0)[0] % size; x < w; x += size)
      line(
        c,
        [
          [x, 0],
          [x, h],
        ],
        '#6d9da52b',
      )
    if (view === 'Top') {
      for (let y = oy % size; y < h; y += size)
        line(
          c,
          [
            [0, y],
            [w, y],
          ],
          '#6d9da52b',
        )
    } else {
      const dh = tickSize(h / vy / foot / 6)
      for (let ht = dh; ht * foot * vy < h * 0.64; ht += dh) {
        const y = p(0, 0, ht * foot)[1]
        line(
          c,
          [
            [0, y],
            [w, y],
          ],
          '#6d9da52b',
        )
        if (y > 78) text(c, ht + ' ft', Math.max(21, w * 0.055), y - 4, '#a2bec0', w > 500 ? 11 : 9)
      }
      c.fillStyle = '#28533966'
      c.fillRect(0, oy, w, h - oy)
    }
  }
  const tiny = w < 540
  const maxYards = (span / yard) * 1.3
  for (let yards = 0; yards <= maxYards; yards += unit) {
    const x = yards * yard
    const [lx, ly] = p(x, view === 'Top' ? 0 : width * 0.75)
    const [a, b] =
      view === 'Top'
        ? [
            [lx, h * 0.22],
            [lx, h * 0.78],
          ]
        : [p(x, -width * 0.82), p(x, width * 0.77)]
    line(c, [a, b], yards === 0 ? '#c8e3d8a0' : '#bdd9cc64', 1, [4, 5])
    const tx = view === '3D' ? lx + 5 : lx,
      ty = view === 'Top' ? h * 0.83 : ly + 18
    if (tx < 15 || tx > w - 15 || ty > h - 34 || ty < 63) continue
    if (!yards && view === '3D') continue
    if (tiny && yards % (2 * unit) !== 0) continue
    text(c, yards + (tiny ? '' : ' yd'), tx, ty, '#c1d5cd', tiny ? 9 : 11)
  }
  line(c, [p(0), p(span * 1.35)], '#e0efde89', 1.25, [5, 6])
  if (view === '3D') {
    const target = unit * Math.round(span / yard / unit) * yard
    const [x, y] = p(target, width * 0.35)
    const size = clamp(w * 0.039, 19, 40)
    if (y > 85 && y < h - 30 && x > w * 0.05 && x < w * 0.95) {
      const top = y - size
      line(
        c,
        [
          [x, y],
          [x, top],
        ],
        '#fff6e2',
        1.25,
      )
      fill(
        c,
        [
          [x, top],
          [x + size * 0.45, top + size * 0.13],
          [x, top + size * 0.26],
        ],
        '#ff8664',
      )
      dot(c, [x, y], 1.6, '#ffefe0')
    }
  }
}

function projectPoint(cam, q) {
  return cam.project(q.x, q.y, q.z)
}
function trail(c, cam, shot, limit, color, pin) {
  const { path, first } = shot
  const projected = [],
    ground = [],
    roll = []
  const add = (q) => {
    if (q.t <= first.t) {
      projected.push(projectPoint(cam, q))
      ground.push(cam.project(q.x, q.y))
    }
    if (q.t >= first.t) roll.push(projectPoint(cam, q))
  }
  for (const q of path) {
    if (q.t > limit) break
    add(q)
  }
  if (limit < shot.end.t) add(sample(path, limit))
  if (!pin) line(c, ground, '#d4ffc05c', 1, [3, 5])
  line(c, roll, color, 2, [3, 4])
  c.save()
  c.shadowBlur = pin ? 4 : 9
  c.shadowColor = color + '88'
  if (color === orange) line(c, projected, '#45250d99', 4, [9, 4])
  line(
    c,
    projected,
    color,
    color === orange ? 2.6 : pin ? 2 : 2.6,
    color === orange ? [9, 4] : pin ? [7, 5] : [],
  )
  c.restore()
  if (limit >= first.t) {
    const [x, y] = projectPoint(cam, first)
    c.beginPath()
    c.ellipse(x, y, 9, 4, 0, 0, tau)
    c.strokeStyle = color
    c.lineWidth = 1.2
    c.stroke()
    dot(c, [x, y], 2.6, color)
  }
  if (limit >= shot.end.t) dot(c, projectPoint(cam, shot.end), 3.5, color)
}

function apexLabel(c, w, h, cam, shot) {
  const q = shot.apex,
    [x, y] = projectPoint(cam, q)
  const ground = cam.project(q.x, q.y)
  line(c, [[x, y], ground], '#cbeac096', 1, [3, 5])
  dot(c, ground, 2, '#bdd4bb')
  dot(c, [x, y], 6, lime + '37')
  dot(c, [x, y], 3, lime)
  const tiny = w < 540,
    bw = tiny ? 86 : 104,
    bh = tiny ? 24 : 29
  const bx = clamp(x - bw / 2, 7, w - bw - 7),
    by = Math.max(6, y - bh - 14)
  if (y < 92 && (x < 250 || x > w - 110)) return
  c.beginPath()
  c.roundRect(bx, by, bw, bh, 7)
  c.fillStyle = '#111f22ec'
  c.fill()
  c.strokeStyle = '#b8d5c343'
  c.stroke()
  text(
    c,
    'Apex  ' + shot.height.toFixed(1) + ' ft',
    bx + bw / 2,
    by + bh / 2 + 4,
    white,
    tiny ? 10 : 12,
  )
}

function ball(c, cam, q, r) {
  const [x, y] = projectPoint(cam, q)
  dot(c, [x, y], r + 3, '#ffffff24')
  const g = c.createRadialGradient(x - r * 0.32, y - r * 0.42, 0, x, y, r)
  g.addColorStop(0, '#fff')
  g.addColorStop(0.55, '#f6faf9')
  g.addColorStop(1, '#b2c5bd')
  dot(c, [x, y], r, g)
}

export function createScene(canvas, onCamera) {
  const ctx = canvas.getContext('2d'),
    background = document.createElement('canvas'),
    bc = background.getContext('2d')
  let w = 0,
    h = 0,
    view = '3D',
    yaw = 1.02,
    pitch = 0.117,
    zoom = 1,
    cam,
    current,
    pinned,
    trackman,
    goal,
    time = null,
    start
  function reset() {
    yaw = 1.02
    pitch = 0.117
    zoom = 1
    refresh()
  }
  function refresh() {
    if (!current || w < 1 || h < 1) return
    cam = camera([current, pinned, trackman].filter(Boolean), w, h, view, yaw, pitch, zoom, goal)
    if (view === '3D') terrain(bc, w, h, cam, yaw, pitch)
    axes(bc, w, h, view, cam)
    bc.fillStyle = gradient(bc, h * 0.77, h, ['#0b131500', '#0b131595'])
    bc.fillRect(0, h * 0.77, w, h * 0.23)
    if (pinned) trail(bc, cam, pinned, Infinity, blue, true)
    draw(time)
  }
  function draw(t) {
    time = t
    if (!cam) return
    ctx.drawImage(background, 0, 0, w, h)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    const preview = t === null
    if (!preview) {
      const ghost = current.path.map((q) => projectPoint(cam, q))
      line(ctx, ghost, '#d2f8b846', 1.2, [4, 6])
    }
    trail(ctx, cam, current, preview ? Infinity : t, lime, false)
    if (trackman) trail(ctx, cam, trackman, Infinity, orange, true)
    if (goal) {
      const [x, y] = projectPoint(cam, goal)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(Math.PI / 4)
      ctx.strokeStyle = '#131717'
      ctx.lineWidth = 4
      ctx.strokeRect(-5, -5, 10, 10)
      ctx.strokeStyle = '#ffd38b'
      ctx.lineWidth = 2
      ctx.strokeRect(-5, -5, 10, 10)
      ctx.restore()
    }
    if (view !== 'Top' && (preview || t >= current.apex.t)) apexLabel(ctx, w, h, cam, current)
    const q = preview ? current.path[0] : sample(current.path, t)
    if (!preview && view !== 'Top' && q.z > 0.04) {
      const ground = cam.project(q.x, q.y)
      line(ctx, [projectPoint(cam, q), ground], '#ffffff36', 1, [2, 5])
      dot(ctx, ground, 3, '#0007')
    }
    ball(ctx, cam, q, w < 540 ? 4 : 5.5)
  }
  function size() {
    const d = Math.min(devicePixelRatio || 1, 2)
    w = canvas.clientWidth
    h = canvas.clientHeight
    for (const el of [canvas, background]) {
      el.width = Math.round(w * d)
      el.height = Math.round(h * d)
      el.getContext('2d').setTransform(d, 0, 0, d, 0, 0)
    }
    refresh()
  }
  new ResizeObserver(size).observe(canvas)
  document.fonts.ready.then(size)
  canvas.onpointerdown = (e) => {
    if (view !== '3D' || e.button !== 0) return
    start = { x: e.clientX, y: e.clientY, yaw, pitch }
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!start) return
    yaw = clamp(start.yaw + (e.clientX - start.x) * 0.005, -1.48, 1.48)
    pitch = clamp(start.pitch + (e.clientY - start.y) * 0.004, 0.045, 1.25)
    refresh()
    onCamera()
  }
  canvas.onlostpointercapture = () => {
    start = null
  }
  canvas.ondblclick = reset
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (view !== '3D' || e.ctrlKey) return
      e.preventDefault()
      zoom = clamp(zoom * Math.exp(-e.deltaY * 0.001), 0.5, 2.4)
      refresh()
      onCamera()
    },
    { passive: false },
  )
  canvas.onkeydown = (e) => {
    if (view !== '3D' || !e.key.startsWith('Arrow')) return
    e.preventDefault()
    yaw = clamp(
      yaw + (e.key === 'ArrowRight' ? 0.08 : e.key === 'ArrowLeft' ? -0.08 : 0),
      -1.48,
      1.48,
    )
    pitch = clamp(
      pitch + (e.key === 'ArrowUp' ? 0.04 : e.key === 'ArrowDown' ? -0.04 : 0),
      0.045,
      1.25,
    )
    refresh()
    onCamera()
  }
  return {
    reset,
    draw,
    show(s, ref, reference, full) {
      trackman = full
      goal = reference ? targetPoint(reference) : null
      current = s
      pinned = ref
      time = null
      refresh()
    },
    view(v) {
      view = v
      reset()
    },
  }
}
