'use strict';
const test = require('node:test');
const assert = require('node:assert');
const gravity = require('../src/gravity');

test('gravity: lineChunks covers every non-space character once', () => {
  const text = '  const x = compute(a, b) + 42;';
  const chunks = gravity.lineChunks(text, 5, 123, 35, 0);
  const covered = new Set();
  for (const c of chunks) {
    assert.ok(c.end > c.start && c.end - c.start <= 3);
    assert.ok(c.vy > 0);
    for (let i = c.start; i < c.end; i++) {
      assert.ok(!covered.has(i));
      covered.add(i);
    }
  }
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== ' ' && text[i] !== '\t') assert.ok(covered.has(i));
  }
});

test('gravity: chunks are normal at 0, gone at DURATION, and monotonic', () => {
  const chunks = gravity.lineChunks('function demo(a, b) { return a + b; }', 2, 99, 30, 0);
  for (const c of chunks) {
    assert.strictEqual(gravity.chunkState(c, 0), gravity.NORMAL);
    assert.strictEqual(gravity.chunkState(c, gravity.DURATION), gravity.GONE);
    let prev = gravity.NORMAL;
    for (let t = 0; t <= gravity.DURATION; t += 0.1) {
      const s = gravity.chunkState(c, t);
      assert.ok(s >= prev, `non-monotonic at t=${t}: ${prev} -> ${s}`);
      prev = s;
    }
  }
});

test('gravity: stageOptions, vecYOptions, and flashLevel are valid', () => {
  for (let i = 0; i < gravity.TYPE_COUNT; i++) {
    const o = gravity.stageOptions(i, 0);
    assert.ok(o.textDecoration.startsWith('none'));
  }
  assert.match(gravity.vecYOptions(12.5).textDecoration, /--gp-y: 12\.5lh/);
  assert.strictEqual(gravity.flashLevel(0), -1);
  assert.ok(gravity.flashLevel(0.05) >= 0);
  assert.strictEqual(gravity.flashLevel(gravity.DURATION), -1);
});
