// Prow. Armoured shoulders hang from a narrower, exposed vertebral structure.
// The navigator's cab and its associated aperture swap sides on the second hull.
const sides = [-1, 1]
const tone = (b, low = .68, high = 1.22) => low + (high - low) * b.rand()
const finish = b => ['iron', 'iron', 'slate', 'armor', 'bronze', 'iron'][Math.floor(b.rand() * 6)]

function shoulders(b, hand) {
  b.loft('slate', [
    [-999,0,-15,36,41,.57],[-988,0,-13,62,55,.46],[-954,0,-6,92,69,.37],
    [-904,0,5,126,87,.39],[-877,0,7,141,93,.32],[-724,0,7,141,93,.32],
    [-679,0,2,127,86,.36],[-642,0,0,100,77,.34],[-622,0,0,79,62,.38]
  ])
  // Upper helmet, with a raised channel for the dorsal identifying band.
  b.loft('iron', [
    [-982,0,35,31,11,.49],[-950,0,53,51,19,.46],[-897,0,78,77,21,.33],
    [-873,0,87,91,17,.34],[-721,0,87,91,17,.34],[-669,0,70,65,24,.4],[-648,0,62,51,15,.5]
  ])
  for (const s of sides) {
    const lead = s === hand ? -995 : -973
    // The forward tips frame the much darker centre of the raked face.
    b.loft(s === hand ? 'iron' : 'armor', [
      [lead,s*55,3,12,32,.42],[lead+9,s*61,8,21,47,.31],
      [-934,s*84,10,38,66,.32],[-903,s*102,8,48,76,.36],
      [-882,s*110,7,50,78,.38],[-715,s*110,7,50,78,.38],
      [-686,s*105,3,39,64,.3],[-649,s*86,0,20,49,.45]
    ],tone(b,.74,1.04))
    // Stacked side armour. Three long panels and one shorter lap at the back.
    const splits = s === hand ? [-885,-849,-786,-738,-710] : [-885,-829,-802,-755,-710]
    for (let i=0; i<4; ++i) {
      const a = splits[i] + 1, e = splits[i+1] - 1
      const material = (i===1 && s===hand) ? 'bronze' : i===2 ? 'armor' : 'iron'
      b.loft(material, [
        [a,s*160,1,3,32,.24],[a+5,s*160,6,4,43,.17],
        [e-6,s*160,6,4,43,.17],[e,s*160,12,3,35,.24]
      ],tone(b,.78,1.24))
      // Deep stepped service cuts with side-facing chevron stays.
      b.beam('black',[165*s,-32,a+3],[165*s,44,a+13],3.3,7)
      b.beam('bronze',[167*s,-32,a+3],[167*s,44,a+13],2.4,3.2)
      b.block('slate',[164.2*s,25,(a+e+6)*.5],[1.8,15,e-a-17])
      b.level=1
      for (let z=a+14; z<e-4; z+=3.5) {
        b.box('armor',[165.5*s,25,z],[1.8,12,1.5],[.24,0,0],tone(b,.52,1.19))
        b.box('steel',[164.3*s,-29,z],[1.45,1.04,1.5])
        if (b.rand()<.2) b.box('amber',[164.4*s,16,z],[1.8,.84,1.2])
      }
      for (let j=0;j<3;++j) {
        const y=-16+j*8
        b.block(finish(b),[164.4*s,y,e-9],[1.3,6,9],undefined,tone(b))
        b.box('black',[165.1*s,y,e-8],[.25,3,5])
      }
      b.level=0
    }
    // Raised copper eyebrows, segmented into shells, trace the changing shoulders.
    const arc=[[lead+4,73,33],[-935,114,51],[-887,153,58],[-823,153,58],
      [-792,153,58],[-724,153,58],[-692,139,52],[-653,103,39]]
    for (let i=0; i<arc.length-1; ++i) {
      const [a,x,y]=arc[i], [e,u,v]=arc[i+1]
      b.loft(i===3 ? 'bronze' : 'copper',[
        [a+1,s*x,y,8,10,.42],[e-1,s*u,v,8,10,.42]
      ],tone(b,.71,1.34))
      b.rod('black',[s*(x-1),y+9,a],[s*(u-1),v+9,e],2.1)
      b.rod('steel',[s*(x-1),y+10,a],[s*(u-1),v+10,e],1)
      if(i>1 && i<6) {
        b.block('iron',[s*(x-4),y+2,a],[21,25,5],[0,0,s*-.38])
        b.block('crimson',[s*(x+6),y+6,a],[2.2,3.1,2.8])
      }
    }
    for (let i=0;i<7;i++) {
      // Broad tilted tiles on the upper and lower shoulder facets.
      const z=-872+i*23.4
      b.block(i===2 ? 'bronze' : 'armor',[s*128,81,z],[47,8,22],[0,0,-s*.32],tone(b,.65,1.17))
      b.block(finish(b),[s*137,-60,z],[51,9,22],[0,0,s*.68],tone(b))
      b.block('black',[s*150,-53,z],[9,3,15],[0,0,s*.68])
      b.level=1
      for(let j=-3;j<=3;j++) {
        b.box('steel',[s*151,-54,z+j*1.8],[6,2,1],[0,0,s*.68],tone(b,.31,.82))
        b.box(j===2?'oxide':'iron',[s*(127+j*4),85.8-j*1.34,z],[3,1.8,18],[0,0,-s*.32],tone(b))
      }
      b.level=0
      b.block('iron',[s*77,95,z],[35,10,21.7],[0,0,-s*.17],tone(b))
    }
    // Crest chases. Fine, discontinuous window runs between the crown and shell.
    b.block('black',[s*101,93,-800],[8,4,149])
    b.level=1
    for (let j=0;j<48;j++) {
      const z=-869+j*3
      if(j%12>=10) continue
      b.box(b.rand()<.51?'amber':'glass',[s*100,95.3,z],[2.3,.8,1.9],undefined,tone(b,.35,1))
      b.box('steel',[s*104,94.5,z],[1.4,2.1,2.82])
    }
    b.level=0
    // Protective wedge over the exposed outer edge of each lower cheek.
    b.loft('iron',[
      [-960,s*66,-46,18,8,.43],[-887,s*91,-65,39,20,.44],
      [-710,s*91,-65,39,20,.44],[-646,s*69,-59,21,11,.44]
    ])
    for(let i=0;i<5;i++) {
      const z=-865+i*34
      b.block(i===3?'bronze':'armor',[s*91,-82,z],[48,12,31],undefined,tone(b,.56,.99))
      b.block('black',[s*85,-88,z],[17,1.5,19])
      b.level=1
      for(let j=-2;j<=2;j++) b.box('iron',[s*85,-89,z+j*3.7],[15,1.7,1.5],[.4,0,0],tone(b))
      b.level=0
    }
  }
  for(let j=0;j<8;j++) {
    const z=-866+j*20
    b.block(j===5?'oxide':'copper',[0,104,z],[20,4.5,19],undefined,tone(b))
    for(const s of sides) {
      b.block('armor',[s*15,104,z],[5,4.9,18],undefined,tone(b))
      b.block('iron',[s*39,104,z],[41,4,18],undefined,tone(b))
    }
  }
}



