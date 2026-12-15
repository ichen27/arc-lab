// Static sculpture. All dimensions here are in millimetres, +Y up, +Z toward the flag.
import {
  BufferGeometry,
  CatmullRomCurve3,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const vector = (xyz) => new Vector3(...xyz)
const up = vector([0, 1, 0])
export function group(parent, name, at = [0, 0, 0], turn = 0, tilt = 0) {
  const g = new Group()
  g.name = name
  g.position.set(...at)
  g.rotation.set(tilt, turn, 0, 'YXZ')
  parent.add(g)
  return g
}

export function studioTools() {
  const materials = new Map()
  function surface(parent, geometry, color, at = [0, 0, 0]) {
    if (!materials.has(color)) {
      const metal = color === 0xb9c5ce || color === 0x828e99
      materials.set(
        color,
        new MeshStandardMaterial({
          color,
          roughness: metal ? 0.28 : 0.82,
          metalness: metal ? 0.42 : 0,
          side: DoubleSide,
        }),
      )
    }
    const mesh = new Mesh(geometry, materials.get(color))
    mesh.position.set(...at)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  function oval(parent, color, at, radii) {
    const mesh = surface(parent, new SphereGeometry(1, 20, 14), color, at)
    mesh.scale.set(...radii)
    return mesh
  }
  function block(parent, color, at, size, r = 1.5) {
    return surface(parent, new RoundedBoxGeometry(...size, 2, r), color, at)
  }
  function line(parent, color, r, points) {
    const path = new CatmullRomCurve3(points.map(vector))
    return surface(parent, new TubeGeometry(path, points.length * 3, r, 8, false), color)
  }
  // Horizontal sections: height, half width, depth radius, centre X and Z,
  // optional yaw. The shape callback sculpts local points before twisting.
  function loft(parent, color, sections, shape = () => {}, count = 36) {
    const vertices = [],
      triangles = []
    for (const [i, [y, w, d, x = 0, z = 0, turn = 0]] of sections.entries()) {
      const base = vertices.length / 3
      for (let j = 0; j < count; j++) {
        const a = (j * 2 * Math.PI) / count
        const p = new Vector3(Math.sin(a) * w, y, Math.cos(a) * d)
        shape(p, a, i)
        p.applyAxisAngle(up, turn)
        vertices.push(p.x + x, p.y, p.z + z)
        if (i > 0) {
          const b = base + j,
            c = base + ((j + 1) % count)
          triangles.push(b - count, c - count, b, b, c - count, c)
        }
      }
    }
    const last = vertices.length / 3 - count
    for (let j = 1; j < count - 1; j++) triangles.push(0, j + 1, j, last, last + j, last + j + 1)
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(vertices, 3))
    geo.setIndex(triangles)
    geo.computeVertexNormals()
    return surface(parent, geo, color)
  }
  // A tapered solid along a line, with its profile specified at fractions of the span.
  function span(parent, color, a, b, rings) {
    const axis = vector(b).sub(vector(a))
    const sleeve = loft(
      parent,
      color,
      rings.map(([u, r, d = r]) => [u * axis.length(), r, d]),
      undefined,
      24,
    )
    sleeve.position.set(...a)
    sleeve.quaternion.setFromUnitVectors(up, axis.normalize())
    return sleeve
  }
  return { surface, oval, block, line, loft, span }
}
