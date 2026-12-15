// Round only at the display boundary. A saved engine test keeps the full
// precision of sampled inputs for repeatable impact and flight calculations.
const show = (value) => String(Number(value.toFixed(1)))

export function windLabel(speed, bearing) {
  return 'Wind ' + show(speed) + ' mph' + (speed ? ' · ' + show(bearing) + '°' : '')
}

function offset(value, negative, positive) {
  return Math.abs(value) < 0.05
    ? ''
    : show(Math.abs(value)) + ' mm ' + (value < 0 ? negative : positive)
}

export function engineSummary({ delivery: d, settings: o }) {
  const strike = [offset(d.side, 'heel', 'toe'), offset(d.height, 'low', 'high')].filter(Boolean)
  return [
    d.club + ' · ' + (o.body ? 'Torque-driven swing' : 'Direct delivery'),
    'Strike · ' + (strike.join(', ') || 'Center'),
    'Head mass ' + show(o.headMassScale) + '% · Inertia ' + show(o.moiScale) + '%',
    'Core ' + show(o.core) + '% · Cover ' + show(o.cover) + '%',
    show(o.temperature) +
      ' °C · ' +
      show(o.humidity) +
      '% RH · ' +
      (o.pressure ? show(o.pressure) + ' hPa' : show(o.altitude) + ' m'),
    windLabel(o.wind, o.bearing),
    'Drag ' + show(o.drag) + '% · Lift ' + show(o.lift) + '%',
    o.surface + ' · ' + show(o.grade) + '% grade · ' + show(o.crossGrade) + '% across',
    'Replay height is clearance above the slope.',
  ].join('\n')
}
