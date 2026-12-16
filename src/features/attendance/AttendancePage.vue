<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PageHeading from '../../components/PageHeading.vue'
import { useSession } from '../../stores/session'
import AttendanceHistory from './AttendanceHistory.vue'
import AttendanceRegister from './AttendanceRegister.vue'
import AttendanceReports from './AttendanceReports.vue'
import AttendanceWorkflow from './AttendanceWorkflow.vue'
import { safeId } from './model'
import '../registry/registry.css'
import './attendance.css'

const route=useRoute()
const access=useSession()
const tabs=computed(()=>[
  {key:'register',title:'Daily register'},
  {key:'history',title:'Register history'},
  {key:'corrections',title:'Corrections'},
  {key:'leave',title:'Student leave'},
  ...(access.can('attendance.reports') ? [{key:'reports',title:'Reports'}] : []),
])
const active=computed(()=>tabs.value.find(tab=>tab.key===route.query.view)?.key || 'register')
// A new route target needs a new report, not the former picker or in-flight response.
const reportStudent=computed(()=>safeId(route.query.student))
</script>
<template>
  <div class="at-workspace">
    <PageHeading section="STUDENT SERVICES" title="Student attendance" description="Mark daily attendance, review official corrections, and see classroom trends." />
    <nav class="panel at-menu" aria-label="Attendance views">
      <RouterLink v-for="tab in tabs" :key="tab.key" :to="{name:'attendance',query:{view:tab.key}}" :aria-current="active===tab.key ? 'page' : undefined">{{ tab.title }}</RouterLink>
    </nav>
    <AttendanceHistory v-if="active==='history'" />
    <AttendanceWorkflow v-else-if="active==='corrections' || active==='leave'" :key="active" :mode="active" />
    <AttendanceReports v-else-if="active==='reports'" :key="reportStudent ?? 'class'" :route-student="reportStudent" />
    <AttendanceRegister v-else :session-key="route.query.session" />
  </div>
</template>
