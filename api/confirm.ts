// POST /api/confirm — called by the form right after checkout. Takes only an
// order id: whether it was really paid is always read from Razorpay.
import { HttpError, handler, json, readJson, str } from './_lib/http.js'
import { ORDER_ID_RE } from './_lib/razorpay.js'
import { registerPaidOrder } from './_lib/payment.js'

export const POST = handler(async (req) => {
  const orderId = str((await readJson(req)).orderId, 40)
  if (!ORDER_ID_RE.test(orderId)) throw new HttpError(400, 'invalid_order', 'Invalid order.')
  const { result, paymentId } = await registerPaidOrder(orderId)
  if (result === 'duplicate_email') {
    throw new HttpError(409, 'duplicate_paid', `This email was already enrolled, so this is a second payment (${paymentId}). Please contact the Sellixa team.`)
  }
  return json(200, { ok: true, paymentId })
})
