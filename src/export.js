import { initial } from './physics.js'
export function csv(current, pinned) {
  const keys = Object.keys(initial)
  const delivery =
    current.delivery || pinned?.delivery
      ? {
          club: 'club',
          clubSpeed: 'club_speed_mph',
          dynamicLoft: 'dynamic_loft_deg',
          attack: 'attack_deg',
          face: 'face_deg',
          path: 'club_path_deg',
          side: 'toe_mm',
          height: 'high_mm',
          faceToPath: 'face_to_path_deg',
          spinLoft: 'spin_loft_deg',
          smash: 'smash_factor',
        }
      : {}
  const rows = [
    [
      'shot',
      'time_s',
      'forward_m',
      'right_m',
      'height_m',
      'speed_mps',
      'phase',
      ...keys.map(
        (k) =>
          ({
            speed: 'ball_speed_mph',
            loft: 'launch_deg',
            direction: 'direction_deg',
            spin: 'spin_rpm',
            axis: 'axis_deg',
            wind: 'wind_mph',
            bearing: 'wind_toward_deg',
            gravity: 'gravity_mps2',
            drag: 'drag_pct',
            lift: 'lift_pct',
            decay: 'spin_decay_pct_per_s',
          })[k] || k,
      ),
      ...Object.values(delivery),
    ],
  ]
  for (const [label, shot] of [
    ['current', current],
    ['pinned', pinned],
  ]) {
    if (!shot) continue
    const inputs = [
      ...keys.map((k) => shot.input[k]),
      ...Object.keys(delivery).map((k) => shot.delivery?.[k] ?? ''),
    ]
    for (const q of shot.path) {
      const phase =
        q === shot.first ? 'landing' : q.t < shot.hang ? 'flight' : q.z > 0 ? 'bounce' : 'ground'
      rows.push([
        label,
        ...[q.t, q.x, q.y, q.z, q.speed].map((v) => v.toFixed(6)),
        phase,
        ...inputs,
      ])
    }
  }
  return rows.map((row) => row.join(',')).join('\r\n') + '\r\n'
}
