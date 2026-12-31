// Select applicable rules and assemble the shared Markdown from confirmed answers.
import { maskSecrets } from './privacy.js'

export const fields = ['summary','stack','folders','install','start','test','build','language','protected']
export const defaults = () => ({
  ask: ['deleting', 'publishing', 'irreversible'], tools: ['agents'], disabled: []
})

export function cleanAnswers(input) {
  const clean = {}
  for (const key of fields) {
    const value = maskSecrets(input[key]).replace(/[\r\n\u2028\u2029]+/g, ' ').trim()
    clean[key] = value.includes('[REDACTED]') || value.length > 400 ? '' : value
  }
  for (const key of ['experience','detail']) clean[key] = typeof input[key] === 'string' ? input[key] : ''
  for (const key of ['ask','tools','disabled']) clean[key] = Array.isArray(input[key])
    ? input[key].filter(id => typeof id === 'string' && /^[a-zA-Z]+$/.test(id)) : defaults()[key]
  return clean
}

export function selectRules(input, rules) {
  const a = cleanAnswers(input)
  return rules.filter(({conditions}) => Object.entries(conditions).every(([name, value]) => {
    if (name === 'field') return Boolean(a[value])
    if (name === 'absent') return !a[value]
    if (name === 'ask') return a.ask.includes(value)
    if (name === 'stack') return a.stack.toLowerCase().split(/[\s,;/]+/).includes(value.toLowerCase())
    return a[name] === value
  })).map(rule => ({
    ...rule,
    text: rule.text.replace(/\{(\w+)\}/g, (_, field) => a[field]),
    enabled: !a.disabled.includes(rule.id)
  }))
}

export function generate(input, rules, formats) {
  const sections = new Map()
  for (const {text, category, enabled} of selectRules(input, rules)) {
    if (!enabled) continue
    if (!sections.has(category)) sections.set(category, [])
    sections.get(category).push('- ' + text)
  }
  const lines = ['# Project instructions']
  for (const [heading, content] of sections) lines.push('', '## ' + heading, ...content)
  const main = sections.size ? maskSecrets(lines.join('\n') + '\n') : ''
  if (lines.length >= 100) throw new RangeError('Turn off some rules to keep the file below 100 lines.')
  const files = { 'AGENTS.md': main }
  for (const format of formats) {
    if (format.content && input.tools?.includes(format.id)) files[format.path] = format.content
  }
  return files
}

export function fileTree(files) {
  const root = new Map()
  for (const path of Object.keys(files)) {
    let node = root
    for (const piece of path.split('/')) {
      if (!node.has(piece)) node.set(piece, new Map())
      node = node.get(piece)
    }
  }
  const lines = ['Your project/']
  function draw(node, prefix) {
    let left = node.size
    for (const [part, children] of node) {
      left--
      lines.push(prefix + (left ? '├── ' : '└── ') + part + (children.size ? '/' : ''))
      draw(children, prefix + (left ? '│   ' : '    '))
    }
  }
  draw(root, '')
  return lines.join('\n')
}

export function lineCount(text) {
  return text ? text.replace(/\r?\n$/, '').split(/\r\n?|\n/).length : 0
}
