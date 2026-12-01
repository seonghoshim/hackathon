// This landing page has no backend. The form shows the visitor what booking
// would look like and keeps nothing: no request is sent and nothing is stored.
const form = document.querySelector<HTMLFormElement>('#booking-form')!
const day = document.querySelector<HTMLInputElement>('#visit-day')!
const receipt = document.querySelector<HTMLElement>('#booking-receipt')!
const submit = form.querySelector<HTMLButtonElement>('button')!
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date())
const spoken = (date: string) => {
  const [, month, dayOfMonth] = date.split('-').map(Number)
  return `${month}월 ${dayOfMonth}일`
}
day.min=today()
day.addEventListener('focus',()=>{day.min=today()})
form.addEventListener('input',()=>{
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
