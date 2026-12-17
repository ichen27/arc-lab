import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'
import { demoTests, unpackShot } from '../packages/physics/contract.js'
import { ballRadius, sample, yard } from '../src/physics.js'
import { address, phaseAt, replayEnd, replayPreview, swingFor } from '../src/replay/motion.js'
import { CameraRig } from '../src/replay/camera.js'
import { createUnityReplay, framesFor } from '../src/replay/unity.js'

const pair = JSON.parse(readFileSync(new URL('../examples/opposite-curves.json', import.meta.url)))
const shot = unpackShot(pair.current)
const pin = unpackShot(pair.pinned)
const swing = swingFor(shot)
const xyz = (v) => [v.x, v.z, v.y]
const centre = (p) => [p.x, p.y, p.z + ballRadius]
const rig = new CameraRig()

test('Unity receives synchronized tips and camera in metres on forward and backward seeks', () => {
  const frame = framesFor(shot, pin, { carry: 13, offline: -5 }, swing)
  const at = (t) => frame(t, rig.update(shot, t, 1.72), 41, true)
  const apex = at(shot.apex.t)
  for (const t of [address, -0.18, 0, 0.001, shot.hang, shot.end.t, pin.end.t, 2.532]) {
    const data = at(t)
    assert.deepEqual(data.eye, xyz(rig.eye))
    assert.deepEqual(data.aim, xyz(rig.aim))
    assert.deepEqual(data.target, [12 * yard, -5 * yard, 0])
    assert.equal(data.fov, 41)
    assert.deepEqual(data.pose.slice(0, 3), xyz(swing(t).grip))
    assert.deepEqual(data.pose.slice(3, 6), xyz(swing(t).head))
    assert.ok(data.pose.every(Number.isFinite))
    for (const [points, original] of [
      [data.current, shot],
      [data.pinned, pin],
    ]) {
      assert.equal(points.length % 3, 0)
      assert.ok(points.length <= 201 * 3)
      assert.deepEqual(points.slice(-3), centre(sample(original.path, t)))
      if (t <= 0) assert.deepEqual(points, [0, 0, ballRadius])
      if (t >= original.end.t) {
        const saved = Array.from({ length: points.length / 3 }, (_, i) =>
          points.slice(i * 3, i * 3 + 3),
        )
        for (const event of [original.apex, original.first]) {
          assert.ok(
            saved.some(([x, y, z]) => x === event.x && y === event.y && z === event.z + ballRadius),
          )
        }
      }
    }
  }
  assert.deepEqual(at(shot.apex.t), apex)
  assert.deepEqual(at(0).current, [0, 0, ballRadius])
})

test('The studio clock follows the longer pin after the bunker shot comes to rest', () => {
  const demo = demoTests().find((test) => test.name === 'Driver · Fairway vs. bunker')
  const bunker = unpackShot(demo.current)
  const fairway = unpackShot(demo.pinned)
  const frame = framesFor(bunker, fairway, null, swingFor(bunker))
  const rest = replayEnd(bunker, fairway)
  assert.ok(rest > bunker.end.t + 4)
  assert.equal(rest, fairway.end.t)
  assert.equal(replayEnd(fairway, bunker), rest)
  assert.equal(replayEnd(bunker, null), bunker.end.t)
  const halfway = (bunker.end.t + rest) / 2
  const during = frame(halfway, rig, 41, true)
  assert.equal(phaseAt(bunker, halfway), 'Rest')
  assert.deepEqual(during.current.slice(-3), centre(bunker.end))
  assert.deepEqual(during.pinned.slice(-3), centre(sample(fairway.path, halfway)))
  assert.notDeepEqual(during.pinned.slice(-3), centre(fairway.end))
  const final = frame(rest, rig, 41, true)
  assert.deepEqual(final.current.slice(-3), centre(bunker.end))
  assert.deepEqual(final.pinned.slice(-3), centre(fairway.end))
  assert.deepEqual(frame(halfway, rig, 41, true), during)
})

test('No trail still transmits the moving ball. Missing pin and target stay empty', () => {
  const data = framesFor(shot, null, null, swing)(shot.hang, rig, 41, false)
  assert.deepEqual(data.current, centre(shot.first))
  assert.deepEqual(data.pinned, [])
  assert.deepEqual(data.target, [])
  assert.equal(data.trail, false)
})

test('Standalone replay never looks up a canvas or loads Unity', () => {
  assert.equal(
    createUnityReplay(() => assert.fail('No Unity redraw')),
    null,
  )
})

