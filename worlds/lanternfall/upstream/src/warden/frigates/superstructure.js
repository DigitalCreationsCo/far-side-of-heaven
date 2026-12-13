import {V,signs} from './plating.js';
const vertical=[Math.PI/2,0,0];

// Swept command sail. The upper sensor spine can be a double blade, a tall
// single array or a forward-swept optical mast with a broad aperture.
export function command(k,i){
  const type=i%3;
  const base=[[-63,1,1.27,0,15],[-49,6.85,2.48,0,16],[-43,8.64,2.88,0,16.7],
    [-19,8.64,2.88,0,16.7],[-11,6.82,2.23,0,16.1],[5,1.15,.72,0,13.6]];
  k.hull(base,'ivory',.49);
  k.hull([[-54,1.81,.95,0,16.79],[-44,7.99,1.04,0,19.05],[-20,7.99,1.04,0,19.05],[-10,4.22,1.29,0,17.55]],'cobalt');
  k.hull([[-51,2.79,1.24,0,19.35],[-42,7.26,1.56,0,20.69],[-21,7.26,1.56,0,20.69],[-13,4.75,1.21,0,19.85]],'iron');
  k.hull([[-51.7,2.81,.39,0,20.35],[-42,7.77,.71,0,22.51],[-20.55,7.77,.71,0,22.51],[-12,4.32,.39,0,20.99]],'ivory',.53);
  for(const s of signs) {
    for(let j=0;j<24;j++){
      const z=-41.5+j*.881,bright=k.rand();
      k.chip([7.292*s,20.97,z],[.147,1.45,.844],'glass');
      k.chip([7.39*s,21.118,z],[.057,1.087,.728],bright<.249?'black':bright<.72?'ice':'lamp',null,.22+.48*k.rand());
      k.chip([7.45*s,20.686,z],[.133,.171,.762],'ti');
      k.chip([7.52*s,21.102,z-.396],[.298,1.635,.096],j%4?'mist':'slate');
      k.chip([7.658*s,21.876,z],[.159,.175,.75],j%7?'ti':'ochre');
      k.chip([7.503*s,20.8,z+.083],[.163,.277,.252],'iron');
      if(!(j%6)){
        k.beam([s*7.91,19.38,z],[s*7.68,21.93,z+.71],.42,.404,'mist');
        k.chip([s*7.942,20.18,z+.153],[.188,.313,.196],'amber');
      }
    }
    k.pipe([s*7.09,23.22,-41.99],[s*7.09,23.22,-21],.071,'ti');
    k.pipe([s*7.09,23.81,-41.99],[s*7.09,23.81,-21],.049,'silver');
    for(let j=0;j<16;j++){
      const z=-41.99+j*1.393;
      k.chip([s*7.09,23.41,z],[.11,.862,.101],'slate');
      k.chip([s*6.46,23.247,z],[.71,.086,.394],j%4?'mist':'cobalt');
    }
    // Travelling ribs wrap the shoulders instead of clipping through the gallery.
    for(let h=0;h<8;h++){
      const z=-45+h*3.65;
      k.beam([s*6.72,18.96,z],[s*13.15,13.18,z+2.3],1.82,1.417,h%3?'ivory':'cobalt');
      k.pipe([s*7.03,18.78,z+1.26],[s*13.92,12.48,z+3.11],.191,'steel');
      k.box([s*9.46,16.68,z+1.06],[1.552,1.264,.68],'slate',[0,0,-s*.614]);
    }
    const n=type===0?1:type===1?2:1;
    if(n===1&&s<0)continue;
    const x=n===1?(i<3?0:1.39):s*3.54;
    const y=[39.05,34.97,28.87][type],z=[-11.3,-21.2,-38.72][type];
    const l=type===0?1.71:1.22;
    const a=z-4.62,b=z+1.73;
    const hull=type===2?
      [[-46,.651,.59,x,24.21],[-42,l,3.47,x,26.53],[z,l,4.89,x,26.73],[-26,2.53,2.76,x,23.95],[-17,1,.31,x,22.21]]:
      [[-39.4,1.5,.84,x,22.52],[-32,2.2,3.21,x,24.68],[a,l,(y-22)*.5,x,(y+22)*.5],[b,.82,2.15,x,y-1.52]];
    k.hull(hull,'cobalt',.46);
    k.beam([x,23,-33],[x,y,z],1.89,1.19,'ivory');
    const p=[x,y,z];
    // Wrap the antenna feet so they sit firmly on the tapered cowl.
    k.cyl([x,y+.168,z],.49,.817,'slate',vertical);
    k.cyl([x,y+.586,z],.375,.136,'ti',vertical);
    const extent=n===2?2.81:4.48;
    for(const t of signs){
      const a=[x+t*extent,y+1.74,z+.146];
      k.pipe([x,y+1.087,z+.146],a,.127,'silver');
      k.pipe([x,y+.28,z+.06],a,.059,'steel');
      k.pipe(a,[x+t*extent,y+3.33,z+.146],.062,'ti');
      k.chip([x+t*extent,y+3.327,z+.146],[.135,.188,.134],'amber',null,.57);
    }
    k.pipe(p,[x,y+5.51,z+.73],.153,'ti');
    k.pipe([x,y+4.41,z+.584],[x,y+5.56,z+.732],.121,'ochre');
    k.ball([x,y+5.591,z+.733],[.332,.396,.335],'red');
    for(let j=0;j<14;j++){
      const t=(j+1)/16;
      const u=23+t*(y-23),v=-33+t*(z+33);
      k.chip([x,u,v],[3.33,.203,.206],j%3?'mist':'slate');
      if(j%4===2)for(const a of signs){
        const len=(n===2?2.22:3.7)-t*.68;
        k.pipe([x,u,v],[x+a*len,u+.112,v-.62],.073,'steel');
        k.pipe([x+a*len,u+.112,v-.62],[x+a*len,u+1.18,v-.59],.064,'ti');
        k.chip([x+a*len,u+1.082,v-.598],[.162,.36,.178],'ice',null,.398);
      }
    }
    // Tensioners kept on one side of each mast to open a service route.
    k.pipe([x,y-.36,z+.25],[x+1.78*s,21.12,-16.62],.196,'steel');
    k.pipe([x,y-.36,z+.25],[x-1.78*s,21.12,-16.62],.114,'copper');
  }
  if(type!==2)k.dish([-3.17,23.14,-39.07],[0,.24,-.17],.726);
  else k.dish([-.3,23.16,-21],[.19,-.18,0],.866);
}

