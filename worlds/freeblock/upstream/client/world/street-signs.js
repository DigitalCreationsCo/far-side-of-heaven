// Reletter the original sign faces in memory, preserving the offline GLB and its UVs.
export function cityStreetSigns(parser) {
  return {
    name: 'CityStreetSigns',
    afterRoot({ scenes }) {
      if (typeof document === 'undefined' || !parser.json.images?.some(i => i.name === 'sign_mercer_ave')) return;
      const seen = new Set();
      for (const scene of scenes) scene.traverse(node => {
        for (const material of [].concat(node.material ?? [])) {
          for (const texture of [material.map, material.emissiveMap]) {
            if (!texture || seen.has(texture)) continue;
            seen.add(texture);
            const street = texture.name === 'sign_mercer_ave';
            if (!street && !/^sign_subway_(albedo|emissive)$/.test(texture.name)) continue;
            const image = texture.image;
            const canvas = document.createElement('canvas');
            canvas.width = image.width;
            canvas.height = image.height;
            const ink = canvas.getContext('2d');
            ink.drawImage(image, 0, 0);
            const x = street ? 72 : 56, y = street ? 28 : 56;
            const width = street ? 310 : 278, height = street ? 68 : 64;
            ink.drawImage(image, 32, y, 4, height, x, y, width, height);
            ink.fillStyle = texture.name.endsWith('emissive') ? '#c5cbd2' : '#e6e9e6';
            ink.font = 'bold 64px Arial, sans-serif';
            ink.textAlign = 'center';
            ink.fillText('PARK', x + width / 2, street ? 86 : 111);
            texture.image = canvas;
            texture.needsUpdate = true;
          }
        }
      });
    },
  };
}
