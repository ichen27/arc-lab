import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CourseCamera } from '../src/replay/course.js'

// Synthetic doglegs and parallel fairways. Geographic data stays with the player.
const map = {
  width: 2300,
  height: 2200,
  holes: Array.from({ length: 18 }, (_, i) => ({
    par: 4,
    yards: 375,
    route: [
      { x: 150, y: 100 + i * 100 },
      { x: 300, y: 100 + i * 100 },
      { x: 420, y: 155 + i * 100 },
    ],
  })),
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' differs from ' + b)

test('Every hole can be visited in metres with tee, green and aerial cameras', () => {
  const camera = new CourseCamera(map)
  for (let hole = 1; hole <= 18; hole++) {
    camera.jump('Tee', hole)
    const { east, south, height, yaw } = camera.frame
    near(east, 150 - 5.8)
    near(south, 100 * hole)
    near(height, 2.25)
    near(yaw, 90)
    camera.jump('Green')
    const p = camera.frame
    near(Math.hypot(p.east - 420, p.south - (100 * hole + 55)), 24)
    camera.jump('Aerial')
    assert.equal(camera.frame.hole, hole)
    assert.ok(camera.frame.height > 50)
    assert.ok(camera.frame.pitch < 0)
    assert.deepEqual(Object.keys(camera.frame).sort(), [
      'east',
      'fov',
      'height',
      'hole',
      'pitch',
      'south',
      'yaw',
    ])
  }
})

test('All 18 fits the full map and preserves map scale through phone orientation changes', () => {
  const camera = new CourseCamera(map)
  camera.jump('Overview')
  for (const [w, h] of [
    [1280, 800],
    [390, 844],
    [844, 390],
    [320, 700],
  ]) {
    camera.resize(w, h)
    assert.equal(camera.frame.pitch, -90)
    assert.equal(camera.frame.yaw, 0)
    assert.ok(camera.frame.height <= 5000)
    const a = camera.project({ x: 0, y: 0 })
    const b = camera.project({ x: map.width, y: map.height })
    assert.ok(a.x >= 0 && a.y >= 0 && b.x <= w && b.y <= h)
    near((b.x - a.x) / map.width, (b.y - a.y) / map.height)
    const restored = camera.unproject(b.x, b.y)
    near(restored.x, map.width)
    near(restored.y, map.height)
  }
})

test('The overhead map pans and zooms around the cursor, then opens arbitrary terrain', () => {
  const camera = new CourseCamera(map)
  camera.jump('Overview')
  const old = camera.unproject(550, 340)
  camera.dolly(-0.4, 550, 340)
  const now = camera.project(old)
  near(now.x, 550)
  near(now.y, 340)
  camera.turn(0.05, 0.025)
  const moved = camera.project(old)
  near(moved.x, 560)
  near(moved.y, 345)
  camera.locate({ x: 2050, y: 2050 })
  assert.equal(camera.overhead, false)
  near(camera.frame.east, 2050)
  near(camera.frame.south, 2050)
  assert.equal(camera.frame.hole, 18)
})

test('Route proximity follows bends and avoids detail flicker at a boundary', () => {
  const camera = new CourseCamera(map)
  camera.jump('Tee', 1)
  assert.equal(camera.nearest({ x: 300, y: 156 }), 2)
  assert.equal(camera.nearest({ x: 300, y: 156 }, 35), 1)
  assert.equal(camera.nearest({ x: 300, y: 192 }, 35), 2)
  assert.equal(camera.nearest({ x: 405, y: 155 }), 1)
})

test('Free flight moves relative to the heading and clamps the camera to the survey', () => {
  const camera = new CourseCamera(map)
  camera.jump('Tee', 1)
  const p = camera.frame
  camera.move(0, 0, 1, 5)
  assert.ok(p.east > 145)
  near(p.south, 100)
  camera.move(1, 0, 0, 5)
  assert.ok(p.south > 100)
  camera.turn(-Math.PI / 2, 10)
  assert.equal(p.pitch, -89)
  near(p.yaw, 0)
  camera.move(-1, -1, 1, 1e6)
  assert.deepEqual([p.east, p.south, p.height], [0, 0, 1.7])
  camera.move(1, 1, -1, 1e6)
  assert.deepEqual([p.east, p.south, p.height], [2300, 2200, 5000])
  camera.dolly(-0.55)
  assert.ok(p.height < 5000)
})

test('Looking around never changes the hole. Flying low into the next fairway does', () => {
  const camera = new CourseCamera(map)
  camera.jump('Tee', 1)
  camera.frame.south = 200
  camera.turn(0.1, 0.1)
  assert.equal(camera.frame.hole, 1)
  camera.move(0, 0, 1, 1)
  assert.equal(camera.frame.hole, 2)
  camera.frame.height = 90
  camera.frame.south = 400
  camera.move(0, 0, 1, 1)
  assert.equal(camera.frame.hole, 2)
  camera.jump('Overview')
  camera.move(0, -1, 0, 1e6)
  const floor = camera.frame.height
  camera.dolly(-0.3)
  near(camera.frame.height, floor)
})

