import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import type { Pinia } from 'pinia'
import { useSession } from '../stores/session'
import { setUnauthorizedHandler } from '../services/request'
import type { Capability } from '../services/contracts'
import { safeNext } from './navigation'
import AuthLayout from '../layouts/AuthLayout.vue'
import AppLayout from '../layouts/AppLayout.vue'
import MessagePage from '../components/MessagePage.vue'

declare module 'vue-router' {
  interface RouteMeta {
    guest?: boolean
    permission?: Capability
    title?: string
  }
}

const routes: RouteRecordRaw[] = [
  { path: '/', component: AuthLayout, children: [
    { path: 'login', name: 'login', component: () => import('../features/auth/LoginPage.vue'), meta: {guest:true, title:'Sign in'} },
    { path: 'forgot-password', component: () => import('../features/auth/ForgotPage.vue'), meta: {guest:true, title:'Forgot password'} },
    { path: 'reset-password', component: () => import('../features/auth/ResetPage.vue'), meta: {guest:true, title:'Reset password'} },
  ] },
  { path: '/', component: AppLayout, children: [
    { path: '', redirect: '/dashboard' },
    { path: 'dashboard', component: () => import('../features/dashboard/DashboardPage.vue'), meta: {title:'Overview'} },
    { path: 'profile', component: () => import('../features/settings/ProfilePage.vue'), meta: {title:'My profile'} },
    { path: 'users', component: () => import('../features/users/UsersPage.vue'), meta: {permission:'users.view', title:'Users'} },
    { path: 'users/new', component: () => import('../features/users/UserForm.vue'), meta: {permission:'users.create', title:'Add user'} },
    { path: 'users/:id(\\d+)', component: () => import('../features/users/UserForm.vue'), meta: {permission:'users.view', title:'User details'} },
    { path: 'roles', component: () => import('../features/roles/RolesPage.vue'), meta: {permission:'roles.view', title:'Roles & permissions'} },
    { path: 'settings', component: () => import('../features/settings/SettingsPage.vue'), meta: {permission:'settings.view', title:'Global settings'} },
    { path: 'forbidden', component: MessagePage, props: { forbidden: true }, meta: {title:'Access restricted'} },
    { path: ':pathMatch(.*)*', component: MessagePage, meta: {title:'Page not found'} },
  ] },
]

export function createAppRouter(pinia: Pinia) {
  const router = createRouter({ history: createWebHistory(), routes, scrollBehavior: () => ({top:0}) })
  const session = useSession(pinia)
  router.beforeEach(async to => {
    await session.ensure()
    if (to.meta.guest) {
      // A signed-in user may still open a valid password-reset link.
      if (session.user && to.path === '/login') return safeNext(to.query.next)
      return
    }
    if (!session.user) return { name:'login', query: { next: to.fullPath } }
    if (to.meta.permission && !session.can(to.meta.permission)) return '/forbidden'
  })
  router.afterEach(to => { document.title = (to.meta.title || 'Workspace') + ' · School Management System' })
  setUnauthorizedHandler(() => {
    const current = router.currentRoute.value
    session.clear()
    if (!current.meta.guest) void router.replace({ name:'login', query:{ next:current.fullPath, expired:'1' } })
  })
  return router
}
