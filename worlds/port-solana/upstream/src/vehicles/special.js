import {label} from './atlas.js';
import {PI,TAU,clamp,mix,paint,trim,black,chrome,glass,shadow,rubber,head,brake,red,amber,steel,leather,ivory,screen,redLED,blueLED,surface} from './geometry.js';

const blue=surface(0x173851,.25,.47),teal=surface(0x117782,.22,.38),canvas=surface(0xd6c3a4,.58,0);
const arc=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));

export function motorcycle(b,g,s){
  const {front,rear,r}=s;
  const n=b.high?22:10;
  // Exposed frame, split saddle, longitudinal engine and swept headers.
  b.blob(0,.456,-.03,.192,.194,.258,trim,n,10);
  b.blob(0,.862,.157,.204,.168,.303,paint,n,12);
  b.blob(0,.777,-.206,.163,.067,.264,leather,n,8);
  b.blob(0,.834,-.548,.146,.054,.187,black,n,8);
  b.blob(0,.795,-.552,.164,.068,.28,paint,n,7);
  b.rod([0,1.022,.132],[0,1.033,.132],.053,steel,16);
  b.box(0,.793,-.822,.204,.053,.039,red,-.324,0,0,.017);
  b.box(0,.686,-.834,.221,.104,.024,trim,-.401);
  b.grid(1,1,ivory,(u,v)=>[(.5-u)*.205,.64+v*.093,-.869+.039*v],false,label('plate0'));
  for(const k of [-1,1]){
    const p=k*.125;
    b.line([[p,r,rear],[p,.388,-.142],[p,.798,.389],[p,.646,-.286],[p,.797,-.635]],.038,trim,8);
    b.rod([k*.123,.366,-.396],[k*.116,.711,-.232],.032,chrome,10);
    b.rod([k*.116,.438,-.364],[k*.117,.638,-.268],.047,paint,10);
    b.rod([0,.469,-.038],[k*.209,.469,-.038],.131,steel,18);
    b.rod([k*.19,.469,-.038],[k*.222,.469,-.038],.102,trim,18);
    b.box(p,.638,.113,.119,.188,.171,black,.382,0,0,.019);
    b.line([[p,.644,.198],[p,.56,.278],[p,.298,.229],[p,.229,.104],[p,.233,-.368],[k*.184,.327,-.614]],.023,chrome,8);
    b.rod([k*.174,.272,-.452],[k*.198,.427,-.831],.067,steel,14,.073);
    b.rod([k*.198,.427,-.831],[k*.201,.435,-.847],.057,black,12);
    if(b.high){
      for(let i=0;i<7;i++)b.box(p,.57+i*.02,.106+i*.006,.141,.012,.186,steel,.325);
      b.rod([p,.337,-.208],[k*.29,.337,-.208],.019,trim,8);
    }
  }
  b.move(11,0,r,front);
  for(const k of [-1,1]){
    const x=k*.108;
    b.rod([x,r,front],[x,1.047,.449],.026,chrome,10);
    b.rod([x,.668,.594],[x,1.015,.454],.041,surface(0x997035,.2,.74),10);
    b.line([[0,1.011,.464],[k*.214,1.065,.435],[k*.361,.979,.302]],.016,chrome,8);
    b.rod([k*.239,1.056,.407],[k*.371,.986,.305],.025,rubber);
    b.rod([k*.238,1.056,.408],[k*.299,1.185,.448],.008,steel);
    b.blob(k*.29,1.193,.441,.076,.038,.024,trim);
    b.blob(k*.153,.892,.602,.044,.021,.042,amber);
  }
  b.grid(n,6,paint,(u,v)=>{
    const a=mix(-.808,1.22,u),d=r+.031-.024*(v*2-1)**2;
    return [v*.213-.106,r+d*Math.cos(a),front+d*Math.sin(a)];
  });
  const screen=(u,v)=>{
    const t=u*2-1;
    return [t*(.227-.083*v),1.011+.343*v-.044*t*t,.772-.243*v-.128*t*t];
  };
  g.grid(16,8,glass,screen);
  b.line(arc(14,t=>screen(t,1)),.006,trim);
  for(const k of [-1,1]){
    const cowling=(u,v,h=0)=>[k*(.021+.244*u)*(.798+.217*v),
      .737+.296*v+.035*u-.043*u**4,.792-.216*u**2-.053*v+h];
    b.grid(n,8,paint,(u,v)=>cowling(u,v),k<0);
    b.grid(n,1,trim,(u,v)=>{const p=cowling(u,.926);return [p[0],p[1]+.041*v,p[2]-.124*v]});
    for(const [a,c,m,h] of [[.309,.779,trim,.008],[.38,.658,chrome,.015],[.458,.584,head,.022],[.711,.77,head,.017]]){
      b.grid(12,3,m,(u,v)=>cowling(.112+.823*u,mix(a,c,v)+.096*u,h),k<0);
    }
    b.grid(9,6,paint,(u,v)=>[k*(.207+.056*v-.04*u),.416+.503*v-.135*u,.427+.173*v-.285*u],k<0);
    b.line([cowling(1,.037),[k*.256,.868,.432],[k*.212,.861,.149]],.034,paint);
    b.line(arc(7,t=>screen(k<0?0:1,t)),.012,trim);
    b.box(k*.127,.818,.523,.159,.326,.165,black,.462,0,0,.041);
  }
  b.move();
  for(const k of [-1,1]){
    b.box(k*.244,.613,-.566,.213,.329,.521,trim,-.179,0,0,.056);
    b.box(k*.244,.752,-.549,.222,.115,.524,paint,-.179,0,0,.045);
    b.box(k*.341,.636,-.785,.032,.046,.088,brake,-.179);
  }
}

