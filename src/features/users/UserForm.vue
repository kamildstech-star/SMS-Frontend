<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from '../../stores/session'
import { getUser, listRoles, saveUser } from '../../services/resources'
import { availableError, fieldError } from '../../services/request'
import { canEditStaffAccount } from '../../services/access'
import type { Role, UserInput } from '../../services/contracts'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import Icon from '../../components/Icon.vue'
import PageHeading from '../../components/PageHeading.vue'
import PasswordField from '../../components/PasswordField.vue'

const route = useRoute()
const router = useRouter()
const session = useSession()
const id = computed(() => route.params.id === undefined ? undefined : Number(route.params.id))
const edit = computed(() => id.value !== undefined)
const canWrite = computed(() => session.can(edit.value ? 'users.update' : 'users.create'))
const userHome = computed(() => session.can('users.view') ? '/users' : '/dashboard')
const fields = reactive({ name:'', email:'', password:'', confirmation:'', roleIds:[] as number[], active:true })
const originalActive = ref(true)
const originalRoleIds = ref<number[]>([])
const isSelf = computed(() => edit.value && session.user?.id === id.value)
const visibleRoles = computed(() => {
  const map = new Map(roles.value.map(role => [role.id, role]))
  for (const roleId of originalRoleIds.value) {
    if (!map.has(roleId)) map.set(roleId, {id:roleId,name:'Assigned role',permission_ids:[]})
  }
  return [...map.values()]
})
const editableRoleIds = computed(() => assignable.value ? new Set(assignable.value.map(role => role.id)) : undefined)
const writable = computed(() => !edit.value ? canWrite.value : canEditStaffAccount(
  session.user?.id,
  {id:id.value!,role_ids:originalRoleIds.value},
  canWrite.value,
  editableRoleIds.value,
))
const description = computed(() => writable.value ? 'Changes take effect on the server when you save.'
  : roleError.value ? 'Role information is temporarily unavailable.'
  : isSelf.value ? 'Manage your own name from My profile.'
  : canWrite.value && edit.value ? 'This user has a role beyond your own access. You can view this account but cannot change it.'
  : 'Your account can view staff details but cannot change them.')
const loading = ref(true)
const busy = ref(false)
const loadingError = ref<unknown>(null)
const roleError = ref<unknown>(null)
const error = ref<unknown>(null)
const localError = ref('')
const roles = ref<Role[]>([])
const assignable = ref<Role[]>()
let generation = 0
async function loadRoles(current: number) {
  const needAssignable = canWrite.value && !isSelf.value
  if (!needAssignable && !session.can('roles.view')) return
  roleError.value = null
  try {
    const available = await listRoles(needAssignable)
    if (generation !== current) return
    if (needAssignable) assignable.value = available
    const assigned = new Set(originalRoleIds.value)
    roles.value = available.filter(role => needAssignable && writable.value ? true : assigned.has(role.id))
    if (needAssignable && session.can('roles.view') && originalRoleIds.value.some(roleId => !editableRoleIds.value?.has(roleId))) {
      const allRoles = await listRoles()
      if (generation === current) roles.value = allRoles.filter(role => assigned.has(role.id))
    }
  } catch (failure) {
    if (generation === current && needAssignable && !assignable.value) roleError.value = failure
  }
}
async function load() {
  const current = ++generation
  loading.value = true
  loadingError.value = null
  roleError.value = null
  error.value = null
  localError.value = ''
  roles.value = []
  assignable.value = undefined
  Object.assign(fields, {name:'',email:'',password:'',confirmation:'',roleIds:[],active:true})
  try {
    const user = id.value === undefined ? null : await getUser(id.value)
    if (generation !== current) return
    if (user) Object.assign(fields, {name:user.name,email:user.email,roleIds:[...user.role_ids],active:user.is_active})
    originalActive.value = fields.active
    originalRoleIds.value = [...fields.roleIds]
    await loadRoles(current)
  } catch (failure) { if (generation === current) loadingError.value = failure }
  finally { if (generation === current) loading.value = false }
}
watch(id, load, {immediate:true})
onBeforeUnmount(() => { generation++ })
async function submit() {
  if (!writable.value || busy.value || loading.value || loadingError.value || roleError.value || !assignable.value) return
  const current = generation
  const target = id.value
  error.value = null
  localError.value = ''
  if ((fields.password || fields.confirmation) && fields.password !== fields.confirmation) { localError.value = 'Passwords do not match.'; return }
  busy.value = true
  try {
    const payload: UserInput = { name:fields.name.trim(), email:fields.email.trim(), is_active:fields.active }
    if (!edit.value || fields.roleIds.length !== originalRoleIds.value.length || fields.roleIds.some(roleId => !originalRoleIds.value.includes(roleId))) payload.role_ids = fields.roleIds
    if (fields.password || !edit.value) Object.assign(payload,{password:fields.password,password_confirmation:fields.confirmation})
    await saveUser(payload,target)
    if (generation !== current) return
    fields.password = ''
    fields.confirmation = ''
    await router.push({path:userHome.value,query:{saved:userHome.value === '/users' ? '1' : 'user'}})
  } catch (failure) { if (generation === current) error.value = failure }
  finally { busy.value = false }
}
</script>

