export type Identified = { id: number; name: string }
export type Year = Identified & { starts_on: string; ends_on: string; status: 'planned' | 'open' | 'closed' }
export type Section = Identified & { year_class_id: number; class_name: string }
export type Course = Identified & { year_class_id: number }
export type Room = Identified & { code: string; is_active: boolean }
export type Period = Identified & { starts_at: string; ends_at: string; is_break: boolean; is_active: boolean }
export type TeachingOptions = {
  today: string; current_year_id: number | null; year_id: number | null; years: Year[]; sections: Section[];
  courses: Course[]; teachers: Identified[]; rooms: Room[]; periods: Period[]
}
export type SlotInput = {
  year_id: number; section_id: number; class_subject_id: number; teacher_id: number;
  room_id: number; period_id: number; weekday: number
}
export type Substitution = { id: number; on: string; teacher_id: number; teacher_name: string; reason: string }
export type Slot = SlotInput & {
  id: number; starts_at: string; ends_at: string; section_name: string; class_name: string;
  subject_name: string; teacher_name: string; room_name: string; period_name: string;
  version: number; occurrence_on?: string; effective_from?: string; effective_until?: string | null; substitution: Substitution | null
}
export type HomeworkStatus = 'draft' | 'published' | 'closed'
export type Attachment = { id: number; name: string; size: number; mime: string }
export type HomeworkInput = {
  year_id: number; section_id: number; class_subject_id: number; title: string; instructions: string; due_on: string
}
export type HomeworkCompletion = { total: number; not_received: number; received: number; reviewed: number; late: number }
export type Homework = HomeworkInput & {
  id: number; section_name: string; class_name: string; subject_name: string; status: HomeworkStatus;
  version: number; published_on: string | null; attachments: Attachment[]; completion?: HomeworkCompletion | null
}
export type TeacherClass = Identified & { class_name: string; subjects: string[]; student_count: number }
export type TeacherStudent = Identified & { admission_no: string; section_id: number; class_name: string; section_name: string }
export type TeacherWorkspace = {
  today: string; on: string; year_id: number | null; classes: TeacherClass[]; student_total: number; students: TeacherStudent[]; schedule: Slot[]; homework: Homework[]
}
export type Submission = {
  student_id: number; student_name: string; admission_no: string;
  status: 'not_received' | 'received' | 'reviewed'; source?: 'online'|'offline'|null; received_on: string | null; late: boolean;
  feedback: string | null; score: number | null
}
