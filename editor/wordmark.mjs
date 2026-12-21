// The Designery wordmark. One skeleton, drawn with a system's own tokens.
import { DIMENSION, entries, resolve } from '../core/system.mjs'

// Center lines on a grid: the x-height is 4 units, the baseline is y = 0. A third value of 1 keeps that corner sharp.
const LETTERS = {
  d: [[3, -6.2], [3, 0], [0, 0], [0, -4], [3, -4]],
  e: [[0, -2], [3, -2, 1], [3, -4], [0, -4], [0, 0], [3, 0]],
  s: [[3, -4], [0, -4], [0, -2], [3, -2], [3, 0], [0, 0]],
  i: [[0, -4], [0, 0]],
  g: [[3, 0], [0, 0], [0, -4], [3, -4], [3, 2.2], [0, 2.2]],
  n: [[0, 0], [0, -4], [3, -4], [3, 0]],
  r: [[0, 0], [0, -4], [2, -4]],
  y: [[0, -4], [0, 0], [3, 0]],
}
const GAP = 1.8 // between center lines, the same for every system so the letters line up

/** A line through the points, with each corner rounded as far as its neighbors allow. */
function path(points, radius) {
  const length = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
  const toward = (a, b, d) => a.slice(0, 2).map((v, i) => +(v + ((b[i] - v) * d) / length(a, b)).toFixed(3))
  return points.map((p, i) => {
    const [before, after] = [points[i - 1], points[i + 1]]
    if (!before) return `M${p[0]} ${p[1]}`
    const room = (q, end) => length(p, q) / (end || q[2] ? 1 : 2)
    const r = after && !p[2] ? Math.min(radius, room(before, i === 1), room(after, i === points.length - 2)) : 0
    if (!r) return `L${p[0]} ${p[1]}`
    const turn = (p[0] - before[0]) * (after[1] - p[1]) - (p[1] - before[1]) * (after[0] - p[0])
    return `L${toward(p, before, r).join(' ')}A${r} ${r} 0 0 ${turn > 0 ? 1 : 0} ${toward(p, after, r).join(' ')}`
  }).join('')
}

/** `stroke` and `radius` are in grid units. The drawing uses the current text color. */
export function wordmark({ stroke, radius }, label = '') {
  let x = 0
  const letters = [...'designery'].map((letter) => {
    const at = x
    const points = LETTERS[letter]
    x += Math.max(...points.map((p) => p[0])) + GAP
    const extra = letter === 'i' ? 'M0 -6.2V-6.199' : letter === 'y' ? path([[3, -4], [3, 2.2], [0, 2.2]], radius) : ''
    return `<path transform="translate(${+at.toFixed(2)})" d="${path(points, radius)}${extra}"/>`
  }).join('')
  const edge = 0.65 // room for the heaviest stroke
  const box = [-edge, -6.2 - edge, x - GAP + edge * 2, 8.4 + edge * 2].map((n) => +n.toFixed(2)).join(' ')
  return `<svg viewBox="${box}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'} fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="${radius ? 'round' : 'square'}" stroke-linejoin="${radius ? 'round' : 'miter'}">${letters}</svg>`
}

/** Stroke from the heaviest line in the system, corners from its largest radius. */
export function wordmarkStyle(system) {
  const largest = (group, pick = (v) => v) => Math.max(0, ...entries(system, group).map(([, t]) => parseFloat(DIMENSION.exec(pick(resolve(system, t.$value)))?.[1] ?? 0)))
  return {
    stroke: +Math.min(1.2, 0.2 + largest('line', (v) => v.width) / 8).toFixed(3),
    radius: +Math.min(1.5, largest('radius') / 12).toFixed(3),
  }
}
