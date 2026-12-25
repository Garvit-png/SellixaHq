// Authoritative payment verification. Every check runs on the server against
// Razorpay's API using our secret key — nothing the browser says is trusted.
import { PROGRAMME } from './form.js'
import { completeRegistration, type CompleteResult } from './db.js'
import { HttpError } from './http.js'
import { capturePayment, fetchOrder, fetchOrderPayments, fetchPayment, type RzpOrder, type RzpPayment } from './razorpay.js'

export const ORDER_PURPOSE = 'creator-sprint-2027'

/**
 * Fee in paise. Defaults to ₹1,499. FEE_PAISE is a server-only env var for a
 * ₹1 test run. Production ignores it, so a leftover value can never sell ₹1 seats.
 */
export function feePaise(): number {
  if (process.env.VERCEL_ENV === 'production') return PROGRAMME.feePaise
  const v = Number(process.env.FEE_PAISE)
  return Number.isInteger(v) && v >= 100 ? v : PROGRAMME.feePaise
}

const bad = (code: string, message: string) => new HttpError(402, code, message)

export const orderNotes = (o: RzpOrder): Record<string, string> => (Array.isArray(o.notes) ? {} : o.notes)
export const isOurOrder = (o: RzpOrder) => orderNotes(o).purpose === ORDER_PURPOSE

/** The successful payment on an order, if any (failed attempts are skipped). */
export async function findPayment(orderId: string): Promise<RzpPayment | undefined> {
  const { items } = await fetchOrderPayments(orderId)
  return items.find((p) => p.status === 'captured') ?? items.find((p) => p.status === 'authorized')
}

async function capture(p: RzpPayment): Promise<RzpPayment> {
  try {
    return await capturePayment(p.id, p.amount, p.currency)
  } catch (e) {
    // Auto-capture, the webhook or the browser may have captured it a moment earlier.
    const now = await fetchPayment(p.id)
    if (now.status === 'captured') return now
    throw e
  }
}

/**
 * Moves an order's saved answers from "Pending" to "Registrations", only if
 * Razorpay says the exact fee was captured for it. Idempotent, so the browser
 * and the webhook can both call it.
 */
export async function registerPaidOrder(orderId: string): Promise<{ result: CompleteResult; paymentId: string }> {
  const order = await fetchOrder(orderId)
  if (!isOurOrder(order) || order.amount !== feePaise() || order.currency !== PROGRAMME.currency) {
    throw bad('order_mismatch', 'This payment does not belong to this programme.')
  }

  let p = await findPayment(orderId)
  if (!p) throw bad('not_paid', 'This payment is not complete yet. If money was deducted, wait a few minutes and check again.')
  if (p.order_id !== orderId || p.amount !== order.amount || p.currency !== order.currency) {
    throw bad('wrong_amount', 'Payment amount does not match the programme fee.')
  }
  if (p.status === 'authorized') p = await capture(p)
  if (p.status !== 'captured') throw bad('not_paid', 'This payment is not complete yet.')
  if (p.amount_refunded > 0 || p.refund_status) throw bad('refunded', 'This payment has been refunded.')

  const notes = orderNotes(order)
  const result = await completeRegistration(
    orderId,
    { payment_id: p.id, order_id: orderId, amount_paise: p.amount, payment_method: p.method, verification: 'checkout' },
    // Used only if someone deleted the Pending row by hand: a paid student is never lost.
    { full_name: notes.name, email: notes.email, phone: notes.phone },
  )
  return { result, paymentId: p.id }
}