function browser(t) {
  const ui = {}
  const scripts = []
  const messages = []
  globalThis.devicePixelRatio = 2
  globalThis.document = {
    getElementById(id) {
      return (ui[id] ??= {
        style: {},
        setAttribute(key, value) {
          this[key] = value
        },
        addEventListener() {},
      })
    },
    createElement: () => ({}),
    head: { append: (script) => scripts.push(script) },
  }
  globalThis.createUnityInstance = async (canvas, config, progress) => {
    assert.equal(canvas, ui.unityCanvas)
    assert.equal(config.codeUrl, '/unity/v1/range.wasm')
    assert.equal(config.devicePixelRatio, 1.65)
    progress(1)
    return { SendMessage: (...args) => messages.push(args) }
  }
  t.after(() => {
    delete globalThis.devicePixelRatio
    delete globalThis.document
    delete globalThis.createUnityInstance
  })
  const view = createUnityReplay(() => {}, '/unity/v1')
  view.visible(true)
  return { ui, scripts, messages, view }
}

test('The player loads once, ignores hidden frames and resumes at the current time', async (t) => {
  const { ui, scripts, messages, view } = browser(t)
  assert.equal(scripts.length, 1)
  assert.equal(ui.unityToggle, undefined)
  assert.equal(ui.unityLoad.hidden, false)
  assert.equal(scripts[0].src, '/unity/v1/range.loader.js')
  assert.equal(
    view.draw(() => assert.fail('No frame until the player is ready')),
    false,
  )
  view.visible(false)
  scripts[0].onload()
  await setImmediate()
  assert.deepEqual(messages.pop(), ['ArcReplay', 'Suspend'])
  assert.equal(ui.unityCanvas.style.visibility, 'hidden')
  view.visible(true)
  assert.equal(ui.unityCanvas.style.visibility, 'visible')
  assert.equal(ui.unityLoad.hidden, true)
  assert.ok(view.draw((t) => ({ t }), 1.3))
  assert.deepEqual(messages.pop(), ['ArcReplay', 'ShowFrame', '{"t":1.3}'])
  view.visible(false)
  assert.deepEqual(messages.pop(), ['ArcReplay', 'Suspend'])
  assert.equal(
    view.draw(() => ({})),
    false,
  )
  view.visible(true)
  assert.equal(scripts.length, 1)
})

test('A player load failure reports a retry and chart options', async (t) => {
  const { ui, scripts, view } = browser(t)
  t.mock.method(console, 'warn', () => {})
  scripts[0].onerror(new Error('Offline'))
  await setImmediate()
  assert.equal(ui.unityCanvas.style.visibility, 'hidden')
  assert.equal(ui.unityLoad.hidden, true)
  assert.match(ui.studioError.textContent, /Side or Top/)
  assert.equal(
    view.draw(() => ({})),
    false,
  )
})

for (const method of ['Suspend', 'ShowFrame']) {
  test(`A failed ${method} releases the player once and survives shutdown errors`, async (t) => {
    const { ui, scripts, view } = browser(t)
    t.mock.method(console, 'warn', () => {})
    let quits = 0
    globalThis.createUnityInstance = async () => ({
      SendMessage(_, call) {
        if (call === method) throw Error('Player lost')
      },
      Quit() {
        quits++
        if (method === 'Suspend') throw Error('Already stopped')
        return Promise.reject(Error('Unable to quit'))
      },
    })
    scripts[0].onload()
    await setImmediate()
    if (method === 'Suspend') view.visible(false)
    else
      assert.equal(
        view.draw(() => ({})),
        false,
      )
    await setImmediate()
    view.visible(true)
    assert.equal(quits, 1)
    assert.equal(ui.unityCanvas.style.visibility, 'hidden')
    assert.equal(ui.studioError.hidden, false)
    assert.equal(
      view.draw(() => ({})),
      false,
    )
  })
}

test('The replay clock lets the full launch finish even after both other shots stop', () => {
  const flight = (t) => ({ end: { t } })
  assert.equal(replayEnd(flight(4), flight(5), flight(6)), 6)
  assert.equal(replayEnd(flight(7), null, flight(3)), 7)
})

