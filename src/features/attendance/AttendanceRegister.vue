<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import { useSession } from '../../stores/session'
import { attendanceGet, attendanceWrite, type Options, type Register, type RegisterRow } from './api'
import { applyBulk, attendanceStatuses, changedMarks, countMarks, label, safeId, validDay, type AttendanceStatus, type Mark } from './model'
import { needsReload, useAttendanceRead, useEditGuard } from './state'
import AttendanceError from './AttendanceError.vue'
import AttendanceFields from './AttendanceFields.vue'

const props=defineProps<{sessionKey?:unknown}>()
const access=useSession()
const options=useAttendanceRead<Options>()
const source=useAttendanceRead<Register>()
const year=ref('')
const section=ref('')
const date=ref('')
const today=ref('')
const search=ref('')
const edits=ref<Record<number,Mark>>({})
const selected=ref(new Set<number>())
const pending=ref(false)
const writeError=shallowRef<unknown>()
const success=ref('')
const reloadRequired=ref(false)
const overrideReason=ref('')
const action=ref<'submit'|'lock'|'refresh'|'amend'|null>(null)
const target=shallowRef<RegisterRow>()
const revisedStatus=ref<AttendanceStatus|''>('')
const amendmentReason=ref('')
const register=source.value
const session=computed(()=>register.value?.session)
const dirty=computed(()=>changedMarks(register.value?.roster || [],edits.value))
const missingLeaveNote=computed(()=>register.value?.roster.some(row=>{
  const mark=shown(row)
  return mark.status==='leave' && !row.approved_leave && !mark.note?.trim()
}) || false)
const counts=computed(()=>countMarks(register.value?.roster || [],edits.value))
const editAllowed=computed(()=>!!session.value && session.value.status==='draft' && access.can('attendance.mark') && dayWritable.value)
const editable=computed(()=>editAllowed.value && !register.value?.roster_stale && !reloadRequired.value && !pending.value && !source.busy.value)
const dayWritable=computed(()=>!!(register.value && today.value && register.value.date<=today.value && register.value.year_status!=='closed'))
const holidayNeedsReason=computed(()=>!!register.value?.holiday && !session.value?.holiday_override_reason)
const holidayAllowed=computed(()=>!holidayNeedsReason.value || (access.can('attendance.override-holiday') && overrideReason.value.trim().length>0))
const visible=computed(()=>{
  const filter=search.value.trim().toLowerCase()
  return register.value?.roster.filter(row=>!filter || (row.student_name+' '+row.admission_no).toLowerCase().includes(filter)) || []
})
const warning='Leave the register without these unsaved changes? No changes are saved automatically.'
const confirmLeave=useEditGuard(()=>dirty.value.length>0 || pending.value || reloadRequired.value,warning)
const scopeError=ref('')
const overwriteText=computed(()=>action.value==='refresh' ? 'Refresh draft roster' : action.value==='submit' ? 'Submit attendance' : action.value==='lock' ? 'Lock attendance' : 'Request attendance correction')

