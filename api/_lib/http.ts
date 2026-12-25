const MAX_BODY_BYTES = 16 * 1024

export class HttpError extends Error {
  status: number
  code: string
  extra?: Record<string, unknown>
  constructor(status: number, code: string, message: string, extra?: Record<string, unknown>) {
    super(message)
    this.status = status
    this.code = code
    this.extra = extra
  }
}

const SECURITY_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: SECURITY_HEADERS })
}

export function env(name: string): string {
  const v = process.env[name]
  if (!v) console.error(`[config] missing env var ${name}`)
  if (!v) throw new HttpError(500, 'server_misconfigured', 'Server is not configured yet. Please try again later.')
  return v
}

/** Same-origin check. Browsers always send Origin on cross-site POSTs. */
function checkOrigin(req: Request) {
  const origin = req.headers.get('origin')
  if (!origin) return // non-browser clients; they still face full server-side verification
  const allowed = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const self = new URL(req.url).origin
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  const proto = req.headers.get('x-forwarded-proto') ?? 'https'
  const ok = origin === self || (host && origin === `${proto}://${host}`) || allowed.includes(origin)
  if (!ok) throw new HttpError(403, 'forbidden_origin', 'Request blocked.')
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  checkOrigin(req)
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'unsupported_media_type', 'Expected JSON.')
  }
  const declared = Number(req.headers.get('content-length') ?? 0)
  if (declared > MAX_BODY_BYTES) throw new HttpError(413, 'too_large', 'Request too large.')
  const text = await req.text()
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) throw new HttpError(413, 'too_large', 'Request too large.')
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new HttpError(400, 'bad_json', 'Malformed request.')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new HttpError(400, 'bad_json', 'Malformed request.')
  return parsed as Record<string, unknown>
}

/** Wrap a handler: uniform errors, nothing internal leaks to the client. */
export function handler(fn: (req: Request) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    try {
      return await fn(req)
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { ok: false, code: e.code, message: e.message, ...e.extra })
      console.error('[api] unexpected error', e)
      return json(500, { ok: false, code: 'internal', message: 'Something went wrong. Please try again.' })
    }
  }
}

export function str(v: unknown, max = 200): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}