function observatory(b, hand) {
  // A recessed, concentric optical stack inside a buttressed well.
  const x = -hand*9, y = -13
  b.rod('iron',[x,y,-997],[x,y,-1008],31)
  b.rod('black',[x,y,-1007],[x,y,-1009],28)
  b.tube('bronze',[x,y,-1015],29,31,16)
  b.tube('slate',[x,y,-1015],25.5,20,15)
  b.ring('copper',[x,y,-1023],27,1.9)
  b.ring('steel',[x,y,-1014],21.5,1.5)
  b.sphere('glass',[x,y,-1009],[37,37,17])
  b.ring('crimson',[x,y,-1012],18.4,.84)
  b.level=1
  for (let i=0;i<48;i++) {
    const phi=i*Math.PI/24, c=Math.cos(phi), s=Math.sin(phi)
    b.block(i%6===0?'armor':'iron',[x+29*c,y+29*s,-1016],[5,2.2,14],[0,0,phi],tone(b))
    b.box(i%6===0?'amber':'steel',[x+27*c,y+27*s,-1025],[2,1.6,.8],[0,0,phi],tone(b))
  }
  b.level=0
  for(const s of sides) {
    const z = s===hand ? -995 : -973
    // Short forward antennae surrounded by stacked spacers.
    for(let i=0;i<3;i++) {
      const u=s*(51+4*i),v=19-i*14,w=z-27-b.rand()*38
      b.rod('iron',[u,v,z+3],[u,v,z-5],6)
      b.rod('steel',[u,v,z-4],[u,v,z-9],4)
      b.rod('bronze',[u,v,z-8],[u,v,w+7],1.1)
      b.rod('armor',[u,v,w+10],[u,v,w],.74)
      b.rod(i===1?'crimson':'black',[u,v,w],[u,v,w-1.7],1.15)
    }
    // Splayed cheeks of the dark forehead under the blister.
    for(let i=0;i<8;i++) {
      const z=-969+i*9
      b.block(i===5?'copper':'iron',[s*(25+i*2),62+i*4.85,z],[29,7,9],[-.49,0,0],tone(b,.6,1.08))
      b.block('black',[s*(24+i*2),65+i*4.85,z],[19,2,5],[-.49,0,0])
    }
  }
  const cx=39*hand
  b.loft('slate',[
    [-885,cx,100,9,5],[-862,cx,107,21,9],[-807,cx,108,22,10],[-789,cx,103,14,5]
  ])
  b.sphere('steel',[cx,114,-833],[37,25,44])
  b.sphere('glass',[cx,116,-833],[36,25,42])
  b.sphere('iron',[cx,119,-833],[38.5,21,45])
  // Horizontal slit with individually framed lamps around the gallery.
  for(let j=0;j<44;j++) {
    const a=j*Math.PI/22, c=Math.cos(a), s=Math.sin(a)
    b.block(j%5===0?'iron':b.rand()>.5?'amber':'glass',
        [cx+19.5*c,117,-833+22.9*s],[1.5,2.95,2.1],[0,-a,0],tone(b,.32,1))
    b.level=1
    b.box('steel',[cx+19.9*c,119,-833+23.3*s],[1,.74,3.3],[0,-a,0],tone(b))
    b.box('iron',[cx+19.2*c,115,-833+22.6*s],[2.4,1.15,3.3],[0,-a,0],tone(b))
    b.level=0
  }
  for(let j=0;j<6;j++) {
    const u=cx+(j%3-1)*6,v=-817+Math.floor(j/3)*9, tip=131+b.rand()*12
    b.rod('iron',[u,112,v],[u,124,v],1.9)
    b.rod('steel',[u,122,v],[u,tip,v],.48)
    b.rod(j===1?'crimson':'bronze',[u,tip-1,v],[u,tip+.5,v],.8)
  }
  // A lower, recessed bank of capped telescopes opposite the lookout.
  for(let j=0;j<4;j++) {
    const u=-cx, v=-838+j*27
    b.block('slate',[u,106,v],[31,4,23])
    b.rod('black',[u,107,v],[u,110,v],9)
    b.rod('bronze',[u,109,v],[u,112,v],7)
    b.sphere('glass',[u,112,v],[11,7,11])
    b.ring('steel',[u,112,v],5.6,.62,[Math.PI/2,0,0])
  }
}

