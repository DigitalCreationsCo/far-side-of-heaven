import * as THREE from 'three';
import { makeVolume } from './volume.js';
import { vertex, fragment } from './shaders.js';

export function createClouds({ seed = 73193, quality = 'preview' } = {}) {
    const fine = quality === 'final';
    const uniforms = {
        invProj: { value: new THREE.Matrix4() },
        projectionZW: { value: new THREE.Vector2() },
        water: { value: makeVolume(seed) },
        origin: { value: new THREE.Vector3() },
        strike: { value: new THREE.Vector3() },
        sun: { value: new THREE.Vector3(.68,.46,-.57).normalize() },
        storm: { value: 0 }, flash: { value: 0 },
        time: { value: 0 }, opacity: { value: 1 }
    };
    const material = new THREE.ShaderMaterial({
        name: 'Atmosphere / thunderheads',
        uniforms, vertexShader: vertex, fragmentShader: fragment,
        defines: fine ? { FINE: 1, STEPS: 100, SHAFT_STEPS: 14 } : { STEPS: 54, SHAFT_STEPS: 8 },
        depthWrite: false, depthTest: true, transparent: true,
    });
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
    const object = new THREE.Mesh(triangle, material);
    object.name = 'Cumulus, storm towers, internal discharge & light shafts';
    object.frustumCulled = false;
    object.renderOrder = -700;
    object.onBeforeRender = (_, __, camera) => {
        uniforms.invProj.value.copy(camera.projectionMatrixInverse);
        const e = camera.projectionMatrix.elements;
        uniforms.projectionZW.value.set(e[10], e[14]);
    };

    function update({ cameraPos, altitude, sunDir, storm = 0, t, flash = 0, bolt }) {
        object.visible = altitude < 34000;
        if (!object.visible) return;
        const sea = cameraPos.y - altitude;
        uniforms.origin.value.set(cameraPos.x, altitude, cameraPos.z).multiplyScalar(.001);
        if (bolt) uniforms.strike.value.set(bolt.x, bolt.y - sea, bolt.z).multiplyScalar(.001);
        else uniforms.strike.value.copy(uniforms.origin.value);
        uniforms.sun.value.copy(sunDir).normalize();
        uniforms.storm.value = THREE.MathUtils.clamp(+storm, 0, 1);
        uniforms.flash.value = THREE.MathUtils.clamp(flash, 0, 1);
        uniforms.time.value = t - 16;
        uniforms.opacity.value = 1 - THREE.MathUtils.smoothstep(altitude, 14000, 34000);
    }
    return { object, update, water: uniforms.water.value };
}

