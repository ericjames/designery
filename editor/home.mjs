// The homepage: every system side by side, and the wordmark drawn in all of them.
import { componentLayers, cssVars, colorScheme, entries, esc, fillBreakpoints, resolve } from '../core/system.mjs'
import { wordmark, wordmarkStyle } from './wordmark.mjs'

const newSystem = `
const box = document.getElementById('new')
const form = box.querySelector('form')
const { name, from } = form.elements
box.addEventListener('toggle', () => { if (box.open) name.focus() })
name.addEventListener('input', () => name.setCustomValidity(''))
form.addEventListener('submit', async (e) => {
  e.preventDefault()
  let error = 'The editor isn’t running. Start it again with node designery.mjs edit'
  try {
    const res = await fetch('/new', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: name.value, from: from.value }) })
    const body = await res.json()
    if (res.ok) { location.href = body.href; return }
    error = body.error
  } catch {}
  name.setCustomValidity(error)
  name.reportValidity()
})
// "New system…" in the switcher links here, with the system it was chosen from.
if (location.hash === '#new') {
  from.value = new URLSearchParams(location.search).get('from') ?? from.value
  box.open = true
}
`

/** `systems` is [{ id, system, href }]. `css` holds the stylesheets as text. */
export function renderHome(systems, { live, home, componentsCss, sampleCss, homeCss, sample }) {
  const scoped = systems.map(({ id, system }) => `[data-system="${id}"] {
  color-scheme: ${colorScheme(system)};
${Object.entries(cssVars(system)).map(([k, v]) => `  ${k}: ${v};`).join('\n')}
${fillBreakpoints(system, sampleCss)}}`).join('\n')
  // Component styles only use variables, so one copy per set of type styles is enough.
  const layers = [...new Set(systems.map(({ system }) => componentLayers(system, componentsCss)))].join('\n')

  const column = ({ id, system, href }) => `<section class="h-system ds" data-system="${id}" aria-labelledby="${id}">
<div class="h-cover"><h2 class="ds-type-display" id="${id}">${esc(system.name)}</h2><p class="ds-type-lead">${esc(system.description)}</p></div>
<div class="h-actions"><a class="ds-btn ds-btn--primary" href="${esc(href)}">Open ${esc(system.name)}</a><a class="ds-btn" href="${esc(href)}#use">Use it in a project</a></div>
<div class="h-sample" inert>${sample}</div>
<div class="h-colors" aria-hidden="true">${entries(system, 'color').map(([n]) => `<i style="background:var(--color-${esc(n)})"></i>`).join('')}</div>
</section>`

  const slice = ({ id, system }, i) => `<div class="h-slice" data-system="${id}" style="--from:${i / systems.length}">${wordmark(wordmarkStyle(system))}</div>`

  // Only the local editor can write files, so a published homepage has no form.
  const form = `<div class="e-foot" data-busy><details class="e-new" id="new"><summary>New system</summary><form>
<label>Name<input name="name" required autocomplete="off"></label>
<label>Start from<select name="from">${systems.map(({ id, system }) => `<option value="${id}">${esc(system.name)}</option>`).join('')}</select></label>
<button class="e-save" type="submit">Create</button></form></details></div>`

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Designery</title>
<meta name="description" content="Design systems that AI coding agents have to follow.">
<link rel="icon" href="data:,">
<style>
${scoped}
${layers}
${homeCss}</style>
</head>
<body>
<aside class="e-side"><a class="e-home" href="${home}" aria-current="page">${wordmark({ stroke: 0.9, radius: 0 }, 'Designery, all systems')}</a><nav class="e-nav" aria-label="Design systems"><ul>${systems.map(({ id, system, href }) => `<li><a href="${esc(href)}"><i style="background:${resolve(system, system.tokens.color.accent.$value)}"></i>${esc(system.name)}</a></li>`).join('')}</ul></nav>${live ? form : ''}</aside>
<div class="p-canvas">
<header class="h-top"><h1>Design systems that AI coding agents have to follow.</h1>${live ? '' : '<p><a href="https://github.com/ericjames/designery">Get Designery on GitHub</a></p>'}</header>
<main class="h-systems">
${systems.map(column).join('\n')}
</main>
<footer class="h-mark" role="img" aria-label="Designery">
${systems.map(slice).join('\n')}
</footer>
</div>
<script type="module">
// Move across the wordmark to wipe from one system to the next.
const mark = document.querySelector('.h-mark')
const slices = [...mark.children]
const n = slices.length
const edges = (at) => slices.forEach((el, i) => el.style.setProperty('--from', at(i)))
mark.addEventListener('pointermove', (e) => {
  const box = mark.getBoundingClientRect()
  const x = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width))
  edges((k) => (k === 0 ? 0 : x ** ((n - k) / k)))
})
for (const type of ['pointerleave', 'pointercancel']) mark.addEventListener(type, () => edges((k) => k / n))
${live ? newSystem : ''}</script>
</body>
</html>
`
}
