'use strict';
// Shared by DLE and 知財びより. No DOM, storage or external dependencies.
// IDs are stable, and choices are 1-based (1 = correct, 4 = don't know).
const LearningCore = (() => {
  const DAY = 86_400_000;
  const intervals = [0, 1, 3, 7, 14];
  const isChoice = (v) => Number.isInteger(v) && v >= 1 && v <= 4;
  const natural = (v) => Number.isSafeInteger(v) && v >= 0;
  const needsReview = (entry, now = Date.now()) => !!entry && (!entry.streak || entry.due <= now);

  function validHistory(entry) {
    return (
      !!entry &&
      ['n', 'ok', 'streak', 't', 'due'].every((k) => natural(entry[k])) &&
      entry.ok <= entry.n &&
      entry.streak <= entry.ok &&
      (entry.since == null || natural(entry.since)) &&
      (entry.learned == null || typeof entry.learned === 'boolean') &&
      (entry.last == null || ['correct', 'wrong', 'unsure', 'unknown'].includes(entry.last)) &&
      (entry.choice == null || isChoice(entry.choice))
    );
  }

  // The input order breaks ties and controls the sequence of new material.
  function select(rows, history, size, now = Date.now(), mode = 'mix') {
    if (!natural(size) || !['mix', 'review', 'new'].includes(mode))
      throw Error('出題条件が不正です');
    const fresh = [],
      review = [],
      later = [];
    for (const { id } of rows) {
      const a = history[id];
      if (!a) fresh.push(id);
      else if (needsReview(a, now)) review.push(id);
      else later.push(id);
    }
    if (mode === 'new') return fresh.slice(0, size);
    const byDate = (a, b) => history[a].due - history[b].due;
    review.sort(
      (a, b) => Number(!!history[a].streak) - Number(!!history[b].streak) || byDate(a, b),
    );
    later.sort(byDate);
    const limit = mode === 'mix' && fresh.length && size > 1 ? size - 1 : size;
    return [...review.slice(0, limit), ...fresh, ...review.slice(limit), ...later].slice(0, size);
  }

  function record(old, k, unsure = false, now = Date.now()) {
    if (!isChoice(k) || !natural(now)) throw Error('回答が不正です');
    const h = { n: 0, ok: 0, streak: 0, ...old, t: now, choice: k };
    h.n++;
    if (k === 1) h.ok++;
    h.last = k === 4 ? 'unknown' : unsure ? 'unsure' : k === 1 ? 'correct' : 'wrong';
    if (h.last === 'correct') {
      h.streak++;
      h.since ??= now;
      h.learned = now - h.since >= DAY;
    } else {
      h.streak = 0;
      delete h.since;
      h.learned = false;
    }
    h.due = now + intervals[Math.min(h.streak, intervals.length - 1)] * DAY;
    return h;
  }

  function orderChoices(random) {
    const a = [1, 2, 3];
    for (let i = 2; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function createRun(ids, random = Math.random) {
    if (!ids.length || !ids.every(natural) || new Set(ids).size !== ids.length)
      throw Error('出題IDが不正です');
    return { ids: [...ids], pos: 0, answers: [], orders: ids.map(() => orderChoices(random)) };
  }
  function validRun(r, allowed, max = 10) {
    if (!r || !Array.isArray(r.ids) || !r.ids.length || r.ids.length > max) return false;
    const { ids, pos, orders, answers } = r;
    return (
      new Set(ids).size === ids.length &&
      ids.every((id) => natural(id) && allowed.has(id)) &&
      natural(pos) &&
      pos <= ids.length &&
      Array.isArray(orders) &&
      orders.length === ids.length &&
      orders.every(
        (a) => Array.isArray(a) && a.length === 3 && [1, 2, 3].every((k) => a.includes(k)),
      ) &&
      Array.isArray(answers) &&
      [pos, pos + 1].includes(answers.length) &&
      answers.length <= ids.length &&
      answers.every(isChoice) &&
      (r.unsure == null || typeof r.unsure === 'boolean') &&
      (r.flags == null ||
        (typeof r.flags === 'object' &&
          Object.entries(r.flags).every(
            ([key, v]) =>
              /^(0|[1-9]\d*)$/.test(key) && Number(key) < answers.length && typeof v === 'boolean',
          ))) &&
      ['recovered', 'gains'].every(
        (key) =>
          r[key] == null || (Array.isArray(r[key]) && r[key].every((id) => ids.includes(id))),
      )
    );
  }

  // Return a new run and a single history update. Duplicate clicks are no-ops.
  function grade(run, history, k, unsure = false, now = Date.now()) {
    if (!run || run.pos >= run.ids.length || run.pos !== run.answers.length || !isChoice(k))
      return null;
    const id = run.ids[run.pos],
      old = history[id];
    const uncertain = k !== 4 && !!unsure;
    const entry = record(old, k, uncertain, now);
    const next = {
      ...run,
      answers: [...run.answers, k],
      unsure: false,
      flags: { ...run.flags, [run.pos]: uncertain },
    };
    if (old?.n && !old.streak && entry.last === 'correct')
      next.recovered = [...(run.recovered || []), id];
    if (!old?.learned && entry.learned) next.gains = [...(run.gains || []), id];
    return { id, entry, run: next };
  }
  function advance(run) {
    if (!run || run.answers.length !== run.pos + 1 || run.pos >= run.ids.length) return null;
    return { ...run, pos: run.pos + 1 };
  }
  function score(run) {
    return run.answers.filter((k) => k === 1).length;
  }
  function stats(rows, history, now = Date.now()) {
    const result = {
      total: rows.length,
      seen: 0,
      attempts: 0,
      correct: 0,
      due: 0,
      learned: 0,
      checking: 0,
    };
    for (const { id } of rows) {
      const h = history[id];
      if (!h) continue;
      result.seen++;
      result.attempts += h.n;
      result.correct += h.ok;
      if (needsReview(h, now)) result.due++;
      if (h.learned) result.learned++;
      else if (h.since != null) result.checking++;
    }
    return result;
  }
  return Object.freeze({
    DAY,
    select,
    needsReview,
    record,
    validHistory,
    createRun,
    validRun,
    grade,
    advance,
    score,
    stats,
  });
})();
if (typeof module !== 'undefined') module.exports = LearningCore;
