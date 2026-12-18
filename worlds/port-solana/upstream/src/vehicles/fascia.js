import {PI,TAU,mix,clamp,paint,trim,black,chrome,shadow,head,brake,red,reverse,amber,steel,surface,ivory} from './geometry.js';
import {label} from './atlas.js';
const smoked=surface(0x121a20,.178,.41),reflector=surface(0xabb4b9,.128,.81);
const crystal=surface(0x667582,.053,.126,0,9),optics=surface(0xbfd2db,.158,.63,0,10);
const satin=surface(0x757d80,.24,.71),panel=surface(0x30353a,.41,.17);
const curve=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n));
// Aperture height and half-width at the lower and upper crossbars,
// lamp root, headlight height, rise, side return and optic count.
const masks={
  sedan:    [.224,.723,.57,.428,.438,.238,.094,.233,3],
  taxi:     [.22,.692,.584,.481,.478,.249,.103,.237,2],
  compact:  [.131,.488,.517,.581,.427,.243,.136,.189,2],
  police:   [.339,.782,.495,.472,.515,.198,.031,.15,3],
  suv:      [.241,.811,.479,.493,.526,.254,.085,.162,2],
  pickup:   [.253,.872,.518,.568,.595,.411,.012,.125,2],
  sports:   [.109,.423,.521,.417,.492,.241,.239,.353,3],
  muscle:   [.498,.853,.446,.468,.478,.272,.002,.102,2],
  supercar: [.105,.359,.563,.248,.515,.235,.302,.391,4],
  van:      [.213,.632,.486,.456,.486,.278,.142,.191,2],
  bus:      [.212,.657,.529,.564,.657,.317,.015,.059,2]
};

