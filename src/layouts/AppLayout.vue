<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from '../stores/session'
import { availableError } from '../services/request'
import type { Capability } from '../services/contracts'
import Icon from '../components/Icon.vue'
import Alert from '../components/Alert.vue'

const session = useSession()
const route = useRoute()
const router = useRouter()
const navDialog = ref<HTMLDialogElement>()
const heading = ref<HTMLElement>()
const signingOut = ref(false)
const signOutError = ref('')
const admin = computed(() => ([
  {label:'Users', icon:'users', to:'/users', permission:'users.view'},
  ...(session.can('users.view') ? [] : [{label:'Add user', icon:'plus', to:'/users/new', permission:'users.create'}] as const),
  {label:'Roles & permissions', icon:'key', to:'/roles', permission:'roles.view'},
  {label:'Portal identities', icon:'shield', to:'/portal-identities', permission:'portal.identity.manage'},
  {label:'Family communications', icon:'users', to:'/portal-office', permission:'portal.communicate.manage'},
  {label:'Global settings', icon:'settings', to:'/settings', permission:'settings.view'},
] as const).filter(item => session.can(item.permission as Capability)))
const registry = computed(() => ([
  {label:'Admissions', icon:'school', to:'/admissions', permission:'admissions.view'},
  {label:'Student records', icon:'users', to:'/students', permission:'students.view'},
  {label:'Guardians', icon:'user', to:'/guardians', permission:'guardians.view'},
  {label:'Student attendance', icon:'check', to:'/attendance', permission:'attendance.view'},
  {label:'Exams and results', icon:'check', to:'/exams', permission:'exams.view'},
  {label:'Promotions', icon:'users', to:'/promotions', permission:'promotions.view'},
] as const).filter(item => session.can(item.permission)))
const teaching = computed(() => ([
  {label:'Teacher workspace',icon:'school',to:'/teacher-workspace',permission:'teacher_workspace.view'},
  {label:'Timetable',icon:'grid',to:'/timetable',permission:'timetable.view'},
  {label:'School notices',icon:'check',to:'/school-notices',permission:'portal.announcements.view'},
  {label:'Homework',icon:'check',to:'/homework',permission:'homework.view'},
] as const).filter(item=>session.can(item.permission)))
const people = computed(() => ([
  {label:'Human resources',icon:'users',to:'/hr',permission:'hr.staff.view'},
  {label:'Staff attendance',icon:'check',to:'/staff-attendance',permission:'hr.attendance.view'},
  {label:'Staff leave',icon:'check',to:'/staff-leave',permission:'hr.leave.view'},
  {label:'Payroll',icon:'grid',to:'/payroll',permission:'payroll.view'},
  {label:'Leave policy and balances',icon:'settings',to:'/staff-leave-policy',permission:'hr.leave.policy'},
  {label:'Payroll ledger',icon:'grid',to:'/payroll-ledger',permission:'payroll.ledger.view'},
] as const).filter(item=>session.can(item.permission)))
const operations = computed(() => ([
  {label:'Library', icon:'school', to:'/library', permissions:['library.view']},
  {label:'Transport', icon:'grid', to:'/transport', permissions:['transport.view']},
  {label:'Inventory & assets', icon:'grid', to:'/inventory', permissions:['inventory.view']},
  {label:'School operations', icon:'check', to:'/operations', permissions:['operations.view','operations.expenses.view','operations.discipline.view']},
] as const).filter(item => item.permissions.some(permission => session.can(permission))))
const initials = computed(() => session.user?.name.trim().split(/\s+/).slice(0,2).map(word => word[0]?.toUpperCase()).join('') || 'SM')
function closeNav() {
  if (!navDialog.value?.open) return false
  navDialog.value.close()
  return true
}
watch(() => route.path, () => {
  closeNav()
  heading.value?.focus()
}, { flush:'post' })
let mobile: MediaQueryList | undefined
function fitNavigation(event: MediaQueryListEvent) { if (!event.matches && closeNav()) heading.value?.focus() }
onMounted(() => {
  mobile = window.matchMedia('(max-width: 680px)')
  mobile.addEventListener('change', fitNavigation)
})
onUnmounted(() => mobile?.removeEventListener('change', fitNavigation))
async function signOut() {
  signingOut.value = true
  signOutError.value = ''
  try { await session.logout(); closeNav(); await router.replace('/login') }
  catch (error) { signOutError.value = availableError(error, 'Could not sign out. Try again.') }
  finally { signingOut.value = false }
}
</script>

