import { readImage, type PrintPhoto } from './photos'

// A damped height field with reflecting walls. One step represents 1/60 s.
const columns = 61
const rows = 41
const size = columns * rows
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x))
// Slight depth differences in the bath curve the wavefront as it crosses the sheet.
const waveSpeed = Float32Array.from({length:size}, (_,i) =>
  .24 + .085*Math.sin((i%columns)*.039 + Math.floor(i/columns)*.083))

export class DeveloperBath {
  height = new Float32Array(size)
  private velocity = new Float32Array(size)
  dose = new Float32Array(size)
  tiltX = 0
  tiltY = 0
  private speedX = 0
  private speedY = 0
  energy = 0
  progress = 0

  landSheet(xFraction: number, yFraction: number) {
    // The corner touches down first. Its displacement spreads through the
    // same height field as the waves from the user's next rocking stroke.
    for (let y=0; y<rows; y++) for (let x=0; x<columns; x++) {
      const dx = (x - xFraction*(columns-1))/1.65
      const dy = (y - yFraction*(rows-1))/1.15
      this.height[y*columns+x] -= .82 * Math.exp(-.5*(dx*dx+dy*dy))
    }
  }

  step(targetX: number, targetY: number, developing: boolean) {
    this.speedX = (this.speedX + .064 * (targetX - this.tiltX)) * .72
    this.speedY = (this.speedY + .064 * (targetY - this.tiltY)) * .72
    this.tiltX += this.speedX
    this.tiltY += this.speedY
    const handSpeed = Math.hypot(this.speedX, this.speedY)
    let total = 0, peak = 0, count = 0
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const i = y * columns + x
        const left = x > 0 ? this.height[i-1] : this.height[i]
        const right = x+1 < columns ? this.height[i+1] : this.height[i]
        const up = y > 0 ? this.height[i-columns] : this.height[i]
        const down = y+1 < rows ? this.height[i+columns] : this.height[i]
        const laplacian = left + right + up + down - 4 * this.height[i]
        let force = 0
        // Opposite walls displace equal volumes. Rounded corners bend the returning front.
        if (x < 3 || x >= columns-3) {
          const wall = x < 3 ? 1-x/3 : -(1-(columns-1-x)/3)
          force += this.speedX * wall * (1.1 - .38 * ((y-20)/20)**2)
        }
        if (y < 3 || y >= rows-3) {
          const wall = y < 3 ? 1-y/3 : -(1-(rows-1-y)/3)
          force += this.speedY * wall * (.95 - .30 * ((x-30)/30)**2)
        }
        const velocity = (this.velocity[i] + waveSpeed[i]*laplacian + .65*force) * .967
        this.velocity[i] = velocity
        const current = Math.abs(velocity) + .20*(Math.abs(right-left) + Math.abs(down-up))
        peak = Math.max(peak, current)
        // Local circulation replenishes developer. Still liquid retains the density reached.
        const agitation = Math.min(1, 4.8*handSpeed + 5.3*current)
        if (developing && agitation > .018) this.dose[i] = Math.min(1, this.dose[i] + agitation/375)
        if (x >= 5 && x < columns-5 && y >= 4 && y < rows-4) {total += this.dose[i]; count++}
      }
    }
    for (let i = 0; i < size; i++) this.height[i] += this.velocity[i]
    this.progress = total / count
    this.energy = Math.max(peak, handSpeed)
    if (this.progress > .995) {this.dose.fill(1); this.progress = 1}
  }
}

function pixels(image: PrintPhoto['silver'], width: number, height: number) {
  const source = document.createElement('canvas')
  source.width = width
  source.height = height
  const context = source.getContext('2d')!
  context.drawImage(image, 0, 0, width, height)
  return context.getImageData(0, 0, width, height).data
}

function softwareSurface(canvas: HTMLCanvasElement, paper: HTMLImageElement, photo: PrintPhoto['silver']) {
  const width = canvas.width, height = canvas.height
  const ctx = canvas.getContext('2d', {alpha:false})!
  const base = pixels(paper,width,height)
  let silver = pixels(photo,width,height)
  const frame = ctx.createImageData(width,height)
  const tones = new Float32Array(256*256)
  for (let dose = 0; dose <= 255; dose++) {
    for (let tone = 0; tone <= 255; tone++) {
      const light = tone/255
      const start = .018 + .25*light**1.45
      const growth = clamp((dose/255-start)/(.70+.025*light),0,1)
      const density = growth*growth*(3-2*growth)*(1-light)
      tones[dose*256+tone] = .055 + .945*(1-density)**1.36
    }
  }
  const dx = new Float32Array(size), dy = new Float32Array(size)
  // Interpolate the low-frequency fluid field across each row of the photographic texture.
  const fields = [dx,dy,new Float32Array(size)]
  const scan = fields.map(() => new Float32Array(columns))
  const sheen = new Float32Array(width*height)
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const strip = (x/width + .34*y/height - .96)
    sheen[y*width+x] = .32 + .68*Math.exp(-strip*strip*9)
  }
  function draw(bath: DeveloperBath) {
    for (let y=0;y<rows;y++) for (let x=0;x<columns;x++) {
      const i=y*columns+x
      dx[i] = bath.height[i+Number(x<columns-1)] - bath.height[i-Number(x>0)]
      dy[i] = bath.height[i+(y<rows-1?columns:0)] - bath.height[i-(y>0?columns:0)]
      fields[2][i] = bath.dose[i]*255
    }
    for (let y=0;y<height;y++) {
      const gy = y*(rows-1)/(height-1), row = Math.min(rows-2,Math.floor(gy)), fy = gy-row
      for (let k=0;k<3;k++) for(let x=0;x<columns;x++) {
        const i=row*columns+x
        scan[k][x] = fields[k][i] + fy*(fields[k][i+columns]-fields[k][i])
      }
      for (let col=0;col<columns-1;col++) {
        const start = Math.ceil(col*(width-1)/(columns-1))
        const end = col===columns-2 ? width : Math.ceil((col+1)*(width-1)/(columns-1))
        const step = (columns-1)/(width-1)
        const ax = scan[0][col], ay = scan[1][col], ad = scan[2][col]
        const bx = scan[0][col+1]-ax, by = scan[1][col+1]-ay, bd = scan[2][col+1]-ad
        for (let x=start;x<end;x++) {
          const f = x*step-col, nx = ax+f*bx, ny = ay+f*by
          const px = clamp(Math.round(x + nx*width*.027),0,width-1)
          const py = clamp(Math.round(y + ny*height*.029),0,height-1)
          const src = (py*width+px)*4, p=y*width+x, dst=p*4
          const tone = tones[Math.round(ad+f*bd)*256+silver[src]]
          const slope = clamp(nx*.89-ny*.58,-.9,.9)
          const glint = Math.max(0,slope-.026)
          const light = (27*slope + 85*glint*glint) * sheen[p]
          frame.data[dst] = base[src]*tone + light
          frame.data[dst+1] = base[src+1]*tone + light*.63
          frame.data[dst+2] = base[src+2]*tone + light*.40
          frame.data[dst+3] = 255
        }
      }
    }
    ctx.putImageData(frame,0,0)
  }
  return {draw, setSilver(photo: PrintPhoto['silver']) { silver = pixels(photo,width,height) }}
}

