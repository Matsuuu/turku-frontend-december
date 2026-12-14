<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { Check, Copy, QrCode } from '@lucide/vue'
import QRCode from 'qrcode'

const currentUrl = ref('')
const qrDataUrl = ref('')
const copied = ref(false)

function getCleanUrl(): string {
  // Strip hash fragments so Supabase magic-link tokens are never encoded in the QR code.
  return `${window.location.origin}${window.location.pathname}${window.location.search}`
}

async function generateQr() {
  const url = getCleanUrl()
  currentUrl.value = url
  qrDataUrl.value = await QRCode.toDataURL(url, {
    width: 220,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  })
}

async function copyUrl() {
  if (!currentUrl.value) return
  try {
    await navigator.clipboard.writeText(currentUrl.value)
    copied.value = true
    window.setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    // Clipboard access can fail on non-HTTPS origins; ignore gracefully.
  }
}

onMounted(() => {
  void generateQr()
  window.addEventListener('popstate', generateQr)
})

onUnmounted(() => {
  window.removeEventListener('popstate', generateQr)
})
</script>

<template>
  <section class="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
    <div class="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div class="text-center sm:text-left">
        <h2 class="inline-flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-slate-500">
          <QrCode class="h-4 w-4 text-indigo-500" />
          Join the poll
        </h2>
        <p class="mt-1 text-sm text-slate-600">
          Scan the QR code to open this page on your device.
        </p>
        <p class="mt-2 break-all font-mono text-xs text-slate-500">
          {{ currentUrl }}
        </p>
        <button
          type="button"
          class="mt-3 inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          @click="copyUrl"
        >
          <Check v-if="copied" class="h-3.5 w-3.5 text-emerald-600" />
          <Copy v-else class="h-3.5 w-3.5" />
          {{ copied ? 'Copied!' : 'Copy link' }}
        </button>
      </div>

      <div
        v-if="qrDataUrl"
        class="shrink-0 rounded-lg border border-slate-200 bg-white p-2"
      >
        <img
          :src="qrDataUrl"
          :alt="`QR code for ${currentUrl}`"
          width="160"
          height="160"
          class="h-40 w-40"
        />
      </div>
    </div>
  </section>
</template>