<template>
  <RouterLink :to="userHome" class="back-link"><Icon name="back" :size="17" /> {{ userHome === '/users' ? 'Back to users' : 'Back to overview' }}</RouterLink>
  <PageHeading section="ADMINISTRATION" :title="edit ? (writable ? 'Edit user' : 'View user') : 'Add user'" :description="edit ? 'Review account information, access and status.' : 'Create a staff account and give it the roles it needs.'" />
  <section class="panel form-panel narrow-panel">
    <div v-if="loading" class="empty-state compact" role="status">Loading account details…</div>
    <div v-else-if="loadingError" class="panel-content"><Alert>{{ availableError(loadingError, 'We couldn’t load this account.') }} <button type="button" class="text-link" @click="load">Try again</button></Alert></div>
    <template v-else>
      <div class="panel-heading"><h2>Staff account</h2><p>{{ description }}</p></div>
      <div class="panel-content">
        <Alert v-if="isSelf" kind="info" class="mb-4">Use <RouterLink class="text-link" to="/profile">My profile</RouterLink> to change your own display name. Your account access cannot be changed here.</Alert>
        <Alert v-if="error" class="mb-4">{{ availableError(error, 'We couldn’t save this account.') }}</Alert>
        <form class="form-stack" @submit.prevent="submit">
          <div class="two-cols">
            <Field label="Full name" for-id="user-name" :error="fieldError(error, 'name')" required v-slot="{description}">
              <input id="user-name" v-model="fields.name" type="text" required autocomplete="name" maxlength="140" :readonly="!writable || isSelf" :disabled="busy" :aria-invalid="!!fieldError(error, 'name')" :aria-describedby="description" />
            </Field>
            <Field label="Email address" for-id="user-email" :error="fieldError(error, 'email')" required v-slot="{description}">
              <input id="user-email" v-model="fields.email" type="email" required autocomplete="off" maxlength="254" :readonly="!writable || isSelf" :disabled="busy" :aria-invalid="!!fieldError(error, 'email')" :aria-describedby="description" />
            </Field>
          </div>
          <div v-if="writable && !isSelf" class="two-cols">
            <PasswordField id="user-password" v-model="fields.password" :label="edit ? 'New password' : 'Password'" :hint="edit ? 'Leave blank to keep the current password.' : 'Use at least 12 characters.'" :error="fieldError(error, 'password')" :required="!edit" :disabled="busy" />
            <PasswordField id="user-confirmation" v-model="fields.confirmation" label="Confirm password" :error="localError || fieldError(error, 'password_confirmation')" :required="!edit" :disabled="busy" />
          </div>
          <fieldset class="choice-panel">
            <legend>Assigned roles</legend>
            <p v-if="writable && !roleError" class="field-hint">Assign only the access this staff member needs.</p>
            <Alert v-if="roleError" class="mt-2">{{ availableError(roleError, 'Roles could not be loaded.') }} Load roles before saving changes. <button type="button" class="text-link" @click="loadRoles(generation)">Retry loading roles</button></Alert>
            <div v-else-if="visibleRoles.length" class="option-grid">
              <label v-for="role in visibleRoles" :key="role.id" class="check-label option"><input v-model="fields.roleIds" :value="role.id" type="checkbox" :disabled="busy || !writable || !editableRoleIds?.has(role.id)" /> <span>{{ role.name }}</span></label>
            </div>
            <p v-else class="field-hint"> {{ fields.roleIds.length ? fields.roleIds.length + ' role assignments.' : 'No roles to show.' }} </p>
            <p v-if="fieldError(error, 'role_ids', true)" class="field-error" role="alert">{{ fieldError(error, 'role_ids', true) }}</p>
          </fieldset>
          <fieldset class="choice-panel">
            <legend>Account status</legend>
            <label class="check-label"><input v-model="fields.active" type="checkbox" :disabled="busy || !writable || isSelf" /> Account is active</label>
            <p v-if="writable && edit && originalActive && !fields.active" class="field-hint">Saving this change will prevent this user from signing in and end their current sessions.</p>
            <p v-if="fieldError(error, 'is_active')" class="field-error" role="alert">{{ fieldError(error, 'is_active') }}</p>
          </fieldset>
          <div class="form-actions">
            <RouterLink :to="userHome" class="btn btn-secondary">{{ canWrite && !isSelf ? 'Cancel' : userHome === '/users' ? 'Back to users' : 'Back to overview' }}</RouterLink>
            <button v-if="writable" class="btn btn-primary" type="submit" :disabled="busy || !!roleError || !assignable"><Icon :name="edit ? 'check' : 'plus'" :size="17" /> {{ busy ? 'Saving…' : edit ? 'Save changes' : 'Create user' }}</button>
          </div>
        </form>
      </div>
    </template>
  </section>
</template>
