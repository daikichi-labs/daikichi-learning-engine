'use strict';
const $ = (s) => document.querySelector(s),
  main = $('main'),
  key = 'dle-v1';
const seed = JSON.parse($('#bank').textContent);
const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const { check } = Engine;
let db = {
    version: 1,
    rows: seed,
    h: {},
    run: null,
    next: Math.max(...seed.map((q) => q.id)) + 1,
  },
  tab = 0,
  search = '',
  subject = '',
  level = '',
  limit = 3,
  editable = null;
function notify(text) {
  $('#msg').textContent = text;
}
function validateState(d) {
  check(
    d.version === 1 &&
      Array.isArray(d.rows) &&
      d.h &&
      typeof d.h === 'object' &&
      !Array.isArray(d.h),
    'バックアップの形式が違います',
  );
  Engine.validate(d.rows);
  const ids = new Set(d.rows.map((q) => q.id));
  check(
    Number.isSafeInteger(d.next) &&
      d.next >= 0 &&
      d.rows.every((q) => q.id < d.next),
    'ID範囲が不正です',
  );
  for (const [id, h] of Object.entries(d.h)) {
    check(
      ids.has(Number(id)) &&
        String(Number(id)) === id &&
        ['n', 'ok', 'streak', 'due', 't'].every(
          (k) => Number.isSafeInteger(h[k]) && h[k] >= 0,
        ) &&
        h.ok <= h.n &&
        h.streak <= h.ok,
      '学習履歴が不正です',
    );
    check(h.since == null || Number.isSafeInteger(h.since), '日付が不正です');
  }
  const r = d.run;
  if (r) {
    check(
      Array.isArray(r.ids) &&
        r.ids.length > 0 &&
        r.ids.length <= 10 &&
        r.ids.every((id) => ids.has(id)) &&
        new Set(r.ids).size === r.ids.length &&
        Number.isInteger(r.pos) &&
        r.pos >= 0 &&
        r.pos <= r.ids.length,
      '中断データが不正です',
    );
    check(
      r.orders.length === r.ids.length &&
        r.orders.every(
          (a) =>
            Array.isArray(a) &&
            a.length === 3 &&
            [1, 2, 3].every((k) => a.includes(k)),
        ) &&
        [r.pos, r.pos + 1].includes(r.answers.length) &&
        r.answers.length <= r.ids.length &&
        r.answers.every((k) => [1, 2, 3, 4].includes(k)),
      '回答データが不正です',
    );
  }
  return d;
}
let startup = '';
try {
  const raw = localStorage.getItem(key);
  if (raw) db = validateState(JSON.parse(raw));
} catch {
  startup = '保存済みデータを読み込めません。バックアップをご確認ください。';
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(db));
  } catch {
    notify(
      'ブラウザに保存できません。閉じる前にバックアップを保存してください。',
    );
  }
}
function go(i) {
  tab = i;
  notify('');
  editable = null;
  $('nav').innerHTML = ['学習', '問題管理', 'データ管理']
    .map(
      (n, j) =>
        `<button class="${i === j ? 'active' : ''}" onclick="go(${j})">${n}</button>`,
    )
    .join('');
  [home, manage, dataPage][i]();
  window.scrollTo(0, 0);
}
function options(k, selected, all) {
  return `<select aria-label="${all}" onchange="filterBy('${k}',this.value)"><option value="">${all}</option>${[...new Set(db.rows.map((q) => q[k]))].map((v) => `<option value="${esc(v)}" ${selected === v ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
}
function filters() {
  return (
    options('subject', subject, '全分野') + options('level', level, '全難易度')
  );
}
function filterBy(k, v) {
  if (k === 'subject') subject = v;
  else level = v;
  tab === 0 ? home() : manage();
}
function pool() {
  return db.rows.filter(
    (q) => (!subject || subject === q.subject) && (!level || level === q.level),
  );
}
function home() {
  const rows = pool(),
    seen = rows.map((q) => db.h[q.id]).filter(Boolean),
    n = seen.reduce((v, h) => v + h.n, 0),
    ok = seen.reduce((v, h) => v + h.ok, 0);
  const count = Math.min(rows.length, limit);
  main.innerHTML = `<section class="hero"><small>LEARNING　 /　学習セッション</small><h1>${db.run ? '続きから学ぶ' : '今日の学習'}</h1>
 <div class="row">${filters()}<select aria-label="出題数" onchange="limit=Number(this.value);home()">${[3, 5, 10].map((x) => `<option value="${x}" ${x === limit ? 'selected' : ''}>${x}問</option>`).join('')}</select></div>
 <p class="sub">対象 ${rows.length}問　・　復習対象 ${seen.filter((h) => !h.streak || h.due <= Date.now()).length}問</p>
 <div class="row">${db.run ? '<button class="primary" onclick="quiz()">再開する</button>' : ''}
 <button class="${db.run ? '' : 'primary'}" onclick="start()" ${!count ? 'disabled' : ''}>${db.run ? '新しく' : ''}${count}問はじめる</button></div></section>
 <div class="grid">${[
   ['挑戦済み', seen.length + ' / ' + rows.length],
   ['累計回答', n + '問'],
   ['正答率', n ? Math.round((ok / n) * 100) + '%' : '—'],
   ['定着済み', seen.filter((h) => h.learned).length + '問'],
 ]
   .map(
     ([label, v]) =>
       `<div class="box"><small>${label}</small><b>${v}</b></div>`,
   )
   .join('')}</div>
 <section><h2>分野別の進み具合</h2>${[...new Set(db.rows.map((q) => q.subject))]
   .map((name) => {
     const group = db.rows.filter((q) => q.subject === name),
       done = group.filter((q) => db.h[q.id]).length;
     return `<div>${esc(name)}　<small>${done} / ${group.length}問に挑戦</small><progress value="${done}" max="${group.length}"></progress></div>`;
   })
   .join(
     '',
   )}</section><small>このブラウザに保存します。知財びよりの公開版には反映されません。</small>`;
}
function start() {
  if (
    db.run &&
    !confirm('今のセットを終了しますか？ 回答済みの履歴は残ります。')
  )
    return;
  const ids = Engine.select(pool(), db.h, limit);
  if (!ids.length) return;
  db.run = {
    ids,
    pos: 0,
    answers: [],
    orders: ids.map(() => {
      const a = [1, 2, 3];
      for (let i = 2; i; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    }),
  };
  save();
  quiz();
}
const find = (id) => db.rows.find((q) => q.id === id);
function quiz() {
  const r = db.run,
    i = r.pos,
    k = r.answers[i];
  if (i === r.ids.length) {
    main.innerHTML = `<section class="quiz"><h1>${i}問中 ${r.answers.filter((a) => a === 1).length}問正解</h1><p>おつかれさまでした！</p>${r.ids.map((id, j) => `<details><summary>${r.answers[j] === 1 ? '○' : '復習'}　${esc(find(id).topic || find(id).prompt)}</summary>${esc(find(id).answer)}<br>${esc(find(id).explanation)}</details>`).join('')}<button class="primary" onclick="db.run=null;save();go(0)">学習を終える</button></section>`;
    return;
  }
  const q = find(r.ids[i]),
    answers = ['', q.answer, q.wrong1, q.wrong2];
  main.innerHTML = `<section class="quiz"><div class="row"><strong>${esc(q.subject)}　${i + 1} / ${r.ids.length}</strong><button onclick="go(0)">中断する</button></div><progress max="${r.ids.length}" value="${r.answers.length}"></progress><h2>${esc(q.prompt)}</h2>
 ${r.orders[i].map((v) => `<button class="choice ${k ? (v === 1 ? 'right' : v === k ? 'wrong' : '') : ''}" ${k ? 'disabled' : ''} onclick="answer(${v})">${esc(answers[v])}</button>`).join('')}
 ${
   k
     ? `<p><strong>${k === 1 ? '正解！' : '正解は「' + esc(q.answer) + '」'}</strong></p><p>${esc(q.explanation)}</p>${q.terms ? `<details><summary>用語</summary>${esc(q.terms)}</details>` : ''}${q.source || q.original ? `<details><summary>${esc(q.source || '参考資料')}</summary>${esc(q.original)}</details>` : ''}
 <button class="primary" onclick="db.run.pos++;save();quiz()">${i + 1 === r.ids.length ? '結果を見る' : '次の問題へ'}</button>`
     : '<div class="row"><label><input id="unsure" type="checkbox"> 自信なし</label><button onclick="answer(4)">わからない</button></div>'
 }</section>`;
  window.scrollTo(0, 0);
}
function answer(k) {
  const r = db.run;
  if (!r || r.pos !== r.answers.length) return;
  const id = r.ids[r.pos];
  db.h[id] = Engine.record(db.h[id], k, $('#unsure').checked);
  r.answers.push(k);
  save();
  quiz();
}
function manage() {
  main.innerHTML = `<h1>問題管理</h1><div class="row"><button class="primary" onclick="edit()">＋ 問題を追加</button>${filters()}<input type="search" aria-label="問題を検索" placeholder="問題文・論点を検索" value="${esc(search)}" oninput="search=this.value;renderItems()"></div><section id="list"></section>`;
  renderItems();
}
function renderItems() {
  const rows = pool().filter((q) =>
    (q.prompt + ' ' + q.topic).includes(search),
  );
  $('#list').innerHTML =
    `<strong>${rows.length}件</strong>` +
    rows
      .map(
        (q) =>
          `<div class="item"><div><small>#${q.id}　${esc(q.subject)} ・ ${esc(q.level)}</small><br>${esc(q.prompt)}</div><button onclick="edit(${q.id})">編集</button></div>`,
      )
      .join('');
}
const labels = [
  'ID',
  '分野',
  '難易度',
  '問題文',
  '正解',
  '誤答 1',
  '誤答 2',
  '解説',
  '論点名',
  '出典',
  '原文',
  '用語',
];
function edit(id) {
  editable = id;
  const q = find(id) || { subject, level: level || '標準' };
  main.innerHTML = `<section><h2>${id == null ? '新しい問題' : '問題 #' + id}</h2><form>${Engine.fields
    .slice(1)
    .map(
      (f, i) =>
        `<label>${labels[i + 1]} ${i < 7 ? '*' : ''}${['prompt', 'original', 'terms', 'explanation'].includes(f) ? `<textarea name="${f}" ${i < 7 ? 'required' : ''}>${esc(q[f])}</textarea>` : `<input name="${f}" ${i < 7 ? 'required' : ''} value="${esc(q[f])}">`}</label>`,
    )
    .join('')}
 <div class="row"><button class="primary">保存</button><button type="button" onclick="go(1)">戻る</button>${id == null ? '' : '<button type="button" onclick="removeItem()">削除</button>'}</div></form></section>`;
  window.scrollTo(0, 0);
  $('form').onsubmit = (e) => {
    e.preventDefault();
    try {
      const item = {
        ...Object.fromEntries(new FormData(e.target)),
        id: id ?? db.next,
      };
      const rows =
        id == null
          ? [...db.rows, item]
          : db.rows.map((a) => (a.id === id ? item : a));
      Engine.validate(rows);
      if (
        id != null &&
        ['prompt', 'answer', 'wrong1', 'wrong2'].some(
          (f) => q[f] !== item[f],
        ) &&
        !clearHistory(id)
      )
        return;
      if (id == null) db.next++;
      db.rows = rows;
      finish();
    } catch (err) {
      notify(err.message);
      window.scrollTo(0, 0);
    }
  };
}
function clearHistory(id) {
  const active = db.run?.ids.includes(id);
  if (
    (db.h[id] || active) &&
    !confirm('この問題の回答履歴を削除し、この問題を含むセットを終了しますか？')
  )
    return false;
  delete db.h[id];
  if (active) db.run = null;
  return true;
}
function removeItem() {
  if (confirm('この問題を削除しますか？') && clearHistory(editable)) {
    db.rows = db.rows.filter((q) => q.id !== editable);
    finish();
  }
}
function finish() {
  subject = level = search = '';
  go(tab);
  notify('変更しました。');
  save();
}

function download(name, content, type) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(new Blob([content], { type }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function dataPage() {
  main.innerHTML = `<h1>データ管理</h1><p>このブラウザの教材 ${db.rows.length}問が対象です。</p>
 <section><h2>教材の一括登録</h2><p>書き出したCSVをひな形にし、未使用のID（${db.next}以上）で新規問題を追加してください。既存と同じ行は読み飛ばします。</p><button onclick="download('lessons.csv',Engine.csv(db.rows),'text/csv;charset=utf-8')">CSVを書き出す</button><label>CSVから追加<input type="file" accept=".csv" onchange="loadFile(this,'csv')"></label></section>
 <section><h2>バックアップと復元</h2><p>教材・学習履歴・中断中のセットをまとめて保存します。復元すると現在のデータを置き換えます。</p><button onclick="download('dle-backup.json',JSON.stringify(db),'application/json')">バックアップを保存</button><label>JSONから復元<input type="file" accept=".json" onchange="loadFile(this,'backup')"></label></section>
 <section><h2>知財びよりの履歴を引き継ぐ</h2><p>旧版の localStorage の chizai をJSON化したファイルから、初期48問の履歴と中断セットを読み込めます。カレンダーと成長情報は対象外です。</p><input type="file" accept=".json" onchange="loadFile(this,'legacy')"></section>`;
}
function importData(text, kind) {
  if (kind === 'csv') {
    const rows = Engine.parse(text),
      added = [];
    for (const q of rows) {
      const old = find(q.id);
      if (old && Engine.fields.every((f) => (old[f] ?? '') === q[f])) continue;
      check(
        q.id >= db.next,
        'ID ' + q.id + ' は使用済みです。新しいIDを指定してください。',
      );
      added.push(q);
    }
    if (!added.length) {
      notify('追加対象はありません。');
      return;
    }
    const result = Engine.validate([...db.rows, ...added]);
    if (!confirm(added.length + '問を追加しますか？')) return;
    db.rows = result;
    db.next = added.reduce((n, q) => Math.max(n, q.id + 1), db.next);
  } else {
    const data = JSON.parse(text);
    let candidate = data;
    if (kind === 'legacy') {
      check(
        data.h && typeof data.h === 'object' && !data.version && 'run' in data,
        '知財びよりの履歴を選んでください',
      );
      const ids = new Set([
        ...Object.keys(data.h).map(Number),
        ...(data.run?.ids || []),
      ]);
      for (const id of ids) {
        const a = seed.find((q) => q.id === id),
          b = find(id);
        check(
          a &&
            b &&
            ['prompt', 'answer', 'wrong1', 'wrong2'].every(
              (k) => a[k] === b[k],
            ),
          '教材の内容が一致しません',
        );
      }
      candidate = { ...db, h: data.h, run: data.run };
    }
    validateState(candidate);
    if (
      !confirm(
        kind === 'legacy'
          ? '現在の学習履歴と中断セットを置き換えますか？'
          : '現在の教材と履歴を復元ファイルで置き換えますか？',
      )
    )
      return;
    db = candidate;
  }
  finish();
}
async function loadFile(el, kind) {
  const file = el.files[0];
  if (!file) return;
  try {
    importData(await file.text(), kind);
  } catch (e) {
    notify('読み込めません。' + e.message);
  }
  el.value = '';
  window.scrollTo(0, 0);
}
go(0);
if (startup) notify(startup);