export function powerboat(b,g,s){
  const {l,w}=s;
  const n=b.high?44:20;
  const rail=(u,v)=>{
    const bow=clamp((u-.476)/.524);
    const breadth=w*(.94+.067*Math.sin(u*PI)-.939*bow**2.16);
    return [v*breadth,.686+.242*bow**2.1,-l+.49+(2*l-.49)*u];
  };
  // The chine maintains nearly full beam above the water, with the keel
  // narrowing rapidly under the bow and a pronounced transom deadrise.
  const hull=(u,v,k)=>{
    const [x,y,z]=rail(u,k),stem=u**5;
    return [x*(1-.057*v-.078*v**3),y-v*(.799-.426*stem),z-v*.373*stem];
  };
  for(const k of [-1,1]){
    for(const [a,d,m] of [[0,.192,paint],[.192,.248,teal],[.248,.303,ivory],[.303,.904,blue],[.904,.954,ivory],[.954,1,blue]])
      b.grid(n,3,m,(u,v)=>hull(u,mix(a,d,v),k),k<0);
    b.grid(n,6,blue,(u,v)=>{const p=hull(u,1,k);return [p[0]*v,p[1]-.495*(1-v)*(.907+.354*u),p[2]-.143*(1-v)*u**5]});
    for(const h of [.243,.718,.965])b.line(arc(n,u=>hull(u,h,k)),h===.243 ? .012:.019,h===.243?teal:blue,6);
    b.grid(n,1,ivory,(u,v)=>rail(u,k*(.851+.149*v)));
    b.grid(n,1,canvas,(u,v)=>{const p=rail(u*.647,k*.851);return [p[0]*(1-.15*v),p[1]-.513*v,p[2]]});
    b.line(arc(n,u=>rail(u,k)),.027,chrome,6);
    const windshield=(u,v)=>[k*(1.027-.143*v),.713+.713*v,1.226-.538*v-u*(1.885-.85*v)];
    g.grid(8,4,glass,windshield,k<0);
    b.line(arc(8,t=>windshield(t,1)),.019,chrome);
    b.line([windshield(1,1),windshield(1,0)],.029,chrome);
    b.box(k*.576,.66,.265,.659,.212,.589,canvas,-.1,0,0,.081);
    b.box(k*.576,.878,-.015,.668,.589,.169,ivory,-.174,0,0,.072);
    b.box(k*.576,.921,.048,.515,.387,.103,canvas,-.174,0,0,.044);
    b.line(arc(17,u=>{const p=rail(.617+.383*u,k*.932);p[1]+=.159;return p}),.014,chrome,6);
    for(let i=0;i<6;i++){
      const p=rail(.617+i*.076,k*.932);
      b.rod(p,[p[0],p[1]+.164,p[2]],.013,steel);
    }
    const trimRail=arc(14,u=>{const p=rail(.045+.376*u,k*.942);p[1]+=.115;return p});
    b.line(trimRail,.018,chrome,8);
    for(const i of [0,7,14])b.rod(trimRail[i],rail(.045+.376*i/14,k*.942),.015,steel);
    b.box(k*.966,.422,-1.403,.169,.398,1.915,canvas,0,0,0,.052);
    b.box(k*.521,.744,-2.545,.799,.235,.138,canvas,-.168,0,0,.039);
    b.rod([k*.365,.77,2.493],[k*.365,.892,2.493],.031,steel,8);
    b.box(k*.365,.902,2.493,.033,.027,.169,chrome,0,0,0,.014);
    b.box(k*.491,.181,-3.29,.491,.927,.536,trim,-.118,0,0,.133);
    b.box(k*.491,.394,-3.339,.514,.371,.506,blue,-.118,0,0,.117);
    b.box(k*.491,.437,-3.608,.384,.067,.022,teal);
    b.blob(k*.346,.939,3.004,.079,.043,.089,k>0?red:head);
  }
  b.grid(13,22,paint,(u,v)=>rail(.616+.384*v,u*2-1));
  b.grid(12,9,canvas,(u,v)=>{const q=rail(.679+.199*v,.723*(2*u-1));q[1]+=.032;return q});

  b.grid(1,1,ivory,(u,v)=>[(u-.5)*2.195,v*.969-.263,-l+.491]);
  b.box(0,.188,-1.018,1.837,.146,4.139,ivory);
  b.box(0,.537,-2.346,1.85,.227,.692,canvas,0,0,0,.093);
  b.box(0,.721,-2.691,1.951,.553,.208,ivory,-.191,0,0,.081);
  b.box(0,.724,1.135,1.981,.518,.513,ivory,0,0,0,.081);
  const shield=(u,v)=>[(2*u-1)*(1.027-.143*v),.713+.713*v,1.226-.538*v+.188*Math.sin(PI*u)];
  g.grid(18,5,glass,shield);b.line(arc(28,t=>shield(t,0)),.019,steel);b.line(arc(26,t=>shield(t,1)),.024,chrome);
  for(const u of [0,.36,.64,1])b.rod(shield(u,0),shield(u,1),.022,chrome);
  b.box(.54,.963,.864,.678,.278,.151,trim,.211,0,0,.036);
  b.line(arc(24,t=>[.573+.164*Math.cos(TAU*t),1.025+.143*Math.sin(TAU*t),.77+.068*Math.sin(TAU*t)]),.021,black);
  b.rod([.573,1.021,.76],[.573,1.042,.903],.045,steel);
}

