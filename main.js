const $=s=>document.querySelector(s)
const agenda=[
[['5 PM','Check-in & sponsor booths'],['6 PM','Team formation'],['7 PM','Dinner'],['8 PM','Opening ceremony'],['8:30 PM','CAD workshop'],['9:15 PM','Electronics workshop'],['10 PM','Build starts']],
[['All day','Build time & mentorship'],['8 AM','Breakfast'],['Daytime','Optional workshops'],['Noon','Lunch'],['6 PM','Dinner']],
[['8 AM','Breakfast'],['9 AM','3D printing cutoff'],['10 AM','Submissions due'],['11 AM','Demos & judging'],['1 PM','Lunch'],['2 PM','Awards'],['3 PM','Equipment return']]]
const days=[...document.querySelectorAll('#days button')]
days.forEach((button,i)=>button.onclick=()=>{
 days.forEach(b=>b.setAttribute('aria-pressed',b===button))
 $('#agenda').innerHTML=agenda[i].map(([time,title])=>'<div class="row"><span>'+time+'</span>'+title+'</div>').join('')
})
days[0].click()
let audio
;['C','D','E','F','G','A','B','C′'].forEach((key,i)=>{
 const b=document.createElement('button')
 b.textContent=key
 b.onclick=()=>{
  audio??=new AudioContext()
  audio.resume()
  const tone=audio.createOscillator(),vol=audio.createGain(),t=audio.currentTime
  tone.frequency.value=261.63*2**([0,2,4,5,7,9,11,12][i]/12)
  tone.type='triangle'
  tone.connect(vol).connect(audio.destination)
  vol.gain.setValueAtTime(0,t);vol.gain.linearRampToValueAtTime(.23,t+.015);vol.gain.exponentialRampToValueAtTime(.0001,t+.65)
  tone.start();tone.stop(t+.67)
  b.classList.add('active');setTimeout(()=>b.classList.remove('active'),220)
  $('#note').textContent=key+' / '+tone.frequency.value.toFixed(1)+' Hz'
 }
 $('#keys').append(b)
})

const svg=$('#drive'),tau=Math.PI*2,deg=180/Math.PI
const distance=Math.hypot(256,155),axis=Math.atan2(155,256)*deg
let ratio=2,theta=0,ax,ay,down=null,running=!matchMedia('(prefers-reduced-motion: reduce)').matches
function gear(n,r,hot,id){
 const repeat=(count,fn)=>Array.from({length:count},(_,i)=>fn(i*tau/count)).join('')
 const point=(a,d)=>[Math.cos(a)*d,Math.sin(a)*d].map(v=>v.toFixed(2)).join(',')
 const path='M'+repeat(n,a=>[[-.5,-7],[-.29,-7],[-.17,5],[-.13,6],[.13,6],[.17,5],[.29,-7]].map(([u,h])=>point(a+u*tau/n,r+h)).join(' ')+' ')+'Z'
 const holes=repeat(6,a=>{const w=.34,p=r*.46,q=r*.78
 return 'M'+point(a-w,p)+' L'+point(a-w,q)+' A'+q+' '+q+' 0 0 1 '+point(a+w,q)+' L'+point(a+w,p)+' A'+p+' '+p+' 0 0 0 '+point(a-w,p)+'Z'})
 const edge=hot?'#ffaf85':'#c9c8bf',shade=hot?'#822909':'#121313'
 const ring=(radius,stroke,width=1,fill='none')=>'<circle r="'+radius+'" stroke="'+stroke+'" stroke-width="'+width+'" fill="'+fill+'"/>'
 return '<g id="'+id+'"><path id="shape'+id+'" fill-rule="evenodd" d="'+path+holes+'"/>'+repeat(11,a=>'<use href="#shape'+id+'" y="'+(11-Math.round(a*11/tau))+'" fill="'+shade+'" stroke="'+(hot?'#ad3912':'#565654')+'" stroke-width=".55"/>')+
 '<use href="#shape'+id+'" fill="url(#'+(hot?'copper':'iron')+')" stroke="'+edge+'" stroke-width="1.3"/>'+
 ring(r*.88,shade,2)+ring(r*.86,edge,.75)+ring(r*.39,edge,1,'#181918')+ring(r*.35,'#737370')+
 repeat(6,a=>'<g transform="translate('+point(a,r*.3)+')">'+ring(r*.021,'#a7a69c',1,'#090909')+'</g>')+
 ring(r*.225,'#ff7145',2,'#232424')+'<polygon points="'+repeat(6,a=>point(a,r*.135)+' ')+'" fill="#0c0c0c" stroke="#aaa"/>'+
 '<path d="M0 '+(-r*.8)+'v'+(-r*.104)+'" stroke="'+(hot?'white':'#ff6538')+'" stroke-width="5"/></g>'
}
function assemble(){
 ax=465-256*(ratio+1)/3;ay=380-155*(ratio+1)/3
 $('#cogs').innerHTML=gear(16*ratio,distance*ratio/3,false,'aGear')+gear(16,distance/3,true,'bGear')
 paint()
}
function paint(){
 $('#aGear').setAttribute('transform','translate('+ax+' '+ay+') rotate('+(axis+theta)+')')
 $('#bGear').setAttribute('transform','translate(465 380) rotate('+(axis+180+180/16-theta*ratio)+')')
}
function sync(){
 schedule()
 $('#pause').textContent=running?'Ⅱ':'▶'
 $('#pause').setAttribute('aria-label',running?'Pause gears':'Play gears')
}
$('#pause').onclick=()=>{running=!running;sync()}
const motion=matchMedia('(prefers-reduced-motion: reduce)')
motion.onchange=()=>{if(motion.matches){running=false;sync()}}
for(const surface of [svg,$('#mirror')]){
const xy=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(surface.getScreenCTM().inverse())
surface.onpointerdown=e=>{
 if(down)return
 const p=xy(e),second=Math.hypot(p.x-465,p.y-380)<110
 const angle=p=>Math.atan2(p.y-(second?380:ay),p.x-(second?465:ax))*deg
 down={angle,last:angle(p),factor:second?-1/ratio:1,id:e.pointerId}
 surface.setPointerCapture(e.pointerId)
}
surface.onpointermove=e=>{
 if(!down||e.pointerId!==down.id)return
 const a=down.angle(xy(e))
 theta+=((a-down.last+540)%360-180)*down.factor;down.last=a;paint()
}
surface.onlostpointercapture=()=>down=null
}
svg.setAttribute('tabindex',0)
svg.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();theta+=e.key==='ArrowRight'?10:-10;paint()}}
let last=0,visible=false,scrollPos=0,raf=0
function schedule(){
 cancelAnimationFrame(raf)
 last=0
 scrollPos=scrollY
 if(visible&&running)raf=requestAnimationFrame(frame)
}
function frame(t){
 const dt=last?Math.min(50,t-last):0
 last=t
 const travel=(scrollY-scrollPos)*(1-Math.exp(-dt/80))
 scrollPos+=travel
 if(down||motion.matches)scrollPos=scrollY
 if(!down){
  theta+=dt*.004+(motion.matches?0:travel*.085)
  paint()
 }
 raf=requestAnimationFrame(frame)
}
new IntersectionObserver(([entry])=>{
 visible=entry.isIntersecting
 schedule()
}).observe($('.hero'))
assemble();sync()
