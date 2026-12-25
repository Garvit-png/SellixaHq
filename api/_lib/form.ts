// Single source of truth for the enrollment form.
// Imported by BOTH the React client (for rendering + instant feedback) and the
// serverless API (for authoritative validation). Never trust the client copy.

export const PROGRAMME = {
  name: 'Creator Sprint 2027',
  org: 'Sellixa',
  feePaise: 149_900, // ₹1,499.00 — the server only ever charges this amount
  feeLabel: '₹1,499',
  currency: 'INR',
  seats: 80,
  dates: '15 January – 28 February 2027',
  campusDates: '15–17 January 2027',
} as const

export type FieldType = 'text' | 'email' | 'tel' | 'select' | 'radio' | 'checkbox' | 'yesno' | 'textarea'

export interface Field {
  id: string
  section: number
  label: string
  type: FieldType
  required: boolean
  options?: readonly string[]
  placeholder?: string
  help?: string
  minLength?: number
  maxLength?: number
  pattern?: RegExp
  patternMessage?: string
}

export const SECTIONS = [
  'Student Details',
  'Creator Profile',
  'Availability & Commitment',
  'Payment & Enrollment',
] as const

export const FIELDS: readonly Field[] = [
  { id: 'fullName', section: 0, label: 'Full Name', type: 'text', required: true, placeholder: 'Your full name', minLength: 2, maxLength: 80,
    pattern: /^[\p{L}\p{M} .'-]+$/u, patternMessage: 'Use letters, spaces, dots, hyphens or apostrophes only.' },
  { id: 'college', section: 0, label: 'College / University Name', type: 'text', required: true, placeholder: 'e.g. Rishihood University', minLength: 2, maxLength: 120 },
  { id: 'enrollmentNo', section: 0, label: 'Enrollment Number / Student ID', type: 'text', required: true, placeholder: 'e.g. 2024BTCS042', minLength: 2, maxLength: 40,
    pattern: /^[A-Za-z0-9/._-]+$/, patternMessage: 'Use letters, numbers and / . _ - only.' },
  { id: 'batch', section: 0, label: 'Current Batch / Year', type: 'select', required: true,
    options: ['School Student', '1st Year', '2nd Year', '3rd Year', '4th Year', 'Graduate', 'Other'] },
  { id: 'course', section: 0, label: 'Course / Branch', type: 'text', required: true, placeholder: 'e.g. B.Tech CSE', minLength: 2, maxLength: 80 },
  { id: 'phone', section: 0, label: 'Contact Number (WhatsApp)', type: 'tel', required: true, placeholder: '98765 43210',
    help: 'A 10-digit Indian mobile number.',
    pattern: /^[6-9]\d{9}$/, patternMessage: 'Enter a valid 10-digit Indian mobile number.' },
  { id: 'email', section: 0, label: 'Email Address', type: 'email', required: true, placeholder: 'name@example.com', maxLength: 254,
    help: 'We will send updates here.',
    pattern: /^[A-Za-z0-9][A-Za-z0-9._%+-]*@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/, patternMessage: 'Enter a valid email address.' },

  { id: 'instagram', section: 1, label: 'Instagram Username', type: 'text', required: false, placeholder: '@yourhandle', maxLength: 30,
    help: 'Optional. Leave blank if you don’t have one yet.',
    pattern: /^[A-Za-z0-9._]{1,30}$/, patternMessage: 'Instagram usernames use letters, numbers, dots and underscores.' },
  { id: 'experience', section: 1, label: 'Have you created content before?', type: 'radio', required: true,
    options: ['Yes, regularly', 'Occasionally', 'Tried before', 'Beginner — want to start'] },
  { id: 'niches', section: 1, label: 'Which content niche interests you?', type: 'checkbox', required: true, help: 'Select all that apply.',
    options: ['Fitness & Lifestyle', 'Fashion & Beauty', 'Education & Self-growth', 'Business & Entrepreneurship', 'Technology & AI',
      'Comedy & Entertainment', 'Art & Creativity', 'Travel & Vlogging', 'Other'] },
  { id: 'goal', section: 1, label: 'What is your primary goal for joining Creator Sprint?', type: 'radio', required: true,
    options: ['Start my content creation journey', 'Grow my social media presence', 'Improve video editing skills', 'Build a personal brand',
      'Learn content strategy and marketing', 'Explore brand collaborations and monetisation'] },

  { id: 'dailyTime', section: 2, label: 'Can you dedicate 1–2 hours daily to content creation?', type: 'yesno', required: true },
  { id: 'onCampus', section: 2, label: `Are you available for the on-campus sessions (${PROGRAMME.campusDates})?`, type: 'yesno', required: true },
  { id: 'fullCommit', section: 2, label: 'Are you willing to commit to the complete 45-day programme, including weekly activities and collaborations?', type: 'yesno', required: true },
  { id: 'reason', section: 2, label: 'What is your primary reason behind joining Creator Sprint?', type: 'textarea', required: true,
    placeholder: 'Tell us in a few lines…', minLength: 10, maxLength: 600 },
] as const

export type Answers = Record<string, string | string[]>
export type CleanAnswers = Record<string, string | string[] | boolean | null>

// Strip control characters / zero-width chars and collapse whitespace.
export function cleanText(v: string, multiline = false): string {
  let s = v.normalize('NFC').replace(/[​-‏‪-‮⁠-⁤﻿]/g, '')
  /* eslint-disable no-control-regex -- intentionally stripping control characters */
  s = multiline
    ? s.replace(/[^\S\n]+/g, ' ').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').replace(/\n{3,}/g, '\n\n')
    : s.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ')
  /* eslint-enable no-control-regex */
  return s.trim()
}

export function normalizePhone(v: string): string {
  const digits = v.replace(/\D/g, '')
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1)
  return digits
}

export function normalizeValue(f: Field, raw: unknown): string | string[] {
  if (f.type === 'checkbox') return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
  if (typeof raw !== 'string') return ''
  if (f.type === 'tel') return normalizePhone(raw)
  if (f.type === 'email') return cleanText(raw).toLowerCase()
  if (f.id === 'instagram') return cleanText(raw).replace(/^@+/, '')
  return cleanText(raw, f.type === 'textarea')
}

/** Returns an error message, or null when the value is valid. */
export function validateField(f: Field, raw: unknown): string | null {
  const v = normalizeValue(f, raw)
  if (f.type === 'checkbox') {
    const arr = v as string[]
    if (Array.isArray(raw) && arr.length !== raw.length) return 'Invalid selection.'
    if (f.required && arr.length === 0) return 'Select at least one option.'
    if (new Set(arr).size !== arr.length) return 'Invalid selection.'
    if (arr.some((x) => !f.options!.includes(x))) return 'Invalid selection.'
    return null
  }
  const s = v as string
  if (!s) return f.required ? 'This question is required.' : null
  if (f.type === 'yesno') return s === 'Yes' || s === 'No' ? null : 'Choose Yes or No.'
  if (f.options) return f.options.includes(s) ? null : 'Choose one of the options.'
  if (f.minLength && [...s].length < f.minLength) return `Please enter at least ${f.minLength} characters.`
  if (f.maxLength && [...s].length > f.maxLength) return `Please keep it under ${f.maxLength} characters.`
  if (f.pattern && !f.pattern.test(s)) return f.patternMessage ?? 'Invalid format.'
  return null
}

/**
 * Validates a full submission. Rejects unknown keys so nothing unexpected
 * reaches the database. Returns normalized values ready to store.
 */
export function validateAll(input: unknown): { ok: true; data: CleanAnswers } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, errors: { _: 'Invalid payload.' } }
  const obj = input as Record<string, unknown>
  const known = new Set(FIELDS.map((f) => f.id))
  for (const k of Object.keys(obj)) if (!known.has(k)) errors[k] = 'Unknown field.'
  const data: CleanAnswers = {}
  for (const f of FIELDS) {
    const err = validateField(f, obj[f.id])
    if (err) errors[f.id] = err
    const v = normalizeValue(f, obj[f.id])
    data[f.id] = f.type === 'yesno' ? v === 'Yes' : v === '' ? null : v
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data }
}
