<script setup lang="ts">
import { reactive, ref } from 'vue'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import { useSession } from '../../stores/session'
import RecordPages from '../hr/RecordPages.vue'
import RecordState from '../hr/RecordState.vue'
import { sendData, useAction, useTable } from '../hr/shared'

type SchoolEvent = {id:number; title:string; location:string|null; description:string|null; starts_on:string; ends_on:string;
  status:'scheduled'|'cancelled'; version:number; cancel_reason:string|null}
const path = '/operations/events'
const session = useSession()
const status = ref('')
const events = useTable<SchoolEvent>(path, () => ({status:status.value}))
const editing = ref<SchoolEvent>()
const cancelling = ref<SchoolEvent>()
const reason = ref('')
const form = reactive({title:'', location:'', description:'', starts_on:'', ends_on:''})
const action = useAction()
function edit(row?:SchoolEvent) {
  action.clear()
  cancelling.value = undefined
  editing.value = row
  Object.assign(form, {
    title:row?.title??'', location:row?.location??'', description:row?.description??'',
    starts_on:row?.starts_on??'', ends_on:row?.ends_on??'',
  })
}
async function save() {
  const row = editing.value
  await action.run(async () => {
    const fields = { ...form, location:form.location.trim()||null, description:form.description.trim()||null }
    await sendData(row ? path+'/'+row.id : path, row?'PATCH':'POST', row?{...fields,expected_version:row.version}:fields)
    edit()
    await events.first()
  }, row ? 'School event updated.' : 'School event scheduled.')
}
async function cancel() {
  const row = cancelling.value
  if (!row) return
  await action.run(async () => {
    await sendData(path+'/'+row.id+'/cancel', 'POST', {expected_version:row.version, reason:reason.value})
    cancelling.value=undefined
    reason.value=''
    await events.load()
  }, 'School event cancelled.')
}
</script>

<template>
  <section class="panel hr-stack hr-card" aria-label="School events">
    <div><h2>School events</h2><p class="hr-muted">Staff planning only. These entries do not change academic holidays or send announcements.</p></div>
    <Alert v-if="action.error.value">{{ action.error.value }}</Alert>
    <Alert v-if="action.notice.value" kind="success">{{ action.notice.value }}</Alert>
    <form v-if="session.can('operations.manage')" class="hr-stack" @submit.prevent="save">
      <fieldset class="hr-stack" :disabled="action.busy.value">
        <legend>{{ editing ? 'Edit scheduled event' : 'Schedule event' }}</legend>
        <div class="hr-grid">
          <Field label="Title" for-id="ops-event-title" required><input id="ops-event-title" v-model.trim="form.title" maxlength="120" required /></Field>
          <Field label="Location" for-id="ops-event-loc"><input id="ops-event-loc" v-model.trim="form.location" maxlength="120" /></Field>
          <Field label="Starts on" for-id="ops-event-start" required><input id="ops-event-start" v-model="form.starts_on" type="date" required /></Field>
          <Field label="Ends on" for-id="ops-event-end" required><input id="ops-event-end" v-model="form.ends_on" :min="form.starts_on" type="date" required /></Field>
        </div>
        <Field label="Description" for-id="ops-event-description"><textarea id="ops-event-description" v-model.trim="form.description" maxlength="600" /></Field>
        <div class="hr-row"><button class="btn btn-primary" type="submit">{{ editing?'Save changes':'Schedule event' }}</button>
          <button v-if="editing" class="btn btn-secondary" type="button" @click="edit()">Cancel edit</button></div>
      </fieldset>
    </form>
    <form v-if="cancelling" class="hr-stack" @submit.prevent="cancel">
      <fieldset class="hr-stack" :disabled="action.busy.value">
        <legend>Cancel {{ cancelling.title }}</legend>
        <Field label="Cancellation reason" for-id="ops-event-reason" required><input id="ops-event-reason" v-model.trim="reason" maxlength="300" required /></Field>
        <div class="hr-row"><button type="submit" class="btn btn-primary">Confirm cancellation</button>
          <button type="button" class="btn btn-secondary" @click="cancelling=undefined">Keep scheduled</button></div>
      </fieldset>
    </form>
    <Field label="Event status" for-id="ops-event-status"><select id="ops-event-status" v-model="status" @change="events.first()">
      <option value="">All statuses</option><option value="scheduled">Scheduled</option><option value="cancelled">Cancelled</option>
    </select></Field>
    <RecordState :loading="events.loading.value" :error="events.error.value" :empty="!events.rows.value.length" @retry="events.load">
      <ul class="hr-stack">
        <li v-for="row in events.rows.value" :key="row.id">
          <strong>{{ row.title }}</strong><p>{{ row.starts_on }} to {{ row.ends_on }} · {{ row.status }}<span v-if="row.location"> · {{ row.location }}</span></p>
          <p v-if="row.description">{{ row.description }}</p><p v-if="row.cancel_reason">Cancellation: {{ row.cancel_reason }}</p>
          <div v-if="session.can('operations.manage') && row.status==='scheduled'" class="hr-row">
            <button type="button" class="btn btn-secondary btn-small" :disabled="action.busy.value" @click="edit(row)">Edit {{ row.title }}</button>
            <button type="button" class="btn btn-secondary btn-small" :disabled="action.busy.value" @click="cancelling=row;reason=''">Cancel {{ row.title }}</button>
          </div>
        </li>
      </ul>
      <RecordPages :meta="events.meta.value" :busy="events.loading.value" @move="events.move" />
    </RecordState>
  </section>
</template>
