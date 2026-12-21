import assert from 'node:assert/strict'
import { test } from 'node:test'
import { newToken, parseValue, patchJson, sampleText, toName, validate } from './system.mjs'

const json = `{
  "name": "Test",
  "tokens": {
    "color": {
      "$type": "color",
      "surface":   { "$value": "#FFFFFF", "$description": "Page" },
      "ink":       { "$value": "#111314", "$description": "Text" }
    },
    "text": { "$type": "typography" },
    "spacing": {
      "$type": "dimension",
      "4":  { "$value": "16px" },
      "6":  { "$value": "24px" }
    },
    "radius": { "$type": "dimension", "control": { "$value": "0px" } }
  },
  "contrast": [["ink", "surface"]],
  "rules": []
}
`
const system = JSON.parse(json)
const add = (group, name, use) => patchJson(json, [[`tokens/${group}/${name}`, newToken(system, group, name, use)]])

test('a value changes without touching the rest of the file', () => {
  assert.equal(patchJson(json, [['tokens/color/ink/$value', '#222222']]), json.replace('#111314', '#222222'))
})

test('a new token goes last in its group and lines up with its neighbor', () => {
  assert.equal(add('color', 'info', 'Notes'), json.replace('"Text" }\n', '"Text" },\n      "info":      { "$value": "#111314", "$description": "Notes" }\n'))
})

test('a new spacing step goes in order, at the expected size', () => {
  assert.equal(add('spacing', '5'), json.replace('"16px" },\n', '"16px" },\n      "5":  { "$value": "20px" },\n'))
  assert.equal(add('spacing', '1'), json.replace('"$type": "dimension",\n', '"$type": "dimension",\n      "1":  { "$value": "4px" },\n'))
  assert.equal(JSON.parse(add('spacing', '8')).tokens.spacing[8].$value, '32px')
})

test('a group written on one line stays on one line', () => {
  assert.match(add('radius', 'surface'), /"control": \{ "\$value": "0px" \}, "surface": \{ "\$value": "0px" \} \}/)
})

test('several changes and new tokens apply together', () => {
  const next = JSON.parse(patchJson(json, [['name', 'New "name"'], ['tokens/color/info', newToken(system, 'color', 'info')], ['tokens/color/warn', newToken(system, 'color', 'warn')], ['tokens/spacing/6/$value', '25px']]))
  assert.deepEqual(Object.keys(next.tokens.color), ['$type', 'surface', 'ink', 'info', 'warn'])
  assert.equal(next.name, 'New "name"')
  assert.equal(next.tokens.spacing[6].$value, '25px')
})

test('sample text is stored only once it is changed', () => {
  assert.equal(sampleText(system, 'text.title'), 'Bread leaves at 05:40')
  const once = patchJson(json, [['samples/text.title', 'Hello "you"']])
  assert.equal(once, json.replace('"rules": []\n', '"rules": [],\n  "samples": {\n    "text.title": "Hello \\"you\\""\n  }\n'))
  const twice = patchJson(once, [['samples/default', 'Hi'], ['samples/text.title', 'Bye']])
  assert.deepEqual(JSON.parse(twice).samples, { 'text.title': 'Bye', default: 'Hi' })
  assert.match(twice, /\n    "text.title": "Bye",\n    "default": "Hi"\n  }/)
  assert.equal(sampleText(JSON.parse(twice), 'weight.bold'), 'Hi')
  assert.equal(sampleText({ samples: { default: 'Hi', 'text.title': '' } }, 'text.title'), 'Hi')
  assert.equal(JSON.parse(patchJson('{ "samples": {} }', [['samples/default', 'Hi']])).samples.default, 'Hi')
})

test('text that looks like a value is still text', () => {
  assert.equal(parseValue('samples/default', 'Hello', '16px'), 'Hello')
  assert.equal(parseValue('tokens/color/ink/$description', 'Text', '#ffffff'), 'Text')
})

test('names are tidied, and clashes in Tailwind are reported', () => {
  assert.equal(toName('  Brand Blue! '), 'brand-blue')
  const clash = structuredClone(system)
  clash.tokens.text.ink = { $value: { fontSize: '16px', lineHeight: '24px', letterSpacing: '0em', fontWeight: 400, fontFamily: 'x' } }
  assert.match(validate(clash)[0].message, /would both be text-ink/)
})
