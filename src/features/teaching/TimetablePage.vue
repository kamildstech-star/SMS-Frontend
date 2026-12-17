<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import RegistryDialog from '../registry/RegistryDialog.vue'
import { useAttendanceRead, useEditGuard } from '../attendance/state'
import { useSession } from '../../stores/session'
import { dateInSchoolWeek, inYear, parseId, timetableEffectiveMinimum, weekdays } from './model'
import { getOptions, getSlots, removeSlot, savePeriod, saveRoom, saveSlot, setSubstitution, teachingError, useTeachingMutation } from './api'
import type { Period, Room, Slot, SlotInput, TeachingOptions } from './contracts'
import SlotTable from './SlotTable.vue'
import '../registry/registry.css'
import './teaching.css'

const session = useSession()
const canManage = computed(() => session.can('timetable.manage'))
const options = useAttendanceRead<TeachingOptions>()
const rows = useAttendanceRead<Slot[]>()
const selected = reactive({year_id: undefined as number | undefined, on:'', section_id:undefined as number | undefined, teacher_id:undefined as number | undefined})
const applied = shallowRef<typeof selected>()
const basis = shallowRef<TeachingOptions>()
const year = computed(() => basis.value?.years.find(y => y.id === selected.year_id))
const printedYear = computed(() => basis.value?.years.find(y => y.id === applied.value?.year_id))
const canChangeSlots = computed(()=>canManage.value && !!printedYear.value && printedYear.value.status!=='closed')
const weekLabel = computed(() => applied.value ? dateInSchoolWeek(applied.value.on,1)+' to '+dateInSchoolWeek(applied.value.on,7) : '')
const filterLabel = computed(() => {
  const val = applied.value
  const section = basis.value?.sections.find(x=>x.id===val?.section_id)
  const teacher = basis.value?.teachers.find(x=>x.id===val?.teacher_id)
  return [section ? section.class_name+' · '+section.name : undefined, teacher?.name].filter(Boolean).join(' / ') || 'All permitted classes'
})
const scopeError = ref('')
const dialog = ref<'slot'|'room'|'period'|'remove'|'substitute'|'restore'|null>(null)
const prior = shallowRef<Slot>()
const effectiveOn = ref('')
function earliest(row?:Slot) {
  return timetableEffectiveMinimum(basis.value?.today ?? '',printedYear.value?.starts_on ?? '',row?.effective_from)
}
const effectiveMinimum = computed(()=>earliest(prior.value))
function canRevise(row:Slot) {
  const min=earliest(row)
  return inYear(min,printedYear.value) && (!row.effective_until || min<row.effective_until)
}
const catalogId = ref<number>()
const emptySlot = () => ({year_id:0, section_id:0, class_subject_id:0,teacher_id:0,room_id:0,period_id:0,weekday:1})
const draft = reactive<SlotInput>(emptySlot())
const room = reactive({code:'',name:'',is_active:true})
const period = reactive({name:'',starts_at:'',ends_at:'',is_break:false,is_active:true})
const substitute = reactive({teacher_id:0,reason:''})
const subDate = computed(() => prior.value && applied.value ? prior.value.occurrence_on ?? dateInSchoolWeek(applied.value.on,prior.value.weekday) : '')
const courses = computed(() => {
  const section = basis.value?.sections.find(s=>s.id===draft.section_id)
  return basis.value?.courses.filter(c=>c.year_class_id===section?.year_class_id) ?? []
})
const operation = useTeachingMutation(reload, ()=>{dialog.value=null})
const busy = operation.busy
const writeError = operation.error
const success = operation.success
useEditGuard(()=>busy.value,'A timetable update is still in progress. Leave and check the saved state before retrying?')
const dialogTitle = computed(() => ({slot:prior.value?'Edit teaching slot':'Add teaching slot',room:catalogId.value?'Edit room':'Add room',period:catalogId.value?'Edit period':'Add period',remove:'End recurring teaching slot',substitute:'Set dated substitution',restore:'Remove dated substitution'}[dialog.value ?? 'slot']))

