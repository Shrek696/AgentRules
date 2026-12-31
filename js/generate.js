// Select applicable rules and assemble the shared Markdown from confirmed answers.
import { maskSecrets } from './privacy.js'

export const fields = ['summary','stack','folders','install','start','test','build','language','protected']
export const defaults = () => ({
  ask: ['deleting', 'publishing', 'irreversible'], tools: ['agents'], disabled: []
})

export function cleanAnswers(input) {
  const clean = {}
  for (const key of fields) {
    const value = maskSecrets(String(input[key] ?? '')).replace(/[\s\u0000-\u001f]+/g, ' ').trim()
    clean[key] = value.includes('[REDACTED]') ? '' : value.slice(0, 400)
  }
  for (const key of ['experience','detail']) clean[key] = input[key]
  for (const key of ['ask','tools','disabled']) clean[key] = Array.isArray(input[key]) ? input[key] : defaults()[key]
  return clean
}

export function selectRules(input, rules) {
  const a = cleanAnswers(input)
  return rules.filter(({conditions}) => Object.entries(conditions).every(([name, value]) => {
    if (name === 'field') return Boolean(a[value])
    if (name === 'absent') return !a[value]
    if (name === 'ask') return a.ask.includes(value)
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
  return { [formats[0].path]: main }
}

export function lineCount(text) {
  return text ? text.replace(/\r?\n$/, '').split(/\r\n?|\n/).length : 0
}
