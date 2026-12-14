<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import {
  Bot,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
  X,
} from '@lucide/vue'
import { supabase } from '../lib/supabase'
import type { Poll, PollOption, PollVote } from '../lib/database.types'
import { useAuth } from '../composables/useAuth'
import { useN8nAdmin } from '../composables/useN8nAdmin'
import OpenPrsCard from './OpenPrsCard.vue'
import WorkloadsTracker from './WorkloadsTracker.vue'

interface PollWithDetails extends Poll {
  options: PollOption[]
  votes: PollVote[]
}

const emit = defineEmits<{
  changed: []
}>()

const { user, authLoading, isLocalhostDev, sendMagicLink, devSignIn, signOut } = useAuth()
const {
  isAdmin,
  secretLoaded,
  secretLoading,
  secretError,
  n8nBaseUrl,
  nameKey,
  secretKey,
  refreshN8nSecret,
  resetN8nSecret,
  n8nRequest,
} = useN8nAdmin()

const email = ref('')
const sendingLink = ref(false)
const devSigningIn = ref(false)
const magicLinkSent = ref(false)
const authError = ref<string | null>(null)

const polls = ref<PollWithDetails[]>([])
const loadingPolls = ref(false)
const adminError = ref<string | null>(null)

const newQuestion = ref('')
const newOptions = ref<string[]>(['', ''])
const activateImmediately = ref(false)
const creatingPoll = ref(false)
const busyPollId = ref<string | null>(null)
const sendingAgentPollId = ref<string | null>(null)
const agentStatusByPoll = ref<Record<string, { ok: boolean; message: string }>>({})

async function handleSendMagicLink() {
  if (!email.value.trim() || sendingLink.value) return
  sendingLink.value = true
  authError.value = null
  magicLinkSent.value = false

  const { error } = await sendMagicLink(email.value)
  if (error) {
    authError.value = error.message
  } else {
    magicLinkSent.value = true
  }
  sendingLink.value = false
}

async function handleDevSignIn() {
  if (devSigningIn.value) return
  devSigningIn.value = true
  authError.value = null

  const { error } = await devSignIn()
  if (error) {
    authError.value = error.message
  }
  devSigningIn.value = false
}

async function handleSignOut() {
  authError.value = null
  resetN8nSecret()
  const { error } = await signOut()
  if (error) {
    authError.value = error.message
  } else {
    polls.value = []
  }
}

async function fetchAllPolls() {
  if (!user.value) return
  loadingPolls.value = true
  adminError.value = null

  const [pollsRes, optionsRes, votesRes] = await Promise.all([
    supabase.from('polls').select('*').order('created_at', { ascending: false }),
    supabase.from('poll_options').select('*').order('position', { ascending: true }),
    supabase.from('poll_votes').select('*'),
  ])

  if (pollsRes.error || optionsRes.error || votesRes.error) {
    adminError.value =
      pollsRes.error?.message ?? optionsRes.error?.message ?? votesRes.error?.message ?? 'Failed to load polls.'
    loadingPolls.value = false
    return
  }

  const optionsByPoll = new Map<string, PollOption[]>()
  for (const opt of optionsRes.data ?? []) {
    const list = optionsByPoll.get(opt.poll_id) ?? []
    list.push(opt)
    optionsByPoll.set(opt.poll_id, list)
  }

  const votesByPoll = new Map<string, PollVote[]>()
  for (const vote of votesRes.data ?? []) {
    const list = votesByPoll.get(vote.poll_id) ?? []
    list.push(vote)
    votesByPoll.set(vote.poll_id, list)
  }

  polls.value = (pollsRes.data ?? []).map((p) => ({
    ...p,
    options: optionsByPoll.get(p.id) ?? [],
    votes: votesByPoll.get(p.id) ?? [],
  }))

  loadingPolls.value = false
}

function addOptionField() {
  newOptions.value.push('')
}

function removeOptionField(index: number) {
  if (newOptions.value.length <= 2) return
  newOptions.value.splice(index, 1)
}

