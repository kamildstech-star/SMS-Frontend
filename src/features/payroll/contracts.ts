export type StaffOption = {id:number; name:string; employee_no:string; is_active:boolean}
export type PayrollOptions = {staff:StaffOption[]; currency:'PKR'; school_date:string; staff_truncated?:boolean}
export type SalaryComponent = {
  id:number; code:string; name:string; kind:'allowance'|'deduction'; is_active:boolean
}
export type SalaryLine = {component_id:number; code:string; name:string; kind:SalaryComponent['kind']; amount_paisa:number}
export type SalaryStructure = {id:number; staff_id:number; starts_on:string; base_paisa:number; items:SalaryLine[]; version:number}
export type PayrollStatus = 'draft'|'submitted'|'finalized'
export type PayrollRun = {
  id:number; staff_id:number; staff_name:string; employee_no:string; school_name:string
  month:string; structure_id:number; version:number; status:PayrollStatus
  base_paisa:number; allowances_paisa:number; deductions_paisa:number; net_paisa:number; items:(Omit<SalaryLine,'component_id'> & {component_id:number|null; source_policy_id?:number; source_calendar_days?:number})[]
  payment_status:'unpaid'|'paid'; paid_on:string|null; payment_reference:string|null; finalized_on:string|null
  currency:'PKR'; uses_extended_settlement?:boolean; created_by?:number; submitted_by?:number|null; return_reason?:string|null
}
export type PayrollReport = {
  currency:'PKR'; month:string; finalized_count:number; paid_count:number; unpaid_count:number; no_cash_count?:number
  base_paisa:number; allowances_paisa:number; deductions_paisa:number; net_paisa:number; paid_paisa:number; outstanding_paisa:number
}
