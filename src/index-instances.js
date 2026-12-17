// Turn repeated non-indexed triangles into an indexed draw without changing any vertex.
// Match every attribute bit-for-bit, including split normals, colour seams and heat values.
export function indexRepeatedVertices(root) {
  const seen = new Set();
  root.traverse(({ geometry: g, isInstancedMesh }) => {
    if (!g || g.index || (!isInstancedMesh && !g.isInstancedBufferGeometry) || seen.has(g)) return;
    seen.add(g);
    const count = g.attributes.position.count;
    const attributes = Object.values(g.attributes).filter(a => !a.isInstancedBufferAttribute);
    if (count > 65535 || attributes.some(a => !a.isBufferAttribute || !(a.array instanceof Float32Array) || a.count !== count)) return;
    const words = attributes.map(a => new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length));
    const indices = new Array(count), vertices = new Map();
    for (let i = 0; i < count; i++) {
      let key = '';
      for (let j = 0; j < attributes.length; j++) {
        const size = attributes[j].itemSize;
        for (let k = 0; k < size; k++) key += words[j][i * size + k] + ',';
      }
      const match = vertices.get(key);
      if (match === undefined) vertices.set(key, i);
      indices[i] = match ?? i;
    }
    if (vertices.size < count) g.setIndex(indices);
  });
}
