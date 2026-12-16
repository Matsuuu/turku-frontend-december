<script setup lang="ts">
import { Shield } from '@lucide/vue'
import ActivePoll from './components/ActivePoll.vue'
import AskAiGag from './components/AskAiGag.vue'
import PollQrCode from './components/PollQrCode.vue'

const adminUrl = `${import.meta.env.BASE_URL}admin/`
</script>

<template>
  <div class="min-h-screen bg-green-100">
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-6">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">
            Turku &lt;3 Frontend December Polling platform
          </h1>
          <p class="mt-1 text-sm text-slate-500">
            Answer the active poll below — one vote per device.
          </p>
        </div>

        <a
          :href="adminUrl"
          class="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <Shield class="h-3.5 w-3.5" />
          Admin
        </a>
      </div>
    </header>

    <main class="mx-auto max-w-2xl space-y-8 px-4 py-8">
      <ActivePoll :refresh-key="0" />
      <PollQrCode />
    </main>

    <footer class="mx-auto max-w-2xl px-4 pb-20 text-center text-xs text-slate-400">
      Sorry if this looks like AI slop, it is
    </footer>

    <AskAiGag />
  </div>
</template>
