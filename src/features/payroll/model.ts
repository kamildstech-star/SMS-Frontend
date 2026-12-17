/** Different ways of entering an amount must never cause hidden rounding. */
export function parsePaisa(input:string): number {
  const normalized = input.trim()
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(normalized)) throw new Error('Enter a PKR amount with at most two decimal places.')
  const [units,pennies=''] = normalized.split('.')
  const value = Number(units) * 100 + Number(pennies.padEnd(2,'0'))
  if (!Number.isSafeInteger(value) || value < 1 || value > 10_000_000_000) throw new Error('Enter an amount between PKR 0.01 and PKR 100,000,000.00.')
  return value
}
export function showPaisa(value:number): string {
  if (!Number.isSafeInteger(value) || value < 1 || value > 10_000_000_000) return '—'
  const amount=Math.abs(value)
  const units=new Intl.NumberFormat('en-PK',{maximumFractionDigits:0}).format(Math.floor(amount/100))
  return (value<0?'-':'')+'PKR '+units+'.'+String(amount%100).padStart(2,'0')
}
export const titleCase = (input:string) => input.replaceAll('_',' ').replace(/^[a-z]/,match=>match.toUpperCase())

export function salaryRevision<T extends {id:number;version:number;starts_on:string}>(rows:readonly T[], startsOn:string): T|undefined {
  return rows.reduce<T|undefined>((current,row) => row.starts_on === startsOn &&
    (!current || row.version > current.version || (row.version===current.version && row.id>current.id)) ? row : current, undefined)
}
export function payrollCommands(
  status:'draft'|'submitted'|'finalized',
  payment:'unpaid'|'paid',
  can:(capability:'payroll.prepare'|'payroll.approve'|'payroll.record-payment'|'payroll.payslip.view')=>boolean,
) {
  return {
    prepare: status==='draft' && can('payroll.prepare'),
    approve: status==='submitted' && can('payroll.approve'),
    payment: status==='finalized' && payment==='unpaid' && can('payroll.record-payment'),
    pdf: status==='finalized' && can('payroll.payslip.view'),
  }
}
export function payslipPath(id:number):string {
  if (!Number.isSafeInteger(id) || id<=0) throw new Error('Invalid payroll record.')
  return '/payroll/runs/'+id+'/payslip'
}
