import { BoxGeometry, CanvasTexture, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';

export function createFixtureMarkers(manifest) {
  const group = new Group();
  group.visible = false;
  const ring = new RingGeometry(0.23, 0.26, 40);
  const targets = new Set(manifest.interactions.map(item => item.target));
  for (const landmark of manifest.landmarks.filter(item => targets.has(item.node))) {
    for (const point of landmark.approachPoints) {
      const mesh = new Mesh(ring, new MeshBasicMaterial({
        color: 0x90e5c0, transparent: true, opacity: 0.45, depthWrite: false,
      }));
      mesh.name = landmark.node;
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(point.x, point.y + 0.04, point.z);
      group.add(mesh);
    }
  }
  return {
    group,
    update(active, nearest, time) {
      group.visible = active;
      if (!active) return;
      for (const mesh of group.children) {
        mesh.material.opacity = mesh.name === nearest ? 0.75 + Math.sin(time * 5) * 0.2 : 0.45;
      }
    },
    dispose() {
      group.removeFromParent();
      for (const mesh of group.children) mesh.material.dispose();
      ring.dispose();
    },
  };
}

// A street newspaper box with a printed front page facing the approach point.
export function createNewsstand() {
  const paper = document.createElement('canvas');
  paper.width = 256;
  paper.height = 320;
  const ink = paper.getContext('2d');
  ink.fillStyle = '#efe8ce';
  ink.fillRect(0, 0, 256, 320);
  ink.fillStyle = '#292b29';
  ink.font = 'bold 30px Georgia';
  ink.fillText('FreeBlock Daily', 32, 45);
  ink.fillRect(20, 57, 216, 4);
  ink.fillRect(20, 78, 216, 98);
  for (let row = 0; row < 10; row++) {
    ink.fillRect(20, 194 + 10 * row, 98, 3);
    ink.fillRect(138, 194 + 10 * row, 98, 3);
  }
  const texture = new CanvasTexture(paper);
  texture.colorSpace = SRGBColorSpace;
  const box = new Mesh(new BoxGeometry(0.52, 1.16, 0.70),
    new MeshStandardMaterial({ color: 0x39605b, roughness: 0.62 }));
  box.position.set(7.65, 0.58, 3.25);
  const page = new Mesh(new PlaneGeometry(0.54, 0.64), new MeshBasicMaterial({ map: texture }));
  page.rotation.y = -Math.PI / 2;
  page.position.set(-0.261, 0.14, 0);
  box.add(page);
  return box;
}
