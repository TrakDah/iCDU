// SPDX-License-Identifier: GPL-3.0-or-later
// JpegSplitter (src/video.js): the same frames whatever the chunk boundaries, including a marker split across two chunks
// (GH3 review).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JpegSplitter } from '../src/video.js';

const jpeg = (n) => Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(5, n), Buffer.from([0xff, 0x00, n]), Buffer.from([0xff, 0xd9])]);
const stream = Buffer.concat([Buffer.from([0x00, 0xff]), jpeg(1), jpeg(2), Buffer.from([0x13]), jpeg(3)]);
const want = [jpeg(1), jpeg(2), jpeg(3)].map((b) => b.toString('hex'));

test('JpegSplitter: split into two chunks at every possible byte boundary', () => {
  for (let i = 0; i <= stream.length; i++) {
    const got = []; const s = new JpegSplitter((f) => got.push(Buffer.from(f).toString('hex')));
    s.push(stream.subarray(0, i)); s.push(stream.subarray(i));
    assert.deepEqual(got, want, `split at ${i}`);
  }
});

test('JpegSplitter: one byte at a time', () => {
  const got = []; const s = new JpegSplitter((f) => got.push(Buffer.from(f).toString('hex')));
  for (const b of stream) s.push(Buffer.from([b]));
  assert.deepEqual(got, want);
});
