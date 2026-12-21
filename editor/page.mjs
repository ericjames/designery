// Draws the preview page: the sidebar and the canvas. Runs in Node for the build and in the browser for the editor.
import { DIMENSION, HEX, LINE_STYLES, MIN_CONTRAST, REF, entries, esc, leaves, showValue, valueAt } from '../core/system.mjs'

/** The steps for adding a system to a project. */
function useIt(id) {
  const code = (text) => `<div class="p-code"><pre tabindex="0"><code>${esc(text)}</code></pre><button type="button" data-copy="${esc(text)}">Copy</button></div>`
  const step = (key, label, note, html) => ({ id: `use.${key}`, label, html: `<div class="p-meta"><div class="p-name"><strong>${label}</strong></div><div class="p-note">${note}</div></div><div class="p-stack">${html}</div>` })
  return { id: 'use', title: 'Use this system', note: 'Add it to a project, load the styles once, then ask your agent for UI as usual.', layout: 'rows',
    items: [
      step('install', 'Install', 'Adds the styles, the checker, and the instructions and hooks for Claude Code and Codex. Your own files are kept.',
        `<p>Run this in your copy of <a href="https://github.com/ericjames/designery">Designery</a>, with the path to your project:</p>${code(`node designery.mjs init ${id} ../my-app`)}<p>If you downloaded an edited system, use the path to that file instead of <strong>${id}</strong>. Run it again at any time to update or switch systems.</p>`),
      step('styles', 'Load the styles', 'Or ask your agent to do this. The instructions it just got explain how.',
        `<p>With Tailwind v4, in your main stylesheet. Adjust the path to where <strong>designery/</strong> is:</p>${code('@import "tailwindcss";\n@import "../designery/tailwind.css";')}<p>Without Tailwind:</p>${code('<link rel="stylesheet" href="designery/theme.css">')}<p>Either way, set the base font and colors:</p>${code('<body class="ds">')}<p><strong>Existing Tailwind project?</strong> This removes Tailwind’s defaults, so classes such as text-blue-500 stop working. Run the check below first to see what would change.</p>`),
      step('agent', 'Start your agent', 'Open a new session so it picks up the instructions.',
        '<p>Claude Code needs nothing else. In Codex, approve the hooks once:</p>' + code('/hooks')),
      step('check', 'Check', 'The hooks run this for you. Add it to CI to block merges that break the system.', code('node designery/check.mjs')),
    ] }
}