<template>
  <a class="skip-link" href="#main-content">Skip to main content</a>
  <div class="shell">
    <aside class="sidebar" aria-label="Workspace navigation">
      <RouterLink class="sidebar-brand" to="/dashboard">
        <span class="brand-emblem"><Icon name="school" :size="23" /></span>
        <span><strong>School Management</strong><small>STAFF WORKSPACE</small></span>
      </RouterLink>
      <nav class="nav-links" aria-label="Main">
        <p>WORKSPACE</p>
        <RouterLink to="/dashboard"><Icon name="grid" /> Overview</RouterLink>
        <RouterLink v-if="session.can('reports.view')" to="/reporting"><Icon name="grid" /> Reports &amp; documents</RouterLink>
        <template v-if="admin.length">
          <p>ADMINISTRATION</p>
          <RouterLink v-for="item in admin" :key="item.to" :to="item.to"><Icon :name="item.icon" /> {{ item.label }}</RouterLink>
        </template>
        <template v-if="session.can('academics.view')">
          <p>ACADEMICS</p>
          <RouterLink to="/academics"><Icon name="school" /> Academic setup</RouterLink>
        </template>
        <template v-if="teaching.length">
          <p>TEACHING</p>
          <RouterLink v-for="item in teaching" :key="item.to" :to="item.to"><Icon :name="item.icon" /> {{ item.label }}</RouterLink>
        </template>
        <template v-if="registry.length">
          <p>STUDENT SERVICES</p>
          <RouterLink v-for="item in registry" :key="item.to" :to="item.to"><Icon :name="item.icon" /> {{ item.label }}</RouterLink>
        </template>
        <template v-if="people.length">
          <p>STAFF &amp; PAYROLL</p>
          <RouterLink v-for="item in people" :key="item.to" :to="item.to"><Icon :name="item.icon" /> {{ item.label }}</RouterLink>
        </template>
        <template v-if="operations.length">
          <p>OPERATIONS</p>
          <RouterLink v-for="item in operations" :key="item.to" :to="item.to"><Icon :name="item.icon" /> {{ item.label }}</RouterLink>
        </template>
        <template v-if="session.can('fees.view')||session.can('stripe.testing.view')">
          <p>FINANCE</p>
          <RouterLink v-if="session.can('fees.view')" to="/fees"><Icon name="grid" /> Fees &amp; collections</RouterLink>
          <RouterLink v-if="session.can('stripe.testing.view')" to="/stripe-test-reconciliation"><Icon name="check" /> Stripe test reconciliation (sandbox)</RouterLink>
        </template>
        <p>ACCOUNT</p>
        <RouterLink to="/profile"><Icon name="user" /> My profile</RouterLink>
      </nav>
      <div class="sidebar-footer">
        <span class="mini-status" aria-hidden="true"></span>
        <div>Staff workspace<small>Private access</small></div>
      </div>
    </aside>
    <div class="body-shell">
      <header class="topbar">
        <div class="topbar-left">
          <button type="button" class="icon-btn mobile-nav" aria-label="Open navigation" aria-haspopup="dialog" aria-controls="mobile-workspace-navigation" @click="navDialog?.showModal()"><Icon name="menu" /></button>
          <span class="topbar-page">{{ route.meta.title || 'Workspace' }}</span>
        </div>
        <div class="topbar-tools">
          <RouterLink to="/profile" class="account-link" aria-label="My profile">
            <span class="avatar">{{ initials }}</span>
            <span class="account-text"><b>{{ session.user?.name }}</b><small>{{ session.user?.school?.name }}</small></span>
          </RouterLink>
          <button class="btn btn-ghost signout" type="button" :disabled="signingOut" @click="signOut"><Icon name="logout" :size="17" /><span>{{ signingOut ? 'Signing out…' : 'Sign out' }}</span></button>
        </div>
      </header>
      <main id="main-content" ref="heading" tabindex="-1" class="workspace-main">
        <Alert v-if="signOutError" class="mb-4">{{ signOutError }}</Alert>
        <RouterView />
      </main>
    </div>
  </div>
  <dialog id="mobile-workspace-navigation" ref="navDialog" class="mobile-dialog" aria-label="Workspace navigation">
    <div class="mobile-dialog-heading">
      <RouterLink class="sidebar-brand" to="/dashboard" @click="closeNav">
        <span class="brand-emblem"><Icon name="school" :size="23" /></span>
        <span><strong>School Management</strong><small>STAFF WORKSPACE</small></span>
      </RouterLink>
      <button autofocus class="icon-btn" type="button" aria-label="Close navigation" @click="closeNav"><Icon name="close" /></button>
    </div>
    <nav class="nav-links" aria-label="Mobile main">
      <p>WORKSPACE</p>
      <RouterLink to="/dashboard" @click="closeNav"><Icon name="grid" /> Overview</RouterLink>
      <RouterLink v-if="session.can('reports.view')" to="/reporting" @click="closeNav"><Icon name="grid" /> Reports &amp; documents</RouterLink>
      <template v-if="admin.length">
        <p>ADMINISTRATION</p>
        <RouterLink v-for="item in admin" :key="item.to" :to="item.to" @click="closeNav"><Icon :name="item.icon" /> {{ item.label }}</RouterLink>
      </template>
      <template v-if="session.can('academics.view')">
        <p>ACADEMICS</p>
        <RouterLink to="/academics" @click="closeNav"><Icon name="school" /> Academic setup</RouterLink>
      </template>
      <template v-if="teaching.length">
        <p>TEACHING</p>
        <RouterLink v-for="item in teaching" :key="item.to" :to="item.to" @click="closeNav"><Icon :name="item.icon" /> {{ item.label }}</RouterLink>
      </template>
      <template v-if="registry.length">
        <p>STUDENT SERVICES</p>
        <RouterLink v-for="item in registry" :key="item.to" :to="item.to" @click="closeNav"><Icon :name="item.icon" /> {{ item.label }}</RouterLink>
      </template>
      <template v-if="people.length">
        <p>STAFF &amp; PAYROLL</p>
        <RouterLink v-for="item in people" :key="item.to" :to="item.to" @click="closeNav"><Icon :name="item.icon" /> {{ item.label }}</RouterLink>
      </template>
      <template v-if="operations.length">
        <p>OPERATIONS</p>
        <RouterLink v-for="item in operations" :key="item.to" :to="item.to" @click="closeNav"><Icon :name="item.icon" /> {{ item.label }}</RouterLink>
      </template>
      <template v-if="session.can('fees.view')||session.can('stripe.testing.view')">
        <p>FINANCE</p>
        <RouterLink v-if="session.can('fees.view')" to="/fees" @click="closeNav"><Icon name="grid" /> Fees &amp; collections</RouterLink>
        <RouterLink v-if="session.can('stripe.testing.view')" to="/stripe-test-reconciliation" @click="closeNav"><Icon name="check" /> Stripe test reconciliation (sandbox)</RouterLink>
      </template>
      <p>ACCOUNT</p>
      <RouterLink to="/profile" @click="closeNav"><Icon name="user" /> My profile</RouterLink>
    </nav>
  </dialog>
</template>
