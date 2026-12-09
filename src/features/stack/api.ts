export function apiBase(): string {
  const base = process.env.EXPO_PUBLIC_API_BASE?.trim().replace(/\/$/, '')
  if (!base) {
    throw new Error('Set EXPO_PUBLIC_API_BASE to the Spend-to-Stack proxy. The CoinGecko key stays on that server.')
  }
  return base
}

export async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: {
      accept: 'application/json',
      ...(init?.headers ?? {}),
    },
  })
  const text = await response.text()
  let body: unknown = null
  if (text) {
    try {
      body = JSON.parse(text) as unknown
    } catch {
      body = null
    }
  }
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `Proxy responded ${response.status}`
    throw new Error(message)
  }
  return body as T
}

export function postJson<T>(path: string, payload: unknown): Promise<T> {
  return requestJson<T>(path, {
    body: JSON.stringify(payload),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  })
}