function vertebrae(b) {
  // Variable-depth shoulder socket and an exact plane for the breakup.
  b.loft('iron',[
    [-467,0,0,79,61,.33],[-430,0,0,102,74,.34],
    [-402,0,0,114,86,.34],[-330,0,0,114,86,.34]
  ])
  b.loft('slate',[
    [-631,0,0,52,45,.44],[-609,0,0,44,36,.42],[-480,0,0,44,36,.42],[-452,0,0,53,45,.44]
  ])
  const oct = [[-63,77],[63,77],[98,43],[98,-43],[63,-77],[-63,-77],[-98,-43],[-98,43]]
  const bays=[-645,-596,-544,-492,-431]
  for (let k=0;k<8;k++) {
    const [x,y]=oct[k], [u,v]=oct[(k+1)%8]
    b.beam('iron',[x,y,-659],[x,y,-410],10,9)
    b.rod(k%2?'copper':'steel',[1.04*x,1.04*y,-661],[1.04*x,1.04*y,-406],1.9)
    for(let i=0;i<bays.length;i++) {
      const z=bays[i]
      b.beam('armor',[x,y,z],[u,v,z],7,7,tone(b))
      b.block(i===1?'bronze':'slate',[x,y,z],[16,16,14])
      if(i===bays.length-1) continue
      const a=i%2?bays[i+1]:z, c=i%2?z:bays[i+1]
      b.beam((i+k)%3===0?'bronze':'armor',[x,y,a],[u,v,c],5.3,5.3,tone(b))
      b.beam('iron',[x*.91,y*.91,c],[u*.91,v*.91,a],4.5,4.5,tone(b))
      b.beam('slate',[x*.95,y*.95,a],[x*.37,y*.37,c],5,5)
      b.level=1
      b.rod('steel',[x*1.045,y*1.045,a],[u*1.045,v*1.045,c],.62)
      for(let m=1;m<6;m++) {
        const p=m/6
        b.block(m===3?'bronze':'iron',[x,y,a*(1-p)+c*p],[11.4,11.4,1.45])
        b.box('steel',[x*(1-p)+u*p,y*(1-p)+v*p,z],[8,8,1.45],undefined,tone(b))
      }
      b.level=0
    }
  }
  for(const s of sides) {
    // Foil bottles, strapped into an open cradle inside the gap.
    for(let k=0;k<4;k++) {
      const x=s*64,z=-615+k*46
      b.sphere(k===2 && s===1?'steel':'foil',[x,4,z],[41,41,41],undefined,tone(b,.6,.96))
      b.ring('bronze',[x,4,z],20.4,1.3,[Math.PI/2,0,0])
      b.ring('iron',[x,4,z],20.5,1.1)
      b.rod('iron',[x,-34,z],[x,38,z],5)
      b.block('armor',[x,39,z],[12,11,15])
    }
    for(let j=0;j<4;j++) {
      const x=s*(50+j*8),y=45+2*j
      b.rod(j%2?'iron':'copper',[x,y,-643],[x,y,-440],3.5)
      b.rod(j%2?'bronze':'slate',[x,-y,-643],[x,-y,-440],3.6)
      b.level=1
      for(let i=0;i<16;i++) {
        const z=-629+i*12
        b.rod('steel',[x,y,z],[x,y,z+1.5],4)
        b.rod('iron',[x,-y,z],[x,-y,z+2],4.6)
      }
      b.level=0
    }
    for(let j=0;j<3;j++) {
      const z=-393+23*j
      b.block('armor',[s*114,0,z],[7,101,21],undefined,tone(b,.64,1))
      for(const h of sides) {
        b.block('iron',[s*98,h*71,z],[44,7,21],[0,0,-h*s*.63],tone(b))
        b.block(j===1?'bronze':'armor',[s*39,h*86,z],[70,6,21],undefined,tone(b))
      }
      b.block('black',[s*117,4,z],[5,41,15])
      b.level=1
      for(let j=0;j<9;j++) b.box('steel',[s*119,20-j*4,z],[3,1.45,13],[0,0,.3],tone(b,.4,1))
      b.level=0
    }
    for(const z of [-644,-431]) {
      b.block('bronze',[s*97,0,z],[11,86,12])
      for(const y of [-31,-28,23,29,32]) {
        b.block('black',[s*103,y,z],[3,3,7])
        b.box(y<0?'amber':'crimson',[s*105,y,z],[2,1.45,4])
      }
    }
  }
}

