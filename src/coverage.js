import { lime } from './theme.js'
import coverage from '../examples/strike-coverage.json' with { type: 'json' }

// Common scale across profiles. sqrt makes the sparse boundary bins visible.
export function renderCoverage(container) {
  container.replaceChildren()
  const append = (parent, tag, value) => {
    const el = document.createElement(tag)
    el.textContent = value
    parent.append(el)
    return el
  }
  const section = append(container, 'div', '')
  section.className = 'coverage'
  const {
    series,
    thresholds: [side, high],
  } = coverage
  const peak = Math.max(...series.flatMap((item) => item.grid.flat()))
  append(section, 'h3', 'Where did the simulator strike the face?')
  append(
    section,
    'p',
    'Nine clubs, the same 100,000 starting cases per design. Brighter cells contain more strikes. The large number counts strikes beyond both ' +
      side +
      ' mm horizontally and ' +
      high +
      ' mm vertically.',
  )
  const maps = append(section, 'div', '')
  maps.className = 'maps'
  for (const { grid, label, both, n } of series) {
    const tile = append(maps, 'section', '')
    append(tile, 'b', label)
    append(tile, 'strong', both.toLocaleString('en-US'))
    append(tile, 'small', ((100 * both) / n).toFixed(1) + '% beyond both limits')
    const bins = append(tile, 'div', '')
    bins.className = 'bins'
    bins.setAttribute('role', 'img')
    bins.setAttribute(
      'aria-label',
      label + ' simulation, ' + both + ' combined misses in ' + n + ' trials',
    )
    for (const [row, values] of grid.entries())
      for (const [col, count] of values.entries()) {
        const el = append(bins, 'i', '')
        el.title =
          count.toLocaleString('en-US') +
          ' strikes near ' +
          (col - 8) * 4 +
          ' mm across, ' +
          (5 - row) * 4 +
          ' mm high'
        if (count)
          el.style.backgroundColor =
            lime +
            Math.round(255 * (0.14 + 0.86 * Math.sqrt(count / peak)))
              .toString(16)
              .padStart(2, '0')
      }
    append(tile, 'small', 'Heel  →  Toe')
  }
  append(
    section,
    'p',
    'Each square spans 4 mm. High strikes are at the top. Outer cells include more distant hits. These controlled samples test training coverage. They cannot tell us how often a golfer will miss center.',
  )
}