function clearLocal(result?:Register) {
  edits.value={}
  selected.value=new Set()
  reloadRequired.value=false
  writeError.value=undefined
  success.value=''
  action.value=null
  if (result) source.value.value=result
}
async function loadOptions(initialize=false) {
  const filters={year_id:year.value,date:date.value}
  await options.load(signal=>attendanceGet('/attendance/options',filters,signal))
  const result=options.value.value
  if (!result) return
  today.value=result.today
  if (!date.value) date.value=result.today
  if (initialize && !year.value && result.default_year_id) {
    year.value=String(result.default_year_id)
    await loadOptions()
  }
}
function openSession(id:number) {
  source.load(signal=>attendanceGet('/attendance/sessions/'+id,{},signal)).then(()=>{
    const result=register.value
    if (!result) return
    year.value=String(result.year_id);section.value=String(result.section_id);date.value=result.date
    void loadOptions()
  })
}
function opening() {
  clearLocal()
  source.reset()
  const id=safeId(props.sessionKey)
  if (id) openSession(id)
  else void loadOptions(true)
}
watch(()=>props.sessionKey,opening,{immediate:true})
function change(field:'year'|'section'|'date',value:string,event?:Event) {
  const target={year,section,date}[field]
  if (target.value===value) return
  if (!confirmLeave()) {
    if (event) (event.target as HTMLInputElement).value=target.value
    // Re-render the selector back to the committed selection without retaining DOM-only edits.
    const element=document.getElementById(field==='year' ? 'at-register-year' : 'at-register-section') as HTMLSelectElement|null
    if (field!=='date' && element) element.value=target.value
    return
  }
  target.value=value
  if (field!=='section') { section.value='';void loadOptions() }
  clearLocal()
  search.value=''
  scopeError.value=''
  overrideReason.value=''
  source.reset()
}
function loadRegister() {
  if (!year.value || !section.value || !validDay(date.value)) {
    scopeError.value='Choose a valid date, academic year and section.'
    return
  }
  if (!confirmLeave()) return
  scopeError.value=''
  clearLocal()
  const filters={year_id:year.value,section_id:section.value,date:date.value}
  void source.load(signal=>attendanceGet('/attendance/register',filters,signal))
}
function reload() {
  if (pending.value || !confirmLeave()) return
  clearLocal()
  void source.load()
}
function shown(row:RegisterRow):Mark {return row.id===null ? row : edits.value[row.id] || row}
function mark(row:RegisterRow, status:AttendanceStatus|null, note?:string) {
  if (row.id===null || !editable.value) return
  const prior=shown(row)
  edits.value={...edits.value,[row.id]:{status,note:note===undefined ? (prior.status===status ? prior.note : null) : note}}
}
function select(row:RegisterRow,checked:boolean) {
  if (row.id===null || !editable.value) return
  if (checked) selected.value.add(row.id)
  else selected.value.delete(row.id)
}
function selectVisible() {
  const ids=visible.value.flatMap(row=>row.id===null ? [] : [row.id])
  const already=ids.every(id=>selected.value.has(id))
  for (const id of ids) { if (already) selected.value.delete(id);else selected.value.add(id) }
}
function bulk(event:Event,unmarkedOnly=false) {
  const input=event.target as HTMLSelectElement
  if (editable.value && register.value && attendanceStatuses.includes(input.value as AttendanceStatus))
    edits.value=applyBulk(register.value.roster,edits.value,selected.value,input.value as AttendanceStatus,unmarkedOnly)
  input.value=''
}
function markRemainingPresent() {
  if (editable.value && register.value) edits.value=applyBulk(register.value.roster,edits.value,selected.value,'present',true)
}
function prepareAmend(row:RegisterRow) {
  target.value=row
  revisedStatus.value=''
  amendmentReason.value=''
  writeError.value=undefined
  action.value='amend'
}
async function write(kind:'create'|'save'|'submit'|'lock'|'refresh'|'amend') {
  if (pending.value || reloadRequired.value) return
  const context=register.value
  if (!context) return
  const current=context.session
  pending.value=true
  writeError.value=undefined
  success.value=''
  try {
    const holiday=holidayNeedsReason.value && overrideReason.value.trim() ? {holiday_override_reason:overrideReason.value.trim()} : {}
    if (kind==='create') {
      const result=await attendanceWrite<Register>('/attendance/sessions','POST',{year_id:context.year_id,section_id:context.section_id,date:context.date,...holiday})
      clearLocal(result);success.value='Draft register opened.'
    } else if (kind==='amend' && target.value?.id && target.value.version && revisedStatus.value) {
      await attendanceWrite('/attendance/records/'+target.value.id+'/amend','POST',{expected_record_version:target.value.version,new_status:revisedStatus.value,reason:amendmentReason.value.trim()})
      action.value=null;success.value='Correction requested. Official attendance is unchanged until a separate reviewer approves it.'
    } else if (current && kind!=='amend') {
      const body={expected_version:current.version}
      const url='/attendance/sessions/'+current.id
      const result=kind==='save'
        ? await attendanceWrite<Register>(url,'PATCH',{...body,records:dirty.value,...holiday})
        : await attendanceWrite<Register>(url+'/'+kind,'POST',{...body,...((kind==='submit' || kind==='refresh') ? holiday : {})})
      clearLocal(result)
      success.value={
        save:'Draft changes saved.',submit:'Attendance submitted.',lock:'Official attendance locked.',refresh:result.roster_stale ? 'Available roster changes were refreshed.' : 'Draft roster refreshed. Review the register before submitting.',
      }[kind]
    }
  } catch (failure) {
    writeError.value=failure
    reloadRequired.value=needsReload(failure)
    if (reloadRequired.value) action.value=null
  } finally { pending.value=false }
}
function dismiss() {action.value=null;writeError.value=undefined}
function confirmAction() {
  const kind=action.value
  if (kind) void write(kind)
}
</script>

