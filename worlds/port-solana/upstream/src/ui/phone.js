import {icon,wallpaper,handsetCSS} from './handset.js';
import {district,player} from './atlas.js';

const apps=[['contacts','Contacts','#a6d6ff'],['messages','Messages','#91f1c9'],['camera','Camera','#ffe2a2'],['map','Map','#ffa894']];
const people=[
  {name:'Alba',role:'Memory archivist',color:'#f4ba98',place:'beach_drive',note:'The field is down over the old hotel. You can touch the stone for the first time in eight thousand years.',reply:'I’ll meet you outside.',answer:'I’ll be by the front steps.'},
  {name:'Nico',role:'Orbital traffic AI',color:'#91d9d4',place:'marina',note:'The skyliner is leaving in one hour. Meet me at the mooring deck.',reply:'Which deck?',answer:'North platform, above the waterline.'},
  {name:'Luz',role:'Pirate broadcaster',color:'#dbbcff',place:'las_palmas',note:'Every channel is quiet except mine. I think Meridian likes the sound of a borrowed guitar.',reply:'What frequency?',answer:'Moss Radio, channel 04. We go live at moonrise.'},
  {name:'Ren',role:'Light sculptor',color:'#e8d68f',place:'midtown',note:'Fresh ink on the studio walls. Come see the new prints before I hang them.',reply:'Save me a print.',answer:'The sunset one is yours.'}
];
const clock=h=>String(Math.floor(h)%24).padStart(2,'0')+':'+String(Math.floor(h*60)%60).padStart(2,'0');
const safe=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const glyph=(cmd,label)=>'<button data-act="'+cmd+'" aria-label="'+label+'">'+icon(cmd)+'</button>';
export function handset(root,game,actions) {
  const cover=document.createElement('section');
  cover.hidden=true;cover.className='ps-screen ph-cover';
  cover.innerHTML=`<style>${handsetCSS}</style><div class="ph-case" role="dialog" aria-modal="true" aria-label="Neural link">
  <div class="ph-display">${wallpaper}
  <div class="ph-status"><span></span><svg viewBox="0 0 60 15" fill="currentColor">
  <path d="M0 13V9h3v4zM5 13V7h3v6zM10 13V4h3v9zM15 13V1h3v12zM57 5h2v5h-2z"/>
  <rect x="29" y="2" width="26" height="11" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.4"/><rect x="31" y="4" width="19" height="7" rx="1.5"/></svg></div>
  <div class="ph-screen"></div><button data-act="home" aria-label="Home" class="ph-homebar"></button></div>
  <div class="ph-key"><kbd>I</kbd> &nbsp; Close &nbsp; · &nbsp; <kbd>Esc</kbd> &nbsp; Back</div></div>`;
  root.append(cover);
  const screen=cover.querySelector('.ph-screen'),wall=cover.querySelector('.ph-land'),status=cover.querySelector('.ph-status span');
  const contacts=people.map((o,i)=>({...o,read:i>1,thread:[{text:o.note}],time:null}));
  let active='home',from='home',index=0;
  const unread=c=>c.read?'':'<i class="ph-unread"></i>';
  const avatar=c=>'<div class="ph-avatar" style="background:'+c.color+'">'+c.name[0]+'</div>';
  const time=()=>clock(game.time.hours);
  function addMessage(c,text,mine=false){
    c.thread.push({text,mine});c.thread=c.thread.slice(-14);
    c.time=time();c.read=!cover.hidden&&active==='chat'&&contacts[index]===c;
  }
  game.events.on('mission:start',job=>{
    if(job?.opening)addMessage(contacts[0],job.opening.split('/').at(-1).trim());
  });
  game.events.on('mission:complete',job=>{
    if(job?.title)addMessage(contacts[0],job.title+' is in the bag. Thank you, Inés.');
  });
  function contactRow(c,i,mode){
    const label=mode==='contacts'?c.role:c.thread.at(-1).text;
    return `<button class="${mode==='home'?'ph-preview':'ph-row'}" data-act="${mode==='contacts'?'contact':'chat'}" data-i="${i}">
      ${avatar(c)}<span class="ph-copy"><b>${mode==='contacts'?'':'<em>'+c.time+'</em>'}${c.name}${unread(c)}</b><small>${safe(label)}</small></span>
      ${mode==='contacts'?icon('next'):''}</button>`;
  }
  function place(i) {
    if(i===0){
      const job=game.gameplay?.missions,marker=job?.current?.target||job?.markers?.[0];
      if(marker&&Number.isFinite(marker.x))return {...marker,name:job.current?.title||marker.title||'Meet Alba'};
    }
    return game.city?.landmarks?.find(m=>m.id===contacts[i].place);
  }
  function draw(mode,focus=false){
    active=mode;
    const h=game.time.hours,home=mode==='home',c=contacts[index];
    contacts.forEach((o,i)=>{if(o.time===null)o.time=clock((24+h-[.04,.25,.82,2.08][i])%24)});
    wall.toggleAttribute('hidden',!home);screen.classList.toggle('ph-home',home);
    status.textContent=home?'NEURAL LINK':time();
    if(home){
      const weather=game.env?.weather||game.params.weather||'clear';
      const weatherIcon=['rain','storm'].includes(weather)?'rain':weather==='clear'?h>19||h<6?'moon':'sun':'cloud';
      const first=Math.max(0,contacts.findIndex(o=>!o.read));
      screen.innerHTML=`<div class="ph-time">${time()}</div><div class="ph-place">${icon(weatherIcon)} ${safe(district(game,player(game)))} &nbsp;·&nbsp; ${weather[0].toUpperCase()+weather.slice(1)}</div>
      ${contactRow(contacts[first],first,'home')}<div class="ph-dock">${apps.map(([cmd,title,color])=>'<button data-act="'+cmd+'" class="ph-tile" style="--paint:'+color+'">'+icon(cmd)+'<span>'+title+'</span></button>').join('')}</div>`;
    }else{
      const title=({messages:'Inbox',contacts:'Directory',chat:'Messages',contact:'Contact'})[mode];
      let body='';
      if(mode==='contacts'||mode==='messages'){
        body='<h1>'+(mode==='messages'?'Messages':'Contacts')+'</h1>'+contacts.map((o,i)=>contactRow(o,i,mode)).join('');
      }else{
        const target=place(index);
        const pin=target?'<button data-act="locate" class="ph-link">'+icon('pin')+safe(target.name)+'</button>':'';
        body='<div class="ph-person">'+avatar(c)+'<h1>'+c.name+'</h1><small>'+c.role+' &nbsp;·&nbsp; '+c.time+'</small></div>';
        if(mode==='contact')body+='<div class="ph-push"></div><button class="ph-link" data-act="chat">'+icon('messages')+'Message</button>'+pin;
        else{
          c.read=true;
          body+='<div class="ph-chat">'+c.thread.map(m=>'<div class="ph-bubble'+(m.mine?' ph-mine':'')+'">'+safe(m.text)+'</div>').join('')+'</div><div class="ph-push"></div>';
          if(!c.replied)body+='<button data-act="reply" class="ph-link">'+icon('messages')+c.reply+'</button>';
          body+=pin;
        }
      }
      screen.innerHTML='<div class="ph-top">'+glyph('back','Back')+'<strong>'+title+'</strong>'+glyph('close','Disconnect')+'</div>'+body;
      const chat=screen.querySelector('.ph-chat');
      if(chat)chat.scrollTop=chat.scrollHeight;
    }
    if(focus)screen.querySelector('button')?.focus({preventScroll:true});
  }
  function back(){
    if(active==='home')actions.close();
    else if(active==='chat')draw(from);
    else draw(active==='contact'?'contacts':'home');
  }
  function act(cmd,i){
    if(i!==undefined)index=Number(i);
    if(cmd==='close'||cmd==='home'&&active==='home'){actions.close();return}
    if(cmd==='camera'){actions.camera();return}
    if(cmd==='locate'||cmd==='map'){
      const target=cmd==='locate'?place(index):null;
      if(target)game.ui.setWaypoint(target.x,target.z);
      actions.map();return;
    }
    game.audio?.play('ui',{volume:.44});
    if(cmd==='back'){back();return}
    if(cmd==='reply'){
      const c=contacts[index];addMessage(c,c.reply,true);addMessage(c,c.answer);
      c.replied=true;draw('chat');return;
    }
    if(cmd==='chat')from=active;
    draw(cmd);
  }
  cover.onclick=e=>{
    if(e.target===cover){actions.close();return}
    const target=e.target.closest('button');
    if(target)act(target.dataset.act,target.dataset.i);
  };
  return {
    open(resume=false){cover.hidden=false;draw(resume?active:'home');cover.querySelector('.ph-case').animate([{translate:'0 18px',opacity:0},{translate:'0 0',opacity:1}],{duration:180})},
    close(){cover.hidden=true},
    get visible(){return !cover.hidden},
    key(e){
      const k=e.code;
      if(k==='Escape'||k==='Backspace')return back();
      if(k==='KeyI'||k==='KeyP')return actions.close();
      if(k==='KeyM')return actions.map();
      if(k==='F2')return actions.camera();
      const list=[...cover.querySelectorAll('button')],at=list.indexOf(document.activeElement);
      if(['ArrowUp','ArrowLeft','ArrowRight','ArrowDown','Tab'].includes(k)){
        const step=k==='ArrowLeft'||k==='ArrowUp'||e.shiftKey?-1:1;
        list[at<0?0:(at+step+list.length)%list.length]?.focus();
      }
      if(k==='Enter'||k==='Space')list[Math.max(0,at)]?.click();
    }
  };
}
