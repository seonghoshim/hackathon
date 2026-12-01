// Coordinates on the 510 × 345 tray surface, before its perspective transform.
const width = 510, height = 345, headroom = 46
export const landingCorner = {x:.94, y:.932}
const left = width*.0705, right = width*.95
const top = height*.07, bottom = height*landingCorner.y
const contactX = width*landingCorner.x
const clamp = (value: number) => Math.max(0, Math.min(1, value))
const ease = (t: number) => t*t*(3-2*t)
const distanceFromCorner = (x: number) => .56*(contactX-x)/(contactX-left)
const outline = [
  {x:left, y:height*.079}, {x:right, y:top},
  {x:contactX, y:bottom}, {x:width*.076, y:height*.93}
]

export function lowerSheet(canvas: HTMLCanvasElement, source: HTMLCanvasElement,
  emptyBath: HTMLImageElement, touch: () => void, finish: () => void) {
  const scale = source.width/width
  canvas.width = source.width
  canvas.height = Math.ceil((height+headroom)*scale)
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(scale,0,0,scale,0,headroom*scale)

  // Keep the paper silhouette in the snapshot. The dark water around it stays in the tray.
  const paper = source.getContext('2d')!
  const silhouette = new Path2D()
  silhouette.moveTo(outline[0].x,outline[0].y)
  for (const p of outline.slice(1)) silhouette.lineTo(p.x,p.y)
  silhouette.closePath()
  paper.save()
  paper.scale(scale,source.height/height)
  paper.globalCompositeOperation = 'destination-in'
  paper.fill(silhouette)
  // The suspended paper catches more safelight than its submerged surface.
  paper.globalCompositeOperation = 'source-atop'
  paper.fillStyle = 'rgba(255,191,148,.022)'
  paper.fill(silhouette)
  paper.restore()

  const start = performance.now()
  const touchTime = 380, flattenTime = 840
  // Walk the two edges opposite the safelight, sharing their common corner.
  const rim:{x:number,y:number,projectedY:number,shadow:number}[]=[]
  for (const [from,to] of [[outline[0],outline[3]],[outline[3],outline[2]]]) {
    for (let i=rim.length ? 1 : 0;i<=20;i++) {
      const t=i/20
      rim.push({x:from.x+(to.x-from.x)*t, y:from.y+(to.y-from.y)*t, projectedY:0, shadow:0})
    }
  }
  let touched = false, frame = 0
  function draw(now: number) {
    const elapsed = now-start
    const approach = clamp(elapsed/touchTime)
    const settle = clamp((elapsed-touchTime)/flattenTime)
    if (!touched && approach===1) { touched=true; touch() }
    if (settle===1) { finish(); return }

    const spread = ease(settle)
    const lift = 34*(1-ease(approach))
    // The contact line travels diagonally out of the near-right corner.
    // Keep the settled part transparent so the live water is visible immediately.
    const wetEdge = (x: number) => bottom-(bottom-top)*(spread-distanceFromCorner(x))/.44
    // A brief flex at contact precedes the slower relaxation of the free edge.
    const flex = Math.sin(Math.PI*Math.min(1,settle/.38))**2
    const bow = (d: number) => (26+15*flex)*Math.max(0,d)**2.2
    function stripPose(x: number) {
      const distance = distanceFromCorner(x)-spread
      const edge = touched ? Math.min(bottom,wetEdge(x)) : bottom
      return {edge, topGap:lift+bow(distance+.44), edgeGap:lift+bow(distance+.44*(bottom-edge)/(bottom-top))}
    }
    ctx.clearRect(0,-headroom,width,height+headroom)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0,0,width,height)
    ctx.clip()
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.lineTo(width,0)
    // Overlap the live paper slightly to avoid a dark seam at the contact line.
    ctx.lineTo(width,touched ? wetEdge(width)-3 : height)
    ctx.lineTo(0,touched ? wetEdge(0)-3 : height)
    ctx.closePath()
    ctx.clip()
    ctx.drawImage(emptyBath,0,0,width,height)
    ctx.restore()

    if (touched) {
      // Signed distance behind the diagonal contact line, in units of spread.
      const gx=.56/(contactX-left), gy=.44/(bottom-top)
      const gradientScale=.24/(gx*gx+gy*gy)
      const y=wetEdge(contactX)
      const wet=ctx.createLinearGradient(contactX,y,contactX+gx*gradientScale,y+gy*gradientScale)
      wet.addColorStop(0,'rgba(52,18,12,0)')
      wet.addColorStop(.36,'rgba(52,18,12,.085)')
      wet.addColorStop(1,'rgba(52,18,12,.038)')
      ctx.globalAlpha=1-ease(clamp((settle-.72)/.28))
      ctx.fillStyle=wet
      ctx.fill(silhouette)
      ctx.globalAlpha=1
    }

    // The safelight casts a narrow shadow to the left and below the free rim.
    for (const p of rim) {
      const {edge,topGap,edgeGap}=stripPose(p.x)
      const gap=edge>top && p.y<=edge ? topGap+(edgeGap-topGap)*(p.y-top)/(edge-top) : 0
      p.projectedY=p.y-gap
      p.shadow=1-Math.exp(-gap/7)
    }
    ctx.save()
    ctx.beginPath()
    ctx.rect(0,0,width,height)
    ctx.clip()
    ctx.globalAlpha=ease(approach)
    for (const feather of [1,.55]) {
      ctx.beginPath()
      ctx.moveTo(rim[0].x,rim[0].projectedY)
      for (const p of rim) ctx.lineTo(p.x,p.projectedY)
      for (let i=rim.length-1;i>=0;i--) {
        const p=rim[i]
        ctx.lineTo(p.x-3.6*p.shadow*feather,p.projectedY+4*p.shadow*feather)
      }
      ctx.closePath()
      ctx.fillStyle=feather===1?'rgba(26,7,4,.18)':'rgba(26,7,4,.30)'
      ctx.fill()
    }
    ctx.restore()

    ctx.globalAlpha = Math.min(1,approach*3.5)
    const strip = (right-left)/96
    for (let i=0;i<96;i++) {
      const x = left+i*strip, middle = x+strip/2
      const {edge,topGap,edgeGap}=stripPose(middle)
      if (edge<=top) continue
      const yTop = top-topGap
      const yEdge = edge-edgeGap
      const w = strip+.18
      ctx.drawImage(source,x*scale,top*scale,w*scale,(edge-top)*scale,
        x,yTop,w,yEdge-yTop)
    }
    ctx.globalAlpha=1
    frame=requestAnimationFrame(draw)
  }
  draw(start)
  return () => cancelAnimationFrame(frame)
}
