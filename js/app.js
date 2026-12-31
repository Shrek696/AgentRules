// Coordinate the local questionnaire, optional answer storage and editable rule files.
import { defaults, fields, cleanAnswers, generate, selectRules, lineCount, fileTree } from './generate.js'
import { maskSecrets } from './privacy.js'
import { makeZip } from './zip.js'
import { detectProject } from './detect.js'
import { checker } from './check-page.js'
import { checkFile } from './check.js'
import { el, group, button, icon, link, notify, confirmChange, guardInput, preview, download } from './ui.js'

const main = document.querySelector('main')
const storageKey = 'agentrules.answers.v1'
let rules, formats, templates
let answers = defaults()
let remember = false
let step = 0
let files, original, active
let applied
let page = 'home'
let editing = false
let touched = false
let existing = {}
let notices = []

const questions = [
  ['What are you building?', 'Describe your project in one sentence.', [
    ['summary', 'Project summary', 'A meal planner for busy families.']
  ]],
  ['Which languages and frameworks?', 'List what you actually use. Leave anything you don’t know blank.', [
    ['stack', 'Languages and frameworks', 'JavaScript, HTML, CSS'],
    ['folders', 'Main folders and what they contain (optional)', 'src/ for code, tests/ for checks']
  ]],
  ['Which commands do you use?', 'Review each command before giving it to your agent. Leave unknown commands blank.', [
    ['install', 'Install dependencies', 'Command to install packages'],
    ['start', 'Start the project', 'Command to run the app'],
    ['test', 'Run tests', 'Command to check changes'],
    ['build', 'Build for release', 'Command to create a release']
  ]],
  ['How experienced are you with code?', 'This adjusts how the agent explains changes.', [
    ['experience', 'Experience', {beginner:'I’m new to coding', learning:'I know the basics', expert:'I’m experienced'}]
  ]],
  ['How should the agent talk to you?', 'Choose the language and level of detail for replies.', [
    ['language', 'Reply language', 'English, Swedish, Arabic…'],
    ['detail', 'Reply style', {short:'Short and direct', detailed:'Detailed, with steps'}]
  ]],
  ['When should the agent ask first?', 'Select actions that need your approval.', [
    ['ask', 'Ask before', {installing:'Installing packages', deleting:'Deleting files', committing:'Committing changes', publishing:'Publishing or deploying', spending:'Spending money', irreversible:'Running irreversible commands'}]
  ]],
  ['What must it never touch?', 'List specific files or folders. Use names only, never paste credentials.', [
    ['protected', 'Protected files and folders', 'Paths separated by commas']
  ]],
  ['Which AI tools do you use?', 'AGENTS.md is always included. Each additional tool gets a small file pointing to it.', [['tools', 'Coding tools']]]
]

async function loadData(name) {
  const response = await fetch('./data/' + name + '.json', { credentials: 'omit' })
  if (!response.ok) throw new Error('Data unavailable')
  return response.json()
}

function save() {
  try {
    if (remember) localStorage.setItem(storageKey, JSON.stringify(cleanAnswers(answers)))
    else localStorage.removeItem(storageKey)
  } catch {
    remember = false
    notify('Browser storage is unavailable. Your changes will stay in this tab. Clear any old data in browser settings.')
  }
}

function storageControls() {
  const input = el('input')
  input.type = 'checkbox'
  input.checked = remember
  const label = el('label', null, 'inline')
  label.append(input, 'Remember on this computer')
  const remove = button('Delete saved answers', () => {
    input.checked = false
    input.onchange()
  }, 'text')
  remove.hidden = !remember
  input.onchange = () => {
    remember = input.checked
    save()
    input.checked = remember
    remove.hidden = !remember
  }
  return group('actions storage', label, remove)
}

function go(next) {
  if (location.hash !== '#' + next) history.pushState(null, '', '#' + next)
  render()
}

function privacy() {
  return group('privacy', icon('shield'), '100% free. No account. Your answers never leave your computer.')
}

async function beginProject(values, previous = {}, messages = [], quick = false) {
  if ((modified() || touched || remember || files) &&
      !await confirmChange('Switch projects?', 'This will replace your current answers and any manual edits. Save your files first if you need them.', 'Switch projects')) return
  files = original = active = undefined
  existing = previous
  notices = messages
  editing = false
  step = 0
  answers = {...defaults(), ...values}
  touched = true
  if (remember) save()
  if (quick) finish()
  else go('questions')
}