export function helicopter(b,g,s){
  const n=b.high?30:15;
  // Stations run from the boom socket to the chin. Each sets the width,
  // centreline and vertical radius of a rounded rectangular cross-section.
  const sections=[[-1.57,.212,1.614,.214],[-1.094,.489,1.604,.493],[-.403,.716,1.505,.826],
    [.314,.799,1.438,.984],[1.45,.816,1.423,1.009],[2.084,.79,1.418,.927],
    [2.628,.69,1.327,.767],[3.079,.531,1.262,.538],[3.341,.276,1.203,.276],[3.429,.01,1.182,.012]];
  function section(z){
    let j=0;while(j+2<sections.length&&z>sections[j+1][0])j++;
    const a=sections[Math.max(0,j-1)],p=sections[j],q=sections[j+1],d=sections[Math.min(j+2,sections.length-1)];
    const l=q[0]-p[0],t=(z-p[0])/l,u=1-t;
    const val=i=>mix(p[i],q[i],t*t*(1+2*u))+l*t*u*(u*(q[i]-a[i])/(q[0]-a[0])-t*(d[i]-p[i])/(d[0]-p[0]));
    return [val(1),val(2),val(3)];
  }
  const cross=(a,z,lift=0)=>{
    const [w,y,h]=section(z);
    const round=x=>Math.sign(x)*Math.abs(x)**.802;
    return [(w+lift)*round(Math.sin(a)),y+(h+lift)*round(Math.cos(a)),z];
  };
  const roofline=z=>.725-.392*clamp((z-1.926)/1.17);
  const chin=z=>1.693+.288*clamp((z-1.837)/1.241);
  for(const k of [-1,1]){
    const path=(obj,mat,z0,z1,a0,a1,n,m,push=0)=>obj.grid(n,m,mat,(u,v)=>{
      const z=mix(z0,z1,u);
      return cross(k*mix(a0(z),a1(z),v),z,push);
    },k>0);
    const zero=()=>0,end=()=>PI;
    path(b,paint,-1.57,-.141,zero,end,n,15);
    path(b,blue,-.141,3.418,zero,roofline,n,6);
    path(b,paint,-.141,3.418,chin,end,n,10);
    path(b,blue,-.142,3.415,z=>chin(z)+.269,end,n,7,.006);
    for(const [z0,z1,open] of [[-.141,.039,0],[.039,.929,1],[.929,1.038,0],[1.038,2.168,1],[2.168,2.219,0],[2.219,3.365,1],[3.365,3.429,0]]){
      path(open?g:b,open?glass:blue,z0,z1,roofline,chin,open?14:3,9);
      if(open)b.line(arc(10,u=>cross(k*mix(roofline(z0),chin(z0),u),z0,.007)),.016,black);
    }
    for(const a of [chin,roofline])b.line(arc(34,t=>{
      const z=mix(-.141,3.372,t);return cross(a(z)*k,z,.005);
    }),.012,black);
    path(b,ivory,.087,1.609,()=>1.777,()=>1.986,16,4,.016);
    b.grid(16,4,ivory,(u,v)=>cross(k*(1.981-.195*v),.838+k*(.5-u)*1.383,.018),false,label('police'));
    for(const z of [.029,.983,2.17]){
      b.line(arc(12,t=>cross(k*mix(1.689,2.162,t),z,.01)),.004,trim);
      b.box(...cross(k*1.766,z+.199,.027),.026,.032,.152,trim);
    }
    b.line([[k*.914,.103,-1.067],[k*.914,.072,-.763],[k*.914,.072,2.041],[k*.914,.126,2.253],[k*.914,.316,2.483]],.052,trim,10);
    for(const z of [-.336,1.703]){
      b.line([[k*.915,.111,z],[k*.85,.358,z+.07],[k*.533,.736,z+.091],[k*.336,.796,z+.091]],.043,steel,8);
      b.rod([k*.911,.089,z-.109],[k*.911,.089,z+.117],.062,black);
    }
    b.rod([k*.33,.854,2.279],[k*.335,1.66,2.086],.026,trim);
    b.rod([k*.192,1.667,2.086],[k*.478,1.667,2.086],.026,black);
    b.box(k*.354,1.426,2.546,.514,.247,.326,trim,.071,0,0,.047);
    b.box(k*.335,1.321,1.617,.551,.23,.527,black);
    b.box(k*.335,1.651,1.38,.511,.79,.17,leather);
    b.blob(k*.296,2.306,.283,.337,.361,1.438,blue,n,10);
    b.rod([k*.299,2.409,-.341],[k*.36,2.492,-1.133],.147,steel,16);
    b.rod([k*.36,2.492,-1.134],[k*.363,2.493,-1.15],.126,black,16);
    if(b.mid)for(let i=0;i<7;i++)b.box(k*.627,2.335,.411+.059*i,.017,.186,.027,black,.33);
    b.blob(...cross(k*1.975,2.397,.036),.043,.054,.097,k>0?blueLED:redLED);
  }
  // Tapered monocoque tail, swept vertical fin and horizontal stabilizer.
  const boom=(u,t)=>{const a=u*TAU,r=.391*(1-t)**1.56+.106;
    return [r*Math.sin(a),1.637+.516*t+r*Math.cos(a),-.779-4.694*t]};
  b.grid(22,16,paint,boom);
  for(const o of [.711,.773])b.grid(22,2,blue,(u,v)=>{const q=boom(u,o+.031*v);q[0]+=.005*Math.sin(u*TAU);q[1]+=.005*Math.cos(u*TAU);return q});
  for(const k of [-1,1]){
    const fin=(u,v)=>[k*(.062-.024*v),1.456+1.815*v,-5.309-.541*v+u*(.601-.342*v)];
    b.grid(3,7,blue,fin);
    b.grid(3,1,blue,(u,v)=>{const p=fin(u,v);p[0]*=1-2*u;return p});
    b.grid(2,1,ivory,(u,v)=>{const p=fin(u,.807+.123*v);p[0]+=k*.003;return p});
    b.box(k*.526,2.058,-4.47,1.052,.06,.363,blue,.057,k*.062,0,.026);
    b.box(k*1.036,2.102,-4.477,.031,.185,.398,blue,-.097);
  }
  b.box(0,3.301,-5.725,.11,.067,.129,red);
  b.blob(0,.678,2.845,.139,.144,.149,trim);
  b.rod([0,.618,2.902],[0,.554,2.993],.098,head,12);
  const mast=.447;
  b.rod([0,2.21,mast],[0,3.131,mast],.079,steel,14);
  for(const [y,r] of [[2.724,.205],[2.808,.187],[3.037,.21],[3.093,.143]])
    b.rod([0,y,mast],[0,y+.049,mast],r,trim,16);
  b.move(7,0,3.084,mast);
  for(let i=0;i<4;i++){
    const a=i*.5*PI;
    const at=(x,y,z)=>[x*Math.cos(a)+z*Math.sin(a),y,mast+z*Math.cos(a)-x*Math.sin(a)];
    b.rod(at(0,3.059,.112),at(0,3.086,.587),.061,steel);
    b.rod(at(.096,2.751,.13),at(.124,3.111,.446),.015,chrome);
    b.rod(at(0,3.019,.354),at(0,3.147,.354),.047,black);
    const blade=(u,t,offset)=>at((2*u-1)*(.142-.039*t)+.276*t**10,3.088+.278*t*t+(.5-u)*.033+offset,.498+4.713*t);
    for(const [lo,hi,m] of [[0,.904,trim],[.904,.944,ivory],[.944,1,trim]]){
      for(const d of [0,.019])b.grid(3,lo?3:17,m,(u,v)=>blade(u,mix(lo,hi,v),d),!d);
      for(const u of [0,1])b.grid(1,lo?3:17,m,(t,v)=>blade(u,mix(lo,hi,v),t*.019),!!u);
    }
  }
  b.move(8,.151,2.189,-5.259);
  for(let i=0;i<4;i++){
    const a=i*.5*PI,p=t=>[.154,2.189+t*Math.cos(a),-5.259+t*Math.sin(a)];
    b.box(...p(.397),.034,.747,.102,trim,a);b.box(...p(.714),.038,.05,.106,ivory,a);
  }
  b.move();
}
