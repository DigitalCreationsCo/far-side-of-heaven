import { describe, expect, it } from 'vitest';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

function inflated(path) {
  return gunzipSync(readFileSync(path));
}

function bridgeRecords(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  expect(view.getUint32(0, true)).toBe(0x35544e50);
  const count = view.getUint32(4, true);
  const records = [];
  let offset = 8;
  for (let index = 0; index < count; index++) {
    const a = view.getFloat32(offset, true);
    const b = view.getFloat32(offset + 4, true);
    const vertices = view.getUint32(offset + 44, true);
    const full = view.getUint32(offset + 48, true);
    const slots = view.getUint32(offset + 52, true);
    offset += 60 + slots * 12 + vertices * 4 + vertices * 4 + vertices * 2 + full * 2;
    if ((vertices + full) & 1) offset += 2;
    records.push({ a, b, vertices, full });
  }
  expect(offset).toBe(buffer.byteLength);
  return records;
}

describe('Strada derived binary assets', () => {
  it('contains exactly the first-viaduct survey blocks in a valid bridge stream', () => {
    const buffer = inflated('worlds/strada/assets/models/bridges-first.bin.gz');
    expect(buffer.byteLength).toBe(1244892);
    const records = bridgeRecords(buffer);
    expect(records).toHaveLength(4);
    for (const record of records) {
      expect(record.a).toBe(712);
      expect(record.b).toBe(1032);
      expect(record.vertices).toBeGreaterThan(17000);
      expect(record.full).toBe(27789);
    }
  });

  it('inflates the habitat survey to a complete eleven-part geometry table', () => {
    const buffer = inflated('worlds/strada/assets/models/pass.bin.gz');
    expect(buffer.byteLength).toBe(1466536);
    let offset = 0;
    const counts = [];
    for (let part = 0; part < 11; part++) {
      const header = new Uint32Array(buffer.buffer, buffer.byteOffset + offset, 2);
      const [vertices, indices] = header;
      expect(vertices).toBeGreaterThan(0);
      expect(indices).toBeGreaterThan(0);
      counts.push([vertices, indices]);
      offset += 8 + vertices * 48 + indices * 4;
    }
    expect(offset).toBe(buffer.byteLength);
    expect(counts).toHaveLength(11);
  });
});
