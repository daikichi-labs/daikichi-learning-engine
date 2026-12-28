'use strict';
const Engine = (() => {
  const day = 86400000;
  function check(ok, msg) {
    if (!ok) throw Error(msg);
  }
  function validate(rows) {
    const ids = new Set(),
      prompts = new Set();
    for (const [i, q] of rows.entries()) {
      const at = '問題 ' + (i + 1) + '　';
      check(
        Number.isSafeInteger(q.id) && q.id >= 0 && !ids.has(q.id),
        at + 'IDが不正または重複しています',
      );
      ids.add(q.id);
      for (const key of [
        'subject',
        'level',
        'prompt',
        'answer',
        'wrong1',
        'wrong2',
        'explanation',
      ])
        check(
          typeof q[key] === 'string' && q[key].trim() !== '',
          at + key + ' を確認してください',
        );
      check(!prompts.has(q.prompt.trim()), at + '問題文が重複しています');
      prompts.add(q.prompt.trim());
      check(
        new Set([q.answer, q.wrong1, q.wrong2].map((x) => x.trim())).size === 3,
        at + '選択肢が重複しています',
      );
    }
    return rows;
  }
  function select(rows, h, size, now = Date.now()) {
    const fresh = [],
      review = [],
      later = [];
    for (const { id } of rows) {
      const a = h[id];
      if (!a) fresh.push(id);
      else if (!a.streak || a.due <= now) review.push(id);
      else later.push(id);
    }
    review.sort(
      (a, b) =>
        Number(!!h[a].streak) - Number(!!h[b].streak) || h[a].due - h[b].due,
    );
    later.sort((a, b) => h[a].due - h[b].due);
    const limit = fresh.length && size > 1 ? size - 1 : size;
    return [
      ...review.slice(0, limit),
      ...fresh,
      ...review.slice(limit),
      ...later,
    ].slice(0, size);
  }
  function record(old, k, unsure = false, now = Date.now()) {
    check([1, 2, 3, 4].includes(k), '回答が不正です');
    const h = { n: 0, ok: 0, streak: 0, ...old, t: now };
    h.n++;
    if (k === 1) h.ok++;
    h.last =
      k === 4 ? 'unknown' : unsure ? 'unsure' : k === 1 ? 'correct' : 'wrong';
    if (h.last === 'correct') {
      h.streak++;
      h.since ??= now;
      h.learned = now - h.since >= day;
    } else {
      h.streak = 0;
      delete h.since;
      h.learned = false;
    }
    h.due = now + [0, 1, 3, 7, 14][Math.min(h.streak, 4)] * day;
    return h;
  }
  const fields = [
    'id',
    'subject',
    'level',
    'prompt',
    'answer',
    'wrong1',
    'wrong2',
    'explanation',
    'topic',
    'source',
    'original',
    'terms',
  ];
  function csv(rows) {
    return (
      '\ufeff' +
      [fields, ...rows.map((q) => fields.map((k) => q[k] ?? ''))]
        .map((row) =>
          row
            .map((v) => {
              const text = String(v);
              return (
                '"' +
                (/^[\s]*[=+@'-]/.test(text) ? "'" : '') +
                text.replaceAll('"', '""') +
                '"'
              );
            })
            .join(','),
        )
        .join('\r\n')
    );
  }
  function parse(text) {
    const rows = [];
    let row = [],
      v = '',
      quoted = false,
      end = false;
    text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') v += c;
        else if (text[i + 1] === '"') {
          v += '"';
          i++;
        } else {
          quoted = false;
          end = true;
        }
      } else if (c === ',' || c === '\n') {
        row.push(v);
        v = '';
        end = false;
        if (c === '\n') {
          if (row.length > 1 || row[0]) rows.push(row);
          row = [];
        }
      } else {
        check(!end, '閉じ引用符の後に余分な文字があります');
        if (c === '"') {
          check(!v, '引用符が不正です');
          quoted = true;
        } else v += c;
      }
    }
    check(!quoted, '引用符が閉じていません');
    const header = rows.shift();
    check(
      header && header.join(',') === fields.join(',') && rows.length,
      '書き出しと同じ列名・順序のCSVを使用してください',
    );
    return validate(
      rows.map((r, i) => {
        check(
          r.length === fields.length && /^\d+$/.test(r[0]),
          i + 2 + '行付近の列数またはIDが不正です',
        );
        return Object.fromEntries(
          fields.map((key, j) => [
            key,
            j ? r[j].replace(/^'(?=\s*[=+@'-])/, '') : Number(r[j]),
          ]),
        );
      }),
    );
  }
  return { validate, select, record, csv, parse, fields, check };
})();
if (typeof module !== 'undefined') module.exports = Engine;
