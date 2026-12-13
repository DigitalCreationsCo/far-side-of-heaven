import * as THREE from 'three';
import { nebulaGLSL } from './nebula/index.js';

function volumeNoise(seed) {
    const data = new Uint8Array(128 ** 3 * 4);
    const words = new Uint32Array(data.buffer);
    let x = (seed ^ 0x9e3779b9) | 0;
    for (let i = 0; i < words.length; ++i) {
        x = x + 0x6d2b79f5 | 0;
        let y = Math.imul(x ^ (x >>> 15), x | 1);
        y ^= y + Math.imul(y ^ (y >>> 7), 61 | y);
        words[i] = y ^ (y >>> 14);
    }
    const map = new THREE.Data3DTexture(data, 128, 128, 128);
    map.name = 'Lantern / gas volume';
    map.wrapS = map.wrapT = map.wrapR = THREE.RepeatWrapping;
    map.format = THREE.RGBAFormat;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
    return map;
}

// The gas is effectively at infinity. Integrate it once in a stellar reference frame,
// then reproject it for any camera, shutter sample or interactive orbit.
export function bake(renderer, seed, quality, skySeed) {
    const cube = new THREE.WebGLCubeRenderTarget(quality === 'final' ? 2048 : 1024, {
        type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter
    });
    cube.texture.name = 'Lantern / emission and transmission';
    const noise = volumeNoise(seed);
    const material = new THREE.ShaderMaterial({
        name: 'Lantern emission volume',
        side: THREE.BackSide, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
        toneMapped: false,
        uniforms: { skyNoise: { value: noise }, skySeed },
        vertexShader: /* glsl */`
            varying vec3 vRay;
            void main() {
                vRay = position;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
            }
        `,
        fragmentShader: /* glsl */`
            varying vec3 vRay;
            uniform highp sampler3D skyNoise;
            uniform float skySeed;
            ${nebulaGLSL}
            void main() {
                gl_FragColor = skyNebula(normalize(vRay));
            }
        `
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), material);
    try {
        new THREE.CubeCamera(.1, 5, cube).update(renderer, box);
    } finally {
        box.geometry.dispose();
        material.dispose();
    }
    return { cube, noise };
}