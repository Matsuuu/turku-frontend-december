import { ref } from 'vue'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

const isLocalhostDev =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

const session = ref<Session | null>(null)
const user = ref<User | null>(null)
const authLoading = ref(true)
let initialized = false

async function initAuth() {
  if (initialized) return
  initialized = true

  const { data } = await supabase.auth.getSession()
  session.value = data.session
  user.value = data.session?.user ?? null
  authLoading.value = false

  supabase.auth.onAuthStateChange((_event, nextSession) => {
    session.value = nextSession
    user.value = nextSession?.user ?? null
    authLoading.value = false
  })
}

export function useAuth() {
  void initAuth()

  async function sendMagicLink(email: string) {
    return supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        shouldCreateUser: false,
        emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}admin/`,
      },
    })
  }

  async function devSignIn(): Promise<{ error: { message: string } | null }> {
    if (!isLocalhostDev) {
      return { error: { message: 'Dev sign-in is only available on localhost.' } }
    }

    const devEmail = import.meta.env.VITE_DEV_ADMIN_EMAIL?.trim()
    const devPassword = import.meta.env.VITE_DEV_ADMIN_PASSWORD

    if (!devEmail || !devPassword) {
      return {
        error: {
          message:
            'Missing VITE_DEV_ADMIN_EMAIL or VITE_DEV_ADMIN_PASSWORD in .env.local.',
        },
      }
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: devEmail,
      password: devPassword,
    })
    return { error }
  }

  async function signOut() {
    return supabase.auth.signOut()
  }

  return {
    session,
    user,
    authLoading,
    isLocalhostDev,
    sendMagicLink,
    devSignIn,
    signOut,
  }
}
