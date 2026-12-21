import { api } from '../../services/request'
import type { Resource } from '../../services/contracts'
import { validRecordId, type TestPaymentState } from './model'

export type TestOutcome = {receipt_no:string|null;reason:string|null;simulated_balance_paisa:0|null}
export type TestAttempt = {
  id:number; invoice_id:number; invoice_no:string; amount_paisa:number; currency:'PKR'
  status:TestPaymentState; created_at:string; checkout_url:string|null; outcome?:TestOutcome|null
}
export type TestEligibleInvoice = {id:number;invoice_no:string;balance_paisa:number}
export type FamilyTestPayments = {enabled:boolean;attempts:TestAttempt[];eligible_invoices:TestEligibleInvoice[]}
export type FinanceTestAttempt = Omit<TestAttempt,'checkout_url'> & {student_id:number}
export type FinanceTestPayments = {
  data:FinanceTestAttempt[]
  meta:{current_page:number;last_page:number;total:number;per_page:number}
  totals:{simulated_paisa:number;unapplied_paisa:number;pending_count:number}
}
const parentPath=(child:number)=>'/api/v1/portal/children/'+validRecordId(child)+'/stripe-payments'
export async function readTestPayments(child:number, signal?:AbortSignal) {
  return (await api<Resource<FamilyTestPayments>>(parentPath(child),'GET',undefined,{signal})).data
}
export async function prepareTestCheckout(child:number, invoice:number, requestKey:string, signal?:AbortSignal) {
  const path=parentPath(child)+'/'+validRecordId(invoice)
  return (await api<Resource<TestAttempt>>(path,'POST',{request_key:requestKey},{signal})).data
}
export function reconcileTestPayments(page:number,status:TestPaymentState|'',signal?:AbortSignal) {
  const filter={page:String(validRecordId(page)),per_page:'25',...(status?{status}:{})}
  return api<FinanceTestPayments>('/api/v1/stripe-sandbox/reconciliation?'+new URLSearchParams(filter),
    'GET',undefined,{signal})
}

export type TestRefundEvidence = {
  id:number; refund_id:string; amount_paisa:number; currency:'PKR'; provider_created_at:string; recorded_at:string
}
export type TestRefundRegister = {
  attempt_id:number; currency:'PKR'; captured_paisa:number; reconciled_refund_paisa:number;
  net_test_captured_paisa:number; can_reconcile:boolean; refunds:TestRefundEvidence[]
}
const refundsPath=(attempt:number)=>'/api/v1/stripe-sandbox/reconciliation/'+validRecordId(attempt)+'/refunds'
export async function readTestRefunds(attempt:number, signal?:AbortSignal) {
  return (await api<Resource<TestRefundRegister>>(refundsPath(attempt),'GET',undefined,{signal})).data
}
export async function recordTestRefund(attempt:number, refundId:string) {
  return (await api<Resource<TestRefundEvidence>>(refundsPath(attempt),'POST',{refund_id:refundId})).data
}
