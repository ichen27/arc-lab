// Run from the repository root. Write a portable, unrigged GLB and optionally
// a compact, static build input for the Unity scene processor.
import { writeFile } from 'node:fs/promises'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { Box3, Vector3, Matrix3 } from 'three'
import { portrait } from '../src/portrait/portrait.js'

// The exporter uses the browser FileReader interface for binary blobs.
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
const root = portrait()
const floor = new Box3().setFromObject(root, true)
console.log('Bounds (m)', floor.min.toArray(), floor.max.toArray())
const glb = await new GLTFExporter().parseAsync(root, { binary: true })
await writeFile('examples/woods-2019.glb', new Uint8Array(glb))

if (process.argv[2]) {
  // Each color gets one batch. Vertex coordinates are in 0.1 mm steps,
  // normals are signed bytes, triangle indices are local to each batch.
  const batches = new Map()
  root.traverse((m) => {
    if (!m.isMesh) return
    const rgb = m.material.color.getHex()
    if (!batches.has(rgb)) batches.set(rgb, { vertices: [], indices: [] })
    const { vertices, indices } = batches.get(rgb)
    const offset = vertices.length
    const { position, normal } = m.geometry.attributes
    const normalMatrix = new Matrix3().getNormalMatrix(m.matrixWorld)
    for (let i = 0; i < position.count; i++) {
      const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld)
      const n = new Vector3().fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix)
      vertices.push([p, n])
    }
    const index = m.geometry.index
    for (let i = 0; i < (index?.count ?? position.count); i++)
      indices.push(offset + (index ? index.getX(i) : i))
  })
  const chunks = [Buffer.from('ARC1')]
  for (const [rgb, { vertices, indices }] of batches) {
    const bytes = Buffer.alloc(10 + vertices.length * 9 + indices.length * 2)
    bytes.writeUInt32LE(rgb)
    bytes.writeUInt16LE(vertices.length, 4)
    bytes.writeUInt32LE(indices.length, 6)
    let next = 10
    for (const [p, n] of vertices) {
      for (const component of p) next = bytes.writeInt16LE(Math.round(component * 1e4), next)
      for (const component of n) next = bytes.writeInt8(Math.round(component * 127), next)
    }
    for (const i of indices) next = bytes.writeUInt16LE(i, next)
    chunks.push(bytes)
  }
  await writeFile(process.argv[2], Buffer.concat(chunks))
}
