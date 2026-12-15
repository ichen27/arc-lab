import { Group } from 'three'
import { group, studioTools, vector } from './sculpt.js'
import { portraitHead } from './head.js'

const red = 0xb30923,
  hem = 0x921027,
  skin = 0x81422e,
  black = 0x1c1e28,
  leather = 0x10121a,
  piping = 0x32343f,
  white = 0xf2f0e7,
  steel = 0xb9c5ce,
  sole = 0x272930

function shoe(parent, tools, lead) {
  const { loft, line, oval, block } = tools
  const foot = lead
    ? group(parent, 'Lead shoe', [114, 1, 162], -1.02)
    : group(parent, 'Trail shoe', [-50, 163.55, -232], -0.39, 1.025)
  const round = (p, a) => {
    p.x *= 1 + 0.155 * Math.abs(Math.cos(a)) + 0.07 * Math.cos(a)
  }
  loft(
    foot,
    leather,
    [
      [1, 49, 136, 0, 51],
      [6, 55, 145, 0, 50],
      [16, 56, 147, 0, 50],
      [21, 55, 145, 0, 50],
    ],
    round,
  )
  loft(
    foot,
    sole,
    [
      [14, 56, 147, 0, 50],
      [18, 57, 147, 0, 50],
      [23, 56, 146, 0, 50],
    ],
    round,
  )
  loft(
    foot,
    black,
    [
      [20, 55, 146, 0, 50],
      [32, 55, 144, 0, 50],
      [43, 54, 132, 0, 42],
      [54, 51, 111, 0, 25],
      [70, 46, 86, 0, 8],
      [87, 44, 70, 0, -9],
      [98, 43, 61, 0, -13],
    ],
    round,
  )
  for (const s of [-1, 1]) {
    line(foot, piping, 1.6, [
      [s * 44, 27, -42],
      [s * 54, 43, 13],
      [s * 50, 47, 74],
      [s * 45, 43, 118],
      [s * 29, 46, 149],
    ])
    for (const z of [-52, -8, 72, 116, 155]) oval(foot, piping, [s * 31, 1, z], [10, 2, 10])
  }
  for (let i = 0; i < 6; i++) {
    const z = 57 + i * 10,
      y = 84 - i * 4.8
    block(foot, piping, [0, y, z], [46, 3, 4], 1).rotation.y = i % 2 ? 0.12 : -0.12
  }
}
function trousers(parent, tools) {
  const { loft, line, block } = tools
  const fold = (p, a, i) => {
    const w = Math.sin(a * 4 + i * 1.8) + 0.55 * Math.sin(7 * a - i * 0.7)
    p.z += w * (i < 8 ? 3.8 : 2.1)
    p.y += Math.sin(a * 2 + i * 0.6) * 7
  }
  loft(
    parent,
    black,
    [
      [75, 67, 71, 120, 166],
      [92, 68, 73, 115, 159],
      [101, 63, 68, 116, 155],
      [114, 67, 70, 116, 153],
      [136, 59, 67, 112, 154],
      [150, 62, 68, 112, 154],
      [200, 60, 65, 109, 157],
      [337, 65, 71, 105, 160],
      [441, 64, 68, 106, 171],
      [472, 68, 73, 105, 174],
      [489, 65, 71, 105, 170],
      [530, 72, 76, 103, 168],
      [657, 82, 90, 101, 145],
      [806, 94, 114, 97, 110],
      [901, 93, 112, 98, 89],
      [974, 80, 105, 85, 80],
    ],
    fold,
  )
  loft(
    parent,
    black,
    [
      [165, 58, 54, -65, -190],
      [184, 61, 59, -62, -187],
      [205, 60, 61, -58, -183],
      [225, 69, 67, -54, -199],
      [241, 65, 68, -53, -193],
      [265, 66, 67, -53, -178],
      [360, 67, 73, -51, -130],
      [464, 68, 74, -49, -72],
      [501, 66, 71, -48, -49],
      [517, 70, 72, -46, -38],
      [545, 69, 76, -47, -22],
      [605, 73, 81, -50, -15],
      [747, 86, 102, -57, -2],
      [849, 98, 107, -62, 9],
      [930, 98, 111, -68, 14],
      [978, 76, 103, -67, 21],
    ],
    fold,
  )
  loft(parent, black, [
    [810, 63, 45, 21, 38, -0.34],
    [837, 139, 88, 22, 38, -0.34],
    [873, 171, 113, 23, 39, -0.34],
    [910, 183, 130, 25, 41, -0.32],
    [974, 175, 132, 25, 48, -0.29],
    [1015, 166, 124, 26, 53, -0.25],
  ])
  const belt = group(parent, 'Belt', [25, 1003, 52], -0.25)
  loft(belt, leather, [
    [-21, 173, 131],
    [-19, 175, 132],
    [18, 174, 130],
    [20, 172, 128],
  ])
  block(belt, 0x828e99, [0, 0, 133], [64, 34, 7], 3)
  block(belt, sole, [0, 0, 137], [52, 24, 3])
  block(belt, steel, [-16, 0, 140], [30, 4, 2])
  for (const a of [-2.75, -1.55, -0.52, 0.52, 1.55, 2.75]) {
    block(belt, black, [176 * Math.sin(a), 0, 133 * Math.cos(a)], [14, 51, 8]).rotation.y = a
  }
  for (const s of [-1, 1]) {
    line(belt, piping, 2, [
      [s * 47, -82, -139],
      [s * 93, -80, -129],
      [s * 145, -86, -98],
    ])
    shoe(parent, tools, s === 1)
  }
}
function shirt(parent, { loft, line }, neutral = false) {
  loft(
    parent,
    red,
    [
      [1016, 168, 126, 26, 53, -0.24],
      [1026, 174, 129, 24, 54, -0.2],
      [1042, 183, 138, 21, 54, -0.16],
      [1059, 177, 133, 18, 55, -0.12],
      [1070, 183, 139, 16, 55, -0.08],
      [1106, 173, 133, 12, 55, 0],
      [1140, 172, 133, 8, 52, 0.08],
      [1184, 175, 134, 5, 48, 0.18],
      [1230, 178, 135, 2, 45, 0.28],
      [1260, 184, 137, -1, 42, 0.38],
      [1295, 192, 143, -3, 38, 0.49],
      [1330, 201, 148, -5, 36, 0.54],
      [1370, 211, 156, -8, 33, 0.61],
      [1410, 219, 156, -12, 29, 0.66],
      [1455, 228, 150, -13, 25, 0.68],
      [1497, 228, 140, -14, 24, 0.68],
      [1535, 207, 125, -14, 25, 0.67],
      [1564, 147, 99, -11, 28, 0.6],
      [1583, 82, 77, -7, 34, 0.48],
    ].map((row) => (neutral ? [row[0] - 1000, row[1], row[2]] : row)),
    (p, a, i) => {
      const w =
        (i < 12 ? 1 : 0.48) *
        (4 * Math.sin(a * 7 + i * 1.2) +
          3 * Math.cos(a * 3 + i * 2.9) +
          2 * Math.sin(a * 12 - i * 0.8))
      p.z += w * Math.cos(a)
      p.x += w * Math.sin(a)
      if (!neutral) p.y += Math.sin(a * 2 + i * 0.41) * 9 - Math.sin(a) * Math.max(0, i - 7) * 2.8
    },
    56,
  )
  if (neutral) return
  loft(parent, skin, [
    [1545, 77, 69, -7, 41],
    [1616, 64, 68, -3, 48],
    [1696, 72, 75, -5, 54],
  ])
  loft(
    parent,
    red,
    [
      [1538, 91, 82, -7, 35],
      [1562, 92, 84, -7, 35],
      [1579, 83, 80, -6, 38],
      [1606, 74, 73, -4, 42],
      [1613, 75, 74, -4, 42],
    ],
    (p, a) => {
      p.y -= Math.cos(a) * 8
    },
  )
  const band = []
  for (let i = 0; i <= 32; i++) {
    const a = (i * Math.PI) / 16
    band.push([-4 + 75 * Math.sin(a), 1610 - 8 * Math.cos(a), 42 + 74 * Math.cos(a)])
  }
  line(parent, hem, 1.1, band)
}

