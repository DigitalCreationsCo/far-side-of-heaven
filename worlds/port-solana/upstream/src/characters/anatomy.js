import {mix,smooth,clamp} from './rig.js';
const {abs,exp,sqrt}=Math;
export const bell=(x,y=0)=>exp(-x*x-y*y);

// A sagittal spline with separate front, gonial and occipital depths.
// Coordinates in bind millimetres. The side plane moves back as the jaw
// widens, leaving a real underside from pogonion to the angle of the jaw.
const skull=[
 [1545,.3,83,82,82.5],[1547,14,90,63,79],[1552,25,94.8,37,66],
 [1559,35,97,7,47],[1566,42,96.6,-14,32],[1572,46.9,95.6,-28,20],
 [1578,50,96.1,-38,11],[1583,51.6,97.8,-46,9],[1591,53.9,99.4,-57,8],
 [1603,57,100.6,-72,7],[1612,59,100,-82,5],[1624,63,95.3,-91,3],
 [1637,67.5,92.9,-99,2],[1645,68.4,93,-102,0],[1655,67.4,93.6,-104,-3],
 [1667,66.8,96.3,-106,-5],[1675,68,98,-106,-6],
 [1686,70,97,-105,-7],[1705,71.2,94.5,-102,-7],[1727,70.2,89.3,-96,-6],
 [1741,66,80.4,-89,-6],[1755,58,68,-78,-6],[1770,45,48,-61,-7],
 [1780,28,26,-40,-7],[1785,.2,-6.8,-7.2,-7]
];
// Midline along glabella, nasion, dorsum, pronasale and columella.
// The last two columns describe forward relief and bridge half-width.
const nose=[
 [1608,0,3],[1612.5,1.3,4],[1615.2,10.6,5.5],[1617.7,18.5,8.3],
 [1621.8,22.9,10.9],[1626,24.8,11.1],[1631,21.8,9.82],[1641,14,8.1],
 [1652,8.6,7.7],[1662,3.3,8.2],[1669,.6,9.1],[1678,0,11]
];
function section(rows,y) {
  let j=1;
  while(j<rows.length-1&&rows[j][0]<y)j++;
  const a=rows[Math.max(0,j-2)],b=rows[j-1],c=rows[j],d=rows[Math.min(rows.length-1,j+1)];
  const h=c[0]-b[0],t=clamp((y-b[0])/h,0,1),r=[];
  for(let i=1;i<b.length;i++){
    const m=h*(c[i]-a[i])/(c[0]-a[0]),n=h*(d[i]-b[i])/(d[0]-b[0]);
    r.push(mix(b[i],c[i],t*t*(3-2*t))+t*(1-t)*((1-t)*m-t*n));
  }
  return r;
}

