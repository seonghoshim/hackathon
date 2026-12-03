// This landing page has no backend. The form shows the visitor what booking
// would look like and keeps nothing: no request is sent and nothing is stored.
const form = document.querySelector<HTMLFormElement>('#booking-form')!
const day = document.querySelector<HTMLInputElement>('#visit-day')!
const receipt = document.querySelector<HTMLElement>('#booking-receipt')!
const submit = form.querySelector<HTMLButtonElement>('button')!
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date())
const shortcuts=document.querySelector<HTMLElement>('#booking-dates')!
const spoken = (date: string) => {
  const [, month, dayOfMonth] = date.split('-').map(Number)
  return `${month}월 ${dayOfMonth}일`
}
day.min=today()
function syncDates() {
  // Work from the Korean calendar date even when the visitor is in another timezone.
  const base=today()
  day.min=base
  const first=Date.parse(base+'T00:00:00Z')
  for(const [i,button] of Array.from(shortcuts.querySelectorAll('button')).entries()) {
    const date=new Date(first+i*86400000).toISOString().slice(0,10)
    button.value=date
    button.textContent=['오늘','내일','모레'][i]+' · '+Number(date.slice(5,7))+'/'+Number(date.slice(8))
    button.setAttribute('aria-pressed',String(day.value===date))
  }
}
for(let i=0;i<3;i++) {
  const button=document.createElement('button')
  button.type='button'
  button.addEventListener('click',()=>{
    syncDates()
    day.value=button.value
    day.dispatchEvent(new Event('input',{bubbles:true}))
  })
  shortcuts.append(button)
}
syncDates()
form.addEventListener('focusin',syncDates)
window.addEventListener('pageshow',syncDates)
form.addEventListener('input',()=>{
  syncDates()
  receipt.textContent=''
  submit.disabled=false
  submit.textContent='예약 신청하기'
})
form.addEventListener('submit',event=>{
  event.preventDefault()
  day.min=today()
  if(!form.reportValidity()) return
  receipt.textContent=`${spoken(day.value)} 체험 신청을 받았어요. 데모 페이지라 입력한 내용은 어디에도 저장되지 않아요.`
  submit.disabled=true
  submit.textContent='신청 접수 완료'
})
