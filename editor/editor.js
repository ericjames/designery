// Live editor. Runs inside preview.html, after core/system.mjs and editor/page.mjs.
const data = JSON.parse(document.getElementById('designery').textContent)
const live = document.documentElement.hasAttribute('data-live') // served by editor/server.mjs, so it can save
const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]

let base = data.json // the text of the token file as last read
const edits = new Map() // path -> new value, until saved. A new token is stored whole, under its own path
let system = JSON.parse(base)
let problems = []
let notice = ''
const shape = () => JSON.stringify(leaves(system).filter((p) => !p.startsWith('samples/')))
let drawn = shape() // which values the page has controls for. Samples always have one

// ---------- Changing values ----------
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

function change(path, value) {
  if (value === undefined) return
  const added = [...edits.keys()].find((p) => path.startsWith(`${p}/`))
  if (added) {
    const token = structuredClone(edits.get(added))
    set(token, path.slice(added.length + 1), value)
    edits.set(added, token)
  } else {
    edits.delete(path)
    const cleared = value === '' && path.startsWith('samples/')
    // Back to what it was means there is nothing to save.
    if (cleared ? get(JSON.parse(base), path) : !same(value, valueAt(edited(), path))) edits.set(path, value)
  }
  notice = ''
  schedule()
}
/** The file with the edits applied. */
function edited() {
  const next = JSON.parse(base)
  for (const [path, value] of edits) set(next, path, structuredClone(value))
  return next
}
let frame
const schedule = () => { frame ??= requestAnimationFrame(refresh) }

function refresh() {
  frame = undefined
  system = edited()
  const structure = shape()
  if (structure !== drawn) {
    drawn = structure
    const list = sections(system, data)
    main.innerHTML = renderMain(list)
    $('.e-nav > ul').innerHTML = renderNav(list)
    spy()
  }
  problems = validate(system)
  $('#theme').textContent = themeCss(system, data.componentsCss) + fillBreakpoints(system, data.sampleCss)
  document.title = `${system.name} design system`
  $('[data-system-name]').textContent = system.name

  for (const el of $$('[data-path]')) {
    const text = showValue(valueAt(system, el.dataset.path))
    if (el === document.activeElement && el.type !== 'color' && el.tagName !== 'SELECT') continue // don't rewrite what's being typed
    if ('value' in el) { if (el.value !== text) el.value = el.type === 'color' ? text.toLowerCase() : text } else if (el.textContent !== text) el.textContent = text
  }
  system.contrast.forEach((pair, i) => {
    const r = contrast(system, pair)
    const [label, box] = [$(`[data-ratio="${i}"]`), $(`[data-pair="${i}"]`)]
    label.textContent = r < MIN_CONTRAST ? `${ratioText(r)}, too low` : ratioText(r)
    label.toggleAttribute('data-fail', r < MIN_CONTRAST)
    box.style.color = `var(--color-${pair[0]})`
    box.style.background = `var(--color-${pair[1]})`
    const link = $(`[data-for="contrast.${i}"]`)
    link.textContent = `${pair[0]} on ${pair[1]}`
  })
  for (const el of $$('[data-font]')) {
    const used = get(system, el.dataset.font).find(installed)
    el.textContent = used ? `Showing ${used}` : 'None of these are installed on this computer'
  }

  const touches = (prefix) => [...edits.keys()].some((p) => belongs(p, prefix))
  for (const el of $$('[data-reset]')) {
    el.hidden = !touches(el.dataset.reset)
    el.textContent = edits.has(el.dataset.reset) && el.dataset.reset.startsWith('tokens/') ? 'Remove' : 'Reset'
  }
  for (const el of $$('.e-nav [data-prefix]')) {
    el.toggleAttribute('data-changed', touches(el.dataset.prefix))
    el.toggleAttribute('data-problem', problems.some((p) => p.item === el.dataset.for))
    if (el.hasAttribute('data-problem')) el.setAttribute('data-changed', '')
  }
  status()
}

/** Whether a change is part of an entry. A token's sample text is part of the token, and all contrast pairs share theirs. */
function belongs(path, prefix) {
  const sample = prefix.startsWith('contrast/') ? 'samples/contrast' : prefix.replace(/^tokens\/([^/]+)\/([^/]+)$/, 'samples/$1.$2')
  return path === prefix || path.startsWith(`${prefix}/`) || path === sample
}

/** Compares text widths, because document.fonts.check() says yes to fonts that don't exist. */
const pen = document.createElement('canvas').getContext('2d')
function installed(font) {
  if (/^(sans-serif|serif|monospace|cursive|fantasy|system-ui|ui-[\w-]+)$/.test(font)) return true
  const width = (family) => { pen.font = `72px ${family}`; return pen.measureText('mmMwWLli10Oo&@').width }
  return ['monospace', 'serif'].some((fallback) => width(`"${font}", ${fallback}`) !== width(fallback))
}

