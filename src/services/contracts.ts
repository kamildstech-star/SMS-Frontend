export interface School { id: number; name: string }
export interface User {
  id: number
  name: string
  email: string
  is_active: boolean
  role_ids: number[]
}
export interface SessionUser extends User {
  school_id: number
  is_school_admin?: boolean
  school: School
  permissions: string[]
}
export interface Role {
  id: number
  name: string
  slug?: string
  is_system?: boolean
  permission_ids: number[]
}
export interface Permission {
  id: number
  name: string
  slug?: string
  label?: string
}
export interface Settings {
  school_name: string
  timezone: string
  currency: string
  office_email?: string | null
  office_phone?: string | null
  office_address?: string | null
}
export interface Resource<T> { data: T }
export interface Page<T> extends Resource<T[]> {
  meta: { current_page: number; last_page: number; total: number; from: number | null; to: number | null }
}
export interface UserInput {
  name: string
  email: string
  role_ids?: number[]
  is_active: boolean
  password?: string
  password_confirmation?: string
}
export interface RoleInput { name: string; permission_ids: number[] }

export type Capability =
  | 'users.view' | 'users.create' | 'users.update'
  | 'roles.view' | 'roles.create' | 'roles.update'
  | 'settings.view' | 'settings.update'
  | 'academics.view' | 'academics.manage' | 'academics.years.activate' | 'academics.years.close'
  | 'admissions.view' | 'admissions.manage' | 'admissions.review' | 'admissions.approve' | 'admissions.reject'
  | 'students.view' | 'students.create' | 'students.update' | 'students.import'
  | 'enrollments.manage' | 'enrollments.transfer' | 'enrollments.withdraw' | 'enrollments.graduate'
  | 'guardians.view' | 'guardians.manage' | 'guardians.links.manage' | 'guardians.links.verify'
  | 'documents.view' | 'documents.manage'
  | 'fees.view' | 'fees.configure' | 'fees.generate' | 'fees.collect' | 'fees.bank.record'
  | 'stripe.testing.view'
  | 'reports.view' | 'reports.export' | 'reports.student-documents.view' | 'reports.student-documents.issue'
  | 'fees.adjust' | 'fees.reverse' | 'fees.refunds.request' | 'fees.refunds.approve' | 'fees.refunds.settle' | 'fees.reconcile'

  | 'attendance.view' | 'attendance.all' | 'attendance.mark' | 'attendance.submit' | 'attendance.lock'
  | 'attendance.correct' | 'attendance.correct.review' | 'attendance.leave.request' | 'attendance.leave.review'
  | 'attendance.reports' | 'attendance.override-holiday'
  | 'exams.view' | 'exams.manage' | 'exams.mark' | 'exams.submit' | 'exams.approve' | 'exams.publish' | 'exams.results' | 'exams.all'
  | 'promotions.view' | 'promotions.manage'
  | 'timetable.view' | 'timetable.manage'
  | 'homework.view' | 'homework.manage' | 'homework.all'
  | 'teacher_workspace.view'
  | 'portal.view' | 'portal.identity.manage' | 'portal.communicate.manage' | 'portal.announcements.view'
  | 'hr.staff.view' | 'hr.staff.manage' | 'hr.attendance.view' | 'hr.attendance.manage'
  | 'hr.leave.view' | 'hr.leave.manage' | 'hr.leave.approve'
  | 'payroll.view' | 'payroll.configure' | 'payroll.prepare' | 'payroll.approve' | 'payroll.record-payment' | 'payroll.payslip.view'
  | 'hr.leave.policy' | 'payroll.ledger.view' | 'payroll.advance.record' | 'payroll.adjustment.request' | 'payroll.adjustment.approve'
  | 'library.view' | 'library.manage' | 'library.policy.manage' | 'transport.view' | 'transport.manage' | 'transport.reconcile'
  | 'inventory.view' | 'inventory.manage' | 'operations.view' | 'operations.manage'
  | 'operations.expenses.view' | 'operations.expenses.record' | 'operations.expenses.approve'
  | 'operations.discipline.view' | 'operations.discipline.manage'
