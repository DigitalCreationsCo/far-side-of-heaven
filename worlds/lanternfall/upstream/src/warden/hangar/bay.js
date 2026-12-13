import {stowage} from './cargo.js';
// Deep launch atrium. The apron overhangs the shell, so it and the technicians
// still receive direct sun. The two rail pairs share the same 8 m gauge.
export function apron({k,P,S,box,chip,beam,pipe,cyl}) {
  k.hull([[-268,20.6,2.2,128*S,-8.54],[-264,22.4,3.8,128*S,-10.14],
    [-253,26,5.8,128*S,-12.14],[-235,26,6,128*S,-12.34],
    [-100,26,6,128*S,-12.34],[-91,22,5.2,128*S,-11.54]],'iron',.18);
  // The catapult starts in smooth layered ferrules, then becomes open-web.
  box([0,-6.24,-180],[19,.25,175.8],'navy');
  box([0,-6.07,-180],[3.87,.17,175.65],'black');
  for(const h of [-1,1]) {
    const u=h*4;
    k.hull([[-267.88,1,.73,P(u,0,0)[0],-5.17],[-264,1.33,1.06,P(u,0,0)[0],-5.03],
      [-99,1.33,1.06,P(u,0,0)[0],-5.03]],'charcoal',.43);
    for (const i of [-1,1]) {
      cyl([u+i*.68,-4.12,-183.39],.223,168.8,'silver');
      chip([u+i*.96,-4.38,-183.4],[.15,.11,168.9],'blue',null,.55);
      chip([h*(i===1?8.83:9.2),-6.092,-183.55],[i===1?.19:.066,.067,168.8],i===1?'ochre':'ivory');
    }
    cyl([u,-4,-183.45],.35,168.79,'steel');
    box([u,-3.67,-183.38],[1.37,.26,168.64],'ti');
    const sections=38;
    for(let j=0;j<sections;j++) {
      const z=-267.72+4.43*j;
      const accent=j%5===0 || j<3;
      box([u,-3.58,z+2.16],[1.11,.21,4.24],accent?'mist':'iron');
      chip([u,-3.461,z+2.17],[.225,.052,accent?3.44:2.22],accent?'ice':'aqua',null,accent?.92:.47);
      box([u,-5.26,z+2.14],[2.74,1.36,1.62],j%7===2?'ochre':'steel');
      for(const i of [-1,1]) {
        chip([u+1.32*i,-4.84,z+2.17],[.22,.19,1.2],j%4===0?'amber':'iron');
      }
      chip([h*7.15,-6.08,z+2.18],[2.83,.202,4.32],k.rand()>.3?'steel':'slate');
      chip([h*1.05,-5.95,z+2.16],[1.51,.225,4.31],j%2?'steel':'slate');
      chip([h*9.89,-6.274,z+2.14],[.64,.19,3.85],'ti');
      if (j%3===0) {
        for(let r=0;r<3;r++) {
          chip([h*7.2,-5.96,z+1.15+r*.77],[1.55,.064,.22],r===0?'ivory':'ochre',[0,.47*h,0]);
        }
        chip([h*9.91,-6.15,z+2.23],[.18,.09,2.75],j%2?'lamp':'amber');
      }
    }
    // Ferrules and sacrificial buffers at the end of the sled guide.
    box([u,-5.47,-267.84],[1.61,1.27,.311],'iron');
    box([u,-5.49,-267.994],[1.32,.99,.165],'steel');
    box([u,-5.44,-268.059],[.91,.64,.088],'charcoal');
    for(let q=0;q<4;q++)chip([u-.311+q*.206,-5.44,-268.12],[.091,.49,.041],q?'iron':'ochre',[0,0,.215]);
    for(const s of [-1,1]) {
      for (const level of [-5.896,-5.05])cyl([u+s*.585,level,-268.09],.058,.06,'ti');
      cyl([u+s*.68,-4.12,-267.774],.256,.292,'iron');
      cyl([u+s*.68,-4.12,-267.923],.178,.102,'ti');
      cyl([u+s*.68,-4.12,-267.976],.123,.053,'charcoal');
      cyl([u+s*.68,-4.12,-268.01],.064,.04,'gold');
      beam([u+s*.67,-4.36,-267.78],[u+s*.572,-4.95,-267.78],.244,.25,'ti');
    }
    k.ring(P(u,-4,-267.86),.29,.043,'ice');
    cyl([u,-4,-267.86],.21,.1,'glass');
    box([h*13.89,-7.64,-267.64],[10.7,2.05,.55],'navy');
    for(let i=0;i<8;i++) {
      const x=h*(9.48+i*1.25);
      box([x,-7.51,-267.983],[1.19,1.42,.33],i===2?'ochre':'steel');
      box([x,-7.42,-268.146],[1.07,1.01,.127],'black');
      chip([x,-7.42,-268.205],[.9,.76,.19],i%4?'amber':'ice',null,.54);
      for(const yy of [-.216,0,.216])chip([x,-7.42+yy,-268.329],[1.04,.056,.15],'iron',[-.32,0,0]);
      box([x,-6.91,-268.29],[1.14,.158,.56],'ti',[.24,0,0]);
      for(const off of [-.37,.37])cyl([x+off,-8.079,-268.171],.064,.13,'silver');
      const fin=[x,-9.26,-268.026];
      box(fin,[1.15,1.91,.234],i%3===1?'slate':'navy');
      for(let j=0;j<5;j++)chip([x,-8.63-j*.256,-268.16],[.876,.11,.133],
        j===0&&i%4===0?'ochre':'steel',[.46,0,0]);
      chip([x+.535,-9.35,-268.174],[.073,1.48,.178],'ti');
    }
    box([h*3.8,-7.64,-267.65],[6.25,1.14,.83],'cobalt');
    chip([h*3.8,-7.64,-268.083],[5.43,.39,.057],'ice');
  }
  for(let i=0;i<12;i++) {
    const z=-259+i*13.8;
    for(const s of [-1,1]) {
      chip([s*.82,-5.805,z],[.29,.096,1.92],i%3?'ice':'amber',[0,s*.92,0],.6);
    }
  }
}

