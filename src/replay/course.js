import * as T from 'three'
import { yard } from '../physics.js'

function seed() {
  let value = 5921
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0
    return value / 4294967296
  }
}
function sky(scene) {
  const dome = new T.Mesh(
    new T.SphereGeometry(1800, 48, 24),
    new T.ShaderMaterial({
      depthWrite: false,
      side: T.BackSide,
      vertexShader: `varying vec3 dir;
    void main(){
      dir=position;
      gl_Position=projectionMatrix * vec4(mat3(viewMatrix)*position,1.);
    }`,
      fragmentShader: `varying vec3 dir;
    float hash(vec2 p) {
      vec3 q=fract(vec3(p.xyx)*.1031);
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float noise(vec2 p){
      vec2 a=floor(p), b=fract(p); b=b*b*(3.-2.*b);
      return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+vec2(1,1)),b.x),b.y);
    }
    void main(){
      vec3 v=normalize(dir);
      float h=max(v.y,0.);
      vec3 sky=mix(vec3(.88,.925,.91),vec3(.18,.53,.81),pow(h,.54));
      vec2 uv=v.xz/max(.055,h)*vec2(1.45,2.35);
      float cloud=noise(uv)*.54+noise(uv*2.1)*.27+noise(uv*4.3)*.13+noise(uv*9.4)*.06;
      float sunlight=max(dot(v,normalize(vec3(-.44,.58,.69))),0.);
      sky=mix(sky,vec3(1.,.985,.957),smoothstep(.51,.82,cloud)*smoothstep(.035,.27,h)*.81);
      gl_FragColor=vec4(sky+pow(sunlight,14.)*.21+pow(sunlight,1600.)*.62,1.);
    }`,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = -5
  scene.add(dome)
}

function ground(scene, random) {
  const canvas = document.createElement('canvas')
  canvas.width = 3072
  canvas.height = 1536
  const c = canvas.getContext('2d')
  c.scale(6, 6)
  c.translate(64, 128)
  c.fillStyle = '#628342'
  c.fillRect(-64, -128, 512, 256)
  function ellipse(x, z, w, h, color, a = 0) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, z, w, h, a, 0, Math.PI * 2)
    c.fill()
  }
  for (let i = 0; i < 1500; i++)
    ellipse(
      random() * 512 - 64,
      random() * 256 - 128,
      random() * 22 + 1,
      random() * 8 + 1,
      i % 2 ? '#88a45411' : '#37592e0a',
      random() * 3,
    )
  const linePath = new Path2D(
    'M-48 9 C-3 13 10 22 36 27 S105 38 154 32 S210 49 267 40 S340 24 401 47',
  )
  c.lineWidth = 2.5
  c.strokeStyle = '#c1b797'
  c.stroke(linePath)
  c.strokeStyle = '#d3ccb0'
  c.lineWidth = 1.9
  c.stroke(linePath)
  const fairway = new Path2D(
    'M-14 0 C-11 -13 14 -7 34 -14 S78 -23 100 -22 S150 -12 170 -19 S217 -28 251 -22 S301 -5 333 -12 S389 -21 399 -8 Q420 19 375 16 C335 15 293 24 267 21 S221 16 202 20 S147 22 115 15 S80 12 45 14 S10 6 -9 7 Q-15 6 -14 0',
  )
  c.lineWidth = 6
  c.strokeStyle = '#73924a'
  c.stroke(fairway)
  c.fillStyle = '#84ab59'
  c.fill(fairway)
  c.save()
  c.clip(fairway)
  c.rotate(-0.35)
  for (let i = -100; i < 440; i += 13) {
    c.fillStyle = '#afd17654'
    c.fillRect(i, -128, 6.5, 480)
  }
  c.restore()
  for (const [x, z, r] of [
    [56, -14, 7],
    [94, 15, 8],
    [144, -19, 11],
    [181, 15, 9],
    [237, -18, 14],
    [292, 17, 13],
  ]) {
    ellipse(x, z, r + 1, r * 0.69, '#6f9446')
    ellipse(x, z, r, r * 0.64, '#a2bd68')
    ellipse(x, z, r * 0.96, r * 0.6, '#aaca73')
    const side = Math.sign(z)
    c.save()
    c.translate(x - r * 0.66, z + side * r * 0.57)
    c.rotate(side * 0.49)
    const bunker = new Path2D(
      'M-6 -2 C-5 -4 -2 -2 0 -3 S5 -4 6 -1 Q8 3 3 3 C0 3 0 1 -3 2 Q-8 3 -6 -2',
    )
    c.strokeStyle = '#577538'
    c.lineWidth = 1
    c.stroke(bunker)
    c.fillStyle = '#ebd49f'
    c.fill(bunker)
    c.restore()
  }
  // Soft contact shade for tree groups, drawn into the overhead terrain map.
  function shade(x, z, size) {
    ellipse(x + size * 0.32, z - size * 0.5, size * 0.51, size * 0.3, '#112f233a', -0.8)
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const noise = new Uint8Array(256 * 256)
  for (let i = 0; i < noise.length; i++) noise[i] = Math.round(115 + random() * 119)
  const grass = new T.DataTexture(noise, 256, 256, T.RedFormat)
  grass.wrapS = grass.wrapT = T.RepeatWrapping
  grass.repeat.set(165, 82.5)
  grass.minFilter = T.LinearMipMapLinearFilter
  grass.magFilter = T.LinearFilter
  grass.generateMipmaps = true
  grass.needsUpdate = true
  const turf = new T.Mesh(
    new T.PlaneGeometry(512, 256),
    new T.MeshStandardMaterial({ map: tex, aoMap: grass, aoMapIntensity: 0.58, roughness: 1 }),
  )
  turf.rotation.x = -Math.PI / 2
  turf.position.x = 192
  turf.receiveShadow = true
  scene.add(turf)
  // Surround the detailed patch without overlapping its depth at long range.
  const base = new T.MeshLambertMaterial({ color: 0x668947 })
  for (const [x, z, w, d] of [
    [-1032, 0, 1936, 4000],
    [1224, 0, 1552, 4000],
    [192, -1064, 512, 1872],
    [192, 1064, 512, 1872],
  ]) {
    const slab = new T.Mesh(new T.PlaneGeometry(w, d), base)
    slab.rotation.x = -Math.PI / 2
    slab.position.set(x, 0, z)
    scene.add(slab)
  }
  return shade
}

function landscape(scene, random, shade) {
  const trees = [],
    leaves = [],
    pines = [],
    ridges = []
  const add = (list, x, y, z, sx, sy, sz, color, tilt = 0) =>
    list.push([x, y, z, sx, sy, sz, color, tilt])
  const pick = (list) => list[Math.floor(random() * list.length)]
  function tree(x, z, height) {
    const pine = random() < 0.48
    const h = height
    if (Math.hypot(x, z) > 26) shade(x, z, h)
    add(trees, x, h * 0.3, z, h * 0.017, h * 0.6, h * 0.017, 0x594737)
    if (pine) {
      const tint = pick([0x295345, 0x355d46, 0x3c6341, 0x214e42, 0x44674b])
      for (let j = 0; j < 4; j++) {
        const r = h * (0.23 - 0.035 * j)
        add(pines, x, (0.39 + 0.145 * j) * h, z, r, h * 0.4, r, tint)
      }
    } else {
      const tint = pick([0x4e7837, 0x456934, 0x779541, 0x4d723d, 0x507a48, 0x617f39])
      for (let j = 0; j < 6; j++) {
        const a = j * 2.4,
          r = h * (0.22 + random() * 0.09)
        add(
          leaves,
          x + Math.sin(a) * h * 0.2,
          (0.56 + j * 0.042) * h,
          z + Math.cos(a) * h * 0.2,
          r,
          r * 0.96,
          r,
          tint,
          random(),
        )
      }
    }
  }
  for (let i = 0; i < 390; i++) {
    const x = random() * 476 - 57,
      s = i % 2 ? 1 : -1
    const z = (Math.min(26, Math.abs(x) * 0.34) + 19 + random() ** 1.8 * 77) * s
    tree(x, z, 5 + random() * 11)
  }
  for (let i = 0; i < 56; i++) tree(-14 - random() * 36, random() * 62 - 31, 7 + random() * 12)
  for (let i = 0; i < 110; i++) {
    const a = i * 2.39997,
      d = 390 + random() * 290,
      h = 42 + random() ** 2 * 98
    add(
      ridges,
      155 + d * Math.cos(a),
      -15,
      d * Math.sin(a),
      90 + random() * 125,
      h,
      90 + random() * 110,
      pick([0x46685b, 0x507963, 0x3b6254, 0x537364]),
      random() * 0.16,
    )
  }
  function batch(geometry, items, flat = false) {
    const mesh = new T.InstancedMesh(
      geometry,
      new T.MeshLambertMaterial({ flatShading: flat }),
      items.length,
    )
    const obj = new T.Object3D()
    items.forEach(([x, y, z, w, h, d, tint, tilt], i) => {
      obj.position.set(x, y, z)
      obj.rotation.set(0, i * 2.4, tilt)
      obj.scale.set(w, h, d)
      obj.updateMatrix()
      mesh.setMatrixAt(i, obj.matrix)
      mesh.setColorAt(i, new T.Color(tint).multiplyScalar(0.87 + 0.22 * random()))
    })
    scene.add(mesh)
  }
  batch(new T.CylinderGeometry(0.62, 1, 1, 6), trees)
  batch(new T.ConeGeometry(1, 1, 9), pines, true)
  batch(new T.IcosahedronGeometry(1, 1), leaves, true)
  batch(new T.IcosahedronGeometry(1, 1), ridges, true)
}

function flags(scene) {
  const white = new T.MeshStandardMaterial({ color: 0xf2f7f4 })
  const pole = new T.CylinderGeometry(0.024, 0.024, 2.24, 8)
  const fabric = new T.BufferGeometry()
  fabric.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0, 0, 0.07, -0.1, 0.78, 0, -0.43, 0], 3),
  )
  const red = new T.MeshBasicMaterial({ color: 0xf04c32, side: T.DoubleSide })
  for (const [x, z] of [
    [56, -14],
    [94, 15],
    [144, -19],
    [181, 15],
    [237, -18],
    [292, 17],
  ]) {
    const stick = new T.Mesh(pole, white),
      flag = new T.Mesh(fabric, red)
    stick.position.set(x, 1.12, z)
    flag.position.set(x, 2.24, z)
    scene.add(stick, flag)
  }
  for (const z of [-2.4, 1.6]) {
    const marker = new T.Mesh(new T.SphereGeometry(0.092, 16, 10), white)
    marker.position.set(0.08, 0.049, z)
    marker.scale.y = 0.85
    marker.castShadow = true
    scene.add(marker)
  }
  for (let yd = 50; yd <= 350; yd += 50) {
    const sign = document.createElement('canvas')
    sign.width = 256
    sign.height = 124
    const c = sign.getContext('2d')
    c.fillStyle = '#183426'
    c.fillRect(0, 0, 256, 124)
    c.strokeStyle = '#dae4c8'
    c.lineWidth = 5
    c.strokeRect(7, 7, 242, 110)
    c.textAlign = 'center'
    c.fillStyle = 'white'
    c.font = 'bold 91px system-ui'
    c.fillText(String(yd), 128, 94)
    const tex = new T.CanvasTexture(sign)
    tex.colorSpace = T.SRGBColorSpace
    const board = new T.Mesh(
      new T.PlaneGeometry(2.8, 1.35),
      new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }),
    )
    board.position.set(yd * yard, 0.71, yd % 100 === 0 ? -7 : 7)
    board.rotation.y = -Math.PI / 2
    scene.add(board)
  }
}

export function course(scene) {
  const random = seed()
  scene.background = new T.Color(0xb5d2dd)
  scene.fog = new T.FogExp2(0xbcd5dc, 0.00355)
  scene.add(new T.HemisphereLight(0xe4f2ff, 0xbac699, 1.7))
  const sun = new T.DirectionalLight(0xffebc6, 2.2)
  sun.position.set(-4.4, 5.8, 6.9)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, {
    left: -3.5,
    right: 3.5,
    top: 3.5,
    bottom: -3.5,
    near: 1,
    far: 24,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00012
  sun.shadow.normalBias = 0.0015
  scene.add(sun)
  sky(scene)
  landscape(scene, random, ground(scene, random))
  flags(scene)
}
