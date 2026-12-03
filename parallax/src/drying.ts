import './drying.css'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { createWetPrint, createRunoff, projection } from './wet-print'
import { bindPostcardFlight, enablePostcard, finishPostcardFlight } from './postcard'

const journey = document.querySelector<HTMLElement>('.journey')!
const stage = document.querySelector<HTMLElement>('.darkroom')!
const scene = document.querySelector<HTMLElement>('.room')!
const anchors = Array.from(document.querySelectorAll<HTMLElement>('.corner'))
const sheet = document.querySelector<HTMLElement>('.loose-sheet')!
const wall = document.querySelector<HTMLElement>('.dry-wall')!
const jaw = document.querySelector<HTMLElement>('.clip-jaw')!
const copy = document.querySelector<HTMLElement>('.hung-copy')!
const reserve = copy.querySelector<HTMLAnchorElement>('a')!
const phase = document.querySelector<HTMLElement>('#phase')!
const booking = document.querySelector<HTMLElement>('#booking')!
const consoleBar = stage.querySelector<HTMLElement>('.console')!
const drawer = document.querySelector<HTMLElement>('#object-drawer')!
const lift = document.querySelector<HTMLButtonElement>('#lift')!
const steps = Array.from(document.querySelectorAll<HTMLElement>('.process-steps li'))
const reduced = matchMedia('(prefers-reduced-motion:reduce)')
const paper=createWetPrint(sheet)
const runoff=createRunoff(scene)
let unlocked = false, raf = 0
let smooth:Lenis|null=null
let catchTime:number|null=null, attached=false, heldTilt=2.4
let catchVelocity=0, firstCatchAt=0
let seatedAt:number|null=null, jawOpening=0, lastJawFrame=0
let activeStep=0
let editTravel=0, editing=false
let flight:{start:number, from:number, to:0|1}|null=null
const mix = (a:number,b:number,t:number) => a+(b-a)*t
function ease(t:number) {
  t=Math.max(0,Math.min(1,t))
  return t*t*(3-2*t)
}
function range() {return journey.offsetHeight-stage.offsetHeight}
function setEditing(value:boolean) {
  editing=value
  stage.toggleAttribute('data-editing',value)
  document.documentElement.classList.toggle('postcard-open',value)
  consoleBar.inert=booking.inert=value
  if(value) smooth?.stop()
  else smooth?.start()
}
bindPostcardFlight(toDesk=>{
  if(!attached) return
  if(!editing) setEditing(true)
  flight={start:performance.now(),from:editTravel,to:toDesk?1:0}
  requestRender()
})
function showStep(index:number) {
  if(index===activeStep) return
  steps[activeStep].removeAttribute('aria-current')
  steps[index].setAttribute('aria-current','step')
  activeStep=index
  if(index>0) phase.textContent=index===2?'건조 중':'인화 완료'
}
// Both catches pivot about the upper edge. On return the jaws give the free
// edge a small impulse, starting from the angle already on screen.
function hangingTilt(now:number) {
  if(catchTime===null) return 0
  const t=(now-catchTime)/1000
  return Math.exp(-2.6*t)*(heldTilt*Math.cos(7.4*t)+(2.6*heldTilt+catchVelocity)/7.4*Math.sin(7.4*t))
}
function render(now=performance.now()) {
  raf=0
  if(!unlocked) return
  const box=scene.getBoundingClientRect(), w=box.width, h=box.height
  const p=Math.max(0,Math.min(1,-journey.getBoundingClientRect().top/Math.max(1,range())))
  const mobile=matchMedia('(max-width:760px)').matches
  const starts=anchors.map(anchor=>anchor.getBoundingClientRect())
  const viewport=window.visualViewport
  const vw=viewport?.width??document.documentElement.clientWidth, vh=viewport?.height??innerHeight
  const centerX=(viewport?.offsetLeft??0)+vw/2-box.x
  const centerY=(viewport?.offsetTop??0)+vh/2-box.y
  // Both wall layers use the same coordinate system so the foreground lip grasps the sheet.
  const scale=Math.max(w/840,h/560)
  const wallX=Math.max(w-840*scale,Math.min(0,w*(mobile?.50:.665)-556*scale))
  const wallY=Math.max(h-560*scale,Math.min(0,h*(mobile?.19:.26)-172*scale))
  scene.style.setProperty('--wall-size',840*scale+'px '+560*scale+'px')
  scene.style.setProperty('--wall-pos',wallX+'px '+wallY+'px')
  const clipX=wallX+556*scale, clipY=wallY+172*scale
  const gallery=ease((p-.20)/.52)
  const rise=reduced.matches?0:(1-gallery)*h*.15
  wall.style.transform='translateY('+(-rise)+'px)'
  wall.style.opacity=String(gallery)
  scene.style.setProperty('--clip-left',(wallX+528*scale)+'px')
  scene.style.setProperty('--clip-top',(wallY+145*scale)+'px')
  scene.style.setProperty('--clip-scale',String(scale))
  scene.style.setProperty('--clip-rise',-rise+'px')
  jaw.style.opacity=String(gallery)
  const taking=p>.0001
  stage.toggleAttribute('data-lifting',taking)
  lift.tabIndex=taking?-1:0
  // Seat the paper against the rear lip first. The front jaw closes on its own
  // clock even when the user stops scrolling at the point of contact.
  const travel=Math.min(1,p/.82)
  if(travel<1) seatedAt=null
  else if(seatedAt===null) seatedAt=now
  const seatedMs=seatedAt===null?0:now-seatedAt
  const close=seatedAt===null?0:ease((seatedMs-85)/135)
  const targetOpening=reduced.matches?0:ease((p-.48)/.16)*(1-close)
  const dt=Math.min(100,Math.max(0,now-lastJawFrame))
  lastJawFrame=now
  jawOpening=reduced.matches?0:mix(jawOpening,targetOpening,-Math.expm1(-dt/32))
  if(Math.abs(jawOpening-targetOpening)<.001) jawOpening=targetOpening
  const isHung=seatedAt!==null && (reduced.matches || (close===1 && jawOpening<.05))
  if(reduced.matches || (catchTime!==null && now-catchTime>=2450)) catchTime=null
  if(isHung!==attached) {
    if(isHung) {
      firstCatchAt=now
      catchTime=reduced.matches?null:now
      catchVelocity=0
    }
    else {heldTilt=hangingTilt(now);catchTime=null}
    drawer.hidden=!isHung
    attached=isHung
    if(!isHung && editing) {
      flight=null
      editTravel=0
      setEditing(false)
    }
    enablePostcard(isHung)
  }
  if(flight) {
    const elapsed=reduced.matches?1:Math.max(0,(now-flight.start)/980)
    const distance=Math.min(Math.abs(flight.to-flight.from),elapsed)
    editTravel=flight.from+Math.sign(flight.to-flight.from)*distance
    if(distance>=Math.abs(flight.to-flight.from)) {
      const atDesk=flight.to===1
      flight=null
      if(!atDesk) {
        heldTilt=hangingTilt(now)
        catchVelocity=-16
        catchTime=reduced.matches?null:now
        setEditing(false)
      }
      finishPostcardFlight(atDesk)
    }
  }
  // Open before the paper slides past the lip, then let the empty clip close.
  // The same path runs backwards to seat the print before the jaws meet.
  const release=.72*ease(editTravel/.12)*(1-ease((editTravel-.28)/.17))
  const opening=Math.max(jawOpening,release)
  scene.style.setProperty('--jaw-open',String(opening))
  jaw.style.setProperty('--jaw-angle',opening*52+'deg')
  jaw.style.setProperty('--jaw-light',String(1+.13*opening))
  const toCenter=ease((editTravel-.24)/.76)
  sheet.toggleAttribute('data-free',editTravel>.32)
  sheet.style.setProperty('--turn',180*ease((editTravel-.27)/.67)+'deg')
  scene.style.setProperty('--desk-shade',String(toCenter*.45))
  if(p<.60) heldTilt=2.4
  const carry=mix(2.4,heldTilt,ease((p-.60)/.22))*ease((p-.2)/.42)
  const sway=reduced.matches?0:isHung?hangingTilt(now):carry
  // Use the sway clock so the link finishes appearing during the last oscillation.
  const reveal=!isHung?0:catchTime===null?1:ease((now-firstCatchAt-1250)/800)
  reserve.style.opacity=String(reveal)
  reserve.inert=reveal<.5
  sheet.setAttribute('aria-hidden',String(!isHung))
  copy.inert=!isHung || editing
  stage.toggleAttribute('data-hung',isHung)
  showStep(isHung?2:1)
  const printWidth=Math.min(w*(mobile?.77:.46),h*(mobile?.80:.91),690)
  const relative=[[0,0],[1,0],[1,1],[0,1]]
  const progress=ease(travel)
  const pickup=(1-progress)*rise*.82*ease(p/.20)
  const clearance=reduced.matches?0:18*scale*ease((p-.18)/.34)*(1-ease((p-.62)/.20))
  const angle=(-1.5+sway)*Math.PI/180
  const deskWidth=Math.min(720,Math.max(500,printWidth*1.10),vw*.88,Math.max(120,vh-126)*1.5)
  if(editing) sheet.style.setProperty('--desk-scale',String(deskWidth/300))
  const slip=24*scale*ease((editTravel-.09)/.23)
  const corners=starts.map((start,i)=>{
    const [u,v]=relative[i]
    const ix=(u-.5)*printWidth, iy=v*printWidth*2/3
    const endX=clipX+ix*Math.cos(angle)-iy*Math.sin(angle)
    const endY=clipY+ix*Math.sin(angle)+iy*Math.cos(angle)
    // Move into the jaws from below while the drying wall comes into view.
    // Only the loose bottom edge trails; the gripped edge never arcs past the jaws.
    const arc=reduced.matches?0:Math.sin(progress*Math.PI)
    const x=mix(start.x-box.x,endX,progress)-arc*w*.024
    const y=mix(start.y-box.y,endY-rise,progress)-pickup+clearance+arc*h*v*.035+slip
    return {x:mix(x,centerX+(u-.5)*deskWidth,toCenter),
      y:mix(y,centerY+(v-.5)*deskWidth*2/3,toCenter)}
  })
  const matrix=projection(corners,300,200)
  // Lay out the settled editor at its actual size so the compositor doesn't
  // enlarge a 300px raster of the memo, stamp and controls.
  const atDesk=editing && editTravel===1
  sheet.toggleAttribute('data-at-desk',atDesk)
  sheet.style.transform=atDesk
    ? `translate(${centerX-deskWidth/2}px,${centerY-deskWidth/3}px)`
    : matrix.toString()
  const bend=reduced.matches?0:ease(p/.22)*(1-ease((p-.28)/.52))
  paper.bend(bend)
  let dripping=false
  if(reduced.matches) runoff.clear()
  else dripping=runoff.update(p,now,u=>paper.lowerEdge(u,bend,matrix),
    u=>mix(starts[3].y,starts[2].y,u)-box.y+5,Math.min(1.35,Math.max(.86,printWidth/480)))
  scene.style.setProperty('--dry',String(ease((p-.18)/.64)))
  scene.style.setProperty('--caption',String(ease((p-.72)/.10)*(1-toCenter)))
  scene.style.setProperty('--shade',String(1-ease(p/.28)))
  if(!reserve.inert && document.activeElement===lift) reserve.focus({preventScroll:true})
  if(flight || dripping || catchTime!==null || jawOpening!==targetOpening || (seatedAt!==null && !isHung)) requestRender()
}
function requestRender(){if(unlocked && !raf) raf=requestAnimationFrame(render)}
function configureScroll() {
  smooth?.destroy()
  smooth=null
  if(unlocked && !reduced.matches) {
    smooth=new Lenis({autoRaf:true,lerp:.115,wheelMultiplier:.9,syncTouch:false})
    if(editing) smooth.stop()
    smooth.on('scroll',()=>{
      cancelAnimationFrame(raf)
      render(performance.now())
    })
  }
}
function goTo(top:number,duration:number) {
  if(smooth) smooth.scrollTo(top,{duration,easing:ease})
  else scrollTo({top,behavior:'instant'})
}
addEventListener('scroll',()=>{if(!smooth) requestRender()},{passive:true})
new ResizeObserver(requestRender).observe(scene)
window.visualViewport?.addEventListener('resize',()=>{if(editing) requestRender()})
window.visualViewport?.addEventListener('scroll',()=>{if(editing) requestRender()})
reduced.addEventListener('change',()=>{configureScroll();requestRender()})
lift.addEventListener('click',()=>{
  const top=scrollY+journey.getBoundingClientRect().top+range()
  goTo(top,1.6)
})
reserve.addEventListener('click',event=>{
  event.preventDefault()
  booking.querySelector<HTMLElement>('h2')!.focus({preventScroll:true})
  goTo(scrollY+booking.getBoundingClientRect().top,.85)
})
export function setDeveloped(ready:boolean) {
  if(ready===unlocked) return
  unlocked=ready
  journey.classList.toggle('ready',ready)
  booking.hidden=!ready
  lift.hidden=!ready
  configureScroll()
  if(ready) render()
  else {
    cancelAnimationFrame(raf)
    raf=0
    catchTime=null
    seatedAt=null
    jawOpening=lastJawFrame=0
    drawer.hidden=true
    attached=false
    flight=null
    editTravel=0
    if(editing) setEditing(false)
    sheet.style.removeProperty('--turn')
    sheet.removeAttribute('data-free')
    sheet.removeAttribute('data-at-desk')
    heldTilt=2.4
    runoff.clear()
    paper.bend(0)
    stage.removeAttribute('data-lifting')
    stage.removeAttribute('data-hung')
    copy.inert=true
    reserve.inert=true
    reserve.style.removeProperty('opacity')
    sheet.setAttribute('aria-hidden','true')
    for(const property of ['--dry','--caption','--shade']) scene.style.removeProperty(property)
    wall.style.opacity=jaw.style.opacity='0'
    showStep(0)
    scrollTo({top:0,behavior:'instant'})
  }
}