export function prow(k,i){
  const yaw=[0,Math.PI/2,0];
  k.hull([[-149.87,2.08,2.67,0,.7],[-148.7,3.51,3.92,0,.69],[-146.75,3.86,4.21,0,.94],[-142,4.28,3.1,0,.91]],'ti',.51);
  k.hull([[-149.981,1.93,1.64,0,.67],[-149.72,2.17,1.87,0,.67],[-149.24,2.25,1.88,0,.67]],'navy');
  for(let j=0;j<9;j++)for(let t=0;t<6;t++){
    const x=(j-4)*.371,y=(t-2.5)*.472+.67;
    k.chip([x,y,-149.993],[.332,.41,.049],(j+t)%5?'glass':'blue',null,.27);
    k.chip([x,y-.154,-150.026],[.223,.076,.082],j===4?'lamp':'steel',null,.54);
  }
  for(const s of signs){
    for(const z of [-122,-86,-59,4]){
      const h=z===-122?9.45:z===-86?13.412:z===-59?15.518:13.867;
      const q=s>0?1:-1;
      k.cyl([0,q*(s>0?h:h-1),z],z===-122?2.34:3.32,1.081,'slate',vertical);
      k.pod([0,q*((s>0?h:h-1)+.512),z],[0,Math.sin(z+i)*.76,s>0?0:Math.PI],z===-122?.439:.644);
    }
    // Two long cheek fairings carry the RCS ports and star trackers.
    const profile=[[-137,1.06,1.31,7.38],[-123,2.16,3.67,11.49],[-108,2.72,4.89,13.71],[-87,2.14,4.51,15.31],[-76,1.13,2.93,16.03]];
    k.hull(profile.map(([z,w,h,x])=>[z,w,h,x*s,1.92]),'ivory',.37);
    k.hull([[-129,.344,.69,s*10.65,2.27],[-114,.644,1.37,s*14.62,1.78],[-101,.84,1.11,s*16.24,1.62],[-82,.42,.48,s*17.06,1.26]],'cobalt');
    for(let m=0;m<profile.length-1;m++){
      const [z,w,h,x]=profile[m],[zz,ww,hh,xx]=profile[m+1];
      const a=Math.atan2(s*(xx+ww-x-w),zz-z);
      for(let j=0;j<11;j++){
        const u=(j+.5)/11,px=(x+w)*(1-u)+(xx+ww)*u,py=(h*(1-u)+hh*u)*.535,pz=z*(1-u)+zz*u;
        for(const t of signs){
          k.chip([s*(px+.031),1.92+t*py,pz],[.168,.312,(zz-z)/11-.136],'iron',[0,a,0]);
          k.chip([s*(px+.121),1.92+t*py,pz],[.092,.172,(zz-z)/11-.197],j%7?'ti':'amber',[0,a,0],.51);
          for(const dz of signs)k.chip([s*(px+.183),1.92+t*(py-.052),pz+dz*.234],[.115,.077,.102],'slate',[0,a,0]);
        }
        if(j===2||j===8){
          const at=offset=>[s*(px+offset),2.237,pz];
          k.cyl(at(.05),.741,1.276,'steel',yaw);
          k.cyl(at(.73),.631,.22,'ti',yaw);
          k.cyl(at(.847),.485,.043,'black',yaw);
          k.cyl(at(.875),.279,.039,'glass',yaw);
          k.anchors.rcs.push(V(...at(.89)));
        }
      }
    }
  }
}

