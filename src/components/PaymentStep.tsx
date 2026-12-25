import { useEffect, useRef, useState } from 'react'
import { PROGRAMME, type Answers } from '../../api/_lib/form.ts'
import { post, type ApiResult } from '../lib/api.ts'
import { loadCheckout, openCheckout } from '../lib/razorpay.ts'

interface Props {
  name: string
  email: string
  phone: string
  answers: Answers
  /** Last order started on this device. A hint only: the server decides whether it was paid. */
  orderId?: string
  onOrder: (orderId: string) => void
  onDone: () => void
  onFieldErrors: (errors: Record<string, string>) => void
  onBack: () => void
}

type Busy = null | 'check' | 'order' | 'checkout' | 'confirm'

interface OrderReply {
  orderId: string
  paid?: boolean
  amount: number
  currency: string
  keyId: string
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const confirmOrder = (orderId: string) => post('/api/confirm', { orderId })
const isTemporary = (r: ApiResult) => r.status === 0 || r.status >= 500 || r.code === 'not_paid'

export function PaymentStep({ name, email, phone, answers, orderId, onOrder, onDone, onFieldErrors, onBack }: Props) {
  const [busy, setBusy] = useState<Busy>(null)
  const [msg, setMsg] = useState<string | null>(null)
  // Order that was paid but is not saved yet. While set, paying again is not offered.
  const [paidOrder, setPaidOrder] = useState<string | null>(null)

  /** Paid: save the registration, riding out short network or server hiccups. */
  const finish = async (id: string) => {
    setPaidOrder(id)
    setBusy('confirm')
    setMsg(null)
    let r = await confirmOrder(id)
    for (let i = 0; i < 3 && !r.ok && isTemporary(r); i++) {
      await wait(2000 * (i + 1))
      r = await confirmOrder(id)
    }
    if (r.ok) return onDone()
    setBusy(null)
    setMsg(
      isTemporary(r)
        ? 'Your payment went through, but saving is taking longer than usual. Do not pay again. Tap “Check again” in a minute.'
        : (r.message ?? 'Could not confirm this payment. Please contact the Sellixa team.'),
    )
  }

  /** Quietly pick up a payment finished elsewhere (UPI app, page reload, closed popup). */
  const check = async (id: string) => {
    setBusy('check')
    const r = await confirmOrder(id)
    if (r.ok) return onDone()
    setBusy(null)
    if (r.code === 'duplicate_paid') setMsg(r.message ?? null)
  }

  const checked = useRef(false)
  useEffect(() => {
    if (checked.current || !orderId) return
    checked.current = true
    void check(orderId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pay = async () => {
    setBusy('order')
    setMsg(null)
    try {
      const [r] = await Promise.all([post<OrderReply>('/api/order', { answers, orderId }), loadCheckout()])
      if (!r.ok || !r.data) {
        setBusy(null)
        if (r.errors) onFieldErrors(r.errors)
        else setMsg(r.message ?? 'Could not start payment.')
        return
      }
      const id = r.data.orderId
      onOrder(id)
      if (r.data.paid) return void finish(id)
      setBusy('checkout')
      let paid = false
      openCheckout({
        keyId: r.data.keyId,
        orderId: id,
        amount: r.data.amount,
        currency: r.data.currency,
        name,
        email,
        phone,
        onSuccess: () => {
          paid = true
          void finish(id)
        },
        onDismiss: () => {
          if (!paid) void check(id)
        },
        onFailed: (m) => setMsg(m),
      })
    } catch {
      setBusy(null)
      setMsg('Could not load the payment window. Disable ad-blockers for this page and try again.')
    }
  }

  const label =
    busy === 'check' ? 'Checking payment status…'
    : busy === 'order' ? 'Preparing secure checkout…'
    : busy === 'checkout' ? 'Complete payment in the window…'
    : busy === 'confirm' ? 'Saving your enrollment…'
    : paidOrder ? 'Check again'
    : `Pay ${PROGRAMME.feeLabel} & enroll`

  return (
    <>
      <h2 className="q">Complete your enrollment</h2>
      <p className="help">Pay the programme fee to confirm your seat. Your form is submitted automatically once the payment succeeds.</p>

      <dl className="summary">
        <div><dt>Name</dt><dd>{name}</dd></div>
        <div><dt>Email</dt><dd>{email}</dd></div>
        <div><dt>WhatsApp</dt><dd>+91 {phone}</dd></div>
        <div className="fee"><dt>Programme fee</dt><dd>{PROGRAMME.feeLabel}</dd></div>
      </dl>

      {msg && <p className="error" role="alert">{msg}</p>}

      <div className="actions">
        <button type="button" className="btn ghost" onClick={onBack} aria-label="Previous question" disabled={busy !== null || paidOrder !== null}>←</button>
        <button type="button" className="btn" onClick={() => (paidOrder ? finish(paidOrder) : pay())} disabled={busy !== null}>
          {busy && <span className="spinner" aria-hidden="true" />}
          {label}
          {!busy && !paidOrder && <span className="arrow" aria-hidden="true">↗</span>}
        </button>
      </div>
    </>
  )
}
