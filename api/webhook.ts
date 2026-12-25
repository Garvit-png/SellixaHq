// POST /api/webhook — Razorpay calls this when a payment succeeds, so a student
// who closes the browser right after paying is still registered.
// The body is only a hint about which order to look at: after the signature
// check, everything is re-read from Razorpay. Safe to receive repeatedly.
import { HttpError, env, handler, json } from './_lib/http.js'
import { ORDER_ID_RE, webhookSignatureValid } from './_lib/razorpay.js'
import { registerPaidOrder } from './_lib/payment.js'

const EVENTS = new Set(['payment.authorized', 'payment.captured', 'order.paid'])

interface WebhookBody {
  event?: string
  payload?: { payment?: { entity?: { order_id?: string | null } }; order?: { entity?: { id?: string } } }
}

export const POST = handler(async (req) => {
  const raw = await req.text()
  if (!webhookSignatureValid(raw, req.headers.get('x-razorpay-signature') ?? '', env('RAZORPAY_WEBHOOK_SECRET'))) {
    throw new HttpError(401, 'bad_signature', 'Invalid signature.')
  }
  let body: WebhookBody
  try {
    body = JSON.parse(raw) as WebhookBody
  } catch {
    throw new HttpError(400, 'bad_json', 'Malformed request.')
  }
  const orderId = body.payload?.payment?.entity?.order_id ?? body.payload?.order?.entity?.id ?? ''
  if (!EVENTS.has(body.event ?? '') || !ORDER_ID_RE.test(orderId)) return json(200, { ok: true, ignored: true })

  try {
    const { result, paymentId } = await registerPaidOrder(orderId)
    if (result === 'duplicate_email') console.error('[webhook] second payment for a registered email', orderId, paymentId)
    return json(200, { ok: true, result })
  } catch (e) {
    // 4xx = final (another product's order, refunded…): acknowledge. 5xx = temporary: let Razorpay retry.
    if (e instanceof HttpError && e.status < 500) {
      console.warn('[webhook] ignored', orderId, e.code)
      return json(200, { ok: true, ignored: true })
    }
    throw e
  }
})
