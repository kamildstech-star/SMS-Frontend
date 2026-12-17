export type CatalogRow = { id:number; code:string; name:string; is_active:boolean }
export type Staff = {
  id:number; name:string; employee_no:string; is_active:boolean; is_teaching_eligible:boolean
  department_id:number|null; designation_id:number|null; hired_on:string|null
}
export type AttendanceStatus = 'present'|'absent'|'late'|'leave'
export type StaffAttendance = {
  id:number; staff_id:number; staff_name:string; employee_no:string; on:string; status:AttendanceStatus; version:number
}
export type LeaveStatus = 'pending'|'approved'|'rejected'
export type StaffLeave = {
  id:number; staff_id:number; staff_name:string; leave_type_id:number; leave_type_name:string
  starts_on:string; ends_on:string; reason:string; status:LeaveStatus; review_reason:string|null; version:number
}
export const attendanceChoices: Array<{value:AttendanceStatus; label:string}> = [
  {value:'present',label:'Present'}, {value:'absent',label:'Absent'}, {value:'late',label:'Late'}, {value:'leave',label:'Approved leave'},
]
