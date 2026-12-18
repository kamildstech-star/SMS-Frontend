<script setup lang="ts">
import {computed,onMounted} from 'vue'
import {useRoute,useRouter} from 'vue-router'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import {useAttendanceRead} from '../attendance/state'
import {getViewer,portalError} from './api'
import type {Viewer} from './contracts'
import {portalChild,portalTab} from './model'
import PortalOverview from './PortalOverview.vue'
import PortalHomework from './PortalHomework.vue'
import PortalCare from './PortalCare.vue'
import PortalNotices from './PortalNotices.vue'
import PortalNotifications from './PortalNotifications.vue'

const route=useRoute(), router=useRouter()
const access=useAttendanceRead<Viewer>()
const viewer=computed(()=>access.value.value)
const tab=computed(()=>portalTab(route.query.view))
const selected=computed(()=>{
  const ids=viewer.value?.data.map(x=>x.id)??[]
  return route.query.child===undefined?ids[0]:portalChild(route.query.child,ids)
})
const chosen=computed(()=>viewer.value?.data.find(x=>x.id===selected.value))
const tabs=[{id:'overview',label:'Student overview'},{id:'homework',label:'Homework'},{id:'requests',label:'Requests and messages'},{id:'notices',label:'Announcements'},{id:'notifications',label:'Notifications'}] as const
function pick(event:Event) {
 const child=(event.target as HTMLSelectElement).value
 void router.push({name:'family-portal',query:{view:tab.value,child}})
}
function refresh(){return access.load(getViewer)}
onMounted(refresh)
</script>
<template>
  <div class="portal-stack">
    <PageHeading section="PRIVATE SCHOOL ACCESS" :title="viewer?.viewer_kind==='student'?'Student portal':viewer?.viewer_kind==='parent'?'Parent portal':'Family portal'" description="View only the school records linked to your account.">
      <template #actions><button type="button" class="btn btn-secondary" :disabled="access.busy.value" @click="refresh">Refresh verified access</button></template>
    </PageHeading>
    <p v-if="access.busy.value" role="status">Checking verified school access…</p>
    <Alert v-if="access.error.value">{{ portalError(access.error.value) }}</Alert>
    <section v-if="viewer && !viewer.data.length" class="panel portal-panel" aria-label="Verified records">
      <h2>No verified student records</h2><p class="portal-muted">Ask your school office to verify the account link. Student records cannot be linked here.</p>
    </section>
    <template v-else-if="viewer">
      <section class="panel portal-panel" aria-label="Verified student selection">
        <Field v-if="viewer.data.length>1 || !chosen" label="Choose a linked student" for-id="portal-child">
          <select id="portal-child" :value="selected ?? ''" @change="pick">
            <option value="" disabled>Select a verified student</option>
            <option v-for="child in viewer.data" :key="child.id" :value="child.id">{{ child.name }} · {{ child.admission_no }}</option>
          </select>
        </Field>
        <template v-else><h2>{{ chosen.name }}</h2><p class="portal-muted">Admission number: {{ chosen.admission_no }}</p></template>
      </section>
      <Alert v-if="!chosen" kind="info">This linked student is not available. Choose a verified student above.</Alert>
      <nav class="portal-tabs" aria-label="Portal views">
        <RouterLink v-for="item in tabs" :key="item.id" :to="{name:'family-portal',query:{view:item.id,...(selected?{child:String(selected)}:{})}}" :aria-current="tab===item.id?'page':undefined">{{ item.label }}</RouterLink>
      </nav>
      <PortalNotices v-if="tab==='notices'" />
      <PortalNotifications v-else-if="tab==='notifications'" />
      <template v-else-if="chosen">
        <PortalOverview v-if="tab==='overview'" :key="'overview-'+chosen.id" :child="chosen.id" :parent="viewer.viewer_kind==='parent'" />
        <PortalHomework v-else-if="tab==='homework'" :key="'homework-'+chosen.id" :child="chosen.id" :learner="viewer.viewer_kind==='student'" />
        <PortalCare v-else-if="tab==='requests'" :key="'requests-'+chosen.id" :child="chosen.id" :parent="viewer.viewer_kind==='parent'" />
      </template>
    </template>
  </div>
</template>