// ---------- Input ----------
const main = $('main')
main.addEventListener('input', ({ target: el }) => {
  const path = el.dataset.path
  if (!path) return
  const value = parseValue(path, el.value ?? el.textContent, get(system, path))
  if (el.matches('input')) el.setAttribute('aria-invalid', value === undefined)
  change(path, value)
})
main.addEventListener('focusout', ({ target: el }) => {
  if (!el.dataset.path) return
  el.removeAttribute('aria-invalid')
  schedule() // unusable text goes back to the current value
})
main.addEventListener('keydown', (e) => {
  const { path } = e.target.dataset
  if (!path) return
  if (e.key === 'Enter' && !e.target.matches('select')) { e.preventDefault(); e.target.blur() }
  const step = { ArrowUp: 1, ArrowDown: -1 }[e.key]
  if (!step || !e.target.matches('input:not([type=color])')) return
  const value = nudge(path, valueAt(system, path), step * (e.shiftKey ? 10 : 1))
  if (value === undefined) return
  e.preventDefault()
  e.target.value = showValue(value)
  change(path, value)
})
main.addEventListener('click', async ({ target }) => {
  if (!target.dataset.copy) return
  try {
    await navigator.clipboard.writeText(target.dataset.copy)
    target.textContent = 'Copied'
    setTimeout(() => { target.textContent = 'Copy' }, 1500)
  } catch {
    getSelection().selectAllChildren(target.previousElementSibling) // copying is blocked, so leave it selected
  }
})
main.addEventListener('click', ({ target }) => {
  const prefix = target.closest('[data-reset]')?.dataset.reset
  if (!prefix) return
  document.activeElement.blur() // a focused field isn't rewritten
  for (const p of [...edits.keys()]) if (belongs(p, prefix)) edits.delete(p)
  schedule()
})
// A new token appears at once, with its value selected and ready to type over.
main.addEventListener('submit', (e) => {
  const { add: group } = e.target.dataset
  if (!group) return
  e.preventDefault()
  const field = e.target.elements.name
  const name = toName(field.value)
  const taken = Object.hasOwn(system.tokens[group], name)
  if (!name || taken) {
    field.setCustomValidity(taken ? `${group}.${name} already exists` : 'Use letters or numbers')
    return field.reportValidity()
  }
  edits.set(`tokens/${group}/${name}`, newToken(system, group, name, e.target.elements.description?.value.trim()))
  notice = ''
  refresh()
  const item = document.getElementById(`${group}.${name}`)
  item.scrollIntoView({ block: 'center', behavior: 'instant' })
  const input = $('input.p-input', item)
  input.focus({ preventScroll: true })
  input.select()
})
main.addEventListener('toggle', ({ target }) => { if (target.matches('.p-add[open]')) $('input', target).focus() }, true)
main.addEventListener('input', ({ target }) => { if (target.form?.dataset.add) target.setCustomValidity('') })
// Drag a name, label or bar sideways to change its number.
main.addEventListener('pointerdown', (e) => {
  const handle = e.target.closest('[data-scrub]')
  if (!handle || e.button) return
  const path = handle.dataset.scrub
  const from = get(system, path)
  const pixels = handle.matches('.p-bar') ? (path.includes('spacing') ? 1 : 0.5) : 3
  handle.setPointerCapture(e.pointerId)
  const move = (m) => change(path, nudge(path, from, Math.round((m.clientX - e.clientX) / (typeof from === 'number' ? 20 : pixels))))
  const stop = () => { handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', stop); handle.removeEventListener('pointercancel', stop) }
  handle.addEventListener('pointermove', move)
  handle.addEventListener('pointerup', stop)
  handle.addEventListener('pointercancel', stop)
})

// ---------- Where am I ----------
let pinned = null // a clicked or focused entry stays current until the reader scrolls
let settle
const pin = (id) => { pinned = id; clearTimeout(settle); settle = setTimeout(() => { settle = undefined }, 200); spy() }

function spy() {
  // Starts at the first entry, settles a third of the way down, and drops to the last entry at the end of the page.
  const left = document.documentElement.scrollHeight - innerHeight - scrollY
  const line = Math.max(Math.min(innerHeight * 0.3, scrollY + 80), innerHeight - left)
  const above = (els) => els.map((el) => ({ el, top: el.getBoundingClientRect().top })).filter(({ top }) => top <= line)
  const target = pinned && document.getElementById(pinned)
  const section = target?.closest('[data-section]') ?? above($$('[data-section]')).at(-1)?.el ?? $('[data-section]')
  let on = []
  if (target?.matches('[data-item]')) on = [target.id]
  else if (!target) {
    const passed = above($$('[data-item]', section))
    const top = Math.max(...passed.map((p) => p.top))
    on = passed.filter((p) => top - p.top < 2).map((p) => p.el.id) // items side by side count together
  }
  for (const a of $$('.e-nav a')) {
    const active = a.dataset.for === section.id || on.includes(a.dataset.for)
    a.toggleAttribute('data-on', active)
    if (active) a.setAttribute('aria-current', 'true')
    else a.removeAttribute('aria-current')
  }
  for (const ul of $$('.e-nav ul ul')) ul.hidden = ul.previousElementSibling.dataset.for !== section.id
  // Keep the current entry in view inside the sidebar, without moving the page.
  const nav = $('.e-nav')
  const current = $(`[data-for="${CSS.escape(on[0] ?? section.id)}"]`)
  const [n, c] = [nav.getBoundingClientRect(), current.getBoundingClientRect()]
  if (c.top < n.top + 40) nav.scrollTop += c.top - n.top - 40
  else if (c.bottom > n.bottom - 40) nav.scrollTop += c.bottom - n.bottom + 40
  if (c.left < n.left) nav.scrollLeft += c.left - n.left - 16
  else if (c.right > n.right) nav.scrollLeft += c.right - n.right + 16
}
addEventListener('scroll', () => {
  if (settle) pin(pinned) // still travelling to the clicked entry
  else { pinned = null; spy() }
}, { passive: true })
addEventListener('resize', spy)
$('.e-side').addEventListener('click', (e) => {
  const id = e.target.closest('[data-for]')?.dataset.for
  if (!id) return
  e.preventDefault()
  pin(id) // first, because opening a group in the sidebar would interrupt the scroll
  document.getElementById(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  history.replaceState(null, '', `#${id}`)
})
main.addEventListener('focusin', ({ target }) => { const item = target.closest('[data-item]'); if (item) pin(item.id) })

// Switching systems lands on the same section, so two systems can be compared.
const home = $('.e-switch')?.value
$('.e-switch')?.addEventListener('change', ({ target }) => {
  const to = target.value.includes('#') ? target.value : `${target.value}#${$('.e-nav > ul > li > [data-on]').dataset.for}`
  target.value = home // stays put if leaving is cancelled
  location.href = to
})

// ---------- Saving ----------
const foot = $('.e-foot')
function status() {
  const n = edits.size
  const count = `${n} change${n === 1 ? '' : 's'}`
  const blocked = problems.length > 0
  const idle = live ? 'No unsaved changes' : 'Edits stay on this page until you download them'
  foot.toggleAttribute('data-busy', n > 0 || blocked || !!notice)
  foot.innerHTML = `${notice ? `<p role="status">${esc(notice)}</p>` : ''}${blocked ? `<p>Fix before saving:</p><ul role="alert">${problems.map((p) => `<li>${p.item ? `<a href="#${esc(p.item)}" data-for="${esc(p.item)}">${esc(p.message)}</a>` : esc(p.message)}</li>`).join('')}</ul>` : ''}${n ? `<button class="e-save" type="button"${blocked ? ' disabled' : ''}>${live ? `Save ${count}` : 'Download'}</button><button class="e-discard" type="button">Discard ${count}</button>` : notice || blocked ? '' : `<p>${idle}</p>`}`
}
/** Takes new file contents and keeps only the edits that still differ from it. */
function rebase(text) {
  base = text
  const saved = JSON.parse(text)
  const isToken = (path) => /^tokens\/[^/]+\/[^/]+$/.test(path)
  for (const [path, value] of [...edits]) {
    if (!isToken(path) || !get(saved, path)) continue
    // A new token that is in the file now. Anything typed since it was saved becomes an ordinary edit.
    edits.delete(path)
    for (const leaf of leaves(value, path)) edits.set(leaf, get(value, leaf.slice(path.length + 1)))
  }
  const paths = leaves(saved)
  for (const [path, value] of [...edits]) {
    const gone = isToken(path) ? !get(saved, path.slice(0, path.lastIndexOf('/'))) : !paths.includes(path) && !path.startsWith('samples/')
    if (gone || same(get(saved, path), value)) edits.delete(path)
  }
}

async function save() {
  if (!edits.size || problems.length) return
  const sent = [...edits]
  const text = patchJson(base, sent)
  if (!live) {
    const file = system.name === JSON.parse(base).name ? data.id : toName(system.name) || data.id // a renamed system is a new one
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: `${file}.json` })
    a.click()
    URL.revokeObjectURL(a.href)
    edits.clear()
    base = text
    notice = `Downloaded ${file}.json`
    return refresh()
  }
  try {
    const res = await fetch(`/save/${data.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sent) })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error)
    rebase(body.json)
    notice = `Saved to tokens/${data.id}.json`
  } catch (err) {
    notice = err instanceof TypeError ? 'Not saved. The editor isn’t running. Start it again with node designery.mjs edit, then save' : `Not saved. ${err.message}`
  }
  refresh()
}
foot.addEventListener('click', ({ target }) => {
  if (target.matches('.e-save')) save()
  if (target.matches('.e-discard')) { edits.clear(); notice = ''; refresh() }
})
addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save() }
})
addEventListener('beforeunload', (e) => { if (edits.size) e.preventDefault() })

// ---------- Changes made to the file elsewhere, such as in a code editor ----------
function load(text) {
  rebase(text)
  refresh()
  spy()
}
if (live) {
  new EventSource(`/events/${data.id}`).onmessage = ({ data: message }) => {
    const { json, error } = JSON.parse(message)
    if (error) { notice = error; return status() }
    if (json === base) { if (notice.startsWith('tokens/')) { notice = ''; status() } return }
    notice = ''
    load(json)
  }
}
refresh()
const linked = decodeURIComponent(location.hash.slice(1))
if (document.getElementById(linked)) pin(linked)
else spy()
