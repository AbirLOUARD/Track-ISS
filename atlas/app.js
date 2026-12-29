'use strict';
const $=id=>document.getElementById(id), D=Math.PI/180, clamp=(v,a,b)=>Math.min(b,Math.max(a,v)), wrap=x=>((x+180)%360+360)%360-180;
const rows=OEM.rows, first=rows[0][0],last=rows.at(-1)[0],utc=t=>new Date(t).toISOString().slice(0,19).replace('T',' ')+' UTC';
const coords=(p,l)=>Math.abs(p).toFixed(2)+'°'+(p<0?'S':'N')+'  '+Math.abs(l).toFixed(2)+'°'+(l<0?'W':'E');
function state(t){
 if(t<first||t>last)throw RangeError('Outside NASA coverage');
 let a=0,b=rows.length-1;
 while(b-a>1){const m=(a+b)>>1;if(rows[m][0]<=t)a=m;else b=m}
 const u=rows[a],v=rows[b],h=(v[0]-u[0])/1000,s=(t-u[0])/1000/h;
 // Cubic Hermite interpolation of EME2000 positions and their derivatives.
 const pos=[],vel=[];
 for(let k=1;k<=3;k++){
  const q=v[k]-u[k],A=h*(u[k+3]+v[k+3])-2*q,B=q-h*u[k+3]-A;
  pos.push(u[k]+s*(h*u[k+3]+s*(B+s*A)));
  vel.push(u[k+3]+s*(2*B+3*A*s)/h);
 }
 const at=Astronomy.MakeTime(new Date(t));
 const {x,y,z}=Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(at),new Astronomy.Vector(...pos,at));
 const lon=wrap(Math.atan2(y,x)/D-Astronomy.SiderealTime(at)*15),r=Math.hypot(x,y);
 let p=Math.atan2(z,r),n;
 for(let i=0;i<5;i++){n=6378.137/Math.sqrt(1-.00669437999*Math.sin(p)**2);p=Math.atan2(z+.00669437999*n*Math.sin(p),r)}
 return {lat:p/D,lon,alt:r/Math.cos(p)-n,speed:Math.hypot(...vel)*3600};
}
const stage=$('stage'),world=$('world'),ctx=$('overlay').getContext('2d'),tex=new Image();
const initialZoom=.64;
let W,H,R,zoom=initialZoom,follow=false,spin=true,drag=null,vx=0,vy=0,idle=0,ready=false,gl,scene,camera,earth,sprite;
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
spin=!reduce;
$('spin').onclick=()=>{spin=!spin;$('spin').setAttribute('aria-pressed',spin);if(spin){follow=false;controls();idle=0}};
$('spin').setAttribute('aria-pressed',spin);
const covered=()=>Date.now()>=first&&Date.now()<=last;
let t=covered()?Date.now():(first+last)/2,base,current=state(t),lat=current.lat,lon=current.lon,playing=covered(),rate=1,live=playing;
function windowTime(){
 base=clamp(t-2700000,first,last-5400000);
 $('start').textContent=utc(base).slice(11,16);$('end').textContent=utc(base+5400000).slice(11,16);
}
windowTime();
function controls(){
 for(const [id,on] of Object.entries({globe:true,follow,explore:!follow}))$(id).setAttribute('aria-pressed',on);
 $('play').textContent=playing?'II':'▷';$('play').setAttribute('aria-label',playing?'Pause':'Play');
 $('rate').textContent=rate+'×';$('now').textContent=covered()?'Now':'Reset';
 $('source').textContent='NASA OEM · '+(live?'Estimated now':covered()?'Replay':'Archive')+' +';
}
$('valid').textContent='Issued '+utc(OEM.issued)+'. Coverage '+utc(first)+' — '+utc(last)+'.';
$('notes').onclick=$('source').onclick=()=>$('details').showModal();
$('play').onclick=()=>{if(!playing&&t>=last)t=base;playing=!playing;live=false;controls()};
$('rate').onclick=()=>{rate=({1:10,10:60,60:300,300:1})[rate];live=false;playing=true;controls()};
$('slider').oninput=e=>{t=base+1000*Number(e.target.value);playing=live=false;current=state(t);center();controls()};
$('now').onclick=()=>{live=covered();playing=true;rate=1;t=live?Date.now():(first+last)/2;current=state(t);windowTime();center();controls()};
function center(){lat=current.lat;lon=current.lon;vx=vy=0;idle=performance.now()+5000}
$('home').onclick=()=>{zoom=initialZoom;center()};
$('follow').onclick=()=>{follow=true;center();controls()};
$('explore').onclick=()=>{follow=false;idle=0;controls()};
$('globe').onclick=()=>{$('top').scrollIntoView({block:'start'});zoom=initialZoom;center()};
// Use the same aperture for WebGL, the 2D overlay and pointer coordinates.
function radius(){return Math.min(W,H)*.473}
function resize(){
 W=stage.clientWidth;H=stage.clientHeight;
 stage.style.setProperty('--radius',radius()+'px');
 stage.style.setProperty('--dial',Math.min(W,H)+'px');
 const d=Math.min(2,devicePixelRatio);
 ctx.canvas.width=W*d;ctx.canvas.height=H*d;ctx.setTransform(d,0,0,d,0,0);
 if(gl){gl.setSize(W,H,false);Object.assign(camera,{left:-W/2,right:W/2,top:H/2,bottom:-H/2});camera.updateProjectionMatrix()}
}
new ResizeObserver(resize).observe(stage);
let flat,pixels,disc=document.createElement('canvas'),dc=disc.getContext('2d');
tex.onload=()=>{
 const T=THREE;
 try{
  gl=new T.WebGLRenderer({canvas:world,alpha:true,antialias:true});gl.setPixelRatio(Math.min(devicePixelRatio,2));
  scene=new T.Scene();camera=new T.OrthographicCamera(-1,1,1,-1,1,20000);camera.position.z=10000;
  const texture=new T.Texture(tex);texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;
  earth=new T.Mesh(new T.SphereGeometry(1,160,96),new T.MeshBasicMaterial({map:texture}));scene.add(earth);
  sprite=new T.Group();scene.add(sprite);
  function box(x,y,z,w,h,d,color){const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshLambertMaterial({color}));mesh.position.set(x,y,z);sprite.add(mesh)}
  box(0,0,0,46,2,2,0xffffff);box(0,0,1,7,16,6,0xfff3dc);
  for(const x of [-19,-12,12,19])for(const y of [-7,7]){
   box(x,y,0,6,12,1,0x152b44);for(let j=-4;j<=4;j+=4)box(x,y+j,1,6,.45,.4,0xffba65)}
  sprite.rotation.z=.38;scene.add(new T.AmbientLight(0xffffff,1.65));
  const light=new T.DirectionalLight(0xffffff,2.4);light.position.set(0,5,10);scene.add(light);
 }catch(e){
  gl=null;world.hidden=true;disc.width=2048;disc.height=1024;dc.drawImage(tex,0,0,2048,1024);pixels=dc.getImageData(0,0,2048,1024).data;
 }
 ready=true;resize();
};
tex.src=globeURL;
function project(p){
 const l=(p.lon-lon)*D,b=p.lat*D,z=Math.cos(l)*Math.cos(b),s=Math.sin(b);
 return [W/2+R*Math.sin(l)*Math.cos(b),H/2-R*(s*Math.cos(lat*D)-z*Math.sin(lat*D)),s*Math.sin(lat*D)+z*Math.cos(lat*D)];
}
function inverse(x,y){
 if(Math.hypot(x-W/2,y-H/2)>radius())return null;
 x=(x-W/2)/R;y=(H/2-y)/R;
 const z=Math.sqrt(1-x*x-y*y);if(isNaN(z))return null;
 return [Math.asin(y*Math.cos(lat*D)+z*Math.sin(lat*D))/D,wrap(lon+Math.atan2(x,z*Math.cos(lat*D)-y*Math.sin(lat*D))/D)];
}
// Software orthographic projection for browsers with WebGL disabled.
let cache='';
function fallback(){
 const key=[lat,lon,R,W,H].join();
 if(key!==cache){
  cache=key;const f=Math.min(1,620/W,620/H),w=disc.width=W*f|0,h=disc.height=H*f|0,buf=dc.createImageData(w,h),d=buf.data;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const p=inverse(x/f,y/f);if(!p)continue;
   const j=((Math.min(1023,(90-p[0])*1024/180|0))*2048+((p[1]+180)*2048/360|0))*4,i=(y*w+x)*4;
   d[i]=pixels[j];d[i+1]=pixels[j+1];d[i+2]=pixels[j+2];d[i+3]=255;
  }dc.putImageData(buf,0,0)
 }ctx.drawImage(disc,0,0,W,H);
}
let track=[],sample=-Infinity;
function draw(){
 R=radius()*zoom;
 ctx.clearRect(0,0,W,H);
 const [sx,sy,visible]=project(current);
 if(gl){
  earth.scale.setScalar(R);earth.rotation.set(lat*D,-Math.PI/2-lon*D,0,'XYZ');
  sprite.visible=visible>0;sprite.position.set(sx-W/2,H/2-sy,R+48);sprite.rotation.x=.42*Math.sin(t/2500);gl.render(scene,camera);
 }else fallback();
 if(Math.abs(t-sample)>5000){sample=t;track=[];for(let s=-2700;s<=2700;s+=15){let time=t+s*1000;if(time>=first&&time<=last)track.push([time,state(time)])}}
 ctx.save();ctx.lineJoin='round';
 for(let future of [false,true]){
  const points=track.filter(([time])=>future?time>t:time<t).map(v=>v[1]);
  if(!future)points.reverse();points.unshift(current);ctx.beginPath();let prev;
  for(let p of points){let [x,y,z]=project(p);if(z<=0){prev=null;continue}
   if(prev==null||Math.abs(prev-x)>W/2)ctx.moveTo(x,y);else ctx.lineTo(x,y);prev=x}
  ctx.setLineDash(future?[7,5]:[]);ctx.lineWidth=4;ctx.strokeStyle='#fff7dcba';ctx.stroke();ctx.strokeStyle='#ed4810';ctx.lineWidth=2.2;ctx.stroke()
 }
 ctx.restore();
 if(visible>0){
  ctx.beginPath();ctx.arc(sx,sy,!gl?6:24,0,Math.PI*2);ctx.strokeStyle='#fff8e7';ctx.lineWidth=2;
  if(!gl){ctx.fillStyle='#ed4810';ctx.fill()}ctx.stroke();
  ctx.font='bold 12px Arial';const x=clamp(sx-16,0,W-33),y=sy<50?sy+28:sy-46;ctx.fillStyle='#c63d13';ctx.fillRect(x,y,33,18);ctx.fillStyle='white';ctx.fillText('ISS',x+7,y+13)
 }
}
let before=0;
function tick(ms){
 requestAnimationFrame(tick);if(ms-before<(gl?32:65))return;
 const dt=Math.min(1,(ms-before)/1000);before=ms;
 if(playing){
  t=live?Date.now():t+dt*1000*rate;
  if(t<first){t=first;playing=live=false;controls()}
  if(t>=last){t=last;playing=live=false;controls()}
  if(t<base||t>base+5400000)windowTime()
 }
 current=state(t);
 if(follow)center();
 else if(!drag){
  lon=wrap(lon+vx);lat=clamp(lat+vy,-89,89);vx*=.9;vy*=.9;
  if(ms>idle&&spin)lon=wrap(lon+dt*1.6)
 }
 $('stamp').textContent=utc(t);$('slider').value=(t-base)/1000;
 $('alt').textContent=current.alt.toFixed(1)+' km';$('speed').textContent=Math.round(current.speed).toLocaleString('en-US')+' km/h';$('coords').textContent=coords(current.lat,current.lon);
 if(ready)draw();
}
function magnify(f){zoom=clamp(zoom*f,.55,4);idle=performance.now()+6000}
$('plus').onclick=()=>magnify(1.2);$('minus').onclick=()=>magnify(1/1.2);
stage.onwheel=e=>{e.preventDefault();magnify(Math.exp(-clamp(e.deltaY,-150,150)*.002))};
stage.onpointerdown=e=>{
 if(e.target!==stage)return;
 stage.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,moved:false};vx=vy=0;$('tip').hidden=true
};
stage.onpointermove=e=>{
 const b=stage.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
 if(drag){
  let dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<3)return;
  drag={x:e.clientX,y:e.clientY,moved:true};if(follow){follow=false;controls()}
  vx=-dx/R/D;vy=dy/R/D;lat=clamp(lat+vy,-89,89);lon=wrap(lon+vx);idle=performance.now()+7000;
 }else if(e.pointerType==='mouse'){
  const p=inverse(x,y),tip=$('tip');tip.hidden=!p;if(p){tip.textContent=coords(...p);tip.style.left=clamp(x+14,0,W-158)+'px';tip.style.top=Math.max(0,y-32)+'px'}
 }
};
stage.onpointerleave=()=>$('tip').hidden=true;
stage.onpointercancel=()=>drag=null;
stage.onpointerup=e=>{
 if(!drag)return;
 let [x,y,z]=project(current),b=stage.getBoundingClientRect();
 if(!drag.moved&&z>0&&Math.hypot(x+b.left-e.clientX,y+b.top-e.clientY)<33)center();
 drag=null;vx*=.36;vy*=.36;
};
stage.onkeydown=e=>{
 if(e.key==='+'||e.key==='=')magnify(1.2);
 if(e.key==='-')magnify(1/1.2);
 if(e.key.startsWith('Arrow')){e.preventDefault();follow=false;controls();idle=performance.now()+6000;
 lon=wrap(lon+(e.key==='ArrowRight'?6:e.key==='ArrowLeft'?-6:0));lat=clamp(lat+(e.key==='ArrowUp'?6:e.key==='ArrowDown'?-6:0),-89,89)}
};
controls();resize();center();requestAnimationFrame(tick);
const crew=CREW_DATA.crew;
const esc=value=>String(value??'—').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const launchDate=value=>value?new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(value+'T00:00:00Z')):'—';
const daysSince=value=>value?Math.max(0,Math.floor((Date.now()-Date.parse(value+'T00:00:00Z'))/86400000)):'—';
$('crew-hint').textContent='Expedition '+CREW_DATA.expedition+'　 /　 NASA roster refreshed '+utc(Date.parse(CREW_DATA.updated))+'　 ·　 Select a badge to turn it over';
$('crew-source').href=CREW_DATA.source;
let page=0;
function registry(){
 const n=Math.min(crew.length,innerWidth<=720?2:innerWidth<=950?3:4);
 page=clamp(page,0,crew.length-n);
 $('count').textContent=(page+1)+' – '+(page+n)+'  /  '+crew.length;
 $('prev').disabled=$('next').disabled=crew.length<=n;
 $('cards').innerHTML=crew.slice(page,page+n).map((c,j)=>{
  const i=page+j,{name,agency,country,scale,hue,shift,role,flight,launch,bio,portrait}=c;
  const link=bio||CREW_DATA.source;
  const title='<b style="font-size:'+Math.min(6.5,85/name.length)+'cqw">'+esc(name)+'</b>';
  const photo=portrait?'<span class="portrait"><img alt="" src="'+esc(portrait)+'"></span>':
    '<span class="portrait" style="background:#211f1c"><span style="position:absolute;left:15%;top:34%;width:55%;color:#ebd3b4;font:700 3.4cqw Orbitron;text-align:center">PORTRAIT UNAVAILABLE</span></span>';
  return `<article class="slot" style="--hue:${hue}deg;--scale:${scale};--shift:${shift}%"><button class="card" aria-label="Turn badge · ${esc(name)}, ${esc(role)}" aria-pressed="false">
  <span class="face"><span class="metal"></span>${photo}<span class="label">${title}<small>${esc(role)}</small></span><span class="serial">ISS / ${String(i+1).padStart(2,'0')}　·　TRACK·ISS</span></span>
  <span class="face back"><span class="metal"></span><span class="record">${title}${[['Agency',agency],['Country',country],['Launch',launchDate(launch)],['Flight',flight]].map(([k,v])=>'<span>'+k+'<strong>'+esc(v)+'</strong></span>').join('')}<span>Days since launch<strong data-launch="${esc(launch||'')}">${daysSince(launch)}</strong></span></span><span class="serial">EXP. ${CREW_DATA.expedition}　·　TRACK·ISS</span></span></button>
  <a class="bio" href="${esc(link)}" target="_blank" rel="noopener">${bio?'Biography':'Expedition'}</a></article>`
 }).join('');
 document.querySelectorAll('.card').forEach(el=>el.onclick=()=>{const back=el.classList.toggle('flip');el.setAttribute('aria-pressed',back);el.setAttribute('aria-label',back?el.querySelector('.record').innerText:el.querySelector('.label').innerText)});
}
$('prev').onclick=()=>{page=page?page-1:crew.length;registry()};
$('next').onclick=()=>{page=page+$('cards').childElementCount>=crew.length?0:page+1;registry()};
addEventListener('resize',registry);registry();
setInterval(()=>document.querySelectorAll('[data-launch]').forEach(el=>{el.textContent=daysSince(el.dataset.launch)}),60000);
$('cards').addEventListener('dblclick',event=>{
 const card=event.target.closest('.card');
 if(card)card.parentElement.querySelector('.bio').click()
});