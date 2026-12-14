// Keep the complete authored shop silhouette and albedo visible from across town.
// Furniture, facade and signs share an atlas in the distant representation.
import {
  BufferGeometry, CanvasTexture, BufferAttribute, Group, Matrix3, Matrix4,
  Mesh, MeshStandardMaterial, SRGBColorSpace, Vector2, Vector3,
} from 'three';

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeStaticGeometry } from './static-mesh-batch.js';

export function createRoomDetail(group, model) {
  const byMaterial = new Map();
  const inverse = group.matrixWorld.clone().invert();
  const visible = model.visible;
  model.visible = true;
  model.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const attributes = Object.keys(mesh.geometry.attributes).sort().join(',');
    const key = mesh.material.uuid + attributes + Boolean(mesh.geometry.index);
    if (!byMaterial.has(key)) byMaterial.set(key, { material: mesh.material, parts: [] });
    const matrix = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
    byMaterial.get(key).parts.push(bakeStaticGeometry(mesh, matrix));
  });
  model.visible = visible;
  const detail = new Group();
  for (const { material, parts } of byMaterial.values()) {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    detail.add(mesh);
  }
  return detail;
}

export function createRoomOverview(group) {
  const sources = [];
  group.traverseVisible(node => {
    if (node.isMesh && !Array.isArray(node.material) && node.geometry.attributes.position) sources.push(node);
  });
  if (!sources.length || typeof document === 'undefined') return null;
  const maps = [...new Set(sources.map(mesh => mesh.material.map || null))];
  const tile = 128, columns = Math.ceil(Math.sqrt(maps.length));
  const canvas = document.createElement('canvas');
  canvas.width = columns * tile;
  canvas.height = Math.ceil(maps.length / columns) * tile;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  maps.forEach((map, i) => {
    if (map?.image) ctx.drawImage(map.image, i % columns * tile, Math.floor(i / columns) * tile, tile, tile);
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.flipY = false;
  const overview = new Group();
  const inverse = group.matrixWorld.clone().invert();
  const point = new Vector3(), normal = new Vector3(), uv = new Vector2();
  for (const transparent of [false, true]) {
    // Allocate the final buffers once instead of growing seven arrays and copying them.
    const meshes = sources.filter(mesh => Boolean(mesh.material.transparent) === transparent);
    if (!meshes.length) continue;
    const vertices = meshes.reduce((count, m) => count + m.geometry.attributes.position.count, 0);
    const elements = meshes.reduce((count, m) => count + (m.geometry.index ?? m.geometry.attributes.position).count, 0);
    const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3);
    const colors = new Float32Array(vertices * 3), emission = new Float32Array(vertices * 3);
    const coords = new Float32Array(vertices * 2), tiles = new Float32Array(vertices * 2);
    const indices = vertices > 65535 ? new Uint32Array(elements) : new Uint16Array(elements);
    let start = 0, cursor = 0;
    for (const mesh of meshes) {
      const mat = mesh.material;
      const { position, normal: norm, uv: tex } = mesh.geometry.attributes;
      const matrix = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
      const normalMatrix = new Matrix3().getNormalMatrix(matrix);
      const index = maps.indexOf(mat.map || null);
      const glow = mat.emissive?.toArray().map(channel => channel * mat.emissiveIntensity) ?? [0, 0, 0];
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(matrix);
        const v = start + i;
        point.toArray(positions, v * 3);
        if (norm) normal.fromBufferAttribute(norm, i).applyNormalMatrix(normalMatrix);
        else normal.set(0, 1, 0);
        normal.toArray(normals, v * 3);
        mat.color.toArray(colors, v * 3);
        emission.set(glow, v * 3);
        if (tex) uv.fromBufferAttribute(tex, i);
        else uv.set(0, 0);
        uv.toArray(coords, v * 2);
        tiles[v * 2] = index % columns;
        tiles[v * 2 + 1] = Math.floor(index / columns);
      }
      const original = mesh.geometry.index;
      for (let i = 0; i < (original?.count ?? position.count); i++) indices[cursor++] = start + (original ? original.getX(i) : i);
      start += position.count;
    }
    const geometry = new BufferGeometry();
    for (const [name, data, size] of [['position', positions, 3], ['normal', normals, 3], ['color', colors, 3], ['roomEmission', emission, 3], ['uv', coords, 2], ['atlasCell', tiles, 2]]) {
      geometry.setAttribute(name, new BufferAttribute(data, size));
    }
    geometry.setIndex(new BufferAttribute(indices, 1));
    const material = new MeshStandardMaterial({
      map: texture, vertexColors: true, roughness: transparent ? .18 : .72,
      transparent, opacity: transparent ? .36 : 1, depthWrite: !transparent,
    });
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute vec2 atlasCell; attribute vec3 roomEmission; varying vec2 vCell; varying vec3 vEmission;\n' + shader.vertexShader
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvCell = atlasCell; vEmission = roomEmission;');
      shader.fragmentShader = 'varying vec2 vCell; varying vec3 vEmission;\n' + shader.fragmentShader
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vEmission;')
        .replace('#include <map_fragment>', `diffuseColor *= texture2D(map, (vCell + clamp(fract(vMapUv), vec2(.008), vec2(.992))) / vec2(${columns}.0, ${canvas.height / tile}.0));`);
    };
    material.customProgramCacheKey = () => 'room-atlas-' + canvas.width + '-' + canvas.height;
    const batch = new Mesh(geometry, material);
    batch.receiveShadow = true;
    batch.castShadow = !transparent;
    overview.add(batch);
  }
  return overview;
}
