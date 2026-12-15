<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { Sparkles, X } from '@lucide/vue'

const open = ref(false)

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    open.value = false
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2">
    <div
      v-if="open"
      role="dialog"
      aria-label="Ask AI"
      class="w-[calc(100vw-2rem)] max-w-xs overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
    >
      <div class="flex items-center justify-between border-b border-slate-100 bg-slate-900 px-4 py-3 text-white">
        <div class="flex items-center gap-2 text-sm font-semibold">
          <Sparkles class="h-4 w-4 text-indigo-300" />
          Ask AI
        </div>
        <button
          type="button"
          aria-label="Close Ask AI"
          class="rounded-md p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          @click="open = false"
        >
          <X class="h-4 w-4" />
        </button>
      </div>

      <div class="p-4">
        <div class="rounded-xl rounded-tl-sm bg-slate-100 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800">
          What are you looking for in here? This is a meetup demo, not a B2B SaaS?
        </div>

        <button
          type="button"
          class="mt-3 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
          @click="open = false"
        >
          Fair enough
        </button>
      </div>
    </div>

    <button
      type="button"
      :aria-expanded="open"
      class="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-transform hover:bg-slate-800 active:scale-95"
      @click="open = !open"
    >
      <X v-if="open" class="h-4 w-4" />
      <Sparkles v-else class="h-4 w-4 text-indigo-300" />
      <span>Ask AI</span>
    </button>
  </div>
</template>
