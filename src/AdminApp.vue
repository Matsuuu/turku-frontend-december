<script setup lang="ts">
import AdminSection from './components/AdminSection.vue'

const pollUrl = import.meta.env.BASE_URL
</script>

<template>
  <div class="min-h-screen bg-slate-50">
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-2xl items-center justify-between gap-4 px-4 py-6">
        <div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">
            Turku &lt;3 Frontend December Polling platform
          </h1>
          <p class="mt-1 text-sm text-slate-500">
            Admin controls — manage polls and active state.
          </p>
        </div>

        <a
          :href="pollUrl"
          class="shrink-0 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          &larr; Back to poll
        </a>
      </div>
    </header>

    <main class="mx-auto max-w-2xl px-4 py-8">
      <AdminSection />
    </main>
  </div>
</template>
