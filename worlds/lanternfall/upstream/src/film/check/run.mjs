// node src/film/check/run.mjs [--detail]
// CPU-only, 60 Hz. Checks the pre-lens camera. GPU compositing, occlusion,
// silhouettes of detaching hulls, motion blur and flash limits require rendered frames.
import { strict as assert } from 'node:assert';
import { evaluate } from '../flight.js';
import { scanProjection,numbers,frames,round } from './projection.mjs';
import { scanClearance } from './clearance.mjs';
import { scanEvents } from './synchrony.mjs';

const report={checks:[],errors:[],notes:[]};
function check(success,text){
  (success?report.checks:report.errors).push(text);
}
const tracking=await scanProjection(),separation=await scanClearance(),sync=scanEvents();
const strip=s=>JSON.stringify([s.hero,s.camera,s.enemyA,s.enemyB,s.location,s.sister,s.exposure]);
const order=frames.map(t=>strip(evaluate(t)));
for(let i=frames.length-1;i>=0;i--)assert.equal(strip(evaluate(frames[i])),order[i]);
check(order.at(-1)===order[0]&&strip(evaluate(48))===order[0],'Frame index 2879 is scheduled at zero and the authored loop meets frame zero. Reverse seeks reproduce all 2880 poses.');
check(!tracking.issues['tracked point outside upper two thirds'],'Hero centre, or canopy during the close-up, stays in the upper two thirds.');
check(!tracking.issues['hero enters reserved footer'],'Whole hero clears the bottom 12% outside the intentional cockpit insert.');
check(tracking.joins.every(j=>j.heroJump<.01&&j.eyeJump<.02&&j.headingDelta<.005&&j.pitchDelta<.005&&j.fovDelta<.005&&j.focusDelta<.01),'Pose, view, focus and field of view agree at both ends of ascent and across the loop.');
check(Math.abs(tracking.metrics.cockpitDistance.min-2)<.01,'Canopy anchor reaches 2 m.');
const distances=separation.minimumMetres;
check(Object.entries(distances).filter(([k])=>/_(camera|hero)$/.test(k)).every(([,v])=>v[0]>0),'Camera and hero centre clear the static hull envelopes and ambient traffic.');
check(!separation.iceSightlineBounds.length,'No bounding sphere of an ice fragment occludes the hero centre.');
check(!Object.keys(separation.potentialInternalSwarmCrossings).length,'No in-frame swarm position lies in a main hull interior proxy.');
check(separation.maxFighters>=80&&sync.counts.missile>=300&&sync.counts.tracer+sync.counts.pd>=2000,'Fleet traffic meets the fighter, missile and tracer minima.');
check(!sync.invalid.length&&!sync.unmatched.length,'Event durations are positive. All scripted missile paths terminate at timed impact effects.');
check(!sync.cueOffClock.length&&!sync.cueMisses.length,'Cues are snapped to film frames. Matched physical events and cues agree within half a frame.');
const M=sync.measurements;
check(sync.strikeSamples.length===2&&sync.strikeSamples.every(m=>m.total===m.seen),'Both hero missiles stay within the safe area from release to drive strike.');
check(M.approachAcceleration.min>=-1,'No uncommanded fall in speed on approach to the keel.');
check(M.bayFraction.min>.99&&M.launchRailError.max<1,'Launch rails are centred and the hero bay is open at release.');
check(M.coldFlipAcceleration.max<.05&&M.coldFlipThrottle.max<.05,'The two major vacuum turns coast before the braking burns.');
check(M.recoilAgainstTrack.min>0&&M.muzzleError.max<.01&&M.noseRailError.max<.01,'Both major recoil impulses oppose their shots and muzzle coordinates match.');
check(M.coreError.max<.01&&M.lavaContactError.max<.1&&M.explosionContactError.max<.1,'Reactor, lava and sea-stack contacts agree with the authored actor positions.');
check(sync.track.filter(q=>['reactor peak','spinal muzzle','strike','lava','explosion'].includes(q.tag)&&q.t<=48).every(q=>q.visible),'Both spinal muzzles, the drive strikes and principal impacts project into the safe area.');
check(sync.layerHeights.every(([,y],i,a)=>!i||y>a[i-1][1])&&Math.abs(sync.layerHeights[2][1]-95000)<1000,'Ascent rises through the oxygen band and aurora in order.');
report.notes.push('The ascent is time-compressed. Its peak inferred pilot load is '+Math.round(M.ascentG.max).toLocaleString('en-US')+' g.');
report.notes.push('Projection warnings list start, end, largest extent and time of largest extent. The full silhouette can extend below two thirds while its tracked point remains above that line.');
report.summary={
  fighters:separation.maxFighters,peakSimultaneousInstancedMissiles:separation.maxMissiles,
  strikeSamples:sync.strikeSamples,orbitalMissileLaunches:sync.counts.missile,orbitalTracerEvents:sync.counts.pd+sync.counts.tracer,
  projectionWarnings:tracking.issues,nearestCameraMetres:Object.fromEntries(Object.entries(distances).filter(([k])=>k.endsWith('_camera')).map(([k,v])=>[k,[round(v[0]),round(v[1])]]))
};
if(process.argv.includes('--detail'))Object.assign(report,{tracking,separation,sync});
console.log(JSON.stringify(report,numbers,2));
if(report.errors.length)process.exitCode=1;