function arms(parent, tools, rig = null) {
  const { span, oval, block, line } = tools
  const shaft = vector([-0.86, 0.437, -0.32]).normalize()
  const point = (d) => vector([327, 1729, 108]).addScaledVector(shaft, d).toArray()
  for (const lead of [true, false]) {
    const arm = group(parent, lead ? 'Lead arm and glove' : 'Trail arm')
    const shoulder = rig ? [0, 0, 0] : lead ? [133, 1464, -91] : [-153, 1502, 136]
    const elbow = rig ? [0, 1000, 0] : lead ? [403, 1421, 27] : [108, 1462, 324]
    const hand = rig ? [0, 2000, 0] : point(lead ? -39 : 39)
    const side = lead ? 'Lead' : 'Trail'
    const upper = rig ? group(rig, side + 'Arm') : arm
    const lower = rig ? group(rig, side + 'Forearm') : arm
    if (rig) lower.position.y = -1000
    const cloth = group(upper, 'Sleeve')
    span(cloth, red, shoulder, elbow, [
      [-0.26, 24],
      [-0.19, 64],
      [-0.06, 90],
      [0.1, 95],
      [0.31, 86],
      [0.43, 81],
      [0.47, 83],
      [0.51, 78],
      [0.56, 80],
      [0.64, 74],
      [0.65, 72],
    ])
    span(cloth, hem, shoulder, elbow, [
      [0.616, 76.7],
      [0.625, 76.2],
    ])
    span(upper, skin, shoulder, elbow, [
      [0.57, 65],
      [0.69, 64],
      [0.82, 55],
      [0.93, 47],
      [1.015, 44],
      [1.09, 26],
      [1.12, 5],
    ])
    span(lower, skin, elbow, hand, [
      [-0.09, 27],
      [-0.033, 42],
      [0.06, 47],
      [0.18, 54],
      [0.28, 52],
      [0.42, 46],
      [0.64, 35],
      [0.8, 30],
      [0.95, 31],
      [1, 29],
    ])
    const shade = lead ? white : skin
    if (lead) {
      span(lower, shade, elbow, hand, [
        [0.75, 34],
        [0.78, 36],
        [0.88, 35],
        [0.96, 39],
      ])
      span(lower, piping, elbow, hand, [
        [0.78, 36.5],
        [0.8, 36.5],
      ])
    }
    const grip = rig ? group(rig, side + 'Hand') : group(arm, 'Grip', hand)
    if (!rig) grip.quaternion.setFromUnitVectors(vector([1, 0, 0]), shaft.clone().negate())
    oval(grip, shade, [0, -11, lead ? -10 : 11], [49, 42, 33])
    for (let i = 0; i < 4; i++) {
      const x = i * 19 - 28,
        s = lead ? 1 : -1
      line(grip, shade, 10.3, [
        [x, -12, -17 * s],
        [x, 15, -18 * s],
        [x, 24 + (i % 2) * 2, 0],
        [x, 17, 17 * s],
        [x, 3, 21 * s],
      ])
    }
    line(grip, shade, 13, [
      [22, -21, 0],
      [2, -9, 25],
      [-23, 7, 27],
    ])
    if (lead) block(grip, leather, [7, -25, -38], [40, 21, 4])
  }
  if (rig) return
  const club = group(parent, 'Blade iron')
  span(club, steel, point(0), point(804), [
    [0, 7.5],
    [0.6, 5.2],
    [0.61, 5],
    [1, 4.3],
  ])
  span(club, leather, point(-131), point(127), [
    [0, 15],
    [0.02, 15],
    [0.035, 13],
    [1, 11],
  ])
  for (const i of [-123, 115, 121])
    span(club, piping, point(i), point(i + 2), [
      [0, 14],
      [1, 14],
    ])
  span(club, 0x828e99, point(763), point(816), [
    [0, 7],
    [1, 9],
  ])
  const iron = group(club, 'Clubhead', point(814), 0.27, -0.36)
  iron.rotation.z = -0.98
  block(iron, steel, [40, -7, 0], [92, 46, 14], 6)
  block(iron, 0x828e99, [43, -17, -6], [84, 22, 12], 5)
  for (let i = -4; i <= 4; i++) block(iron, sole, [42, -7 + i * 4, 7], [73, 0.75, 0.5], 0.2)
}
export function portrait() {
  const root = new Group()
  root.name = 'Tiger Woods · 2019 · Held finish'
  root.scale.setScalar(0.001)
  const tools = studioTools()
  trousers(group(root, 'Trousers and golf shoes'), tools)
  shirt(group(root, 'Mock neck'), tools)
  arms(root, tools)
  portraitHead(group(root, 'Portrait', [-6, 1723, 68], -0.064, -0.104), tools)
  return root
}

