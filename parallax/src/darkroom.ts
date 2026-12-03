import './darkroom.css'
import { createSurface, DeveloperBath } from './bath'
import { setDeveloped, showStep } from './drying'
import { setMeterProgress } from './progress'
import { bindPhotoPicker, crossingPrint, type PrintPhoto } from './photos'
import { resetPostcard, showPhoto } from './postcard'
import { landingCorner, lowerSheet } from './landing'
import { bindProof } from './proof'
import './booking'

const room = document.querySelector<HTMLElement>('.darkroom')!
const bench = document.querySelector<HTMLElement>('.bench')!
const worktop = document.querySelector<HTMLElement>('.worktop')!
const tray = document.querySelector<HTMLElement>('.tray')!
const grip = document.querySelector<HTMLButtonElement>('#grip')!
const canvas = document.querySelector<HTMLCanvasElement>('#liquid')!
const exchangeSheet = tray.querySelector<HTMLCanvasElement>('.exchange-sheet')!
const reset = document.querySelector<HTMLButtonElement>('#reset')!
const status = document.querySelector<HTMLElement>('#phase')!
const gentleMotion = matchMedia('(prefers-reduced-motion: reduce)')
let bath = new DeveloperBath()
let paint: ((bath: DeveloperBath) => void) | undefined
let scale = 1, targetX = 0, targetY = 0
let activePointer: number | null = null
let originX = 0, originY = 0
let raf = 0, lastFrame = 0, accumulator = 0, lastPaint = 0
let pulseTimer = 0, pulseSide = 1
let newSheet = false
let exchange: Animation | undefined
let cancelLanding: (() => void) | undefined

function layout() {
  const {width, height} = bench.getBoundingClientRect()
  const mobile = matchMedia('(max-width:760px)').matches
  const wide = innerWidth / innerHeight > 1.9
  scale = mobile ? Math.min(width*1.27/840, height/560) :
    wide ? Math.min(width/840,height/560) : Math.max(width/840,height/560)
  const x = mobile ? width*.53 - scale*502 : (width-scale*840)*(wide ? .85 : .57)
  worktop.style.transform = `translate(${x}px,${(height-scale*560)/2}px) scale(${scale})`
}
new ResizeObserver(layout).observe(bench)
layout()

function display() {
  paint?.(bath)
  const movement = gentleMotion.matches ? .30 : 1
  const x = bath.tiltX*movement, y = bath.tiltY*movement
  tray.style.transform = `perspective(800px) translate(${7*x}px,${5*y}px) rotateY(${7*x}deg) rotateX(${-6*y}deg) rotateZ(${.9*x-.5*y}deg)`
  const percent = bath.progress === 1 ? 100 : Math.floor(bath.progress*100)
  setMeterProgress(bath.progress)
  if (percent===100 && !grip.disabled) {
    const pointer=activePointer
    activePointer=null
    if(pointer!==null && grip.hasPointerCapture(pointer)) grip.releasePointerCapture(pointer)
    targetX=targetY=0
    clearTimeout(pulseTimer)
    const keyboardFocus=grip.matches(':focus-visible')
    grip.disabled=true
    setDeveloped(true)
    if(keyboardFocus) document.querySelector<HTMLButtonElement>('#lift')!.focus({preventScroll:true})
  }
  if (room.hasAttribute('data-proof')) {
    status.textContent='톤 선택'
    return
  }
  // The drying scene owns the status once the print can be lifted.
  if (percent===100) return
  const phase = percent>=60 ? '농도가 깊어지는 중' :
    percent>=10 ? '사진이 떠오르는 중' : room.hasAttribute('data-touched') ? '첫 그림자가 맺히는 중' :
    room.hasAttribute('data-changing-paper') ? '인화지 교체 중' : newSheet ? '새 인화지 준비됨' : '빈 인화지'
  if (status.textContent !== phase) status.textContent = phase
}

function advance(now: number) {
  accumulator += Math.max(0,Math.min((now-lastFrame)/1000, .5))
  lastFrame = now
  while (accumulator >= 1/60) {
    bath.step(targetX,targetY,room.hasAttribute('data-touched'))
    accumulator -= 1/60
  }
}
function frame(now: number) {
  raf = 0
  advance(Math.max(lastFrame,now))
  const settling = bath.energy > .0009 || Math.abs(bath.tiltX-targetX)+Math.abs(bath.tiltY-targetY) > .001
  if (now-lastPaint >= 1000/32 || !settling) { display(); lastPaint=now }
  if (settling) raf = requestAnimationFrame(frame)
}

function rock(x: number, y: number) {
  // Integrate the previous grip position first, including reversals between paint frames.
  const now = performance.now()
  if (raf) advance(now)
  targetX = x; targetY = y
  if (Math.abs(x)+Math.abs(y) > .03) {room.dataset.touched='';reset.disabled=false}
  if (!raf && paint) {
    accumulator = 1/60
    lastFrame = now
    raf = requestAnimationFrame(frame)
  }
}

function release() {
  const pointer = activePointer
  activePointer = null
  if (pointer !== null && grip.hasPointerCapture(pointer)) grip.releasePointerCapture(pointer)
  clearTimeout(pulseTimer)
  rock(0,0)
}

