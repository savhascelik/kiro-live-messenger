import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { listEntries, readEntry } from '../zip-read.mjs';
function buildZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content, method] of files) {
    const nameBuf = Buffer.from(name);
    const raw = Buffer.from(content);
    const data = method === 8 ? deflateRawSync(raw) : raw;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, data);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}
describe('zip-read', () => {
  const zip = buildZip([
    ['a.txt', 'hello', 0],
    ['dir/b.txt', 'compressed compressed compressed', 8],
  ]);
  it('lists entries', () => {
    expect(listEntries(zip).map((e) => e.name)).toEqual(['a.txt', 'dir/b.txt']);
  });
  it('reads stored and deflated entries', () => {
    expect(readEntry(zip, 'a.txt').toString()).toBe('hello');
    expect(readEntry(zip, 'dir/b.txt').toString()).toBe('compressed compressed compressed');
    expect(readEntry(zip, 'nope')).toBeNull();
  });
  it('rejects non-zip input', () => {
    expect(() => listEntries(Buffer.alloc(40))).toThrow('not a zip archive');
  });
});