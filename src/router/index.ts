import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import type { Pinia } from 'pinia'
import { useSession } from '../stores/session'
import { setCsrfMismatchHandler, setUnauthorizedHandler } from '../services/request'
import type { Capability } from '../services/contracts'
import { safeNext } from './navigation'
import AuthLayout from '../layouts/AuthLayout.vue'
import AppLayout from '../layouts/AppLayout.vue'
import PortalLayout from '../layouts/PortalLayout.vue'
import MessagePage from '../components/MessagePage.vue'
import SessionUnavailablePage from '../features/auth/SessionUnavailablePage.vue'

declare module 'vue-router' {
  interface RouteMeta {
    guest?: boolean
    public?: boolean
    family?: boolean
    permission?: Capability
    permissions?: Capability[]
    anyPermission?: Capability[]
    title?: string
  }
}

const routes: RouteRecordRaw[] = [
  // Match the landing URL before either layout parent. A protected target still runs its guards.
  { path: '/', redirect: '/dashboard' },
  { path: '/session-unavailable', component: AuthLayout, children: [
    { path: '', name: 'session-unavailable', component: SessionUnavailablePage, meta: {public:true, title:'Session check unavailable'} },
  ] },
  { path: '/apply', name: 'public-admissions', component: () => import('../features/publicAdmissions/PublicAdmissionsPage.vue'), meta: {public:true, title:'Online admissions'} },
  { path: '/', component: AuthLayout, children: [
    { path: 'login', name: 'login', component: () => import('../features/auth/LoginPage.vue'), meta: {guest:true, title:'Sign in'} },
    { path: 'forgot-password', component: () => import('../features/auth/ForgotPage.vue'), meta: {guest:true, title:'Forgot password'} },
    { path: 'reset-password', component: () => import('../features/auth/ResetPage.vue'), meta: {guest:true, title:'Reset password'} },
  ] },
  { path: '/family', component: PortalLayout, children: [
    { path: '', name: 'family-portal', component: () => import('../features/portal/FamilyPortalPage.vue'), meta: {family:true, permission:'portal.view', title:'Family portal'} },
  ] },
  { path: '/', component: AppLayout, children: [
    { path: 'dashboard', component: () => import('../features/dashboard/DashboardPage.vue'), meta: {title:'Overview'} },
    { path: 'reporting', name: 'reporting', component: () => import('../features/reporting/ReportingPage.vue'), meta: {permission:'reports.view', title:'Reports & documents'} },
    { path: 'profile', component: () => import('../features/settings/ProfilePage.vue'), meta: {title:'My profile'} },
    { path: 'users', component: () => import('../features/users/UsersPage.vue'), meta: {permission:'users.view', title:'Users'} },
    { path: 'users/new', component: () => import('../features/users/UserForm.vue'), meta: {permission:'users.create', title:'Add user'} },
    { path: 'users/:id(\\d+)', component: () => import('../features/users/UserForm.vue'), meta: {permission:'users.view', title:'User details'} },
    { path: 'roles', component: () => import('../features/roles/RolesPage.vue'), meta: {permission:'roles.view', title:'Roles & permissions'} },
    { path: 'academics', name: 'academics', component: () => import('../features/academics/AcademicsPage.vue'), meta: {permission:'academics.view', title:'Academic setup'} },
    { path: 'admissions', name: 'admissions', component: () => import('../features/registry/AdmissionsPage.vue'), meta: {permission:'admissions.view', title:'Admissions'} },
    { path: 'admissions/online', name: 'staff-online-admissions', component: () => import('../features/publicAdmissions/StaffIntakePage.vue'), meta: {permissions:['admissions.view','admissions.manage'], title:'Online applications'} },
    { path: 'admissions/new', name: 'admission-create', component: () => import('../features/registry/ApplicationPage.vue'), meta: {permissions:['admissions.view','admissions.manage'], title:'New application'} },
    { path: 'admissions/:id(\\d+)', name: 'admission-detail', component: () => import('../features/registry/ApplicationPage.vue'), meta: {permission:'admissions.view', title:'Admission application'} },
    { path: 'students', name: 'students', component: () => import('../features/registry/StudentsPage.vue'), meta: {permission:'students.view', title:'Student records'} },
    { path: 'students/new', name: 'student-create', component: () => import('../features/registry/StudentCreatePage.vue'), meta: {permissions:['students.view','students.create'], title:'Add student'} },
    { path: 'students/import', name: 'student-import', component: () => import('../features/registry/StudentImportPage.vue'), meta: {permissions:['students.view','students.import'], title:'Import students'} },
    { path: 'students/:id(\\d+)', name: 'student-detail', component: () => import('../features/registry/StudentProfilePage.vue'), meta: {permission:'students.view', title:'Student profile'} },
    { path: 'guardians', name: 'guardians', component: () => import('../features/registry/GuardiansPage.vue'), meta: {permission:'guardians.view', title:'Guardians'} },
    { path: 'attendance', name: 'attendance', component: () => import('../features/attendance/AttendancePage.vue'), meta: {permission:'attendance.view', title:'Student attendance'} },
    { path: 'exams', name: 'exams', component: () => import('../features/exams/ExamsPage.vue'), meta: {permission:'exams.view', title:'Exams and results'} },
    { path: 'promotions', name: 'promotions', component: () => import('../features/exams/PromotionsPage.vue'), meta: {permission:'promotions.view', title:'Promotions'} },
    { path: 'timetable', name: 'timetable', component: () => import('../features/teaching/TimetablePage.vue'), meta: {permission:'timetable.view', title:'Timetable'} },
    { path: 'homework', name: 'homework', component: () => import('../features/teaching/HomeworkPage.vue'), meta: {permission:'homework.view', title:'Homework'} },
    { path: 'teacher-workspace', name: 'teacher-workspace', component: () => import('../features/teaching/TeacherWorkspacePage.vue'), meta: {permission:'teacher_workspace.view', title:'Teacher workspace'} },
    { path: 'fees', name: 'fees', component: () => import('../features/fees/FeesPage.vue'), meta: {permission:'fees.view', title:'Fees & collections'} },
    { path: 'stripe-test-reconciliation', name: 'stripe-test-reconciliation', component: () => import('../features/payments/StripeReconciliationPage.vue'), meta: {permission:'stripe.testing.view', title:'Stripe test reconciliation'} },
    { path: 'portal-identities', name: 'portal-identities', component: () => import('../features/portal/PortalIdentityPage.vue'), meta: {permission:'portal.identity.manage', title:'Portal identities'} },
    { path: 'portal-office', name: 'portal-office', component: () => import('../features/portal/PortalOfficePage.vue'), meta: {permission:'portal.communicate.manage', title:'Family communications'} },
    { path: 'school-notices', name: 'school-notices', component: () => import('../features/portal/StaffNoticesPage.vue'), meta: {permission:'portal.announcements.view', title:'School notices'} },
    { path: 'hr', name: 'hr', component: () => import('../features/hr/StaffPage.vue'), meta: {permission:'hr.staff.view', title:'Human resources'} },
    { path: 'staff-attendance', name: 'staff-attendance', component: () => import('../features/hr/StaffAttendancePage.vue'), meta: {permission:'hr.attendance.view', title:'Staff attendance'} },
    { path: 'staff-leave', name: 'staff-leave', component: () => import('../features/hr/StaffLeavePage.vue'), meta: {permission:'hr.leave.view', title:'Staff leave'} },
    { path: 'staff-leave-policy', name: 'staff-leave-policy', component: () => import('../features/hr/LeavePolicyPage.vue'), meta: {permission:'hr.leave.policy', title:'Staff leave policy'} },
    { path: 'payroll', name: 'payroll', component: () => import('../features/payroll/PayrollPage.vue'), meta: {permission:'payroll.view', title:'Payroll'} },
    { path: 'payroll-ledger', name: 'payroll-ledger', component: () => import('../features/payroll/ledger/LedgerPage.vue'), meta: {permission:'payroll.ledger.view', title:'Payroll ledger'} },
    { path: 'library', name: 'library', component: () => import('../features/library/LibraryPage.vue'), meta: {permission:'library.view', title:'Library'} },
    { path: 'transport', name: 'transport', component: () => import('../features/transport/TransportPage.vue'), meta: {permission:'transport.view', title:'Transport'} },
    { path: 'inventory', name: 'inventory', component: () => import('../features/inventory/InventoryPage.vue'), meta: {permission:'inventory.view', title:'Inventory & assets'} },
    { path: 'operations', name: 'operations', component: () => import('../features/operations/OperationsPage.vue'), meta: {
      anyPermission:['operations.view','operations.expenses.view','operations.discipline.view'], title:'School operations'
    } },
    { path: 'settings', component: () => import('../features/settings/SettingsPage.vue'), meta: {permission:'settings.view', title:'Global settings'} },
    { path: 'forbidden', component: MessagePage, props: { forbidden: true }, meta: {title:'Access restricted'} },
    { path: ':pathMatch(.*)*', component: MessagePage, meta: {title:'Page not found'} },
  ] },
]

