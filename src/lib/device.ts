const DEVICE_ID_KEY = 'turku_fe_poll_device_id'
const VOTED_POLLS_KEY = 'turku_fe_poll_voted_polls'

function generateDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`
}

export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY)
    if (existing && existing.length >= 8) return existing

    const created = generateDeviceId()
    localStorage.setItem(DEVICE_ID_KEY, created)
    return created
  } catch {
    return generateDeviceId()
  }
}

export function getLocalVotedOption(pollId: string): string | null {
  try {
    const raw = localStorage.getItem(VOTED_POLLS_KEY)
    if (!raw) return null
    const map = JSON.parse(raw) as Record<string, string>
    return map[pollId] ?? null
  } catch {
    return null
  }
}

export function setLocalVotedOption(pollId: string, optionId: string): void {
  try {
    const raw = localStorage.getItem(VOTED_POLLS_KEY)
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {}
    map[pollId] = optionId
    localStorage.setItem(VOTED_POLLS_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage quota / privacy mode errors; DB unique constraint still enforces once per device.
  }
}
