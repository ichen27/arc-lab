import { weatherAir, weatherShot, normalizeAtmosphere } from '../packages/physics/weather.js'
import { groundShot } from '../packages/physics/ground.js'
import { simulate } from './physics.js'

const $ = (id) => document.getElementById(id)
const airFields = ['temperatureC', 'humidityPct', 'shearExponent']
const turf = 'Experimental turf'

export function setupConditions(pause, update) {
  let atmosphere
  const modal = $('airEditor')
  const source = $('airSource'),
    basis = $('airValue')
  const read = () =>
    normalizeAtmosphere({
      [source.value]: basis.valueAsNumber,
      ...Object.fromEntries(airFields.map((key) => [key, $(key).valueAsNumber])),
    })
  const label = (a) => weatherAir(a).density.toFixed(3) + ' kg/m³'
  function preview() {
    try {
      $('airDensity').textContent = label(read())
    } catch {
      $('airDensity').textContent = 'Check the values'
    }
  }
  function bounds(value) {
    const altitude = source.value === 'altitudeM'
    $('airBasis').textContent = source.selectedOptions[0].text
    basis.min = altitude ? -500 : 500
    basis.max = altitude ? 5000 : 1100
    basis.value = value ?? (altitude ? 0 : 1013.25)
    preview()
  }
  function apply(raw, experimental) {
    atmosphere = raw
    $('weather').lastElementChild.textContent = 'Atmosphere · ' + (raw ? label(raw) : 'Standard')
    $('turf').checked = experimental
  }
  $('weather').onclick = () => {
    pause()
    const air = atmosphere || normalizeAtmosphere({})
    source.value = air.pressureHpa == null ? 'altitudeM' : 'pressureHpa'
    for (const key of airFields) $(key).value = air[key]
    bounds(air[source.value])
    modal.showModal()
  }
  $('airForm').oninput = preview
  source.onchange = () => bounds()
  $('closeAir').onclick = () => modal.close()
  function changed(value) {
    apply(value, $('turf').checked)
    modal.close()
    update()
  }
  $('standardAir').onclick = () => changed()
  $('airForm').onsubmit = (e) => {
    e.preventDefault()
    changed(read())
  }
  $('turf').onchange = () => update()
  return {
    options: () => ({ atmosphere, turf: $('turf').checked }),
    reset: (shot) => apply(shot?.atmosphere, shot?.profile === turf),
    run(input) {
      const flight = atmosphere ? weatherShot(input, atmosphere) : simulate(input)
      return $('turf').checked ? groundShot(input, flight) : flight
    },
  }
}

export function conditionDiff(before, after) {
  const changes = []
  if ((before.profile === turf) !== (after.profile === turf))
    changes.push(after.profile === turf ? 'Experimental turf on' : 'Experimental turf off')
  if (!before.atmosphere && !after.atmosphere) return changes
  const keys = {
    altitudeM: 'Altitude (m)',
    pressureHpa: 'Pressure (hPa)',
    temperatureC: 'Temperature (°C)',
    humidityPct: 'Humidity (%)',
    shearExponent: 'Wind shear',
  }
  if (!before.atmosphere || !after.atmosphere)
    changes.push(after.atmosphere ? 'Custom atmosphere' : 'Standard atmosphere')
  for (const [k, label] of Object.entries(keys)) {
    const a = before.atmosphere?.[k],
      b = after.atmosphere?.[k]
    if (a !== b) changes.push(label + ' ' + (a ?? '–') + ' → ' + (b ?? '–'))
  }
  return changes
}
