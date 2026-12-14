import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'
import { createClient } from '@supabase/supabase-js'

function loadEnvFile(filename) {
  const fullPath = resolve(process.cwd(), filename)
  if (!existsSync(fullPath)) return

  for (const line of readFileSync(fullPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex === -1) continue
    const key = trimmed.slice(0, eqIndex).trim()
    const rawValue = trimmed.slice(eqIndex + 1).trim()
    const value = rawValue.replace(/^(['"])(.*)\1$/, '$2')
    if (key && process.env[key] === undefined) {
      process.env[key] = value
    }
  }
}

loadEnvFile('.env.local')
loadEnvFile('.env')

const supabaseUrl = process.env.VITE_SUPABASE_URL
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const usingServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY in .env.local.')
  process.exit(1)
}

const skipConfirm = process.argv.includes('--yes') || process.argv.includes('-y')

if (!skipConfirm && input.isTTY) {
  const rl = createInterface({ input, output })
  const answer = await rl.question(
    'This will delete all polls, options, votes, and workloads (keeping admin_users and app_secrets). Continue? [y/N] ',
  )
  rl.close()
  if (answer.trim().toLowerCase() !== 'y' && answer.trim().toLowerCase() !== 'yes') {
    console.log('Aborted.')
    process.exit(0)
  }
}

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

if (!usingServiceRole) {
  const email = process.env.VITE_DEV_ADMIN_EMAIL?.trim()
  const password = process.env.VITE_DEV_ADMIN_PASSWORD

  if (!email || !password) {
    console.error(
      'Missing VITE_DEV_ADMIN_EMAIL / VITE_DEV_ADMIN_PASSWORD (or SUPABASE_SERVICE_ROLE_KEY).',
    )
    process.exit(1)
  }

  const { error: authError } = await supabase.auth.signInWithPassword({ email, password })
  if (authError) {
    console.error('Failed to sign in:', authError.message)
    process.exit(1)
  }
}

const ZERO_UUID = '00000000-0000-0000-0000-000000000000'

const workloadsRes = await supabase
  .from('workloads')
  .delete()
  .neq('id', ZERO_UUID)
  .select('id')

if (workloadsRes.error) {
  console.error('Failed to empty workloads:', workloadsRes.error.message)
  process.exit(1)
}

// Deleting polls cascades to poll_options and poll_votes and resets poll_state.active_poll_id to null.
const pollsRes = await supabase
  .from('polls')
  .delete()
  .neq('id', ZERO_UUID)
  .select('id')

if (pollsRes.error) {
  console.error('Failed to empty polls:', pollsRes.error.message)
  process.exit(1)
}

console.log(
  `Database emptied: deleted ${pollsRes.data.length} poll(s) (with options & votes) and ${workloadsRes.data.length} workload(s).`,
)
