// Generates a tiny random pixel texture once, then CSS scales it up with
// `image-rendering: pixelated` for a blocky, paper-like grain. ~2 KB, no request.
export function installNoise() {
  try {
    const size = 96
    const c = document.createElement('canvas')
    c.width = c.height = size
    const ctx = c.getContext('2d')
    if (!ctx) return
    const img = ctx.createImageData(size, size)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const r = Math.random()
      if (r < 0.5) {
        // darker speck
        d[i] = d[i + 1] = d[i + 2] = 0
        d[i + 3] = Math.round((0.5 - r) * 2 * 9)
      } else {
        // lighter speck
        d[i] = d[i + 1] = d[i + 2] = 255
        d[i + 3] = Math.round((r - 0.5) * 2 * 30)
      }
    }
    ctx.putImageData(img, 0, 0)
    document.documentElement.style.setProperty('--noise-img', `url(${c.toDataURL('image/png')})`)
  } catch {
    /* canvas unavailable — plain background is fine */
  }
}
