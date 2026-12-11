<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSession } from '../../stores/session'
import type { Permission, Role } from '../../services/contracts'
import { listPermissions, listRoles, saveRole } from '../../services/resources'
import { availableError, fieldError } from '../../services/request'
import Alert from '../../components/Alert.vue'
import Field from '../../components/Field.vue'
import PageHeading from '../../components/PageHeading.vue'
import Icon from '../../components/Icon.vue'

const session = useSession()
const roles = ref<Role[]>([])
const permissions = ref<Permission[]>([])
const selectedId = ref<number>()
const creating = ref(false)
const name = ref('')
const allowed = ref<number[]>([])
const loading = ref(true)
const loadError = ref<unknown>(null)
const permissionError = ref<unknown>(null)
const error = ref<unknown>(null)
const saving = ref(false)
const success = ref(false)
const selected = computed(() => roles.value.find(role => role.id === selectedId.value))
const protectedRole = computed(() => selected.value?.slug === 'school-admin')
const editable = computed(() => !permissionError.value && (creating.value ? session.can('roles.create') : !!selected.value && !protectedRole.value && session.can('roles.update')))
const canRename = computed(() => editable.value && !selected.value?.is_system)
const shownPermissions = computed(() => {
  const groups = new Map<string, Permission[]>()
  for (const permission of permissions.value) {
    const code = permission.slug || permission.name
    if (!editable.value && !allowed.value.includes(permission.id)) continue
    const group = code.includes('.') ? code.split('.')[0] : 'permissions'
    if (!groups.has(group)) groups.set(group, [])
    groups.get(group)?.push(permission)
  }
  return [...groups.entries()].sort(([first],[second]) => first.localeCompare(second))
})
function titleCase(value: string) { return value.replace(/[._-]/g, ' ').replace(/\b\w/g, char => char.toUpperCase()) }
function pick(role?: Role) {
  selectedId.value = role?.id
  creating.value = !role
  name.value = role?.name || ''
  allowed.value = [...(role?.permission_ids || [])]
  error.value = null
  success.value = false
}
async function load() {
  loading.value = true
  loadError.value = null
  permissionError.value = null
  try {
    const [roleResult, permissionResult] = await Promise.allSettled([listRoles(), listPermissions()])
    if (roleResult.status === 'rejected') throw roleResult.reason
    roles.value = roleResult.value
    if (permissionResult.status === 'fulfilled') permissions.value = permissionResult.value
    else { permissions.value = []; permissionError.value = permissionResult.reason }
    if (roles.value.length) pick(roles.value.find(role => role.id === selectedId.value) || roles.value[0])
    else if (session.can('roles.create')) pick()
  } catch (failure) { loadError.value = failure }
  finally { loading.value = false }
}
async function submit() {
  if (saving.value || !editable.value) return
  saving.value = true
  error.value = null
  success.value = false
  try {
    const saved = await saveRole({name:name.value.trim(),permission_ids:allowed.value},creating.value ? undefined : selectedId.value)
    roles.value = [...roles.value.filter(role => role.id !== saved.id),saved].sort((a,b) => a.name.localeCompare(b.name))
    pick(saved)
    if (session.user?.role_ids.includes(saved.id)) await session.ensure(true)
    success.value = true
  } catch (failure) { error.value = failure }
  finally { saving.value = false }
}
void load()
</script>

<template>
  <PageHeading section="ADMINISTRATION" title="Roles & permissions" description="Group permissions into roles and control who can access each part of the workspace.">
    <template v-if="!loading && !loadError && session.can('roles.create')" #actions><button class="btn btn-primary" type="button" :disabled="saving || !!permissionError" @click="pick()"><Icon name="plus" :size="18" /> New role</button></template>
  </PageHeading>
  <div v-if="loading" class="panel empty-state compact" role="status">Loading roles and permissions…</div>
  <div v-else-if="loadError" class="panel panel-content"><Alert>{{ availableError(loadError, 'Roles could not be loaded.') }} <button class="text-link" type="button" @click="load">Try again</button></Alert></div>
  <div v-else class="split-layout">
    <section class="panel role-panel" aria-label="School roles">
      <div class="panel-heading"><h2>School roles</h2><p>{{ roles.length }} {{ roles.length === 1 ? 'role' : 'roles' }}</p></div>
      <div class="role-list">
        <p v-if="!roles.length" class="field-hint">No roles have been added.</p>
        <button v-for="role in roles" :key="role.id" type="button" :aria-pressed="role.id === selectedId" :disabled="saving" @click="pick(role)">
          <span><b>{{ role.name }}</b><small>{{ role.permission_ids.length }} {{ role.permission_ids.length === 1 ? 'permission' : 'permissions' }}</small></span>
          <span v-if="role.is_system" class="pill pill-muted">System</span><Icon v-else name="chevron" :size="15" />
        </button>
      </div>
    </section>
    <section v-if="selected || creating" class="panel form-panel">
      <div class="panel-heading"><h2>{{ creating ? 'Create a role' : selected?.name }}</h2><p>{{ protectedRole ? 'The School Admin system role is protected.' : selected?.is_system ? 'This built-in role keeps its name. Authorized staff can update its permissions.' : 'Review or change individual permissions for this role.' }}</p></div>
      <div class="panel-content">
        <Alert v-if="success" kind="success" class="mb-4">Role saved.</Alert>
        <Alert v-if="error" class="mb-4">{{ availableError(error, 'The role could not be saved.') }}</Alert>
        <Alert v-if="permissionError" class="mb-4">{{ availableError(permissionError, 'Permission details could not be loaded.') }} <button class="text-link" type="button" @click="load">Try again</button></Alert>
        <form class="form-stack" @submit.prevent="submit">
          <Field label="Role name" for-id="role-name" :error="fieldError(error, 'name')" :required="canRename" v-slot="{description}">
            <input id="role-name" v-model="name" required maxlength="100" :readonly="!canRename" :disabled="saving" :aria-invalid="!!fieldError(error,'name')" :aria-describedby="description"/>
          </Field>
          <div v-if="!permissionError" class="permission-list">
            <h3>Permissions</h3>
            <p v-if="fieldError(error, 'permission_ids', true)" class="field-error mb-2" role="alert">{{ fieldError(error, 'permission_ids', true) }}</p>
            <p v-if="!shownPermissions.length" class="field-hint">No permissions assigned.</p>
            <fieldset v-for="[group,items] in shownPermissions" :key="group" class="choice-panel">
              <legend>{{ titleCase(group) }}</legend>
              <div class="option-grid">
                <label v-for="permission in items" :key="permission.id" class="check-label option">
                  <input v-if="editable" v-model="allowed" type="checkbox" :value="permission.id" :disabled="saving"/>
                  <Icon v-else name="check" :size="15" />
                  {{ permission.label || titleCase(permission.slug || permission.name) }}
                </label>
              </div>
            </fieldset>
          </div>
          <div v-if="editable" class="form-actions"><button class="btn btn-primary" type="submit" :disabled="saving"><Icon name="check" :size="17" /> {{ saving ? 'Saving…' : creating ? 'Create role' : 'Save role' }}</button></div>
        </form>
      </div>
    </section>
  </div>
</template>
