import * as THREE from 'three';
const signs=[-1,1];
const tau=Math.PI*2;

// The transit spine is stationary. Twin ceramic vaults carry the hangar loads,
// leaving the centreline accessible for cranes, umbilicals and transfer cars.
export function build(k){
  k.hull([[-275,76,57],[-257,74,54],[-234,72,47],[-172,70,46],[-9,70,46],[37,69,44],
          [76,59,41],[104,52,40],[109,52,43],[222,52,43],[253,62,46],[286,76,57]],'charcoal');
  for(const s of signs){
    for(const d of signs){
      k.hull([[-274,12,1.3,s*30,d*55.8],[-254,21,5,s*31,d*55],[-206,25,10,s*33,d*54],
        [-156,26,11,s*33,d*54],[-82,26,10,s*33,d*54],[-10,25,9,s*31,d*53],
        [28,21,7,s*28,d*50],[79,10,5,s*22,d*44],[95,4,2,s*20,d*42]],d>0?'mist':'slate');
      // Open-work ribs through the throats of each bay.
      for(let j=0;j<7;j++){
        const z=-236+j*39;
        k.hull([[z-11,14,5,69*s,d*28],[z-5,25,11,71*s,d*28],
          [z+7,28,12,73*s,d*28],[z+16,17,6,65*s,d*29]],j%3?'steel':'navy');
        k.beam([s*42,d*54,z-10],[s*97,d*29,z+12],7.7,6.3,j===1?'cobalt':'ivory');
        k.pipe([s*46,d*52.2,z-11],[s*93,d*33,z+1],1.1,'copper');
        k.pipe([s*53,d*48.1,z-2],[s*93,d*33,z+18],2.25,'iron');
      }
      k.hull([[-229,1,3,s*54,d*43],[-204,10,7,s*57,d*47],[-76,12,8,s*60,d*48],
        [3,12,5,s*59,d*44],[43,6,2,s*44,d*42]],d===1?'ivory':'mist');
      // Long uninterrupted chines. Slanted interruptions reveal internal stiffeners.
      k.hull([[-253,3,2,s*32,d*58],[-211,20,3.5,s*33,d*63],[-155,20,3.9,s*33,d*64.1],
        [-142,17,3.4,s*28,d*63.7]],'ivory');
      k.hull([[-140,16.8,3.3,s*28,d*63.8],[-126,20,3.8,s*33,d*64],[-95,20,3.5,s*33,d*63.3],
        [-84,20,3.3,s*33,d*62.9]],'cobalt');
      k.hull([[-82,20,3.3,s*33,d*62.8],[-16,18,3,s*32,d*60.2],[18,13,2.8,s*31,d*56.2],
        [66,4,1.4,s*23,d*48.1]],d>0?'ivory':'mist');
      for(const [z,dy] of [[-211,65.8],[-79,65.7],[-13,63.1]]){
        const x=s*32;
        k.cyl([x,d*dy,z],7.8,2.1,'slate',[Math.PI/2,0,0]);
        k.cyl([x,d*(dy+1.28),z],6.5,.83,'ivory',[Math.PI/2,0,0]);
        k.pod([x,d*(dy+1.53),z],[0,s*.27,d>0?0:Math.PI],1.15);
        for(let m=0;m<20;m++){
          const a=tau*m/20;
          k.chip([x+7.14*Math.cos(a),d*(dy+1.117),z+7.14*Math.sin(a)],[.57,.23,.66],
            m%5?'steel':'amber',[0,-a,0],.84);
        }
      }
      for(let i=0;i<5;i++){
        const z=-192+i*36.6, y=d*(i===4?62.1:65.3);
        k.box([s*50.57,y,z],[3.86,.98,28.19],'charcoal');
        for(let j=0;j<16;j++){
          const l=z-12.6+j*1.68;
          k.chip([s*50.54,y+d*.677,l],[3.03,.64,1.02],j===1?'ochre':'ti',[-.41*d,0,0]);
          k.chip([s*48.38,y+d*.44,l],[.48,.58,.64],j%5?'navy':'ice');
        }
      }
      for(let i=0;i<4;i++){
        const z=-183+i*41;
        const x=s*(i%2===0?22:34);
        const base=65.87-(i===3?2.55:0);
        k.box([x,d*base,z],[8.72,1.66,17.2],'navy');
        k.box([x,d*(base+.71),z],[7.59,1.16,15.43],i%2?'mist':'cobalt');
        for(const j of signs){
          k.beam([x+3.68*j,d*(base+1.48),z-6.8],[x+3.68*j,d*(base+1.48),z+6.8],.25,.23,'silver');
          for(let h=0;h<7;h++)k.chip([x+3.09*j,d*(base+1.35),z-6.75+h*2.18],[.36,.24,.53],'iron');
        }
        for(let h=0;h<6;h++)k.chip([x,d*(base+1.337),z-5.8+h*1.24],[4.94,.24,.82],h===4?'amber':'slate');
      }
    }
    k.hull([[-263,6,6,65*s],[-251,16,27,72*s],[-214,22,34,75*s],[1,21,31,s*75],[46,11,21,s*67],[68,6,11,s*52]],'iron');
  }
  fittings(k);
  transport(k);
  throat(k);
  return {};
}