export function archways({k,P,S,box,chip,beam,pipe,cyl}) {
  // Framing the outer mouth are nested canted armoured cheeks, the brow of
  // the traffic gallery and two recessed rows of clearance lights.
  k.hull([[-261,15.6,1.47,128*S,15.31],[-259,18.75,2.8,128*S,16.36],
    [-254,23,5.74,128*S,19.24],[-240,24,5.1,128*S,18.6]],'navy',.28);
  k.hull([[-262.24,13.7,.77,128*S,17.56],[-261,17.3,1.34,128*S,18.18],
    [-254,22.3,3.55,128*S,21.56],[-247,21,3.24,128*S,22.07]],'ivory');
  k.hull([[-259,18.6,.8,128*S,-14.6],[-253,25,3.7,128*S,-16.36],
    [-247,26,3.76,128*S,-17.84]],'slate');
  for(const d of [-1,1]) {
    for (const [z,u,r,w,h,y,key] of [
      [-262,20.5,2.25,4.4,7.6,1.52,'ti'],[-259.8,23,2.9,5.56,9.1,1.21,'cobalt'],
      [-257,27,3.76,5.14,10,1,'ivory'],[-255.35,31.2,1.37,2.08,8.55,.48,'mist']]) {
      k.hull([[z,r,h*.69,P(d*u,0,0)[0],y],
        [z+1.22,r*1.13,h*.94,P(d*u,0,0)[0],y],
        [-251,w,h*1.34,P(d*(u+.35),0,0)[0],y]],key,.37);
    }
    for (let i=0;i<7;i++) {
      const y=-4.94+i*2.07;
      box([d*24.5,y,-260.04],[1.72,1.79,1.73],'iron');
      chip([d*24.5,y,-260.931],[.8,1.13,.32],(i===0||i===6)?'amber':'ice');
      chip([d*25.16,y,-260.95],[.11,.83,.21],'silver');
    }
    for (let r=0;r<4;r++) {
      const u=d*(26.5+r*1.11);
      pipe([u,-5.12,-257.3],[u,7.9,-257.3],r===2?.41:.34,r===2?'gold':'steel');
      for(const y of [-4.21,2.51,6.36]) box([u,y,-257.48],[1,.46,.74],'ti');
    }
    for(const y of [-1,1]) {
      const a=[d*29,1.4+y*9.6,-254.5],b=[d*18,1.4+y*17.17,-254.5];
      beam(a,b,1.67,1.67,'navy');
      for(let i=0;i<6;i++) {
        chip([d*(28-i*1.75),1.4+y*(10.24+i*1.21),-255.29],[1.55,.62,.35],
            i%4===0?'ochre':'silver',[0,0,-.62*d*y]);
      }
    }
    for(let j=0;j<6;j++) {
      const x=d*(.74+j*2.28);
      box([x,15.42,-261.14],[2.04,1.39,.44],'glass');
      for(let q=0;q<2;q++) chip([x+.44-q*.88,15.41,-261.38],[.73,.79,.16],
        k.rand()<.5?'lamp':'ice',null,.64);
      box([x,-14.59,-259.1],[1.78,.84,.48],'cobalt');
    }
    chip([d*7.8,16.63,-262],[11.3,.31,.34],'lamp',null,.54);
    beam([d*15.2,13.7,-260],[d*20,8.56,-260],2.56,2.56,'steel');
    beam([d*15.22,13.33,-261.32],[d*19.86,8.32,-261.32],.58,.69,'ice');
    for(let j=0;j<3;++j) {
      const y=-1.63+j*2.69;
      box([d*19.77,y,-262.14],[1.53,2.48,.66],'charcoal');
      cyl([d*19.77,y,-262.65],.526,.56,'ti');
      cyl([d*19.77,y,-262.987],.424,.22,j<2?'amber':'aqua');
    }
  }
  // Interior lining and ribs. Roof and sidewalls stop for the recessed
  // pressure gate, 76 m aft of the track threshold.
  box([0,16.34,-176],[43,4.41,163],'iron');
  for(const d of [-1,1]) {
    for (const [z,l] of [[-225.6,63.4],[-141.78,96.2]]) {
      box([d*22.88,3.35,z],[4.4,22.1,l],'charcoal');
    }
    for(const x of [5,14.2]) {
      cyl([d*x,13.56,-176],.49,161,'steel');
      cyl([d*(x+1.35),13.44,-176],.24,161,'copper');
    }
    for(let j=0;j<12;j++) {
      const z=-255.56+j*13.7;
      const lit=j%3===0;
      const fence=j!==4;
      beam([d*19.5,-5.85,z],[d*19.5,8.83,z],1.35,1.51,lit?'mist':'slate');
      beam([d*19.5,8.44,z],[d*14.26,13.44,z],1.37,1.34,'steel');
      beam([d*15.12,13.35,z],[0,13.35,z],1.24,1.32,'steel');
      beam([d*19.1,8.28,z-.77],[d*14.13,13.01,z-.77],.42,.33,j%4?'ice':'amber',.82);
      box([d*19.29,-2.69,z],[2.42,4.78,2.52],j%3===0?'cobalt':j%3===1?'iron':'navy');
      chip([d*18.031,-2.6,z],[.23,2.29,1.09],'lamp',null,.63);
      box([d*19.33,4.22,z],[1.87,6,2.04],'ti');
      if(!fence) continue;
      const r=z+6.85;
      box([d*20.35,6.7,r],[1,3.56,11.69],'glass');
      chip([d*19.67,8.66,r],[1.53,.41,11.72],'ti');
      chip([d*19.23,8.326,r],[.68,.33,10.4],'ice',null,.67);
      for(let m=0;m<7;m++) {
        const w=z+2.14+m*1.56;
        box([d*19.87,6.75,w],[.44,1.76,1.28],k.rand()<.49?'glass':lit?'lamp':'ice',null,.082+k.rand()*.32);
        chip([d*19.14,2.37,w],[.54,2.98,.88],m===1?'ochre':m%2?'ti':'iron',[.32*d,0,0]);
      }
      chip([d*18.73,4.89,r],[2.82,.31,12.03],'ti');
      chip([d*18.2,4.52,r],[.64,.36,11.76],lit?'lamp':'ice',null,lit?.52:.26);
      chip([d*6.81,13.72,r],[5.92,.85,10.72],'charcoal');
      for(let g=0;g<3;g++) {
        chip([d*6.8,13.28,r+g*2.78-2.8],[4.78,.16,1.48],k.rand()<.165?'glass':lit?'ice':'lamp',null,.215+k.rand()*.272);
      }
      box([d*14.93,-6.14,r],[9.51,.5,13.48],j%3?'slate':'ti');
      stowage({k,P,S,box,chip,cyl,pipe,beam},d,j,z);
    }
    for(const y of [1.08,2.33,3.48]) {
      for(const [z,l] of [[-225.6,63.4],[-141.78,96.2]]) {
        cyl([d*18.54,y,z],.245,l,y<2?'gold':'steel');
      }
    }
  }
  // A second sealed bulkhead behind the waiting area.
  box([0,3,-93],[43,22,2],'navy');
  for(const x of [-1,1]) {
    box([x*7,1.12,-94.09],[13.98,13.5,.76],'slate');
    chip([x*7,7.5,-94.56],[12.1,.74,.43],'lamp');
    for(let j=0;j<8;j++) {
      chip([x*(1.43+j*1.55),.52,-94.57],[.79,10.12,.52],'steel');
      chip([x*(1.43+j*1.55),10.48,-94.57],[1.22,1.85,.42],'ice',null,.66);
    }
    chip([x*14.61,2.33,-94.96],[.29,15.13,.26],'blue');
  }
}