const vertexSource = `
attribute vec2 point;
varying vec2 uv;
void main() {
  uv = vec2(point.x, -point.y)*.5+.5;
  gl_Position = vec4(point,0.,1.);
}`
const fragmentSource = `
precision highp float;
varying vec2 uv;
uniform sampler2D paper, silver, surface;
void main() {
  vec4 field = texture2D(surface,uv);
  vec2 slope = (field.rg*255.-128.)/92.;
  vec2 under = clamp(uv+slope*vec2(.019,.024),0.,1.);
  vec3 base = texture2D(paper,under).rgb;
  float tone = texture2D(silver,under).r;
  float onset = .018+.25*pow(tone,1.45);
  float growth = smoothstep(onset,onset+.70+.025*tone,field.b);
  float reflection = .055+.945*pow(1.-growth*(1.-tone),1.36);
  // The red safelight reflects in a narrow moving strip of the tilted surface.
  float tilt = dot(slope,vec2(.88,-.59));
  float environment = uv.x+.38*uv.y+.05*sin(uv.y*8.)+.39*tilt;
  float distanceToLight = (environment-.92)*7.;
  float strip = exp(-distanceToLight*distanceToLight);
  float edge = min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
  float light = (.102*tilt+.34*max(tilt,0.)*(.14+.86*strip))*smoothstep(0.,.033,edge);
  gl_FragColor = vec4(base*reflection + vec3(1.,.48,.26)*light,1.);
}`

function hardwareSurface(canvas: HTMLCanvasElement, paper: HTMLImageElement, silver: PrintPhoto['silver']) {
  const gl = canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false})
  if (!gl) return
  const program = gl.createProgram()!
  for (const [type,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
  const point = gl.getAttribLocation(program,'point')
  gl.enableVertexAttribArray(point)
  gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0)
  for (const [unit,name] of ['paper','silver','surface'].entries()) {
    gl.activeTexture(gl.TEXTURE0+unit)
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    for (const param of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,param,gl.LINEAR)
    for (const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,param,gl.CLAMP_TO_EDGE)
    if (unit < 2) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,unit===0?paper:silver)
    else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,columns,rows,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    gl.uniform1i(gl.getUniformLocation(program,name),unit)
  }
  const data = new Uint8ClampedArray(size*4)
  const draw = (bath:DeveloperBath) => {
    for(let y=0;y<rows;y++) for(let x=0;x<columns;x++) {
      const i=y*columns+x
      data[4*i] = 128+92*(bath.height[i+Number(x<columns-1)]-bath.height[i-Number(x>0)])
      data[4*i+1] = 128+92*(bath.height[i+(y<rows-1?columns:0)]-bath.height[i-(y>0?columns:0)])
      data[4*i+2] = 255*bath.dose[i]
    }
    gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,columns,rows,gl.RGBA,gl.UNSIGNED_BYTE,data)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
  return {draw, setSilver(photo: PrintPhoto['silver']) {
    gl.activeTexture(gl.TEXTURE1)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,photo)
    gl.activeTexture(gl.TEXTURE2)
  }}
}

export async function createSurface(canvas: HTMLCanvasElement, silver: PrintPhoto['silver']) {
  const paper = await readImage('/assets/darkroom/bath.webp')
  const accelerated = canvas.cloneNode(false) as HTMLCanvasElement
  const gpu = hardwareSurface(accelerated,paper,silver)
  if (!gpu) return softwareSurface(canvas,paper,silver)
  // Keep the original canvas available in case the browser reclaims its WebGL context.
  let renderer = gpu
  let latest: DeveloperBath
  accelerated.addEventListener('webglcontextlost',() => {
    accelerated.replaceWith(canvas)
    renderer = softwareSurface(canvas,paper,silver)
    if (latest) renderer.draw(latest)
  })
  canvas.replaceWith(accelerated)
  accelerated.dataset.ready=''
  return {
    draw(bath:DeveloperBath) { latest=bath; renderer.draw(bath) },
    setSilver(photo: PrintPhoto['silver']) { silver=photo; renderer.setSilver(photo) }
  }
}
