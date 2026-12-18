// One slider for the whole app (tasting, score, readiness). Built by hand so it feels the same on
// every device: tap anywhere on it to jump there, drag sideways to slide, arrow keys to step.
// A vertical swipe that starts on it still scrolls the page.

export function sliderHtml({ k, min = 0, max = 100, step = 1, val = 0, label = '', unset = false, cls = '', stops = false }) {
  const n = Math.round((max - min) / step)
  const f = unset ? 0.5 : (val - min) / (max - min)
  return `<div class="sl${stops ? ' stops' : ''}${unset ? ' unset' : ''}${cls ? ' ' + cls : ''}" data-sl="${k}" data-min="${min}" data-max="${max}" data-step="${step}" data-val="${unset ? '' : val}"
    role="slider" tabindex="0" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}"${unset ? '' : ` aria-valuenow="${val}"`} style="--f:${f}">
    <span class="sl-track"><i class="sl-fill"></i>${stops ? Array.from({ length: n + 1 }, (_, i) => `<s style="--x:${i / n}"></s>`).join('') : ''}</span><b class="sl-thumb"></b></div>`
}

// Attaches to every slider inside root that isn't wired yet. onInput(key, value, el) runs on each change,
// onDone(key, value, el) once the finger lifts (or after a key press).
export function wireSliders(root, onInput, onDone) {
  root.querySelectorAll('.sl').forEach(el => {
    if (el._sl) return
    el._sl = true
    const min = +el.dataset.min, max = +el.dataset.max, step = +el.dataset.step
    const clamp = v => Math.min(max, Math.max(min, v))
    const snap = v => clamp(Math.round((v - min) / step) * step + min)
    const set = v => {
      v = +snap(v).toFixed(4)
      if (el.dataset.val !== '' && +el.dataset.val === v) return false
      el.dataset.val = v
      el.classList.remove('unset')
      el.style.setProperty('--f', (v - min) / (max - min))
      el.setAttribute('aria-valuenow', v)
      onInput?.(el.dataset.sl, v, el)
      return true
    }
    const valAt = x => {
      const r = el.getBoundingClientRect(), pad = 11
      return min + Math.min(1, Math.max(0, (x - r.left - pad) / (r.width - 2 * pad))) * (max - min)
    }
    let x0 = null, y0 = 0, dragging = false, pid = null
    el.addEventListener('pointerdown', e => {
      if (e.button > 0) return
      x0 = e.clientX; y0 = e.clientY; dragging = false; pid = e.pointerId
      // A mouse or pen drags straight away; a finger waits to see if it's a sideways move or a scroll.
      if (e.pointerType !== 'touch') { dragging = true; el.classList.add('drag'); el.setPointerCapture(pid); set(valAt(e.clientX)) }
    })
    el.addEventListener('pointermove', e => {
      if (x0 == null || e.pointerId !== pid) return
      if (!dragging) {
        const dx = Math.abs(e.clientX - x0), dy = Math.abs(e.clientY - y0)
        if (dx < 4 && dy < 4) return
        if (dy > dx) { x0 = null; return }
        dragging = true; el.classList.add('drag')
        try { el.setPointerCapture(pid) } catch { }
      }
      e.preventDefault()
      set(valAt(e.clientX))
    })
    const end = e => {
      if (x0 == null && !dragging) return
      const tap = !dragging && e.type === 'pointerup'
      if (tap) set(valAt(e.clientX)) // a tap jumps there, with a short glide
      if (dragging || tap) onDone?.(el.dataset.sl, +el.dataset.val, el)
      x0 = null; dragging = false; el.classList.remove('drag')
    }
    el.addEventListener('pointerup', end)
    el.addEventListener('pointercancel', () => { x0 = null; dragging = false; el.classList.remove('drag') })
    el.addEventListener('keydown', e => {
      const d = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[e.key]
      if (d == null) return
      e.preventDefault()
      const cur = el.dataset.val === '' ? (min + max) / 2 : +el.dataset.val
      if (set(cur + d)) onDone?.(el.dataset.sl, +el.dataset.val, el)
    })
  })
}
