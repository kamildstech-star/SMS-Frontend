export function wholeDays(raw:string, min=0, max=366): number {
  if (!/^\d{1,3}$/.test(raw.trim())) throw new Error('Enter whole calendar days.')
  const value=Number(raw.trim())
  if (value<min || value>max) throw new Error(`Use ${min} through ${max} calendar days.`)
  return value
}
export function calendarYear(raw:string): number {
  if (!/^(?:19\d\d|[2-9]\d{3})$/.test(raw.trim())) throw new Error('Enter a valid four-digit calendar year.')
  return Number(raw.trim())
}
export function leavePolicyFlags(track:string, unpaid:string, divisor:string) {
  if (!['yes','no'].includes(track) || !['yes','no'].includes(unpaid)) {
    throw new Error('Choose a balance rule and pay treatment explicitly.')
  }
  return {
    track_balance:track==='yes', is_unpaid:unpaid==='yes',
    base_divisor:unpaid==='yes'?wholeDays(divisor,1):null,
  }
}
