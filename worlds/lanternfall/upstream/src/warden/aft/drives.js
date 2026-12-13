import * as THREE from 'three';

const tau = Math.PI*2;
const nacelleCurve = [
  [313,8], [331,17], [362,28], [402,36.4], [433,39.5], [487,40.6],
  [522,39.4], [558,35.7], [582,32.5], [596,30], [608,26], [619,25.6]
];

function caseRadius(z) {
  for (let i=1; i<nacelleCurve.length; i++) {
    const [end, r1] = nacelleCurve[i];
    if (end<z) continue;
    const [start, r0] = nacelleCurve[i-1];
    return r0 + (r1-r0)*(z-start)/(end-start);
  }
  return 25.6;
}

export function drive(k, skin, sx,sy) {
  const x = 70*sx, y = 47*sy;
  const {at, sleeve} = skin.spindle(x,y);
  const axis = Math.atan2(sy*0.8,sx);
  const tilt = (a,t) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0,t,a,'ZYX'));
  const pale = sy===1 ? 'ivory' : 'mist';
  const axisPt = z => [x,y,z];
  k.anchors.engines.push(new THREE.Vector3(x,y,700));

  // A graphite pressure case tapers into the shoulder. Long cooling ducts in
  // the four interruptions leave a visible shadow line below the shroud.
  sleeve(nacelleCurve,2.4,'iron');
  k.ball(axisPt(323), [25,25,24],'ti');
  const count = 28;
  const arc = tau/count;
  for (let i=0; i<count; i++) {
    const a = axis+i*arc, rot=[0,0,a];
    const gap = i%7===0, q = i%7;
    const inboard = i>=10 && i<=18;
    if (gap) {
      for (const [offset, radius, finish] of [[-.075, .82, 'ti'],[-.025,.54,'copper'],[.018, .6, 'steel'],[.07,.56,'silver']]) {
        for (let j=1; j<nacelleCurve.length-1; j++) {
          const [end,r1] = nacelleCurve[j+1], [start,r0] = nacelleCurve[j];
          k.pipe(at(a+offset,r0+0.76,start),at(a+offset,r1+0.76,end),radius,finish);
        }
      }
      for (let j=0; j<15; j++) {
        const z = 368 + 15.4*j;
        const r = caseRadius(z);
        k.box(at(a,r+1.44,z), [1, r*.211, j%4 ? 1.03 : 3.7],'slate',rot);
        if (j%4===0) {
          k.chip(at(a, r+2.06,z),[.36, r*.12,1.8],'navy',rot);
          k.chip(at(a, r+2.28,z),[.14, r*.074,.58],j ? 'ice' : 'amber',rot,.7);
        }
      }
      continue;
    }
    // Staggered vanes create a scalloped trailing edge. The blue livery steps
    // across their joints. A patinated knife edge bounds the service openings.
    const tooth = Math.abs(q-3.5);
    const tail = 586 - tooth*7.4 - (i>7 && i<21 ? 9:0);
    const nose = 329 + tooth*5;
    const stripe = 475 + (q-3.5)*4.55 + (i>=14 ? -12 : 0);
    const stops=[nose,369,406,435,stripe-5,stripe-1,stripe+21,stripe+26,539,tail];
    const left = a-arc*.482, right=a+arc*.482;
    for (let j=1; j<stops.length; j++) {
      const u = stops[j-1]+.23, v=stops[j]-.23;
      const blue = j===6 || j===4 && (q===1 || q===6);
      const tone = k.rand();
      const color = blue ? 'cobalt' : j===5 ? 'navy' : j===7 ? 'frost' :
        j===9 && q%3===1 ? 'slate' : tone>.9 ? 'mist' : tone<.14 ? 'frost' : pale;
      const lift = (j===9?2:2.65)+k.rand()*.32;
      const profile = [[u,caseRadius(u)+lift-.24], [u+.69,caseRadius(u+.69)+lift], [v,caseRadius(v)+lift]];
      sleeve(profile,2.35,color,left,right,2);
      if (inboard && sy<0 && j<=3) continue;
      const z = v-2.6, r = caseRadius(z)+lift;
      const slant = tilt(a,Math.atan((caseRadius(v)-caseRadius(u))/(v-u)));
      if (v-u>12) {
        // Narrow flush-fit lock plates, shadow wells, specular fastener heads.
        const theta = a + (q%2 ? .054:-.054);
        k.chip(at(theta,r+.08,z),[.22,1.9,1.06],blue?'navy':'slate',slant);
        k.chip(at(theta,r+.21,z),[.09,1.48,.51],blue?'cobalt':pale,slant,.79);
        if (k.rand()>.37) k.chip(at(theta+.046,r+.1,z),[.22,.22,.25],'iron',slant);
      }
      if (j===3 && (q===2 || q===5)) {
        k.chip(at(a,r+.02, z-7),[.8,4.7,12],'iron',slant);
        for (let l=0; l<7; l++)
          k.chip(at(a,caseRadius(z-11.5+1.46*l)+lift+.54,z-11.5+1.46*l),[.42,4.28,.42],'ti',slant);
      }
    }
    // Flexible feed cluster and exposed terminal at the carbon shell's cut.
    const base = at(a,caseRadius(tail)+1.23,tail-1);
    const head = at(a,32.8,598);
    k.pipe(base,head,1.39,i%3?'steel':'copper');
    k.pipe(at(a+.068,caseRadius(tail)+.74,tail),at(a+.068,32.4,598),.54,'ti');
    k.box(at(a,caseRadius(tail)+1.56,tail+2.1),[1.98,5.1,5.8],'navy',rot);
    k.chip(at(a,caseRadius(tail)+2.61,tail+2.1),[.24,4.8,1.21],q===2?'ochre':'ti',rot);
    for (let j=0; j<3; j++)
      k.chip(at(a,caseRadius(tail)+2.64,tail+3+j*.63),[.28,3.9,.19],'iron',rot);
  }

  // Gimbal yoke and open cradles. Their bright eccentric links carry the eye
  // from the ceramic pod across the spine of the stern to the flared rim.
  sleeve([[592,32.4],[595,35.7],[602,35.7],[605,33.4]],3.9,'ti');
  sleeve([[597,36.1],[600,36.1]],1.2,'cobalt');
  sleeve([[602,31.6],[612,33.1],[616,29.4],[627,28.6],[645,25.3]],5,'iron');
  sleeve([[610,33.6],[613,33.6]],1.4,'foil');
  k.ring(axisPt(619),29.7,1.42,'copper');
  k.ring(axisPt(623),29.5,1.08,'silver');
  k.ring(axisPt(631),30.2,3.7,'steel');
  sleeve([[633,30],[643,30.4],[646,28]],3.2,'navy');
  sleeve([[640,30.8],[641.4,30.8]],1,'ice');
  for (let i=0; i<24; i++) {
    const a=axis+tau*i/24, rot=[0,0,a];
    k.box(at(a,34.6,601),[6.3,6.7,11],'steel',rot);
    k.chip(at(a,37.95,599),[.54,4.6,3.24],i%3?'ti':'ochre',rot);
    k.pipe(at(a,35.7,605),at(a+.15,31,628),1.4,i%2?'copper':'ti');
    k.pipe(at(a-.09,34.3,606),at(a-.17,31,629),.73,'silver');
    k.box(at(a,31.2,632),[6.64,6.9,8.7],i%3 ? 'ti':'slate',rot);
    k.chip(at(a,34.65,632),[.5,3.5,5.1],'navy',rot);
    for (let n=-1; n<=1; n++)
      k.chip(at(a,34.91,632+n*1.44),[.21,2.49,.54],i%3?'silver':'amber',rot);
    if (i%3) continue;
    k.box(at(a,37.9,610),[7.3,10.6,23],'slate',rot);
    k.box(at(a,40.1,611.1),[4.5,9.55,19],pale,rot);
    k.chip(at(a,42.46,609),[.38,9.5,3.7],'cobalt',rot);
    for (const s of [-1,1]) {
      for(const z of [603.81,618.75]) {
        const t=a+s*.078;
        k.chip(at(t,42.34,z),[.45,1.26,1.21],'iron',rot);
        k.chip(at(t,42.62,z),[.24,.71,.67],'ti',rot);
      }
      k.pipe(at(a+s*.074,39,618),at(a+s*.074,36.2,650),1.6,'steel');
      k.pipe(at(a+s*.074,37.68,632),at(a+s*.074,34,658),1.15,'silver');
    }
    k.box(at(a,35.6,654), [5.1,8.9,10.4],'ti',rot);
    k.chip(at(a,38.19,654),[.32,6.7,6.48],'iron',rot);
    k.chip(at(a,38.45,654),[.37,6.13,5.94],'steel',rot);
    for(let q=0;q<4;q++)
      k.chip(at(a,38.71,651.93+q*1.38),[.3,4.82,.61],q===0?'ochre':'iron',rot);
  }

  // Magnetic bell. The luminous core is deeply recessed, with a hot pupil
  // behind successive blue and black gap rings. VFX supplies any free plume.
  // The annular aperture fills most of the frame on a nozzle close-up.
  // Use a continuous high-resolution rim instead of the kit's small ferrule.
  for(const [z,r,l,colour] of [[643,24.9,6.44,'black'],[646.14,17,1.6,'blue'],
        [647.6,13.85,1.44,'aqua'],[648.46,11.66,1,'fusion']])
    k.mesh(new THREE.CylinderGeometry(r,r,l,96).rotateX(Math.PI*.5),colour,axisPt(z));
  sleeve([[641,27.1],[648,27.2],[654,28.7],[662,28.5],[676,30.8],[687,34.4],[697,37.2]],5.4,'iron');
  sleeve([[643,22.5],[651,22.6],[656,23.39]],3,'blue');
  sleeve([[648,20.7],[653,21.1]],1.33,'ice');
  sleeve([[652,19.4],[655,18.9]],1.46,'fusion');
  sleeve([[653,23.9],[660,23.48],[676,26.42],[686,28.7],[698.5,32.7]],1.36,'navy');
  for (const [z,r,metal] of [[658,21.8,'blue'],[662,21.5,'fusion'],[665,22.5,'aqua'],[674,24.5,'blue'],[683,26.8,'aqua'],[690,28.9,'blue']])
    k.ring(axisPt(z),r,.49,metal);
  for (const [z,r,metal] of [[649,30.65,'ti'],[653,31.02,'copper'],[662,31.8,'steel'],[679,35.3,'silver'],[691,38.9,'iron']])
    k.ring(axisPt(z),r,1.68,metal);
  sleeve([[694,38.35],[697,39.08],[699.64,38.41]],6.7,'ti');
  sleeve([[698,36.65],[700,36.65]],1.46,'iron');
  sleeve([[696.68,33.92],[699.88,33.91]],.82,'blue');
  for (let i=0; i<40; i++) {
    const a=axis+tau*i/40, w=i%5 ? .061:.072;
    const z0=654+i%4*.94;
    sleeve([[z0,30.19],[675,33.72],[691,38.75],[694,38.75]],2.96,
      i%5 ? (i%2?'steel':'ti'):'cobalt',a-w,a+w,2);
    k.pipe(at(a,31.7,661),at(a,36.95,686),.59,i%3?'silver':'copper');
    k.chip(at(a,37.38,699.76),[1.49,3.68,.36],i%5 ? 'steel':'ochre',[0,0,a]);
    k.chip(at(a,37.38,700),[.81,.84,.18],'iron',[0,0,a]);
    if (i%2) {
      k.pipe(at(a,21.92,661),at(a,30.84,697),.52,'steel');
      k.pipe(at(a+.057,21.9,662),at(a+.057,30.6,696),.19,'blue');
    } else {
      k.box(at(a,38.7,689),[3.85,4.9,10.29],'slate',tilt(a,.28));
      k.chip(at(a,40,687),[.51,3.13,2.87],i%4 ? 'ti':'ice',tilt(a,.28),.73);
    }
  }
}
