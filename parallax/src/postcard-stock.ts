import type { PrintPhoto } from './photos'

// Lay out the artwork in the editor's 300 × 200 paper coordinates and print
// it at three times that resolution. The saved card uses this same artwork.
export function printStock(canvas: HTMLCanvasElement, print: PrintPhoto, date: string) {
  const photo = print.dry
  const ink = canvas.getContext('2d')!
  ink.save()
  ink.scale(3, 3)
  const paper = ink.createLinearGradient(0, 0, 270, 200)
  paper.addColorStop(0, '#faf6ea')
  paper.addColorStop(1, '#efe8d6')
  ink.fillStyle = paper
  ink.fillRect(0, 0, 300, 200)
  let seed = 43
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  ink.fillStyle = 'rgba(96, 67, 35, .045)'
  for (let i = 0; i < 4800; i++) ink.fillRect(random()*300, random()*200, .3+random()*.9, .32)

  ink.strokeStyle = '#c3b59e'
  ink.lineWidth = .45
  ink.beginPath()
  ink.moveTo(188, 16)
  ink.lineTo(188, 184)
  ink.stroke()
  ink.fillStyle = '#655549'
  ink.font = '550 9px Pretendard, sans-serif'
  ink.fillText('오늘의 한 줄', 18, 32)
  ink.save()
  ink.strokeStyle = '#c8baa4'
  ink.setLineDash([.65, 1.15])
  ink.beginPath()
  for (let y = 66; y <= 171; y += 21) {
    ink.moveTo(18, y)
    ink.lineTo(174, y)
  }
  ink.stroke()
  ink.restore()

  // A small photographic stamp, cancelled with the print date.
  ink.save()
  ink.translate(259, 43)
  ink.rotate(.078)
  ink.fillStyle = '#fcf7e9'
  ink.fillRect(-20, -25, 40, 50)
  ink.strokeStyle = '#ad9980'
  ink.lineWidth = .75
  ink.setLineDash([1, 1.8])
  ink.strokeRect(-20, -25, 40, 50)
  ink.fillStyle = '#6e6455'
  ink.fillRect(-16, -21, 32, 42)
  if (photo.complete && photo.naturalWidth) {
    const height = photo.naturalHeight*.79
    const width = height*32/42
    ink.drawImage(photo, photo.naturalWidth*(print.stampCenter ?? .5) - width/2,
      (photo.naturalHeight-height)/2, width, height, -16, -21, 32, 42)
  }
  ink.restore()
  ink.save()
  ink.translate(226, 63)
  ink.rotate(-.10)
  ink.strokeStyle = ink.fillStyle = '#945a49'
  ink.lineWidth = .8
  for (const radius of [21, 18.5]) {
    ink.beginPath()
    ink.arc(0, 0, radius, 0, Math.PI*2)
    ink.stroke()
  }
  ink.fillStyle = '#f3ead6'
  ink.fillRect(-25, -5, 50, 10)
  ink.strokeRect(-25, -5, 50, 10)
  ink.fillStyle = '#824938'
  ink.textAlign = 'center'
  ink.font = '600 6px Pretendard, sans-serif'
  ink.fillText('야간암실', 0, -8)
  ink.fillText('흑백 인화', 0, 13)
  ink.font = '600 7px Pretendard, sans-serif'
  ink.fillText(date, 0, 2.5)
  ink.restore()

  ink.fillStyle = '#695749'
  ink.font = '500 7.5px Pretendard, sans-serif'
  ink.fillText('야간암실  /  한 장의 밤', 202, 142)
  ink.fillStyle = '#44392f'
  ink.font = '600 12px Pretendard, sans-serif'
  ink.fillText(print.title, 202, 162, 89)
  ink.restore()
}
