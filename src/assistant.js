import { sources } from './catalog.js'

let encoder
let vectors

async function embed(text) {
  if (!encoder) {
    const { pipeline, env } = await import('@huggingface/transformers')
    env.allowLocalModels = false
    if (env.backends.onnx?.wasm) env.backends.onnx.wasm.numThreads = 1
    encoder = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { device: 'wasm', dtype: 'q8' })
  }
  return (await encoder(text, { pooling: 'mean', normalize: true })).tolist()
}

const stop = new Set('about what where when with how can could should find study for the and into would'.split(' '))
function keywordMatch(question) {
  const terms = [...new Set(question.toLowerCase().match(/[\p{L}\p{N}]+/gu))].filter(t => t.length > 2 && !stop.has(t))
  const scores = sources.map(([title, body]) => terms.reduce((sum, term) =>
    sum + (title.toLowerCase().includes(term) ? 3 : body.toLowerCase().includes(term) ? 1 : 0), 0))
  return Math.max(...scores) ? sources[scores.indexOf(Math.max(...scores))] : null
}

async function answer(question) {
  // Known topics work immediately, even while offline.
  const exact = sources.find(([title]) => question.toLowerCase().includes(title.toLowerCase()))
  if (exact) return exact
  try {
    vectors ??= await embed(sources.map(([title, body]) => title + ' ' + body))
    const [query] = await embed([question])
    const scores = vectors.map(v => v.reduce((sum, x, i) => sum + x * query[i], 0))
    const best = Math.max(...scores)
    if (best >= 0.3) return sources[scores.indexOf(best)]
  } catch {
    // A blocked model download still permits a search of the curated resources.
  }
  return keywordMatch(question)
}

function positionAssistant(widget, launcher, panel) {
  const clamp = (n, max) => Math.max(8, Math.min(n, max - 8))
  let left, top, pointer, moved = false
  function layout() {
    const { width, height } = launcher.getBoundingClientRect()
    left = clamp(left ?? 16, innerWidth - width)
    top = clamp(top ?? innerHeight - height - 16, innerHeight - height)
    Object.assign(launcher.style, { left: left+'px', top: top+'px', bottom:'auto' })
    if (!panel.hidden) {
      const rect = panel.getBoundingClientRect()
      const above = top - rect.height - 8
      Object.assign(panel.style, {
        left:clamp(left, innerWidth - rect.width)+'px',
        top:clamp(above >= 8 ? above : top + height + 8, innerHeight - rect.height)+'px',
        bottom:'auto'
      })
    }
  }
  function reset() { left = undefined; top = undefined; layout() }
  launcher.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return
    pointer = { x:event.clientX, y:event.clientY, left, top }
    moved = false
    launcher.setPointerCapture(event.pointerId)
  })
  launcher.addEventListener('pointermove', event => {
    if (!pointer || !event.isPrimary) return
    const dx = event.clientX-pointer.x, dy = event.clientY-pointer.y
    if (!moved && Math.hypot(dx,dy) < 6) return
    moved = true
    left = pointer.left + dx
    top = pointer.top + dy
    layout()
  })
  launcher.addEventListener('lostpointercapture', () => { pointer = null })
  launcher.addEventListener('click', event => {
    if (moved && event.detail) { event.preventDefault(); event.stopImmediatePropagation() }
    moved = false
  })
  launcher.addEventListener('keydown', event => {
    const movement = {ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[event.key]
    if (event.key === 'Home') { event.preventDefault(); reset() }
    if (!movement) return
    event.preventDefault()
    left += movement[0]
    top += movement[1]
    layout()
  })
  widget.querySelector('.reset-position').addEventListener('click', reset)
  window.addEventListener('resize', layout)
  new ResizeObserver(layout).observe(panel)
  layout()
  return layout
}

async function askGemini(question) {
  const { db } = await import('./db.js')
  if (!db) throw Error('Supabase is not configured in the frontend.')
  const { data: sessionData, error: sessionError } = await db.auth.getSession()
  if (sessionError) throw Error('Could not verify your sign-in: ' + sessionError.message)
  if (!sessionData.session) throw Error('Sign in before using Gemini.')
  const { data, error } = await db.functions.invoke('eduvista-chat', {body:{question}})
  if (error) {
    let message = error.message || 'The Gemini function could not be reached.'
    if (error.context instanceof Response) {
      try {
        const detail = await error.context.clone().json()
        if (typeof detail.message === 'string') message = detail.message
      } catch {
        message = 'Gemini function returned HTTP ' + error.context.status + '. ' + message
      }
    }
    throw Error(message)
  }
  if (typeof data?.answer !== 'string' || !data.answer.trim()) {
    throw Error('Gemini returned an invalid response. Check the Edge Function logs.')
  }
  return { answer:data.answer, source:sources.find(entry => entry[2] === data.url) }
}

for (const widget of document.querySelectorAll('.ev-assistant')) {
  const launcher = widget.querySelector('.launcher')
  const panel = widget.querySelector('.panel')
  const form = widget.querySelector('form')
  const input = form.elements.question
  const conversation = widget.querySelector('.conversation')
  const answers = widget.querySelector('.answers')
  const buttons = widget.querySelectorAll('.prompt-list button,.send')
  const reposition = positionAssistant(widget, launcher, panel)
  function toggle(open) {
    panel.hidden = !open
    reposition()
    launcher.setAttribute('aria-expanded', String(open))
    if (open) input.focus()
    else launcher.focus()
  }
  launcher?.addEventListener('click', () => toggle(panel.hidden))
  widget.querySelector('.dismiss')?.addEventListener('click', () => toggle(false))
  widget.addEventListener('keydown', event => {
    if (event.key === 'Escape' && launcher && !panel.hidden) toggle(false)
  })
  widget.querySelectorAll('[data-question]').forEach(button => button.addEventListener('click', () => {
    input.value = button.dataset.question
    form.requestSubmit()
  }))
  function bubble(text, user = false) {
    const node = document.createElement('p')
    node.className = user ? 'bubble user' : 'bubble'
    node.textContent = text
    answers.append(node)
    conversation.scrollTop = conversation.scrollHeight
    return node
  }
  let busy = false
  form.addEventListener('submit', async event => {
    event.preventDefault()
    const question = input.value.trim()
    if (!question || busy) return
    busy = true
    buttons.forEach(button => { button.disabled = true })
    bubble(question, true)
    input.value = ''
    const response = bubble('Searching official resources…')
    try {
      const cloud = form.elements.cloud?.checked
      if (cloud) {
        try {
          const remote = await askGemini(question)
          response.textContent = remote.answer
          if (remote.source) {
            const link = document.createElement('a')
            link.href = remote.source[2]
            link.textContent = 'Official source · ' + new URL(remote.source[2]).hostname
            response.append(link)
          }
        } catch (error) {
          response.textContent = 'Gemini unavailable: ' + (error instanceof Error ? error.message : 'Unknown error.')
        }
        return
      }
      const source = await answer(question)
      if (source) {
        const [title, body, url] = source
        const link = document.createElement('a')
        link.href = url
        link.textContent = 'Official source · ' + new URL(url).hostname
        response.textContent = title + ' — ' + body
        response.append(link)
      } else {
        response.textContent = 'I couldn’t find a source for that question. Try a school name, housing, budgeting or study permits.'
      }
    } finally {
      buttons.forEach(button => { button.disabled = false })
      conversation.scrollTop = conversation.scrollHeight
      busy = false
    }
  })
}
