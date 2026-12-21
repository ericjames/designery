// Finds values that aren't in the design system. Pure: text in, findings out.
import { DIMENSION, HEX, cssVars, entries, luminance, resolve, varName } from '../core/system.mjs'

const NAMED_COLORS = new Set('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'.split(' '))
const RAW_COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)/gi
const LENGTH = /-?\d*\.?\d+(?:px|rem|em|pt|ch|ex|vw|vh|vmin|vmax)\b/gi
const PALETTE = /^(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}|white|black)$/
const COLOR_PROPS = /^(?:color|background(?:-color|-image)?|border(?:-.+)?|outline(?:-color)?|fill|stroke|caret-color|accent-color|text-decoration(?:-color)?|column-rule.*|(?:box|text)-shadow|stop-color)$/
const SPACE_PROPS = /^(?:padding|margin|gap|row-gap|column-gap|grid-gap|scroll-margin|scroll-padding)(?:-.+)?$/
const LINE_PROPS = /^(?:border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?|outline)(?:-width)?$/
const UNITLESS = /^(?:line-height|font-weight|opacity|z-index|order|flex.*|grid.*|zoom|scale|aspect-ratio|fill-opacity|stroke-.*)$/
const INHERIT = /^(?:inherit|initial|unset|revert)$/

/** Same length, same line breaks, so positions still point at the original file. */
const blank = (text, re) => text.replace(re, (m) => m.replace(/[^\n]/g, ' '))
const px = (v) => { const m = DIMENSION.exec(v); return m ? m[1] * (m[2] === 'px' ? 1 : 16) : NaN }

function toHex(color) {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])[0-9a-f]?$/i.exec(color)
  if (short) return `#${short.slice(1).map((c) => c + c).join('')}`
  if (/^#[0-9a-f]{8}$/i.test(color)) return color.slice(0, 7)
  const rgb = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(color)
  if (rgb) return `#${rgb.slice(1).map((n) => Math.min(255, +n).toString(16).padStart(2, '0')).join('')}`
  return HEX.test(color) ? color : { white: '#ffffff', black: '#000000' }[color.toLowerCase()]
}