export function pressureGate(k,S,shutters) {
  for (const d of [-1,1]) {
    // Both pods share one left and one right batch for deterministic motion.
    const gate=shutters[d===1?1:0];
    const P=(x,y,z)=>[S*128+x*d,y,z];
    k.box(P(12.62,-4.91,-192.14),[14.38,2.98,1.38],'steel');
    k.box(P(1.29,-4.91,-192.14),[2.56,2.98,1.38],'iron');
    gate.box(P(9.83,5.21,-192.1),[19.64,17.24,1.57],'charcoal');
    gate.box(P(9.86,5.21,-192.74),[18.93,17,.6],'navy');
    gate.box(P(.62,5.21,-193.12),[1.08,17.1,.49],'ti');
    for(let i=0;i<8;i++) {
      const u=2.35+i*2.19;
      gate.box(P(u,5.21,-193.18),[1.87,16.43,.69],i===2?'cobalt':'slate');
      gate.chip(P(u,4.12,-193.57),[1.16,2,.22],i%2?'lamp':'glass',null,.58);
      for(const y of [-2.64,10.13]) {
        gate.chip(P(u,y,-193.6),[1.36,.52,.22],'ochre',[0,0,-.61*d]);
      }
    }
    for(const y of [1.83,6.42]) {
      gate.chip(P(10.3,y,-193.66),[17.94,.4,.45],'silver');
    }
    for(let b=0;b<6;b++) {
      gate.chip(P(.66,-1.83+b*2.81,-193.43),[.48,2.11,.25],b%3?'amber':'red');
    }
  }
}



