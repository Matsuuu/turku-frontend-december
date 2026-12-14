<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Check, Radio, Send, Vote } from '@lucide/vue'
import { supabase } from '../lib/supabase'
import type { Poll, PollOption, PollVote } from '../lib/database.types'
import { getDeviceId, getLocalVotedOption, setLocalVotedOption } from '../lib/device'

const props = defineProps<{
  refreshKey?: number
}>()

const deviceId = getDeviceId()

const loading = ref(true)
const submitting = ref(false)
const errorMessage = ref<string | null>(null)
const poll = ref<Poll | null>(null)
const options = ref<PollOption[]>([])
const votes = ref<PollVote[]>([])
const selectedOptionId = ref<string | null>(null)
const localVotedOptionId = ref<string | null>(null)
const isRealtimeConnected = ref(false)

const votedOptionId = computed(() => {
  if (!poll.value) return null
  const dbVote = votes.value.find((v) => v.device_id === deviceId)
  return dbVote?.option_id ?? localVotedOptionId.value
})

const hasVoted = computed(() => votedOptionId.value !== null)
const totalVotes = computed(() => votes.value.length)

function voteCountFor(optionId: string): number {
  return votes.value.filter((v) => v.option_id === optionId).length
}

function votePercentFor(optionId: string): number {
  if (totalVotes.value === 0) return 0
  return Math.round((voteCountFor(optionId) / totalVotes.value) * 100)
}

let fetchSequence = 0
let refreshTimer: number | null = null

function scheduleRefresh() {
  if (refreshTimer !== null) return
  refreshTimer = window.setTimeout(() => {
    refreshTimer = null
    void fetchActivePoll()
  }, 120)
}

async function fetchActivePoll() {
  const seq = ++fetchSequence
  errorMessage.value = null

  const { data: activePoll, error: pollError } = await supabase
    .from('polls')
    .select('*')
    .eq('is_active', true)
    .maybeSingle()

  if (seq !== fetchSequence) return

  if (pollError) {
    errorMessage.value = pollError.message
    loading.value = false
    return
  }

  const previousPollId = poll.value?.id ?? null
  poll.value = activePoll

  if (!activePoll) {
    options.value = []
    votes.value = []
    selectedOptionId.value = null
    localVotedOptionId.value = null
    loading.value = false
    return
  }

  if (previousPollId !== activePoll.id) {
    selectedOptionId.value = null
  }
  localVotedOptionId.value = getLocalVotedOption(activePoll.id)

  const [optionsRes, votesRes] = await Promise.all([
    supabase
      .from('poll_options')
      .select('*')
      .eq('poll_id', activePoll.id)
      .order('position', { ascending: true }),
    supabase
      .from('poll_votes')
      .select('*')
      .eq('poll_id', activePoll.id),
  ])

  if (seq !== fetchSequence) return

  if (optionsRes.error) {
    errorMessage.value = optionsRes.error.message
  } else {
    options.value = optionsRes.data ?? []
  }

  if (votesRes.error) {
    errorMessage.value = votesRes.error.message
  } else {
    votes.value = votesRes.data ?? []
  }

  if (selectedOptionId.value && !options.value.some((o) => o.id === selectedOptionId.value)) {
    selectedOptionId.value = null
  }

  loading.value = false
}

async function submitVote() {
  if (!poll.value || !selectedOptionId.value || hasVoted.value || submitting.value) return

  submitting.value = true
  errorMessage.value = null

  const targetPollId = poll.value.id
  const targetOptionId = selectedOptionId.value

  const { error } = await supabase.from('poll_votes').insert({
    poll_id: targetPollId,
    option_id: targetOptionId,
    device_id: deviceId,
  })

  if (error) {
    if (error.code === '23505') {
      errorMessage.value = 'This device has already answered this poll.'
    } else {
      errorMessage.value = error.message
    }
    await fetchActivePoll()
    submitting.value = false
    return
  }

  setLocalVotedOption(targetPollId, targetOptionId)
  localVotedOptionId.value = targetOptionId
  await fetchActivePoll()
  submitting.value = false
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    void fetchActivePoll()
  }
}

watch(
  () => props.refreshKey,
  () => {
    void fetchActivePoll()
  },
)

let channel: ReturnType<typeof supabase.channel> | null = null
let fallbackInterval: number | null = null