// Separate pivot-local meshes for the Web player. The elbow and knee spans
// use unit lengths. The shirt keeps its cross-sections for the spine twist.
export function playerParts() {
  const rig = new Group()
  rig.scale.setScalar(0.001)
  const tools = studioTools()
  portraitHead(group(rig, 'Head'), tools)
  shirt(group(rig, 'Shirt'), tools, true)
  arms(new Group(), tools, rig)
  const lower = new Group()
  trousers(lower, tools)
  for (const name of ['Lead shoe', 'Trail shoe', 'Belt']) {
    const piece = lower.getObjectByName(name)
    piece.name = name.replace(' shoe', 'Shoe')
    piece.position.set(0, 0, 0)
    piece.quaternion.identity()
    rig.add(piece)
  }
  for (const side of ['Lead', 'Trail']) {
    const wrinkles = (p, a, i) => {
      p.z += Math.sin(4 * a + 1.8 * i) * 3 + Math.sin(7 * a - 0.7 * i) * 1.8
      p.y += Math.sin(2 * a + 0.5 * i) * 10
    }
    tools.loft(
      group(rig, side + 'Thigh'),
      black,
      [
        [-106, 68, 90],
        [-36, 92, 113],
        [75, 99, 114],
        [244, 96, 109],
        [485, 87, 99],
        [706, 77, 86],
        [917, 69, 74],
        [964, 71, 77],
        [1000, 68, 73],
        [1075, 56, 60],
        [1100, 42, 43],
      ],
      wrinkles,
    )
    tools.loft(
      group(rig, side + 'Shin'),
      black,
      [
        [-85, 51, 52],
        [-31, 65, 72],
        [8, 69, 73],
        [55, 66, 70],
        [100, 67, 73],
        [227, 65, 71],
        [522, 63, 68],
        [720, 61, 65],
        [841, 60, 67],
        [900, 66, 70],
        [940, 64, 68],
        [970, 68, 72],
        [1000, 66, 72],
      ],
      wrinkles,
    )
  }
  rig.updateMatrixWorld()
  return rig
}