function fittings(k){
  for(const s of signs){
    // Harnesses pass behind the launch pods, around the cold side of the bearing.
    for(const d of signs){
      for(let j=0;j<4;j++){
        const y=d*(5.1+j*5.83);
        k.pipe([s*65.14,y,31.7],[s*59.88,y,85],1.91,j===1?'copper':'ti');
        k.pipe([s*67.32,y+.3,46],[s*64.18,y+.3,76],.597,j===3?'ochre':'slate');
        for(let i=0;i<3;i++){
          const z=54+i*10;
          const x=s*(64.68-i*.97);
          k.box([x,y,z],[5.38,4.86,2.18],i===1?'cobalt':'iron',[0,-.091*s,0]);
          k.chip([x+2.77*s,y,z],[.38,3.97,1.44],j===2?'ice':'mist',[0,-.091*s,0],.64);
        }
      }
      k.beam([s*64,d*24,32],[s*59,d*22,87],3.8,4.2,'steel');
    }
    // Isolation joint behind each launch mouth. The inspection car runs
    // vertically between two insulated feed trunks, clear of the swept path.
    k.hull([[-275.1,3.7,34,74.3*s],[-272,6.9,41,74.6*s],[-264,7.61,42,74.1*s],
      [-257,6.68,36,s*75],[-249,4.71,24,72*s]],'navy');
    for(let i=0;i<6;i++){
      const z=-272.7+2.76*i,x=s*(80.27+1.94*Math.sin(Math.PI*i/5));
      k.pipe([x,-32,z],[x,32,z],i%3===0?.93:.62,['ti','copper','iron','silver','iron','copper'][i]);
      for(const y of [-31,-23,-10,8,25,31]){
        k.box([x,y,z],[1.94,1.58,2.18],i%3?'slate':'silver');
        k.chip([x+s,y,z],[.32,.87,1.48],(y+i)%4?'steel':'amber');
      }
    }
    for(let i=0;i<5;i++){
      const y=-29+i*14.38;
      k.box([s*83.72,y,-266],[2.69,11.51,6.97],i===3?'ochre':'mist');
      k.box([s*85.28,y,-266],[1.13,8.69,5.8],'iron');
      for(let j=0;j<5;j++)k.chip([s*86,y-3.1+j*1.57,-266],[.56,.84,5.2],j===3?'ice':'ti');
    }
    for(const d of signs) {
      k.beam([s*77,32*d,-266],[s*49.1,56*d,-263],5.9,7.1,'slate');
      k.pipe([s*81,32*d,-272],[s*53.1,55*d,-271],.83,'copper');
      for(let j=0;j<4;j++)k.box([s*(78-7.18*j),d*(34.1+5.46*j),-266],
         [4.92,5.12,15.66],j===2?'cobalt':'ti',[0,0,-.687*s*d]);
    }
    // Structural and thermal handoff from the spine into either bay.
    for(const d of signs){
      const P=(x,y,z)=>[s*x,d*y,z];
      for(let n=0;n<7;n++){
        const z=-236+n*39;
        const eng=n%3===0;
        k.box(P(91.35,32.24,z+9),[11.5,7.7,25.46],'iron',[0,.025*s,-.24*s*d]);
        k.box(P(90.31,36.05,z+9),[10.28,2.25,23.93],eng?'cobalt':'slate',[0,.025*s,-.24*s*d]);
        k.pipe(P(92.65,33.27,z+1),P(92.65,33.27,z+18),1.9,'steel');
        k.box(P(78.72,39.85,z-2.63),[4.98,6.59,4.86],'navy',[0,-.15*s,-.37*s*d]);
        k.pipe(P(76,40.01,z-3.34),P(81,37.99,z-2.06),1.82,'silver');
        k.pipe(P(79,38.79,z-2.57),P(81,37.99,z-2.06),2.02,'gold');
        // Strain relief follows the actual diagonal, face ferrules on both ends.
        for(const [start,end,rad] of [
          [P(46,52.2,z-11),P(93,33,z+1),1.1],
          [P(53,48.1,z-2),P(93,33,z+18),2.25]
        ]){
          const a=new THREE.Vector3(...start),b=new THREE.Vector3(...end);
          for(const v of [.48,.66,.784,.845]){
            k.pipe(a.clone().lerp(b,v-.015),a.clone().lerp(b,v+.015),rad*1.38,
              v===.784?'ochre':v===.48?'iron':'silver');
          }
          k.pipe(a.clone().lerp(b,.87),b,rad*1.52,'navy');
        }
        for(const t of [-1,1]){
          k.box(P(90,37.64,z+9+t*8.17),[7.86,1.53,4.7],eng?'mist':'ti',[0,.025*s,-.24*s*d]);
          k.chip(P(90,38.49,z+9+t*8.17),[3.4,.38,1.61],n%2?'slate':'ice',[0,.025*s,-.24*s*d],.36);
        }
        k.box(P(72,44,z+4),[8.34,4.4,18.3],eng?'navy':'steel',[0,.16*s,-.36*s*d]);
        for(let m=0;m<6;m++){
          k.chip(P(72,46.51,z-2+m*2.11),[6.42,.98,1.49],eng&&m===1?'amber':'ti',[0,.16*s,-.36*s*d],.77);
        }
      }
      // Replaceable saddle panels and inspection strips. Variable widths and
      // staggered extents break up the symmetry between the two service decks.
      for(let j=0;j<9;j++){
        const z=-201+j*21.12, x=60.1+1.74*Math.cos(j+s);
        const y=z< -76 ? 54.5+(z+204)/126 : 55.5-(z+76)*.082;
        const q=[z< -76?-.008*d:.082*d,0,0];
        const swapped=(j+s+2*d+9)%5===0;
        k.box(P(x,y-.73,z),[7.62,1.69,19.74],'iron',q);
        k.box(P(x,y+.18,z),[7.11,.73,19.11],swapped?'cobalt':d===1?'mist':'ivory',q);
        for(const t of signs){
          k.pipe(P(x+2.8*t,y+.83,z-7.21),P(x+2.8*t,y+.83,z+7.21),.19,'steel');
          for(let m=0;m<5;m++){
            const u=z-7.33+m*3.65;
            k.chip(P(x+t*2.78,y+.91,u),[.77,.56,.46],m===3?'ochre':'ti');
          }
        }
        const l=swapped?12:8;
        for(let m=0;m<l;m++)k.chip(P(x,y+.83,z-l*.54+m*1.05),[3.81,.42,.612],
          m===4&&swapped?'amber':m%2?'steel':'slate',[-.24*d,0,0],.91);
      }
      // Multi-size replacement plates follow the low camber of the vaults.
      const plates=[[-180,67.15,-.029],[-118,67.54,.029],[-52,65.16,.039]];
      for(const [n,[z,y,tilt]] of plates.entries()){
        const x=(n===0?36:n===1?40:27)+s*.83;
        const rot=[d*tilt,0,0];
        k.box(P(x,y-.4,z),[12.78,1.78,18.83],'iron',rot);
        for(let j=0;j<4;j++){
          const layer=(j-1.5)*4.54;
          const shade=n===1?(j===s+1?'mist':'cobalt'):j===s+2?'slate':j===3?'mist':'ivory';
          k.box(P(x,y+.42-tilt*layer,z+layer),[12.26,.84,4.36],shade,rot);
          for(const d0 of signs)for(const t of signs)
            k.chip(P(x+5.64*d0,y+.92-tilt*(layer+t*1.61),z+layer+t*1.61),[.29,.17,.27],'steel',rot);
        }
        for(const j of signs)k.chip(P(x+1.3*j,y+.985,z+.067),[1.4,.26,1.58],'ochre',rot);
      }
    }
    // Aft face of the bay has a rim of recessed connections and optical ports.
    for(const d of signs){
      const R=(x,y,z)=>[s*(106.82+x),d*y,z];
      k.box(R(0,8.4,58.33),[37.81,4.56,2.24],'iron');
      for(let i=0;i<14;i++){
        const x=-16.08+i*2.48;
        k.box(R(x,8.41,59.54),[2.11,3.94,1.05],i%5===1?'cobalt':'slate');
        for(let m=0;m<3;m++)k.chip(R(x,7.47+m*.97,60.15),[1.54,.46,.31],m===1&&i%3===1?'ice':'steel');
      }
      for(const x of [-12,14]){
        k.pipe(R(x,4,59.78),R(x,11.8,59.78),.488,'copper');
        k.box(R(x,11.6,59.28),[1.91,1.55,2.7],'mist');
      }
    }
  }
}