async function createPoll() {
  const question = newQuestion.value.trim()
  const cleanedOptions = newOptions.value.map((o) => o.trim()).filter(Boolean)

  if (!question) {
    adminError.value = 'Please enter a poll question.'
    return
  }
  if (cleanedOptions.length < 2) {
    adminError.value = 'Please provide at least two non-empty options.'
    return
  }

  creatingPoll.value = true
  adminError.value = null

  const { data: createdPoll, error: pollError } = await supabase
    .from('polls')
    .insert({
      question,
      is_active: activateImmediately.value,
    })
    .select()
    .single()

  if (pollError || !createdPoll) {
    adminError.value = pollError?.message ?? 'Failed to create poll.'
    creatingPoll.value = false
    return
  }

  const { error: optionsError } = await supabase.from('poll_options').insert(
    cleanedOptions.map((label, position) => ({
      poll_id: createdPoll.id,
      label,
      position,
    })),
  )

  if (optionsError) {
    adminError.value = optionsError.message
    creatingPoll.value = false
    return
  }

  newQuestion.value = ''
  newOptions.value = ['', '']
  activateImmediately.value = false
  creatingPoll.value = false

  await fetchAllPolls()
  emit('changed')
}

async function togglePollActive(pollItem: PollWithDetails) {
  busyPollId.value = pollItem.id
  adminError.value = null

  const { error } = await supabase
    .from('polls')
    .update({ is_active: !pollItem.is_active })
    .eq('id', pollItem.id)

  if (error) {
    adminError.value = error.message
  } else {
    await fetchAllPolls()
    emit('changed')
  }

  busyPollId.value = null
}

async function deletePoll(pollItem: PollWithDetails) {
  if (!window.confirm(`Delete poll "${pollItem.question}"? This also removes its votes.`)) {
    return
  }

  busyPollId.value = pollItem.id
  adminError.value = null

  const { error } = await supabase.from('polls').delete().eq('id', pollItem.id)

  if (error) {
    adminError.value = error.message
  } else {
    await fetchAllPolls()
    emit('changed')
  }

  busyPollId.value = null
}

function optionVoteCount(pollItem: PollWithDetails, optionId: string): number {
  return pollItem.votes.filter((v) => v.option_id === optionId).length
}

async function sendPollToAgent(pollItem: PollWithDetails) {
  if (!secretLoaded.value || sendingAgentPollId.value) return

  sendingAgentPollId.value = pollItem.id
  delete agentStatusByPoll.value[pollItem.id]

  const totalVotes = pollItem.votes.length
  const results = pollItem.options.map((opt) => {
    const votes = optionVoteCount(pollItem, opt.id)
    return {
      optionId: opt.id,
      label: opt.label,
      position: opt.position,
      votes,
      percentage: totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0,
    }
  })

  const maxVotes = results.reduce((max, r) => Math.max(max, r.votes), 0)
  const winners = maxVotes > 0 ? results.filter((r) => r.votes === maxVotes) : []

  const payload = {
    poll: {
      id: pollItem.id,
      question: pollItem.question,
      is_active: pollItem.is_active,
      created_at: pollItem.created_at,
    },
    totalVotes,
    results,
    winners,
    sentAt: new Date().toISOString(),
  }

  try {
    await n8nRequest('/webhook/poll-change-request', {
      method: 'POST',
      body: payload,
    })
    agentStatusByPoll.value[pollItem.id] = {
      ok: true,
      message: 'Sent to agent.',
    }
  } catch (err) {
    agentStatusByPoll.value[pollItem.id] = {
      ok: false,
      message: err instanceof Error ? err.message : 'Failed to send to agent.',
    }
  } finally {
    sendingAgentPollId.value = null
  }
}

let adminChannel: ReturnType<typeof supabase.channel> | null = null

function startAdminRealtime() {
  if (adminChannel) return
  adminChannel = supabase
    .channel('admin-polls-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'poll_votes' }, () => {
      void fetchAllPolls()
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'poll_state' }, () => {
      void fetchAllPolls()
    })
    .subscribe()
}

function stopAdminRealtime() {
  if (!adminChannel) return
  void supabase.removeChannel(adminChannel)
  adminChannel = null
}

watch(user, async (nextUser) => {
  if (nextUser) {
    const result = await refreshN8nSecret()
    if (result.isAdmin) {
      void fetchAllPolls()
      startAdminRealtime()
    } else {
      stopAdminRealtime()
      polls.value = []
    }
  } else {
    stopAdminRealtime()
    resetN8nSecret()
    polls.value = []
  }
})

onMounted(async () => {
  if (user.value) {
    const result = await refreshN8nSecret()
    if (result.isAdmin) {
      void fetchAllPolls()
      startAdminRealtime()
    }
  }
})

onUnmounted(() => {
  stopAdminRealtime()
})
</script>

