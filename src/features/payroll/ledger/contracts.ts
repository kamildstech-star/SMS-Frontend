export type LedgerTotals = {
  original_expense_paisa:number; correction_increase_paisa:number; correction_decrease_paisa:number
  adjusted_expense_paisa:number; advance_recovered_paisa:number; cash_paid_paisa:number
  outstanding_paisa:number; credit_paisa:number
}
export type LedgerSummary = LedgerTotals & {
  month:string; currency:'PKR'; run_count:number; advance_disbursed_in_month_paisa:number
  advance_recovered_in_month_paisa:number; salary_cash_paid_in_month_paisa:number
}
export type PayrollAdvance = {
  id:number; staff_id:number; amount_paisa:number; disbursed_on:string; reference:string
  recovered_paisa:number; outstanding_paisa:number
}
export type AdjustmentKind = 'advance_recovery'|'increase'|'decrease'
export type PayrollAdjustment = {
  id:number; run_id:number; staff_id:number; kind:AdjustmentKind; amount_paisa:number; advance_id:number|null
  reason:string; status:'pending'|'approved'|'rejected'; requested_on:string; decided_on:string|null; decision_reason:string|null
}
export type PayrollSettlement = {id:number;run_id:number;staff_id:number;amount_paisa:number;paid_on:string;reference:string}
export type RunLedger = LedgerTotals & {
  run_id:number; staff_id:number; month:string; currency:'PKR'; legacy_cash_paid_paisa:number
  settlement_cash_paid_paisa:number; adjustments:PayrollAdjustment[]; settlements:PayrollSettlement[]
}
