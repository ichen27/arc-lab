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
// Fit every trajectory and the landing target in the two analysis charts.
function camera(shots, w, h, view, goal) {
  const span = Math.max(15, ...shots.map((s) => s.total * yard)),
    top = view === 'Top'
  const relative = (x, y, z) => [x - span / 2, top ? y : -z]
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
  const scale = Math.min(sx, sy)
  const vx = top ? scale : sx,
    vy = top ? scale : sy
  const ox = w * 0.5 - (left + right) * 0.5 * vx
  const oy = top ? h * 0.53 - (low + high) * 0.5 * vy : h * 0.795 - high * vy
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

function axes(c, w, h, view, cam) {
  const { span, project: p, vy, oy, vx } = cam
  const unit = tickSize(span / yard / 6.8),
    width = span * 0.115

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
    const tx = lx,
      ty = view === 'Top' ? h * 0.83 : ly + 18
    if (tx < 15 || tx > w - 15 || ty > h - 34 || ty < 63) continue
    if (tiny && yards % (2 * unit) !== 0) continue
    text(c, yards + (tiny ? '' : ' yd'), tx, ty, '#c1d5cd', tiny ? 9 : 11)
  }
  line(c, [p(0), p(span * 1.35)], '#e0efde89', 1.25, [5, 6])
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

export function createScene(canvas) {
  const ctx = canvas.getContext('2d'),
    background = document.createElement('canvas'),
    bc = background.getContext('2d')
  let w = 0,
    h = 0,
    view = 'Side',
    cam,
    current,
    pinned,
    trackman,
    goal,
    time = null
  function refresh() {
    if (!current || w < 1 || h < 1) return
    cam = camera([current, pinned, trackman].filter(Boolean), w, h, view, goal)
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
  return {
    reset: refresh,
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
      refresh()
    },
  }
}