function field(count) {
  // Fan the routes out from one mat. All pins use a common metre grid.
  return {
    width: 182.88,
    height: 329.184,
    holes: Array.from({ length: count }, (_, i) => ({
      yards: 50 + 25 * i,
      route: [
        { x: 91.44, y: 310.896 },
        { x: i % 2 ? 129 : 66, y: 265 - 24 * i },
      ],
    })),
  }
}

test('Practice maps use independent targets and restore the Pebble Beach camera', () => {
  const camera = new CourseCamera(map)
  for (const [scene, count, initial] of [
    ['range', 5, 3],
    ['pins', 10, 5],
  ]) {
    const data = field(count)
    camera.setMap(data, scene)
    assert.equal(camera.frame.hole, initial)
    assert.equal(camera.preset, 'Aerial')
    for (let i = 1; i <= count; i++) {
      const [tee, pin] = data.holes[i - 1].route
      for (const preset of ['Tee', 'Aerial', 'Green']) {
        camera.jump(preset, i)
        const { hole, east, south, yaw, pitch, height } = camera.frame
        assert.equal(hole, i)
        assert.ok(east >= 0 && south >= 0 && east <= data.width && south <= data.height)
        assert.ok(pitch < 0 && height >= 1.7)
        if (preset === 'Tee') near(Math.hypot(east - tee.x, south - tee.y), 5.8)
        if (preset !== 'Aerial')
          near(
            Math.atan2(pin.x - east, south - pin.y),
            ((yaw > 180 ? yaw - 360 : yaw) * Math.PI) / 180,
          )
      }
    }
  }
  camera.setMap(map, 'pebble')
  assert.equal(camera.practice, false)
  assert.equal(camera.frame.hole, 7)
  camera.jump('Tee', 18)
  near(camera.frame.south, 1800)
})

test('Practice overview fits all flags in portrait and landscape at equal scale on both axes', () => {
  const data = field(10)
  const camera = new CourseCamera(data, 'pins')
  camera.jump('Overview')
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
    [844, 390],
    [320, 640],
  ]) {
    camera.resize(w, h)
    const a = camera.project({ x: 0, y: 0 })
    const b = camera.project({ x: data.width, y: data.height })
    const margin = h <= 530 ? 70 : 115
    assert.ok(a.x >= 0 && b.x <= w && a.y >= margin && b.y <= h - margin)
    near((b.x - a.x) / data.width, (b.y - a.y) / data.height)
    for (const { route } of data.holes) {
      const marker = camera.project(route[1])
      const pin = camera.unproject(marker.x, marker.y)
      near(pin.x, route[1].x)
      near(pin.y, route[1].y)
    }
  }
})

test('Flying near a shared tee keeps the target. Clicking a different green selects its flag', () => {
  const data = field(10)
  const camera = new CourseCamera(data, 'pins')
  camera.jump('Tee', 9)
  camera.move(1, 0, 0, 3)
  assert.equal(camera.frame.hole, 9)
  camera.locate(data.holes[0].route[0])
  assert.equal(camera.frame.hole, 9)
  camera.jump('Overview')
  const flag = data.holes[1].route[1]
  camera.locate(flag)
  assert.equal(camera.frame.hole, 2)
  near(camera.frame.east, flag.x)
  near(camera.frame.south, flag.y)
  camera.move(-1, -1, 1, 1e6)
  assert.equal(camera.frame.height, 1.7)
})

test('Aerial looks along the approach toward the pin after changing orientation', () => {
  const camera = new CourseCamera(map)
  for (const [w, h] of [
    [1440, 900],
    [390, 844],
    [844, 390],
  ]) {
    camera.resize(w, h)
    const { east, south, yaw } = camera.frame
    const pin = camera.route.at(-1)
    const angle = (yaw * Math.PI) / 180
    const dx = pin.x - east,
      dz = south - pin.y
    near(dx * Math.cos(angle) - dz * Math.sin(angle), 0)
    assert.ok(dx * Math.sin(angle) + dz * Math.cos(angle) > 0)
    if (w < h) near(yaw, (Math.atan2(120, -55) * 180) / Math.PI)
  }
})

test('Panning a zoomed survey leaves at most a small gutter at either edge', () => {
  const camera = new CourseCamera(map)
  camera.jump('Overview')
  camera.dolly(-2)
  camera.turn(100, 100)
  const min = camera.project({ x: 0, y: 0 })
  near(min.x, 16)
  near(min.y, 16)
  camera.turn(-100, -100)
  const max = camera.project({ x: map.width, y: map.height })
  near(max.x, camera.w - 16)
  near(max.y, camera.h - 16)
})
