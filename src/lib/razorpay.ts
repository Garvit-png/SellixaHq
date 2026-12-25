const SRC = 'https://checkout.razorpay.com/v1/checkout.js'

interface RazorpayInstance {
  open(): void
  on(event: 'payment.failed', cb: (r: { error?: { description?: string } }) => void): void
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance
  }
}

let loading: Promise<void> | null = null

export function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SRC
    s.async = true
    s.onload = () => (window.Razorpay ? resolve() : reject(new Error('Checkout unavailable')))
    s.onerror = () => {
      loading = null
      s.remove()
      reject(new Error('Could not load Razorpay Checkout'))
    }
    document.head.appendChild(s)
  })
  return loading
}

export function openCheckout(opts: {
  keyId: string
  orderId: string
  amount: number
  currency: string
  name: string
  email: string
  phone: string
  onSuccess: () => void
  onDismiss: () => void
  onFailed: (msg: string) => void
}) {
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ffe14d'
  const rzp = new window.Razorpay!({
    key: opts.keyId,
    order_id: opts.orderId,
    amount: opts.amount,
    currency: opts.currency,
    name: 'Sellixa',
    description: 'Creator Sprint 2027 — Programme fee',
    prefill: { name: opts.name, email: opts.email, contact: `+91${opts.phone}` },
    readonly: { email: true, contact: true },
    theme: { color: accent },
    handler: opts.onSuccess,
    modal: { ondismiss: opts.onDismiss, confirm_close: true },
  })
  rzp.on('payment.failed', (r) => opts.onFailed(r.error?.description ?? 'Payment failed. No money was taken, or it will be refunded automatically.'))
  rzp.open()
}
