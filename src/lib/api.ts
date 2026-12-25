export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean
  status: number
  code?: string
  message?: string
  errors?: Record<string, string>
  data?: T
}

export async function post<T = Record<string, unknown>>(path: string, body: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'same-origin',
      signal: AbortSignal.timeout(30_000),
    })
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>
    return {
      ok: res.ok && json.ok === true,
      status: res.status,
      code: json.code as string | undefined,
      message: (json.message as string | undefined) ?? (res.ok ? undefined : 'Something went wrong. Please try again.'),
      errors: json.errors as Record<string, string> | undefined,
      data: json as T,
    }
  } catch {
    return { ok: false, status: 0, code: 'network', message: 'Network error. Check your connection and try again.' }
  }
}
