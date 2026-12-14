<script setup lang="ts">
import { ref, watch } from 'vue'
import { ExternalLink, GitBranch, GitPullRequest, RefreshCw } from '@lucide/vue'
import { useN8nAdmin } from '../composables/useN8nAdmin'

interface PullRequestItem {
  id?: string | number
  number?: number
  title?: string
  url?: string
  html_url?: string
  state?: string
  draft?: boolean
  author?: string | { login?: string; name?: string }
  user?: { login?: string }
  head?: { ref?: string }
  branch?: string
  created_at?: string
  createdAt?: string
  updated_at?: string
  updatedAt?: string
}

interface OpenPrsResponse {
  count?: number
  pullRequests?: PullRequestItem[]
}

const { secretLoaded, n8nRequest } = useN8nAdmin()

const loading = ref(false)
const errorMessage = ref<string | null>(null)
const pullRequests = ref<PullRequestItem[]>([])
const totalCount = ref<number | null>(null)

function prLink(pr: PullRequestItem): string | null {
  return pr.html_url ?? pr.url ?? null
}

function prAuthor(pr: PullRequestItem): string | null {
  if (typeof pr.author === 'string' && pr.author) return pr.author
  if (pr.author && typeof pr.author === 'object') {
    return pr.author.login ?? pr.author.name ?? null
  }
  return pr.user?.login ?? null
}

function prBranch(pr: PullRequestItem): string | null {
  return pr.branch ?? pr.head?.ref ?? null
}

function prDate(pr: PullRequestItem): string | null {
  const raw = pr.created_at ?? pr.createdAt ?? pr.updated_at ?? pr.updatedAt
  if (!raw) return null
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toLocaleDateString()
}

async function fetchOpenPrs() {
  if (!secretLoaded.value || loading.value) return
  loading.value = true
  errorMessage.value = null

  try {
    const data = await n8nRequest<OpenPrsResponse>('/webhook/open-prs')
    const list = Array.isArray(data?.pullRequests) ? data.pullRequests : []
    pullRequests.value = list
    totalCount.value = typeof data?.count === 'number' ? data.count : list.length
  } catch (err) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to load open PRs.'
  } finally {
    loading.value = false
  }
}

watch(
  secretLoaded,
  (ready) => {
    if (ready) {
      void fetchOpenPrs()
    } else {
      pullRequests.value = []
      totalCount.value = null
      errorMessage.value = null
    }
  },
  { immediate: true },
)
</script>

<template>
  <div class="rounded-lg border border-slate-200 bg-white p-4">
    <div class="mb-3 flex items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <h3 class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <GitPullRequest class="h-4 w-4 text-slate-500" />
          Open PRs
        </h3>
        <span
          v-if="totalCount !== null"
          class="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
        >
          {{ totalCount }}
        </span>
      </div>

      <button
        type="button"
        :disabled="!secretLoaded || loading"
        class="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        @click="fetchOpenPrs"
      >
        <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': loading }" />
        {{ loading ? 'Loading...' : 'Refresh' }}
      </button>
    </div>

    <p v-if="!secretLoaded" class="text-xs text-slate-500">
      Waiting for n8n credentials to load into memory...
    </p>

    <p
      v-else-if="errorMessage"
      class="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
    >
      {{ errorMessage }}
    </p>

    <p v-else-if="loading && totalCount === null" class="py-3 text-sm text-slate-500">
      Fetching open pull requests...
    </p>

    <p v-else-if="pullRequests.length === 0" class="py-3 text-sm text-slate-500">
      No open pull requests right now.
    </p>

    <ul v-else class="divide-y divide-slate-100">
      <li
        v-for="(pr, index) in pullRequests"
        :key="pr.id ?? pr.number ?? index"
        class="flex flex-wrap items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <span v-if="pr.number !== undefined" class="font-mono text-xs text-slate-400">
              #{{ pr.number }}
            </span>
            <a
              v-if="prLink(pr)"
              :href="prLink(pr)!"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1 text-sm font-medium text-indigo-700 hover:underline"
            >
              {{ pr.title || 'Untitled PR' }}
              <ExternalLink class="h-3 w-3 shrink-0" />
            </a>
            <span v-else class="text-sm font-medium text-slate-800">
              {{ pr.title || 'Untitled PR' }}
            </span>
            <span
              v-if="pr.draft"
              class="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600"
            >
              Draft
            </span>
          </div>

          <p class="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
            <span v-if="prAuthor(pr)">by {{ prAuthor(pr) }}</span>
            <span v-if="prBranch(pr)" class="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
              <GitBranch class="h-3 w-3" />
              {{ prBranch(pr) }}
            </span>
            <span v-if="prDate(pr)">{{ prDate(pr) }}</span>
          </p>
        </div>
      </li>
    </ul>
  </div>
</template>