export function createAppRouter(pinia: Pinia) {
  const router = createRouter({ history: createWebHistory(), routes, scrollBehavior: () => ({top:0}) })
  const session = useSession(pinia)
  router.beforeEach(async (to, from) => {
    if (to.meta.public) return
    const wasSignedIn = !!session.user
    // Refresh when entering another protected page, not just on a full browser load.
    // API requests still authorize each action and immediately surface expired sessions.
    await session.ensure(!to.meta.guest && (Boolean(session.checkError) || (from.matched.length > 0 && from.path !== to.path)))
    if (to.meta.guest) {
      // A signed-in user may still open a valid password-reset link.
      if (session.user && to.name === 'login') return safeNext(to.query.next)
      return
    }
    // A failed verification never opens a protected view. Only a confirmed missing session goes to login.
    if (session.checkError) return { name:'session-unavailable', query:{ next:to.fullPath } }
    if (!session.user) return { name:'login', query: { next: to.fullPath, ...((wasSignedIn && !session.checkError) || from.query.expired === '1' ? {expired:'1'} : {}) } }
    // Family sessions never render the staff shell. The API rechecks verified identity on each request.
    if (session.can('portal.view') && !to.meta.family) return {name:'family-portal'}
    if ((to.meta.permission && !session.can(to.meta.permission)) || to.meta.permissions?.some(permission => !session.can(permission))
      || (to.meta.anyPermission && !to.meta.anyPermission.some(permission => session.can(permission)))) return '/forbidden'
  })
  router.afterEach(to => { document.title = (to.meta.title || 'Workspace') + ' · School Management System' })
  function redirectExpired() {
    const current = router.currentRoute.value
    session.clear()
    if (!current.meta.guest && !current.meta.public) void router.replace({ name:'login', query:{ next:current.fullPath, expired:'1' } })
  }
  setUnauthorizedHandler(redirectExpired)
  setCsrfMismatchHandler(() => {
    const current = router.currentRoute.value
    // CSRF failures also occur during an active session. Never replay a form automatically.
    if (current.meta.guest || current.meta.public) return
    void session.ensure(true).then(() => {
      if (!session.user && !session.checkError && !router.currentRoute.value.meta.guest) redirectExpired()
    })
  })
  return router
}
