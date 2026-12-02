# 会議室予約システム：総務部管理者による代理キャンセル

「会議室予約システム 要件定義書 v1.0」のうち、**総務部管理者による代理キャンセル** を Google Apps Script で実装したものです。

## ファイル

| ファイル | 内容 |
|---|---|
| `cancelByAdmin.js` | 代理キャンセル `cancelByAdmin(reservationId, executorId, reason)` |
| `testCases.js` | 課題 §6 のテストケース10件を Apps Script 上で実行する `runTestCases()`、テストデータを戻す `resetTestData()` |
| `appsscript.json` | Apps Script の設定（V8・Asia/Tokyo） |
| `test/cancelByAdmin.test.js` | スプレッドシートの代わりにダミーを使った確認用テスト（Node.js、Apps Script には送らない） |
| `.clasp.json` / `.claspignore` | clasp でスプレッドシートに紐づいた Apps Script へ反映するための設定 |

## 動かし方

1. スプレッドシートに `rooms` / `users` / `reservations` / `cancellations` の4シートを作り、課題 §3 のテストデータを入れる（1行目は見出し）。
2. スプレッドシートの「拡張機能 → Apps Script」に `cancelByAdmin.js` と `testCases.js` を置く（`clasp push` でも可）。
3. エディタで関数を実行する。

```js
cancelByAdmin(1, 3, '来客のため');
// → { ok: true,  message: 'キャンセルしました。' }
cancelByAdmin(2, 1, '来客のため');   // 1 は MEMBER
// → { ok: false, message: '代理キャンセルの権限がありません。' }
```

### テストケース（課題 §6）の実行

1. エディタで `runTestCases` を実行し、実行ログを確認する（#3〜#6 を #7 より先に実行する順番にしてある）。
2. やり直すときは `resetTestData` を実行する（予約1・2 を `BOOKED` に戻し、`cancellations` を見出しだけにする）。

### Node.js での確認

```
node test/cancelByAdmin.test.js
```

## 要件との対応

| 要件 | 実装 |
|---|---|
| 管理者（role が ADMIN）は他の社員の予約をキャンセルできる | `users.role` が `ADMIN` なら実行できる |
| 24時間前を過ぎた予約も代理キャンセルできる | 時刻による判定をしない |
| 理由の入力を必須とする | 判定3 |
| 実行者・実行日時・理由・本人か代理かの区分を記録 | `cancellations` に `canceled_by` / `canceled_at` / `reason` / `is_proxy=true` を1行追加 |
| 状態は「キャンセル済」 | `reservations.status` を `CANCELED` にする |
| 利用中・利用済・キャンセル済は不可 | 判定5（`BOOKED` 以外はすべて不可。自動キャンセル済も含む） |
| 判定順序とメッセージ | 上から順に判定し、文言は句点まで一致 |
| 入力値の扱い | 理由は前後の空白を除いてから判定。空白のみは未入力。IDは数値として比較 |

検証をすべて終えてから、最後に書き込みます。失敗した場合、シートは変わりません。

## 未決事項（判断に迷ったため、書かれている範囲だけを実装したもの）

1. **実行者の在籍状態**：role が ADMIN でも、status が LEAVE / RETIRED の場合の扱いが書かれていません（テストデータの久保田は RETIRED かつ ADMIN）。判定表のとおり role だけで判定しているため、退職者でも代理キャンセルできます。
2. **実行者IDが users に存在しない場合**：判定表に該当する行がありません。「role が ADMIN でない」とみなし、「代理キャンセルの権限がありません。」を返しています。
3. **管理者が自分の予約を代理キャンセルした場合**：機能要件は「他の社員の予約」とありますが、判定表に「自分の予約は不可」は無いため、判定は追加していません。この場合も `is_proxy=true` で記録されます。
4. **保存する理由**：判定は前後の空白を除いた値で行うと書かれていますが、保存する値は書かれていません。前後の空白を除いた値を保存しています。
5. **文字数の数え方**：絵文字などの扱いが書かれていません。1文字を1文字として数えています（`Array.from(...).length`）。
6. **cancellations.id の採番**：方法が書かれていません。既存の最大ID＋1（データが無ければ1）としています。
7. **同時実行の排他制御**：リスク欄の LockService は「登録処理」についての記載のため、代理キャンセルには入れていません。同じ予約を2人の管理者が同時に取り消すと、cancellations に2行記録される可能性があります。
8. **途中で失敗した場合**：status の更新後に cancellations への追記が失敗すると、記録が残らない可能性があります。対処は要件に書かれていないため、実装していません。
9. **画面**：代理キャンセルの操作画面については書かれていないため、関数のみを実装しています。
