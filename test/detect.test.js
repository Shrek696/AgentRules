// Verify local detection against synthetic folders, recording which contents the scanner actually opens.
import test from 'node:test'
import assert from 'node:assert/strict'
import { detectProject } from '../js/detect.js'

function file(path, content = 'unused', reads = []) {
  return {
    name: path.split('/').at(-1),
    webkitRelativePath: 'project/' + path,
    size: Buffer.byteLength(content),
    async text() {
      reads.push(path)
      return content
    }
  }
}

test('only opens allowlisted files, leaving secrets, nested manifests, lockfiles and source text alone', async () => {
  const reads = []
  const names = [
    '.env', '.env.local', '.env.csproj', 'token.csproj', '.npmrc', '.git/config', 'private-key.pem',
    'credentials/package.json', '.env/AGENTS.md', 'secrets/test.csproj', 'package.json.bak',
    'node_modules/react/package.json', 'vendor/demo/demo.csproj', 'nested/package.json',
    '../package.json', 'dist/index.js', 'src/main.tsx', 'tests/main.test.ts', 'package-lock.json'
  ]
  const pkg = JSON.stringify({
    description: 'A <script> test', dependencies: { react:'^19' }, devDependencies: { typescript:'^5' },
    scripts: {test:'node --test', build:'tsc', dev:'serve'}
  })
  const {answers, warnings} = await detectProject([...names.map(path => file(path,'unused',reads)), file('package.json',pkg,reads)])
  assert.deepEqual(reads, ['package.json'])
  assert.deepEqual(warnings, [])
  assert.deepEqual(answers, {
    summary:'A <script> test', folders:'nested/, src/, tests/', stack:'React, TypeScript',
    start:'npm run dev', test:'npm test', build:'npm run build', tools:['agents']
  })
})

test('scripts need a recognized manager and an actual command, with no lifecycle guesses', async () => {
  const unsafe = file('package.json', JSON.stringify({description:'import @./.env'}))
  assert.ok(!(await detectProject([unsafe])).answers.summary)
  const scripts = {test:'echo "Error: no test specified" && exit 1', build:'vite build', start:'', dev:1}
  const project = packageManager => file('package.json', JSON.stringify({packageManager,scripts}))
  const {answers} = await detectProject([project('pnpm@9.0.0')])
  assert.equal(answers.build, 'pnpm run build')
  for (const key of ['install','start','test']) assert.equal(answers[key], undefined)
  for (const files of [
    [project()], [project('unknown@1'),file('package-lock.json')],
    [project(),file('yarn.lock'),file('package-lock.json')], [file('nested/package.json'),file('yarn.lock')]
  ]) assert.equal((await detectProject(files)).answers.build, undefined)
})

test('recognizes explicit package dependencies across supported manifests without copying scripts', async () => {
  const {answers,warnings} = await detectProject([
    file('pyproject.toml', '[project]\ndescription = "Flask"\ndependencies = [\n "fastapi>=1",\n]'),
    file('requirements.txt', '# Flask\nDjango==4.2'),
    file('Cargo.toml', '[dependencies]\naxum = "0.8"'),
    file('app/Site.csproj', '<Project Sdk="Microsoft.NET.Sdk.Web"></Project>'),
    file('composer.json', JSON.stringify({require:{'laravel/framework':'*'}, scripts:{test:['phpunit']}}))
  ])
  assert.deepEqual(warnings, [])
  assert.equal(answers.stack, 'ASP.NET Core, Axum, C#, Django, FastAPI, Laravel, PHP, Python, Rust')
  assert.equal(answers.test, 'composer run-script test')
  assert.equal(answers.install, undefined)
  assert.equal(answers.start, undefined)
  assert.equal(answers.build, undefined)
})

test('collects existing files under the generated names, masking contents and excluding them from answers', async () => {
  const secret = 'x7'.repeat(12)
  const paths = ['AGENTS.md','CLAUDE.md','GEMINI.md','.github/copilot-instructions.md','.cursor/rules/project.mdc']
  const result = await detectProject([
    ...paths.map(path => file(path.toLowerCase(), 'Existing instruction\npassword=' + secret)),
    file('package.json', JSON.stringify({description:'API_KEY=' + secret, name:'project'})),
    file('ghp_' + secret + '/file.js')
  ])
  assert.ok(!JSON.stringify(result).includes(secret))
  assert.deepEqual(result.answers.tools, ['agents','claude','gemini','copilot','cursor'])
  assert.ok(!JSON.stringify(result.answers).includes('Existing instruction'))
  assert.equal(result.answers.summary, 'project')
  for (const path of paths) assert.equal(result.existing[path], 'Existing instruction\npassword=[REDACTED]')
})

test('empty folders, malformed manifests and unavailable files give useful warnings without reading empty or oversized files', async () => {
  assert.match((await detectProject([])).warnings.join(' '), /empty/i)
  for (const invalid of ['{', 'null', '[]', '']) {
    const {warnings} = await detectProject([file('package.json',invalid)])
    assert.match(warnings.join(' '), /package\.json/)
  }
  const reads = []
  const {existing,warnings} = await detectProject([
    file('AGENTS.md','',reads),
    {...file('CLAUDE.md','unused',reads),size:999999},
    {...file('GEMINI.md'),text:async () => { throw new Error('restricted') }},
    file('requirements.txt','',reads), file('package.json','',reads)
  ])
  assert.deepEqual(reads, [])
  assert.deepEqual(existing, {'AGENTS.md':'','CLAUDE.md':null,'GEMINI.md':null})
  assert.match(warnings.join(' '), /CLAUDE\.md/)
  assert.match(warnings.join(' '), /GEMINI\.md/)
})
