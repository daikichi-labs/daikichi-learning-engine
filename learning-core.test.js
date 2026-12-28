'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('./learning-core');
const { DAY, select, record, validRun, createRun, grade, advance, stats } = core;
const rows = [0, 2, 7, 9, 11, 12].map((id) => ({ id }));
const ids = new Set(rows.map((q) => q.id));

test('復習は誤答、期限、未挑戦、期限前の順。通常モードは新問の枠を残す', () => {
  const h = {
    0: record(null, 1, false, 0),
    2: record(null, 4, false, 1),
    9: record(null, 2, false, 2),
    11: record(null, 1, true, 3),
    12: record(null, 1, false, 10),
  };
  assert.deepEqual(select(rows, h, 3, DAY, 'review'), [2, 9, 11]);
  assert.deepEqual(select(rows, h, 3, DAY), [2, 9, 7]);
  assert.deepEqual(select(rows, h, 3, DAY, 'new'), [7]);
  assert.deepEqual(select(rows, h, 10, DAY), [2, 9, 11, 0, 7, 12]);
  assert.deepEqual(select(rows, h, 1, DAY), [2]);
  assert.deepEqual(select(rows, h, 0, DAY), []);
  assert.deepEqual(select([], h, 3, DAY), []);
  assert.throws(() => select(rows, h, -1));
  assert.throws(() => select(rows, h, 3, DAY, 'bad'));
});

test('初回正解から24時間。期限ちょうどを含み、1・3・7・14日で上限', () => {
  let h = record(null, 1, false, 0);
  assert.equal(h.due, DAY);
  assert.ok(!core.needsReview(h, DAY - 1));
  assert.ok(core.needsReview(h, DAY));
  assert.ok(!record(h, 1, false, DAY - 1).learned);
  for (const days of [3, 7, 14, 14, 14]) {
    const old = Object.freeze(h);
    h = record(old, 1, false, old.due);
    assert.equal(h.due - h.t, days * DAY);
    assert.ok(h.learned && core.validHistory(h));
  }
  for (const [k, flag, last] of [
    [1, true, 'unsure'],
    [2, false, 'wrong'],
    [3, true, 'unsure'],
    [4, true, 'unknown'],
  ]) {
    const next = record(h, k, flag, h.due);
    assert.equal(next.ok, h.ok + Number(k === 1));
    assert.equal(next.last, last);
    assert.equal(next.choice, k);
    assert.equal(next.streak, 0);
    assert.equal(next.since, undefined);
    assert.equal(next.learned, false);
    assert.equal(next.t, next.due);
    assert.equal(record(next, 1, false, h.due + DAY).learned, false);
  }
  for (const k of [0, 1.5, 5, '1', null]) assert.throws(() => record(null, k));
});

test('採点・中断・再開は入力を変更せず、二重回答と二重送りを防ぐ', () => {
  const h = { 0: record(null, 2, false, 0), 2: record(null, 1, false, 0) };
  let r = createRun([0, 2, 7], () => 0);
  assert.deepEqual(r.orders, Array(3).fill([2, 3, 1]));
  for (const k of [1, 1, 4]) {
    assert.ok(validRun(r, ids));
    assert.equal(advance(r), null);
    const old = JSON.stringify([r, h]);
    const g = grade(r, h, k, k === 4, DAY);
    assert.equal(JSON.stringify([r, h]), old);
    assert.ok(validRun(g.run, ids));
    h[g.id] = g.entry;
    r = JSON.parse(JSON.stringify(g.run));
    assert.equal(grade(r, h, 2), null);
    r = advance(r);
  }
  assert.deepEqual(r.recovered, [0]);
  assert.deepEqual(r.gains, [2]);
  assert.equal(r.flags[2], false);
  assert.equal(core.score(r), 2);
  assert.equal(grade(r, h, 1), null);
  assert.ok(validRun(r, ids));
  assert.deepEqual(stats(rows, h, DAY), {
    total: 6,
    seen: 3,
    attempts: 5,
    correct: 3,
    due: 1,
    learned: 1,
    checking: 1,
  });
});

test('旧形式を読み込み、壊れたセットと不正な学習履歴を拒否', () => {
  const run = {
    ids: [0, 2, 7],
    orders: [
      [1, 2, 3],
      [2, 1, 3],
      [3, 2, 1],
    ],
    pos: 0,
    answers: [2],
  };
  assert.ok(validRun(run, ids));
  for (const invalid of [
    { ids: [0, 0, 7] },
    { ids: [0, 1, 7] },
    { pos: -1 },
    { pos: 2 },
    { answers: [1, 2] },
    { answers: [5] },
    { orders: null },
    { orders: [[2, 2, 3], ...run.orders.slice(1)] },
    { flags: { 1: true } },
    { flags: { 0: 'no' } },
    { gains: [999] },
    { recovered: {} },
  ])
    assert.equal(validRun({ ...run, ...invalid }, ids), false);
  assert.throws(() => createRun([1, 1]));
  const old = { n: 1, ok: 0, t: 10, due: 10, streak: 0 };
  assert.ok(core.validHistory(old));
  for (const invalid of [
    { n: 0.5 },
    { ok: 2 },
    { streak: 1 },
    { t: -1 },
    { due: null },
    { learned: 'yes' },
    { choice: 5 },
  ]) {
    assert.equal(core.validHistory({ ...old, ...invalid }), false);
  }
});

test('全729通りの履歴の組合せで同一セット内に重複がなく、学習範囲を守る', () => {
  for (let i = 0; i < 3 ** rows.length; i++) {
    const h = {};
    rows.forEach(({ id }, j) => {
      const type = Math.floor(i / 3 ** j) % 3;
      if (type) h[id] = record(null, type, false, j);
    });
    for (const mode of ['mix', 'new', 'review']) {
      const picked = select(rows, h, 3, DAY, mode);
      const fresh = rows.filter(({ id }) => !h[id]).length;
      assert.equal(picked.length, mode === 'new' ? Math.min(fresh, 3) : 3);
      assert.ok(picked.every((id) => ids.has(id)));
      assert.equal(new Set(picked).size, picked.length);
      if (mode === 'new') assert.ok(picked.every((id) => !h[id]));
      if (mode === 'mix' && fresh) assert.ok(picked.some((id) => !h[id]));
      if (mode === 'review') {
        const due = rows.filter((q) => core.needsReview(h[q.id], DAY)).length;
        assert.equal(picked.filter((id) => core.needsReview(h[id], DAY)).length, Math.min(3, due));
      }
    }
  }
});
