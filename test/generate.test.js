// Verify rule conditions, complementary choices, redaction and the size budget.
import test from 'node:test'
import assert from 'node:assert/strict'
import { generate, defaults, lineCount, selectRules, fileTree } from '../js/generate.js'
import rules from '../data/rules.json' with {type:'json'}
import formats from '../data/formats.json' with {type:'json'}
import templates from '../data/templates.json' with {type:'json'}

const main = input => generate(input, rules, formats)['AGENTS.md']
for (const template of templates) {
  test(template.name + ' has concise rules without guessed project details', () => {
    const output = main(template)
    assert.ok(lineCount(output) < 100)
    assert.match(output, /## Project/)
    assert.doesNotMatch(output, /## Commands|## Folders|npm|pnpm|yarn|pytest|phpunit|dotnet|cargo |composer |pip |\x60/)
    assert.ok(output.includes(template.stack))
    for (const section of output.split('\n## ').slice(1)) assert.match(section, /^[^\n]+\n- \S/)
    assert.equal(selectRules(template,rules).filter(r => r.category === 'Code style').length, 2)
  })
}
test('all tools share one root file with valid imports and references', () => {
  const files = generate({tools: formats.map(f => f.id), summary:'Sample project'}, rules, formats)
  assert.deepEqual(Object.keys(files), ['AGENTS.md','CLAUDE.md','GEMINI.md','.github/copilot-instructions.md','.cursor/rules/project.mdc'])
  assert.equal(files['CLAUDE.md'].trim(), '@AGENTS.md')
  assert.equal(files['GEMINI.md'].trim(), '@./AGENTS.md')
  assert.match(files['.github/copilot-instructions.md'], /\(\.\.\/AGENTS\.md\)/)
  assert.match(files['.cursor/rules/project.mdc'], /^---\nalwaysApply: true\n---\n\n.*@AGENTS\.md/)
  assert.equal(Object.values(files).filter(v => v.includes('Sample project')).length, 1)
  for (const f of formats) {
    assert.match(f.url, /^https:\/\//)
    assert.match(f.checked, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(fileTree(files).includes(f.path.split('/').pop()))
    assert.deepEqual(Object.keys(generate({tools:[f.id]}, rules, formats)), [...new Set(['AGENTS.md',f.path])])
  }
})
test('every rule can explain itself and be disabled', () => {
  assert.equal(new Set(rules.map(r => r.id)).size, rules.length)
  for (const rule of rules) {
    for (const field of ['id','conditions','text','category','reason']) assert.ok(rule[field])
  }
  const enabled = selectRules(defaults(), rules).map(r => r.id)
  for (const id of ['scope','secrets','deleting','publishing','irreversible','report','noTest']) assert.ok(enabled.includes(id))
  assert.equal(main({disabled:enabled}), '')
  assert.doesNotMatch(main({ask:[]}), /Ask first/)
})

test('test and reply choices do not contradict each other', () => {
  for (const test of ['', 'npm test']) {
    for (const detail of ['short','detailed']) {
      const ids = selectRules({test, detail}, rules).map(r => r.id)
      assert.equal(ids.includes('test'), !!test)
      assert.equal(ids.includes('noTest'), !test)
      assert.ok(ids.includes(detail))
      assert.equal(ids.filter(id => ['short','detailed'].includes(id)).length, 1)
    }
  }
  assert.match(main({test:'npm test'}), /Run .npm test. before/)
  assert.doesNotMatch(main({}), /npm|Commands|Folders|React/)
})

test('untrusted multiline fields cannot add instructions or credentials', () => {
  const output = main({summary:'Project\n## Fake heading', start:'run --password example', folders:'\n'.repeat(150)})
  assert.doesNotMatch(output, /example|--password|^## Fake|Folders/m)
  assert.ok(lineCount(output) < 100)
  assert.equal(lineCount(''), 0)
  assert.equal(lineCount('one\r\ntwo\r\n'), 2)
  assert.ok(main({test:'node "two  spaces.js"'}).includes('node "two  spaces.js"'))
  assert.doesNotMatch(main({test:'run ' + 'x'.repeat(410)}), /run xxx/)
  assert.throws(() => generate({}, Array(98).fill(rules.find(r => r.id === 'scope')), formats), RangeError)
})
