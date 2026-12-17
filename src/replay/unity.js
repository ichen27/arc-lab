import { ballRadius, sample } from '../physics.js'
import { targetPoint } from '../summary.js'
import { unityPose } from './unity-pose.js'

// Arc Lab stores ground-relative [forward, right, up] in metres. The Unity
// range draws centre positions, so add one radius here and convert yards there.
function trailFor(shot) {
  if (!shot) return () => []
  const { path, apex, first } = shot
  // Keep an unchanging subset as the clock moves. Reserve two slots for
  // marked samples, plus one for the exact (unthinned) interpolated tip.
  const stride = Math.ceil(path.length / 198)
  const points = path.filter((p, i) => i % stride === 0 || p === apex || p === first)
  return (time, trail) => {
    const tip = sample(path, time)
    const result = []
    if (trail) {
      for (const p of points) {
        if (p.t >= tip.t) break
        result.push(p.x, p.y, p.z + ballRadius)
      }
    }
    result.push(tip.x, tip.y, tip.z + ballRadius)
    return result
  }
}

// This inspection frame carries no shot, timestamp or animation pose.
export function portraitFrame(rig, fov) {
  const xyz = (v) => [v.x, v.z, v.y]
  return { portrait: true, eye: xyz(rig.eye), aim: xyz(rig.aim), fov }
}

// Only send geometry. The browser retains the test, notes, inputs and clock.
export function framesFor(shot, pin, reference, swing, chip = false) {
  const current = trailFor(shot)
  const pinned = trailFor(pin)
  const goal = reference && targetPoint(reference)
  const xyz = (v) => [v.x, v.z, v.y]
  return (time, rig, fov, trail) => ({
    current: current(time, trail),
    pinned: pinned(time, trail),
    eye: xyz(rig.eye),
    aim: xyz(rig.aim),
    fov,
    target: goal ? [goal.x, goal.y, 0] : [],
    trail,
    pose: unityPose(swing, time),
    chip,
  })
}

async function loadPlayer(base, canvas, progress, fail) {
  await new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.onload = resolve
    script.onerror = reject
    script.src = base + '/range.loader.js'
    document.head.append(script)
  })
  const instance = await globalThis.createUnityInstance(
    canvas,
    {
      dataUrl: base + '/range.data',
      frameworkUrl: base + '/range.framework.js',
      codeUrl: base + '/range.wasm',
      companyName: 'Arc Lab',
      productName: 'Dimple range',
      productVersion: '1',
      devicePixelRatio: Math.min(1.65, devicePixelRatio || 1),
      showBanner(message, type) {
        if (type === 'error') fail(message)
      },
    },
    progress,
  )
  return instance
}

// A lost context may reject even the shutdown call.
async function release(player) {
  try {
    await player.Quit()
  } catch (reason) {
    console.warn('Unity could not finish shutting down', reason)
  }
}

// Loading may finish while a chart is visible. Suspend until replay resumes.
export function createUnityReplay(redraw, base = globalThis.ARC_UNITY) {
  if (!base) return null
  const $ = (id) => document.getElementById(id)
  const canvas = $('unityCanvas')
  const loading = $('unityLoad')
  const error = $('studioError')
  let instance, pending, timeout
  let visible = false,
    failed = false
  function sync() {
    const running = visible && !failed
    loading.hidden = !running || !!instance
    canvas.style.visibility = running && instance ? 'visible' : 'hidden'
    if (!running && instance) {
      try {
        instance.SendMessage('ArcReplay', 'Suspend')
      } catch (reason) {
        return fail(reason)
      }
    }
    if (failed && visible) {
      error.textContent = $('pebble').open
        ? 'Unity could not load. Reload to retry or use the back arrow to return to Arc Lab.'
        : 'Unity could not load. Reload to retry, or choose Side or Top to inspect the paths.'
      error.hidden = false
    }
    if (visible) redraw()
  }
  function fail(reason) {
    if (failed) return
    clearTimeout(timeout)
    failed = true
    const player = instance
    instance = null
    if (player) void release(player)
    console.warn('Unity replay unavailable', reason)
    sync()
  }
  function progress(fraction) {
    $('unityProgress').value = fraction
    $('unityPercent').textContent = fraction < 1 ? Math.floor(fraction * 100) + '%' : 'Starting…'
  }
  function load() {
    progress(0)
    timeout = setTimeout(() => fail('Loading timed out'), 120000)
    canvas.addEventListener('webglcontextlost', fail, { once: true })
    pending = loadPlayer(base, canvas, progress, fail)
      .then((player) => {
        clearTimeout(timeout)
        if (failed) return release(player)
        instance = player
        sync()
      })
      .catch(fail)
  }
  function send(method, makeFrame, ...args) {
    if (!visible || !instance) return false
    try {
      instance.SendMessage('ArcReplay', method, JSON.stringify(makeFrame(...args)))
      return true
    } catch (reason) {
      fail(reason)
      return false
    }
  }
  return {
    visible(value) {
      visible = value
      if (visible && !pending && !failed) load()
      sync()
    },
    draw(frames, ...args) {
      return send('ShowFrame', frames, ...args)
    },
    course(frame) {
      return send('ShowCourse', () => frame)
    },
  }
}
