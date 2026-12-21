// Puts a design system into a project. Safe to run again: it replaces its own parts and leaves the rest alone.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { compile, write } from '../core/build.mjs'
import { END, START } from './instructions.mjs'

const CLAUDE = 'node "$CLAUDE_PROJECT_DIR/designery/check.mjs" --hook'
const CODEX = 'node "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/designery/check.mjs" --hook'

/** Replaces our marked section, or adds it at the end. */
function withSection(text, section) {
  const [from, to] = [text.indexOf(START), text.indexOf(END)]
  if (from >= 0 && to > from) return text.slice(0, from) + section.trim() + text.slice(to + END.length)
  return `${text.trimEnd()}${text.trim() ? '\n\n' : ''}${section}`
}

/** Adds our hooks next to any that are already there. */
function withHooks(text, command) {
  const settings = JSON.parse(text || '{}')
  settings.hooks ??= {}
  for (const [event, matcher] of [['PreToolUse', 'Edit|Write'], ['PostToolUse', 'Edit|Write'], ['Stop']]) {
    const others = (settings.hooks[event] ?? []).filter((g) => !g.hooks?.some((h) => h.command?.includes('designery/check.mjs')))
    settings.hooks[event] = [...others, { ...(matcher && { matcher }), hooks: [{ type: 'command', command }] }]
  }
  return `${JSON.stringify(settings, null, 2)}\n`
}

export function install(id, json, target) {
  const dir = resolve(target)
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`${dir} isn’t a folder`)
  if (existsSync(join(dir, 'designery')) && !existsSync(join(dir, 'designery/system.json'))) throw new Error(`${join(dir, 'designery')} already exists and wasn’t made by Designery`)
  const { problems, files } = compile(id, json, { alone: true })
  if (problems.length) throw new Error(problems.join('\n'))

  const current = (file) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), 'utf8') : '')
  const hooks = (file, command) => {
    try { return withHooks(current(file), command) } catch (err) { throw new Error(`${file} isn’t valid JSON, so nothing was changed: ${err.message}`) }
  }
  const { 'AGENTS.md': section, 'SKILL.md': skill, ...kit } = files
  const output = {
    ...Object.fromEntries(Object.entries(kit).map(([f, text]) => [`designery/${f}`, text])),
    'AGENTS.md': withSection(current('AGENTS.md'), section),
    '.agents/skills/design-system/SKILL.md': skill,
    '.claude/skills/design-system/SKILL.md': skill,
    '.claude/settings.json': hooks('.claude/settings.json', CLAUDE),
    '.codex/hooks.json': hooks('.codex/hooks.json', CODEX),
  }
  // Claude reads CLAUDE.md when there is one. An existing file that doesn't import AGENTS.md gets its own copy.
  const claude = current('CLAUDE.md')
  if (!claude) output['CLAUDE.md'] = '@AGENTS.md\n'
  else if (!/^@(?:\.\/)?AGENTS\.md\s*$/m.test(claude) && claude !== current('AGENTS.md')) output['CLAUDE.md'] = withSection(claude, section)
  write(dir, output)
  return Object.keys(output)
}
