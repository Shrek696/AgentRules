// Inspect project names and a short list of manifests locally, keeping existing rules separate for comparison.
import { maskSecrets } from './privacy.js'

const ruleFiles = new Map([
  ['AGENTS.md', 'agents'], ['CLAUDE.md', 'claude'], ['GEMINI.md', 'gemini'],
  ['.github/copilot-instructions.md', 'copilot'], ['.cursor/rules/project.mdc', 'cursor']
])
const manifests = new Set(['package.json', 'requirements.txt', 'pyproject.toml', 'Cargo.toml', 'composer.json'])
const ignored = /^(?:node_modules|vendor|dist|build|target|bin|obj|venv|__pycache__|coverage)$/i
const sensitive = /(?:^|[._ -])(?:env|secrets?|credentials?|private[ _-]?key|passwords?|tokens?)(?:$|[._ -])/i
const languages = new Map(Object.entries({
  js:'JavaScript', mjs:'JavaScript', cjs:'JavaScript', jsx:'JavaScript', ts:'TypeScript', tsx:'TypeScript',
  html:'HTML', css:'CSS', py:'Python', php:'PHP', rs:'Rust', cs:'C#', java:'Java', rb:'Ruby', go:'Go',
  swift:'Swift', kt:'Kotlin', cpp:'C++', c:'C', vue:'Vue', svelte:'Svelte'
}))
const managers = new Map([
  ['package-lock.json','npm'], ['npm-shrinkwrap.json','npm'], ['pnpm-lock.yaml','pnpm'],
  ['yarn.lock','yarn'], ['bun.lock','bun'], ['bun.lockb','bun']
])

function safeText(value) {
  if (typeof value !== 'string' || value.length > 400 || /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]|(?:^|\s)@\S/.test(value)) return ''
  return maskSecrets(value).includes('[REDACTED]') ? '' : value.trim()
}

function scriptCommands(data, locks, composer) {
  const scripts = data.scripts
  const commands = {}
  if (!scripts || typeof scripts !== 'object') return commands
  const declared = typeof data.packageManager === 'string' && data.packageManager.match(/^(npm|pnpm|yarn|bun)(?:@|$)/)
  const manager = data.packageManager ? declared?.[1] : locks.size === 1 && [...locks][0]
  if (!composer && !manager) return commands
  for (const [field, script] of [['start','start'], ['start','dev'], ['build','build'], ['test','test'], ['install','install']]) {
    const body = scripts[script]
    const steps = composer && Array.isArray(body) ? body : [body]
    if (commands[field] || !steps.length || !steps.every(step => safeText(step) && !/no test specified/i.test(step))) continue
    if (composer) commands[field] = 'composer run-script ' + script
    else if (manager === 'npm' && ['test','start'].includes(script)) commands[field] = 'npm ' + script
    else commands[field] = manager + ' run ' + script
  }
  return commands
}

