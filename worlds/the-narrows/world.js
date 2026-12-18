// The Narrows by ramijayd. upstream/ holds the original sources, unmodified. The film builds its own
// renderer and camera; the host hands it the shared renderer and steers its camera, and the 27 s
// storm loops around the player.
import * as THREE from 'three';

const PREVIEW_TIME = 2.425;
const PLOT_CENTER = [-10.862980489829088, 8.201019827821737], PLOT_YAW = -0.4098853037544965;
// Lake surface at groundDatum: 0. Exported for neighbour impostor height alignment.
export const LAKE_SURFACE_ATLAS_METERS = 0;
// Standard eye height above ground for impostor cameras
const EYE_HEIGHT_METERS = 1.6;

export const boundary = {
  floor: -0.006,
  plot: { center: PLOT_CENTER, yaw: PLOT_YAW },
  shape: { type: 'circle', center: [0, 0], radius: 200 },
  materialShape: 'unbounded',
  portal: { 
    // minNeighborRangeMeters: 100,
    // bandMeters: 20,
    // edgeFadeFraction: 0.1,
  },
};

// Canvas image inputs are multi-megabyte PNGs; prefetch their bytes in the outer worker ring.
export const preload = ['upstream/noise.png', 'upstream/inlet.png', 'upstream/bolts.png'];

export async function create({ baseUrl, followCameras }) {
  const { film, duration } = await import('./upstream/scene.js');
  const images = ['noise.png', 'inlet.png', 'bolts.png'].map(file => new URL(`upstream/${file}`, baseUrl).href);
  const show = await film(document.createElement('canvas'), images, false);
  if (show.renderer?.shadowMap) show.renderer.shadowMap.type = THREE.PCFShadowMap;
  followCameras();
  show.render(PREVIEW_TIME);

  // The upstream lake is a 2×2 plane whose vertex shader procedurally expands it into hundreds of
  // metres of water. MeshDepthMaterial override cannot reproduce that custom vertex transform, so
  // without a proxy the coverage mask is empty and neighbouring architecture can draw straight
  // through the storm water. This flat proxy matches the mean water surface; waves are centimetres
  // to decimetres, far below portal-compositing precision. It is additive, so the canoe and other
  // ordinary meshes still contribute their own coverage.
  const waterCoverage = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial());
  waterCoverage.rotation.x = -Math.PI / 2;
  waterCoverage.position.y = -0.02; // Slight downward offset to avoid z-fighting with Vespera's y=0 ocean
  waterCoverage.name = 'The Narrows coverage water proxy';
  const coverageProxyScene = new THREE.Scene();
  coverageProxyScene.name = 'The Narrows additive coverage proxies';
  coverageProxyScene.add(waterCoverage);

  return {
    groundDatum: 0, 
    groundAt: () => 0,
    waterSurfaceAt: () => 0,
    coverageProxies: [coverageProxyScene],
    coverageDepthPass: false,
    coverageClip: true,
    // impostorEyeHeight: (worldId, ni, nj, neighborGroundDatum) => worldId === 'strada' ? 50 : null,
    resize: (width, height) => show.resize(width, height),
    frame: ({ time }) => show.render((PREVIEW_TIME + time) % duration),
  };
}
