import './postcard.css'
import { printStock } from './postcard-stock'
import type { PrintPhoto } from './photos'
import { readMemo, writeMemo } from './memos'

const sheet = document.querySelector<HTMLElement>('.loose-sheet')!
const front = sheet.querySelector<HTMLButtonElement>('.print-front')!
const image = front.querySelector('img')!
let currentPhoto: PrintPhoto
const back = sheet.querySelector<HTMLElement>('.print-back')!
const note = back.querySelector('textarea')!
const save = back.querySelector<HTMLButtonElement>('#save-postcard')!
const date = back.querySelector('time')!
const stock = back.querySelector('canvas')!
const result = back.querySelector<HTMLElement>('[role="status"]')!
const lens = front.querySelector<HTMLElement>('.lens')!
const lensSeat = front.querySelector<HTMLElement>('.loupe-seat')!
const target = front.querySelector<HTMLElement>('.loupe-target')!
let lensX = 150, lensY = 100
let touchLens = false, lensAbove = true
let holdTimer = 0
const holdDuration = 380
let press: {pointer: number | 'space', startX: number, startY: number, since: number, moved: boolean} | null = null
let ignoreCompatibilityClickUntil = 0
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let shellLeft = 0, shellTop = 0, goalLeft = 0, goalTop = 0
let lightBearing = 0
let followFrame = 0, lastFollowTime = 0

function isMagnifying() {
  return front.hasAttribute('data-magnifying')
}

function setShellPosition(left: number, top: number) {
  shellLeft = left
  shellTop = top
  lensSeat.style.left = left + 'px'
  lensSeat.style.top = top + 'px'
  const lean = Math.max(-1, Math.min(1, (goalLeft-left - .5*(goalTop-top))/6))
  const lightAngle = reducedMotion.matches ? 0 : lightBearing + lean*18
  lens.style.setProperty('--light-turn', lightAngle + 'deg')
}

function followPointer(now: number) {
  followFrame = 0
  const dx = shellLeft - goalLeft, dy = shellTop - goalTop
  const distance = Math.hypot(dx, dy)
  // Keep the trailing distance small even on a rapid reversal. Use elapsed
  // time so the glass settles at the same rate on different refresh rates.
  const remaining = Math.min(6, distance * Math.exp(-Math.max(0, now-lastFollowTime) / 35))
  if (remaining < .08 || reducedMotion.matches) {
    setShellPosition(goalLeft, goalTop)
    return
  }
  setShellPosition(goalLeft + dx * remaining/distance, goalTop + dy * remaining/distance)
  lastFollowTime = now
  followFrame = requestAnimationFrame(followPointer)
}

function placeLens(x: number, y: number, followMouse = false) {
  const width = front.clientWidth, height = front.clientHeight
  lensX = Math.max(0, Math.min(width, x))
  lensY = Math.max(0, Math.min(height, y))
  const radius = lens.offsetWidth / 2
  const left = Math.max(0, Math.min(width - radius * 2, lensX - radius))
  let centerY = lensY
  if (touchLens) {
    // Keep the glass on the same side until the finger would cover its rim.
    const clearance = 14
    if (lensY < radius * 2 + clearance) lensAbove = false
    else if (height - lensY < radius * 2 + clearance) lensAbove = true
    centerY += (lensAbove ? -1 : 1) * (radius + clearance)
  }
  const top = Math.max(0, Math.min(height - radius * 2, centerY - radius))
  const zoom = 2.5
  lightBearing = (lensX/width-.5)*18 - (lensY/height-.5)*8
  goalLeft = left
  goalTop = top
  if (followMouse && !reducedMotion.matches) {
    if (!followFrame) {
      lastFollowTime = performance.now()
      followFrame = requestAnimationFrame(followPointer)
    }
  } else {
    cancelAnimationFrame(followFrame)
    followFrame = 0
    setShellPosition(left, top)
  }
  // Sample the photo at the pointer even while the glass is catching up.
  lens.style.backgroundSize = width * zoom + 'px ' + height * zoom + 'px'
  lens.style.backgroundPosition = (radius - lensX * zoom) + 'px ' + (radius - lensY * zoom) + 'px'
  target.style.left = lensX + 'px'
  target.style.top = lensY + 'px'
  target.hidden = Math.hypot(left + radius - lensX, top + radius - lensY) < 2
}

function endPress() {
  clearTimeout(holdTimer)
  cancelAnimationFrame(followFrame)
  followFrame = 0
  const pointer = press?.pointer
  if (typeof pointer === 'number') ignoreCompatibilityClickUntil = performance.now() + 700
  press = null
  if (typeof pointer === 'number' && front.hasPointerCapture(pointer)) front.releasePointerCapture(pointer)
  front.removeAttribute('data-magnifying')
  front.removeAttribute('data-loupe-press')
}

