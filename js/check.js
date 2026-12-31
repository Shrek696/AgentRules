// Flag a small set of common instruction problems using local patterns and line numbers.
import { maskSecrets } from './privacy.js'
import { lineCount } from './generate.js'

const weak = [
  [/\b(?:clean|good|quality|great|readable|maintainable|better|nice|elegant|high quality) code\b|\b(?:best practices|code quality|keep it clean|be consistent|write well)\b/, 'Match the naming and indentation of the file you edit.'],
  [/\b(?:be careful|be safe|keep (?:it|things) secure|security best practices|be secure)\b/, 'Ask before deleting files or publishing changes.'],
  [/\b(?:test (?:well|thoroughly|everything)|make sure (?:it|everything) works|avoid bugs|check everything|don t break anything)\b/, 'Run the documented test command and list failed or skipped checks.'],
  [/\b(?:optimize performance|make it fast|be efficient|keep it fast)\b/, 'Measure the same operation before and after the change and report both times.'],
  [/\b(?:keep it simple|do your best|be helpful|be concise|as needed|when possible|if necessary)\b/, 'List the changed files and give one sentence explaining each change.']
]

const actions = [
  [/\b(?:tests?|testing|test suite)\b/, 'running tests'],
  [/\b(?:commit|commits|committing)\b/, 'committing'],
  [/\b(?:delete|remove|deleting|removing)\b.*\bfiles?\b/, 'deleting files'],
  [/\b(?:install|add|installing|adding)\b.*\b(?:packages?|dependencies|dependency)\b/, 'installing packages'],
  [/\b(?:publish|deploy|publishing|deploying)\b/, 'publishing'],
  [/\b(?:typescript|javascript|python|semicolons?|tabs|spaces|comments?)\b/, null]
]

const testCommand = /\b(?:(?:npm|yarn|pnpm|bun)\s+(?:run(?:-script)?\s+)?(?:[\w-]+:)?test[\w:-]*|(?:node|deno)\s+(?:--test|test)|(?:go|cargo|dotnet|make|mvn|gradlew?|composer|swift|mix|flutter|rails)\s+(?:run-script\s+)?test|python(?:3)?\s+(?:-m\s+unittest|manage\.py\s+test)|pytest|phpunit|jest|vitest|mocha|rspec|playwright test|ctest)\b/i

function position(text) {
  if (/\b(?:ask|asking|approval|permission|confirm)\b/.test(text)) {
    if (/\b(?:never|do not|don t)\b.*\bwithout\b/.test(text)) return 'ask'
    return /\b(?:without asking|without (?:approval|permission)|never ask|don t ask|do not ask|no approval)\b/.test(text) ? 'automatic' : 'ask'
  }
  if (/\b(?:never|do not|don t) skip\b/.test(text)) return 'require'
  if (/\b(?:never|don t|do not|avoid|must not|skip|forbidden|no)\b/.test(text)) return 'forbid'
  if (/^(?:please |you |the agent )?(?:always|must|run|use|add|commit|publish|deploy|delete|remove|install|write|include|prefer)\b/.test(text)) return 'require'
}

export function checkFile(source) {
  const clean = maskSecrets(source)
  const result = {lines:lineCount(clean), vague:[], repeated:[], contradictions:[], secrets:[], missingTest:true}
  const seen = new Map(), policies = new Map()
  const limit = 100
  const add = (kind, line, suggestion) => {
    if (result[kind].length < limit) result[kind].push({line, suggestion})
  }
  for (const [index, raw] of clean.split(/\r\n?|\n/).entries()) {
    const line = index + 1
    if (raw.includes('[REDACTED]')) {
      add('secrets', line, 'Remove the value. Refer to the environment variable by name only.')
      continue
    }
    if (/^\s*#/.test(raw)) continue
    const text = raw.toLowerCase().replace(/^\s*\d+[.)]/, '').replace(/[^\p{L}\p{N}+#/]+/gu, ' ').trim()
    if (!text) continue
    if (testCommand.test(raw) && position(text) !== 'forbid') result.missingTest = false
    if (seen.has(text)) {
      add('repeated', line, 'Keep the copy on line ' + seen.get(text) + ' and remove this repeat.')
      continue
    }
    seen.set(text, line)
    const vague = weak.find(([pattern]) => pattern.test(text))
    if (vague) add('vague', line, vague[1])
    const mode = position(text)
    if (!mode) continue
    for (const [pattern, name] of actions) {
      const match = text.slice(0, 2048).match(pattern)
      if (!match) continue
      const topic = name || match[0]
      const opposite = {ask:'automatic',automatic:'ask',forbid:'require',require:'forbid'}[mode]
      const other = policies.get(topic + opposite)
      if (other) {
        add('contradictions', line, 'Compare with line ' + other + '. Keep one instruction about ' + topic + ' and spell out any exceptions.')
      }
      policies.set(topic + mode, line)
    }
  }
  return result
}
