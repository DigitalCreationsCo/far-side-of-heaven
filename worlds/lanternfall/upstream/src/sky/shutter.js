import * as THREE from 'three';

// Difference of two unnormalized world-ray matrices. This includes roll and
// a changing focal length, while ignoring the translation of the observer.
const up = new THREE.Vector3(0,1,0);
function rays(camera, aspect, out, basis) {
    const k = Math.tan(camera.fov*Math.PI/360);
    basis.lookAt(camera.pos,camera.target,camera.up || up);
    out.setFromMatrix4(basis);
    const a = out.elements;
    for(let i=0; i<3; ++i) {
        a[i] *= aspect*k;
        a[3+i] *= k;
        a[6+i] *= -1;
    }
    return k;
}

export function skyExposure(uniforms, width, height) {
    const A = new THREE.Matrix3(), B = new THREE.Matrix3();
    const basis = new THREE.Matrix4();
    const travel = uniforms.skyTravel.value;
    return function setShutter(t, dt, evaluate) {
        uniforms.skyTaps.value = 1;
        travel.elements.fill(0);
        if (!evaluate || !(dt>0) || !Number.isFinite(dt) || !Number.isFinite(t)) return;
        const before = evaluate(t-.5*dt), after = evaluate(t+.5*dt);
        if (before.location !== after.location) return;
        const k = rays(before.camera, width/height, A, basis);
        rays(after.camera, width/height, B, basis);
        for(let i=0;i<9;++i) travel.elements[i] = .5*(B.elements[i]-A.elements[i]);
        // Maximum span across the detector in internal pixels. For ordinary
        // viewing speeds we keep the exact one-sample rendering path.
        const e = travel.elements;
        let span = 0;
        for (let x=-1; x<=1; x+=2) for (let y=-1; y<=1; y+=2) {
            span = Math.max(span,Math.hypot(
                e[0]*x+e[3]*y+e[6], e[1]*x+e[4]*y+e[7], e[2]*x+e[5]*y+e[8]));
        }
        const px = span*height/k;
        if (px>1.65 && px<height*.1) uniforms.skyTaps.value = Math.min(9, Math.ceil(px/1.52));
    };
}