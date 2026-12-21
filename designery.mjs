#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { install } from './agent/install.mjs'
import { DIST, build, create, ids, read } from './core/build.mjs'
import { edit } from './editor/server.mjs'

const HELP = `designery edit [system]              edit in the browser, saves to tokens/
designery new <name> [from]          start a system from a copy of another one
designery build                      write dist/ for every system
designery init <system> [folder]     add a system to a project (default: this folder)

<system> is a name from tokens/ or a path to a .json file. Available: ${ids().join(', ')}`

const known = (id) => {
  if (!ids().includes(id)) throw new Error(`There is no system called ${id}. Available: ${ids().join(', ')}`)
  return id
}
const commands = {
  edit: (id) => edit(id && known(id)),
  build() {
    for (const id of ids()) {
      const problems = build(id)
      if (problems.length) {
        console.error(`${id}: not built\n${problems.map((p) => `  - ${p}`).join('\n')}`)
        process.exitCode = 1
      } else console.log(`${id}: ${join(DIST, id)}`)
    }
  },
  new(name, from = ids()[0]) {
    const id = create(name, from)
    console.log(`Created tokens/${id}.json. Next: designery edit ${id}`)
  },
  init(system, folder = '.') {
    if (!system) throw new Error(`Name a system: designery init <system> [folder]. Available: ${ids().join(', ')}`)
    const isFile = system.endsWith('.json')
    const json = isFile ? readFileSync(resolve(system), 'utf8') : read(known(system))
    const files = install(isFile ? basename(system, '.json') : system, json, folder)
    console.log(`Added to ${resolve(folder)}:\n${files.map((f) => `  ${f}`).join('\n')}\n\nCodex asks you to trust new hooks once: run /hooks in Codex.`)
  },
}
const [command, ...args] = process.argv.slice(2)
try {
  if (!commands[command]) console.log(HELP)
  else commands[command](...args)
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
}