function folderPicker() {
  const picker = el('input')
  picker.type = 'file'
  picker.hidden = true
  picker.setAttribute('webkitdirectory', '')
  picker.multiple = true
  const choose = button('Read my project folder', () => {
    if (!('webkitdirectory' in picker) || !window.File?.prototype.text) {
      notify('This browser can’t read a folder. Choose Answer questions or use a current desktop browser.')
      return
    }
    picker.value = ''
    picker.click()
  }, '', 'folder')
  picker.oncancel = () => notify('No files selected. If the folder was empty, try one with project files.')
  picker.onchange = async () => {
    choose.disabled = true
    try {
      const {answers: found, existing: previous, warnings} = await detectProject(picker.files)
      if (!picker.files.length) {
        notify('This folder looks empty. Choose a project with files or answer the questions instead.')
        return
      }
      if (picker.isConnected) await beginProject(found, previous, warnings)
    } catch {
      notify('We couldn’t read that folder. Try a smaller project or answer the questions instead.')
    } finally { choose.disabled = false }
  }
  return [choose, picker]
}

function quickStart() {
  const heading = el('h2')
  heading.append(icon('zap'), 'Quick start')
  const choices = group('templates')
  for (const {name, icon: symbol, ...data} of templates) {
    const card = button('', () => beginProject(data, {}, [], true), 'template')
    card.append(group('between', icon(symbol, 'templates'), icon('up')), name)
    choices.append(card)
  }
  return group('quick', group('quickTitle', heading, el('p', 'Start with a template')), choices)
}

function home() {
  const title = el('h1', 'One set of rules.')
  title.append(el('span', 'Every AI agent.'))
  const intro = group('intro', title,
    el('p', 'Turn a few simple answers into short, ready-to-use rule files for your AI coding agents.'),
    group('actions', button('Answer questions', () => go('questions'), 'primary', 'arrow'), ...folderPicker()),
    el('p', 'Codex  ·  Claude Code  ·  Gemini CLI  ·  GitHub Copilot  ·  Cursor', 'supported'))
  const mascot = el('img', null, 'duck')
  mascot.src = './assets/duck.svg'
  mascot.alt = ''
  const art = group('art', mascot)
  const hero = group('hero', intro, art)
  main.append(privacy(), hero)
  if (files || remember || touched) {
    main.append(group('actions resume', button(files ? 'Return to files' : 'Continue with answers', () => go(files ? 'result' : 'questions')), button('Start over', reset, 'text')))
    if (remember) main.append(storageControls())
  }
  main.append(quickStart())
}

function choice(key, option, text) {
  const multi = ['ask','tools'].includes(key)
  const input = el('input')
  input.type = multi ? 'checkbox' : 'radio'
  input.name = key
  input.value = option
  input.checked = multi ? answers[key].includes(option) : answers[key] === option
  input.onchange = () => {
    if (multi) {
      const next = new Set(answers[key])
      if (input.checked) next.add(option)
      else next.delete(option)
      answers[key] = [...next]
    } else answers[key] = option
    touched = true
    if (remember) save()
  }
  const label = el('label', null, 'option')
  label.append(input, text)
  return label
}

function control([key, name, options]) {
  if (key === 'tools') options = Object.fromEntries(formats.map(f => [f.id, f.name]))
  if (typeof options === 'object') {
    const field = el('fieldset')
    field.append(el('legend', name), group('options', ...Object.entries(options).map(([k,v]) => choice(key, k, v))))
    return field
  }
  const label = el('label', name, 'field')
  const input = el('input')
  input.name = key
  input.type = 'text'
  input.onpaste = event => {
    const text = event.clipboardData?.getData('text') || ''
    if (/[\r\n]/.test(text.trim())) {
      event.preventDefault()
      notify('Paste just one line in this field so commands stay separate.')
    }
  }
  input.placeholder = options
  input.value = answers[key] || ''
  guardInput(input, text => {
    answers[key] = text
    input.setCustomValidity(text.length > 400 ? 'Use 400 characters or fewer.' : '')
    touched = true
    if (remember) save()
  })
  input.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) next()
  }
  label.append(input)
  return label
}

