import { readImage, type PrintPhoto } from './photos'
import './proof.css'

const names = ['아주 밝게', '밝게', '표준', '짙게', '아주 짙게']
const gammas = [.55, .76, 1, 1.32, 1.72]
const neutral = 2

function canvas(width: number, height: number) {
  const sheet = document.createElement('canvas')
  sheet.width = width
  sheet.height = height
  return sheet
}

function snapshot(source: PrintPhoto['silver']) {
  const sheet = canvas(source.width, source.height)
  sheet.getContext('2d')!.drawImage(source, 0, 0)
  return sheet
}

// Pin the black point and the paper white. Exposure changes the midtones.
function gains(gamma: number, white: number) {
  return Float32Array.from({length:256}, (_, n) =>
    n === 0 || n >= white ? 1 : (n / white) ** (gamma - 1))
}

function applyCurve(sheet: HTMLCanvasElement, curve: Float32Array, reference?: Uint8ClampedArray) {
  const ctx = sheet.getContext('2d')!
  const pixels = ctx.getImageData(0, 0, sheet.width, sheet.height)
  const data = pixels.data
  const levels = reference ?? data
  for (let i=0; i<data.length; i+=4) {
    const gain = curve[levels[i]]
    data[i] *= gain
    data[i+1] *= gain
    data[i+2] *= gain
  }
  ctx.putImageData(pixels, 0, 0)
}

async function imageURL(sheet: HTMLCanvasElement) {
  const blob = await new Promise<Blob>((resolve,reject) =>
    sheet.toBlob(b => b ? resolve(b) : reject(new Error('Print encoding failed')), 'image/png'))
  return URL.createObjectURL(blob)
}

async function expose(base: PrintPhoto, index: number, print: HTMLCanvasElement): Promise<PrintPhoto> {
  if (index === neutral) return base
  const curve = gains(gammas[index], 235)
  const wet = snapshot(base.wet)
  const original = snapshot(base.dry)
  const levels = original.getContext('2d')!.getImageData(0,0,original.width,original.height)
  applyCurve(wet, curve, levels.data)
  const silver = snapshot(base.silver)
  applyCurve(silver, gains(gammas[index],255))
  const urls: string[] = []
  const dispose = () => urls.forEach(url => URL.revokeObjectURL(url))
  try {
    urls.push(await imageURL(print))
    urls.push(await imageURL(wet))
    const [dryImage,wetImage] = await Promise.all(urls.map(readImage))
    return {...base, dry:dryImage, wet:wetImage, silver, dispose}
  } catch (error) { dispose(); throw error }
}

export function bindProof(apply: (photo: PrintPhoto, name: string) => void) {
  const strip = document.querySelector<HTMLFieldSetElement>('.proof-strip')!
  const preview = document.querySelector<HTMLCanvasElement>('#proof-preview')!
  const use = document.querySelector<HTMLButtonElement>('#use-tone')!
  const error = document.querySelector<HTMLElement>('#proof-error')!
  const tones = names.map((name,index) => {
    const label = document.createElement('label')
    const input = document.createElement('input')
    input.type = 'radio'
    input.name = 'print-tone'
    input.value = String(index)
    const thumb = canvas(180,120)
    thumb.setAttribute('aria-hidden','true')
    const caption = document.createElement('span')
    caption.textContent = name
    label.append(input,thumb,caption)
    strip.append(label)
    input.addEventListener('change', () => select(index))
    return {input,thumb}
  })
  let base: PrintPhoto
  let selected = neutral
  let samples: HTMLCanvasElement[] = []
  let generation = 0

  function select(index: number) {
    selected = index
    tones[index].input.checked = true
    preview.getContext('2d')!.drawImage(samples[index],0,0,preview.width,preview.height)
    document.querySelector('#proof-tone')!.textContent = names[index]
  }

  use.addEventListener('click', async () => {
    if (document.querySelector<HTMLButtonElement>('#photo-choice')!.disabled) return
    const originalPhoto = base
    const version = generation
    const picker = document.querySelector<HTMLElement>('.photo-picker')!
    picker.inert = true
    use.disabled = strip.disabled = true
    error.textContent = ''
    try {
      const result = await expose(base,selected,samples[selected])
      if (version !== generation) {
        if (result !== originalPhoto) result.dispose?.()
        return
      }
      apply(result,names[selected])
    } catch {
      if (version === generation) error.textContent = '인화지를 준비하지 못했어요. 다시 눌러 주세요.'
    } finally {
      picker.inert = false
      if (version === generation) use.disabled = strip.disabled = false
    }
  })

  return (photo: PrintPhoto) => {
    generation++
    const initial = base === photo ? selected : neutral
    base = photo
    document.querySelector('#proof-name')!.textContent = photo.title
    samples = gammas.map((gamma,index) => {
      const sheet = snapshot(photo.dry)
      if (gamma !== 1) applyCurve(sheet,gains(gamma,235))
      tones[index].thumb.getContext('2d')!.drawImage(sheet,0,0,180,120)
      return sheet
    })
    select(initial)
    error.textContent = ''
    use.disabled = strip.disabled = false
  }
}