test('Orange overlay samples the replay clock, rewinds and clears on legacy shots', async () => {
  const { referenceTrail } = await import('../src/replay/reference-trail.js')
  const { PerspectiveCamera } = await import('three')
  const camera = new PerspectiveCamera(60, 2, 0.01, 100)
  camera.position.set(0, 1, 2)
  camera.lookAt(3, 1, 0)
  camera.updateMatrixWorld()
  const tips = []
  const noop = () => {}
  const ctx = {
    setTransform: noop,
    clearRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    setLineDash: noop,
    stroke: noop,
    arc: (x, y) => tips.push([x, y]),
  }
  const canvas = { getContext: () => ctx }
  const draw = referenceTrail(canvas)
  const shot = {
    path: [
      { t: 0, x: 0, y: 0, z: 0 },
      { t: 1, x: 6, y: 0, z: 2 },
    ],
  }
  for (const time of [0.5, 0.8, 0.5]) draw(shot, camera, time, true, 400, 200)
  assert.deepEqual(tips[0], tips[2])
  assert.notDeepEqual(tips[0], tips[1])
  assert.ok(Math.abs(tips[0][0] - 200) < 0.001)
  assert.equal(canvas.hidden, false)
  for (const args of [
    [null, 0.5, true],
    [shot, 0, true],
    [shot, 0.5, false],
  ]) {
    draw(args[0], camera, args[1], args[2], 400, 200)
    assert.equal(canvas.hidden, true)
  }
})

test('Comparisons preview the apex and a single shot opens at address', () => {
  assert.equal(replayPreview(shot, null, null), address)
  assert.equal(replayPreview(shot, shot, null), shot.apex.t)
  assert.equal(replayPreview(shot, null, shot), shot.apex.t)
  assert.ok(replayPreview(shot, shot, shot) > 0)
})

test('Only Unity is offered for 3D playback alongside analysis tabs', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8')
  assert.deepEqual(
    [...html.matchAll(/data-view="(.*?)"/g)].map((m) => m[1]),
    ['Impact', 'Studio', 'Side', 'Top'],
  )
  assert.ok(!html.includes('unityToggle'))
  assert.match(html, /id="unityCanvas"/)
})

test('Range loading status names the scene and exposes progress to screen readers', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8')
  assert.match(html, /id="loadLabel">Loading range</)
  assert.match(html, /id="unityProgress" aria-label="Loading progress"/)
})

test('A paused study previews all three flights through first contact and can isolate each path', async () => {
  const { referenceTrail } = await import('../src/replay/reference-trail.js')
  const { PerspectiveCamera } = await import('three')
  const camera = new PerspectiveCamera(55, 2, 0.01, 1000)
  camera.position.set(-10, 1, 2)
  camera.lookAt(10, 1, 0)
  camera.updateMatrixWorld()
  const strokes = []
  const noop = () => {}
  let tip
  const ctx = {
    setTransform: noop,
    clearRect: noop,
    beginPath: noop,
    setLineDash: noop,
    moveTo: (x, y) => {
      tip = [x, y]
    },
    lineTo: (x, y) => {
      tip = [x, y]
    },
    stroke() {
      if (this.strokeStyle.length === 7) strokes.push([this.strokeStyle, tip])
    },
    arc: noop,
  }
  const canvas = { getContext: () => ctx }
  const draw = referenceTrail(canvas)
  const options = { current: shot, pinned: pin, preview: true }
  const render = (time, extra = {}) => {
    strokes.length = 0
    draw(shot, camera, time, true, 600, 300, { ...options, ...extra })
    return new Map(strokes)
  }
  const all = render(-0.25)
  assert.deepEqual([...all.keys()], ['#83c6ff', '#bcf778', '#ff913b'])
  for (const [i, solo] of ['pinKey', 'shotKey', 'orangeKey'].entries()) {
    const isolated = render(-0.25, { solo })
    assert.deepEqual([...isolated], [[...all][i]])
    assert.deepEqual(render(i === 0 ? pin.hang : shot.hang, { solo, preview: false }), isolated)
    assert.notDeepEqual(render(0.25, { solo, preview: false }), isolated)
  }
  assert.equal(render(-0.25, { preview: false }).size, 0)
  assert.equal(canvas.hidden, true)
  assert.deepEqual(render(-0.25), all)
})

test('Course and replay share a player and send separate camera and shot messages', async (t) => {
  const { scripts, view, messages } = browser(t)
  const camera = { hole: 7, east: 400, south: 300, height: 100, pitch: -32, yaw: 170, fov: 56 }
  assert.equal(view.course(camera), false)
  scripts[0].onload()
  await setImmediate()
  assert.ok(view.course(camera))
  assert.deepEqual(messages.pop(), ['ArcReplay', 'ShowCourse', JSON.stringify(camera)])
  for (const map of ['range', 'pins']) {
    const target = { ...camera, map, hole: 3, east: 90, south: 250 }
    assert.ok(view.course(target))
    assert.deepEqual(messages.pop(), ['ArcReplay', 'ShowCourse', JSON.stringify(target)])
  }
  assert.ok(view.draw(() => ({ t: 2 })))
  assert.deepEqual(messages.pop(), ['ArcReplay', 'ShowFrame', '{"t":2}'])
  view.visible(false)
  assert.equal(view.course(camera), false)
  assert.equal(scripts.length, 1)
})