function wizard() {
  const [title, help, inputs] = questions[step]
  const progress = el('progress')
  progress.max = questions.length
  progress.value = step + 1
  progress.setAttribute('aria-label', 'Question progress')
  const back = button('← Back', () => {
    if (step === 0) go('home')
    else { step--; render() }
  }, 'text')
  const skip = button('Skip', () => {
    for (const [key] of inputs) answers[key] = defaults()[key] ?? ''
    if (remember) save()
    next()
  }, 'text')
  const last = step === questions.length - 1
  const forward = button(last ? 'Create files' : 'Next', next, 'primary', 'arrow')
  const box = group('panel',
    group('between', el('span', 'Question ' + (step + 1) + ' of ' + questions.length, 'eyebrow'), skip),
    progress, el('h1', title), el('p', help), ...inputs.map(control), group('between controls', back, forward))
  if (step === 0) {
    for (const message of notices) box.append(el('p', message, 'warning'))
    if (Object.keys(existing).length) box.append(el('p', 'Existing instructions found. You can compare them with your new files before downloading. Nothing in your folder will be changed.', 'warning'))
  }
  if (editing && !last) box.append(button('Update files now', finish, 'text'))
  main.append(group('narrow', privacy(), box, storageControls()))
}

function next() {
  if (!validInputs()) return
  if (step === questions.length - 1) return finish()
  step++
  render()
}

function validInputs() {
  for (const node of main.querySelectorAll('input[type=text]')) {
    if (node.value !== answers[node.name] && !answers[node.name]) continue
    if (node.value.length > 400) {
      node.setCustomValidity('Use 400 characters or fewer. Nothing has been shortened.')
      node.reportValidity()
      return false
    }
  }
  return true
}

function modified() {
  return files && Object.keys(files).some(path => files[path] !== original[path])
}

async function finish() {
  if (!validInputs()) return
  const tooLong = fields.find(k => answers[k]?.length > 400)
  if (tooLong) {
    step = questions.findIndex(question => question[2].some(([key]) => key === tooLong))
    go('questions')
    validInputs()
    return
  }
  const clean = cleanAnswers(answers)
  if (!fields.some(k => clean[k]) && !clean.experience && !clean.detail &&
      clean.ask.join() === defaults().ask.join() && !clean.tools.some(tool => tool !== 'agents')) {
    if (!await confirmChange('No answers yet', 'You can go back and add project details or create a short file with just the default rules.', 'Use default rules')) return
  }
  const generated = generate(clean, rules, formats)
  if (modified() && JSON.stringify(original) !== JSON.stringify(generated)) {
    if (!await confirmChange('Replace your manual edits?', 'Updating the files will discard your changes in the editor. Cancel to return to the files with your edits intact.', 'Replace edits')) {
      answers = {...applied}
      if (remember) save()
      go('result')
      return
    }
  }
  applied = clean
  if (JSON.stringify(original) !== JSON.stringify(generated)) {
    original = generated
    files = {...generated}
  }
  if (!Object.hasOwn(files, active)) active = 'AGENTS.md'
  editing = false
  if (remember) save()
  go('result')
}

async function reset() {
  if (!await confirmChange('Start over?', 'Clear these answers, saved answers and manual edits? Download anything you want to keep first.', 'Start over')) return
  answers = defaults()
  remember = editing = touched = false
  save()
  step = 0
  original = files = active = undefined
  existing = {}
  notices = []
  go('home')
}

function rulePanel() {
  const panel = el('details', null, 'panel compact')
  panel.append(el('summary', 'Review rules and why they’re included'))
  for (const rule of selectRules(applied, rules)) {
    const input = el('input')
    input.type = 'checkbox'
    input.checked = rule.enabled
    input.setAttribute('aria-label', 'Include rule: ' + rule.text)
    input.onchange = async () => {
      if (files['AGENTS.md'] !== original['AGENTS.md'] &&
          !await confirmChange('Regenerate AGENTS.md?', 'Changing this rule will replace manual edits to AGENTS.md.', 'Replace edits')) {
        input.checked = rule.enabled
        return
      }
      const disabled = new Set(applied.disabled)
      if (input.checked) disabled.delete(rule.id)
      else disabled.add(rule.id)
      answers.disabled = applied.disabled = [...disabled]
      if (remember) save()
      original = generate(applied, rules, formats)
      files['AGENTS.md'] = original['AGENTS.md']
      result(true, input.id)
    }
    input.id = 'rule-' + rule.id
    const details = el('details')
    details.append(el('summary', rule.text), el('p', rule.reason))
    panel.append(group('rule', input, details))
  }
  return panel
}

