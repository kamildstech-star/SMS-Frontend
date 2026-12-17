import type { AdjustmentKind } from './contracts'

export const adjustmentLabels: Record<AdjustmentKind,string>={
  increase:'Increase expense',decrease:'Decrease expense',advance_recovery:'Recover recorded advance',
}

export function ledgerPeriod(input:unknown) {
  return typeof input==='string' && /^(?:19\d{2}|[2-9]\d{3})-(?:0[1-9]|1[0-2])$/.test(input) ? input : undefined
}
export function ledgerId(input:unknown) {
  if (typeof input==='number' && Number.isSafeInteger(input) && input>0) return input
  if (typeof input!=='string' || !/^[1-9]\d{0,15}$/.test(input)) return
  const value=Number(input)
  return Number.isSafeInteger(value)?value:undefined
}
/** Store only the current operator intent, in memory. Unknown results may retry the exact payload, never a different one. */
export function ledgerIntent(makeKey:()=>string) {
  let previous: { encoded:string; key:string }|undefined
  let ambiguous=false
  return {
    begin(path:string,payload:Record<string,unknown>) {
      const encoded=JSON.stringify([path,Object.entries(payload).sort(([a],[b])=>a.localeCompare(b))])
      if (previous?.encoded===encoded) return previous.key
      if (ambiguous) throw new Error('Check your last operation before changing its details.')
      const key=makeKey()
      previous={encoded,key}
      return key
    },
    unconfirmed() { ambiguous=true },
    clear() { ambiguous=false;previous=undefined },
  }
}