<template>
  <section class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
    <div class="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
      <div>
        <h2 class="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-slate-500">
          <Lock class="h-4 w-4 text-slate-400" />
          Behind auth · Admin
        </h2>
        <p class="mt-0.5 text-xs text-slate-500">
          Create polls and control which single poll is active.
        </p>
      </div>

      <div v-if="user" class="flex items-center gap-2.5">
        <span class="text-xs text-slate-600">{{ user.email }}</span>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          @click="handleSignOut"
        >
          <LogOut class="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </div>

    <p v-if="authLoading" class="py-4 text-sm text-slate-500">
      Checking authentication...
    </p>

    <!-- Magic link login form -->
    <div v-else-if="!user" class="max-w-md">
      <p class="text-sm text-slate-600">
        Sign in with an email magic link to access the poll admin controls.
      </p>

      <form class="mt-3 flex flex-col gap-2.5 sm:flex-row" @submit.prevent="handleSendMagicLink">
        <input
          v-model="email"
          type="email"
          required
          placeholder="you@example.com"
          class="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
        <button
          type="submit"
          :disabled="sendingLink || !email.trim()"
          class="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Mail class="h-4 w-4" />
          {{ sendingLink ? 'Sending...' : 'Send magic link' }}
        </button>
      </form>

      <div v-if="isLocalhostDev" class="mt-4 border-t border-slate-100 pt-4">
        <button
          type="button"
          :disabled="devSigningIn"
          class="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
          @click="handleDevSignIn"
        >
          <Terminal class="h-4 w-4" />
          {{ devSigningIn ? 'Signing in...' : 'Sign in (localhost)' }}
        </button>
        <p class="mt-1.5 text-xs text-slate-500">
          Only shown on localhost in dev mode.
        </p>
      </div>

      <p
        v-if="magicLinkSent"
        class="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
      >
        Magic link sent to <strong>{{ email }}</strong>. Check your inbox and click the link to sign in.
      </p>

      <p
        v-if="authError"
        class="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
      >
        {{ authError }}
      </p>
    </div>

    <!-- Checking admin authorization -->
    <p v-else-if="secretLoading && !isAdmin" class="py-4 text-sm text-slate-500">
      Verifying admin access...
    </p>

    <!-- Signed in, but not an authorized admin -->
    <div
      v-else-if="!isAdmin"
      class="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900"
    >
      <ShieldAlert class="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
      <div>
        <p class="font-semibold">Access denied</p>
        <p class="mt-1 text-xs text-amber-800">
          <strong>{{ user.email }}</strong> is not authorized to access the admin panel.
        </p>
      </div>
    </div>

    <!-- Authenticated admin panel -->
    <div v-else class="space-y-8">
      <p
        v-if="adminError"
        class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
      >
        {{ adminError }}
      </p>

      <!-- Polls list -->
      <div>
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-sm font-semibold text-slate-800">
            All polls ({{ polls.length }})
          </h3>
          <button
            type="button"
            class="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
            @click="fetchAllPolls"
          >
            <RefreshCw class="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        <p v-if="loadingPolls && polls.length === 0" class="py-4 text-sm text-slate-500">
          Loading polls...
        </p>

        <p v-else-if="polls.length === 0" class="py-4 text-sm text-slate-500">
          No polls created yet. Add one below to get started.
        </p>

        <div v-else class="space-y-3">
          <article
            v-for="pollItem in polls"
            :key="pollItem.id"
            class="rounded-lg border p-4 transition-colors"
            :class="
              pollItem.is_active
                ? 'border-emerald-300 bg-emerald-50/30'
                : 'border-slate-200 bg-white'
            "
          >
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <span
                    class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
                    :class="
                      pollItem.is_active
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    "
                  >
                    {{ pollItem.is_active ? 'Active' : 'Inactive' }}
                  </span>
                  <span class="text-xs text-slate-500">
                    {{ pollItem.votes.length }} {{ pollItem.votes.length === 1 ? 'vote' : 'votes' }}
                  </span>
                </div>
                <h4 class="mt-1.5 text-base font-semibold text-slate-900">
                  {{ pollItem.question }}
                </h4>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  :disabled="!secretLoaded || sendingAgentPollId === pollItem.id"
                  class="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  @click="sendPollToAgent(pollItem)"
                >
                  <Bot class="h-3.5 w-3.5" />
                  {{ sendingAgentPollId === pollItem.id ? 'Sending...' : 'Send to agent' }}
                </button>
                <button
                  type="button"
                  :disabled="busyPollId === pollItem.id"
                  class="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50"
                  :class="
                    pollItem.is_active
                      ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  "
                  @click="togglePollActive(pollItem)"
                >
                  <Square v-if="pollItem.is_active" class="h-3 w-3" />
                  <Play v-else class="h-3 w-3" />
                  {{ pollItem.is_active ? 'Deactivate' : 'Set active' }}
                </button>
                <button
                  type="button"
                  :disabled="busyPollId === pollItem.id"
                  class="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                  @click="deletePoll(pollItem)"
                >
                  <Trash2 class="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>

            <p
              v-if="agentStatusByPoll[pollItem.id]"
              class="mt-2.5 rounded-md border px-2.5 py-1.5 text-xs"
              :class="
                agentStatusByPoll[pollItem.id].ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              "
            >
              {{ agentStatusByPoll[pollItem.id].message }}
            </p>

            <ul class="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
              <li
                v-for="opt in pollItem.options"
                :key="opt.id"
                class="flex items-center justify-between"
              >
                <span>{{ opt.label }}</span>
                <span class="font-medium text-slate-800">
                  {{ optionVoteCount(pollItem, opt.id) }}
                </span>
              </li>
            </ul>
          </article>
        </div>
      </div>

      <!-- Create new poll -->
      <form class="space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4" @submit.prevent="createPoll">
        <h3 class="text-sm font-semibold text-slate-800">Create a new poll</h3>

        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600" for="poll-question">
            Question
          </label>
          <input
            id="poll-question"
            v-model="newQuestion"
            type="text"
            required
            placeholder="e.g. What was your favorite frontend talk tonight?"
            class="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-xs font-medium text-slate-600">Options</span>
            <button
              type="button"
              class="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
              @click="addOptionField"
            >
              <Plus class="h-3.5 w-3.5" />
              Add option
            </button>
          </div>

          <div
            v-for="(_, index) in newOptions"
            :key="index"
            class="flex items-center gap-2"
          >
            <input
              v-model="newOptions[index]"
              type="text"
              :placeholder="`Option ${index + 1}`"
              class="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            <button
              v-if="newOptions.length > 2"
              type="button"
              aria-label="Remove option"
              class="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              @click="removeOptionField(index)"
            >
              <X class="h-3.5 w-3.5" />
              Remove
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label class="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              v-model="activateImmediately"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Set active immediately
          </label>

          <button
            type="submit"
            :disabled="creatingPoll"
            class="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus class="h-4 w-4" />
            {{ creatingPoll ? 'Creating...' : 'Create poll' }}
          </button>
        </div>
      </form>

      <!-- Workloads tracker -->
      <WorkloadsTracker />

      <!-- Open PRs from n8n -->
      <OpenPrsCard />

      <!-- n8n webhook secret status -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
        <div class="space-y-0.5">
          <div class="flex flex-wrap items-center gap-2">
            <KeyRound class="h-3.5 w-3.5 text-slate-500" />
            <span class="font-semibold text-slate-700">n8n Webhook Secret</span>
            <span
              v-if="secretLoading"
              class="rounded-full bg-slate-200 px-2 py-0.5 font-medium text-slate-600"
            >
              Checking...
            </span>
            <span
              v-else-if="secretLoaded"
              class="rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800"
            >
              Loaded in memory
            </span>
            <span
              v-else-if="!isAdmin"
              class="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800"
            >
              Not an admin
            </span>
            <span
              v-else
              class="rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800"
            >
              Not configured
            </span>
          </div>
          <p v-if="secretError" class="text-red-600">
            {{ secretError }}
          </p>
          <p v-else-if="secretLoaded" class="text-slate-500">
            Ready — Basic Auth header attached automatically for
            <code class="rounded bg-slate-200/70 px-1 py-0.5">{{ n8nBaseUrl }}</code>.
          </p>
          <p v-else-if="!secretLoading && !isAdmin" class="text-slate-500">
            Add your email to <code class="rounded bg-slate-200/70 px-1 py-0.5">public.admin_users</code> in Supabase to pull secrets.
          </p>
          <p v-else-if="!secretLoading" class="text-slate-500">
            Set <code class="rounded bg-slate-200/70 px-1 py-0.5">{{ nameKey }}</code> and
            <code class="rounded bg-slate-200/70 px-1 py-0.5">{{ secretKey }}</code> in
            <code class="rounded bg-slate-200/70 px-1 py-0.5">public.app_secrets</code>.
          </p>
        </div>

        <button
          type="button"
          :disabled="secretLoading"
          class="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          @click="refreshN8nSecret"
        >
          <RefreshCw class="h-3 w-3" :class="{ 'animate-spin': secretLoading }" />
          Reload
        </button>
      </div>
    </div>
  </section>
</template>
