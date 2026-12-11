<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { useSession } from '../../stores/session'
import PageHeading from '../../components/PageHeading.vue'
import Field from '../../components/Field.vue'
import RegistryPager from './RegistryPager.vue'
import RegistryError from './RegistryError.vue'
import { schoolOptions, students } from './api'
import type { Options } from './model'
import { positiveInt, statusName } from './model'
import { usePage } from './usePage'
const session = useSession()
const query = ref('')
const status = ref('')
const year = ref('')
const applied = ref({q:'',status:'',year_id:null as number|null})
const { data,busy,error,page,reload,first } = usePage((page,signal) => students({...applied.value,page,per_page:15},signal))
const options = shallowRef<Options>()
const optionsError = shallowRef<unknown>()
let request:AbortController|undefined
async function loadOptions() {
  request?.abort()
  const next = new AbortController()
  request = next; optionsError.value = undefined
  try { const loaded = await schoolOptions(next.signal); if (!next.signal.aborted) options.value = loaded }
  catch (failure) { if (!next.signal.aborted) optionsError.value = failure }
}
void loadOptions()
onBeforeUnmount(() => request?.abort())
function search() { applied.value = {q:query.value.trim(),status:status.value,year_id:positiveInt(year.value)}; first() }
function reset() { query.value = ''; status.value = ''; year.value = ''; search() }
</script>
<template>
  <PageHeading section="STUDENT SERVICES" title="Student records" description="Search students, open their profiles and see current academic placement.">
    <template #actions>
      <div class="registry-actions">
        <RouterLink v-if="session.can('students.import')" :to="{name:'student-import'}" class="btn btn-secondary">Import CSV</RouterLink>
        <RouterLink v-if="session.can('students.create')" :to="{name:'student-create'}" class="btn btn-primary">Add student</RouterLink>
      </div>
    </template>
  </PageHeading>
  <section class="panel" aria-labelledby="students-results-title" :aria-busy="busy">
    <div class="panel-heading"><h2 id="students-results-title">All students</h2><p>Filter by student status or an academic year on their enrollment history.</p></div>
    <form class="registry-toolbar" @submit.prevent="search">
      <Field label="Search" for-id="students-search"><input id="students-search" v-model="query" type="search" maxlength="120" placeholder="Name or admission number" /></Field>
      <Field label="Status" for-id="students-status">
        <select id="students-status" v-model="status"><option value="">Any status</option><option v-for="s in ['inactive','active','withdrawn','graduated']" :key="s" :value="s">{{ statusName(s) }}</option></select>
      </Field>
      <Field v-if="options" label="Academic year" for-id="students-year">
        <select id="students-year" v-model="year"><option value="">All years</option><option v-for="y in options.years" :value="String(y.id)" :key="y.id">{{ y.name }}</option></select>
      </Field>
      <button class="btn btn-primary" type="submit">Search</button><button class="btn btn-secondary" type="button" @click="reset">Clear filters</button>
    </form>
    <div v-if="optionsError" class="panel-content"><RegistryError :error="optionsError" fallback="Academic-year filters could not be loaded." retry @retry="loadOptions"/></div>
    <div v-if="busy" class="empty-state compact" role="status">Loading students…</div>
    <div v-else-if="error" class="panel-content"><RegistryError :error="error" fallback="Student records could not be loaded." retry @retry="reload" /></div>
    <div v-else-if="!data?.data.length" class="empty-state compact"><h3>No students found</h3><p>Clear the filters or create a record if your role allows it.</p></div>
    <template v-else>
      <div class="table-wrap" tabindex="0" role="region" aria-label="Student records results">
        <table class="data-table registry-table">
          <thead><tr><th scope="col">Student</th><th scope="col">Admission no.</th><th scope="col">Current placement</th><th scope="col">Status</th></tr></thead>
          <tbody>
            <tr v-for="row in data.data" :key="row.id" class="registry-list-item">
              <td><RouterLink :to="{name:'student-detail',params:{id:row.id}}" class="text-link">{{ row.name }}</RouterLink></td>
              <td>{{ row.admission_no }}</td>
              <td><template v-if="row.current_placement">{{ row.current_placement.class_name }} · {{ row.current_placement.section_name }}<br/><span class="registry-muted">{{ row.current_placement.year_name }}</span></template><template v-else>Not currently placed</template></td>
              <td><span class="pill registry-state" :class="row.status === 'active' ? 'pill-active':'pill-muted'">{{ statusName(row.status) }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      <RegistryPager :page="page" :last="data.meta.last_page" :total="data.meta.total" @page="page=$event" />
    </template>
  </section>
</template>