export function fascia(b,g,s,shape){
  const {l,w,truck,bus,van,suv,sport,gt,coupe,type,exotic,floor,hip}=s;
  const {side,belt,edge,deckPt}=shape;
  const utility=truck||van||bus||suv;
  const [bottom,upper,w0,w1,inner,depth,rise,reach,units]=masks[type];
  const n=b.high?40:b.mid?16:8;
  for(const k of [1,-1]){
    const z=k*l,front=k>0;
    const face=(u,t,out=0)=>{
      const top=deckPt(u,z),y=mix(floor,top[1],t);
      const q=Math.abs(u)**5;
      const bumper=(utility ? .027:.033)*Math.sin(PI*t)+.009*Math.exp(-(((t-.36)/.087)**2));
      const x=u*side(1,z,mix(floor,belt(z),t))[0];
      return [x+Math.sign(u)*out*q,y,top[2]+shape.apron(z,t)+k*(bumper*(1-u**12)+out*(1-.69*q))];
    };
    const band=(m,a,d,y,h,out=0,count=n,rows=1)=>b.grid(b.high?count:Math.min(count,b.mid?12:6),b.high?rows:1,m,
        (u,v)=>face(mix(a,d,u),mix(y,h,v),out),!front);
    const low=front?bottom:.292,high=front?upper:.572;
    const A=front?w0:.341,D=front?w1:.39;
    const width=v=>mix(A,D,v)-(utility||gt ? .029:.064)*(2*v-1)**8;
    const mouth=(u,v,offset=0,pad=0)=>face((2*u-1)*(width(v)+pad),mix(low,high,v)+pad*(v*2-1),offset);
    // The opening is physically cut out of the painted fascia. Its back, lip
    // and wall are independent, so a blade casts a real shadow into the grille.
    const rows=b.high?10:b.mid?4:2;
    // The bumper perimeter shares exact wing and deck stations. At the
    // corners a short return joins the sharp hood edge to the lamp brow.
    const {levels,seam,ridge}=shape;
    const vals=(a,d,m)=>Array.from({length:m+1},(_,i)=>mix(a,d,i/m));
    const stops=(a,d,m)=>[...new Set([...vals(a,d,m),...levels.filter(t=>t>a&&t<d)])].sort((a,d)=>a-d);
    const ts=stops(low,high,rows);
    if(b.high){
      const h=.002/w;
      const half=[...vals(0,ridge,6),ridge+.042,...vals(ridge+.042,seam-h,3).slice(1),
        ...vals(seam+h,.9,4),...vals(.9,1,5).slice(1)];
      const across=[...half.slice(1).reverse().map(t=>-t),...half];
      const cap=(a,d)=>{
        const levels=stops(a,d,a===0?4:6);
        b.grid(across.length-1,levels.length-1,paint,(u,v,i,j)=>face(across[i],levels[j]),!front);
      };
      cap(0,low);cap(high,1);
      for(const d of [-1,1]){
        // Fold the sheet metal behind the bumper. Underlap conceals the
        // sub-millimetre differences at the two intersecting curvatures.
        b.grid(2,levels.length-1,paint,(u,v,i,j)=>{
          const p=face(d,levels[j]);p[0]-=.002*d*u;p[2]+=k*(.003-.021*u);return p;
        });
        b.grid(3,half.length-1,paint,(u,v,i,j)=>{
          const p=face(d*half[j],1);p[1]+=.001-.016*u;p[2]-=k*.004;return p;
        });
      }
    }else{
      band(paint,-1,1,0,low,0,n,2);
      band(paint,-1,1,high,1,0,n,2);
    }
    for(const d of [-1,1]){
      b.grid(n/2,ts.length-1,paint,(u,v,i,j)=>face(d*mix(width((ts[j]-low)/(high-low)),1,u),ts[j]),k*d<0);
    }
    const recess=front ? .074:.052;
    b.grid(n,rows,front?shadow:panel,(u,v)=>mouth(u,v,-recess),!front);
    const border=front?(sport||gt||type==='police'?smoked:utility?satin:chrome):paint;
    for(const j of [0,1])for(const vertical of [false,true]){
      const perimeter=(t,o,p)=>vertical?mouth(j,t,o,p):mouth(t,j,o,p);
      const detail=vertical?rows:n;
      b.grid(detail,1,front?trim:paint,(u,v)=>perimeter(u,mix(-recess,.002,v),0));
      if(b.mid){
        const size=front?(truck ? .029:.013):.009;
        b.grid(detail,1,border,(u,v)=>perimeter(u,.008,v*size));
        b.grid(detail,1,border,(u,v)=>perimeter(u,.009*(1-v),size+v*.005));
      }
    }
    if(front){
      if(b.mid){
        const blades=truck?4:suv?6:gt?3:bus?7:van?3:sport?4:7;
        for(let j=0;j<blades;j++){
          const t=(j+.53)/blades,h=(truck||van ? .33:.19)/blades;
          const mat=truck||suv||van&&j===2?j%2?panel:satin:trim;
          b.grid(b.high?18:6,1,mat,(u,v)=>mouth(u,t+h*(v-.5),-.031+.005*v));
          if(b.high)b.grid(18,1,black,(u,v)=>mouth(u,t-h*.5-.018*v,-.031-.031*v));
        }
        if(b.high){
          for(let j=1;j<(truck?10:36);j++){
            const x=j/(truck?10:36);
            b.grid(1,8,truck?panel:trim,(u,v)=>mouth(x+(truck ? .015:.0037)*u,v,-.042));
          }
          if(gt||suv||truck)b.grid(20,1,truck?chrome:steel,(u,v)=>mouth(u,.465+.076*v,.004));
        }
      }
      if(gt||truck||suv||type==='police'||bus||type==='sedan'||type==='taxi'){
        band(black,-.658,.658,.075,Math.min(.281,bottom-.032),.009,26,3);
        band(trim,-.663,.663,.108,.125,.016);
        if(gt||type==='police')band(paint,-.774,.774,.333,.462,.018,28,2);
      }
    }else{
      if(b.mid){
        const p=mouth(.5,.499,-.019);
        b.box(...p,.376,.176,.032,black,0,0,0,.008);
        b.grid(1,1,ivory,(u,v)=>[p[0]+(.5-u)*.354,p[1]+(v-.5)*.156,p[2]-.017],false,label('plate0'));
        band(type==='police'||gt?black:trim,-.963,.963,.156,.179,.014,26,1);
        band(utility?trim:paint,-.926,.926,.211,.258,.007);
        for(const d of [-1,1]){
          band(red,d*.566,d*.815,.192,.219,.023,10);
          if(bus||van)continue;
          const tp=coupe?2:1;
          for(let j=0;j<tp;j++){
            const x=d*(w*.736-j*.122),y=floor+.061;
            const start=-l+.214,stop=face(x/w,.084,.035)[2];
            b.rod([x,y,start],[x,y,stop],.054,satin,b.high?20:8);
            b.rod([x,y,stop],[x,y,stop-.006],.043,shadow,b.high?20:8);
          }
        }
        if(coupe)for(let j=-3;j<=3;j++)b.box(j*.138,floor+.031,-l+.03,.017,.115,.217,trim,-.09);
        if(truck){
          band(paint,-.96,.96,.597,.984,.014,28,5);
          band(trim,-.221,.221,.802,.898,.033,8);
          band(satin,-.125,.125,.821,.846,.04,6);
          band(black,-1,1,.951,.991,.023);
          for(const d of [-1,1])band(trim,d*.959,d*.969,.617,.966,.026,1,8);
        }
        if(!van&&!bus&&!truck){
          band(paint,-.96,.96,.947,.992,.008,32,1);
          if(sport||gt){
            b.grid(24,3,paint,(u,v)=>{const t=2*u-1,p=deckPt(t*.884,z+.133*v);
              return [p[0],p[1]+.048*(1-v),p[2]-.051*(1-v)]});
            band(black,-.88,.88,.921,.943,.01);
          }
        }
      }
    }
    band(utility||!front?trim:black,-1,1,0,front?(utility ? .118:.075):.147,.011,32,2);
    if(b.mid)band(sport?trim:utility?satin:panel,-.985,.985,.022,.046,.024,28);
    for(const d of [-1,1]){
      if(truck&&!front){
        for(const [a,h,mat] of [[.452,.92,smoked],[.475,.897,brake],[.531,.578,reverse],[.79,.854,red],[.699,.756,red]]){
          band(mat,d*.781,d*.963,a,h,mat===smoked ? .019:mat===brake ? .026:.035,9,4);
        }
        continue;
      }
      const root=front?inner:bus ? .761:van ? .681:sport ? .166:gt ? .294:utility ? .447:.318;
      const wrap=front?reach:bus ? .076:van ? .158:gt ? .109:sport ? .296:.252;
      const height=front?depth:van||bus ? .34:gt ? .227:suv ? .212:.177;
      const slope=front?rise:gt?0:van ? .135:bus ? .03:sport ? .038:.07;
      const pos=front?(truck ? .618:bus ? .48:van ? .64:gt ? .656:exotic ? .728:sport ? .694:.728):bus ? .511:.711;
      const optic=(u,v,out)=>{
        const end=.755,tail=clamp((u-end)/(1-end));
        const bevel=.022*Math.abs(2*v-1)**5;
        const x=root+(u/end)*(1-root)+bevel*(1-u)+(sport ? .137:-.035)*(v-.5)*(1-u);
        const t=pos+(u-.36)*slope+(v-.5)*height*(1-.27*tail-(sport ? .45:.105)*u**3);
        if(x<1)return face(x*d,t,out*(front ? .799:1));
        const zz=k*(l-wrap*clamp((x-1)*end/((1-end)*(1-root))));
        return side(d,zz,mix(floor,belt(zz),t),out*(front ? .799:1));
      };
      const patch=(obj,mat,a,c,t,h,offset,nx=22,ny=2)=>obj.grid(b.high?nx:b.mid?Math.min(9,nx):4,b.high?ny:1,mat,
          (u,v)=>optic(mix(a,c,u),mix(t,h,v),offset),d*k<0);
      const unit=(mat,a,c,t,h,offset,nx,ny)=>patch(b,mat,a,c,t,h,offset,nx,ny);
      unit(black,0,1,0,1,.007,26,4);
      if(b.high)for(const j of [0,1]){
        const outer=front ? .033:.027;
        b.grid(28,2,trim,(u,v)=>optic(u,j+(1-2*j)*.051*v,mix(.001,outer,v)));
        b.grid(2,6,trim,(u,v)=>optic(j+(1-2*j)*.016*u,v,mix(.001,outer,u)));
      }
      unit(front?smoked:brake,.014,.988,.054,.945,.015,26,4);
      if(front){
        if(b.high){
          // Indexed reflectors and recessed rectangular low-beam modules.
          for(let i=0;i<units;i++){
            const span=(truck ? .526:.618)/units,a=.079+span*i,c=a+span*.853;
            // Distinct metallised reflector cups behind a fluted sapphire lens.
            const frame=(x,y,h)=>optic(mix(a,c,x),mix(.202,.743,y),h);
            const contour=(u,r,h)=>{
              const q=TAU*u;
              const soft=x=>Math.sign(x)*Math.abs(x)**.459;
              return frame(.5+.5*soft(Math.cos(q))*r,.5+.5*soft(Math.sin(q))*r,h);
            };
            const ring=(mat,r0,r1,h0,h1)=>b.grid(20,1,mat,(u,v)=>contour(u,mix(r0,r1,v),mix(h0,h1,v)));
            ring(black,1,.946,.017,.026);
            ring(satin,.946,.847,.026,.027);
            ring(black,.847,.79,.027,.016);
            ring(reflector,.79,.607,.016,.023);
            ring(steel,.607,.481,.023,.027);
            ring(optics,.481,.337,.027,.031);
            ring(head,.337,0,.031,.034);
            if(!utility)for(const x of [.116,.167,.839,.89])b.grid(1,3,reflector,(u,v)=>frame(x+.019*u,.226+.551*v,.0275));
          }
          unit(chrome,.061,.782,.103,.143,.026);
          patch(g,crystal,.011,.989,.039,.967,.044,26,4);
        }else unit(optics,.085,.642,.276,.673,.026,11);
        if(gt){
          unit(head,.05,.742,.788,.856,.033);
          unit(head,.056,.732,.155,.207,.034);
          unit(head,.721,.757,.192,.846,.033,3,4);
        }else if(utility){
          unit(head,.042,.752,.816,.899,.034);
          unit(head,.045,.097,.146,.861,.035,3,6);
          unit(head,.079,truck ? .469:.651,.127,.176,.034);
          if(truck)unit(amber,.13,.668,.685,.731,.037);
        }else if(sport){
          for(let i=0;i<units;i++)unit(head,.086+.789*i/units,.065+.789*(i+1)/units,.788,.923,.034,6);
          unit(head,.701,.958,.132,.246,.034,9);
        }else{
          unit(head,.052,.956,.755,.867,.034);
          unit(head,.683,.72,.241,.771,.035,2,5);
          unit(head,.487,.715,.202,.293,.036,9);
        }
      }else{
        if(gt){
          for(let i=0;i<3;i++)unit(red,.061+i*.22,.213+i*.22,.215,.844,.023,6);
        }else{
          unit(red,.035,.953,.714,.843,.025,24);
          unit(red,.171,.903,.173,.299,.027,24);
          unit(red,.846,.919,.272,.766,.028,4,5);
        }
        if(b.high)for(let i=0;i<12;i++)unit(brake,.329+i*.037,.347+i*.037,.336,.651,.027,1,2);
        unit(reverse,.075,.276,.399,.531,.034,6);
      }
      unit(amber,.804,.956,.319,.677,.036,5,2);
      if(b.high)for(let i=0;i<10;i++)unit(amber,.81+.014*i,.816+.014*i,.342,.651,.039,1,2);
      if(!(front&&b.mid))continue;
      const inlet=(u,v,h)=>face(d*((sport ? .603:.667)+(sport ? .33:.271)*u+.041*(v-.5)*(gt?1:-1)),
        (gt ? .169:utility ? .157:.124)+(gt ? .142:utility ? .215:sport ? .364:.292)*v+(sport ? .066:.023)*u,h);
      b.grid(10,4,shadow,(u,v)=>inlet(u,v,.012),d<0);
      if(b.high){
        for(let i=0;i<(sport?2:3);i++)b.grid(9,1,panel,(u,v)=>inlet(.048+.894*u,.19+i*.208+.069*v,.021),d<0);
        b.grid(9,1,utility?steel:trim,(u,v)=>inlet(.012+.961*u,.938+.062*v,.022),d<0);
        b.grid(2,5,trim,(u,v)=>inlet(.93+.047*u,.081+.894*v,.021),d<0);
        if(!sport&&!gt){
          b.grid(8,2,satin,(u,v)=>inlet(.213+.579*u,.356+.278*v,.026),d<0);
          b.grid(8,2,smoked,(u,v)=>inlet(.238+.532*u,.39+.214*v,.031),d<0);
          b.grid(8,1,optics,(u,v)=>inlet(.274+.457*u,.429+.104*v,.033),d<0);
        }
        if(d===1)b.line(curve(22,u=>face(.719+.044*Math.cos(2*PI*u),.465+.043*Math.sin(2*PI*u),.004)),.0016,panel,4);
      }
    }
    if(b.mid){
      // A restrained bridge between the optics, following the fascia in plan.
      if(front&&(sport||type==='compact')){
        band(smoked,-.517,.517,.629,.684,.007,24,2);
        band(sport?trim:satin,-.512,.512,.682,.697,.014,24,1);
      }
      const p=face(0,front?high>.659?(low+high)/2:.737:truck ? .702:.743,.017);
      b.box(...p,.116,.062,.023,chrome,0,0,0,.009);
      b.box(p[0],p[1],p[2]+k*.013,.098,.049,.006,smoked);
      for(const d of [-1,1])b.line([[.039*d,p[1]+.011,p[2]+k*.018],[0,p[1]-.011,p[2]+k*.018]],.005,chrome);
    }
  }
}
