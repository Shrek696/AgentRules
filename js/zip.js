// Package the short UTF-8 rule files in an uncompressed ZIP, entirely in memory.
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function makeZip(files) {
  const encoder = new TextEncoder();
  const entries = Object.entries(files).map(([path, text]) => {
    const name = encoder.encode(path);
    const unsafe = path.split('/').some(part => !part || /[. ]$|[\\:\x00-\x1f]/.test(part));
    if (unsafe || name.length > 65535) throw new Error('Invalid ZIP file path.');
    const data = encoder.encode(text);
    return { name, data, checksum: crc32(data) };
  });
  const size = entries.reduce((sum, { name, data }) => sum + 30 + 46 + name.length * 2 + data.length, 22);
  if (entries.length >= 65535 || size >= 0xffffffff) throw new Error('Too much data for a small ZIP.');

  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let pos = 0;
  function u16(n) { view.setUint16(pos, n, true); pos += 2; }
  function u32(n) { view.setUint32(pos, n, true); pos += 4; }
  function write(data) { bytes.set(data, pos); pos += data.length; }

  function metadata({ name, data, checksum }) {
    u16(20);
    u16(0x0800); // UTF-8 names
    u16(0);
    u16(0);
    u16(33); // Fixed ZIP date of 1980-01-01
    u32(checksum);
    u32(data.length);
    u32(data.length);
    u16(name.length);
    u16(0);
  }

  for (const entry of entries) {
    entry.offset = pos;
    u32(0x04034b50);
    metadata(entry);
    write(entry.name);
    write(entry.data);
  }

  const directory = pos;
  for (const entry of entries) {
    u32(0x02014b50);
    u16(20);
    metadata(entry);
    pos += 10; // No comment, disk number or attributes
    u32(entry.offset);
    write(entry.name);
  }

  const directorySize = pos - directory;
  u32(0x06054b50);
  u32(0);
  u16(entries.length);
  u16(entries.length);
  u32(directorySize);
  u32(directory);
  u16(0);
  return bytes;
}
