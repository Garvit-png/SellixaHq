import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FIELDS, PROGRAMME, SECTIONS, normalizePhone, validateField, type Answers } from '../api/_lib/form.ts'
import { Question } from './components/Question.tsx'
import { PaymentStep } from './components/PaymentStep.tsx'
import { PeekingCat } from './components/PeekingCat.tsx'
import { useKeyboardAware } from './lib/useKeyboardAware.ts'
import { clearDraft, loadDraft, saveDraft } from './lib/draft.ts'

const N = FIELDS.length
const PAY = N + 1
const DONE = N + 2

export default function App() {
  const initial = useMemo(loadDraft, [])
  const [answers, setAnswers] = useState<Answers>(initial?.answers ?? {})
  const [step, setStep] = useState(() => Math.min(Math.max(initial?.step ?? 0, 0), PAY))
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd')
  const [error, setError] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
  const [orderId, setOrderId] = useState<string | undefined>(initial?.orderId)

  useKeyboardAware()

  const answersRef = useRef(answers)
  answersRef.current = answers

  useEffect(() => {
    if (step < DONE) saveDraft({ answers, step, orderId })
  }, [answers, step, orderId])

  const go = useCallback((to: number) => {
    setDir(to >= step ? 'fwd' : 'back')
    setError(null)
    setStep(to)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [step])

  const next = useCallback(() => {
    if (step >= 1 && step <= N) {
      const f = FIELDS[step - 1]
      const err = validateField(f, answersRef.current[f.id])
      if (err) {
        setError(err)
        setShake((s) => s + 1)
        return
      }
    }
    if (step < PAY) go(step + 1)
  }, [step, go])

  // Enter = next, anywhere outside inputs/buttons.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.isComposing || step >= PAY) return
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A') return
      e.preventDefault()
      next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, step])

  const showFieldErrors = (errors: Record<string, string>) => {
    const idx = FIELDS.findIndex((f) => errors[f.id])
    if (idx >= 0) go(idx + 1)
    setError(idx >= 0 ? errors[FIELDS[idx].id] : 'Please check your answers and try again.')
  }

  const field = step >= 1 && step <= N ? FIELDS[step - 1] : null
  const section = field ? field.section : step === PAY ? 3 : -1
  const progress = step >= DONE ? 100 : (step / PAY) * 100

  return (
    <>
      <div className="progress" role="progressbar" aria-label="Form progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
        <span style={{ width: `${progress}%` }} />
      </div>

      <main className={`page ${step > 0 ? 'compact' : ''}`}>
        <header className="masthead">
          <div className="brand">
            <span className="brand-item">
              <img src="/favicon.svg" alt="" width="26" height="26" />
              <b>Sellixa</b>
            </span>
            <span className="brand-x" aria-hidden="true">×</span>
            <span className="brand-item">
              <img src="/rishihood-logo.png" alt="" width="22" height="26" />
              <b>Rishihood University</b>
            </span>
          </div>
          <h1 className="title">Creator Sprint 2027<br />Student Enrollment</h1>
          {step > 0 && (
            <div className="brand-mini" aria-label="Sellixa × Rishihood University">
              <img src="/favicon.svg" alt="Sellixa" width="22" height="22" />
              <span aria-hidden="true">×</span>
              <img src="/rishihood-logo.png" alt="Rishihood University" width="19" height="22" />
            </div>
          )}
          {step === 0 && (
            <>
              <p className="lede">
                <strong>45 Days. 40–60 Reels. A Page That Finally Grows.</strong>{' '}
                <span className="hide-sm">Welcome to Creator Sprint by Sellixa, in association with Rishihood University. </span>This 45-day hands-on creator bootcamp helps students build content creation skills, develop a personal
                brand and grow on social media through practical work and mentorship.
              </p>
              <div className="meta">
                <span className="chip"><span className="hide-sm">{PROGRAMME.dates}</span><span className="show-sm">15 Jan – 28 Feb</span></span>
                <span className="chip">Fee {PROGRAMME.feeLabel}</span>
                <span className="chip"><span className="hide-sm">Limited to </span>{PROGRAMME.seats} seats</span>
              </div>
            </>
          )}
        </header>

        <section className="stage" aria-live="polite">
          {step === 0 && (
            <div className="card enter-fwd">
              <div className="card-body">
                <h2 className="q">Ready to enroll?</h2>
                <div className="actions peek">
                  <PeekingCat />
                  <button type="button" className="btn" onClick={next}>
                    Start <span className="arrow" aria-hidden="true">↗</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {step > 0 && (
          <div key={`${step}-${shake}`} className={`card ${shake && error ? 'shake' : dir === 'fwd' ? 'enter-fwd' : 'enter-back'}`}>
            <div className="card-head">
              <span>
                {section >= 0 && `Section ${section + 1} — ${SECTIONS[section]}`}
                {field && ` · ${String(step).padStart(2, '0')}/${N}`}
                {step === DONE && 'Enrollment received'}
              </span>
              {field && <span className={`tag ${field.required ? '' : 'optional'}`}>{field.required ? 'Required' : 'Optional'}</span>}
              {step === PAY && <span className="tag">Payment</span>}
            </div>

            <div className="card-body">
              {field && (
                <>
                  <Question
                    field={field}
                    number={step}
                    value={answers[field.id]}
                    error={error}
                    onChange={(v) => {
                      setError(null)
                      setAnswers((a) => ({ ...a, [field.id]: v }))
                    }}
                    onAdvance={next}
                  />
                  <div className="actions">
                    <button type="button" className="btn ghost" onClick={() => go(step - 1)} aria-label="Previous question">←</button>
                    <button type="button" className="btn" onClick={next}>
                      {step === N ? 'Continue to payment' : 'Next'} <span className="arrow" aria-hidden="true">↗</span>
                    </button>
                  </div>
                </>
              )}

              {step === PAY && (
                <PaymentStep
                  name={String(answers.fullName ?? '').trim()}
                  email={String(answers.email ?? '').trim().toLowerCase()}
                  phone={normalizePhone(String(answers.phone ?? ''))}
                  answers={answers}
                  orderId={orderId}
                  onOrder={setOrderId}
                  onDone={() => {
                    clearDraft()
                    go(DONE)
                  }}
                  onFieldErrors={showFieldErrors}
                  onBack={() => go(N)}
                />
              )}

              {step === DONE && (
                <div className="done">
                  <div className="check" aria-hidden="true">✓</div>
                  <h2 className="q">Thank you for enrolling in Creator Sprint 2027!</h2>
                  <p>
                    Your response has been recorded and your payment is verified. The Sellixa team will reach out on WhatsApp and email with
                    next steps.
                  </p>
                  <p>Programme begins: <strong>15 January 2027</strong>. Get ready to create, collaborate and grow!</p>
                  <p className="sign">— Team Sellixa</p>
                </div>
              )}
            </div>
          </div>
          )}

          {field && (
            <p className="hint">
              {field.type === 'textarea' ? <>Press <kbd>Ctrl/⌘ + Enter</kbd> to continue</> : <>Press next or <kbd>Enter</kbd> to continue</>}
            </p>
          )}
        </section>

        <footer className="footer">
          <b>Sellixa</b> • Creator Sprint 2027
        </footer>
      </main>
    </>
  )
}
