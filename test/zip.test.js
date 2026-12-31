// Read the archive as a ZIP client would and verify its paths, checksums and file bytes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeZip } from '../js/zip.js';

function unpack(bytes) {
  const zip = Buffer.from(bytes);
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  let directory = zip.readUInt32LE(end + 16);
  assert.equal(directory + zip.readUInt32LE(end + 12), end);
  const files = {};
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    assert.equal(zip.readUInt32LE(directory), 0x02014b50);
    const local = zip.readUInt32LE(directory + 42);
    assert.equal(zip.readUInt32LE(local), 0x04034b50);
    assert.equal(zip.readUInt16LE(local + 6), 0x0800);
    assert.equal(zip.readUInt16LE(local + 8), 0);
    assert.deepEqual(zip.subarray(local + 4, local + 30), zip.subarray(directory + 6, directory + 32));
    const nameLength = zip.readUInt16LE(local + 26);
    const start = local + 30 + nameLength;
    const path = zip.toString('utf8', local + 30, start);
    assert.equal(path, zip.toString('utf8', directory + 46, directory + 46 + nameLength));
    const size = zip.readUInt32LE(local + 18);
    assert.equal(size, zip.readUInt32LE(local + 22));
    files[path] = { text: zip.toString('utf8', start, start + size), crc: zip.readUInt32LE(local + 14) };
    directory += 46 + nameLength;
  }
  assert.equal(directory, end);
  return files;
}

test('exports a single file with the standard CRC-32 check value', () => {
  const bytes = makeZip({ 'AGENTS.md': '123456789' });
  assert.ok(bytes instanceof Uint8Array);
  assert.deepEqual(unpack(bytes), { 'AGENTS.md': { text: '123456789', crc: 0xcbf43926 } });
});

test('preserves nested paths, UTF-8 and empty files', () => {
  const source = {
    'AGENTS.md': '# Test\n\n- Svara på svenska. 🦆\n',
    '.github/copilot-instructions.md': 'Read AGENTS.md.\n',
    '.cursor/rules/règles.mdc': '',
  };
  const files = unpack(makeZip(source));
  assert.deepEqual(Object.keys(files), Object.keys(source));
  for (const [path, content] of Object.entries(source)) assert.equal(files[path].text, content);
  assert.equal(files['.cursor/rules/règles.mdc'].crc, 0);
});

test('rejects unsafe archive paths and oversized names', () => {
  for (const path of ['../oops', 'x/../../y', '/abs', 'C:/abs', 'a\\b', 'x//y', 'a\0b', 'x'.repeat(65536)]) {
    assert.throws(() => makeZip({ [path]: 'test' }), /path/i);
  }
});
