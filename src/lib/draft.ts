// Per-device draft so a reload or a trip to the payment page loses nothing.
// Convenience only — the server never trusts any of this.
import type { Answers } from '../../api/_lib/form.ts'

const KEY = 'cs27-draft-v1'

export interface Draft {
  answers: Answers
  step: number
  orderId?: string // last Razorpay order started on this device
}

export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const d = JSON.parse(raw) as Draft
    if (!d || typeof d !== 'object' || typeof d.answers !== 'object' || typeof d.step !== 'number') return null
    return d
  } catch {
    return null
  }
}

export function saveDraft(d: Draft) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d))
  } catch {
    /* storage unavailable — fine */
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
