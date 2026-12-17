import { bindControls } from './camera.js'
import { CourseCamera } from './course.js'

const $ = (id) => document.getElementById(id)

// Place numbers along the mapped fairways, including the doglegs. The
// first turns on 3 and 16 keep these adjacent labels distinct on phones.
function labelPoint(route, hole) {
  if ((hole === 3 || hole === 16) && route.length > 2) return route[1]
  const lengths = route.slice(1).map((b, i) => Math.hypot(b.x - route[i].x, b.y - route[i].y))
  let d = lengths.reduce((sum, n) => sum + n, 0) * 0.44
  for (const [i, length] of lengths.entries()) {
    if (d < length) {
      const a = route[i],
        b = route[i + 1]
      return { x: a.x + ((b.x - a.x) * d) / length, y: a.y + ((b.y - a.y) * d) / length }
    }
    d -= length
  }
  return route[0]
}

export function createExplorer(unity, onExit) {
  const data = globalThis.ARC_PEBBLE
  const camera = new CourseCamera(data)
  const dialog = $('pebble'),
    fly = $('fly'),
    chart = $('coastMap')
  const picker = $('holeNumber')
  chart.style.backgroundImage = 'url(' + globalThis.ARC_UNITY + '/pebble.png)'
  const presets = [...dialog.querySelectorAll('[data-coast]')]
  const labels = data.holes.map(({ route }, i) => {
    picker.add(new Option('Hole ' + (i + 1), String(i + 1)))
    const button = document.createElement('button')
    button.textContent = i + 1
    button.setAttribute('aria-label', 'View hole ' + (i + 1))
    button.onclick = () => jump('Aerial', i + 1)
    $('holeLabels').append(button)
    return { button, point: labelPoint(route, i + 1) }
  })
  let mapVisible = true
  function drawChart() {
    const size = chart.clientWidth
    if (!size) return
    const ratio = Math.min(2, devicePixelRatio || 1)
    const w = Math.round(size * ratio),
      h = Math.round((w * data.height) / data.width)
    if (chart.width !== w || chart.height !== h) {
      chart.width = w
      chart.height = h
    }
    const ctx = chart.getContext('2d')
    const k = w / data.width
    ctx.clearRect(0, 0, w, h)
    ctx.save()
    ctx.lineJoin = 'round'
    ctx.beginPath()
    for (const pt of camera.route) ctx.lineTo(pt.x * k, pt.y * k)
    ctx.lineWidth = ratio * 3
    ctx.strokeStyle = '#12251e'
    ctx.stroke()
    ctx.lineWidth = ratio * 1.5
    ctx.strokeStyle = '#bcf778'
    ctx.stroke()
    const p = camera.frame
    ctx.translate(p.east * k, p.south * k)
    ctx.rotate((p.yaw * Math.PI) / 180)
    ctx.scale(ratio, ratio)
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#173332'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, -10)
    ctx.lineTo(7, 7)
    ctx.lineTo(0, 4)
    ctx.lineTo(-7, 7)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
  function drawOverview() {
    const frame = $('mapFrame')
    const corner = camera.project({ x: 0, y: 0 })
    frame.style.left = corner.x + 'px'
    frame.style.top = corner.y + 'px'
    frame.style.width = data.width * camera.scale + 'px'
    frame.style.height = data.height * camera.scale + 'px'
    $('selectedRoute').setAttribute('points', camera.route.map(({ x, y }) => x + ',' + y).join(' '))
    // Give the scale bar a readable, round length at every zoom.
    const perYard = camera.scale * 0.9144
    const yards = [500, 200, 100, 50, 20, 10, 5, 2, 1].find((n) => n * perYard <= 110) ?? 1
    $('mapScale').style.width = yards * perYard + 'px'
    $('mapScale').textContent = yards + ' yd'
    for (const { button, point } of labels) {
      const { x, y } = camera.project(point)
      button.style.left = x + 'px'
      button.style.top = y + 'px'
      button.hidden = x < 0 || x > camera.w || y < 0 || y > camera.h
      button.setAttribute('aria-pressed', button.textContent === String(camera.frame.hole))
    }
  }
  function draw() {
    if (!dialog.open) return
    const p = camera.frame
    const ready = unity.course(p)
    const { par, yards } = data.holes[p.hole - 1]
    picker.value = String(p.hole)
    $('holeInfo').textContent = 'Par ' + par + ' · ' + yards + ' yd'
    $('altitude').textContent = Math.round(p.height / 0.3048).toLocaleString('en-US') + ' ft'
    const yaw = Math.round(p.yaw) % 360
    $('courseBearing').textContent =
      ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(yaw / 45) % 8] + ' ' + yaw + '°'
    $('north').firstElementChild.style.transform = 'rotate(' + (yaw - 45) + 'deg)'
    $('inset').hidden = !mapVisible || camera.overhead
    $('showMap').hidden = camera.overhead
    $('north').disabled = camera.overhead
    $('altitude').hidden = camera.overhead
    $('mapScale').hidden = !camera.overhead
    $('mapFrame').hidden = $('holeLabels').hidden = !camera.overhead || !ready
    $('flyHelp').textContent = camera.overhead
      ? 'Choose a hole or click the map · Drag to pan · Scroll to zoom'
      : 'Drag to look · Scroll to fly · WASD move · Q/E height · Shift faster'
    for (const button of presets)
      button.setAttribute('aria-pressed', camera.preset === button.dataset.coast)
    if (camera.overhead) drawOverview()
    else drawChart()
  }
  function resize() {
    if (!dialog.open || !fly.clientWidth || !fly.clientHeight) return
    camera.resize(fly.clientWidth, fly.clientHeight)
    draw()
  }
  new ResizeObserver(resize).observe(fly)
  // Trackpads can submit many camera changes between player frames.
  let request = 0
  function schedule() {
    if (!request)
      request = requestAnimationFrame(() => {
        request = 0
        draw()
      })
  }
  const stop = bindControls(fly, camera, schedule, draw, () => {})
  function focus() {
    fly.focus({ preventScroll: true })
  }
  function jump(preset, hole) {
    stop()
    camera.jump(preset, hole)
    focus()
    draw()
  }
  for (const button of presets) button.onclick = () => jump(button.dataset.coast)
  const select = (hole) => jump(camera.preset && !camera.overhead ? camera.preset : 'Aerial', hole)
  picker.onchange = () => select(Number(picker.value))
  $('previousHole').onclick = () => select(((camera.frame.hole + 16) % 18) + 1)
  $('nextHole').onclick = () => select((camera.frame.hole % 18) + 1)
  $('showMap').onclick = () => {
    mapVisible = !mapVisible
    $('showMap').setAttribute('aria-pressed', mapVisible)
    focus()
    draw()
  }
  $('north').onclick = () => {
    camera.preset = null
    camera.frame.yaw = 0
    focus()
    draw()
  }
  chart.onclick = (e) => {
    camera.locate({
      x: (e.offsetX * data.width) / chart.clientWidth,
      y: (e.offsetY * data.height) / chart.clientHeight,
    })
    focus()
    draw()
  }
  let start
  fly.addEventListener('pointerdown', (e) => {
    start = e.isPrimary ? [e.clientX, e.clientY] : null
  })
  fly.addEventListener('click', (e) => {
    if (!camera.overhead || !start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 4)
      return
    const point = camera.unproject(e.offsetX, e.offsetY)
    if (point.x < 0 || point.x > data.width || point.y < 0 || point.y > data.height) return
    camera.locate(point)
    draw()
  })
  // Reuse the live WebGL context. Restore the exact DOM positions on exit,
  // including when the player is loading or the previous view was a chart.
  const elements = ['unityCanvas', 'unityLoad', 'studioError'].map($)
  const rangeLabel = $('loadLabel').textContent
  const slots = elements.map(() => document.createComment('player'))
  function close() {
    if (!dialog.open) return
    stop()
    cancelAnimationFrame(request)
    request = 0
    elements.forEach((el, i) => slots[i].replaceWith(el))
    $('loadLabel').textContent = rangeLabel
    dialog.close()
    onExit()
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    close()
  }
  $('leaveCourse').onclick = close
  return {
    close,
    draw,
    open(hole, overview) {
      if (!dialog.open) {
        elements.forEach((el, i) => {
          el.before(slots[i])
          $('pebbleStage').append(el)
        })
        $('loadLabel').textContent = 'Loading Pebble Beach'
        dialog.showModal()
      }
      camera.resize(fly.clientWidth, fly.clientHeight)
      jump(overview ? 'Overview' : 'Aerial', hole)
    },
  }
}