function beginHold(x: number, y: number) {
  lensAbove = true
  placeLens(x, y)
  front.setAttribute('data-loupe-press', '')
  holdTimer = window.setTimeout(() => {
    if (!press) return
    front.setAttribute('data-magnifying', '')
  }, holdDuration)
}

function paintStock() {
  const labelWidth = printStock(stock, currentPhoto, date.textContent!)
  back.style.setProperty('--label-width', labelWidth + 'px')
}

function showSide(toBack: boolean) {
  endPress()
  sheet.toggleAttribute('data-back', toBack)
  front.inert = toBack
  back.inert = !toBack
}

export function showPhoto(photo: PrintPhoto) {
  currentPhoto = photo
  document.querySelector<HTMLImageElement>('.booking-print img')!.src = photo.dry.src
  document.querySelector('.booking-print strong')!.textContent = photo.title
  note.value = acceptedMemo = readMemo(photo.id)
  image.src = photo.dry.src
  image.alt = photo.description
  front.querySelector<HTMLImageElement>('.wet')!.src = photo.wet.src
  front.setAttribute('aria-label', photo.title + ' 사진 뒤집기')
  sheet.style.setProperty('--print-dry', `url("${photo.dry.src}")`)
  sheet.style.setProperty('--print-wet', `url("${photo.wet.src}")`)
  document.querySelector('.print-caption span:nth-child(2)')!.textContent = photo.title
  const heading = document.querySelector('.hung-copy h2')!
  if (photo.title === '비 오는 횡단보도') heading.replaceChildren('비 오는', document.createElement('br'), ' 횡단보도.')
  else heading.textContent = photo.title
  back.querySelector('.postmark span')!.textContent = '한 장의 밤 · ' + photo.title
  if (date.dateTime) paintStock()
  trimMemo()
}

export function enablePostcard(enabled: boolean) {
  sheet.inert = !enabled
  showSide(false)
  if (enabled && !date.dateTime) {
    loadMemoFont().then(trimMemo).catch(() => {})
    const today = new Date()
    const digits = (n: number) => String(n).padStart(2, '0')
    date.dateTime = [today.getFullYear(), digits(today.getMonth() + 1), digits(today.getDate())].join('-')
    date.textContent = date.dateTime.replaceAll('-', '. ')
    paintStock()
    document.fonts.ready.then(() => {
      if (date.dateTime) paintStock()
    }).catch(() => {})
  }
}

export function resetPostcard() {
  enablePostcard(false)
  date.dateTime = ''
  date.textContent = ''
  result.textContent = ''
}

export function bindPostcardFlight(move: (toDesk: boolean) => void) {
  function start(toDesk: boolean) {
    front.inert = back.inert = true
    endPress()
    move(toDesk)
  }
  front.addEventListener('pointerup', event => {
    if (press?.pointer !== event.pointerId) return
    const tap = !isMagnifying() && !press.moved && event.timeStamp-press.since < holdDuration &&
      Math.hypot(event.clientX-press.startX,event.clientY-press.startY) <= 9
    endPress()
    if (tap) start(true)
  })
  // Pointer gestures are decided on release. A browser may also synthesize a
  // click (even with detail 0) after a long press. Keep standalone AT activation.
  front.addEventListener('click', event => {
    if (press || front.inert || sheet.inert || event.detail !== 0 || performance.now() < ignoreCompatibilityClickUntil) return
    if (event instanceof PointerEvent && event.pointerType) return
    start(true)
  })
  back.querySelector('#front-again')!.addEventListener('click', () => start(false))
  back.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) start(false)
  })
}