grip.addEventListener('pointerdown', event => {
  if (activePointer !== null || event.button !== 0) return
  clearTimeout(pulseTimer)
  activePointer = event.pointerId
  originX = event.clientX; originY = event.clientY
  grip.setPointerCapture(event.pointerId)
})
grip.addEventListener('pointermove', event => {
  if (event.pointerId !== activePointer) return
  const x = (event.clientX-originX)/(scale*92)
  const y = (event.clientY-originY)/(scale*82)
  rock(Math.tanh(x*1.4),Math.tanh(y*1.4))
})
for (const type of ['pointerup','pointercancel','lostpointercapture'] as const) {
  grip.addEventListener(type,event => {if (event.pointerId===activePointer) release()})
}
const arrows: Record<string, [number,number]> = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
grip.addEventListener('keydown',event => {
  const direction=arrows[event.key]
  if (!direction) return
  event.preventDefault()
  if (activePointer===null) rock(...direction)
})
grip.addEventListener('keyup',event => {if (arrows[event.key] && activePointer===null) release()})
grip.addEventListener('click', event => {
  // The native button also provides a single rocking stroke to switch and keyboard users.
  if (event.detail !== 0 || activePointer !== null) return
  clearTimeout(pulseTimer)
  pulseSide *= -1
  rock(pulseSide, .12*pulseSide)
  pulseTimer = window.setTimeout(release, 210)
})
grip.addEventListener('blur',release)
window.addEventListener('blur',release)
document.addEventListener('visibilitychange',() => {if (document.hidden) release()})

function startFreshPrint(reason: 'reset' | 'photo-change', animateExchange = false) {
  exchange?.cancel()
  exchange=undefined
  cancelLanding?.()
  cancelLanding=undefined
  room.removeAttribute('data-landing')
  newSheet=reason === 'reset'
  release()
  cancelAnimationFrame(raf)
  raf=0
  bath=new DeveloperBath()
  setDeveloped(false)
  resetPostcard()
  room.toggleAttribute('data-changing-paper',animateExchange)
  grip.disabled=animateExchange
  room.removeAttribute('data-touched')
  reset.disabled=true
  display()
  if (!animateExchange && !room.hasAttribute('data-proof')) grip.focus({preventScroll:true})
}

function captureSheet() {
  // Redraw and copy in the same task while WebGL's drawing buffer is valid.
  paint!(bath)
  const surface = tray.querySelector<HTMLCanvasElement>('#liquid')!
  exchangeSheet.width=surface.width
  exchangeSheet.height=surface.height
  exchangeSheet.getContext('2d')!.drawImage(surface,0,0)
}

async function moveSheet(frames: Keyframe[], duration: number) {
  exchange=exchangeSheet.animate(frames,{duration,fill:'both'})
  try { await exchange.finished; return true } catch { return false }
}

async function replacePaper() {
  if (!paint) {location.reload(); return}
  const animate = !gentleMotion.matches
  const removeSheet = animate && !room.hasAttribute('data-lifting')
  if (removeSheet) captureSheet()
  startFreshPrint('reset',animate)
  if (!animate) return
  if (removeSheet) {
    const removed = await moveSheet([
      {transform:'none', opacity:1, easing:'ease-in'},
      {transform:'perspective(700px) translate(3%, -5%) rotateX(-7deg) rotate(-1deg)', opacity:1, offset:.48, easing:'ease-out'},
      {transform:'perspective(700px) translate(8%, -18%) rotateX(-14deg) rotate(-3deg)', opacity:0}
    ], 410)
    if (!removed) return
    exchange?.cancel()
  }
  captureSheet()
  exchange=undefined
  room.dataset.landing=''
  cancelLanding = lowerSheet(tray.querySelector<HTMLCanvasElement>('.landing-sheet')!,exchangeSheet,
    tray.querySelector<HTMLImageElement>('.empty-bath')!, () => {
      bath.landSheet(landingCorner.x,landingCorner.y)
      display()
      rock(0,0)
    }, () => {
      cancelLanding=undefined
      room.removeAttribute('data-landing')
      room.removeAttribute('data-changing-paper')
      grip.disabled=false
      display()
      if (document.activeElement===document.body || document.activeElement===reset) grip.focus({preventScroll:true})
    })
}
reset.addEventListener('click',replacePaper)
async function prepare() {
  const width = Math.round(Math.min(960,Math.max(440,510*scale*Math.min(devicePixelRatio,1.6))))
  canvas.width=width
  canvas.height=Math.round(width*345/510)
  const original = await crossingPrint()
  const surface = await createSurface(canvas, original.silver)
  paint=surface.draw
  const scene = room.querySelector<HTMLElement>('.room')!
  const toneAgain = document.querySelector<HTMLButtonElement>('#tone-again')!
  let base = original
  let variant: PrintPhoto | undefined
  const displayProof = bindProof((print,name) => {
    surface.setSilver(print.silver)
    showPhoto(print)
    variant?.dispose?.()
    variant = print === base ? undefined : print
    room.removeAttribute('data-proof')
    scene.inert=false
    toneAgain.textContent = name + ' · 새 시험 인화'
    showStep(1)
    display()
    grip.disabled=false
    grip.focus({preventScroll:true})
  })
  function enterProof(photo: PrintPhoto, moveFocus: boolean) {
    base = photo
    room.dataset.proof=''
    scene.inert=true
    startFreshPrint('photo-change')
    grip.disabled=true
    showStep(0)
    displayProof(photo)
    if (moveFocus) room.querySelector<HTMLInputElement>('.proof-strip input:checked')!.focus({preventScroll:true})
  }
  bindPhotoPicker(original, photo => enterProof(photo,true))
  toneAgain.addEventListener('click', () => enterProof(base,true))
  enterProof(original,false)
  canvas.dataset.ready=''
}
prepare().catch(() => {
  status.textContent='암실을 불러오지 못했어요'
  room.removeAttribute('data-proof')
  reset.disabled=false
  reset.textContent='다시 불러오기'
  document.querySelector<HTMLElement>('#booking')!.hidden=false
})
