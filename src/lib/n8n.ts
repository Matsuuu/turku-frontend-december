import { supabase } from './supabase'

export const N8N_NAME_KEY = 'n8n_webhook_name'
export const N8N_SECRET_KEY = 'n8n_webhook_secret'
export const N8N_BASE_URL = (
  import.meta.env.VITE_N8N_BASE_URL || 'https://matsuuu.app.n8n.cloud'
).replace(/\/+$/, '')

// Kept strictly in module memory; never persisted to web storage.
let n8nWebhookName: string | null = null
let n8nWebhookSecret: string | null = null

export interface LoadN8nSecretResult {
  isAdmin: boolean
  secretLoaded: boolean
  error: string | null
}

export function clearN8nSecret(): void {
  n8nWebhookName = null
  n8nWebhookSecret = null
}

export function hasN8nSecret(): boolean {
  return Boolean(n8nWebhookName && n8nWebhookSecret)
}

export async function loadN8nSecret(): Promise<LoadN8nSecretResult> {
  clearN8nSecret()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  if (authError || !user) {
    return {
      isAdmin: false,
      secretLoaded: false,
      error: authError?.message ?? 'Not signed in.',
    }
  }

  const userEmail = user.email?.trim().toLowerCase()
  if (!userEmail) {
    return { isAdmin: false, secretLoaded: false, error: null }
  }

  const { data: adminRow, error: adminError } = await supabase
    .from('admin_users')
    .select('email')
    .eq('email', userEmail)
    .maybeSingle()

  if (adminError) {
    return { isAdmin: false, secretLoaded: false, error: adminError.message }
  }

  if (!adminRow) {
    return { isAdmin: false, secretLoaded: false, error: null }
  }

  const { data: secretRows, error: secretError } = await supabase
    .from('app_secrets')
    .select('key, value')
    .in('key', [N8N_NAME_KEY, N8N_SECRET_KEY])

  if (secretError) {
    return { isAdmin: true, secretLoaded: false, error: secretError.message }
  }

  const map = new Map((secretRows ?? []).map((row) => [row.key, row.value.trim()]))
  const name = map.get(N8N_NAME_KEY) ?? ''
  const secret = map.get(N8N_SECRET_KEY) ?? ''

  if (!name || !secret) {
    return { isAdmin: true, secretLoaded: false, error: null }
  }

  n8nWebhookName = name
  n8nWebhookSecret = secret
  return { isAdmin: true, secretLoaded: true, error: null }
}

function resolveN8nUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl
  }
  const normalizedPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`
  return `${N8N_BASE_URL}${normalizedPath}`
}

export interface N8nRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
}

export async function n8nRequest<T = unknown>(
  pathOrUrl: string,
  options: N8nRequestOptions = {},
): Promise<T> {
  if (!n8nWebhookName || !n8nWebhookSecret) {
    throw new Error('n8n webhook credentials are not loaded in memory. Verify admin sign-in first.')
  }

  const headers = new Headers(options.headers)
  headers.set('Authorization', `Basic ${btoa(`${n8nWebhookName}:${n8nWebhookSecret}`)}`)

  let body: BodyInit | undefined
  if (options.body !== undefined) {
    if (
      typeof options.body === 'string' ||
      options.body instanceof FormData ||
      options.body instanceof Blob ||
      options.body instanceof URLSearchParams
    ) {
      body = options.body
    } else {
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json')
      }
      body = JSON.stringify(options.body)
    }
  }

  const response = await fetch(resolveN8nUrl(pathOrUrl), {
    ...options,
    headers,
    body,
  })

  const contentType = response.headers.get('content-type') ?? ''
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text()

  if (!response.ok) {
    const detail = typeof payload === 'string' ? payload : JSON.stringify(payload)
    throw new Error(`n8n request failed (${response.status}): ${detail || response.statusText}`)
  }

  return payload as T
}