function comparison(path, previous, current) {
  const title = el('h3', path)
  if (previous === null) return group('conflict', title, el('p', 'This file already exists and could not be read. Export is blocked to protect it. Check the original file and try again.'))
  const before = previous.replace(/\r\n?/g, '\n').split('\n')
  const after = current.split('\n')
  let start = 0, end = 0
  const limit = Math.min(before.length, after.length)
  while (start < limit && before[start] === after[start]) start++
  while (end < limit - start && before.at(-1-end) === after.at(-1-end)) end++
  const lines = (items, sign) => items.slice(start, items.length - end).map(line => sign + ' ' + line).join('\n')
  return group('conflict', title, el('p', 'Changed block starting at line ' + (start + 1) + '. Minus is the existing text. Plus is the proposed text.'),
    group('diff', el('pre', lines(before, '−'), 'removed'), el('pre', lines(after, '+'), 'added')))
}

function editor() {
  const area = el('textarea')
  area.setAttribute('aria-label', 'Edit ' + active)
  area.value = files[active]
  area.maxLength = 50000
  const view = el('div', null, 'markdown')
  view.tabIndex = 0
  view.setAttribute('aria-label', 'Live preview')
  const known = new Map(selectRules(applied, rules).filter(r => r.enabled).map(r => ['- ' + r.text, r.id]))
  function showReason(id) {
    const input = document.getElementById('rule-' + id)
    input.closest('.panel').open = true
    input.nextElementSibling.open = true
    input.focus()
    input.scrollIntoView({block:'center'})
  }
  const count = el('span', '', 'count')
  const warning = el('p', '', 'warning')
  const conflicts = group('conflicts')
  const ack = el('input')
  ack.type = 'checkbox'
  const label = el('label', null, 'inline')
  label.append(ack, 'I’ve compared the changes. Allow export for manual merging.')
  const copy = button('Copy', async () => {
    try {
      await navigator.clipboard.writeText(maskSecrets(files[active]))
      notify('Copied ' + active)
    } catch {
      area.select()
      notify('Clipboard unavailable. Use your keyboard to copy the selected text.')
    }
  }, '', 'copy')
  const single = button('Download file', () => download(active, maskSecrets(files[active]), 'text/plain;charset=utf-8'), '', 'download')
  const zip = button('Download all as ZIP', () => download('AgentRules.zip', makeZip(files), 'application/zip'), 'primary', 'download')
  function refresh(text) {
    files[active] = text
    count.textContent = lineCount(text) + (lineCount(text) === 1 ? ' line' : ' lines')
    const invalid = Object.entries(files).find(([_, value]) => !value.trim() || lineCount(value) >= 100 || value.includes('[REDACTED]') || new TextEncoder().encode(value).length > 32768)
    warning.textContent = invalid ? 'Check ' + invalid[0] + ' before exporting. Use 1–99 lines, at most 32 KiB and no masked secrets.' : ''
    const issue = !invalid && checkFile(files['AGENTS.md']).contradictions[0]
    if (issue) warning.textContent = 'Possible conflict in AGENTS.md on line ' + issue.line + '. ' + issue.suggestion
    const changed = Object.keys(files).filter(path => Object.hasOwn(existing, path) && existing[path]?.replace(/\r\n?/g, '\n') !== files[path])
    conflicts.replaceChildren()
    ack.checked = false
    if (changed.length) {
      conflicts.append(el('h2', 'Review existing files'), el('p', 'These paths already exist. Extract new files separately so you can keep any instructions you need.'))
      for (const path of changed) conflicts.append(comparison(path, existing[path], files[path]))
      if (changed.some(path => existing[path] !== null)) conflicts.append(label)
    }
    ack.onchange = () => {
      const blocked = path => changed.includes(path) && (!ack.checked || existing[path] === null)
      copy.disabled = single.disabled = Boolean(invalid) || blocked(active)
      zip.disabled = Boolean(invalid) || changed.some(blocked)
    }
    ack.onchange()
    preview(view, text, active === 'AGENTS.md' ? known : new Map(), showReason)
  }
  guardInput(area, refresh)
  refresh(area.value)
  return group('workspace', group('columns',
    group('pane', group('between paneTitle', 'Editor', count), area),
    group('pane', group('paneTitle', 'Live preview'), view)),
    warning, conflicts, group('actions exports', copy, single, zip))
}