/** Splits the system into page sections. The sidebar and the canvas are both drawn from this list. */
export function sections(system, parts) {
  const at = (path) => valueAt(system, path)
  const control = (path, label) => {
    const v = at(path)
    const attrs = `data-path="${esc(path)}" aria-label="${esc(label)}"`
    const ref = REF.exec(v)
    const options = ref ? entries(system, ref[1]).map(([n]) => [`{${ref[1]}.${n}}`, n])
      : path.startsWith('contrast/') ? entries(system, 'color').map(([n]) => [n, n])
        : path.endsWith('/style') ? LINE_STYLES.map((s) => [s, s]) : null
    if (!options) return `<input class="p-input" ${attrs} value="${esc(showValue(v))}" size="${Math.max(4, showValue(v).length)}" spellcheck="false" autocomplete="off">`
    if (!options.some(([o]) => o === v)) options.unshift([v, v])
    return `<select class="p-input" ${attrs}>${options.map(([o, n]) => `<option value="${esc(o)}"${o === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`
  }
  const field = (path, label, name) => `<label class="p-field"><span${DIMENSION.test(at(path)) ? ` data-scrub="${esc(path)}"` : ''}>${label}</span>${control(path, `${name} ${label.toLowerCase()}`)}</label>`
  const text = (path, label, empty = '') => `<span class="p-text" data-path="${esc(path)}" contenteditable="plaintext-only" role="textbox" aria-label="${esc(label)}" data-empty="${empty}">${esc(at(path))}</span>`
  const reset = (prefix) => `<button class="p-reset" type="button" data-reset="${esc(prefix)}" hidden>Reset</button>`
  const tokenItems = (group, draw, label = (n) => n) => entries(system, group).map(([name, token]) => {
    const prefix = `tokens/${group}/${name}`
    const scrub = typeof token.$value !== 'object' && (DIMENSION.test(token.$value) || typeof token.$value === 'number') ? ` data-scrub="${esc(prefix)}/$value"` : ''
    const head = `<div class="p-name"><strong${scrub}>${esc(label(name))}</strong>${reset(prefix)}</div>`
    const note = '$description' in token ? `<div class="p-note">${text(`${prefix}/$description`, `${name} description`, 'Add what it’s for')}</div>` : ''
    return { id: `${group}.${name}`, label: label(name), prefix, html: draw({ name, token, prefix, head, note, path: `${prefix}/$value` }) }
  })
  const kinds = { font: 'font', weight: 'weight', text: 'type style', line: 'line', color: 'color', spacing: 'spacing step', radius: 'radius', container: 'container width', breakpoint: 'breakpoint' }
  const adder = (group) => {
    const kind = kinds[group] ?? `${group} token`
    const described = entries(system, group).some(([, t]) => '$description' in t)
    return `<details class="p-add"><summary>Add a ${esc(kind)}</summary><form data-add="${esc(group)}"><label class="p-field"><span>Name</span><input class="p-input" name="name" size="14" required spellcheck="false" autocomplete="off"></label>${described ? '<label class="p-field"><span>Use for</span><input class="p-input" name="description" size="32" autocomplete="off"></label>' : ''}<button type="submit">Add</button></form></details>`
  }
  const full = (group) => (name) => `${group}.${name}`
  const sample = (id) => text(`samples/${id}`, `${id} sample text`, 'Sample text')

  const list = [
    { id: 'font', title: 'Font', note: 'Type a font name to try it. The first one installed is used.', layout: 'rows', groups: ['font', 'weight'],
      items: [
        ...tokenItems('font', ({ name, head, note, path }) => `<div class="p-meta">${head}${note}</div><div class="p-stack"><p class="p-glyphs" style="font-family:var(--font-${name})">${sample(`font.${name}`)}</p><div class="p-meta p-wide">${control(path, `${name} font list`)}<span class="p-note" data-font="${esc(path)}"></span></div></div>`, full('font')),
        ...tokenItems('weight', ({ name, head, note, path }) => `<div class="p-meta">${head}${control(path, `${name} weight`)}${note}</div><p class="p-glyphs" style="font-family:var(--text-body--font-family);font-weight:var(--font-weight-${name})">${sample(`weight.${name}`)}</p>`, full('weight')),
      ] },
    { id: 'text', title: 'Type', note: `${entries(system, 'text').length} styles. Anything else is off-system. Click a sample to change its text.`, layout: 'rows', groups: ['text'],
      tools: `<label class="p-field"><span>Text for all samples</span>${control('samples/default', 'Text for all samples')}</label>${reset('samples/default')}`,
      items: tokenItems('text', ({ name, head, note, path }) => `<div class="p-meta">${head}${note}<div class="p-fields">${field(`${path}/fontSize`, 'Size', name)}${field(`${path}/lineHeight`, 'Line', name)}${field(`${path}/fontWeight`, 'Weight', name)}${field(`${path}/letterSpacing`, 'Track', name)}${field(`${path}/fontFamily`, 'Font', name)}</div></div><p class="ds-type-${name}">${sample(`text.${name}`)}</p>`) },
    { id: 'line', title: 'Lines', note: 'Heavier lines open bigger things.', layout: 'lines', groups: ['line'],
      items: tokenItems('line', ({ name, head, note, path }) => `<div class="p-line" style="border-top:var(--line-${name})"></div><div class="p-meta">${head}${note}<div class="p-fields p-inline">${field(`${path}/width`, 'Width', name)}${field(`${path}/style`, 'Style', name)}${field(`${path}/color`, 'Color', name)}</div></div>`) },
    { id: 'color', title: 'Color', note: 'Named by job, so a new palette keeps the same names.', layout: 'colors', groups: ['color'],
      items: tokenItems('color', ({ name, token, head, note, path }) => `${HEX.test(token.$value) ? `<input class="p-chip" type="color" data-path="${esc(path)}" value="${token.$value.toLowerCase()}" aria-label="${name} color picker">` : `<div class="p-chip" style="background:var(--color-${name})"></div>`}<div class="p-meta">${head}${control(path, `${name} value`)}${note}</div>`).map((item) => ({ ...item, swatch: item.label })) },
    { id: 'contrast', title: 'Contrast', note: `Text pairs that must stay readable, at ${MIN_CONTRAST}:1 or better.`, layout: 'colors', groups: [],
      items: system.contrast.map(([fg, bg], i) => ({ id: `contrast.${i}`, label: `${fg} on ${bg}`, prefix: `contrast/${i}`,
        html: `<div class="p-pair" data-pair="${i}" style="color:var(--color-${esc(fg)});background:var(--color-${esc(bg)})">${sample('contrast')}</div><div class="p-meta"><div class="p-name"><strong data-ratio="${i}"></strong>${reset(`contrast/${i}`)}</div><div class="p-fields p-inline">${control(`contrast/${i}/0`, 'Text color')}<span>on</span>${control(`contrast/${i}/1`, 'Background color')}</div></div>` })) },
    { id: 'spacing', title: 'Spacing', note: 'Gaps and padding come from this list. Drag a bar to change it.', layout: 'bars', groups: ['spacing'],
      items: tokenItems('spacing', ({ name, head, note, path }) => `<div class="p-meta p-bar-meta">${head}${control(path, `spacing ${name}`)}${note}</div><i class="p-bar" data-scrub="${esc(path)}" style="width:var(--spacing-${name})"></i>`) },
    { id: 'radius', title: 'Radius', note: 'Corners, by what they belong to.', layout: 'colors', groups: ['radius'],
      items: tokenItems('radius', ({ name, head, note, path }) => `<div class="p-corner" style="border-radius:var(--radius-${name})"></div><div class="p-meta">${head}${control(path, `${name} radius`)}${note}</div>`) },
    { id: 'layout', title: 'Layout', note: 'Maximum widths, and where the layout changes. Bars are drawn at half size.', layout: 'bars', groups: ['container', 'breakpoint'],
      items: ['container', 'breakpoint'].flatMap((g) => tokenItems(g, ({ name, head, note, path }) => `<div class="p-meta p-bar-meta p-bar-wide">${head}${control(path, `${g} ${name}`)}${note}</div><i class="p-bar" data-scrub="${esc(path)}" style="width:calc(var(--${g}-${name}) / 2)"></i>`, full(g))) },
  ]
  // Groups this page has no drawing for still get a section, so nothing in the JSON is hidden.
  const drawn = new Set(list.flatMap((s) => s.groups))
  for (const group of Object.keys(system.tokens).filter((g) => !drawn.has(g))) {
    list.push({ id: `group-${group}`, title: group, note: 'Values only. This page has no drawing for this group yet.', layout: 'rows', groups: [group],
      items: tokenItems(group, ({ head, note, prefix }) => `<div class="p-meta">${head}${note}</div><div class="p-meta p-fields p-inline">${leaves(at(`${prefix}/$value`), `${prefix}/$value`).map((p) => field(p, p.split('/').pop().replace('$', ''), prefix)).join('')}</div>`) })
  }
  list.push(
    { id: 'components', title: 'Components', note: 'Plain HTML. Copy the markup into any stack.', layout: 'rows',
      items: parts.components.split('<!-- @component ').slice(1).map((part) => {
        const [, name, note, html] = /^(.+?) \| (.+?) -->\n([\s\S]*)$/.exec(part)
        return { id: `components.${name.toLowerCase()}`, label: name, html: `<div class="p-meta"><div class="p-name"><strong>${name}</strong></div><div class="p-note">${note}</div></div><div class="p-stack"><div class="p-demo">${html}</div><details><summary>Show HTML</summary><pre tabindex="0"><code>${esc(html.trim())}</code></pre></details></div>` }
      }) },
    { id: 'rules', title: 'Rules', note: 'What tokens alone can’t express.', layout: 'rows',
      items: system.rules.map((r, i) => ({ id: `rules.${i}`, label: r.id, prefix: `rules/${i}`, html: `<div class="p-meta"><div class="p-name"><strong data-path="rules/${i}/id">${esc(r.id)}</strong>${reset(`rules/${i}`)}</div></div><p>${text(`rules/${i}/rule`, r.id)}</p>` })) },
    { id: 'sample', title: 'Sample page', note: 'Everything above, used together.', layout: 'sample', items: [], body: parts.sample },
  )
  if (!parts.alone) list.push(useIt(parts.id))
  const cover = { id: 'overview', title: 'Overview', items: ['name', 'description', 'version'].map((k) => ({ id: `overview.${k}`, label: k, prefix: k })),
    html: `<header class="p-cover" id="overview" data-section><h1 class="ds-type-display" id="overview.name" data-item>${text('name', 'System name')}</h1><div class="p-cover-foot"><p class="ds-type-lead" id="overview.description" data-item>${text('description', 'System description')}</p><p id="overview.version" data-item>Version ${text('version', 'Version')}${parts.alone ? '' : '<br><a href="#use">Use this system</a>'}</p></div></header>` }
  for (const s of list) s.adders = (s.groups ?? []).filter((g) => entries(system, g).length).map(adder).join('')
  return [cover, ...list.filter((s) => s.items.length || s.body)]
}

export const renderNav = (list) => list.map((s) => `<li><a href="#${s.id}" data-for="${s.id}">${esc(s.title)}</a>${s.items.length ? `<ul hidden>${s.items.map((i) => `<li><a href="#${esc(i.id)}" data-for="${esc(i.id)}"${i.prefix ? ` data-prefix="${esc(i.prefix)}"` : ''}>${i.swatch ? `<i style="background:var(--color-${esc(i.swatch)})"></i>` : ''}${esc(i.label)}</a></li>`).join('')}</ul>` : ''}</li>`).join('')

export const renderMain = (list) => list.map((s) => s.html ?? `<section class="p-section" id="${s.id}" data-section><header><h2 class="ds-type-title">${esc(s.title)}</h2><p class="ds-muted">${esc(s.note)}</p></header>${s.tools ? `<div class="p-tools">${s.tools}</div>` : ''}<div class="p-${s.layout}">${s.body ?? s.items.map((i) => `<div class="p-item" id="${esc(i.id)}" data-item>${i.html}</div>`).join('')}</div>${s.adders ? `<div class="p-adders">${s.adders}</div>` : ''}</section>`).join('\n')