onMounted(() => {
  void fetchActivePoll()
  document.addEventListener('visibilitychange', handleVisibilityChange)

  channel = supabase
    .channel('active-poll-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'poll_state' }, () => {
      scheduleRefresh()
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'polls' }, () => {
      scheduleRefresh()
    })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'poll_options' }, () => {
      scheduleRefresh()
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'poll_votes' }, (payload) => {
      const incoming = payload.new as PollVote
      if (poll.value && incoming.poll_id === poll.value.id) {
        if (!votes.value.some((v) => v.id === incoming.id)) {
          votes.value = [...votes.value, incoming]
        }
      } else {
        scheduleRefresh()
      }
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'poll_votes' }, () => {
      scheduleRefresh()
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'poll_votes' }, () => {
      scheduleRefresh()
    })
    .subscribe((status) => {
      isRealtimeConnected.value = status === 'SUBSCRIBED'
      if (status === 'SUBSCRIBED') {
        void fetchActivePoll()
      }
    })

  // Fallback poll only when Realtime isn't connected (e.g. flaky conference Wi-Fi).
  fallbackInterval = window.setInterval(() => {
    if (!isRealtimeConnected.value && document.visibilityState === 'visible') {
      void fetchActivePoll()
    }
  }, 5000)
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if (refreshTimer !== null) {
    window.clearTimeout(refreshTimer)
  }
  if (fallbackInterval !== null) {
    window.clearInterval(fallbackInterval)
  }
  if (channel) {
    void supabase.removeChannel(channel)
  }
})
</script>

<template>
  <section class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
    <div class="mb-4 flex items-center justify-between gap-2">
      <h2 class="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-slate-500">
        <Vote class="h-4 w-4 text-indigo-500" />
        Live Poll
      </h2>
      <span
        v-if="poll"
        class="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
      >
        <Radio
          class="h-3.5 w-3.5 text-emerald-500"
          :class="{ 'animate-pulse': isRealtimeConnected }"
        />
        {{ isRealtimeConnected ? 'Live' : 'Active' }}
      </span>
    </div>

    <p v-if="loading" class="py-8 text-center text-sm text-slate-500">
      Loading active poll...
    </p>

    <div
      v-else-if="!poll"
      class="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center"
    >
      <p class="text-base font-medium text-slate-700">No active poll right now</p>
      <p class="mt-1 text-sm text-slate-500">
        When the host activates a poll, it will appear here automatically.
      </p>
    </div>

    <div v-else>
      <h3 class="text-xl font-semibold text-slate-900">
        {{ poll.question }}
      </h3>

      <p
        v-if="errorMessage"
        class="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
      >
        {{ errorMessage }}
      </p>

      <form v-if="!hasVoted" class="mt-5 space-y-2.5" @submit.prevent="submitVote">
        <label
          v-for="option in options"
          :key="option.id"
          class="flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 transition-colors"
          :class="
            selectedOptionId === option.id
              ? 'border-indigo-500 bg-indigo-50/60 text-indigo-950'
              : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
          "
        >
          <input
            v-model="selectedOptionId"
            type="radio"
            name="poll-option"
            :value="option.id"
            class="h-4 w-4 border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span class="text-sm font-medium">{{ option.label }}</span>
        </label>

        <div class="pt-2">
          <button
            type="submit"
            :disabled="!selectedOptionId || submitting"
            class="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <Send class="h-4 w-4" />
            {{ submitting ? 'Submitting...' : 'Submit answer' }}
          </button>
        </div>
      </form>

      <div v-else class="mt-5 space-y-3">
        <div
          v-for="option in options"
          :key="option.id"
          class="rounded-lg border p-3"
          :class="
            votedOptionId === option.id
              ? 'border-indigo-300 bg-indigo-50/40'
              : 'border-slate-200 bg-white'
          "
        >
          <div class="flex items-center justify-between gap-2 text-sm">
            <span class="inline-flex items-center gap-1.5 font-medium text-slate-800">
              {{ option.label }}
              <span
                v-if="votedOptionId === option.id"
                class="inline-flex items-center gap-1 rounded bg-indigo-100 px-1.5 py-0.5 text-xs font-medium text-indigo-700"
              >
                <Check class="h-3 w-3" />
                Your vote
              </span>
            </span>
            <span class="shrink-0 text-slate-600">
              {{ voteCountFor(option.id) }} ({{ votePercentFor(option.id) }}%)
            </span>
          </div>
          <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              class="h-full rounded-full transition-all duration-300"
              :class="votedOptionId === option.id ? 'bg-indigo-600' : 'bg-slate-400'"
              :style="{ width: `${votePercentFor(option.id)}%` }"
            />
          </div>
        </div>

        <p class="pt-1 text-xs text-slate-500">
          {{ totalVotes }} {{ totalVotes === 1 ? 'vote' : 'votes' }} total · One vote per device
        </p>
      </div>
    </div>
  </section>
</template>
