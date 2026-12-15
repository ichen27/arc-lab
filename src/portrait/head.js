// Sculpt the brow, orbital recesses, cheekbones, muzzle and bridge directly
// into the transverse sections. Coordinates are local to the head.
const skin = 0x81422e,
  dark = 0x47241d,
  cap = 0x171925,
  seam = 0x292c3b
const bell = (x, width) => Math.exp(-((x / width) ** 2))
export function portraitHead(parent, { loft, oval, line }) {
  const profile = [
    [-117, 16, 24, 0, 61],
    [-113, 31, 35, 0, 53],
    [-105, 43, 50, 0, 41],
    [-93, 54, 64, 0, 25],
    [-82, 62, 77, 0, 9],
    [-73, 67, 82, 0, 4],
    [-68, 69, 85, 0, 3],
    [-62, 70, 87, 0, 2],
    [-55, 72, 89, 0, 0],
    [-49, 73, 91, 0, -2],
    [-43, 75, 93, 0, -5],
    [-39, 76, 94, 0, -6],
    [-35, 77, 95, 0, -7],
    [-30, 78, 96, 0, -8],
    [-26, 79, 97, 0, -10],
    [-20, 80, 98, 0, -11],
    [-14, 81, 99, 0, -12],
    [-8, 81, 99, 0, -12],
    [-3, 81, 100, 0, -12],
    [3, 81, 100, 0, -12],
    [9, 81, 101, 0, -12],
    [15, 80, 101, 0, -11],
    [20, 80, 102, 0, -10],
    [26, 81, 103, 0, -10],
    [34, 82, 103, 0, -10],
    [45, 83, 102, 0, -11],
    [63, 82, 100, 0, -12],
    [85, 73, 88, 0, -12],
    [104, 51, 64, 0, -12],
    [114, 20, 33, 0, -12],
  ]
  loft(
    parent,
    skin,
    profile,
    (p) => {
      const { x, y, z } = p
      if (z <= 0) return
      const dx = Math.abs(x)
      const cheek = 10 * bell(dx - 46, 22) * bell(y + 22, 20)
      const orbit = 7 * bell(dx - 33, 18) * bell(y - 3, 10)
      const brow = 6 * bell(dx - 32, 27) * bell(y - 19, 9)
      const tip = 20 * bell(y + 31, 10) * bell(x, 18)
      const bridge = 17 * bell(x, 11) * bell(y + 14, 24)
      const mouth = 8 * bell(x, 34) * bell(y + 60, 17)
      const fold = 2.5 * bell(dx - (24 - (y + 41) * 0.38), 3) * bell(y + 54, 16)
      p.z += cheek - orbit + brow + tip + bridge + mouth - fold
      p.x += Math.sign(x) * 3.2 * bell(dx - 51, 16) * bell(y + 69, 24)
    },
    112,
  )
  for (const s of [-1, 1]) {
    const path = (points) => points.map(([x, y, z]) => [x * s, y, z])
    oval(parent, skin, [81 * s, -19, -9], [14, 28, 17]).rotation.z = -s * 0.15
    oval(parent, 0x713a2b, [91 * s, -17, -5], [4.7, 17, 11])
    line(
      parent,
      skin,
      3.4,
      path([
        [90, -31, 0],
        [94, -14, -14],
        [93, 1, -12],
        [89, 2, 1],
        [90, -12, 6],
      ]),
    )
    oval(parent, skin, [13 * s, -36, 96], [10, 7, 7])
    oval(parent, dark, [12 * s, -40, 101], [4, 1.8, 2]).rotation.z = -s * 0.18
    const eye = oval(parent, 0xb5856a, [33 * s, 2.5, 76.7], [15.9, 4.35, 4.6])
    eye.rotation.set(0, s * 0.397, s * 0.09)
    oval(parent, 0x291916, [32 * s, 3, 81.8], [5, 4, 2]).rotation.y = 0.39 * s
    oval(parent, 0x110e11, [32 * s, 3.3, 83.2], [2.4, 2.7, 1])
    oval(parent, 0xe6d5b9, [32 * s - 1.1, 4.5, 84.1], [0.85, 0.79, 0.6])
    line(
      parent,
      dark,
      1.55,
      path([
        [17, 1, 84.7],
        [24, 5.3, 84.5],
        [34, 7, 81],
        [43, 6.6, 76.7],
        [50, 4, 71],
      ]),
    )
    line(
      parent,
      0x80422e,
      1.1,
      path([
        [19, -1, 84.7],
        [28, -2.2, 82.5],
        [40, -1, 78.7],
        [49, 3, 71.7],
      ]),
    )
    line(
      parent,
      0x38241e,
      2.7,
      path([
        [13, 15, 91],
        [24, 16, 91],
        [37, 18, 85],
        [49, 18, 75],
        [59, 13, 62],
      ]),
    )
    line(
      parent,
      0x422720,
      1.55,
      path([
        [44, 18, 79],
        [53, 16, 71],
        [61, 12, 61],
      ]),
    )
    line(
      parent,
      0x672b25,
      3.6,
      path([
        [0, -61, 97],
        [8, -59, 97],
        [17, -60.7, 94],
        [24, -63, 90],
      ]),
    )
    line(
      parent,
      0x492526,
      1.3,
      path([
        [0, -64, 100],
        [12, -64, 98],
        [21, -64.5, 92],
        [27, -65, 86.5],
      ]),
    )
    // Closely cropped sideburns taper ahead of the ears.
    line(
      parent,
      0x281e20,
      4.3,
      path([
        [77, 6, 17],
        [77, 21, 24],
        [75, 37, 29],
      ]),
    )
  }
  oval(parent, 0x964739, [0, -69, 94.3], [20, 5.4, 5.2])
  loft(
    parent,
    0x251e21,
    [
      [2, 81, 69, 0, -44],
      [25, 85, 75, 0, -42],
      [48, 84, 79, 0, -38],
    ],
    (p, a) => {
      p.y += 26 * Math.cos(a)
    },
  )
  const crown = [
    [18, 87, 108, 0, -9],
    [23, 89, 111, 0, -9],
    [41, 91, 111, 0, -10],
    [65, 89, 108, 0, -12],
    [88, 81, 96, 0, -14],
    [106, 66, 78, 0, -17],
    [119, 41, 51, 0, -19],
    [125, 13, 16, 0, -20],
    [126, 2, 3, 0, -20],
  ]
  const edge = (a, i) => Math.cos(a) * 16 * Math.max(0, 1 - i / 6)
  loft(
    parent,
    cap,
    crown,
    (p, a, i) => {
      p.y += edge(a, i)
    },
    64,
  )
  for (let j = 0; j < 6; j++) {
    const a = ((j + 0.5) * Math.PI) / 3
    line(
      parent,
      seam,
      0.67,
      crown
        .slice(0, 8)
        .map(([y, w, d, x, z], i) => [w * Math.sin(a), y + edge(a, i), z + d * Math.cos(a)]),
    )
    oval(
      parent,
      0x363947,
      [81 * Math.sin(a), 88 + edge(a, 4), 96 * Math.cos(a) - 14],
      [2.2, 2.1, 2.2],
    )
  }
  oval(parent, cap, [0, 126, -20], [7, 3.8, 7])
  // A cambered bill, curved downward at both temples.
  const camber = (x) => 19 * (x / 91) ** 2
  loft(
    parent,
    cap,
    [
      [34, 88, 61, 0, 107],
      [35, 90, 64, 0, 107],
      [39, 91, 64, 0, 107],
      [41, 89, 62, 0, 107],
    ],
    (p) => {
      p.y -= camber(p.x) + (p.z - 48) * 0.047
    },
    80,
  )
  for (let r = 0; r < 3; r++) {
    const points = []
    for (let j = -16; j <= 16; j++) {
      const a = (j * Math.PI) / 32,
        x = (87 - r * 3) * Math.sin(a),
        z = 107 + (60 - r * 3) * Math.cos(a)
      points.push([x, 41 - camber(x) - (z - 48) * 0.047, z])
    }
    line(parent, seam, 0.48, points)
  }
}
