import { createHmac, timingSafeEqual } from 'node:crypto'
import { HttpError, env } from './http.js'

const BASE = 'https://api.razorpay.com/v1'

export interface RzpPayment {
  id: string
  entity: 'payment'
  amount: number
  currency: string
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed'
  order_id: string | null
  method: string
  amount_refunded: number
  refund_status: string | null
  captured: boolean
  email: string | null
  contact: string | null
  created_at: number
}

export interface RzpOrder {
  id: string
  amount: number
  amount_paid: number
  currency: string
  status: 'created' | 'attempted' | 'paid'
  notes: Record<string, string> | []
}

export const ORDER_ID_RE = /^order_[A-Za-z0-9]{10,24}$/

/** True when the server uses Razorpay TEST keys (payments are simulated, no real money). */
export const isTestMode = () => (process.env.RAZORPAY_KEY_ID ?? '').startsWith('rzp_test_')

/**
 * Test keys accept fake payments, so on the production deployment they are
 * refused unless ALLOW_TEST_PAYMENTS=true is set on purpose for a dry run.
 */
function assertKeyModeAllowed() {
  if (isTestMode() && process.env.VERCEL_ENV === 'production' && process.env.ALLOW_TEST_PAYMENTS !== 'true') {
    console.error('[config] rzp_test_ keys on production: use live keys, or set ALLOW_TEST_PAYMENTS=true for a dry run')
    throw new HttpError(500, 'server_misconfigured', 'Server is not configured yet. Please try again later.')
  }
}

async function rzp<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  assertKeyModeAllowed()
  const auth = Buffer.from(`${env('RAZORPAY_KEY_ID')}:${env('RAZORPAY_KEY_SECRET')}`).toString('base64')
  let res: globalThis.Response
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(10_000),
    })
  } catch (e) {
    console.error('[razorpay] network error', e)
    throw new HttpError(502, 'gateway_unreachable', 'Payment gateway is not reachable. Please try again.')
  }
  if (method === 'GET' && (res.status === 400 || res.status === 404)) {
    throw new HttpError(404, 'payment_not_found', 'We could not find this payment.')
  }
  if (!res.ok) {
    console.error('[razorpay] error', res.status, await res.text().catch(() => ''))
    throw new HttpError(502, 'gateway_error', 'Payment gateway error. Please try again.')
  }
  return (await res.json()) as T
}

export const fetchPayment = (id: string) => rzp<RzpPayment>('GET', `/payments/${encodeURIComponent(id)}`)
export const fetchOrder = (id: string) => rzp<RzpOrder>('GET', `/orders/${encodeURIComponent(id)}`)
export const fetchOrderPayments = (id: string) => rzp<{ items: RzpPayment[] }>('GET', `/orders/${encodeURIComponent(id)}/payments`)
export const capturePayment = (id: string, amount: number, currency: string) =>
  rzp<RzpPayment>('POST', `/payments/${encodeURIComponent(id)}/capture`, { amount, currency })
export const createOrder = (amount: number, currency: string, receipt: string, notes: Record<string, string>) =>
  rzp<RzpOrder>('POST', '/orders', { amount, currency, receipt, notes })

/** Webhook signature = HMAC_SHA256(raw request body, webhook secret). */
export function webhookSignatureValid(rawBody: string, signature: string, secret: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(signature)) return false
  const expected = createHmac('sha256', secret).update(rawBody).digest()
  return timingSafeEqual(Buffer.from(signature, 'hex'), expected)
}