function keel(b) {
  // Twin long fluted forms, changing section at the forward tips. The dark
  // central cut stays open all the way back to the next hull section.
  for(const s of sides) {
    const x = s*21
    b.loft('slate',[
      [-1100,x,-125,9,11,.48],[-1090,x,-125,13,15,.35],[-1046,x,-125,13,16,.34],
      [-992,x,-125,14,18,.34],[-897,x,-125,14,18,.34],
      [-842,x,-125,13,16,.34],[-330,x,-125,13,16,.34]
    ])
    b.loft('copper',[
      [-1099,s*30,-125,2,7],[-1084,s*35,-125,3,9],[-1037,s*35,-125,3,10],[-1022,s*34,-125,2,7]
    ])
    b.block('iron',[x,-138,-1064],[17,5,52])
    b.block('crimson',[x,-141,-1065],[3,1,25])
    for (let j=0;j<4;j++) {
      const z=-1093+j*15
      b.block('steel',[x,-112,z],[17,4,11],undefined,tone(b,.5,.93))
      b.block('black',[s*38,-125,z+7],[1.5,12,3])
    }
    for(let i=0;i<17;i++) {
      const a=-1025+40*i, z=a+19
      const bracket = i%4===0
      b.block(bracket?'bronze':'iron',[s*34,-125,z],[11,29,38],undefined,tone(b))
      b.block('black',[s*39,-125,z],[3,12,31])
      b.block(i%3===0?'bronze':'steel',[s*41,-126,z],[2.2,5,24],undefined,tone(b,.64,1))
      b.block('armor',[x,-141,z],[21,6,36],undefined,tone(b,.56,1.06))
      b.block('black',[x,-144,z],[15,2,29])
      b.block('copper',[x,-145,z],[4,1.6,25],undefined,tone(b))
      b.block(bracket?'copper':'iron',[s*27,-125,a],[32,43,6],undefined,tone(b))
      b.block('iron',[x,-111,z],[21,7,36],undefined,tone(b))
      if(bracket) {
        b.block('black',[s*43,-123,a],[4,19,8])
        b.block('amber',[s*45,-120,a],[2,4,3])
        b.block('crimson',[s*45,-128,a],[2,2,3])
      }
      b.level=1
      for(const h of sides) {
        b.rod('steel',[s*39,-125+h*10,a+2],[s*39,-125+h*10,a+37],1.23,tone(b))
        b.box('iron',[x+h*5,-145,z],[2.4,1.5,26],undefined,tone(b))
        for(let j=0;j<7;j++) {
          const w=a+7+j*4
          b.box(j===3?'bronze':'steel',[s*41,-125+h*5,w],[1.8,2,1.7],[.31,0,0],tone(b,.5,.87))
          b.box('armor',[x+h*7,-145,w],[2.4,2,2.7],[.4,0,0],tone(b))
        }
        b.level=2
        for(let j=0;j<10;j++) {
          const w=a+6+j*2.8
          b.rod('steel',[x+h*7,-146.35,w],[x+h*7,-145.1,w],.31,tone(b))
          b.box('black',[x+h*7,-146.4,w],[.43,.25,.14],[0,w*.5,0])
          b.box(j%5?'bronze':'oxide',[x+h*3.67,-145.72,w],[1.25,.54,2.55],undefined,tone(b))
        }
        b.level=1
      }
      b.level=0
    }
    for(const z of [-973,-906,-833,-749,-691,-644,-544,-431,-386]) {
      b.loft('iron',[
        [z-15,s*25,-92,12,18],[z,s*29,-91,19,24],[z+13,s*30,-91,18,25]
      ])
      b.beam('armor',[s*35,-115,z-9],[s*62,-71,z+9],9,9)
      b.beam('bronze',[s*39,-115,z+5],[s*59,-76,z+14],4,4)
      b.block('armor',[s*45,-104,z],[11,10,14],[0,0,-s*.56],tone(b))
      b.level=1
      b.rod('black',[s*41,-104,z],[s*52,-104,z],4.3)
      b.rod('steel',[s*52,-104,z],[s*53,-104,z],2.9)
      b.level=0
    }
  }
}

export function build(b) {
  b.level=0
  const hand = b.sister ? -1 : 1
  shoulders(b, hand)
  observatory(b, hand)
  vertebrae(b)
  keel(b)
  b.level=0
}

