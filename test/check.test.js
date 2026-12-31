// Exercise each checker category with invented instructions and masked test values.
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkFile } from '../js/check.js'
import { generate } from '../js/generate.js'
import rules from '../data/rules.json' with {type:'json'}
import formats from '../data/formats.json' with {type:'json'}
import templates from '../data/templates.json' with {type:'json'}

test('counts lines, normalizes duplicates and gives a specific rewrite', () => {
  const result = checkFile('# Rules\r\n- Write good code.\r\n\r\n1. WRITE good code!\r\n')
  assert.equal(result.lines, 4)
  assert.equal(result.vague[0].line, 2)
  assert.match(result.vague[0].suggestion, /indentation/)
  assert.equal(result.repeated[0].line, 4)
  assert.match(result.repeated[0].suggestion, /line 2/)
  assert.equal(result.missingTest, true)
  assert.equal(checkFile('').lines, 0)
})

test('flags opposite requests on the same topic and cites both lines', () => {
  for (const pair of [
    'Always run tests.\nNever run tests.',
    'Use TypeScript.\nDo not use TypeScript.',
    'Ask before committing.\nCommit without asking.',
    'Always install dependencies.\nNever install packages.',
    'Do not delete files.\nDelete files.',
    'Never deploy.\nAlways publish.'
  ]) {
    const {contradictions} = checkFile(pair)
    assert.equal(contradictions[0]?.line, 2, pair)
    assert.match(contradictions[0].suggestion, /line 1/)
  }
  assert.deepEqual(checkFile('Never commit.\nAlways run tests.').contradictions, [])
})

test('suggestions do not leak credentials', () => {
  const data = 'synthetic'.repeat(3)
  const result = checkFile('hello\napi_key=' + data + '\nBearer ' + data)
  assert.deepEqual(result.secrets.map(s => s.line), [2,3])
  assert.ok(!JSON.stringify(result).includes(data))
})

test('recognizes commands, not vague references to tests', () => {
  for (const cmd of ['npm test', 'npm run test:unit','node --test','pytest','python -m unittest','dotnet test','vendor/bin/phpunit','cargo test','go test ./...']) {
    assert.equal(checkFile('Run ' + cmd).missingTest, false, cmd)
  }
  for (const prose of ['Test changes', 'Run tests', 'Do not run npm test', '']) assert.ok(checkFile(prose).missingTest)
})

test('all generated templates pass checks apart from unknown test commands', () => {
  for (const template of templates) {
    const main = generate(template, rules, formats)['AGENTS.md']
    const report = checkFile(main)
    for (const key of ['vague','repeated','secrets','contradictions']) assert.deepEqual(report[key], [], key)
    assert.ok(report.missingTest)
  }
})
