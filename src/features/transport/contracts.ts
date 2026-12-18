export type Direction = 'inbound' | 'outbound'
export type Kind = 'vehicles' | 'drivers' | 'routes' | 'stops'
export interface Option { id: number; name: string; code?: string }
export interface CatalogRow extends Option {
  registration_no?: string; seats?: number; safety_valid_until?: string | null
  staff_id?: number | null; license_valid_until?: string; is_active?: boolean
  direction?: Direction; position?: number; route_id?: number
}
export interface Run {
  id: number; route_id: number; vehicle_id: number; driver_id: number; code: string
  starts_on: string; ends_on: string; starts_at: string; ends_at: string
  route_name: string; vehicle_name: string; driver_name: string; direction: Direction
  seat_capacity: number; monthly_fee_paisa: number; version: number; driver_staff_inactive?: boolean
}
export interface Seat {
  id: number; run_id: number; route_id: number; enrollment_id: number
  student_name: string; admission_no: string; route_name: string; run_code: string
  pickup_name: string; dropoff_name: string; starts_on: string; ends_on: string
  enrollment_ends_on: string | null; direction: Direction; monthly_fee_paisa: number; version: number
}
export interface Enrollment {
  id: number; student_name: string; admission_no: string; year_name: string
}
export interface Period { id: number; month: string; cutoff_on: string; year_name: string }
export interface FeeRow {
  enrollment_id: number; student_name: string; admission_no: string; invoice_no: string | null
  status: 'matched' | 'duplicate_lines' | 'charge_without_allocation' | 'missing_invoice' | 'missing_line' | 'amount_mismatch'
  expected_paisa: number; billed_paisa: number; difference_paisa: number
}
export interface FeeSummary {
  month: string; cutoff_on: string; fee_head: string; compared: number
  expected_paisa: number; billed_paisa: number; difference_paisa: number
}
export function toPaisa(value: string) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(value)) return null
  const [whole = '', decimal = ''] = value.split('.')
  const result = Number(whole) * 100 + Number(decimal.padEnd(2, '0'))
  return result <= 9_000_000_000 ? result : null
}
export const pkr = (paisa: number) => 'PKR ' + new Intl.NumberFormat('en-PK', {minimumFractionDigits:2, maximumFractionDigits:2}).format(paisa / 100)