<template>
  <div class="at-stack">
    <section class="panel at-panel at-stack" aria-labelledby="at-register-heading">
      <div class="at-topline">
        <div><h2 id="at-register-heading">Daily register</h2><p class="at-note">Choose a school day and section. Opening a register never marks students or sends notifications.</p></div>
      </div>
      <form class="at-toolbar" @submit.prevent="loadRegister">
        <Field label="Attendance date" for-id="at-register-date" required hint="Uses the school’s local date." v-slot="{description}">
          <input id="at-register-date" type="date" :value="date" :disabled="pending" :aria-describedby="description" required @change="change('date',($event.target as HTMLInputElement).value,$event)" />
        </Field>
        <AttendanceFields prefix="at-register" :options="options.value.value" :year="year" :section="section" :busy="options.busy.value || pending" required @year="change('year',$event)" @section="change('section',$event)" />
        <button class="btn btn-secondary" :disabled="options.busy.value || source.busy.value || pending" type="submit">Open register</button>
      </form>
      <AttendanceError :error="options.error.value" retry @retry="loadOptions(!year)" />
      <p v-if="!options.busy.value && options.value.value && year && !options.value.value.sections.some(row=>String(row.year_id)===year)" class="at-note">No sections are available for your access on this date.</p>
      <Alert v-if="scopeError">{{ scopeError }}</Alert>
      <AttendanceError :error="source.error.value" retry @retry="reload" />
      <p v-if="source.busy.value" role="status" class="at-note">Loading register…</p>
    </section>

    <section v-if="register" class="panel at-panel at-stack" aria-labelledby="at-roster-heading">
      <div class="at-topline">
        <div><h2 id="at-roster-heading">{{ register.class_name }} · {{ register.section_name }}</h2><p class="at-note">{{ register.date }} · {{ register.year_name }} · {{ register.roster.length }} students<span v-if="session"> · Register #{{ session.id }}</span></p></div>
        <span class="at-badge" :data-state="session?.status">{{ session ? label(session.status) : 'Not opened' }}</span>
      </div>
      <Alert v-if="register.holiday" kind="info">
        School holiday: {{ register.holiday.name }}.<span v-if="session?.holiday_override_reason"> Recorded override: {{ session.holiday_override_reason }}</span>
        <span v-else-if="!access.can('attendance.override-holiday')"> Opening, saving or submitting a holiday register requires an authorized override.</span>
      </Alert>
      <Field v-if="holidayNeedsReason && dayWritable && (!session || session.status==='draft') && access.can('attendance.override-holiday') && (access.can('attendance.mark') || access.can('attendance.submit'))" label="Holiday override reason" for-id="at-holiday-reason" v-slot="{description}" hint="Required to open, save or submit the holiday register.">
        <input id="at-holiday-reason" v-model.trim="overrideReason" maxlength="500" :disabled="pending" :aria-describedby="description" />
      </Field>
      <Alert v-if="!dayWritable && (!session || session.status==='draft')" kind="info">This date is in the future or the academic year is closed. The register is read-only.</Alert>
      <Alert v-if="success" kind="success">{{ success }}</Alert>
      <AttendanceError v-if="!action" :error="writeError" />
      <Alert v-if="reloadRequired" kind="info">
        The last action did not confirm the current version. Reload before making changes. Nothing is replayed automatically.
        <button type="button" class="text-link ml-1" @click="reload">Reload register</button>
      </Alert>
      <Alert v-if="register.roster_stale && session?.status==='draft'" kind="info">Enrollment changed since this draft opened. An authorized marker must refresh the draft roster before saving or submitting.</Alert>
      <Alert v-if="register.roster_conflict && session?.status==='draft'" kind="info">A student still has a draft mark in their previous section. Refresh that section’s draft first, then retry here.</Alert>
      <div v-if="!session && dayWritable && access.can('attendance.mark')" class="at-actions">
        <button type="button" class="btn btn-primary" :disabled="pending || reloadRequired || !register.roster.length || !holidayAllowed" @click="write('create')">Open draft</button>
      </div>
      <p v-if="!register.roster.length" class="at-note">No students are enrolled in this section for the selected date.</p>

      <template v-if="register.roster.length">
        <div class="at-counters" aria-label="Register totals">
          <div v-for="(value,key) in counts" :key="key"><span>{{ label(key) }}</span><strong>{{ value }}</strong></div>
        </div>
        <div class="at-toolbar">
          <Field label="Find in this register" for-id="at-register-search">
            <input id="at-register-search" v-model="search" type="search" maxlength="100" />
          </Field>
          <button v-if="editable" type="button" class="btn btn-secondary" :disabled="counts.unmarked===0" @click="markRemainingPresent">Mark unmarked present</button>
          <button v-if="editable" type="button" class="btn btn-ghost" :disabled="!visible.length" @click="selectVisible">Toggle selection for visible students</button>
          <Field v-if="editable" label="Mark selected students" for-id="at-register-bulk">
            <select id="at-register-bulk" :disabled="!selected.size" @change="bulk($event)">
              <option value="">{{ selected.size }} selected · Choose status</option>
              <option v-for="status in attendanceStatuses" :key="status" :value="status">{{ label(status) }}</option>
            </select>
          </Field>
        </div>
        <p v-if="editable" class="at-note">“Mark unmarked present” skips students with approved leave. Marking selected students applies to everyone selected. Add a note for any leave without approval.</p>
        <p v-if="!visible.length" class="at-note">No students match this register search.</p>
        <ul v-else class="at-roster">
          <li v-for="row in visible" :key="row.student_id" class="at-roster-row">
            <div class="at-student">
              <label v-if="editable && row.id!==null" class="at-check">
                <input type="checkbox" :checked="selected.has(row.id)" @change="select(row,($event.target as HTMLInputElement).checked)" />
                <span class="sr-only">Select {{ row.student_name }} · {{ row.admission_no }}</span>
              </label>
              <div><strong>{{ row.student_name }}</strong><small>{{ row.admission_no }}</small><small v-if="row.approved_leave" class="at-hint">Approved leave</small></div>
            </div>
            <template v-if="editable && row.id!==null">
              <Field label="Status" :for-id="'at-mark-'+row.id">
                <select :id="'at-mark-'+row.id" :value="shown(row).status || ''" :aria-label="'Status for '+row.student_name+' · '+row.admission_no" @change="mark(row,(($event.target as HTMLSelectElement).value || null) as AttendanceStatus|null)">
                  <option value="">Unmarked</option>
                  <option v-for="status in attendanceStatuses" :key="status" :value="status">{{ label(status) }}</option>
                </select>
              </Field>
              <Field label="Note" :for-id="'at-note-'+row.id" :required="shown(row).status==='leave' && !row.approved_leave">
                <input :id="'at-note-'+row.id" :value="shown(row).note || ''" :disabled="!shown(row).status" maxlength="500" :aria-label="'Note for '+row.student_name+' · '+row.admission_no" @input="mark(row,shown(row).status,($event.target as HTMLInputElement).value)" />
              </Field>
            </template>
            <div v-else class="at-record">
              <span class="at-badge" :data-state="shown(row).status">{{ label(shown(row).status) }}</span>
              <span v-if="row.original_status && row.original_status!==row.status" class="at-note">Originally {{ label(row.original_status).toLowerCase() }}</span>
              <span v-if="row.note" class="at-note">{{ row.note }}</span>
            </div>
            <button v-if="session && session.status!=='draft' && row.id && row.status && access.can('attendance.correct')" class="btn btn-ghost btn-small" type="button" :aria-label="'Request correction for '+row.student_name+' · '+row.admission_no" :disabled="pending || reloadRequired" @click="prepareAmend(row)">Request correction</button>
          </li>
        </ul>
      </template>

      <div v-if="session" class="at-actions">
        <button v-if="editAllowed && register.roster_stale" type="button" class="btn btn-secondary" :disabled="pending || reloadRequired || !holidayAllowed" @click="action='refresh'">Refresh draft roster</button>
        <button v-if="editAllowed && !register.roster_stale" type="button" class="btn btn-primary" :disabled="!editable || !dirty.length || !holidayAllowed || missingLeaveNote" @click="write('save')">Save draft</button>
        <button v-if="session.status==='draft' && dayWritable && access.can('attendance.submit')" type="button" class="btn btn-secondary" :disabled="pending || reloadRequired || !!register.roster_stale || !!dirty.length || !!counts.unmarked || !register.roster.length || !holidayAllowed" @click="action='submit'">Submit attendance</button>
        <button v-if="session.status==='submitted' && access.can('attendance.lock')" type="button" class="btn btn-secondary" :disabled="pending || reloadRequired" @click="action='lock'">Lock attendance</button>
        <p v-if="editable && missingLeaveNote" class="at-note">Add a note for each leave mark without an approved request.</p>
        <p v-if="dirty.length" role="status" class="at-note">{{ dirty.length }} unsaved {{ dirty.length===1 ? 'change' : 'changes' }}. Save before submitting.</p>
        <p v-else-if="session.status==='draft' && counts.unmarked" class="at-note">Mark every student before submitting.</p>
      </div>
    </section>

    <RegistryDialog :open="action!==null" :title="overwriteText" :busy="pending" @close="dismiss">
      <form class="at-stack" @submit.prevent="confirmAction">
        <AttendanceError :error="writeError" />
        <template v-if="action==='amend' && target">
          <p class="at-note">{{ target.student_name }} · {{ target.admission_no }} · {{ register?.date }} · Current: {{ label(target.status) }}</p>
          <Field label="Corrected status" for-id="at-revised-status" required>
            <select id="at-revised-status" v-model="revisedStatus" required :disabled="pending">
              <option value="">Choose a status</option>
              <option v-for="status in attendanceStatuses.filter(status=>status!==target?.status)" :key="status" :value="status">{{ label(status) }}</option>
            </select>
          </Field>
          <Field label="Correction reason" for-id="at-amendment-reason" required>
            <textarea id="at-amendment-reason" v-model.trim="amendmentReason" rows="3" maxlength="500" required :disabled="pending" />
          </Field>
          <p class="at-note">Another authorized staff member must review this request. The original attendance remains in the audit trail.</p>
        </template>
        <template v-else>
          <p class="at-note">{{ register?.class_name }} · {{ register?.section_name }} · {{ register?.date }}</p>
          <p v-if="action==='submit'">This publishes the saved register as official, including {{ counts.absent }} absent. Changes after submission must go through a correction request.</p>
          <p v-else-if="action==='lock'">This locks the official register. Approved corrections can still be recorded without overwriting the original.</p>
          <p v-else>Refresh with the enrollment roster for this date. Continuing students keep their saved marks. New students start unmarked, and departed students’ draft entries are removed.</p>
        </template>
        <div class="at-actions">
          <button class="btn btn-secondary" type="button" :disabled="pending" @click="dismiss">Cancel</button>
          <button class="btn btn-primary" type="submit" :disabled="pending || (action==='amend' && (!revisedStatus || !amendmentReason))">{{ pending ? 'Saving…' : overwriteText }}</button>
        </div>
      </form>
    </RegistryDialog>
  </div>
</template>
