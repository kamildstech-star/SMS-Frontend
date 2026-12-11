import { defineStore } from 'pinia'
import { ref } from 'vue'
import { ApiError, api, ensureCsrf } from '../services/request'
import { currentUser } from '../services/resources'
import type { Capability, SessionUser } from '../services/contracts'

export const useSession = defineStore('session', () => {
  const user = ref<SessionUser | null>(null)
  const checked = ref(false)
  const checkError = ref<unknown>(null)
  let pending: Promise<void> | undefined
  let generation = 0
  function clear() {
    generation++
    pending = undefined
    user.value = null
    checked.value = true
    checkError.value = null
  }
  function can(permission: Capability) { return user.value?.permissions.includes(permission) ?? false }
  async function ensure(fresh = false) {
    if (checked.value && !fresh) return
    const current = generation
    pending ??= (async () => {
      try {
        const viewer = await currentUser()
        if (current === generation) {
          user.value = viewer
          checkError.value = null
        }
      } catch (error) {
        if (current === generation) {
          user.value = null
          checkError.value = error instanceof ApiError && error.status === 401 ? null : error
        }
      } finally {
        if (current === generation) {
          pending = undefined
          checked.value = true
        }
      }
    })()
    await pending
  }
  async function login(email: string, password: string) {
    // Initialize Sanctum before the credentials request. Server owns the session cookie.
    await ensureCsrf(true)
    await api('/login', 'POST', { email, password }, { noSessionRedirect: true })
    await ensure(true)
    if (checkError.value) throw checkError.value
    if (!user.value) throw new ApiError(422, 'Signed in, but the browser did not keep the session. Verify the application and session origins.')
  }
  async function logout() {
    try { await api('/logout', 'POST', undefined, { noSessionRedirect: true }) }
    catch (error) {
      if (!(error instanceof ApiError) || ![401, 419].includes(error.status)) throw error
      if (error.status === 419) {
        // A stale/missing session can fail CSRF before logout reaches its handler.
        await ensure(true)
        if (user.value || checkError.value) throw error
      }
    }
    clear()
  }
  return { user, checked, checkError, ensure, can, login, logout, clear }
})