function transport(k){
  for(const d of signs){
    const q=d<0?[0,0,Math.PI]:null;
    const place=(x,y,z)=>[x,d*y,z];
    for(const s of signs){
      k.pipe(place(6.2*s,53.1,-250),place(6.2*s,53.1,44),2.12,'ti');
      k.pipe(place(4.3*s,55.05,-252),place(4.3*s,55.05,41),.71,'ochre');
      k.pipe(place(8.96*s,57.42,-249),place(8.96*s,57.42,40),.311,'copper');
    }
    for(let i=0;i<35;i++){
      const z=-236+i*7.55;
      k.box(place(0,48.85,z),[17.99,3.37,6.95],'iron');
      k.chip(place(0,50.81,z),[10.5,.79,6.25],i%7?'slate':'cobalt');
      for(const s of signs){
        k.box(place(6.2*s,52.78,z),[5.55,5.67,1.57],i%7?'steel':'ivory');
        k.beam(place(8.4*s,54,z),place(11.44*s,60,z+2.47),.54,.44,'silver');
        k.chip(place(5.93*s,55.77,z),[2.88,.29,.79],i%3?'ice':'amber',null,.42);
        k.chip(place(2.72*s,51.28,z),[.68,.33,5.2],'ti');
      }
    }
    for(const z of [-225,-126,-31,27]){
      k.box(place(0,56.13,z),[13.5,4.6,20.21],'navy');
      k.box(place(0,58.74,z),[12.62,3.78,19.8],'ivory');
      for(let i=0;i<5;i++){
        const u=z-7.7+i*3.82;
        k.box(place(0,60.71,u),[11.96,.96,3.68],i===1?'cobalt':'mist');
        for(const s of signs){
          k.chip(place(4.7*s,61.25,u),[1.21,.15,2.45],'steel');
          k.chip(place(3.53*s,61.26,u),[.85,.17,1.66],'lamp',null,.56);
        }
      }
      if(z!==-225 && z!==27)k.drone(place(0,61.25,z),q,1.44);
    }
    k.dish(place(0,61.17,-225),q,1.23);
    k.dish(place(0,61.16,27),q,.97);
  }
}

