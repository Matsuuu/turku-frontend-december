<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { Activity, CheckCircle2, Clock, Loader2, RefreshCw, XCircle } from '@lucide/vue'
import { supabase } from '../lib/supabase'
import type { Workload } from '../lib/database.types'

const loading = ref(true)
const errorMessage = ref<string | null>(null)
const workloads = ref<Workload[]>([])

const activeWorkloads = computed(() =>
  workloads.value.filter((w) => w.status === 'in_progress' || w.status === 'queued'),
)

const completedWorkloads = computed(() =>
  workloads.value.filter((w) => w.status === 'finished' || w.status === 'failed'),
)

function statusLabel(status: string): string {
  switch (status) {
    case 'queued':
      return 'Queued'
    case 'in_progress':
      return 'In progress'
    case 'finished':
      return 'Finished'
    case 'failed':
      return 'Failed'
    default:
      return status
  }
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'in_progress':
      return 'bg-indigo-100 text-indigo-800'
    case 'queued':
      return 'bg-amber-100 text-amber-800'
    case 'finished':
      return 'bg-emerald-100 text-emerald-800'
    case 'failed':
      return 'bg-red-100 text-red-700'
    default:
      return 'bg-slate-100 text-slate-600'
  }
}

function formatTime(iso: string | null): string {
  if (!iso) return ''
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

async function fetchWorkloads() {
  errorMessage.value = null
  const { data, error } = await supabase
    .from('workloads')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20)

  if (error) {
    errorMessage.value = error.message
  } else {
    workloads.value = data ?? []
  }

  loading.value = false
}

let channel: ReturnType<typeof supabase.channel> | null = null

onMounted(() => {
  void fetchWorkloads()

  channel = supabase
    .channel('admin-workloads-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'workloads' }, () => {
      void fetchWorkloads()
    })
    .subscribe()
})

onUnmounted(() => {
  if (channel) {
    void supabase.removeChannel(channel)
  }
})
</script>

<template>
  <div class="rounded-lg border border-slate-200 bg-white p-4">
    <div class="mb-3 flex items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <h3 class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <Activity class="h-4 w-4 text-slate-500" />
          Workloads
        </h3>
        <span
          v-if="activeWorkloads.length > 0"
          class="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700"
        >
          <Loader2 class="h-3 w-3 animate-spin" />
          {{ activeWorkloads.length }} in progress
        </span>
        <span
          v-else-if="!loading"
          class="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
        >
          Idle
        </span>
      </div>

      <button
        type="button"
        class="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
        @click="fetchWorkloads"
      >
        <RefreshCw class="h-3.5 w-3.5" />
        Refresh
      </button>
    </div>

    <p
      v-if="errorMessage"
      class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
    >
      {{ errorMessage }}
    </p>

    <p v-else-if="loading" class="py-3 text-sm text-slate-500">
      Loading workloads...
    </p>

    <p v-else-if="workloads.length === 0" class="py-3 text-sm text-slate-500">
      No workloads recorded yet.
    </p>

    <div v-else class="space-y-3">
      <!-- Active / in-progress banner list -->
      <div v-if="activeWorkloads.length > 0" class="space-y-2">
        <div
          v-for="item in activeWorkloads"
          :key="item.id"
          class="flex items-start justify-between gap-3 rounded-lg border border-indigo-200 bg-indigo-50/60 px-3.5 py-2.5"
        >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <Loader2 v-if="item.status === 'in_progress'" class="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-600" />
              <Clock v-else class="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span class="text-sm font-semibold text-indigo-950">
                {{ item.title }}
              </span>
              <span
                class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                :class="statusBadgeClass(item.status)"
              >
                {{ statusLabel(item.status) }}
              </span>
            </div>
            <p v-if="item.details" class="mt-1 text-xs text-indigo-900/80">
              {{ item.details }}
            </p>
          </div>
          <span class="shrink-0 text-[11px] text-indigo-700/80">
            {{ formatTime(item.created_at) }}
          </span>
        </div>
      </div>

      <!-- Recent finished / failed workloads -->
      <ul v-if="completedWorkloads.length > 0" class="divide-y divide-slate-100">
        <li
          v-for="item in completedWorkloads"
          :key="item.id"
          class="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0"
        >
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <CheckCircle2 v-if="item.status === 'finished'" class="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <XCircle v-else class="h-3.5 w-3.5 shrink-0 text-red-500" />
              <span class="text-sm font-medium text-slate-800">
                {{ item.title }}
              </span>
              <span
                class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                :class="statusBadgeClass(item.status)"
              >
                {{ statusLabel(item.status) }}
              </span>
            </div>
            <p v-if="item.details" class="mt-0.5 text-xs text-slate-500">
              {{ item.details }}
            </p>
          </div>
          <span class="shrink-0 text-[11px] text-slate-400">
            {{ formatTime(item.finished_at ?? item.updated_at) }}
          </span>
        </li>
      </ul>
    </div>
  </div>
</template>
