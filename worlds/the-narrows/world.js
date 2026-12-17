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

// The canoe and storm water occupy a broad circular lake plot. The plot frame is the measured
// opening camera, so walking begins in the same composition as the original film.
export const boundary = {
  floor: -0.006,
  plot: { center: PLOT_CENTER, yaw: PLOT_YAW },
  shape: { type: 'circle', center: [0, 0], radius: 60 },
  // The storm lake is solid material at any distance, not sky or exterior scenery. An unbounded
  // material envelope lets it depth-order against neighbours on both sides of the seam; the
  // traversal circle still governs where crossings happen.
  materialShape: 'unbounded',
  // edgeFadeFraction of 0.1 triggers impostors at 10% of edge distance (6m from 60m radius edge)
  // instead of default 20% (12m), placing impostors closer to the edge for tighter transitions.
  edgeFadeFraction: 0.1,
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
    groundDatum: 0, // Align the lake itself, independent of the low opening camera.
    groundAt: () => 0,
    shadowGroundAt: true, // The mean lake surface is a traversal baseline, not a solid floor.
    // coverageDepthPass is disabled because the film renderer uses a different camera (FOV 30, near 0.04, far 800)
    // than the world camera, so matchesDepthView fails and depthSource remains null. The coverage proxy
    // (flat water plane at y=-0.02) was explicitly designed to match the mean water surface for this case.
    coverageProxies: [coverageProxyScene],
    // The canoe plot is small, while the opaque lake, storm water and rocky inlet intentionally
    // continue outside it. They are material occluders, not sky, so coverage must not clip them.
    // coverageDepthPass: true,
    coverageClip: false,
    // Render Strada impostor at lake level (0 atlas meters) for water surface alignment
    // Return absolute eye height (lake surface + eye height)
    impostorEyeHeight: (worldId, ni, nj, neighborGroundDatum) => worldId === 'strada' ? LAKE_SURFACE_ATLAS_METERS + EYE_HEIGHT_METERS : null,
    resize: (width, height) => show.resize(width, height),
    frame: ({ time }) => show.render((PREVIEW_TIME + time) % duration),
  };
}
