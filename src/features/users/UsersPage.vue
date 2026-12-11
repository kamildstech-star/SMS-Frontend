<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from '../../stores/session'
import { listRoles, listUsers } from '../../services/resources'
import { availableError } from '../../services/request'
import { canEditStaffAccount } from '../../services/access'
import type { Page, Role, User } from '../../services/contracts'
import PageHeading from '../../components/PageHeading.vue'
import Alert from '../../components/Alert.vue'
import Icon from '../../components/Icon.vue'

const route = useRoute()
const router = useRouter()
const session = useSession()
const q = computed(() => typeof route.query.q === 'string' ? route.query.q.trim() : '')
const page = computed(() => /^\d{1,6}$/.test(String(route.query.page || '')) ? Math.max(1,Number(route.query.page)) : 1)
const draft = ref(q.value)
const result = ref<Page<User> | null>(null)
const roles = ref<Role[]>([])
const assignableRoleIds = ref<ReadonlySet<number>>()
const pending = ref(true)
const error = ref<unknown>(null)
let loadRequest: AbortController | undefined
const roleNames = computed(() => new Map(roles.value.map(role => [role.id, role.name])))
function actionFor(user: User) {
  return canEditStaffAccount(session.user?.id, user, session.can('users.update'), assignableRoleIds.value) ? 'Edit' : 'View'
}
function rolesFor(user: User) {
  if (!user.role_ids.length) return 'No roles assigned'
  if (!roles.value.length) return user.role_ids.length + (user.role_ids.length === 1 ? ' role assigned' : ' roles assigned')
  return user.role_ids.map(id => roleNames.value.get(id) || 'Assigned role').join(', ')
}
async function load() {
  loadRequest?.abort()
  const request = new AbortController()
  loadRequest = request
  pending.value = true
  error.value = null
  try { result.value = await listUsers(q.value, page.value, request.signal) }
  catch (failure) { if (!request.signal.aborted) { result.value = null; error.value = failure } }
  finally { if (!request.signal.aborted) pending.value = false }
}
function search() { void router.push({ path:'/users', query: draft.value.trim() ? {q:draft.value.trim()} : {} }) }
function goto(target: number) { return { path:'/users', query:{ ...(q.value ? {q:q.value} : {}), ...(target > 1 ? {page:String(target)} : {}) } } }
watch(q, value => { draft.value = value })
watch([q,page], load, {immediate:true})
onBeforeUnmount(() => loadRequest?.abort())
if (session.can('roles.view')) void listRoles().then(value => { roles.value = value }).catch(() => {})
if (session.can('users.update')) void listRoles(true).then(value => {
  assignableRoleIds.value = new Set(value.map(role => role.id))
  if (!session.can('roles.view')) roles.value = value
}).catch(() => {})
</script>

<template>
  <PageHeading section="ADMINISTRATION" title="Users" description="Manage staff accounts and check who can sign in to the school workspace.">
    <template v-if="session.can('users.create')" #actions><RouterLink to="/users/new" class="btn btn-primary"><Icon name="plus" :size="18" /> Add user</RouterLink></template>
  </PageHeading>
  <Alert v-if="route.query.saved === '1'" kind="success" class="mb-4">User account saved.</Alert>
  <section class="panel" aria-label="Staff users">
    <div class="table-tools">
      <form role="search" aria-label="Search users" class="table-search" @submit.prevent="search">
        <label for="users-search" class="sr-only">Search by name or email</label>
        <div class="input-icon"><Icon name="search" :size="18" /><input id="users-search" v-model="draft" type="search" maxlength="120" placeholder="Search name or email…" /></div>
        <button class="btn btn-secondary" type="submit">Search</button>
      </form>
    </div>
    <div v-if="pending" class="empty-state compact" role="status">Loading users…</div>
    <div v-else-if="error" class="panel-content"><Alert>{{ availableError(error, 'The user list could not be loaded.') }} <button class="text-link" type="button" @click="load">Try again</button></Alert></div>
    <div v-else-if="!result?.data.length" class="empty-state compact">
      <span class="module-icon"><Icon name="users" /></span>
      <h2>{{ q ? 'No matching users' : 'No users to show' }}</h2>
      <p>{{ q ? 'Try another name or email address.' : 'Staff accounts will appear here when they’re added.' }}</p>
      <RouterLink v-if="q" class="text-link" to="/users">Clear search</RouterLink>
      <RouterLink v-else-if="page > 1" class="text-link" :to="goto(1)">Back to first page</RouterLink>
    </div>
    <template v-else>
      <div class="table-wrap">
        <table class="data-table users-table" role="table" aria-label="Staff accounts">
          <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Name and email</th><th scope="col" role="columnheader">Roles</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader"><span class="sr-only">Actions</span></th></tr></thead>
          <tbody role="rowgroup"><tr v-for="person in result.data" :key="person.id" role="row">
            <td role="cell"><div class="table-person"><span class="avatar light" aria-hidden="true">{{ person.name.slice(0,1).toUpperCase() }}</span><div><b>{{ person.name }}</b><small>{{ person.email }}</small></div></div></td>
            <td role="cell" data-label="Roles">{{ rolesFor(person) }}</td>
            <td role="cell" data-label="Status"><span :class="['pill', person.is_active ? 'pill-active' : 'pill-muted']"><span class="dot" aria-hidden="true"></span>{{ person.is_active ? 'Active' : 'Inactive' }}</span></td>
            <td role="cell"><RouterLink class="btn btn-secondary btn-small" :to="'/users/' + person.id" :aria-label="actionFor(person) + ' ' + person.name">{{ actionFor(person) }} <Icon name="chevron" :size="15" /></RouterLink></td>
          </tr></tbody>
        </table>
      </div>
      <div v-if="result.meta" class="pager" aria-label="User list pages">
        <p>Showing {{ result.meta.from }}–{{ result.meta.to }} of {{ result.meta.total }} users</p>
        <div class="pager-actions" v-if="result.meta.last_page > 1">
          <RouterLink v-if="page > 1" class="btn btn-secondary btn-small" :to="goto(page-1)"><Icon name="back" :size="15" /> Previous</RouterLink>
          <span>Page {{ result.meta.current_page }} of {{ result.meta.last_page }}</span>
          <RouterLink v-if="page < result.meta.last_page" class="btn btn-secondary btn-small" :to="goto(page+1)">Next <Icon name="chevron" :size="15" /></RouterLink>
        </div>
      </div>
    </template>
  </section>
</template>
