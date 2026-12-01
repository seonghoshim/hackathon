const meter = document.querySelector<HTMLElement>('.density')!
const value = meter.querySelector<HTMLElement>('.meter-value')!

export function setMeterProgress(fraction: number) {
  meter.style.setProperty('--progress', String(fraction))
  const percent = String(Math.floor(fraction * 100))
  if (meter.getAttribute('aria-valuenow') === percent) return
  meter.setAttribute('aria-valuenow', percent)
  value.textContent = percent + '%'
}
