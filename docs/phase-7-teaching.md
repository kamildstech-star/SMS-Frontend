# Phase 7 | Timetable, Homework & Teacher Portal

The staff workspace uses the matching Laravel Phase 7 backend over the existing
same-origin Sanctum session. No workload data or private attachments are stored
in browser persistence.

- **Timetable** (`timetable.view`): choose an academic year, date in the
  week, class/section and/or teacher. Print the current visible timetable.
  `timetable.manage` is required to configure rooms, periods and breaks,
  recurring slots and dated teacher cover. Edits and endings use an effective date while keeping earlier weeks printable. A future cover on or after the cutoff must be reconciled before changing the template. Usual teaching assignments do not
  change when a substitute is assigned.
- **Homework** (`homework.view`): filter assignments and open a single record.
  `homework.manage` is required to make scoped drafts, edit them, upload private
  PDF/JPEG/PNG attachments, publish or close assignments, and record offline
  dates, feedback or optional scores. Completion shows server-verified received, pending, reviewed and late counts against the frozen roster. Late status comes from Laravel. Student
  self-service submission, family access and external announcements are not
  enabled; those need verified account linking in Phase 8.
- **Teacher workspace** (`teacher_workspace.view`): server-scoped My Classes,
  My Students, timetable and homework. Attendance and exam shortcuts are shown
  only when the respective existing permissions are granted. A bounded roster
  states when not all assigned students are shown.

Timetable and homework changes use the server for validation; a conflict or
uncertain write is not automatically replayed. Return to the latest data and
check whether the write succeeded before attempting a new one.

Run `npm test`, `npm run typecheck` and `npm run build`. For a complete
browser rehearsal, use only fictional staff, rooms, classes and students. With
a delegated teacher, verify My Classes and My Students, scoped homework
publishing, an offline receipt late/on-time decision and the existing
attendance/marks links. Use a timetable manager to add a room, period, slot and
dated substitute, and confirm an overlapping teacher/room is rejected.
