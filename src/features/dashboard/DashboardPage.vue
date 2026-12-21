<script setup lang="ts">
import { computed } from 'vue'
import { useSession } from '../../stores/session'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../../components/Icon.vue'
import PageHeading from '../../components/PageHeading.vue'
import Alert from '../../components/Alert.vue'

const session = useSession()
const route = useRoute()
const router = useRouter()
const firstName = computed(() => session.user?.name.trim().split(/\s+/, 1)[0] || 'staff member')
const modules = computed(() => [
  {title:'Reports & documents', to:'/reporting', detail:'Open authorized school indicators, exports and issued documents.', icon:'grid', tone:'teal'},
  {title:'Users', to:'/users', detail:session.can('users.create') || session.can('users.update') ? 'Review staff accounts and manage the access your role allows.' : 'View staff accounts and account status.', icon:'users', tone:'indigo'},
  {title:'Add user', to:'/users/new', detail:'Create a staff account and assign available roles.', icon:'plus', tone:'indigo'},
  {title:'Roles & permissions', to:'/roles', detail:'Review and manage what different staff roles can access.', icon:'key', tone:'plum'},
  {title:'Global settings', to:'/settings', detail:'Review your school’s identity, time zone and currency.', icon:'settings', tone:'teal'},
  {title:'Academic setup', to:'/academics', detail:'Manage academic years, classes, staff assignments and grading rules.', icon:'school', tone:'indigo'},
  {title:'Admissions', to:'/admissions', detail:'Track enquiries and review admission applications.', icon:'school', tone:'teal'},
  {title:'Student records', to:'/students', detail:'Find student profiles and review enrollment history.', icon:'users', tone:'indigo'},
  {title:'Guardians', to:'/guardians', detail:'Review guardian contacts and manage student links as permitted.', icon:'user', tone:'plum'},
  {title:'Teacher workspace', to:'/teacher-workspace', detail:'See your assigned classes, student roster, timetable and homework.', icon:'school', tone:'indigo'},
  {title:'Timetable', to:'/timetable', detail:'See teaching periods, rooms and changes to the weekly schedule.', icon:'grid', tone:'teal'},
  {title:'Homework', to:'/homework', detail:'Prepare assignments and review offline receipts where permitted.', icon:'check', tone:'plum'},
  {title:'Student attendance', to:'/attendance', detail:'Open authorized registers and official attendance reports.', icon:'check', tone:'teal'},
  {title:'Exams and results', to:'/exams', detail:'Open the examination records your role can access.', icon:'check', tone:'indigo'},
  {title:'Fees & collections', to:'/fees', detail:'Review authorized fee, balance and collection records.', icon:'grid', tone:'indigo'},
  {title:'Human resources', to:'/hr', detail:'Open staff records and employment information.', icon:'users', tone:'teal'},
  {title:'Payroll', to:'/payroll', detail:'Open restricted payroll records.', icon:'grid', tone:'plum'},
  {title:'Library', to:'/library', detail:'Review catalogues, circulation and overdue loans.', icon:'school', tone:'indigo'},
  {title:'Transport', to:'/transport', detail:'Review routes, allocations and vehicle capacity.', icon:'grid', tone:'teal'},
  {title:'Inventory & assets', to:'/inventory', detail:'Review stock positions and assigned assets.', icon:'grid', tone:'plum'},
  {title:'School operations', to:'/operations', detail:'Open the operations sections your role can access.', icon:'check', tone:'teal'},
  {title:'My profile', to:'/profile', detail:'Review your sign-in email and update your display name.', icon:'user', tone:'indigo'},
].filter(item => {
  if (item.to === '/users/new' && session.can('users.view')) return false
  // Use the route's access rules so shortcut visibility cannot drift from navigation.
  const meta = router.resolve(item.to).meta
  return (!meta.permission || session.can(meta.permission))
    && (!meta.permissions || meta.permissions.every(permission => session.can(permission)))
    && (!meta.anyPermission || meta.anyPermission.some(permission => session.can(permission)))
}))
</script>

<template>
  <PageHeading section="WORKSPACE" title="Overview" description="Find the tools available to your school account." />
  <Alert v-if="route.query.saved === 'user'" kind="success" class="mb-4">User account saved.</Alert>
  <section class="welcome-block">
    <div>
      <p class="eyebrow">STAFF WORKSPACE</p>
      <h2>Welcome, {{ firstName }}.</h2>
      <p>You’re signed in to {{ session.user?.school?.name || 'your school' }}.</p>
    </div>
    <span class="welcome-emblem" aria-hidden="true"><Icon name="school" :size="68" /></span>
  </section>
  <section aria-labelledby="dash-tools" class="section-block">
    <h2 id="dash-tools" class="section-title">Workspace tools</h2>
    <div class="module-grid">
      <RouterLink v-for="module in modules" :key="module.to" class="panel module-card" :to="module.to">
        <span :class="['module-icon', 'tone-' + module.tone]"><Icon :name="module.icon" /></span>
        <div><h3>{{ module.title }}</h3><p>{{ module.detail }}</p></div>
        <Icon name="arrow" class="module-arrow" :size="18" />
      </RouterLink>
    </div>
  </section>
</template>