export function keel(k,i){
  const depth=[25.8,33.45,25.61,28.91,31.48,24.92][i],sweep=[7,1,16,17,13,8][i];
  const z=-32+sweep;
  k.hull([[-67,1.3,.9,0,-13.3],[-53,4.44,2.71,0,-16.74],[-32,6.83,4.77,0,-18.62],[-6,5.22,3.3,0,-17.42],[19,2.2,.81,0,-12.83]],'mist',.58);
  k.hull([[-49,.76,.72,0,-18.32],[-34,3.41,2.37,0,-21.51],[z+3,2.33,(depth-19)/2,0,-(depth+19)/2],[2,1.57,2.11,0,-16.19]],'cobalt');
  for(const s of signs){
    const x=2.64*s;
    k.pipe([x,-18.1,-38],[x,-depth+.38,z+4],.297,'ti');
    k.pipe([x,-depth+.38,z+4],[x,-16.1,-6],.231,'steel');
    for(let j=0;j<24;j++){
      const t=(j+.5)/24;
      const y=-18.1-(depth-18.48)*t,b=-38+t*(z+42);
      k.chip([x,y,b],[.79,.274,.88],j%5?'mist':'iron');
      k.chip([x+s*.443,y,b],[.182,.15,.596],j%7?'slate':'ice',null,.55);
    }
  }
  k.hull([[z-2,.62,.61,0,-depth+1.7],[z+3,3.68,1.51,0,-depth+.46],[z+10,2.07,.94,0,-depth+1.09]],'ti');
  k.dish([0,-depth-.598,z+3],[-.221,0,Math.PI],.71);
}

