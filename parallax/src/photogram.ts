import { makePrint, type PrintPhoto } from './photos'
import './photogram.css'

type Kind = 'key' | 'leaf'
type ObjectPose = { kind: Kind, x: number, y: number, angle: number }
const names = {key:'열쇠',leaf:'잎사귀'}
const key = new Path2D('M-62 -16 Q-52 -17 -47 -8 L105 -8 Q111 -8 111 -2 L111 22 L98 22 L98 10 L88 10 L88 19 L77 19 L77 7 L-47 7 Q-52 16 -62 16 A31 31 0 1 1 -62 -16 Z')
key.moveTo(-61,0)
key.ellipse(-79,0,18,20,0,0,2*Math.PI)
const leaf = new Path2D('M-91 17 Q-59 -52 2 -39 Q54 -37 101 -27 Q74 18 33 38 Q-32 63 -91 17 Z')
function drawObject(ctx: CanvasRenderingContext2D, pose: ObjectPose, mask: boolean) {
  ctx.save()
  ctx.translate(pose.x,pose.y)
  ctx.rotate(pose.angle)
  if (pose.kind === 'key') {
    const metal = ctx.createLinearGradient(0,-28,9,28)
    metal.addColorStop(0,'#efd79b')
    metal.addColorStop(.45,'#ac8348')
    metal.addColorStop(.58,'#d3b375')
    metal.addColorStop(1,'#715631')
    ctx.fillStyle = mask ? '#f1ede1' : metal
    ctx.fill(key,'evenodd')
    if (!mask) {
      ctx.strokeStyle='#6a502d'
      ctx.lineWidth=2
      ctx.stroke(key)
      ctx.fillStyle='#ecd5a2'
      ctx.fillRect(-46,-5,150,2)
    }
  } else {
    const blade=ctx.createLinearGradient(-70,-28,72,39)
    blade.addColorStop(0,mask?'#999892':'#727247')
    blade.addColorStop(.48,mask?'#cbc9ba':'#99965d')
    blade.addColorStop(1,mask?'#aaa997':'#55573b')
    ctx.fillStyle=blade
    ctx.fill(leaf)
    ctx.strokeStyle=mask?'#eeeada':'#c5b677'
    ctx.lineCap='round'
    ctx.lineWidth=4
    ctx.beginPath()
    ctx.moveTo(-112,25)
    ctx.quadraticCurveTo(-18,0,96,-26)
    ctx.stroke()
    ctx.save()
    ctx.clip(leaf)
    ctx.lineWidth=1.8
    for(let i=0;i<11;i++) {
      const x=-83+i*15, y=-.25*x-2
      ctx.beginPath()
      ctx.moveTo(x,y)
      ctx.quadraticCurveTo(x+4,y-14,x+27,y-43)
      ctx.moveTo(x,y)
      ctx.quadraticCurveTo(x+18,y+12,x+35,y+37)
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.restore()
}

export function bindPhotogram(use: (photo: PrintPhoto) => void) {
  const dialog=document.querySelector<HTMLDialogElement>('#photogram-desk')!
  const board=dialog.querySelector<HTMLCanvasElement>('#placement')!
  const ctx=board.getContext('2d')!
  const expose=dialog.querySelector<HTMLButtonElement>('#expose')!
  const turn=dialog.querySelector<HTMLButtonElement>('#turn-object')!
  const remove=dialog.querySelector<HTMLButtonElement>('#remove-object')!
  const status=dialog.querySelector<HTMLElement>('#desk-status')!
  const tools=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-tool]'))
  const objects=new Map<Kind,ObjectPose>()
  let selected: Kind='key'
  let busy=false, generation=0
  let drag: {pointer:number,dx:number,dy:number} | null=null

  function render() {
    ctx.fillStyle='#e7dbc6'
    ctx.fillRect(0,0,board.width,board.height)
    for(const pose of objects.values()) {
      ctx.save()
      ctx.shadowOffsetY=4
      ctx.shadowBlur=7
      ctx.shadowColor='#281b124d'
      drawObject(ctx,pose,false)
      ctx.restore()
    }
    for(const button of tools) button.setAttribute('aria-pressed',String(button.dataset.tool===selected))
    expose.disabled=busy || objects.size===0
    turn.disabled=remove.disabled=busy || !objects.has(selected)
  }
  function select(kind: Kind) {
    selected=kind
    status.textContent=names[kind]+(objects.has(kind)?' 배치됨':' 선택')
    render()
  }
  for(const button of document.querySelectorAll<HTMLButtonElement>('[data-pick-object],[data-tool]')) {
    const kind=(button.dataset.pickObject ?? button.dataset.tool) as Kind
    const thumb=button.querySelector('canvas')!.getContext('2d')!
    thumb.scale(.37,.37)
    drawObject(thumb,{kind,x:124,y:73,angle:-.29},false)
    button.addEventListener('click',()=>{
      if(busy) return
      if(button.dataset.pickObject) {
        objects.clear()
        dialog.showModal()
      }
      select(kind)
    })
  }
  function coordinate(e: PointerEvent) {
    const bounds=board.getBoundingClientRect()
    return {x:(e.clientX-bounds.left)*board.width/bounds.width,y:(e.clientY-bounds.top)*board.height/bounds.height}
  }
  function place(x: number,y: number) {
    const pose=objects.get(selected) ?? {kind:selected,x:0,y:0,angle:selected==='key'?-.33:-.48}
    // Keep the whole object on the light-sensitive part, including rotated tips.
    const w=114, h=selected==='key'?32:53
    const c=Math.abs(Math.cos(pose.angle)),s=Math.abs(Math.sin(pose.angle))
    const mx=w*c+h*s, my=w*s+h*c
    pose.x=Math.max(mx,Math.min(board.width-mx,x))
    pose.y=Math.max(my,Math.min(board.height-my,y))
    objects.set(selected,pose)
    render()
  }
  function hit(x:number,y:number) {
    for(const pose of [...objects.values()].reverse()) {
      const dx=x-pose.x,dy=y-pose.y,c=Math.cos(pose.angle),s=Math.sin(pose.angle)
      if(Math.abs(dx*c+dy*s)<118 && Math.abs(-dx*s+dy*c)<48) return pose
    }
  }
  dialog.addEventListener('pointerdown',e=>{
    if(busy||drag||e.button!==0) return
    const target=e.target as Element
    const tool=target.closest<HTMLButtonElement>('[data-tool]')
    if(!tool && target!==board) return
    const pos=coordinate(e)
    const existing=tool ? undefined : hit(pos.x,pos.y)
    if(tool) select(tool.dataset.tool as Kind)
    else if(existing) select(existing.kind)
    else place(pos.x,pos.y)
    drag={pointer:e.pointerId,dx:existing?existing.x-pos.x:0,dy:existing?existing.y-pos.y:0}
    const handle=tool ?? board
    handle.setPointerCapture(e.pointerId)
  })
  function dragTo(e:PointerEvent) {
    if(drag?.pointer!==e.pointerId || busy) return
    const pos=coordinate(e)
    if(pos.x>=0 && pos.x<=board.width && pos.y>=0 && pos.y<=board.height) place(pos.x+drag.dx,pos.y+drag.dy)
  }
  dialog.addEventListener('pointermove',dragTo)
  dialog.addEventListener('pointerup',e=>{
    if(drag?.pointer!==e.pointerId) return
    dragTo(e)
    drag=null
    if(objects.has(selected)) status.textContent=names[selected]+' 배치됨'
  })
  dialog.addEventListener('lostpointercapture',()=>{drag=null})
  function takeAway() {
    objects.delete(selected)
    status.textContent=names[selected]+' 치움'
    render()
  }
  remove.addEventListener('click',takeAway)
  turn.addEventListener('click',()=>{
    const pose=objects.get(selected)!
    pose.angle+=Math.PI/8
    place(pose.x,pose.y)
  })
  board.addEventListener('keydown',e=>{
    if(busy) return
    const pose=objects.get(selected)
    const x=pose?.x ?? board.width/2, y=pose?.y ?? board.height/2
    const step=e.shiftKey?4:18
    switch(e.key) {
      case 'Enter': case ' ': place(x,y); break
      case 'ArrowUp': place(x,y-step); break
      case 'ArrowDown': place(x,y+step); break
      case 'ArrowLeft': place(x-step,y); break
      case 'ArrowRight': place(x+step,y); break
      case 'Delete': case 'Backspace': takeAway(); break
      default:return
    }
    e.preventDefault()
  })
  dialog.querySelector('#desk-close')!.addEventListener('click',()=>dialog.close())
  dialog.addEventListener('close',()=>{
    generation++
    drag=null
    busy=false
    dialog.removeAttribute('data-lit')
  })
  expose.addEventListener('click',async()=>{
    if(busy||!objects.size) return
    busy=true
    const version=generation
    status.textContent='인화지에 빛을 비추는 중'
    dialog.dataset.lit=''
    render()
    const plate=document.createElement('canvas')
    plate.width=board.width
    plate.height=board.height
    const ink=plate.getContext('2d')!
    ink.fillStyle='#171719'
    ink.fillRect(0,0,plate.width,plate.height)
    // Where objects overlap, the more opaque object blocks the light.
    ink.globalCompositeOperation='lighten'
    for(const pose of objects.values()) drawObject(ink,pose,true)
    const title=[...objects.keys()].map(k=>names[k]).join(' · ')+' 포토그램'
    try {
      const id='photogram:'+crypto.getRandomValues(new Uint32Array(4)).join('-')
      const print=await makePrint(plate,id,title,'인화지 위에 놓은 '+title)
      await new Promise(resolve=>setTimeout(resolve,matchMedia('(prefers-reduced-motion: reduce)').matches?0:540))
      if(version!==generation || !dialog.open) { print.dispose?.(); return }
      dialog.close()
      use(print)
    } catch {
      if(version===generation) {
        dialog.removeAttribute('data-lit')
        busy=false
        status.textContent='인화지를 준비하지 못했어요. 다시 빛을 비춰 주세요.'
        render()
      }
    }
  })
}
