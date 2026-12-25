import { useEffect } from 'react'

/**
 * Phones: when the on-screen keyboard opens, scroll so the question heading AND
 * the focused input are both visible above the keyboard.
 * Also sets `html.kb-open` (CSS hides the footer) and `--kb` (extra bottom room
 * so the page can scroll far enough).
 */
export function useKeyboardAware() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const root = document.documentElement
    let t = 0

    const isField = (el: Element | null): el is HTMLElement =>
      !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'button'))

    const align = () => {
      const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
      const open = kb > 80
      root.classList.toggle('kb-open', open)
      root.style.setProperty('--kb', `${open ? kb : 0}px`)
      const el = document.activeElement
      if (!open || !isField(el)) return

      const top = vv.offsetTop + 10
      const bottom = vv.offsetTop + vv.height - 14
      const field = el.getBoundingClientRect()
      // Preferred anchors, most context first: page heading → card → question text.
      const card = el.closest('.card')
      const anchors = [document.querySelector('.masthead'), card, card?.querySelector('.q')].filter((x): x is Element => !!x)

      let delta: number | null = null
      for (const a of anchors) {
        const d = a.getBoundingClientRect().top - top
        if (field.bottom - d <= bottom) {
          delta = d
          break
        }
      }
      // Nothing fits (very long textarea): keep the field's top just below the visible top.
      if (delta === null) delta = field.top - top - 40
      if (Math.abs(delta) > 4) window.scrollBy({ top: delta, behavior: 'smooth' })
    }

    const schedule = (ms = 120) => {
      clearTimeout(t)
      t = window.setTimeout(align, ms)
    }
    const onResize = () => schedule()
    const onFocus = (e: FocusEvent) => {
      if (!isField(e.target as Element)) return
      schedule(60)
      window.setTimeout(align, 420) // iOS finishes its keyboard animation late
    }
    const onBlur = () => window.setTimeout(() => !isField(document.activeElement) && align(), 150)

    vv.addEventListener('resize', onResize)
    document.addEventListener('focusin', onFocus)
    document.addEventListener('focusout', onBlur)
    return () => {
      clearTimeout(t)
      vv.removeEventListener('resize', onResize)
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('focusout', onBlur)
      root.classList.remove('kb-open')
      root.style.removeProperty('--kb')
    }
  }, [])
}
