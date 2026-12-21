// Writes what agents read: a short section for AGENTS.md or CLAUDE.md, and a detailed skill.
import { entries, resolve, showValue } from '../core/system.mjs'

export const START = '<!-- designery:start -->'
export const END = '<!-- designery:end -->'
const names = (system, group) => entries(system, group).map(([n]) => n).join(', ')

/** Always in the agent's context, so it stays short. */
export function agentsSection(system) {
  return `${START}
## Design system: ${system.name}

All UI in this project uses the ${system.name} design system. ${system.description}

- Use only the tokens below. If a value isn't listed, pick the closest token. Don't invent one.
- Colors: ${names(system, 'color')}
- Type styles: ${names(system, 'text')}
- Lines: ${names(system, 'line')}
- Spacing: ${names(system, 'spacing')}
- Radius: ${names(system, 'radius')}
${system.rules.map((r) => `- ${r.rule}`).join('\n')}

Before building or changing UI, read the \`design-system\` skill. It has the values, component markup and setup.
After changing UI, run \`node designery/check.mjs\` and fix everything it reports.
Never edit files in \`designery/\`. They are generated. Use a \`designery-ignore: reason\` comment only when the user asks for an exception.
${END}
`
}

/** Loaded only when the agent works on UI, so it can hold the details. */
export function skill(system, componentsHtml) {
  const table = (head, rows) => `| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`
  const note = (t) => t.$description ?? ''
  const simple = (group, cls, cssName = group) => table(['CSS', 'Tailwind', 'Value', 'Use'], entries(system, group).map(([n, t]) => [`\`var(--${cssName}-${n})\``, cls(n), showValue(resolve(system, t.$value)), note(t)]))
  const components = componentsHtml.split('<!-- @component ').slice(1).map((part) => {
    const [, name, use, html] = /^(.+?) \| (.+?) -->\n([\s\S]*)$/.exec(part)
    return `### ${name}\n\n${use}\n\n\`\`\`html\n${html.trim()}\n\`\`\``
  }).join('\n\n')
  return `---
name: design-system
description: The ${system.name.replace(/[^\w .-]/g, '')} design system for this project, with its tokens, components and rules. Use it whenever you create, change or review any UI, page, component, style, color, font, spacing or layout.
---

# ${system.name}

${system.description}

## Setup

- **Tailwind v4:** in the main stylesheet, put \`@import "<path>/designery/tailwind.css";\` right after \`@import "tailwindcss";\`. It removes Tailwind's defaults, so classes such as \`text-blue-500\`, \`p-5\` and \`rounded-xl\` do nothing.
- **Anything else:** load \`designery/theme.css\` once.
- Put \`class="ds"\` on \`<body>\`. It sets the font, text color and background.
- Open \`designery/preview.html\` to see everything rendered.

## Rules

${system.rules.map((r) => `- **${r.id}:** ${r.rule}`).join('\n')}

## Type

In CSS or plain HTML, use the class \`ds-type-<name>\`. In Tailwind, use \`text-<name>\`, which sets size, line height, weight and spacing together.

${table(['Name', 'Size / line', 'Weight', 'Use'], entries(system, 'text').map(([n, t]) => [`\`${n}\``, `${t.$value.fontSize} / ${t.$value.lineHeight}`, showValue(resolve(system, t.$value.fontWeight)), note(t)]))}

Weights: ${entries(system, 'weight').map(([n]) => `\`var(--font-weight-${n})\` or \`font-${n}\``).join(', ')}

## Lines

A line is a whole border: \`border-top: var(--line-hair)\`. In Tailwind, \`line-t-hair\` (sides: t, r, b, l, or none for all four).

${table(['Name', 'Line', 'Use'], entries(system, 'line').map(([n, t]) => [`\`${n}\``, `${t.$value.width} ${t.$value.style}`, note(t)]))}

## Color

${simple('color', (n) => `\`bg-${n}\` \`text-${n}\``)}

Readable text pairs: ${system.contrast.map(([a, b]) => `${a} on ${b}`).join(', ')}. Don't put text on any other combination.

## Spacing

${simple('spacing', (n) => `\`p-${n}\` \`m-${n}\` \`gap-${n}\``)}

## Radius

${simple('radius', (n) => `\`rounded-${n}\``)}

## Layout

${simple('container', (n) => `\`max-w-${n}\``)}

Breakpoints: ${entries(system, 'breakpoint').map(([n, t]) => `\`${n}:\` from ${showValue(resolve(system, t.$value))}`).join(', ')}

## Components

Use this markup before writing your own. The classes come from the stylesheet you imported.

${components}

## Check

\`\`\`
node designery/check.mjs
\`\`\`

Each problem names the token to use instead. Fix the code. Don't edit anything in \`designery/\`.
`
}
