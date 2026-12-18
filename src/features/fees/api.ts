import { ApiError, api } from '../../services/request'

const base = '/api/v1'
export type Filters = Record<string, string | number | boolean | null | undefined>
export type Meta = { current_page: number; last_page: number; total: number; per_page: number }
export type FeePage<T> = { data: T[]; meta: Meta }

function query(params: Filters) {
  const values = new URLSearchParams()
  for (const [key,value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== '') values.set(key, String(value))
  }
  const text = values.toString()
  return text ? '?' + text : ''
}

export async function feeGet<T>(path: string, filters: Filters = {}, signal?: AbortSignal): Promise<T> {
  return (await api<{data:T}>(base + path + query(filters), 'GET', undefined, {signal})).data
}

export async function feeList<T>(path: string, filters: Filters = {}, signal?: AbortSignal): Promise<FeePage<T>> {
  const response = await api<{data:T[];meta?:Meta}>(base + path + query(filters), 'GET', undefined, {signal})
  if (!Array.isArray(response.data)) throw new Error('The school server did not return a list.')
  return response.meta ? { data: response.data, meta: response.meta } : { data: response.data, meta: {current_page:1,last_page:1,total:response.data.length,per_page:response.data.length} }
}

export async function feeWrite<T>(path: string, payload: unknown, method: 'POST' | 'PATCH' = 'POST'): Promise<T> {
  const reply = await api<{data:T}>(base + path, method, payload)
  if (!reply || !reply.data || typeof reply.data !== 'object') {
    // A write could have committed before this invalid response reached the browser.
    throw new ApiError(502, 'The server did not confirm the posted result.')
  }
  return reply.data
}

export type Year = { id:number; name:string; code?:string; starts_on:string; ends_on:string; status?:string; is_current?:boolean }
export type Offering = { id:number; year_id:number; name?:string; class_name?:string; code?:string; is_active?:boolean }
export type FeeStudent = { id:number; name:string; admission_no:string }
export type FeeEnrollment = { id:number; year_id:number; year_class_id?:number; year_name?:string; class_name?:string; section_name?:string; starts_on?:string; ends_on?:string|null; status?:string }
export type FeeOptions = { today:string; default_year_id?:number|null; student_meta?:Meta; years:Year[]; year_classes:Offering[]; students:FeeStudent[]; enrollments:FeeEnrollment[] }
export type FeeHead = {id:number;code:string;name:string;is_active:boolean}
export type PlanItem = {fee_head_id:number;amount_paisa:number;label?:string;fee_head_name?:string}
export type FeePlan = {id:number;year_id:number;year_class_id:number;name:string;class_name?:string;starts_on:string;late_fee_paisa:number;items?:PlanItem[];total_paisa?:number}
export type FeeAssignment = {id:number;enrollment_id:number;fee_structure_id:number;structure_name?:string;starts_on:string}
export type FeeAwardKind = 'concession' | 'scholarship'
export type FeeConcession = {id:number;kind?:FeeAwardKind;enrollment_id:number;starts_on:string;ends_on?:string|null;amount_paisa:number;reason?:string}
export type Invoice = {id:number;invoice_no:string;student_id:number;student_name:string;admission_no:string;class_name:string;section_name:string;year_id:number;year_class_id:number;enrollment_id:number;month:string;cutoff_on:string;due_on:string;issued_paisa:number;discount_paisa:number;adjustments_paisa:number;net_paid_paisa:number;balance_paisa:number;late_fee_paisa:number;late_applied:boolean;items?: {id?:number;label:string;amount_paisa:number;discount_paisa?:number}[]}
export type Generation = {eligible_count:number;existing_count:number;missing_plan_count:number;total_paisa:number;invoice_ids?:number[];preview_token?:string|null;missing_offering_ids?:number[];period_id?:number|null;transport?:{fee_head_id:number;fee_head:string;charged_invoice_count:number;total_paisa:number};created_count?:number;issued_count?:number;replayed?:boolean}
export type Allocation = {id:number;invoice_id:number;invoice_no?:string;month?:string;amount_paisa:number;reversed_paisa?:number;remaining_paisa?:number;reserved_paisa?:number;refundable_paisa?:number}
export type RefundAllocation = {allocation_id:number;invoice_id:number;invoice_no?:string;month?:string;amount_paisa:number}
export type FeePayment = {id:number;student_id:number;student_name?:string;admission_no?:string;receipt_no:string;amount_paisa:number;method:'cash'|'bank';business_date:string;reversed_paisa?:number;bank_channel?:string|null;bank_reference?:string|null;allocations?:Allocation[];status?:string;legacy_refund_pending?:boolean}
export type FeeAdjustment = {id:number;invoice_id:number;amount_paisa:number;kind:string;reason?:string;created_at?:string}
export type FeeRefund = {id:number;payment_id:number;receipt_no?:string;amount_paisa:number;reason:string;status:'requested'|'approved'|'rejected'|'settled';requested_by:number;approved_by?:number|null;settlement_reference?:string|null;allocations?:RefundAllocation[];requires_allocation_review?:boolean}
export type FeeShift = {id:number;cashier_id:number;cashier_name?:string;business_date:string;status:'open'|'closed';opening_paisa:number;cash_collected_paisa:number;cash_refunded_paisa:number;cash_corrected_paisa:number;expected_paisa:number;counted_paisa?:number|null;variance_paisa?:number|null}

export function feeEnvelope<T>(path:string, filters:Filters={}, signal?:AbortSignal) {
  return api<{data:T;meta?:Meta}>(base + path + query(filters),'GET',undefined,{signal})
}