async function loadOptions(date?: string, yearId?: number) {
  await options.load(signal=>getOptions({on:date,year_id:yearId},signal))
  const result=options.value.value
  if (result) basis.value=result
  return result
}
async function init() {
  scopeError.value=''
  applied.value=undefined
  basis.value=undefined
  rows.reset()
  const result=await loadOptions()
  if (!result) return
  selected.year_id=result.year_id ?? result.current_year_id ?? result.years[0]?.id
  selected.section_id=undefined
  selected.teacher_id=undefined
  chooseDate()
  if (selected.year_id) await apply()
}
function chooseDate() {
  const candidate = basis.value?.today ?? ''
  selected.on = inYear(candidate,year.value) ? candidate : year.value?.starts_on ?? candidate
}
function onYear(event: Event) {
  selected.year_id = parseId((event.target as HTMLSelectElement).value)
  selected.section_id = undefined
  selected.teacher_id = undefined
  chooseDate()
  void apply()
}
async function apply() {
  scopeError.value=''
  if (!selected.year_id || !inYear(selected.on,year.value)) {
    scopeError.value='Select an academic year and a date in that year.'
    return
  }
  const next={...selected}
  applied.value=undefined
  rows.reset()
  await loadOptions(next.on,next.year_id)
  if (!options.value.value) return
  if (!basis.value?.sections.some(x=>x.id===next.section_id)) selected.section_id=next.section_id=undefined
  if (!basis.value?.teachers.some(x=>x.id===next.teacher_id)) selected.teacher_id=next.teacher_id=undefined
  applied.value=next
  await rows.load(signal=>getSlots(next,signal))
}
async function reload() {
  if (!applied.value) { await init(); return }
  const context={...applied.value}
  await loadOptions(context.on,context.year_id)
  await rows.load(signal=>getSlots(context,signal))
}
function openSlot(row?:Slot) {
  if (!applied.value?.year_id) return
  operation.clear()
  prior.value=row
  effectiveOn.value=earliest(row)
  Object.assign(draft,row ? {year_id:row.year_id,section_id:row.section_id,class_subject_id:row.class_subject_id,teacher_id:row.teacher_id,room_id:row.room_id,period_id:row.period_id,weekday:row.weekday} :
    {...emptySlot(),year_id:applied.value.year_id,section_id:applied.value.section_id ?? 0,teacher_id:applied.value.teacher_id ?? 0})
  dialog.value='slot'
}
function openCatalog(kind:'room'|'period', row?:Room|Period) {
  operation.clear()
  prior.value=undefined
  catalogId.value=row?.id
  if (kind==='room') Object.assign(room, row && 'code' in row ? {code:row.code,name:row.name,is_active:row.is_active} : {code:'',name:'',is_active:true})
  if (kind==='period') Object.assign(period,row && 'starts_at' in row ? {name:row.name,starts_at:row.starts_at.slice(0,5),ends_at:row.ends_at.slice(0,5),is_break:row.is_break,is_active:row.is_active} : {name:'',starts_at:'',ends_at:'',is_break:false,is_active:true})
  dialog.value=kind
}
function openAction(mode:'remove'|'substitute'|'restore', row:Slot) {
  operation.clear()
  prior.value=row
  if (mode==='remove') effectiveOn.value=earliest(row)
  substitute.teacher_id=row.substitution?.teacher_id ?? 0
  substitute.reason=row.substitution?.reason ?? ''
  dialog.value=mode
}
async function submit() {
  const mode=dialog.value
  const row=prior.value
  if (mode==='period' && period.starts_at>=period.ends_at) {writeError.value='The end time must be later than the start time.';return}
  if (mode==='slot' && [draft.section_id,draft.class_subject_id,draft.teacher_id,draft.room_id,draft.period_id].some(x=>!parseId(x))) {writeError.value='Select a class, subject, teacher, room and period.';return}
  if ((mode==='slot'||mode==='remove') && (!inYear(effectiveOn.value,printedYear.value) || effectiveOn.value<effectiveMinimum.value
      || (row?.effective_until && effectiveOn.value>=row.effective_until))) {
    writeError.value='Select an effective date within the remaining slot and academic year.'
    return
  }
  const ok = await operation.run(async () => {
    if (mode==='slot') await saveSlot({...draft},effectiveOn.value,row)
    if (mode==='room') await saveRoom({...room},catalogId.value)
    if (mode==='period') await savePeriod({...period},catalogId.value)
    if (mode==='remove' && row) await removeSlot(row,effectiveOn.value)
    if (mode==='substitute' && row && subDate.value) await setSubstitution(row,{on:subDate.value,...substitute})
    if (mode==='restore' && row && subDate.value) await setSubstitution(row,{on:subDate.value})
  }, mode==='remove'?'Slot end saved.':mode==='restore'?'Substitution removed.':mode==='substitute'?'Substitution saved.':'Timetable settings saved.')
  if (ok) dialog.value=null
}
function printTimetable() { window.print() }
onMounted(init)
</script>
<template>
  <div class="teach-stack teach-printable">
    <PageHeading section="ACADEMICS" title="Timetable" description="View weekly teaching slots and manage dated cover for a normal lesson." />
    <section class="panel teach-panel teach-no-print" aria-label="Timetable filters">
      <form class="teach-grid" @submit.prevent="apply">
        <Field label="Academic year" for-id="tt-year" required><select id="tt-year" required :disabled="options.busy.value" :value="selected.year_id ?? ''" @change="onYear"><option value="" disabled>Select year</option><option v-for="y in basis?.years" :key="y.id" :value="y.id">{{ y.name }}</option></select></Field>
        <Field label="Date in week" for-id="tt-date" required><input id="tt-date" v-model="selected.on" :disabled="options.busy.value || busy" type="date" :min="year?.starts_on" required /></Field>
        <Field label="Class and section" for-id="tt-section"><select id="tt-section" v-model.number="selected.section_id" :disabled="options.busy.value || busy"><option :value="undefined">All permitted classes</option><option v-for="s in basis?.sections" :key="s.id" :value="s.id">{{ s.class_name }} · {{ s.name }}</option></select></Field>
        <Field label="Teacher" for-id="tt-teacher"><select id="tt-teacher" v-model.number="selected.teacher_id" :disabled="options.busy.value || busy"><option :value="undefined">All permitted teachers</option><option v-for="t in basis?.teachers" :key="t.id" :value="t.id">{{ t.name }}</option></select></Field>
        <button type="submit" class="btn btn-secondary" :disabled="!selected.year_id || options.busy.value || rows.busy.value || busy">Show timetable</button>
      </form>
      <Alert v-if="scopeError">{{ scopeError }}</Alert>
      <Alert v-if="options.error.value">{{ teachingError(options.error.value) }} <button type="button" class="text-link" @click="basis?apply():init()">Retry options</button></Alert>
      <p v-if="basis && !basis.years.length" class="teach-muted">Configure an academic year before creating teaching slots.</p>
      <Alert v-if="writeError && !dialog">{{ writeError }}</Alert>
      <Alert v-if="success" kind="success">{{ success }}</Alert>
    </section>
    <section class="panel teach-panel" aria-labelledby="tt-view-title">
      <div class="teach-toolbar teach-between">
        <div><h2 id="tt-view-title">Weekly schedule</h2><p v-if="applied" class="teach-muted">{{ printedYear?.name }} · {{ weekLabel }} · {{ filterLabel }}</p></div>
        <div class="teach-toolbar teach-no-print">
          <button v-if="canChangeSlots" type="button" class="btn btn-primary" :disabled="!applied || options.busy.value || rows.busy.value || busy" @click="openSlot()">Add slot</button>
          <button v-if="rows.value.value?.length" type="button" class="btn btn-secondary" @click="printTimetable">Print timetable</button>
        </div>
      </div>
      <p v-if="printedYear?.status==='closed'" class="teach-muted">This academic year is closed. The timetable is read-only.</p>
      <p v-if="options.busy.value || rows.busy.value" role="status">Loading timetable…</p>
      <Alert v-if="rows.error.value">{{ teachingError(rows.error.value) }} <button type="button" class="text-link" @click="reload">Retry schedule</button></Alert>
      <SlotTable v-if="rows.value.value && applied" :slots="rows.value.value" :anchor="applied.on" :date-bounds="printedYear" :actionable="canChangeSlots">
        <template #actions="{row,on}">
          <div class="teach-toolbar">
            <button v-if="canRevise(row)" type="button" class="btn btn-secondary btn-small" :disabled="busy" :aria-label="'Edit slot for '+row.subject_name" @click="openSlot(row)">Edit</button>
            <button v-if="on && on>=basis!.today" type="button" class="btn btn-secondary btn-small" :disabled="busy" :aria-label="'Set substitution for '+row.subject_name" @click="openAction('substitute',row)">{{ row.substitution?'Edit cover':'Substitute' }}</button>
            <button v-if="on && on>=basis!.today && row.substitution" type="button" class="btn btn-ghost btn-small" :disabled="busy" @click="openAction('restore',row)">Remove cover</button>
            <button v-if="canRevise(row)" type="button" class="btn btn-ghost btn-small" :disabled="busy" :aria-label="'End slot for '+row.subject_name" @click="openAction('remove',row)">End</button>
          </div>
        </template>
      </SlotTable>
    </section>
    <div v-if="canManage && basis" class="teach-grid teach-no-print">
      <section class="panel teach-panel" aria-label="Timetable rooms">
        <div class="teach-toolbar teach-between"><h2>Rooms</h2><button type="button" class="btn btn-secondary btn-small" :disabled="busy" @click="openCatalog('room')">Add room</button></div>
        <p v-if="!basis.rooms.length" class="teach-muted">No rooms configured.</p>
        <ul class="teach-list"><li v-for="r in basis.rooms" :key="r.id" class="teach-toolbar teach-between"><span>{{ r.code }} · {{ r.name }}{{ r.is_active?'':' (inactive)' }}</span><button type="button" class="btn btn-ghost btn-small" :disabled="busy" :aria-label="'Edit room '+r.name" @click="openCatalog('room',r)">Edit</button></li></ul>
      </section>
      <section class="panel teach-panel" aria-label="Timetable periods">
        <div class="teach-toolbar teach-between"><h2>Periods and breaks</h2><button type="button" class="btn btn-secondary btn-small" :disabled="busy" @click="openCatalog('period')">Add period</button></div>
        <p v-if="!basis.periods.length" class="teach-muted">No periods configured.</p>
        <ul class="teach-list"><li v-for="p in basis.periods" :key="p.id" class="teach-toolbar teach-between"><span>{{ p.name }} · {{ p.starts_at.slice(0,5) }} to {{ p.ends_at.slice(0,5) }}{{ p.is_break?' · Break':'' }}{{ p.is_active?'':' (inactive)' }}</span><button type="button" class="btn btn-ghost btn-small" :disabled="busy" :aria-label="'Edit period '+p.name" @click="openCatalog('period',p)">Edit</button></li></ul>
      </section>
    </div>

    <RegistryDialog :open="!!dialog" :title="dialogTitle" :busy="busy" @close="dialog=null">
      <form class="teach-dialog-body" @submit.prevent="submit">
        <Alert v-if="writeError">{{ writeError }}</Alert>
        <template v-if="dialog==='slot'">
          <p class="teach-muted">This slot recurs weekly in {{ printedYear?.name }} from the effective date. Changes do not rewrite earlier weeks. The server checks section, teacher and room conflicts.</p>
          <div class="teach-grid">
            <Field label="Section" for-id="ts-section" required><select id="ts-section" v-model.number="draft.section_id" required @change="draft.class_subject_id=0"><option :value="0" disabled>Select section</option><option v-for="s in basis?.sections" :key="s.id" :value="s.id">{{ s.class_name }} · {{ s.name }}</option></select></Field>
            <Field label="Subject" for-id="ts-subject" required><select id="ts-subject" v-model.number="draft.class_subject_id" required><option :value="0" disabled>Select subject</option><option v-for="c in courses" :key="c.id" :value="c.id">{{ c.name }}</option></select></Field>
            <Field label="Assigned teacher" for-id="ts-teacher" required><select id="ts-teacher" v-model.number="draft.teacher_id" required><option :value="0" disabled>Select teacher</option><option v-for="t in basis?.teachers" :key="t.id" :value="t.id">{{ t.name }}</option></select></Field>
            <Field label="Room" for-id="ts-room" required><select id="ts-room" v-model.number="draft.room_id" required><option :value="0" disabled>Select room</option><option v-for="r in basis?.rooms.filter(x=>x.is_active)" :key="r.id" :value="r.id">{{ r.code }} · {{ r.name }}</option></select></Field>
            <Field label="Teaching period" for-id="ts-period" required><select id="ts-period" v-model.number="draft.period_id" required><option :value="0" disabled>Select period</option><option v-for="p in basis?.periods.filter(x=>x.is_active&&!x.is_break)" :key="p.id" :value="p.id">{{ p.name }} · {{ p.starts_at.slice(0,5) }} to {{ p.ends_at.slice(0,5) }}</option></select></Field>
            <Field :label="prior?'Change effective from':'Starts on'" for-id="ts-effective" required><input id="ts-effective" v-model="effectiveOn" type="date" :min="effectiveMinimum" required /></Field>
            <Field label="Weekday" for-id="ts-weekday"><select id="ts-weekday" v-model.number="draft.weekday"><option v-for="(d,i) in weekdays" :key="d" :value="i+1">{{ d }}</option></select></Field>
          </div>
        </template>
        <template v-else-if="dialog==='room'">
          <Field label="Room code" for-id="tr-code" required><input id="tr-code" v-model.trim="room.code" maxlength="24" required /></Field>
          <Field label="Room name" for-id="tr-name" required><input id="tr-name" v-model.trim="room.name" maxlength="100" required /></Field>
          <label class="teach-checkbox"><input v-model="room.is_active" type="checkbox" /> Active room</label>
        </template>
        <template v-else-if="dialog==='period'">
          <Field label="Period name" for-id="tp-name" required><input id="tp-name" v-model.trim="period.name" maxlength="100" required /></Field>
          <div class="teach-grid">
            <Field label="Start time" for-id="tp-start" required><input id="tp-start" v-model="period.starts_at" type="time" required /></Field>
            <Field label="End time" for-id="tp-end" required><input id="tp-end" v-model="period.ends_at" type="time" required /></Field>
          </div>
          <label class="teach-checkbox"><input v-model="period.is_break" type="checkbox" /> Break (cannot hold a lesson)</label>
          <label class="teach-checkbox"><input v-model="period.is_active" type="checkbox" /> Active period</label>
        </template>
        <template v-else-if="dialog==='substitute'">
          <p class="teach-muted">{{ prior?.subject_name }} · {{ prior?.class_name }} · {{ prior?.section_name }} on {{ subDate }}. The normal weekly teacher does not change.</p>
          <Field label="Substitute teacher" for-id="tc-teacher" required><select id="tc-teacher" v-model.number="substitute.teacher_id" required><option :value="0" disabled>Select substitute</option><option v-for="t in basis?.teachers.filter(x=>x.id!==prior?.teacher_id)" :key="t.id" :value="t.id">{{ t.name }}</option></select></Field>
          <Field label="Reason for substitution" for-id="tc-reason" required><textarea id="tc-reason" v-model.trim="substitute.reason" required maxlength="500" /></Field>
        </template>
        <p v-else-if="dialog==='restore'">Remove cover for {{ prior?.subject_name }} on {{ subDate }}? The usual teacher will show for that date.</p>
        <template v-else-if="dialog==='remove'">
          <p>End the weekly {{ prior?.subject_name }} slot for {{ prior?.class_name }} · {{ prior?.section_name }}? Earlier weeks stay on record.</p>
          <Field label="End effective from" for-id="te-end" required><input id="te-end" v-model="effectiveOn" type="date" :min="effectiveMinimum" required /></Field>
        </template>
        <button class="btn btn-primary" :disabled="busy || (dialog==='substitute' && !substitute.teacher_id)">{{ busy?'Saving…':dialog==='remove'?'End slot':dialog==='restore'?'Remove substitution':dialog==='substitute'?'Save substitution':dialog==='room'?'Save room':dialog==='period'?'Save period':'Save slot' }}</button>
      </form>
    </RegistryDialog>
  </div>
</template>
