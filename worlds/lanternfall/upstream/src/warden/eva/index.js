import {V,tailor} from './tailor.js';
import {helmet} from './helmet.js';
import {harness} from './harness.js';
import {arms,legs} from './limbs.js';

// A launch technician reaches for the work surface, mirrored to its side of the
// bay. Deck technicians either attend to their fittings or take a radio call.
export function technician(k,frame,p,r,scale=1){
  const {x,z}=V(p);
  const bay=Math.abs(z+266)<.1;
  const radio=z===10;
  const hand=bay?Math.sign((Math.abs(x)-128)*x)||1:1;
  const trim=bay?0xdf8a2a:radio?0xcd6731:'cobalt';
  const s=tailor(k,frame,p,r,scale,bay,hand);
  // Pivot the entire upper body about the pelvis to keep the straps, hoses,
  // couplers and pressure bearing attached through the change of stance.
  const torso=radio?s.local([0,.887,0],[.09,.071,.26]).local([0,-.887,0]):s;
  harness(torso,bay,trim);
  legs(s,trim,radio);
  const helmetFrame=helmet(torso,bay,trim,radio);
  arms(torso,bay,trim,radio?helmetFrame:null);
}
