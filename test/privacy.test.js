// Verify local redaction with synthetic credentials and representative instructions.
import test from 'node:test';
import assert from 'node:assert/strict';
import { maskSecrets } from '../js/privacy.js';

const fake = 'x7'.repeat(12);
const hidden = '[REDACTED]';

test('credentials are hidden even in structured data, commands and quoted values', () => {
  for (const prefix of [
    'API key: ', 'export DATABASE_PASSWORD=', 'aws_secret_access_key = ',
    '{"access_token": ', "'clientSecret': ", 'deploy --api-key ', 'login --password=',
    'Authorization: Bearer ', 'Bearer ', 'https://example.test?token='
  ]) {
    const value = prefix === 'Bearer ' ? fake : `"${fake} more words"`;
    const output = maskSecrets(prefix + value);
    assert.ok(output.includes(hidden), prefix);
    assert.ok(!output.includes(fake) && !output.includes('more words'), prefix);
    assert.equal(maskSecrets(output), output);
  }
});

test('URL credentials and common standalone tokens are masked', () => {
  for (const prefix of [
    'ghp_', 'github_pat_', 'glpat-', 'sk-proj-', 'sk_live_', 'AKIA', 'AIza',
    'xoxb-', 'npm_', 'pypi-', 'eyJfake.abc.'
  ]) {
    assert.equal(maskSecrets(`Use ${prefix}${fake} here`), `Use ${hidden} here`);
  }
  const uri = `postgresql://user:${fake}@example.test/db`;
  assert.equal(maskSecrets(uri), `postgresql://${hidden}@example.test/db`);
});

test('full and incomplete private keys keep their line numbers and line endings', () => {
  const label = 'OPENSSH ' + 'PRIVATE KEY';
  const block = `-----BEGIN ${label}-----\r\n${fake}\n-----END ${label}-----`;
  assert.equal(maskSecrets(`before\n${block}\nafter`), `before\n${hidden}\r\n${hidden}\n${hidden}\nafter`);
  assert.equal(maskSecrets(block.split('\n-----END')[0]), `${hidden}\r\n${hidden}`);
});

test('ordinary project notes, commands and safety guidance are unchanged', () => {
  const input = [
    'Never put API keys or passwords in code or commits.',
    'Ask before deleting files, publishing, or running irreversible commands.',
    'Use basic examples. Keep secrets in the password manager.',
    'Run npm test before saying you are done.',
    'npm run build -- --mode=production',
    'https://example.test/docs?lang=en',
    'A <script> test'
  ].join('\n');
  assert.equal(maskSecrets(input), input);
});