// Orthogonal identity controls. Mix ranges across adult studies independently,
// without coupling ancestry, complexion, age or sex to a single preset.
export function identity(game,b,options) {
  const random=game.rng('portrait:'+b.seed),pick=()=>b.hero?0:2*random()-1;
  const m=+!b.f,age=smooth(b.age,32,76),mass=b.mass-.34;
  const a={breadth:(b.face-.41)*1.45,mandible:pick(),canthus:pick(),tilt:pick(),
    aperture:pick(),orbit:pick(),bridge:pick(),projection:pick(),ala:pick(),mouth:pick(),
    fullness:pick(),chin:pick(),brow:pick(),alarHeight:pick(),cheek:pick()};
  for(const key in a)if(Number.isFinite(options?.[key]))a[key]=clamp(options[key],-1,1);
  // Female bind distances are adjusted for the scale on the root. Targets
  // in mm from NIOSH Table VI (CDC 190020) and orbital study PMID 27529832.
  const size=clamp(1.797/b.height,.946,1.125);
  const zy=m?70.5+4.6*a.breadth+2.1*mass:67.55+4.1*a.breadth+2.1*mass+34*(size-1);
  const inner=m?17.1+1.75*a.canthus:(15.73+1.36*a.canthus)*size;
  const eye=m?15.72+1.15*a.aperture:(15.31+.92*a.aperture-.87*age)*size;
  return {a,m,age,mass,zy,inner,eye,
    cant:1.32+(m?1.58:1.06)*a.tilt-.73*age,alar:17.6+1.5*m+3.18*a.ala,
    mouth:m?27.45+2.81*a.mouth:25.2+1.96*a.mouth,lip:1+(m?.34:.215)*a.fullness-.18*age-.08*m,
    brow:1673+2.1*a.brow-1.7*m-1.3*age};
}
export function anatomy(b) {
  const {a,m,age,mass,zy,inner,eye,alar}=b.shape;
  const eyeX=inner+eye;
  function profile(y){
    const [r,z,back,side]=section(skull,y);
    const lower=1-smooth(y,1583,1645),temple=1-smooth(y,1648,1727);
    const angular=m?.085+.091*a.mandible+.138*mass+.047*age:
      .094+.047*a.mandible+.083*mass+.021*age+.015*bell((y-1576)/26);
    const width=r*(1+(zy/68.4-1)*temple+lower*angular);
    const chin=bell((y-1561)/13);
    return [width,z+chin*(2.6*a.chin+.82*m),back,side-lower*3*m];
  }
  function relief(x,y){
    const w=abs(x),d=w-eyeX;
    let nasal=0;
    if(y>=1608&&y<=1678){
      const [h,rad]=section(nose,y);
      const q=x/(rad*(1+.14*a.bridge+.077*m));
      const k=17.6/alar,ax=w*k,ay=y-1620-1.5*a.alarHeight;
      // Paired alae, alar grooves, supratip break, inset nares.
      nasal=h*(1+.127*a.projection+.055*m)*exp(-q*q*(1+.12*q*q))
        +8.67*bell((ax-12.1)/5.44,ay/5.36)-2.16*bell((ax-17.64+.075*ay*ay)/1.87,ay/6.3)
        -4.36*bell((ax-8.8)/3.02,(ay+3.4-.13*ax)/1.91)
        +1.06*bell((w-4.1)/3.2,(y-1624)/4.5);
    }
    const rim=(3.31+1.56*m+.86*a.brow)*bell((d+4)/22,(y-1671-.096*d)/7.31);
    const orbit=-(10.46+1.9*a.orbit+.68*(1-m))*bell(d/20.5,(y-1657-.03*d)/12.42)
      +rim-4.92*bell((w-60)/12,(y-1667)/17)+1.44*bell(x/11,(y-1672)/8)
      +1.45*bell((d-1)/14,(y-1648)/4.4)-(1.19+age*1.17)*bell((d+6)/14,(y-1644+d*.24)/3.45);
    const cheek=(3.08+a.cheek*1.54+mass*1.3)*bell((d-11)/17,(y-1635-d*.32+age*5)/12)
      -(2.73-2.86*mass)*bell((d-15)/12,(y-1607-d*.2)/19)
      +(1.83+1.6*(1-m))*bell((w-44)/12,(y-1580)/15);
    const philtrum=1.42*bell((w-4.6+(y-1604)*.176)/2.04,(y-1605.2)/7.28)-1.23*bell(x/3.5,(y-1605)/6.2);
    const fold=w-alar+.37-(1618-y)*.56+.0047*(1618-y)**2;
    const muzzle=1.18*bell(x/24,(y-1593)/9.3)-(2.28+age)*bell((w-b.shape.mouth)/4.5,(y-1592)/4.8)
      -(.38+.35*m+age*(2.08-.35*m))*bell(fold/3.24,(y-1605)/14)
      +(.51+.34*m+.87*mass+.34*age*(1-m))*bell((fold-4.5)/6.53,(y-1607)/15)
      +.53*bell((x+21)/13,(y-1601)/12);
    const mental=(1.44+.73*(1-m))*bell((x-.8)/20,(y-1561)/10)-1.05*bell(x/15,(y-1577)/3.8)
      -1.69*bell((w-23)/8,(y-1567)/12)-age*1.28*bell((w-25)/4.7,(y-1582)/11);
    // Age redistributes soft tissue below the orbit and along the jaw.
    // Use actual form for the pouches and broad folds, leaving submillimetre
    // skin furrows to the material where they can filter with distance.
    let ageRelief=0;
    if(age>.06&&y>1550&&y<1720){
      const bag=y-1641-.012*d*d+.068*d;
      const temple=w-54;
      const corner=w-b.shape.mouth-.23*(1591-y);
      ageRelief=age*(1.94*bell((d+1)/14.8,bag/4.04)
        -1.23*bell((d+2.9)/14.6,(bag+3.91)/2.7)
        -.91*bell(temple/9,(y-1672)/22)
        -.65*bell((w-4)/2.4,(y-1677)/8)
        +1.54*bell((w-37)/11,(y-1578)/12)
        -1.11*bell(corner/2.63,(y-1582)/9.3)
        -.47*bell((fold+2)/1.81,(y-1602)/10.6));
    }
    return nasal+orbit+cheek+philtrum+muzzle+mental+ageRelief;
  }
  function surface(x,y,row=profile(y),k=sqrt(Math.max(0,1-(x/row[0])**2))){
    const [,z,back,side]=row;
    const plane=.145+.075*smooth(y,1582,1640)-.113*smooth(y,1660,1720);
    return side+(k<0?side-back:z-side)*k*(1+plane*(1-k*k)*Math.max(k,0))+
      (k>0?relief(x,y)*smooth(k,.04,.39):0);
  }
  return {profile,front:surface,eyeX};
}
