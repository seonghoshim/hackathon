export type Point = {x:number, y:number}

// Map a rectangular piece of the photograph to its four projected corners.
export function projection([a,b,c,d]:Point[], width:number, height:number) {
  const dx1=b.x-c.x, dx2=d.x-c.x, dy1=b.y-c.y, dy2=d.y-c.y
  const dx3=a.x-b.x+c.x-d.x, dy3=a.y-b.y+c.y-d.y
  const det=dx1*dy2-dx2*dy1
  if (Math.abs(det)<1e-6) return new DOMMatrix()
  const g=(dx3*dy2-dx2*dy3)/det, h=(dx1*dy3-dx3*dy1)/det
  return new DOMMatrix([
    (b.x-a.x+g*b.x)/width,(b.y-a.y+g*b.y)/width,0,g/width,
    (d.x-a.x+h*d.x)/height,(d.y-a.y+h*d.y)/height,0,h/height,
    0,0,1,0,a.x,a.y,0,1
  ])
}

// Surface coordinates on the wet 300 × 200 sheet. The middle sags under
// retained developer and the two free corners lift at slightly different rates.
function paperPoint(u:number,v:number,bend:number):Point {
  const bow = Math.sin(Math.PI*u), roll = Math.sin(Math.PI*v)
  return {x:300*u + bend*(5.8*v*v + 4.5*bow*v - 4*roll),
    y:200*v + bend*(11*bow*(.18+.82*v) + 7*v*v*(1-u) - 5*u*u*v + 9*roll*(.5-u))}
}

export function createWetPrint(sheet:HTMLElement) {
  const mesh=document.createElement('div')
  mesh.className='paper-mesh'
  mesh.setAttribute('aria-hidden','true')
  const pieces:{tile:HTMLDivElement,w:number,h:number,corners:{flat:Point,curved:Point}[]}[]=[]
  const columns=6, rows=4
  for(let j=0;j<rows;j++) for(let i=0;i<columns;i++) {
    const tile=document.createElement('div')
    tile.className='paper-tile'
    const x=300*i/columns, y=200*j/rows
    // Extend interior edges by a fraction of a pixel to cover antialiasing seams.
    const w=300/columns+(i<columns-1?.55:0), h=200/rows+(j<rows-1?.55:0)
    tile.style.width=w+'px'
    tile.style.height=h+'px'
    tile.style.setProperty('--crop',-x+'px '+(-y)+'px')
    const corners=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([a,b])=>({
      flat:{x:a,y:b}, curved:paperPoint(a/300,b/200,1)
    }))
    pieces.push({tile,w,h,corners})
    mesh.append(tile)
  }
  sheet.append(mesh)
  let previous=NaN
  return {
    bend(amount:number) {
      if (amount===previous) return
      previous=amount
      sheet.toggleAttribute('data-curved',amount>.001)
      if(amount<=.001) return
      sheet.style.setProperty('--gloss',String(.19*amount))
      for(const {tile,corners,w,h} of pieces) {
        const points=corners.map(({flat,curved})=>({
          x:flat.x+(curved.x-flat.x)*amount, y:flat.y+(curved.y-flat.y)*amount
        }))
        tile.style.transform=projection(points,w,h).toString()
      }
    },
    lowerEdge(u:number,amount:number,matrix:DOMMatrix) {
      const p=paperPoint(u,1,amount)
      const world=matrix.transformPoint(new DOMPoint(p.x,p.y))
      return {x:world.x/world.w,y:world.y/world.w}
    }
  }
}

const releases=[
  {at:.12,u:.12,r:2.7}, {at:.25,u:.81,r:2.2}, {at:.39,u:.24,r:2.9}
]
type Bead = {node:HTMLElement, born:number, u:number, radius:number, origin?:Point, floor:number}

export function createRunoff(scene:HTMLElement) {
  let next=0
  const drops:Bead[]=[]
  function clear() {
    for(const drop of drops) drop.node.remove()
    drops.length=0
    next=0
  }
  return {clear, update(p:number,now:number,edge:(u:number)=>Point,water:(u:number)=>number,scale:number) {
    if(p<.045) {clear();return false}
    // A quick scroll can cross several thresholds in one frame. Only the last
    // visible bead forms, and a reverse scroll never makes a falling drop rise.
    let release
    while(next<releases.length && p>=releases[next].at) release=releases[next++]
    if(release && p<.53) {
      const node=document.createElement('i')
      node.className='print-drip'
      node.setAttribute('aria-hidden','true')
      scene.append(node)
      drops.push({node,born:now,u:release.u,radius:release.r*scale,floor:0})
    }
    for(let i=drops.length-1;i>=0;i--) {
      const d=drops[i], age=(now-d.born)/1000, fall=Math.max(0,age-.21)
      const pos=d.origin??edge(d.u)
      if(fall>0 && !d.origin) {d.origin=pos;d.floor=Math.max(pos.y+4*scale,water(d.u))}
      const gravity=790*scale, impact=d.origin?Math.sqrt(2*(d.floor-pos.y)/gravity):Infinity
      const ring=fall-impact
      if(p>.72 || ring>=.28) {d.node.remove();drops.splice(i,1);continue}
      const size=2*d.radius*Math.min(1,.35+age*3.1)
      const y=ring>=0?d.floor:pos.y+.5*gravity*fall*fall
      d.node.style.left=pos.x+'px'
      d.node.style.top=y+'px'
      d.node.classList.toggle('water-ring',ring>=0)
      d.node.style.width=(ring>=0?size*(1+ring*12):size)+'px'
      d.node.style.height=(ring>=0?size*(.32+ring*2):size*(1.12+Math.min(fall,.3)*1.8))+'px'
      d.node.style.opacity=String(ring>=0?.72*(1-ring/.28):.94)
    }
    return drops.length>0
  }}
}