function throat(k){
  // Non-rotating axial collars on either side of the centrifuge.
  for(const d of signs){
    const z=d<0?94:236;
    k.cyl([0,0,z],59.87,18,'steel');
    for(const [r,offset,w,coat] of [[60.82,-8,2.5,'ti'],[61.59,-5,1.8,'navy'],[60.14,-2.8,.72,'amber'],
      [60.23,3,5.1,'cobalt'],[61.52,7,2.71,'silver']])k.cyl([0,0,z+offset],r,w,coat);
    const polar=(a,r,h)=>[r*Math.cos(a),r*Math.sin(a),z+d*h];
    for(let i=0;i<48;i++){
      const a=tau*i/48;
      k.box(polar(a,59.67,.34),[5.75,6.44,18.66],i%6===1?'cobalt':'mist',[0,0,a]);
      for(const t of [-1,1]){
        k.pipe(polar(a+.023*t,62.51,-7),polar(a+.023*t,62.51,8),.423,'steel');
        k.chip(polar(a+.022*t,62.98,-4.9),[.57,1.9,3.51],i%3?'charcoal':'ochre',[0,0,a]);
        k.chip(polar(a+.022*t,63.22,4.9),[.57,1.6,2.3],i%4?'ice':'lamp',[0,0,a],.66);
      }
      const b=i%4===0?'ivory':i%4===1?'ti':'iron';
      k.pipe(polar(a,57.4,6),polar(a,50.28,34),2.23,b);
      k.beam(polar(a,57.4,9),polar(a+tau/48,52.61,26),1.18,1.47,'copper');
      if(i%4===0){
        k.box(polar(a,60.1,12),[7.9,7.11,13.2],'ivory',[0,0,a]);
        k.chip(polar(a,64.22,13),[.71,6.15,2.5],'cobalt',[0,0,a]);
      }
    }
  }
  k.hull([[249,62.71,47.13],[261,68.22,51],[277,74.92,55.86],[285.7,76.55,57.47]],'ivory');
  for(const s of signs){
    k.hull([[245,6.3,8.4,s*55.7],[259,11,14,s*60],[275,11.6,19.1,s*64],[284,6,16.3,s*66]],'cobalt');
    for(let row=0;row<6;row++)for(let n=0;n<10;n++){
      const x=(69.5+n*.515)*s;
      k.chip([x,(row-2.5)*3.24,258+n*1.6],[2.16,1.62,1.5],'navy',[0,.303*s,0]);
      k.chip([x+1.17*s,(row-2.5)*3.24,258+n*1.6],[.22,.98,1.28],k.rand()<.44?'lamp':'ice',[0,.303*s,0],.61);
    }
  }
}
