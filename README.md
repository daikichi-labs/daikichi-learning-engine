# Daikichi Learning Engine

三択教材を登録し、分野・難易度・出題数を選んで学習できるブラウザ用の試作版。サンプルは「知財びより」4分野48問です。法律以外の教材にも使えます。

## 起動

リポジトリの index.html をダウンロードしてブラウザで開きます。安定して記録を保存する場合は同じURLを使ってください。ローカルサーバーを使う場合は、このディレクトリで `python3 -m http.server 8090 --bind 127.0.0.1` を実行し、http://127.0.0.1:8090/ を開きます。

- 学習画面では3問・5問・10問を選べます。問題が不足するときは対象の全問を出します。前回の誤答と復習期限が来た問題を優先し、新しい問題を最大枠の中に少なくとも1問入れます。
- 問題管理で分野名や難易度を自由に入力できます。出典・原文・用語は任意です。問題文や選択肢の変更時には対象の履歴をリセットします。
- データ管理でUTF-8のCSVを出力し、同じ列順で新しいIDの問題を追加できます。既存と完全一致する行は無視し、重複IDの上書きは拒否します。数式に見えるセルの先頭には出力時にアポストロフィを付け、取り込み時に外します。
- バックアップは問題と履歴と進行中のセットをまとめたJSONです。信頼できるファイルを復元前に確認してください。
- 旧版の知財びよりの履歴を移す場合、元のサイトを開いたブラウザの開発者ツールのストレージで localStorage の chizai の値だけをJSONファイルに保存して取り込みます。元の問題IDと選択肢が一致する場合のみ対応。日別カレンダーやキャラクターの情報は移行対象外です。

## 保存先と公開範囲

管理画面は個人向けのローカル編集機能です。認証・共有DB・自動同期はありません。問題変更と学習記録はブラウザの dle-v1 に保存します。公開中の知財びよりとは別々です。端末移行やブラウザデータの消去前にバックアップしてください。リポジトリは公開されているため、個人のバックアップや社内教材をコミットしないでください。

## 開発

Node.js 20以上を推奨。追加パッケージは不要です。

- learning-core.js は「知財びより」と共用する学習ロジックの原本です。採点・復習間隔・選問・定着の集計・中断セットの検査を扱います。HTMLや通信、端末の保存領域に依存しません。
- engine.js は共通部品を読み込み、教材検査とCSV処理を加えます。
- ui.js は学習、作問、履歴保存を担当します。page.html は画面のテンプレートです。
- bank.json は初期教材です。出典は[知財びより](https://github.com/daikichi-labs/chizai-biyori)と[e-Gov法令検索](https://laws.e-gov.go.jp/)です。原文は2026年12月28日の取り込み分で、改行や表記の整形を含みます。
- `node build.js` で配布用の index.html を再生成します。`node build.js --check` と `node test.js` で整合性と動作を確認できます。
- 画面のテストはPython版PlaywrightとChromiumを用意して `python3 browser.py` を実行します。

## 共通部品の使い方

Node.js では次のように使います。ブラウザでは learning-core.js を先に読み込むと `LearningCore` を使えます。履歴と出題中のセットの保存はアプリ側が担当します。

```js
const core = require('./learning-core');
const pool = [{ id: 0 }, { id: 7 }, { id: 10 }];
const history = {};
const ids = core.select(pool, history, 3, Date.now(), 'mix');
const run = core.createRun(ids);
const result = core.grade(run, history, 1, false);
if (result) {
  history[result.id] = result.entry;
  const next = core.advance(result.run);
  console.log(next.pos, core.stats(pool, history));
}
```

- 一つの教材内でIDは一意な非負整数です。同順位の場合、配列の先頭から選びます。`mix` は未挑戦の枠を残し、`review` は復習優先、`new` は未挑戦だけを選びます。
- 問題ごとに選択肢の順番を保持します。回答は元の選択肢番号で、1 が正解、2・3 が誤答、4 が「わからない」です。表示上の順番と区別してください。
- `grade` は更新後のセットと1問分の記録を返します。更新後のセットに対して再度採点すると `null` になります。回答済みのときだけ `advance` で次に進みます。`pos === ids.length` で終了です。
- `node --test learning-core.test.js` だけで共通部品を検査できます。配布先の知財びよりではこの2ファイルを同じコミットから固定して取り込みます。変更はここで行い、利用側でもテストしてから反映します。ブラウザでの外部スクリプト取得は不要です。

## 自動テスト

GitHub Actions の [DLE tests](https://github.com/daikichi-labs/daikichi-learning-engine/actions/workflows/test.yml) が push とプルリクエストで実行されます。Actions 画面から手動実行もできます。

ローカルでの確認手順

```sh
node build.js --check
node --test learning-core.test.js
node test.js
python3 -m pip install playwright==1.55.0
python3 -m playwright install chromium
python3 browser.py
```

生成HTMLの一致、教材構造、復習間隔、CSV、ブラウザ操作、保存と復元を確認します。法令の解釈や正答そのものの妥当性は別途レビューが必要です。
