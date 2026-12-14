import { readonly, ref } from 'vue'
import {
  clearN8nSecret,
  loadN8nSecret,
  n8nRequest,
  N8N_BASE_URL,
  N8N_NAME_KEY,
  N8N_SECRET_KEY,
} from '../lib/n8n'

const isAdmin = ref(false)
const secretLoaded = ref(false)
const secretLoading = ref(false)
const secretError = ref<string | null>(null)

async function refreshN8nSecret() {
  secretLoading.value = true
  secretError.value = null

  const result = await loadN8nSecret()
  isAdmin.value = result.isAdmin
  secretLoaded.value = result.secretLoaded
  secretError.value = result.error
  secretLoading.value = false

  return result
}

function resetN8nSecret() {
  clearN8nSecret()
  isAdmin.value = false
  secretLoaded.value = false
  secretError.value = null
}

export function useN8nAdmin() {
  return {
    isAdmin: readonly(isAdmin),
    secretLoaded: readonly(secretLoaded),
    secretLoading: readonly(secretLoading),
    secretError: readonly(secretError),
    n8nBaseUrl: N8N_BASE_URL,
    nameKey: N8N_NAME_KEY,
    secretKey: N8N_SECRET_KEY,
    refreshN8nSecret,
    resetN8nSecret,
    n8nRequest,
  }
}
