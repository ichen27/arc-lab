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

// Only send geometry. The browser retains the test, notes, inputs and clock.
export function framesFor(shot, pin, reference, swing) {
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

// A lost context may reject even the shutdown call. The fallback must
// remain usable regardless of when (or whether) shutdown completes.
async function release(player) {
  try {
    await player.Quit()
  } catch (reason) {
    console.warn('Unity could not finish shutting down', reason)
  }
}

// Keep the ordinary canvas available as the input surface and fallback.
// An unselected or hidden view may finish loading but must not take focus.
export function createUnityReplay(redraw, base = globalThis.ARC_UNITY) {
  if (!base) return null
  const $ = (id) => document.getElementById(id)
  const canvas = $('unityCanvas')
  const toggle = $('unityToggle')
  const loading = $('unityLoad')
  const error = $('studioError')
  let instance, pending, timeout
  let selected = false,
    visible = false,
    failed = false
  toggle.hidden = false
  const help = $('unityHelp')
  if (help) help.hidden = false
  function sync() {
    const running = visible && selected && !failed
    toggle.setAttribute('aria-pressed', String(selected))
    toggle.title = selected ? 'Return to standard replay' : 'Load the Dimple range in Unity'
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
      error.textContent =
        'Unity is unavailable. Standard replay is ready. Reload the page to retry.'
      error.hidden = false
    }
    if (visible) redraw()
  }
  function fail(reason) {
    if (failed) return
    clearTimeout(timeout)
    failed = true
    selected = false
    const player = instance
    instance = null
    if (player) void release(player)
    toggle.disabled = true
    console.warn('Unity replay unavailable', reason)
    sync()
  }
  function progress(fraction) {
    $('unityProgress').value = fraction
    $('unityPercent').textContent = fraction < 1 ? Math.floor(fraction * 100) + '%' : 'Starting…'
  }
  function select(value) {
    if (failed) return
    selected = value
    if (selected && !pending) {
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
    sync()
  }
  toggle.onclick = () => select(!selected)
  return {
    select,
    visible(value) {
      visible = value
      sync()
    },
    draw(frames, ...args) {
      if (!selected || !visible || !instance) return false
      try {
        instance.SendMessage('ArcReplay', 'ShowFrame', JSON.stringify(frames(...args)))
        return true
      } catch (reason) {
        fail(reason)
        return false
      }
    },
  }
}
