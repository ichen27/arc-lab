import { initial } from './physics.js'
export function csv(current, pinned, trackman, reference) {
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
      'flight_profile',
      'airborne_spin_rpm',
      'rebound_spin_rpm',
      'rebound_up_mps',
      'experimental_turf',
      'altitude_m',
      'pressure_hpa',
      'temperature_c',
      'humidity_pct',
      'shear_exponent',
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
    ['trackman', trackman],
  ]) {
    if (!shot) continue
    const inputs = [
      ...keys.map((k) => shot.input[k]),
      ...Object.keys(delivery).map((k) => shot.delivery?.[k] ?? ''),
    ]
    const air = shot.atmosphere
    const events = new Map(shot.ground?.contacts.map((c) => [c.t, c]))
    for (const [i, q] of shot.path.entries()) {
      const event = events.get(q.t)
      const calculated =
        !shot.profile || ['Arc Lab', 'Weather study', 'Experimental turf'].includes(shot.profile)
      const phase =
        q === shot.first ? 'landing' : q.t < shot.hang ? 'flight' : q.z > 0 ? 'bounce' : 'ground'
      rows.push([
        reference?.prediction
          ? { pinned: 'dimple', current: 'predicted_spin', trackman: 'predicted_launch' }[label]
          : label,
        ...[q.t, q.x, q.y, q.z, q.speed].map((v) => v.toFixed(6)),
        phase,
        [
          'Arc Lab materials v1',
          'Arc Lab materials v2',
          'Dimple saved',
          'Dimple calibrated',
          'Weather study',
          'Experimental turf',
          'Arc Lab',
        ].includes(shot.profile || 'Arc Lab')
          ? shot.profile || 'Arc Lab'
          : 'Imported',
        shot.ground?.airborneSpinRpm?.[i]?.toFixed(3) ??
          (calculated && q.t <= shot.hang
            ? (shot.input.spin * Math.exp((-shot.input.decay * q.t) / 100)).toFixed(3)
            : ''),
        event ? ((Math.hypot(...event.omega) * 30) / Math.PI).toFixed(3) : '',
        event ? event.velocity[2].toFixed(6) : '',
        shot.profile === 'Experimental turf' ? 1 : 0,
        air?.altitudeM ?? '',
        air?.pressureHpa ?? '',
        air?.temperatureC ?? '',
        air?.humidityPct ?? '',
        air?.shearExponent ?? '',
        ...inputs,
      ])
    }
  }
  return rows.map((row) => row.join(',')).join('\r\n') + '\r\n'
}
