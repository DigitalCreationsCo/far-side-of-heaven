import * as THREE from 'three';
import { blackbody, primaryGLSL } from './primary/index.js';
import { fieldGLSL } from './field/index.js';
import { foldGLSL } from './fold/index.js';
import { foregroundGLSL } from './foreground.js';
import { bake } from './bake.js';

const vertexShader = /* glsl */`
    varying vec2 vUV;
    varying vec3 vRay;
    varying vec3 vDx;
    varying vec3 vDy, vTravel;
    uniform mat3 skyTravel;
    void main() {
        vUV = position.xy * .5 + .5;
        vTravel = skyTravel * vec3(position.xy,1.);
        // A point on the near plane, with view offset and shutter jitter preserved.
        vec4 point = inverse(projectionMatrix) * vec4(position.xy,-1.,1.);
        vRay = point.xyz * mat3(viewMatrix);
        vDx = vec3(2./projectionMatrix[0][0],0.,0.) * mat3(viewMatrix);
        vDy = vec3(0.,2./projectionMatrix[1][1],0.) * mat3(viewMatrix);
        gl_Position = vec4(position.xy,1.,1.);
    }
`;
const fragmentShader = /* glsl */`
    varying vec2 vUV;
    varying vec3 vRay, vDx, vDy, vTravel;
    uniform int skyTaps;
    uniform vec3 skySunDir, skySunColor;
    uniform float skySunRadius, skySeed, skyProgress, skyBrightness;
    uniform vec2 skyCentre;
    uniform samplerCube skyVolume;
    uniform highp sampler3D skyNoise;
    ${foregroundGLSL}
    ${foldGLSL}
    ${fieldGLSL}
    ${primaryGLSL}
    void main() {
        vec3 d = normalize(vRay);
        float pixel = max(1e-7,length(dFdy(d)));
        float aspect = length(vDx) / length(vDy);
        // Film supplies an already exposed whole scene to skyFoldExposure.
        // For a standalone sky use a short angular exposure instead. The sky
        // is spherical, so even rays outside the film gate retain real detail.
        bool activeLens = skyProgress > 0. && skyProgress < 1.;
        int samples = activeLens ? 7 : skyTaps;
        vec2 src = vec2(0.);
        mat2 motion = mat2(0.);
        if (activeLens) {
            SFRay lens = sfInverse(vUV,skyCentre,aspect,skyProgress);
            motion = sfShutter(lens,vUV,aspect,skyProgress);
            src = lens.source-vUV;
        }
        vec3 rgb = vec3(0.);
        float sum = 0.;
        for (int i=0; i<samples; ++i) {
            float t = (2.*float(i)+1.)/float(samples)-1.;
            float weight = activeLens ? 1.-.86*t*t : 1.;
            vec2 delta = src + t*(motion[0]-t*motion[1]);
            d = normalize(vRay+vDx*delta.x+vDy*delta.y+t*vTravel);
            vec4 gas = lfFront(textureCube(skyVolume,d),d,pixel);
            rgb += weight*(skyBrightness*(gas.rgb + skyStars(d,pixel,gas.a)) + skySun(d,pixel));
            sum += weight;
        }
        gl_FragColor = vec4(skyFoldColour(rgb/sum,vUV,skyCentre,aspect,skyProgress),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
    }
`;

export async function createSky({ renderer, seed = 73193, quality = 'preview' }) {
    const sunDir = new THREE.Vector3(.68,.46,-.57).normalize();
    const sunColor = new THREE.Color(...blackbody(5500));
    const skySeed = { value: (Math.imul(seed, 2654435761) >>> 0) / 4294967296 };
    const { cube, noise } = renderer?.isWebGLRenderer ? bake(renderer, seed, quality, skySeed) : {};
    const uniforms = {
        skyTravel: { value: new THREE.Matrix3().multiplyScalar(0) }, skyTaps: { value: 1 },
        skySeed, skyNoise: { value: noise ?? null }, skyVolume: { value: cube?.texture ?? null },
        skySunColor: { value: sunColor }, skySunDir: { value: sunDir },
        skySunRadius: { value: .0092 }, skyBrightness: { value: 1 },
        skyProgress: { value: 0 }, skyCentre: { value: new THREE.Vector2(.5,.5) }
    };
    const material = new THREE.ShaderMaterial({
        name: 'Lantern sky', uniforms, vertexShader, fragmentShader,
        depthWrite: false, depthTest: false, blending: THREE.NoBlending
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0],3));
    const dome = new THREE.Mesh(geometry,material);
    dome.frustumCulled = false;
    dome.name = 'Stellar background';
    const far = new THREE.Group();
    far.name = 'Lantern / sky';
    far.renderOrder = dome.renderOrder = -2000000000;
    far.add(dome);
    function setFold(p, centre) {
        uniforms.skyProgress.value = THREE.MathUtils.clamp(Number(p) || 0, 0, 1);
        uniforms.skyCentre.value.set(centre?.x ?? centre?.[0] ?? .5, centre?.y ?? centre?.[1] ?? .5);
    }
    function setBrightness(gain = 1) {
        uniforms.skyBrightness.value = Number.isFinite(gain) ? Math.max(0,gain) : 1;
    }
    function dispose() {
        cube?.dispose();
        noise?.dispose();
        geometry.dispose();
        material.dispose();
    }
    return { far, sunDir, sunColor, setFold, setBrightness, foldGLSL, dispose };
}