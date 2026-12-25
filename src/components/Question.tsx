import { useEffect, useRef } from 'react'
import type { Field } from '../../api/_lib/form.ts'

interface Props {
  field: Field
  number: number
  value: string | string[] | undefined
  error: string | null
  onChange: (v: string | string[]) => void
  onAdvance: () => void
}

const LETTERS = 'ABCDEFGHIJ'

export function Question({ field, number, value, error, onChange, onAdvance }: Props) {
  const inputRef = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const firstOptRef = useRef<HTMLButtonElement>(null)
  const isChoice = !!field.options || field.type === 'yesno'
  const options = field.type === 'yesno' ? ['Yes', 'No'] : (field.options ?? [])
  const multi = field.type === 'checkbox'
  const selected = multi ? (Array.isArray(value) ? value : []) : typeof value === 'string' ? value : ''
  const errId = `${field.id}-err`
  const helpId = `${field.id}-help`

  useEffect(() => {
    // Don't pop the mobile keyboard for choice questions; focus text inputs.
    const t = setTimeout(() => (isChoice ? firstOptRef.current : inputRef.current)?.focus({ preventScroll: true }), 60)
    return () => clearTimeout(t)
  }, [field.id, isChoice])

  const pick = (opt: string) => {
    if (multi) {
      const arr = selected as string[]
      onChange(arr.includes(opt) ? arr.filter((x) => x !== opt) : [...arr, opt])
    } else {
      onChange(opt) // no auto-advance: user moves on with Next / Enter
    }
  }

  // Letter shortcuts (A, B, C…) for choice questions.
  useEffect(() => {
    if (!isChoice) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return
      const k = e.key.toUpperCase()
      const i = field.type === 'yesno' ? (k === 'Y' ? 0 : k === 'N' ? 1 : -1) : LETTERS.indexOf(k)
      if (k.length === 1 && i >= 0 && i < options.length) {
        e.preventDefault()
        pick(options[i])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const describedBy = [field.help ? helpId : '', error ? errId : ''].filter(Boolean).join(' ') || undefined
  const str = typeof value === 'string' ? value : ''

  return (
    <>
      <h2 className="q" id={`${field.id}-label`}>
        <span className="q-num">{String(number).padStart(2, '0')}</span>
        {field.label}
      </h2>
      {field.help && <p className="help" id={helpId}>{field.help}</p>}

      <div className="answers">
        {isChoice ? (
          <div
            role={multi ? 'group' : 'radiogroup'}
            aria-labelledby={`${field.id}-label`}
            aria-describedby={describedBy}
            className={`answers ${options.length > 6 ? 'grid-2' : ''}`}
            style={{ marginTop: 0 }}
          >
            {options.map((opt, i) => {
              const on = multi ? (selected as string[]).includes(opt) : selected === opt
              return (
                <button
                  key={opt}
                  ref={i === 0 ? firstOptRef : undefined}
                  type="button"
                  role={multi ? 'checkbox' : 'radio'}
                  aria-checked={on}
                  className="option"
                  onClick={() => pick(opt)}
                >
                  <span className={`mark ${multi ? 'box' : ''}`} aria-hidden="true" />
                  <span>{opt}</span>
                  <span className="key" aria-hidden="true">
                    {field.type === 'yesno' ? opt[0] : LETTERS[i]}
                  </span>
                </button>
              )
            })}
          </div>
        ) : field.type === 'textarea' ? (
          <div>
            <textarea
              ref={inputRef}
              className="input"
              value={str}
              maxLength={field.maxLength}
              placeholder={field.placeholder}
              aria-labelledby={`${field.id}-label`}
              aria-describedby={describedBy}
              aria-invalid={!!error}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault()
                  onAdvance()
                }
              }}
            />
            <div className="counter">{[...str].length} / {field.maxLength}</div>
          </div>
        ) : (
          <div className={field.type === 'tel' ? 'phone-wrap' : undefined}>
            {field.type === 'tel' && <span className="prefix" aria-hidden="true">+91</span>}
            <input
              ref={inputRef}
              className="input"
              type={field.type}
              value={str}
              maxLength={field.type === 'tel' ? 14 : field.maxLength}
              placeholder={field.placeholder}
              inputMode={field.type === 'tel' ? 'numeric' : field.type === 'email' ? 'email' : 'text'}
              autoComplete={
                { fullName: 'name', email: 'email', phone: 'tel-national', college: 'organization', instagram: 'off' }[field.id] ?? 'off'
              }
              autoCapitalize={field.type === 'email' || field.id === 'instagram' ? 'none' : 'words'}
              spellCheck={false}
              aria-labelledby={`${field.id}-label`}
              aria-describedby={describedBy}
              aria-invalid={!!error}
              onChange={(e) => onChange(field.type === 'tel' ? e.target.value.replace(/[^\d+\s-]/g, '') : e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  onAdvance()
                }
              }}
            />
          </div>
        )}
      </div>
      {error && (
        <p className="error" id={errId} role="alert">
          {error}
        </p>
      )}
    </>
  )
}