function result(open = false, focusId) {
  main.replaceChildren()
  const edit = button('Edit answers', () => { editing = true; step = 0; go('questions') })
  const tabs = group('actions tabs')
  for (const path of Object.keys(files)) {
    const tab = button(path.split('/').pop(), () => { active = path; result(false, 'current-file') })
    tab.setAttribute('aria-pressed', String(path === active))
    if (path === active) tab.id = 'current-file'
    tabs.append(tab)
  }
  const panel = rulePanel()
  panel.open = open
  main.append(group('between pageTitle', el('h1', 'Your rule files'), group('actions', edit, button('Start over', reset, 'text'))),
    tabs, editor(), panel)
  const missing = ['install','start','test','build'].filter(k => !applied[k])
  if (missing.length) main.append(el('p', 'Tip: Add known commands in Edit answers. Left out: ' + missing.join(', ') + '.'))
  main.append(el('h2', 'Where to put your files'), el('pre', fileTree(files), 'tree'))
  main.append(el('p', 'If a file already exists, compare the two versions and merge the changes you want to keep. Folder mode shows the differences.'))
  for (const format of formats.filter(f => files[f.path] && f.content)) {
    main.append(el('p', format.name + ' · ' + format.note, 'formatNote'))
  }
  main.append(storageControls())
  if (focusId) document.getElementById(focusId).focus({preventScroll:true})
}

function guide() {
  const box = group('narrow', el('h1', 'Format guide'), el('p', 'Keep AGENTS.md in the top folder of your project.'))
  for (const f of formats) {
    const sources = group('actions')
    for (const [name, url] of [['Official documentation',f.url],['Client support',f.support],['Size advice',f.size]]) {
      if (!url) continue
      const doc = link(name + ' ↗', url)
      doc.target = '_blank'
      doc.rel = 'noopener noreferrer'
      sources.append(doc)
    }
    box.append(group('panel compact', el('h2', f.name), el('code', f.path), el('p', f.note), group('between', sources, 'Checked ' + f.checked)))
  }
  main.append(box)
}

function render() {
  page = location.pathname.endsWith('/check.html') ? 'check' : location.hash.slice(1)
  if (page === 'create') page = files ? 'result' : touched ? 'questions' : 'home'
  if (page === 'result' && !files) page = 'home'
  main.replaceChildren()
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === (page === 'check' ? '' : page === 'formats' ? '#formats' : '#create')) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
  const pages = {home, questions:wizard, result, formats:guide, check:() => checker(main)}
  document.title = (page === 'check' ? 'Check my file' : 'Rules for AI coding agents') + ' | AgentRules'
  if (Object.hasOwn(pages, page)) pages[page]()
  else home()
  window.scrollTo(0, 0)
  main.focus({preventScroll:true})
}

try {
  ;[rules, formats, templates] = await Promise.all(['rules','formats','templates'].map(loadData))
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (saved && typeof saved === 'object') {
      answers = cleanAnswers(saved)
      remember = true
    }
  } catch { /* Storage may be disabled in this browser. */ }
  for (const [i, a] of [...document.querySelectorAll('nav a')].entries()) a.prepend(icon(['wand','check','book'][i]))
  for (const a of document.querySelectorAll('header a, footer a')) {
    a.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      history.pushState(null, '', a.href)
      render()
    }
  }
  window.addEventListener('popstate', render)
  window.addEventListener('beforeunload', event => {
    if (modified()) { event.preventDefault(); event.returnValue = true }
  })
  render()
} catch {
  main.textContent = 'Could not load AgentRules. Use a current browser, check your connection and open the site over HTTP or HTTPS.'
}