export function finishPostcardFlight(atDesk: boolean) {
  showSide(atDesk)
  if (atDesk) requestAnimationFrame(trimMemo)
  // Let touch users bring up the soft keyboard when they tap the memo.
  const focusTarget = atDesk ? (matchMedia('(pointer:coarse)').matches ? back : note) : front
  focusTarget.focus({preventScroll:true})
}
front.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary || press) return
  touchLens = event.pointerType !== 'mouse'
  press = {pointer:event.pointerId, startX:event.clientX, startY:event.clientY, since:event.timeStamp, moved:false}
  front.setPointerCapture(event.pointerId)
  beginHold(event.offsetX, event.offsetY)
})
front.addEventListener('pointermove', event => {
  if (press?.pointer !== event.pointerId) return
  if (!isMagnifying()) {
    // A moving mouse or pen can still become a hold. Yield a predominantly
    // vertical finger swipe to the page before the lens opens.
    const dx = event.clientX - press.startX, dy = event.clientY - press.startY
    if (Math.hypot(dx,dy) > 9) {
      press.moved = true
      if (event.pointerType === 'touch' && Math.abs(dy) > Math.abs(dx)) {
        endPress()
        return
      }
    }
    placeLens(event.offsetX, event.offsetY)
    return
  }
  placeLens(event.offsetX, event.offsetY, event.pointerType === 'mouse')
})
for (const type of ['pointercancel', 'lostpointercapture'] as const) {
  front.addEventListener(type, event => { if (press?.pointer === event.pointerId) endPress() })
}
front.addEventListener('touchstart', event => {
  if (event.touches.length > 1) endPress()
}, {passive:true})
front.addEventListener('touchmove', event => {
  // A swipe before the hold threshold keeps native page scrolling.
  if (isMagnifying() && event.cancelable) event.preventDefault()
}, {passive:false})
front.addEventListener('contextmenu', event => { if (press) event.preventDefault() })
front.addEventListener('blur', endPress)
window.addEventListener('blur', endPress)
document.addEventListener('visibilitychange', () => { if (document.hidden) endPress() })
front.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !press) ignoreCompatibilityClickUntil = 0
  if (event.key === ' ') {
    event.preventDefault()
    if (event.repeat || press) return
    touchLens = false
    press = {pointer:'space', startX:0, startY:0, since:event.timeStamp, moved:false}
    beginHold(front.clientWidth/2, front.clientHeight/2)
    return
  }
  if (event.key === 'Escape' && press) { endPress(); return }
  if (!isMagnifying()) return
  const step = event.shiftKey ? 1 : 8
  switch (event.key) {
    case 'ArrowLeft': placeLens(lensX-step, lensY); break
    case 'ArrowRight': placeLens(lensX+step, lensY); break
    case 'ArrowUp': placeLens(lensX, lensY-step); break
    case 'ArrowDown': placeLens(lensX, lensY+step); break
    default: return
  }
  event.preventDefault()
})
front.addEventListener('keyup', event => {
  if (event.key !== ' ' || press?.pointer !== 'space') return
  event.preventDefault()
  const tap = !isMagnifying() && event.timeStamp-press.since < holdDuration
  endPress()
  if (tap) {
    ignoreCompatibilityClickUntil = 0
    front.click()
  }
})

// With wrap="hard", the browser includes the textarea's actual visual line
// breaks in form data, including empty lines and breaks chosen during IME input.
function memoLines() {
  return String(new FormData(note.form!).get('memo')).split(/\r\n|\r|\n/)
}

// The memo is written on the card's six ruled lines and never shrinks to fit.
let acceptedMemo = ''
const memoFont = "400 20px 'Darkroom Pen'"

function memoFits() {
  return memoLines().length <= note.rows
}

// Line breaks depend on the handwriting face, so only measure once it loaded.
function canMeasureMemo() {
  return !back.inert && document.fonts.check(memoFont, '손글씨')
}

function rememberMemo() {
  acceptedMemo = note.value
  writeMemo(currentPhoto.id, note.value)
}

// Undo an edit that would spill past the last line, keeping the caret where
// the rejected text started.
function keepMemoOnLines() {
  if (canMeasureMemo() && !memoFits()) {
    const caret = Math.max(0, (note.selectionEnd ?? note.value.length) - (note.value.length - acceptedMemo.length))
    note.value = acceptedMemo
    note.setSelectionRange(caret, caret)
    trimMemo()
    result.textContent = '여섯 줄까지만 적을 수 있어요.'
    return
  }
  rememberMemo()
}

// A memo saved before the line limit, or under another face, may be too long.
function trimMemo() {
  if (!canMeasureMemo() || memoFits()) return
  const chars = Array.from(note.value)
  do {
    chars.pop()
    note.value = chars.join('')
  } while (chars.length && !memoFits())
  rememberMemo()
}

function loadMemoFont() {
  return document.fonts.load(memoFont, '손글씨')
}

function postcardImage() {
  const canvas = document.createElement('canvas')
  canvas.width = 1800
  canvas.height = 600
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(currentPhoto.dry, 0, 0, 900, 600)
  ctx.translate(900, 0)
  ctx.drawImage(stock, 0, 0)
  ctx.scale(3, 3)
  const style = getComputedStyle(note)
  ctx.fillStyle = style.color
  ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
  const spacing = parseFloat(style.lineHeight)
  const metrics = ctx.measureText('한Ag')
  const baseline = parseFloat(style.top) + (spacing + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
  memoLines().forEach((line, row) => ctx.fillText(line, parseFloat(style.left), baseline + row * spacing))
  return canvas.toDataURL('image/png')
}
save.addEventListener('click', async () => {
  save.disabled = true
  try {
    await loadMemoFont()
    if (back.inert) return
    trimMemo()
    const link = document.createElement('a')
    link.download = '한 장의 밤_' + date.dateTime + '.png'
    link.href = postcardImage()
    link.click()
    result.textContent = 'PNG 엽서 다운로드를 시작했어요.'
  } catch {
    result.textContent = '엽서를 저장하지 못했어요. 다시 시도해 주세요.'
  } finally {
    save.disabled = false
  }
})
note.addEventListener('input', event => {
  result.textContent = ''
  // Leave an unfinished IME syllable alone; check it once it is committed.
  if ((event as InputEvent).isComposing) return
  keepMemoOnLines()
})
note.addEventListener('compositionend', keepMemoOnLines)
