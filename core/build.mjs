// tokens/<id>.json -> the files a project needs. No dependencies.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { agentsSection, skill } from '../agent/instructions.mjs'
import { renderHome } from '../editor/home.mjs'
import { renderMain, renderNav, sections } from '../editor/page.mjs'
import { wordmark } from '../editor/wordmark.mjs'
import { esc, fillBreakpoints, leaves, patchJson, tailwindCss, themeCss, toName, validate } from './system.mjs'

export const ROOT = join(import.meta.dirname, '..')
export const TOKENS = join(ROOT, 'tokens')
export const DIST = join(ROOT, 'dist')
const src = (file) => readFileSync(join(ROOT, file), 'utf8')

export const ids = () => readdirSync(TOKENS).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort()
export const read = (id) => readFileSync(join(TOKENS, `${id}.json`), 'utf8')

/** Joins our own modules into one script, so the outputs need no imports. */
const bundle = (...files) => files.map((f) => src(f).replace(/^#!.*\n/, '').replace(/^import .* from '\..*'\n/gm, '').replace(/^export /gm, '')).join('\n')

/** Every system, for the switcher. A file that can't be parsed keeps its file name. */
const siblings = (href) => ids().map((id) => {
  try { return { id, name: JSON.parse(read(id)).name, href: href(id) } } catch { return { id, name: id, href: href(id) } }
})

/** `live` pages are served by the editor and can save. `alone` pages have no switcher. */
export function renderPage(id, json, { live = false, alone = false } = {}) {
  const system = JSON.parse(json)
  const parts = { id, json, alone, componentsCss: src('components/components.css'), sampleCss: src('components/sample.css'), components: src('components/components.html'), sample: src('components/sample.html') }
  const list = sections(system, parts)
  const systems = alone ? [] : siblings(live ? (s) => `/${s}` : (s) => `../${s}/preview.html`)
  const title = systems.length > 1 || live
    ? `<select class="e-switch" aria-label="Design system">${systems.map((s) => `<option value="${esc(s.href)}"${s.id === id ? ' selected data-system-name' : ''}>${esc(s.name)}</option>`).join('')}${live ? `<option value="/?from=${id}#new">New system…</option>` : ''}</select>`
    : `<strong data-system-name>${esc(system.name)}</strong>`
  const home = alone ? '' : `<a class="e-home" href="${live ? '/' : '../index.html'}">${wordmark({ stroke: 0.9, radius: 0 }, 'Designery, all systems')}</a>`
  return `<!DOCTYPE html>
<html lang="en"${live ? ' data-live' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(system.name)} design system</title>
<link rel="icon" href="data:,">
<style id="theme">
${themeCss(system, parts.componentsCss)}${fillBreakpoints(system, parts.sampleCss)}</style>
<style>
${src('editor/sidebar.css')}${src('editor/editor.css')}</style>
</head>
<body class="ds">
<aside class="e-side">${home}${title}<nav class="e-nav" aria-label="Tokens"><ul>${renderNav(list)}</ul></nav><div class="e-foot"></div></aside>
<div class="p-canvas"><main>
${renderMain(list)}
</main></div>
<script type="application/json" id="designery">${JSON.stringify(parts).replace(/</g, '\\u003c')}</script>
<script type="module">
${bundle('core/system.mjs', 'editor/page.mjs', 'editor/editor.js')}</script>
</body>
</html>
`
}

/** Returns { problems, files }. There are files only when there are no problems. */
export function compile(id, json, options) {
  const system = JSON.parse(json)
  const css = src('components/components.css')
  const problems = validate(system, { 'components/components.css': css, 'components/sample.css': src('components/sample.css') }).map((p) => p.message)
  if (problems.length) return { problems }
  const preview = renderPage(id, json, options)
  // Every value in the JSON must be visible and editable on the page. A sample can outlive its token, so those don't count.
  for (const path of leaves(system)) if (!path.startsWith('samples/') && !preview.includes(`data-path="${esc(path)}"`)) problems.push(`preview.html doesn’t show ${path}`)
  if (problems.length) return { problems }
  return {
    problems,
    files: {
      'system.json': json,
      'theme.css': themeCss(system, css),
      'tailwind.css': tailwindCss(system, css),
      'preview.html': preview,
      'check.mjs': bundle('core/system.mjs', 'agent/lint.mjs', 'agent/check.mjs'),
      'AGENTS.md': agentsSection(system),
      'SKILL.md': skill(system, src('components/components.html')),
      LICENSE: src('LICENSE'), // the files above contain Designery's own code, so the license goes with them
    },
  }
}

export function write(dir, files) {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
}

/** The homepage. A system with problems is left out until it is fixed. */
export function homePage({ live = false } = {}) {
  const systems = ids().flatMap((id) => {
    try {
      const system = JSON.parse(read(id))
      return validate(system).length ? [] : [{ id, system, href: live ? `/${id}` : `${id}/preview.html` }]
    } catch { return [] }
  })
  return renderHome(systems, {
    live,
    home: live ? '/' : 'index.html',
    componentsCss: src('components/components.css'),
    sampleCss: src('components/sample.css'),
    homeCss: src('editor/sidebar.css') + src('editor/home.css'),
    sample: src('components/sample.html'),
  })
}

/** Builds dist/<id> and the homepage. Returns a list of problems, and writes nothing unless it is empty. */
export function build(id, json = read(id)) {
  const { problems, files } = compile(id, json)
  if (files) {
    write(join(DIST, id), files)
    write(DIST, { 'index.html': homePage() })
  }
  return problems
}

/** Starts a new system from a copy of another one. Returns its id. */
export function create(name, from) {
  const title = String(name ?? '').replace(/\s+/g, ' ').trim()
  const id = toName(title)
  if (!id) throw new Error('Give it a name with letters or numbers')
  if (!ids().includes(from)) throw new Error(`There is no system called ${from}`)
  const file = join(TOKENS, `${id}.json`)
  if (existsSync(file)) throw new Error(`tokens/${id}.json already exists`)
  writeFileSync(file, patchJson(read(from), [['name', title]]))
  build(id)
  return id
}