export function yard(k,i){
  // Service bridge spans the drives on two planes. Transverse ties carry
  // black cable looms and narrow walkways to a raised EVA platform.
  for(const u of signs){
    for(const z of [51,64,77,90,103]){
      k.hull([[z-2.2,10.81,.82,0,u*9.2],[z-1.46,12.36,1.77,0,u*9.46],
        [z+1.46,12.36,1.77,0,u*9.46],[z+2.2,10.81,.82,0,u*9.2]],'slate');
      for(let j=-10;j<=10;j++){
        k.chip([j,u*11.17,z],[.935,.34,2.574],j%4?'mist':'cobalt');
        k.chip([j,u*11.36,z+.63],[.611,.157,.356],j%3?'ti':'ochre');
        for(const side of signs)k.chip([j+side*.281,u*11.376,z-.739],[.142,.115,.142],'iron');
      }
    }
    for(const s of signs){
      k.pipe([s*4.06,u*10.96,44],[s*4.06,u*10.96,109],.494,'copper');
      k.pipe([s*5.22,u*10.68,44],[s*5.22,u*10.68,109],.315,'steel');
      k.pipe([s*4.93,u*11.41,44],[s*4.93,u*11.41,109],.128,'ti');
      for(let j=0;j<38;j++){
        const z=45+1.66*j;
        k.chip([s*4.66,u*11.27,z],[2.037,.558,.314],j%8?'steel':'ochre');
        k.chip([s*4.66,u*11.609,z],[1.352,.174,.265],j%7?'mist':'ice',null,.453);
        k.chip([s*4.11,u*11.741,z],[.116,.111,.218],'iron');
        k.chip([s*5.21,u*11.741,z],[.116,.111,.218],'iron');
      }
    }
    k.hull([[33,1.56,1.54,0,u*9.52],[45,3.33,2.17,0,u*10.81],
      [105,3.33,2.17,0,u*10.81],[111,1.42,.54,0,u*8.21]],'navy');
    // Recessed wing-lock covers and railings.
    for(const s of signs){
      for(let j=0;j<30;j++){
        const z=46+j*1.99;
        k.chip([s*1.54,u*12.985,z],[2.994,.133,1.918],j%4?'mist':'ivory');
        k.chip([s*2.921,u*13.051,z],[.119,.098,1.883],j%6?'ochre':'slate');
        k.chip([s*2.87,u*13.548,z-.914],[.089,1.088,.089],'steel');
        k.chip([s*2.87,u*14.098,z-.914],[.131,.147,.143],j%5?'ti':'amber');
        for(const t of signs)for(const v of signs)k.chip([s*1.54+t*1.106,u*13.063,z+v*.722],[.117,.044,.111],'iron');
      }
      for(const y of [13.57,14.086])k.pipe([s*2.87,u*y,45],[s*2.87,u*y,104.67],.042,'ti');
    }
    const rot=u>0?0:Math.PI;
    serviceStand(k,u);
    k.drone([.44,u*13.052,67],[0,.6,rot],.83);
    k.crew([1.18,u*13.052,60],[0,i*.41-.26,rot],1);
    if(u>0)k.crew([-.9,u*13.052,64],[0,-.73,rot],.978);
    k.hull([[73,1.47,.61,0,u*13.25],[76,2.44,2.32,0,u*14.68],[84,2.44,2.32,0,u*14.68],[87,1.38,.61,0,u*13.25]],'ivory');
    k.pod([0,u*16.938,80],[0,Math.PI,rot],.63);
    for(let j=0;j<6;j++){
      const z=76.48+j*1.384;
      for(const s of signs){
        k.chip([s*2.436,u*14.92,z],[.162,1.658,1.34],'iron');
        for(let l=0;l<4;l++)k.chip([s*2.538,u*(14.36+l*.371),z],[.153,.192,1.127],l%2?'ti':'ice',null,.44);
      }
    }
  }
}
function serviceStand(k,u){
  const p=(x,h,z)=>[x,u*(13.052+h),z];
  const box=(x,h,z,w,d,l,c,rot)=>k.box(p(x,h,z),[w,d,l],c,rot);
  const chip=(x,h,z,w,d,l,c,gain)=>k.chip(p(x,h,z),[w,d,l],c,null,gain);
  const pipe=(a,b,r,c)=>k.pipe(p(...a),p(...b),r,c);
  // Portable battery coupler and diagnostic panel on the technician's left.
  box(2.184,.082,60,.92,.163,1.076,'iron');
  box(2.184,.504,60.023,.793,.792,.852,'ochre');
  box(2.184,1.076,60.023,.596,.511,.71,'mist');
  box(2.184,1.13,59.652,.532,.368,.102,'slate');
  chip(2.163,1.162,59.588,.419,.204,.036,'glass');
  for(let j=0;j<6;j++){
    chip(2.002+j*.061,1.127+.013*j,59.563,.027,.023*(j+1),.026,j<2?'amber':'aqua',.41);
    chip(2.026+j*.059,1.021,59.591,.023,.029,.028,j===2?'red':'silver');
    chip(2.184,.341+j*.071,59.594,.555,.031,.045,'iron');
  }
  for(const s of signs){
    const x=2.184+s*.333;
    pipe([x,.12,59.552],[x,.86,59.552],.031,'steel');
    for(let j=0;j<3;j++)chip(x,.34+.211*j,59.552,.097,.053,.088,'ti');
    pipe([x,.885,59.683],[x,1.447,59.683],.023,'iron');
    pipe([x,1.447,59.683],[x,1.447,60.322],.023,'iron');
    pipe([x,1.447,60.322],[x,.885,60.322],.023,'iron');
  }
  // Umbilical runs from the crew's backpack to the console. Slack is confined
  // to a single, fixed curve so the same sample has the same silhouette.
  const points=[[1.182,1.21,60.31],[1.205,.921,60.53],[1.295,.667,60.64],
    [1.417,.525,60.688],[1.57,.456,60.711],[1.692,.485,60.689],
    [1.826,.559,60.622],[1.888,.674,60.478],[1.914,.738,60.348]];
  for(let j=1;j<points.length;j++)pipe(points[j-1],points[j],.019,j===1||j===8?'steel':'ochre');
  for(const side of signs){
    for(let j=0;j<21;j++){
      const z=46.95+j*2.76;
      chip(side*2.67,.041,z,.203,.089,1.16,'iron');
      chip(side*2.67,.094,z,.109,.028,.771,j%4?'lamp':'aqua',.45);
      for(const t of signs)chip(side*2.67,.101,z+t*.469,.047,.039,.065,'ti');
    }
  }
}