/** Returns lint(text, fileName) -> [{ index, rule, message }] for one system. */
export function createLinter(system) {
  const vars = cssVars(system)
  const has = (group, name) => name in (system.tokens[group] ?? {}) && !name.startsWith('$')
  const groups = [...new Set([...Object.keys(system.tokens), 'color', 'text', 'font', 'weight', 'spacing', 'radius', 'line', 'container', 'breakpoint', 'shadow'])]
  const owned = new RegExp(`^--(?:${groups.map((g) => varName(g, '').slice(2, -1)).join('|')})-`)

  // ---------- Suggestions ----------
  const colors = entries(system, 'color').map(([name, t]) => ({ name, hex: resolve(system, t.$value) })).filter((c) => HEX.test(c.hex))
  const channels = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const distance = (a, b) => channels(a).reduce((sum, c, i) => sum + (c - channels(b)[i]) ** 2, 0) + (255 * (luminance(a) - luminance(b))) ** 2
  function color(raw, form = (n) => `var(--color-${n})`) {
    const hex = toHex(raw)
    if (!hex) return `Use a color token: ${colors.map((c) => c.name).join(', ')}`
    const exact = colors.filter((c) => c.hex.toLowerCase() === hex.toLowerCase())
    if (exact.length) return `Use ${exact.map((c) => form(c.name)).join(' or ')}`
    const best = colors.reduce((a, b) => (distance(b.hex, hex) < distance(a.hex, hex) ? b : a))
    // A far-off match would be misleading, such as green for blue.
    return distance(best.hex, hex) < 5000 ? `Closest is ${form(best.name)}` : `Nothing is close, so pick by purpose: ${colors.map((c) => c.name).join(', ')}`
  }
  const nearest = (list, value, form) => {
    const usable = list.filter((x) => !Number.isNaN(x.size))
    if (!usable.length) return 'The system has none of these'
    if (Number.isNaN(value)) return `Use one of: ${usable.map((x) => x.name).join(', ')}`
    const best = usable.reduce((a, b) => (Math.abs(b.size - value) < Math.abs(a.size - value) ? b : a))
    return `${best.size === value ? 'Use' : 'Closest is'} ${form(best.name)}`
  }
  const sizes = (group, pick = (v) => v) => entries(system, group).map(([name, t]) => ({ name, size: px(pick(resolve(system, t.$value))) }))
  const spacing = (v, form = (n) => `var(--spacing-${n})`) => nearest(sizes('spacing'), Math.abs(v), form)
  const radius = (v, form = (n) => `var(--radius-${n})`) => nearest(sizes('radius'), v, form)
  const type = (v, form = (n) => `var(--text-${n})`) => nearest(sizes('text', (t) => t.fontSize), v, form)
  const line = (v, form = (n) => `var(--line-${n})`) => nearest(sizes('line', (t) => t.width), v, form)
  const names = (group) => entries(system, group).map(([n]) => n).join(', ')

  // ---------- CSS declarations ----------
  function declaration(prop, rawValue, report) {
    const value = blank(rawValue, /!important|url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g)
    if (prop.startsWith('--') && owned.test(prop)) return report('locked-token', `${prop} belongs to the design system. Use the token as it is`)
    for (const [, v] of value.matchAll(/var\(\s*(--[\w-]+)/g)) if (owned.test(v) && !(v in vars)) report('unknown-token', `${v} isn’t in the system`)
    const raw = value.replace(/var\(\s*--[\w-]+\s*(?:,[^()]*)?\)/g, ' ').trim()
    if (prop !== 'content') for (const [c] of raw.matchAll(RAW_COLOR)) report('raw-color', `${c} isn’t in the system. ${color(c)}`)
    if (COLOR_PROPS.test(prop)) for (const [w] of raw.matchAll(/(?<![-\w#.])[a-z]+(?![-\w(])/gi)) if (NAMED_COLORS.has(w.toLowerCase())) report('raw-color', `${w} isn’t in the system. ${color(w)}`)

    const lengths = [...raw.matchAll(LENGTH)].map(([l]) => l).filter((l) => parseFloat(l) !== 0)
    const set = raw && !INHERIT.test(raw)
    if (SPACE_PROPS.test(prop)) for (const l of lengths) report('spacing', `${prop}: ${l} isn’t on the spacing scale. ${spacing(px(l))}`)
    else if (/^border-.*radius$/.test(prop)) { for (const l of lengths) report('radius', `${prop}: ${l} isn’t in the system. ${radius(px(l))}`); if (/[1-9]\d*%/.test(raw)) report('radius', `${prop}: ${raw} isn’t in the system. Use one of: ${names('radius')}`) }
    else if (prop === 'font-size' && set) report('type', `font-size: ${raw} isn’t a type style. ${type(px(raw))}`)
    else if (prop === 'font' && set) report('type', `font: ${raw} isn’t a type style. Use class ds-type-<name>: ${names('text')}`)
    else if (prop === 'font-weight' && set) report('type', `font-weight: ${raw} isn’t in the system. Use var(--font-weight-<name>): ${names('weight')}`)
    else if (prop === 'font-family' && set) report('type', `font-family: ${raw} isn’t in the system. Use var(--font-<name>): ${names('font')}`)
    else if (prop === 'line-height' && set && !/^[01]$/.test(raw)) report('type', `line-height: ${raw} isn’t in the system. Use var(--text-<name>--line-height)`)
    else if (prop === 'letter-spacing' && set && !/^(?:0|normal)$/.test(raw)) report('type', `letter-spacing: ${raw} isn’t in the system. Use var(--text-<name>--letter-spacing)`)
    else if (LINE_PROPS.test(prop)) { const w = lengths[0] ?? raw.match(/\b(?:thin|medium|thick)\b/)?.[0]; if (w) report('line', `${prop}: ${w} isn’t a line from the system. ${line(px(w))}`) }
    else if (/^(?:box|text)-shadow$/.test(prop) && set && raw !== 'none') report('shadow', `${prop} isn’t in the system. Use a line or a surface color instead`)
    else if (/^background(?:-image)?$/.test(prop) && /gradient\(/.test(raw)) report('gradient', 'Gradients aren’t in the system. Use a single color token')
    else if (/filter$/.test(prop) && /blur\(|drop-shadow\(/.test(raw)) report('shadow', `${prop}: blur and shadows aren’t in the system`)
  }

  // ---------- Tailwind classes ----------
  const STATIC = {
    bg: /^(?:fixed|local|scroll|clip-.+|origin-.+|cover|contain|auto|center|top.*|bottom.*|left.*|right.*|repeat.*|no-repeat|none|blend-.+|position-.+|size-.+)$/,
    text: /^(?:left|center|right|justify|start|end|wrap|nowrap|balance|pretty|ellipsis|clip)$/,
    border: /^(?:0|[trblxyse]-0|none|solid|dashed|dotted|double|hidden|collapse|separate|spacing.*)$/,
    fill: /^none$/,
    stroke: /^(?:none|\d+)$/,
  }
  /** `strict` is for text known to be a class list. Elsewhere only unmistakable classes are reported. */
  function className(full, strict, report) {
    const cls = full.replace(/^(?:[^:[\]]+(?:\[[^\]]*\])?:|\[[^\]]*\]:)+/, '').replace(/^!|!$/g, '')
    const bad = (rule, why) => report(rule, `${full}: ${why}`)
    const property = /^\[([\w-]+):(.+)\]$/.exec(cls)
    if (property) return declaration(property[1], property[2].replace(/_/g, ' '), (rule, why) => bad(rule, why))
    const [, prefix, rest] = /^-?([a-z]+(?:-(?:[xytrblse]|offset))?)(?:-(.+))?$/.exec(cls) ?? []
    if (!prefix) return
    const arbitrary = /^[[(](?:[a-z-]+:)?(.+)[\])]$/.exec(rest ?? '')?.[1]
    const token = arbitrary && /^(?:var\()?(--[\w-]+)\)?$/.exec(arbitrary)?.[1]
    if (token) { if (owned.test(token) && !(token in vars)) bad('unknown-token', `${token} isn’t in the system`); return }
    const base = prefix.replace(/-(?:[xytrblse]|offset)$/, '')

    if (/^bg-(?:gradient|linear|radial|conic)\b/.test(cls)) return bad('gradient', 'gradients aren’t in the system. Use a single color token')
    if (/^(?:bg|text|border|ring|fill|stroke|from|via|to|divide|outline|accent|caret|decoration|placeholder|shadow)$/.test(base) && rest) {
      const [name, alpha] = rest.split('/')
      if (arbitrary && RAW_COLOR.test(arbitrary)) { RAW_COLOR.lastIndex = 0; return bad('raw-color', `raw colors aren’t in the system. ${color(arbitrary, (n) => `${prefix}-${n}`)}`) }
      RAW_COLOR.lastIndex = 0
      if (has('color', name)) return alpha ? bad('raw-color', `see-through colors aren’t in the system. Use ${prefix}-${name}`) : undefined
      if (PALETTE.test(name)) return bad('raw-color', `not in the system, so it does nothing. Use ${prefix}- with: ${names('color')}`)
    }
    if (base === 'text' && rest && !has('text', rest)) {
      if (/^(?:xs|sm|base|lg|\d?xl)$/.test(rest)) return bad('type', `not in the system, so it does nothing. Use text- with: ${names('text')}`)
      if (arbitrary && /\d/.test(arbitrary)) return bad('type', `not a type style. ${type(px(arbitrary), (n) => `text-${n}`)}`)
    }
    if (base === 'font' && rest && !has('font', rest) && !has('weight', rest) && !/^(?:stretch|features).*/.test(rest) && (strict || arbitrary || /^(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black|serif|mono|sans)$/.test(rest))) return bad('type', `not in the system. Use font- with: ${names('weight')}, ${names('font')}`)
    if ((base === 'leading' || base === 'tracking') && rest && (strict || /\d|\[/.test(rest))) return bad('type', 'line height and letter spacing come with the type style. Remove it')
    if (/^(?:p|m|gap|space|scroll-m|scroll-p)[xytrblse]?$/.test(base) && rest) {
      if (arbitrary && /\d/.test(arbitrary) && !/%|^0$/.test(arbitrary)) return bad('spacing', `not on the spacing scale. ${spacing(px(arbitrary), (n) => `${prefix}-${n}`)}`)
      if (/^(?:\d*\.?\d+|px)$/.test(rest) && rest !== '0' && !has('spacing', rest)) return bad('spacing', `not on the spacing scale, so it does nothing. ${spacing(rest === 'px' ? 1 : rest * 4, (n) => `${prefix}-${n}`)}`)
    }
    if (/^(?:w|h|size|min-w|min-h|max-w|max-h|inset|top|right|bottom|left|basis)$/.test(cls.replace(/^-/, '').replace(/-[^-]*$/, '')) && rest) {
      const value = cls.slice(cls.lastIndexOf('-') + 1)
      if (/^\d*\.?\d+$/.test(value) && value !== '0' && !has('spacing', value)) return bad('spacing', `not on the spacing scale, so it does nothing. Use a spacing token, or an exact size such as ${cls.slice(0, cls.lastIndexOf('-'))}-[${value * 4}px]`)
      if (/^(?:\d?xs|sm|md|lg|\d?xl|prose)$/.test(value) && !has('container', value)) return bad('layout', `not in the system, so it does nothing. Use a container: ${names('container')}`)
    }
    if (base === 'rounded') {
      const corner = (rest ?? '').replace(/^(?:[trblse]{1,2})(?:-|$)/, '')
      if (!(corner === 'none' || has('radius', corner)) && (strict || rest)) return bad('radius', `not in the system. Use rounded- with: ${names('radius')}`)
    }
    if (/^(?:shadow|blur|drop|backdrop|inset)$/.test(base) && /^(?:inset-shadow|shadow|blur|drop-shadow|backdrop-blur)(?:-|$)/.test(cls) && !/-none$/.test(cls) && !has('shadow', rest ?? '') && (strict || rest)) return bad('shadow', 'shadows and blur aren’t in the system. Use a line or a surface color instead')
    if (/^(?:border|divide)$/.test(base) && strict && (!rest || /^(?:[trblxyse]|\d+|\[.*\d.*\])$/.test(rest)) && rest !== '0') return bad('line', `use a line from the system: line-<name>, line-t-<name>, line-b-<name>, with ${names('line')}`)
    if (strict && STATIC[base] && rest && !arbitrary && !STATIC[base].test(cls.slice(base.length + 1)) && !/^(?:transparent|current|inherit)$/.test(rest) && !(base === 'text' && has('text', rest))) return bad('unknown-token', `${rest} isn’t in the system, so it does nothing. Colors: ${names('color')}`)
  }

  // ---------- Files ----------
  return function lint(text, file) {
    const found = new Map()
    const reportAt = (index) => (rule, message) => found.set(`${index}${message}`, { index, rule, message })

    const css = (source, offset) => {
      const code = blank(blank(source, /\/\*[\s\S]*?\*\//g), /url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g)
      for (const m of code.matchAll(/(?<=^|[;{}\s])([$@]?[\w-]+)(\s*:\s*)([^;{}]+?)\s*(?=[;}])/g)) declaration(m[1].toLowerCase().replace(/^--.*/, () => m[1]), m[3], reportAt(offset + m.index))
      for (const m of code.matchAll(/@apply\s+([^;}]+)/g)) words(m[1], offset + m.index + m[0].length - m[1].length, true)
      for (const m of code.matchAll(/@media[^{;]*/g)) {
        for (const l of m[0].matchAll(LENGTH)) if (/width/.test(m[0]) && !sizes('breakpoint').some((b) => Math.abs(b.size - px(l[0])) <= 1)) reportAt(offset + m.index)('layout', `@media ${l[0]} isn’t a breakpoint in the system. ${nearest(sizes('breakpoint'), px(l[0]), (n) => resolve(system, system.tokens.breakpoint[n].$value))}`)
      }
    }
    const words = (source, offset, strict) => {
      for (const m of source.matchAll(/[^\s"'`{}<>,]+/g)) className(m[0], strict, reportAt(offset + m.index))
    }
    /** The quoted parts of a JS expression, including those nested in template literals. */
    const strings = (source, offset) => {
      for (const m of source.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`((?:[^`$]|\$(?!\{)|\$\{(?:[^{}`]|`[^`]*`)*\})*)`/g)) {
        if (m[3] === undefined) { words(m[1] ?? m[2], offset + m.index + 1, true); continue }
        words(blank(m[3], /\$\{[^}]*\}/g), offset + m.index + 1, true)
        for (const inner of m[3].matchAll(/\$\{([^}]*)\}/g)) strings(inner[1], offset + m.index + 1 + inner.index + 2)
      }
    }
    const balanced = (source, from, open, close) => {
      let depth = 0
      for (let i = from; i < source.length; i++) {
        if (source[i] === open) depth++
        else if (source[i] === close && --depth === 0) return i
      }
      return source.length
    }

    if (/\.(?:css|scss|less|pcss)$/.test(file)) css(text, 0)
    else {
      const code = blank(blank(blank(text, /<!--[\s\S]*?-->/g), /\/\*[\s\S]*?\*\//g), /^[ \t]*\/\/.*$/gm)
      for (const m of code.matchAll(/(<style\b[^>]*>)([\s\S]*?)<\/style>/g)) css(m[2], m.index + m[1].length)
      for (const m of code.matchAll(/\b(?:styled\b[\w.()'"-]*|css|createGlobalStyle|keyframes)`([^`]*)`/g)) css(`${blank(m[1], /\$\{[^}]*\}/g)};`.replace(/;;$/, ';'), m.index + m[0].length - m[1].length - 1)
      for (const m of code.matchAll(/\bstyle\s*=\s*(["'])([^"']*)\1/g)) css(`${m[2]};`, m.index + m[0].length - m[2].length - 1)
      for (const m of code.matchAll(/\bstyle\s*=\s*\{\s*\{/g)) {
        const from = m.index + m[0].length - 1
        for (const p of code.slice(from, balanced(code, from, '{', '}')).matchAll(/['"]?([\w-]+)['"]?\s*:\s*(?:"([^"]*)"|'([^']*)'|`([^`$]*)`|(-?\d*\.?\d+)(?=\s*[,}\n]|$))/g)) {
          const prop = p[1].startsWith('--') ? p[1] : p[1].replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
          declaration(prop, p[5] !== undefined ? p[5] + (UNITLESS.test(prop) ? '' : 'px') : p[2] ?? p[3] ?? p[4], reportAt(from + p.index))
        }
      }
      for (const m of code.matchAll(/\bclass(?:Name)?\s*=\s*(["'`{])/g)) {
        const from = m.index + m[0].length
        if (m[1] === '{') strings(code.slice(from, balanced(code, from - 1, '{', '}')), from)
        else words(code.slice(from, code.indexOf(m[1], from)), from, true)
      }
      for (const m of code.matchAll(/\b(?:cn|clsx|cx|cva|tv|twMerge|twJoin|classNames|classnames)\(/g)) {
        const from = m.index + m[0].length
        strings(code.slice(from, balanced(code, from - 1, '(', ')')), from)
      }
      // Class lists kept in plain strings, and colors passed as props or chart config.
      for (const m of code.matchAll(/(?<=["'`\s])[a-z][^\s"'`<>{}]*-[^\s"'`<>{}]+(?=["'`\s])/g)) className(m[0], false, reportAt(m.index))
      for (const m of code.matchAll(/(?<!\b(?:href|to|src|content)\s*=\s*)(["'`])(#(?:[0-9a-f]{6}|[0-9a-f]{8}|[0-9a-f]{3,4})|(?:rgb|hsl|oklch)a?\([^)"'`]*\))\1/gi)) if (![...found.values()].some((f) => f.message.startsWith(m[2]) && Math.abs(f.index - m.index) < 60)) reportAt(m.index)('raw-color', `${m[2]} isn’t in the system. ${color(m[2])}`)
    }
    return [...found.values()].sort((a, b) => a.index - b.index)
  }
}
