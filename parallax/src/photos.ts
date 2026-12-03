import { readMemo } from './memos'

export interface PrintPhoto {
  id: string
  title: string
  description: string
  stampCenter?: number
  dry: HTMLImageElement
  wet: HTMLImageElement
  silver: HTMLImageElement | HTMLCanvasElement
  dispose?: () => void
}

export async function readImage(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

export async function crossingPrint(): Promise<PrintPhoto> {
  const [dry, wet, silver] = await Promise.all(
    ['dry-sheet', 'wet-sheet', 'silver'].map(name => readImage('/assets/darkroom/' + name + '.webp'))
  )
  return {id:'crossing', title:'비 오는 횡단보도', description:'우산을 들고 젖은 횡단보도를 건너는 사람', stampCenter:.75, dry, wet, silver}
}

function paper(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d')!
}

function encodePaper(ctx: CanvasRenderingContext2D): Promise<Blob> {
  return new Promise((resolve, reject) => ctx.canvas.toBlob(blob => {
    if (blob) resolve(blob)
    else reject(new Error('Failed to encode print'))
  }, 'image/jpeg', .95))
}

export async function makePrint(source: HTMLImageElement | HTMLCanvasElement, id: string, title: string, description: string): Promise<PrintPhoto> {
  const dryPaper = paper(900, 600)
  dryPaper.fillStyle = '#fff'
  dryPaper.fillRect(0, 0, 900, 600)
  const fit = Math.min(860/source.width, 564/source.height)
  const width = source.width*fit, height = source.height*fit
  dryPaper.drawImage(source, (900-width)/2, (600-height)/2, width, height)
  const pixels = dryPaper.getImageData(0, 0, 900, 600)
  const silverPixels = dryPaper.createImageData(900, 600)
  const wetPaper = paper(900, 600)
  const wetPixels = wetPaper.createImageData(900, 600)
  for (let i=0; i<pixels.data.length; i+=4) {
    const tone = .2126*pixels.data[i] + .7152*pixels.data[i+1] + .0722*pixels.data[i+2]
    silverPixels.data[i] = silverPixels.data[i+1] = silverPixels.data[i+2] = tone
    silverPixels.data[i+3] = 255
    pixels.data[i] = 10 + tone*.88
    pixels.data[i+1] = 9 + tone*.86
    pixels.data[i+2] = 8 + tone*.82
    wetPixels.data[i] = 15 + tone*.78
    wetPixels.data[i+1] = 6 + tone*.19
    wetPixels.data[i+2] = 5 + tone*.13
    wetPixels.data[i+3] = 255
  }
  // Register the exposure with the physical paper inside the tray texture.
  const exposure = paper(960, 648)
  exposure.fillStyle = '#fff'
  exposure.fillRect(0, 0, 960, 648)
  exposure.transform(1, -.005, .011, 1, 85, 68)
  dryPaper.putImageData(silverPixels, 0, 0)
  exposure.drawImage(dryPaper.canvas, 20, 18, 860, 564, 0, 0, 803, 521)
  dryPaper.putImageData(pixels, 0, 0)
  wetPaper.putImageData(wetPixels, 0, 0)
  // The curved sheet shares these URLs across its tiles on every scroll frame.
  const blobs = await Promise.all([dryPaper, wetPaper].map(encodePaper))
  const urls = blobs.map(blob => URL.createObjectURL(blob))
  const dispose = () => urls.forEach(url => URL.revokeObjectURL(url))
  try {
    const [dry, wet] = await Promise.all(urls.map(readImage))
    return {id, title, description, dry, wet, silver:exposure.canvas, dispose}
  } catch (error) {
    dispose()
    throw error
  }
}

async function fileId(file: File) {
  if (!crypto.subtle) return 'file:' + JSON.stringify([file.name, file.size, file.lastModified])
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return 'sha256:' + Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')
}

export function bindPhotoPicker(original: PrintPhoto, apply: (photo: PrintPhoto) => void) {
  const picker = document.querySelector<HTMLButtonElement>('#photo-choice')!
  const menu = document.querySelector<HTMLElement>('#photo-options')!
  const options = Array.from(menu.querySelectorAll<HTMLButtonElement>('[data-photo]'))
  const file = document.querySelector<HTMLInputElement>('#photo-file')!
  const message = document.querySelector<HTMLElement>('#photo-error')!
  const photos = new Map([['crossing', original]])
  let current = original
  picker.disabled = false
  function openMenu(open: boolean) {
    if (open) {
      message.textContent = ''
      for (const option of options) {
        if (option.hidden) continue
        const key = option.dataset.photo!
        const hasMemo = Boolean(readMemo(photos.get(key)?.id ?? key).trim())
        const title = option.querySelector('span')!.textContent
        option.toggleAttribute('data-has-memo', hasMemo)
        option.setAttribute('aria-label', title + (hasMemo ? ', 뒷면 메모 있음' : ''))
      }
    }
    menu.hidden = !open
    picker.setAttribute('aria-expanded', String(open))
  }

  function select(key: string, photo: PrintPhoto) {
    if (photo === current) return
    apply(photo)
    current = photo
    const previous = photos.get(key)
    photos.set(key, photo)
    const selected = options.find(option => option.dataset.photo === key)!
    const thumb = selected.querySelector('img')!
    if (key === 'local' || key === 'photogram') {
      thumb.src = photo.dry.src
      selected.querySelector('span')!.textContent = photo.title
      selected.hidden = false
    }
    picker.querySelector('img')!.src = thumb.src
    picker.querySelector('strong')!.textContent = photo.title
    picker.setAttribute('aria-label', '사진 선택, 현재 ' + photo.title)
    for (const option of options) option.setAttribute('aria-pressed', String(option.dataset.photo === key))
    if (previous !== photo) previous?.dispose?.()
  }
  async function choose(key: string, local?: File) {
    picker.disabled = true
    message.textContent = ''
    try {
      let photo = photos.get(key)
      if (local) {
        const id = await fileId(local)
        if (photo?.id !== id) {
          const url = URL.createObjectURL(local)
          try {
            const title = Array.from(local.name.replace(/\.[^.]+$/, '').trim()).slice(0, 20).join('') || '내 사진'
            photo = await makePrint(await readImage(url), id, title, title + ' 흑백 인화')
          } finally { URL.revokeObjectURL(url) }
        }
      } else if (!photo && key==='window') {
        photo = await makePrint(await readImage('/assets/morning-room.webp'), 'window', '창가의 아침', '커튼 사이로 햇살이 들어오는 빈 거실')
      }
      if (photo) select(key,photo)
    } catch {
      message.textContent = '사진을 열지 못했어요. JPG, PNG 또는 WebP로 다시 골라 주세요.'
    } finally {
      picker.disabled = false
    }
  }
  picker.addEventListener('click', () => openMenu(menu.hidden))
  document.addEventListener('pointerdown', event => {
    if (!picker.parentElement!.contains(event.target as Node)) openMenu(false)
  })
  picker.parentElement!.addEventListener('focusout', event => {
    if (!picker.parentElement!.contains(event.relatedTarget as Node | null)) openMenu(false)
  })
  picker.parentElement!.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !menu.hidden) { openMenu(false); picker.focus() }
  })
  for (const option of options) option.addEventListener('click', () => {
    openMenu(false)
    picker.focus()
    void choose(option.dataset.photo!)
  })
  menu.querySelector('#browse-photo')!.addEventListener('click', () => {
    openMenu(false)
    picker.focus()
    file.click()
  })
  file.addEventListener('change', () => {
    const local = file.files?.[0]
    file.value = ''
    if (local) void choose('local', local)
  })
  return (print: PrintPhoto) => select('photogram', print)
}
