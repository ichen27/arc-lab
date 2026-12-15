import { landingMiss } from './summary.js'

const $ = (id) => document.getElementById(id)
const signed = (value, places = 1) =>
  Math.abs(value).toFixed(places) + (Math.abs(value) < 0.05 ? '' : value < 0 ? ' L' : ' R')

export function spinComparison(shot, pin, full) {
  return !!(
    shot &&
    pin &&
    full &&
    !shot.delivery &&
    ['Dimple calibrated', 'Experimental turf', 'Dimple engine v1'].includes(pin.profile) &&
    ['speed', 'loft', 'direction'].every((k) => shot.input[k] === pin.input[k]) &&
    ['spin', 'axis'].every((k) => shot.input[k] === full.input[k])
  )
}

export function renderComparison(shot, pin, full, goal) {
  const board = $('board')
  board.hidden = !(shot && pin && full && goal)
  if (board.hidden) return
  const prediction = goal.prediction
  const spin = spinComparison(shot, pin, full)
  const labels = spin
    ? ['Dimple', prediction ? 'Dimple + predicted spin' : 'Dimple + TrackMan spin']
    : ['Pinned', shot.profile === 'Free head v1' ? 'Free head' : 'Current']
  $('comparisonHeading').textContent = prediction ? 'TrackMan prediction' : 'TrackMan comparison'
  $('comparisonInfo').textContent = prediction
    ? (goal.method === 'delivery'
        ? 'Estimated from club delivery only. The landing estimate stays fixed as weather changes.'
        : 'Experimental · Estimated launch and still-air landing. Gap is distance to the estimate.') +
      (prediction === 'extrapolated' ? ' Outside the training range.' : '')
    : 'Recorded reference · First landing before roll'
  $('comparisonInfo').classList.toggle('outside', prediction === 'extrapolated')
  $('comparisonBody').replaceChildren(
    ...[pin, shot, full, goal].map((s, i) => {
      const tr = document.createElement('tr')
      const input = s.input
      const values = [
        [
          ...labels,
          prediction ? 'Predicted launch' : 'TrackMan launch',
          prediction ? 'Predicted landing' : 'Reported landing',
        ][i],
        s.carry.toFixed(1),
        signed(s.offline),
        input ? landingMiss(s.first, goal).toFixed(2) : '—',
        ...(input
          ? [
              input.speed.toFixed(1),
              input.loft.toFixed(1),
              signed(input.direction),
              Math.round(input.spin),
              signed(input.axis),
            ]
          : Array(5).fill('—')),
      ]
      for (const [j, value] of values.entries()) {
        const td = document.createElement(j === 0 ? 'th' : 'td')
        td.textContent = value
        tr.append(td)
      }
      return tr
    }),
  )
}
