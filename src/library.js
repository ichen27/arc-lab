import { renderCoverage } from './coverage.js'
import { weatherTests } from '../packages/physics/weather.js'
import { groundTests } from '../packages/physics/ground.js'
import { demoTests, packShot, validateTest } from '../packages/physics/contract.js'
import { listTests, readTest, saveTest, deleteTest, privateLibrary } from './storage.js'
import { summary, landingMiss } from './summary.js'

const $ = (id) => document.getElementById(id)
const node = (tag, text, css) => {
  const el = document.createElement(tag)
  if (css) el.className = css
  if (text) el.textContent = text
  return el
}
const direction = (n) => Math.abs(n).toFixed(1) + ' yd ' + (n < 0 ? 'left' : 'right')
const destination = privateLibrary ? 'your private library' : 'this browser on this device'
const miss = (n) => n.toFixed(2) + ' yd'
const avg = (arr) => arr.reduce((sum, n) => sum + n, 0) / arr.length
function preview({ current, pinned, trackman }) {
  const lines = [pinned, current, trackman].filter(Boolean)
  const points = lines.flatMap((s) => s.shape)
  const xs = points.map((p) => p[0])
  const low = Math.min(0, ...xs)
  const width = Math.max(1, Math.max(...xs) - low)
  const high = Math.max(1, ...points.map((p) => p[1]))
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 104 44')
  svg.setAttribute('aria-hidden', 'true')
  for (const line of lines) {
    const poly = document.createElementNS(svg.namespaceURI, 'polyline')
    poly.setAttribute(
      'points',
      line.shape
        .map(([x, z]) => [4 + (96 * (x - low)) / width, 38 - (31 * z) / high].join(','))
        .join(' '),
    )
    poly.setAttribute('fill', 'none')
    poly.setAttribute(
      'stroke',
      line === current ? 'var(--lime)' : line === trackman ? 'var(--orange)' : 'var(--blue)',
    )
    poly.setAttribute('stroke-width', '1.8')
    if (line !== current) poly.setAttribute('stroke-dasharray', line === trackman ? '2 2' : '4 3')
    svg.append(poly)
  }
  return svg
}
function details(row) {
  const { current, pinned } = row
  if (
    pinned &&
    current.miss == null &&
    Math.abs(current.carry - pinned.carry) < 0.01 &&
    Math.abs(current.total - pinned.total) > 0.05
  )
    return pinned.total.toFixed(1) + ' → ' + current.total.toFixed(1) + ' yd total'
  if (current.miss !== undefined)
    return (
      (pinned ? miss(pinned.miss) + ' → ' : '') +
      miss(current.miss) +
      (row.prediction ? ' gap' : ' miss')
    )
  return (pinned ? pinned.carry.toFixed(1) + ' → ' : '') + current.carry.toFixed(1) + ' yd carry'
}
function download(data) {
  const link = node('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  link.download = (data.name.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 70) || 'arc-lab') + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function setupLibrary({ pause, shots, restore, exit }) {
  const dialog = $('library'),
    editor = $('testEditor')
  let active = null,
    collection,
    groups,
    sequence = [],
    selected,
    demos,
    imported = [],
    modified = false
  const isExample = (id) => /^example-\d+$/.test(id)
  const pick = (id) =>
    id.startsWith('import-')
      ? imported[Number(id.slice(7))]
      : isExample(id)
        ? demos[Number(id.split('-')[1])]
        : readTest(id)
  function showError(id, message) {
    $(id).hidden = !message
    $(id).textContent = message || ''
  }
  function open(test, id) {
    const clean = validateTest(test)
    active = clean
    modified = false
    selected = id
    if (dialog.open) dialog.close()
    if (editor.open) editor.close()
    restore(clean, id)
    if (innerWidth <= 960) $('loadedTest').scrollIntoView({ block: 'start' })
  }
  function updateTitle() {
    const { shot, pin, trackman, reference } = shots()
    $('saveTest').disabled = $('saveFromLibrary').disabled = !shot
    $('loadedTest').hidden = !active
    if (!active) return
    $('loadedName').textContent =
      modified && reference?.prediction ? 'Experiment from ' + active.name : active.name
    $('testStatus').textContent =
      (modified
        ? 'Unsaved edits · '
        : selected?.startsWith('import-')
          ? 'Imported preview · '
          : '') +
      (shot?.profile || 'Arc Lab') +
      (pin && (pin.profile || 'Arc Lab') !== (shot?.profile || 'Arc Lab')
        ? ' · Pin uses ' + (pin.profile || 'Arc Lab')
        : '')
    $('testDescription').textContent = modified
      ? reference?.prediction
        ? 'Prediction from edited inputs. Restore returns to the saved shot.'
        : 'The original stays unchanged. Restore to undo edits.'
      : active.notes || active.source || ''
    $('restoreTest').disabled = !modified
    $('nextTest').hidden = sequence.length < 2 || !sequence.includes(selected)
    const ref = reference
    $('testTarget').hidden = !ref || !shot || !!(trackman && pin)
    $('fullTrackman').hidden = !trackman || !shot || !!pin
    if (ref && shot) {
      const value = (s) => miss(landingMiss(s.first, ref))
      $('testTarget').textContent =
        '◆ TrackMan · ' +
        ref.carry.toFixed(1) +
        ' yd carry · ' +
        direction(ref.offline) +
        '   /   Landing miss  ' +
        (pin ? value(pin) + ' → ' : '') +
        value(shot)
      if (trackman) {
        const input = trackman.input
        $('fullTrackman').textContent = 'Full TrackMan · ' + value(trackman) + ' miss'
        $('fullTrackman').title =
          'Frozen simulation · ' +
          trackman.profile +
          ' · ' +
          input.speed.toFixed(1) +
          ' mph · ' +
          input.loft.toFixed(1) +
          '° launch · ' +
          input.direction.toFixed(1) +
          '° direction · ' +
          Math.round(input.spin) +
          ' rpm · ' +
          input.axis.toFixed(1) +
          '° axis'
      }
    }
  }
  function showRows() {
    const rows = groups[collection]
    for (const b of $('collections').children) {
      b.setAttribute('aria-pressed', b.dataset.set === collection)
      b.hidden = b.dataset.set === 'archive' && !groups.archive.length
    }
    $('testSearch').hidden = collection === 'coverage'
    if (collection === 'coverage') {
      $('archiveStats').hidden = true
      renderCoverage($('testRows'))
      $('testRows').scrollTop = 0
      return
    }
    const normalize = (text) =>
      text
        .toLowerCase()
        .replace(/[-–\s]+/g, ' ')
        .trim()
    const term = normalize($('testSearch').value)
    const matches = rows.filter((r) =>
      normalize([r.name, r.notes, r.source, r.current.club].join(' ')).includes(term),
    )
    const stats = $('archiveStats')
    stats.hidden = true
    if (
      collection === 'archive' &&
      matches.length &&
      matches.every((r) => r.pinned?.miss != null && r.current.miss != null)
    ) {
      stats.hidden = false
      stats.replaceChildren(
        node(
          'strong',
          matches.length +
            ' paired ' +
            (matches.length === 1 ? 'shot' : 'shots') +
            ' · Mean landing miss ' +
            miss(avg(matches.map((r) => r.pinned.miss))) +
            ' → ' +
            miss(avg(matches.map((r) => r.current.miss))) +
            ' · ' +
            matches.filter((r) => r.current.miss < r.pinned.miss).length +
            ' improved',
        ),
        node(
          'p',
          matches.every((r) => r.trackman?.miss != null)
            ? 'Blue uses Dimple. Green substitutes TrackMan spin. Orange uses all five TrackMan launch inputs and averages ' +
                miss(avg(matches.map((r) => r.trackman.miss))) +
                ' from the virtual landing.'
            : 'Offline replay vs. TrackMan spin. Only rate and axis change. The landing reference is virtual.',
        ),
      )
    }
    const container = $('testRows')
    container.replaceChildren()
    if (!matches.length)
      container.append(
        node(
          'p',
          term
            ? 'No tests match that search.'
            : 'Save a shot or a pinned comparison to see it here.',
          'emptyTests',
        ),
      )
    for (const r of matches) {
      const row = node('div', null, 'testRow')
      const button = node('button', null, 'openRow')
      const info = node('span')
      const note = r.created
        ? new Date(r.created).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })
        : r.source
      const caption = r.prediction
        ? 'Prediction'
        : collection === 'archive'
          ? Math.round(r.pinned?.spin ?? r.current.spin) +
            ' → ' +
            Math.round(r.current.spin) +
            ' rpm'
          : note
      info.append(
        node('strong', r.name),
        node('small', [caption, r.current.club].filter(Boolean).join(' · ')),
      )
      const data = node('span', details(r), 'testResult')
      if (r.pinned?.miss != null)
        data.classList.add(r.current.miss <= r.pinned.miss ? 'better' : 'worse')
      button.append(preview(r), info, data)
      button.onclick = async () => {
        try {
          const test = await pick(r.id)
          sequence = matches.map((row) => row.id)
          open(test, r.id)
        } catch (e) {
          showError('libraryError', e.message)
        }
      }
      row.append(button)
      if (collection === 'saved') {
        const remove = node('button', 'Delete', 'ghost deleteTest')
        remove.setAttribute('aria-label', 'Delete ' + r.name)
        remove.onclick = async () => {
          const confirm = $('confirmDelete')
          $('deleteName').textContent = 'Delete “' + r.name + '” from ' + destination + '?'
          confirm.returnValue = 'cancel'
          confirm.showModal()
          await new Promise((resolve) => confirm.addEventListener('close', resolve, { once: true }))
          if (confirm.returnValue !== 'delete') return
          try {
            await deleteTest(r.id)
            groups.saved = groups.saved.filter((s) => s.id !== r.id)
            sequence = sequence.filter((id) => id !== r.id)
            if (selected === r.id) {
              selected = null
              history.replaceState(null, '', '#launch')
              modified = true
              updateTitle()
            }
            showRows()
          } catch (e) {
            showError('libraryError', e.message)
          }
        }
        row.append(remove)
      }
      container.append(row)
    }
    container.scrollTop = 0
  }
  function prepareExamples() {
    demos ??= [
      ...demoTests(),
      ...[...weatherTests(), ...groundTests()].map(({ current, pinned, name, notes }) => ({
        schema: 'arc-lab/test-v1',
        name,
        notes,
        source: 'Synthetic',
        current: packShot(current),
        pinned: packShot(pinned),
      })),
    ]
  }
  async function resume(id, hash) {
    try {
      let ids, tab
      if (id && isExample(id)) {
        prepareExamples()
        tab = 'examples'
        ids = demos.map((_, i) => 'example-' + i)
      } else {
        const data = await listTests()
        tab = !id || id.startsWith('archive-') ? 'archive' : 'saved'
        if (tab === 'saved') data.saved.sort((a, b) => b.created - a.created)
        ids = data[tab].map((r) => r.id)
      }
      const key = id ?? ids[0]
      if (!ids.includes(key)) return false
      const test = await pick(key)
      if (location.hash !== hash) return false
      collection = tab
      sequence = ids
      open(test, key)
      return true
    } catch {
      return false
    }
  }
  async function browse(tab) {
    pause()
    showError('libraryError')
    if (!dialog.open) dialog.showModal()
    $('libraryTitle').focus()
    $('testSearch').value = ''
    $('testRows').replaceChildren(node('p', 'Loading tests…', 'emptyTests'))
    $('archiveStats').hidden = true
    $('storageNote').textContent = 'Tests are saved in ' + destination + '.'
    prepareExamples()
    let data = { saved: [], archive: [] }
    try {
      data = await listTests()
    } catch {
      showError(
        'libraryError',
        'Storage unavailable. Check your sign-in or browser settings. Examples and JSON downloads still work.',
      )
    }
    groups = { ...data, examples: demos.map((t, i) => summary(t, 'example-' + i)) }
    groups.saved.sort((a, b) => b.created - a.created)
    collection =
      tab ||
      collection ||
      (groups.saved.length ? 'saved' : groups.archive.length ? 'archive' : 'examples')
    if (collection === 'archive' && !groups.archive.length) collection = 'examples'

    showRows()
  }
  function currentTest(name, notes) {
    const { shot, pin, trackman, reference } = shots()
    return validateTest({
      schema: 'arc-lab/test-v1',
      name,
      notes,
      ...(!modified && active?.experiment ? { experiment: active.experiment } : {}),
      source: reference?.prediction
        ? 'TrackMan prediction'
        : modified
          ? 'Arc Lab edit'
          : active?.source || 'Arc Lab',
      current: packShot(shot),
      ...(pin ? { pinned: packShot(pin) } : {}),
      ...(trackman ? { trackman: packShot(trackman) } : {}),
      ...(reference ? { reference } : {}),
    })
  }
  function editorData() {
    return currentTest($('testName').value.trim(), $('testNotes').value.trim())
  }
  function edit() {
    pause()
    dialog.close()
    const { shot, pin, trackman, reference } = shots()
    $('testName').value = reference?.prediction
      ? (pin?.delivery?.club || 'Ball launch') + ' · Prediction · ' + pin.carry.toFixed(1) + ' yd'
      : active
        ? selected && !selected.startsWith('import-')
          ? active.name.slice(0, 72) + ' · Copy'
          : active.name
        : (shot.delivery?.club || 'Ball launch') + ' · ' + shot.carry.toFixed(1) + ' yd'
    $('testNotes').value = modified ? '' : active?.notes || ''
    $('saveDetails').textContent =
      'Save ' +
      (trackman ? 'all displayed paths' : pin ? 'both shots' : 'this shot') +
      ' with exact samples and settings in ' +
      destination +
      '.'
    showError('saveError')
    editor.showModal()
    $('testName').select()
  }
  $('tests').onclick = () => browse()
  $('testSearch').oninput = () => {
    if (groups) showRows()
  }
  for (const b of $('collections').children)
    b.onclick = () => {
      if (!groups) return
      collection = b.dataset.set
      $('testSearch').value = ''
      showRows()
    }
  $('nextTest').onclick = async () => {
    const next = sequence[(sequence.indexOf(selected) + 1) % sequence.length]
    try {
      open(await pick(next), next)
    } catch {
      await browse()
      showError('libraryError', 'The next test could not be opened.')
    }
  }
  $('saveTest').onclick = $('saveFromLibrary').onclick = edit
  $('dismissSave').onclick = () => editor.close()
  $('closeLibrary').onclick = () => dialog.close()
  for (const d of [editor, dialog])
    d.onclick = (e) => {
      if (e.target === d && !d.querySelector('form:focus-within')) d.close()
    }
  $('restoreTest').onclick = () => open(active, selected)
  $('leaveTest').onclick = () => {
    active = null
    selected = null
    modified = false
    sequence = []
    exit()
  }
  $('testForm').onsubmit = async (e) => {
    e.preventDefault()
    $('commitSave').disabled = true
    try {
      const test = editorData()
      const result = await saveTest(test)
      sequence = []
      collection = 'saved'
      open(test, result.id)
    } catch (error) {
      showError('saveError', error.message || 'Could not save. Download JSON to keep a copy.')
    } finally {
      $('commitSave').disabled = false
    }
  }
  $('saveJson').onclick = () => {
    try {
      download(editorData())
    } catch (error) {
      showError('saveError', error.message)
    }
  }
  $('jsonTest').onclick = () => {
    if (modified) edit()
    else download(active)
  }
  $('importTest').onclick = () => $('testFile').click()
  $('testFile').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    try {
      if (file.size > 3 * 1024 * 1024) throw Error('Choose a test smaller than 3 MB.')
      const value = JSON.parse(await file.text())
      const tests = Array.isArray(value) ? value : [value]
      if (!tests.length || tests.length > 250) throw Error('Select between one and 250 tests.')
      imported = tests.map(validateTest)
      sequence = imported.map((_, i) => 'import-' + i)
      open(imported[0], sequence[0])
    } catch (error) {
      showError(
        'libraryError',
        error instanceof SyntaxError ? 'Choose a valid Arc Lab JSON file.' : error.message,
      )
    }
  }
  return {
    browse,
    resume,
    refresh: (changed) => {
      if (changed && active) modified = true
      updateTitle()
    },
    showExperiment(test) {
      sequence = []
      imported = [test]
      open(test, 'import-0')
    },
    active: () => active,
    restoreOriginal: () => open(active, selected),
  }
}
