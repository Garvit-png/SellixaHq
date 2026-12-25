// Registrations store: a Google Sheet behind an Apps Script web app
// (google-sheet/Code.gs). Every call carries a shared secret that lives only
// on the server. Uniqueness of payment_id/email is enforced inside the script
// under a lock, so concurrent calls cannot create duplicates.
import { HttpError, env } from './http.js'

interface SheetReply {
  ok: boolean
  error?: string
  result?: string
}

async function call(action: string, payload: Record<string, unknown> = {}): Promise<SheetReply> {
  const url = env('SHEETS_WEBHOOK_URL')
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)) {
    console.error('[db] SHEETS_WEBHOOK_URL must be an Apps Script /exec URL')
    throw new HttpError(500, 'server_misconfigured', 'Server is not configured yet. Please try again later.')
  }
  let res: globalThis.Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ secret: env('SHEETS_WEBHOOK_SECRET'), action, ...payload }),
      redirect: 'follow',
      signal: AbortSignal.timeout(25_000),
    })
  } catch (e) {
    console.error('[db] network error', e)
    throw new HttpError(503, 'db_unreachable', 'Could not reach our servers. Please try again.')
  }
  const reply = (await res.json().catch(() => null)) as SheetReply | null
  if (!res.ok || !reply?.ok) {
    console.error('[db] sheet error', res.status, reply?.error)
    throw new HttpError(503, 'db_error', reply?.error === 'busy' ? 'Lots of people are enrolling right now — please try again.' : 'Could not save right now. Please try again.')
  }
  return reply
}

async function callFor<T extends string>(allowed: readonly T[], action: string, payload: Record<string, unknown>): Promise<T> {
  const { result } = await call(action, payload)
  if (!allowed.includes(result as T)) {
    console.error('[db] unexpected sheet result', action, result)
    throw new HttpError(503, 'db_error', 'Could not save right now. Please try again.')
  }
  return result as T
}

/** Saves answers in "Pending" before payment. Refused if the email is registered or seats are full. */
export const startRegistration = (orderId: string, row: Record<string, unknown>, seatLimit: number) =>
  callFor(['saved', 'duplicate_email', 'sold_out'] as const, 'start', { order_id: orderId, row, seat_limit: seatLimit })

export type CompleteResult = 'inserted' | 'already_done' | 'duplicate_email'

/** Copies a paid order's answers from "Pending" to "Registrations". */
export const completeRegistration = (orderId: string, payment: Record<string, unknown>, fallback: Record<string, unknown>) =>
  callFor<CompleteResult>(['inserted', 'already_done', 'duplicate_email'], 'complete', { order_id: orderId, payment, fallback })

/** Neutralise spreadsheet formula injection (the script also stores cells as plain text). */
export function safeCell(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v
}