function pythonPackages(text, toml, stack) {
  const packages = new Map([['django','Django'], ['fastapi','FastAPI'], ['flask','Flask']])
  let section = '', list = false
  for (let line of text.split(/\r?\n/)) {
    line = line.split('#', 1)[0].trim()
    if (toml && line.startsWith('[')) {
      section = line
      list = false
      continue
    }
    if (toml && section === '[project]') {
      if (/^dependencies\s*=\s*\[/.test(line)) list = true
      if (list) {
        for (const match of line.matchAll(/["'](django|flask|fastapi)(?=["'\s[<>=!~])/gi)) stack.add(packages.get(match[1].toLowerCase()))
        if (/\]\s*$/.test(line)) list = false
      }
    } else if (!toml || section === '[tool.poetry.dependencies]') {
      const name = line.match(/^[\w.-]+/)?.[0].toLowerCase()
      if (packages.has(name)) stack.add(packages.get(name))
    }
  }
}

function parseManifest(path, source, stack, answers, locks) {
  if (path === 'package.json' || path === 'composer.json') {
    const data = JSON.parse(source)
    if (!data || Array.isArray(data) || typeof data !== 'object') throw new Error()
    const composer = path === 'composer.json'
    if (!answers.summary) answers.summary = safeText(data.description) || safeText(data.name)
    const known = composer ? {'laravel/framework':'Laravel', 'symfony/framework-bundle':'Symfony'} :
      {react:'React', next:'Next.js', vue:'Vue', '@angular/core':'Angular', svelte:'Svelte', express:'Express', typescript:'TypeScript'}
    const groups = composer ? [data.require, data['require-dev']] : [data.dependencies, data.devDependencies]
    for (const [key, label] of Object.entries(known)) {
      if (groups.some(group => typeof group?.[key] === 'string')) stack.add(label)
    }
    for (const [field, command] of Object.entries(scriptCommands(data, locks, composer))) answers[field] ??= command
  } else if (path === 'requirements.txt' || path === 'pyproject.toml') {
    pythonPackages(source, path === 'pyproject.toml', stack)
  } else if (path === 'Cargo.toml') {
    let dependencies = false
    for (const line of source.split(/\r?\n/)) {
      if (line.trimStart().startsWith('[')) dependencies = /^\s*\[dependencies\]/.test(line)
      if (dependencies && /^\s*axum\s*=/.test(line)) stack.add('Axum')
      if (dependencies && /^\s*actix-web\s*=/.test(line)) stack.add('Actix Web')
    }
  } else if (/^\s*(?:<\?xml[^>]*>\s*)?<Project\s+Sdk\s*=\s*['"]Microsoft\.NET\.Sdk\.Web['"]/i.test(source)) {
    stack.add('ASP.NET Core')
  }
}

export async function detectProject(files) {
  const answers = {}, existing = {}, warnings = new Set()
  const stack = new Set(), folders = new Set(), tools = new Set(['agents']), locks = new Set()
  const candidates = new Map()
  const report = () => ({ answers, existing, warnings: [...warnings] })
  if (!files?.length) {
    warnings.add('This folder looks empty. Choose a folder with project files or answer the questions instead.')
    return report()
  }
  const canonical = new Map([...ruleFiles.keys()].map(path => [path.toLowerCase(), path]))
  let projects = 0
  for (const file of files) {
    const parts = (file.webkitRelativePath || file.name).split('/')
    if (parts.some(piece => !piece || piece === '..' || piece === '.' || /[\\:\0]/.test(piece))) continue
    const root = file.webkitRelativePath && parts.length > 1 ? parts.shift() : ''
    const name = parts.at(-1), path = parts.join('/')
    if (file.name !== name) continue
    const skipRoot = sensitive.test(root)
    const rule = canonical.get(path.toLowerCase())
    if (rule) {
      tools.add(ruleFiles.get(rule))
      candidates.set(rule, skipRoot || candidates.has(rule) ? null : file)
      continue
    }
    if (skipRoot || parts.some(piece => sensitive.test(piece))) continue
    if (/^\.cursor\/rules\/.+\.mdc$/i.test(path)) tools.add('cursor')
    if (parts.some(piece => piece.startsWith('.')) || parts.slice(0,-1).some(piece => ignored.test(piece))) continue
    if (parts.length > 1 && folders.size < 8 && safeText(parts[0]) && parts[0].length <= 45) folders.add(parts[0] + '/')
    const language = languages.get(name.match(/\.([a-z]+)$/i)?.[1].toLowerCase())
    if (language) stack.add(language)
    if (parts.length === 1 && managers.has(name)) locks.add(managers.get(name))
    if (/^.+\.csproj$/i.test(name)) {
      stack.add('C#')
      if (++projects <= 8) candidates.set(path, file)
    } else if (manifests.has(name)) {
      if (name === 'Cargo.toml') stack.add('Rust')
      if (name === 'composer.json') stack.add('PHP')
      if (name === 'requirements.txt' || name === 'pyproject.toml') stack.add('Python')
      if (parts.length === 1) candidates.set(path, file)
    }
  }
  const ordered = [...candidates].sort(([a],[b]) => Number(b === 'package.json') - Number(a === 'package.json'))
  for (const [path, file] of ordered) {
    const isRule = ruleFiles.has(path)
    const limit = isRule ? 128 * 1024 : 512 * 1024
    try {
      if (!file || file.size > limit) throw new Error()
      const text = file.size === 0 ? '' : await file.text()
      if (text.length > limit || text.includes('\0')) throw new Error()
      if (isRule) existing[path] = maskSecrets(text)
      else parseManifest(path, text, stack, answers, locks)
    } catch {
      if (isRule) {
        existing[path] = null
        warnings.add('Could not compare ' + path + '. It may be too large or unreadable. Keep your existing file and check it manually.')
      } else {
        warnings.add('Could not read ' + (manifests.has(path) ? path : 'a C# project file') + '. Check its format and size, or enter the details yourself.')
      }
    }
  }
  if (folders.size) answers.folders = [...folders].sort().join(', ')
  if (stack.size) answers.stack = [...stack].sort().join(', ')
  if (!folders.size && !stack.size && !candidates.size) warnings.add('No supported project files found. You can enter the details yourself.')
  answers.tools = [...tools]
  return report()
}
