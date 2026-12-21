import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createLinter } from './lint.mjs'

// Fixed values, so editing tokens/ never breaks these tests.
const system = {
  tokens: {
    color: { $type: 'color', surface: { $value: '#FFFFFF' }, ink: { $value: '#111314' }, accent: { $value: '#FFD60A' } },
    font: { $type: 'fontFamily', sans: { $value: ['Arial', 'sans-serif'] } },
    weight: { $type: 'fontWeight', regular: { $value: 400 }, bold: { $value: 700 } },
    text: { $type: 'typography', title: { $value: { fontFamily: '{font.sans}', fontSize: '24px', lineHeight: '28px', fontWeight: '{weight.bold}', letterSpacing: '0em' } }, body: { $value: { fontFamily: '{font.sans}', fontSize: '16px', lineHeight: '24px', fontWeight: '{weight.regular}', letterSpacing: '0em' } } },
    line: { $type: 'border', hair: { $value: { width: '1px', style: 'solid', color: '{color.ink}' } }, bar: { $value: { width: '8px', style: 'solid', color: '{color.ink}' } } },
    spacing: { $type: 'dimension', 1: { $value: '4px' }, 2: { $value: '8px' }, 4: { $value: '16px' }, 6: { $value: '24px' } },
    radius: { $type: 'dimension', control: { $value: '4px' } },
    container: { $type: 'dimension', page: { $value: '1200px' } },
    breakpoint: { $type: 'dimension', md: { $value: '768px' } },
  },
}
const lint = createLinter(system)
const rules = (text, file) => lint(text, file).map((f) => f.rule)
const clean = (file, ...samples) => { for (const s of samples) assert.deepEqual(lint(s, file), [], s) }
const broken = (file, samples) => { for (const [s, ...expected] of samples) assert.deepEqual(rules(s, file), expected, s) }

test('CSS that uses tokens is clean', () => clean('a.css',
  '.a { color: var(--color-ink); padding: var(--spacing-4) 0; margin: 0 auto; border: 0; border-top: var(--line-hair) }',
  '.a { font: inherit; font-size: var(--text-body); line-height: var(--text-body--line-height); width: 320px; top: 3px }',
  '.a:hover, .b::after { content: "#fff"; background: url("data:image/svg+xml;fill=#fff") } /* color: red; */',
  '@media (min-width: 768px) { a { gap: calc(var(--spacing-4) * -1) } } @media (max-width: 767px) { a { color: inherit } }',
  '.a { background: color-mix(in srgb, var(--color-ink) 10%, transparent); --my-size: 40px; white-space: nowrap }'))

test('CSS off-system values are found', () => broken('a.css', [
  ['.a { color: #3b82f6 }', 'raw-color'],
  ['.a { color: white; }', 'raw-color'],
  ['.a { border: 1px solid rgb(0 0 0 / 10%) }', 'raw-color', 'line'],
  ['.a { padding: 13px var(--spacing-4) 1rem }', 'spacing', 'spacing'],
  ['.a { font-size: 13px; font-weight: 600; font-family: Inter }', 'type', 'type', 'type'],
  ['.a { border-radius: 12px; box-shadow: 0 1px 2px var(--color-ink) }', 'radius', 'shadow'],
  ['.a { background: linear-gradient(var(--color-ink), var(--color-accent)) }', 'gradient'],
  ['.a { color: var(--color-primary) }', 'unknown-token'],
  [':root { --color-ink: blue }', 'locked-token'],
  ['@media (min-width: 900px) { a { color: inherit } }', 'layout'],
  ['.a { @apply p-5 text-ink; }', 'spacing'],
]))

test('Tailwind classes from the system are clean', () => clean('a.tsx',
  '<p className="text-title font-bold text-ink bg-accent p-4 -mt-2 gap-x-6 rounded-control line-t-hair max-w-page md:p-6 hover:bg-ink" />',
  '<p className="flex text-center text-balance bg-cover border-collapse border-0 w-1/2 w-full h-[40px] p-0 mx-auto shadow-none text-[var(--color-ink)]" />',
  'const href = "#add"; const el = <a href="#face">Don\'t use text-only or well-known words</a>',
  '<p style={{ color: "var(--color-ink)", opacity: 0.5, width: 320 }} />'))

test('Tailwind workarounds are found', () => broken('a.tsx', [
  ['<p className="text-blue-500" />', 'raw-color'],
  ['<p className="bg-[#fff]" />', 'raw-color'],
  ['<p className="bg-ink/50" />', 'raw-color'],
  ['<p className="text-[13px] text-sm" />', 'type', 'type'],
  ['<p className="p-5 md:gap-[18px]" />', 'spacing', 'spacing'],
  ['<p className="rounded-full rounded shadow" />', 'radius', 'radius', 'shadow'],
  ['<p className="border border-t border-2" />', 'line', 'line', 'line'],
  ['<p className="bg-primary text-muted-foreground" />', 'unknown-token', 'unknown-token'],
  ['<p className="font-medium leading-tight h-10 max-w-md" />', 'type', 'type', 'spacing', 'layout'],
  ['<p className="[color:#fff]" />', 'raw-color'],
  ['<p className={cn("p-4", on ? "p-5" : `gap-5 ${x ? "m-5" : ""}`)} />', 'spacing', 'spacing', 'spacing'],
  ['const card = "rounded-xl shadow-lg p-5"', 'radius', 'shadow', 'spacing'],
  ['<p style={{ padding: 13, backgroundColor: "#fff" }} />', 'spacing', 'raw-color'],
  ['<path fill="#3b82f6" />', 'raw-color'],
  ['const B = styled.button`color: red; padding: ${x}px;`', 'raw-color'],
]))

test('HTML and Vue are read too', () => broken('a.vue', [
  ['<div class="p-5" :class="{ \'shadow-lg\': on }" style="color: red"></div><style>a { gap: 5px }</style>', 'spacing', 'shadow', 'raw-color', 'spacing'],
]))

test('messages point to the token to use', () => {
  assert.match(lint('.a { color: #ffd000 }', 'a.css')[0].message, /Closest is var\(--color-accent\)/)
  assert.match(lint('.a { color: #3b82f6 }', 'a.css')[0].message, /pick by purpose: surface, ink, accent/)
  assert.match(lint('<p className="bg-[#111314]" />', 'a.tsx')[0].message, /Use bg-ink/)
  assert.match(lint('<p className="p-5" />', 'a.tsx')[0].message, /p-(4|6)/)
})

test('our own components pass their own check', () => {
  for (const id of ['swiss', 'pine']) {
    const own = createLinter(JSON.parse(readFileSync(new URL(`../tokens/${id}.json`, import.meta.url))))
    for (const f of ['components.css', 'sample.css', 'components.html', 'sample.html']) {
      const text = readFileSync(new URL(`../components/${f}`, import.meta.url), 'utf8').replace(/\{breakpoint\.md\}/g, '48rem')
      assert.deepEqual(own(text, f), [], `${id} ${f}`)
    }
  }
})
