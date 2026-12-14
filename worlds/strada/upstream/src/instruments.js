// Passo Sera tachometer. All markings, including the red line, refer to
// this car's actual limiter. The speed numerals are single-stroke outlines.
export const startAngle=-126
export const sweep=252
function arc(angle,r){
  const t=(angle-90)*Math.PI/180
  return [(132+r*Math.cos(t)).toFixed(3),(132+r*Math.sin(t)).toFixed(3)]
}
export function dial(limit=7850){
  const count=Math.ceil(limit/1000),ticks=10*count
  const stop=startAngle+sweep
  const warning=limit*.89/100
  const angle=startAngle+warning*sweep/ticks
  const path=(a,b,r)=>'M'+arc(a,r).join(' ')+'A'+r+' '+r+' 0 '+(b-a>180?1:0)+' 1 '+arc(b,r).join(' ')
  const line=(a,r,r2)=>'M'+arc(a,r).join(' ')+'L'+arc(a,r2).join(' ')
  const mark=(d,col,width)=>'<path d="'+d+'" stroke="'+col+'" stroke-width="'+width+'"/>'
  let major='',mid='',minor='',red='',text=''
  for(let i=0;i<=ticks;i++){
    const a=startAngle+i*sweep/ticks
    const l=i%10===0,m=i%5===0
    const d=line(a,116.3,l?105.25:m?109.35:112.93)
    if(i>warning)red+=d
    else if(l)major+=d
    else if(m)mid+=d
    else minor+=d
    if(l){
      const xy=arc(a,92.9)
      text+='<text x="'+xy[0]+'" y="'+(+xy[1]+4.89)+'" fill="'+(i>warning?'#ff8575':'#f9faf9')+'">'+i/10+'</text>'
    }
  }
  const track=path(startAngle,stop,122)
  return '<svg class="rpm" viewBox="0 0 264 264" fill="none" aria-hidden="true">'+
    mark(track,'#10171c55',4.2)+mark(track,'#fafbf685',1.25)+
    mark(path(angle,stop,122),'#ff4e3b',3.65)+
    '<path id="rpmPath" d="'+track+'" pathLength="100" stroke="#fff" stroke-dasharray="0 100" stroke-width="3.1"/>'+
    mark(minor,'#f9f9f7a8',.845)+mark(mid,'#fcfcfbd4',1.13)+mark(major,'#fff',1.85)+mark(red,'#ff7461',1.28)+
    '<g text-anchor="middle" font-size="15.3" font-weight="350">'+text+'</g>'+
    '<g id="needle"><path d="M129.8 3.2H134.2L133.35 26 132 34 130.65 26Z" fill="#ffb951" stroke="#2b170e" stroke-opacity=".31" stroke-width=".58"/></g></svg>'
}
// The open shapes keep interior counters clear even at low resolution.
// Widths, baselines and curved overshoots are optical, not font-dependent.
const figures=[
  'M0 -12C0 -24.3 5.5 -30.4 15.6 -30.4S31.2 -24.3 31.2 -12V12C31.2 24.3 25.7 30.4 15.6 30.4S0 24.3 0 12Z',
  'M0 -19L13.2 -29.8V30',
  'M.6 -13.6C.6 -23.8 6 -30.4 16.3 -30.4S31 -24.4 31 -15.7C31 -9.1 27.1 -3.1 21.3 3.1L.5 26.4V29.7H32.3',
  'M.3 -16.9C1 -25.7 7.3 -30.4 15.8 -30.4S30.4 -25.5 30.4 -16.2C30.4 -7.3 24.1 -1.2 16.5 -1.2H10.7M16.5 -1.2C26.6 -1.2 32.1 4.4 32.1 14.3C32.1 24.6 25.3 30.4 15.9 30.4S.5 24.9 .1 15.9',
  'M26 -30L0 10.1V13.8H37.7M26 -8.3V30',
  'M30 -29.5H3.5L2 -1.4C5.7 -5.3 9.3 -7.1 15.8 -7.1C26.4 -7.1 31.5 -.2 31.5 11.6C31.5 24.5 25.5 30.4 15.3 30.4C6.5 30.4 .9 25.3 .2 16.9',
  'M30.2 -18.3C29 -26.6 24.9 -30.4 16.3 -30.4C3.6 -30.4 .2 -19.2 .2 -7V11.1C.2 23 5.2 30.4 16.1 30.4C26.5 30.4 32.3 23.8 32.3 12.3C32.3 .8 26.4 -5 16.3 -5C7.2 -5 .2 1.5 .2 11.1',
  'M0 -29.5H33V-25.4L10 30',
  'M16.1 -2.1C6 -2.1 1.2 -8.2 1.2 -16.4C1.2 -25.7 7.5 -30.4 16.1 -30.4S31 -25.7 31 -16.4C31 -8.2 26.2 -2.1 16.1 -2.1C6 -2.1 0 4 0 14S6.2 30.4 16.1 30.4S32.2 24 32.2 14S26.2 -2.1 16.1 -2.1Z',
  'M2.1 18.3C3.3 26.6 7.4 30.4 16 30.4C28.7 30.4 32.1 19.2 32.1 7V-11.1C32.1 -23 27.1 -30.4 16.2 -30.4C5.8 -30.4 0 -23.8 0 -12.3C0 -.8 5.9 5 16 5C25.1 5 32.1 -1.5 32.1 -11.1'
]
const widths=[31.2,13.2,32,32,37.7,31.5,32.1,33,32.2,32.1]
const runs=new Map()
export function outlinedSpeed(number){
  const value=String(Math.max(0,Math.min(999,Math.round(number))))
  if(runs.has(value))return runs.get(value)
  const digits=Array.from(value,Number)
  const gap=12.4
  let x=-.5*(digits.reduce((s,n)=>s+widths[n],0)+(digits.length-1)*gap)
  let result=''
  for(const n of digits){
    result+='<path d="'+figures[n]+'" transform="translate('+x.toFixed(2)+' 0)"/>'
    x+=widths[n]+gap
  }
  runs.set(value,result)
  return result
}
