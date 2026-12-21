import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import { buildZipArchive } from '../src/zip.js';

describe('ZIP entry encoding', () => {
  test('mixed compression methods preserve directory offsets, uncompressed checksums and lengths', () => {
    const entries = [
      { name: '東京/structure.json', content: '高層'.repeat(200) },
      { name: 'facade.json', content: '{}' },
    ].map(entry => ({ ...entry, deflated: deflateRawSync(entry.content) }));
    entries.push({ name: 'plain.bin', content: Uint8Array.of(1, 2, 3) });
    const zip = Buffer.from(buildZipArchive(entries));
    const end = zip.length - 22;
    let central = zip.readUInt32LE(end + 16);
    let local = 0;
    assert.equal(zip.readUInt16LE(end + 10), entries.length);
    for (const [index, { name, content }] of entries.entries()) {
      const original = Buffer.from(content);
      const method = index === 0 ? 8 : 0;
      const size = zip.readUInt32LE(central + 20);
      const nameSize = Buffer.byteLength(name);
      assert.equal(zip.readUInt32LE(central), 0x02014b50);
      assert.equal(zip.readUInt32LE(central + 42), local);
      assert.equal(zip.readUInt16LE(central + 10), method);
      assert.equal(zip.readUInt16LE(local + 8), method);
      assert.equal(zip.readUInt32LE(local + 18), size);
      assert.equal(zip.readUInt32LE(local + 22), original.length);
      assert.equal(zip.readUInt32LE(central + 24), original.length);
      assert.equal(zip.readUInt32LE(central + 16), crc32(original));
      assert.equal(zip.readUInt32LE(local + 14), crc32(original));
      const start = local + 30 + nameSize;
      assert.equal(zip.toString('utf8', local + 30, start), name);
      const bytes = zip.subarray(start, start + size);
      assert.deepEqual(method === 8 ? inflateRawSync(bytes) : bytes, original);
      central += 46 + nameSize;
      local = start + size;
    }
    assert.equal(central, end);
    assert.equal(local, zip.readUInt32LE(end + 16));
  });
});
