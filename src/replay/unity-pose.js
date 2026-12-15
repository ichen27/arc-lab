// Match ArcGolfer.Apply. Positions are metres from the ball's resting footprint.
// The shared swing function already accounts for delivery, tempo and strike point.
export function unityPose(swing, t) {
  const p = swing(t)
  const pose = []
  for (const v of [p.grip, p.head, p.hosel, p.shaft, p.normal, p.high]) {
    pose.push(v.x, v.z, v.y) // forward, right, up
  }
  pose.push(p.hips, p.chest, p.shift, p.rise, p.wood ? 1 : 0, t)
  return pose
}
