import { bindControls } from './camera.js'
import { CourseCamera } from './course.js'
import { blueTees, layup, pinReading } from './yardage.js'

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
  let data = globalThis.ARC_PEBBLE
  const camera = new CourseCamera(data)
  const dialog = $('pebble'),
    fly = $('fly'),
    chart = $('coastMap')
  const picker = $('holeNumber')
  const selector = $('courseMap')
  if (!globalThis.ARC_PRACTICE) {
    selector.disabled = true
    selector.querySelectorAll('option:not([value=pebble])').forEach((option) => option.remove())
  }
  const presets = [...dialog.querySelectorAll('[data-coast]')]
  const marker = $('pinReading')
  const pinGuide = $('pinGuide')
  const ruler = $('measureMap')
  let labels = []
  let projection
  let showPin = true
  let measuring = false
  let waypoint
  // Unity sends the viewport position of the flagstick in response to
  // ShowCourse. Old players can still draw a course without this event.
  $('unityCanvas').addEventListener('arc-pin-view', (event) => {
    projection = event.detail
  })
  function drawPin() {
    const reading = pinReading(camera.route, projection)
    pinGuide.hidden = !reading || camera.overhead
    marker.hidden = true
    if (!reading) return
    const { x, y, depth, pitch } = projection
    // Keep manual flight continuous when leaving an elevation-aware preset.
    if (camera.preset === 'Aerial') camera.frame.pitch = pitch
    if (!showPin || camera.overhead || depth < 28 || Math.min(x, 1 - x) * camera.w < 105) return
    const top = y * camera.h
    const clear = camera.h <= 530 ? 110 : camera.w <= 730 ? 183 : 155
    if (top < clear || top > camera.h - 75) return
    marker.style.left = x * 100 + '%'
    marker.style.top = y * 100 + '%'
    marker.firstElementChild.textContent = 'Tee to pin · ' + reading.yards + ' yd'
    const feet = reading.feet
    marker.lastElementChild.textContent =
      (feet > 0 ? '↑ ' : feet < 0 ? '↓ ' : '') + Math.abs(feet) + ' ft'
    marker.hidden = false
  }
  function setMeasuring(enabled) {
    measuring = enabled
    waypoint = null
    ruler.setAttribute('aria-pressed', enabled)
    fly.classList.toggle('measuring', enabled)
    $('layupRoute').removeAttribute('points')
    $('layupPoint').hidden = $('layupReading').hidden = true
  }
  function drawMeasure() {
    if (!measuring || !waypoint) return
    const { x, y } = camera.project(waypoint)
    const point = $('layupPoint'),
      reading = $('layupReading')
    point.style.left = x + 'px'
    point.style.top = y + 'px'
    const outside = x < 0 || x > camera.w || y < 0 || y > camera.h
    point.hidden = reading.hidden = outside
    const tee = camera.route[0],
      pin = camera.route.at(-1)
    $('layupRoute').setAttribute(
      'points',
      [tee, waypoint, pin].map((p) => p.x + ',' + p.y).join(' '),
    )
    const { fromTee, toPin } = layup(camera.route, waypoint)
    reading.textContent = 'From tee ' + fromTee + ' yd · To pin ' + toPin + ' yd'
    reading.style.left = Math.max(125, Math.min(camera.w - 125, x)) + 'px'
    const minY = camera.w <= 730 && camera.h > 530 ? 130 : 100
    reading.style.top =
      Math.max(minY, Math.min(camera.h - 112, y < minY + 40 ? y + 40 : y - 40)) + 'px'
  }
  function setMap(scene, hole, overview) {
    stop()
    setMeasuring(false)
    data = scene === 'pebble' ? globalThis.ARC_PEBBLE : globalThis.ARC_PRACTICE[scene]
    camera.setMap(data, scene, hole, overview)
    selector.value = scene
    const name = selector.selectedOptions[0].textContent
    const practice = camera.practice
    const subject = practice ? (scene === 'range' ? 'green' : 'target') : 'hole'
    dialog.dataset.scene = scene
    dialog.setAttribute('aria-label', 'Explore ' + name)
    $('loadLabel').textContent = 'Loading ' + name
    $('mapLocation').textContent = practice ? 'Cypress Cove' : 'Blue tees · 2026'
    $('holeInfo').title = practice
      ? 'Horizontal distance from mat to target'
      : 'Published blue-tee scorecard distance to the centre of the green'
    $('overviewName').textContent = practice ? 'Map' : 'All 18'
    dialog.querySelector('.credit').hidden = practice
    $('mapFrame')
      .querySelector('svg')
      .setAttribute('viewBox', '0 0 ' + data.width + ' ' + data.height)
    chart.style.backgroundImage = 'url(' + globalThis.ARC_UNITY + '/' + scene + '.png)'
    chart.style.aspectRatio = data.width + ' / ' + data.height
    picker.setAttribute('aria-label', practice ? 'Distance to ' + subject : 'Hole')
    $('previousHole').setAttribute('aria-label', 'Previous ' + subject)
    $('nextHole').setAttribute('aria-label', 'Next ' + subject)
    picker.replaceChildren()
    $('holeLabels').replaceChildren()
    labels = data.holes.map(({ route, yards }, i) => {
      const n = i + 1
      picker.add(new Option(practice ? yards + ' yd' : 'Hole ' + n, String(n)))
      const button = document.createElement('button')
      button.textContent = practice ? yards : n
      button.setAttribute(
        'aria-label',
        practice ? 'View ' + yards + ' yard ' + subject : 'View hole ' + n,
      )
      const point = practice ? route.at(-1) : labelPoint(route, n)
      button.onclick = () => {
        if (measuring) {
          waypoint = point
          drawOverview()
          focus()
        } else jump('Aerial', n)
      }
      $('holeLabels').append(button)
      return { button, point, n }
    })
    focus()
    draw()
  }
  selector.onchange = () => {
    setMap(selector.value, undefined, camera.overhead)
    updateLink()
  }
  function updateLink() {
    history.replaceState(
      null,
      '',
      '#' + camera.scene + '/' + (camera.overhead ? 'map' : camera.frame.hole),
    )
  }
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
    for (const [end, color] of [
      [camera.route[0], '#8bc5ff'],
      [camera.route.at(-1), '#fff'],
    ]) {
      ctx.fillStyle = color
      ctx.strokeStyle = '#10261d'
      ctx.lineWidth = ratio * 1.4
      ctx.beginPath()
      ctx.arc(end.x * k, end.y * k, 3.4 * ratio, 0, 2 * Math.PI)
      ctx.fill()
      ctx.stroke()
    }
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
    $('selectedRoute').setAttribute(
      'points',
      waypoint ? '' : camera.route.map(({ x, y }) => x + ',' + y).join(' '),
    )
    drawMeasure()
    // Give the scale bar a readable, round length at every zoom.
    const perYard = camera.scale * 0.9144
    const maxWidth = camera.w < 400 || (camera.h <= 530 && camera.w < 680) ? 60 : 110
    const yards = [500, 200, 100, 50, 20, 10, 5, 2, 1].find((n) => n * perYard <= maxWidth) ?? 1
    $('mapScale').style.width = yards * perYard + 'px'
    $('mapScale').textContent = yards + ' yd'
    for (const { button, point, n } of labels) {
      const { x, y } = camera.project(point)
      // On short screens stagger the two flanking rows. A leader stays
      // anchored to each actual flag, even during a pinch or pan.
      const side =
        camera.scene === 'pins' && perYard < 1.1 ? Math.sign(point.x - data.width / 2) : 0
      button.classList.toggle('leftTag', side < 0)
      button.classList.toggle('rightTag', side > 0)
      button.style.left = x + 'px'
      button.style.top = y + 'px'
      button.hidden = x < 0 || x > camera.w || y < 0 || y > camera.h
      button.setAttribute('aria-pressed', n === camera.frame.hole)
    }
  }
  function draw() {
    if (!dialog.open) return
    const p = camera.frame
    projection = null
    const view = { ...p, framePin: camera.preset === 'Aerial' }
    if (camera.practice) view.map = camera.scene
    const ready = unity.course(view)
    drawPin()
    ruler.hidden = !camera.overhead
    const { par } = data.holes[p.hole - 1]
    picker.value = String(p.hole)
    $('holeInfo').textContent = camera.practice
      ? (camera.scene === 'range' ? 'Green ' : 'Target ') + p.hole + ' of ' + data.holes.length
      : 'Par ' + par + ' · ' + blueTees[p.hole - 1] + ' yd'
    $('altitude').textContent = Math.round(p.height / 0.3048).toLocaleString('en-US') + ' ft'
    const yaw = Math.round(p.yaw) % 360
    $('courseBearing').textContent =
      ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(yaw / 45) % 8] + ' ' + yaw + '°'
    $('north').firstElementChild.style.transform = 'rotate(' + (yaw - 45) + 'deg)'
    $('inset').hidden = !mapVisible || camera.overhead
    dialog.querySelector('.coastPad').hidden = camera.practice && camera.overhead
    $('showMap').hidden = camera.overhead
    $('north').disabled = camera.overhead
    $('altitude').hidden = camera.overhead
    $('mapScale').hidden = !camera.overhead
    $('mapFrame').hidden = $('holeLabels').hidden = !camera.overhead || !ready
    $('flyHelp').textContent = measuring
      ? 'Select a point to measure horizontal distances · Tap the ruler to finish'
      : camera.overhead
        ? camera.practice
          ? 'Choose a distance in yards or click the map · Drag to pan · Scroll to zoom'
          : 'Choose a hole or click the map · Drag to pan · Scroll to zoom'
        : 'Drag to look · Scroll to fly · WASD move · Q/E height · Shift faster'
    for (const button of presets)
      button.setAttribute(
        'aria-pressed',
        (camera.overhead ? 'Overview' : camera.preset) === button.dataset.coast,
      )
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
    setMeasuring(false)
    camera.jump(preset, hole)
    updateLink()
    focus()
    draw()
  }
  for (const button of presets) button.onclick = () => jump(button.dataset.coast)
  const select = (hole) => jump(camera.preset && !camera.overhead ? camera.preset : 'Aerial', hole)
  picker.onchange = () => select(Number(picker.value))
  $('previousHole').onclick = () =>
    select(camera.frame.hole === 1 ? data.holes.length : camera.frame.hole - 1)
  $('nextHole').onclick = () => select((camera.frame.hole % data.holes.length) + 1)
  pinGuide.onclick = () => {
    showPin = !showPin
    pinGuide.setAttribute('aria-pressed', showPin)
    focus()
    drawPin()
  }
  ruler.onclick = () => {
    setMeasuring(!measuring)
    focus()
    draw()
  }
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
    updateLink()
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
    if (measuring) {
      waypoint = point
      drawOverview()
      return
    }
    camera.locate(point)
    updateLink()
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
    open(scene, hole, overview) {
      if (!dialog.open) {
        elements.forEach((el, i) => {
          el.before(slots[i])
          $('pebbleStage').append(el)
        })
        dialog.showModal()
      }
      camera.resize(fly.clientWidth, fly.clientHeight)
      setMap(scene, hole, overview)
    },
  }
}
