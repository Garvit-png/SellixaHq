// POST /api/order — validates the whole form, creates a Razorpay order for the
// fixed programme fee and saves the answers in the sheet's "Pending" tab under
// that order. Nobody can start paying before their answers are safely stored.
import { createHash, randomBytes } from 'node:crypto'
import { PROGRAMME, validateAll } from './_lib/form.js'
import { safeCell, startRegistration } from './_lib/db.js'
import { HttpError, env, handler, json, readJson, str } from './_lib/http.js'
import { ORDER_ID_RE, createOrder, fetchOrder, type RzpOrder } from './_lib/razorpay.js'
import { ORDER_PURPOSE, feePaise, findPayment, isOurOrder, orderNotes } from './_lib/payment.js'

const t = (v: unknown) => (typeof v === 'string' ? safeCell(v) : null)

/** The order this device used last time, if it exists and is ours. */
async function previousOrder(id: string): Promise<RzpOrder | null> {
  if (!ORDER_ID_RE.test(id)) return null
  try {
    const o = await fetchOrder(id)
    return isOurOrder(o) ? o : null
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null
    throw e
  }
}

export const POST = handler(async (req) => {
  const body = await readJson(req)
  const result = validateAll(body.answers)
  if (!result.ok) throw new HttpError(422, 'invalid_fields', 'Please fix the highlighted fields.', { errors: result.errors })
  const a = result.data
  const row = {
    full_name: t(a.fullName),
    college: t(a.college),
    enrollment_no: t(a.enrollmentNo),
    batch: a.batch,
    course: t(a.course),
    phone: a.phone,
    email: a.email,
    instagram: a.instagram,
    content_experience: a.experience,
    niches: a.niches,
    primary_goal: a.goal,
    daily_commitment: a.dailyTime,
    oncampus_available: a.onCampus,
    full_commitment: a.fullCommit,
    reason: t(a.reason),
  }
  const digest = createHash('sha256').update(JSON.stringify(row)).digest('hex')

  // Already paid on an earlier attempt? Never charge twice; the client confirms that order instead.
  const prev = await previousOrder(str(body.orderId, 40))
  if (prev && (await findPayment(prev.id))) return json(200, { ok: true, paid: true, orderId: prev.id })

  // Same answers, still unpaid: reuse the order rather than piling up new ones.
  const reusable = prev && prev.status !== 'paid' && prev.amount === feePaise() && orderNotes(prev).digest === digest
  const order = reusable
    ? prev
    : await createOrder(feePaise(), PROGRAMME.currency, `cs27_${randomBytes(9).toString('base64url')}`, {
        purpose: ORDER_PURPOSE,
        email: a.email as string,
        phone: a.phone as string,
        name: (a.fullName as string).slice(0, 80),
        digest,
      })

  const seats = Number(process.env.SEAT_LIMIT || PROGRAMME.seats)
  const outcome = await startRegistration(order.id, row, seats)
  if (outcome === 'duplicate_email') throw new HttpError(409, 'already_registered', 'This email is already registered for Creator Sprint 2027.')
  if (outcome === 'sold_out') throw new HttpError(409, 'sold_out', 'All seats for this cohort are filled.')

  return json(200, {
    ok: true,
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: env('RAZORPAY_KEY_ID'), // public key id — safe to expose; the secret never leaves the server
  })
})
