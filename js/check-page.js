// Present the local file checker without storing pasted instructions or rendering HTML.
import { checkFile } from './check.js'
import { el, group, button, guardInput, icon } from './ui.js'

let draft = ''
const categories = {
  vague: 'Vague rules', repeated: 'Repeated rules',
  contradictions: 'Possible contradictions', secrets: 'Possible secrets'
}

export function checker(main) {
  const area = el('textarea')
  area.id = 'paste'
  area.maxLength = 100000
  area.value = draft
  area.placeholder = 'Paste your existing instructions here…'
  const label = el('label', 'Rule file text')
  label.htmlFor = area.id
  const output = group('checks')
  output.setAttribute('aria-live', 'polite')
  const count = el('span', null, 'count')
  const clear = button('Clear', () => {
    area.value = ''
    refresh('')
    area.focus()
  })
  function refresh(text) {
    draft = text
    const report = checkFile(text)
    count.textContent = report.lines + (report.lines === 1 ? ' line' : ' lines')
    output.replaceChildren()
    if (!text.trim()) {
      output.append(el('p', 'Paste instructions to see suggestions as you type.'))
      return
    }
    if (report.lines >= 100) output.append(el('p', 'Try shortening the main file to fewer than 100 lines.', 'warning'))
    for (const [key, title] of Object.entries(categories)) {
      const entries = report[key]
      const heading = el('h3', title + ' · ' + entries.length + (entries.length === 100 ? '+' : ''))
      const section = group('finding', heading)
      for (const issue of entries) section.append(el('p', 'Line ' + issue.line + ' — ' + issue.suggestion))
      output.append(section)
    }
    output.append(group('finding', el('h3', 'Test command'), el('p', report.missingTest
      ? 'No test command recognized. Add “Run [your verified test command] before reporting completion.”'
      : 'Found a familiar test command. Check that it runs in this project.')))
  }
  guardInput(area, refresh)
  refresh(draft)
  const intro = el('p', 'Suggestions come from simple checks, not AI. They can miss problems or flag valid instructions. Possible secrets are masked. Avoid pasting sensitive information.')
  const title = el('h1', 'Check my file')
  const heading = group('privacy', icon('shield'), '100% free. No account. Your answers never leave your computer.')
  const input = group('panel compact paste', group('between', label, count), area, group('actions', clear))
  main.append(heading, title, intro, group('columns checkColumns', input, output))
}
