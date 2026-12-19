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

const svg=$('#drive'), deg=180/Math.PI
const ax=209, ay=225, axis=Math.atan2(155,256)*deg
// The small gear turns twice as far, starting half a tooth out of phase.
const ratio=2, pinionPhase=axis+180+360/24
const wheel=$('#aGear'), pinion=$('#bGear')
let theta=0, down=null, running=!matchMedia('(prefers-reduced-motion: reduce)').matches
function paint(){
 wheel.setAttribute('transform','translate('+ax+' '+ay+') rotate('+(axis+theta)+')')
 pinion.setAttribute('transform','translate(465 380) rotate('+(pinionPhase-theta*ratio)+')')
}
function sync(){
 schedule()
 $('#pause').textContent=running?'Ⅱ':'▶'
 $('#pause').setAttribute('aria-label',running?'Pause gears':'Play gears')
}
$('#pause').onclick=()=>{running=!running;sync()}
const motion=matchMedia('(prefers-reduced-motion: reduce)')
motion.onchange=()=>{if(motion.matches){running=false;sync()}}
{
const surface=svg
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
svg.onkeydown=e=>{if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();theta+=e.key==='ArrowRight'?-10:10;paint()}}
let last=0,visible=false,scrollPos=0,raf=0,opening=true
function schedule(){
 cancelAnimationFrame(raf)
 last=0
 scrollPos=scrollY
 if(visible&&running&&!opening)raf=requestAnimationFrame(frame)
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
paint();sync()

const cover=$('.vault')

const controller = new AbortController();
const { signal } = controller;
function dismiss() {
  if (signal.aborted) return;
  controller.abort();
  cover.hidden = true;
  opening = false;
  schedule();
}
if (window.scrollY || location.hash || getComputedStyle(cover).display === "none" ||
    getComputedStyle(cover).visibility === "hidden") {
  dismiss();
} else {
  for (const event of ["scroll", "wheel", "pointerdown", "keydown"]) {
    window.addEventListener(event, dismiss, { passive: true, signal });
  }
  cover.addEventListener("animationend", event => {
    if (event.target === cover && !event.pseudoElement) dismiss();
  }, { signal });
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", dismiss, { signal });
  const layers = Array.from(cover.querySelectorAll("img"));
  Promise.all(layers.map(layer => layer.decode())).then(() => {
    if (!signal.aborted) cover.dataset.ready = "";
  }, dismiss);
}

// Track the light within the stationary link, independent of the scaling logo.

for (const link of document.querySelectorAll(".brand-link")) {
  link.addEventListener("pointermove", event => {
    if (motion.matches || event.pointerType === "touch") return;
    link.style.setProperty("--light-x", event.offsetX + "px");
    link.style.setProperty("--light-y", event.offsetY + "px");
  });
}
