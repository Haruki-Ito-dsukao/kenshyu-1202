// cancelByAdmin.js を、スプレッドシートの代わりのダミーで動かして確認する
// 実行：node test/cancelByAdmin.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

function makeSheet(name, rows) {
  return {
    rows,
    getName: () => name,
    getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
    getRange: (row, col) => ({ setValue: v => { rows[row - 1][col - 1] = v; } }),
    appendRow: r => { rows.push(r); }
  };
}

function setup() {
  const sheets = {
    users: makeSheet('users', [
      ['id', 'name', 'status', 'role'],
      [1, '総務 太郎', 'ACTIVE', 'ADMIN'],
      [2, '一般 花子', 'ACTIVE', 'MEMBER'],
      [3, '一般 次郎', 'ACTIVE', 'MEMBER']
    ]),
    reservations: makeSheet('reservations', [
      ['id', 'room_id', 'start_at', 'end_at', 'user_id', 'status', 'created_at'],
      [1, 1, new Date(2026, 11, 3, 10), new Date(2026, 11, 3, 11), 2, 'BOOKED', new Date()],
      [2, 1, new Date(2026, 11, 3, 13), new Date(2026, 11, 3, 14), 2, 'IN_USE', new Date()],
      [3, 2, new Date(2026, 11, 3, 10), new Date(2026, 11, 3, 11), 3, 'USED', new Date()],
      [4, 2, new Date(2026, 11, 3, 13), new Date(2026, 11, 3, 14), 3, 'CANCELED', new Date()],
      [5, 3, new Date(2026, 11, 3, 10), new Date(2026, 11, 3, 11), 3, 'AUTO_CANCELED', new Date()],
      // 24 時間以内に始まる予約（代理なら取り消せる）
      [6, 3, new Date(Date.now() + 60 * 60 * 1000), new Date(Date.now() + 2 * 60 * 60 * 1000), 2, 'BOOKED', new Date()]
    ]),
    cancellations: makeSheet('cancellations', [
      ['id', 'reservation_id', 'canceled_by', 'canceled_at', 'is_proxy', 'reason'],
      [7, 4, 3, new Date(), false, '']
    ])
  };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null }) },
    Date, Number, String, Array, isFinite
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'cancelByAdmin.js'), 'utf8'), ctx);
  return { sheets, cancelByAdmin: ctx.cancelByAdmin };
}

const NG = m => ({ ok: false, message: m });
const tests = [];
const t = (name, fn) => tests.push([name, fn]);

t('判定1：予約 ID 未指定', () => {
  const { cancelByAdmin } = setup();
  for (const id of [undefined, null, '', '  ']) {
    assert.deepStrictEqual({ ...cancelByAdmin(id, 1, '理由') }, NG('対象の予約が見つかりません。'));
  }
});
t('判定1：該当する予約が無い', () => {
  const { cancelByAdmin } = setup();
  assert.deepStrictEqual({ ...cancelByAdmin(99, 1, '理由') }, NG('対象の予約が見つかりません。'));
  assert.deepStrictEqual({ ...cancelByAdmin('abc', 1, '理由') }, NG('対象の予約が見つかりません。'));
});
t('判定2：実行者が MEMBER／存在しない', () => {
  const { cancelByAdmin } = setup();
  assert.deepStrictEqual({ ...cancelByAdmin(1, 2, '理由') }, NG('代理キャンセルの権限がありません。'));
  assert.deepStrictEqual({ ...cancelByAdmin(1, 99, '理由') }, NG('代理キャンセルの権限がありません。'));
  assert.deepStrictEqual({ ...cancelByAdmin(1, '', '理由') }, NG('代理キャンセルの権限がありません。'));
});
t('判定3：理由が未入力・空白のみ', () => {
  const { cancelByAdmin } = setup();
  for (const r of [undefined, null, '', '   ', '　\t ']) {
    assert.deepStrictEqual({ ...cancelByAdmin(1, 1, r) }, NG('代理キャンセルの理由を入力してください。'));
  }
});
t('判定4：理由が 200 文字超（前後の空白は数えない）', () => {
  const { cancelByAdmin } = setup();
  assert.deepStrictEqual({ ...cancelByAdmin(1, 1, 'あ'.repeat(201)) }, NG('理由は200文字以内で入力してください。'));
});
t('判定4 境界：ちょうど 200 文字＋前後の空白は成功', () => {
  const { cancelByAdmin } = setup();
  assert.deepStrictEqual({ ...cancelByAdmin(1, 1, '  ' + 'あ'.repeat(200) + '  ') }, { ok: true, message: 'キャンセルしました。' });
});
t('判定5：BOOKED 以外は取り消せない', () => {
  const { cancelByAdmin } = setup();
  for (const id of [2, 3, 4, 5]) {
    assert.deepStrictEqual({ ...cancelByAdmin(id, 1, '理由') }, NG('この予約はキャンセルできる状態ではありません。'));
  }
});
t('判定順序：複数該当なら上の判定を返す', () => {
  const { cancelByAdmin } = setup();
  assert.deepStrictEqual({ ...cancelByAdmin(99, 2, '') }, NG('対象の予約が見つかりません。'));
  assert.deepStrictEqual({ ...cancelByAdmin(2, 2, '') }, NG('代理キャンセルの権限がありません。'));
  assert.deepStrictEqual({ ...cancelByAdmin(2, 1, '') }, NG('代理キャンセルの理由を入力してください。'));
  assert.deepStrictEqual({ ...cancelByAdmin(2, 1, 'あ'.repeat(201)) }, NG('理由は200文字以内で入力してください。'));
});
t('失敗したときはシートを変えない', () => {
  const { sheets, cancelByAdmin } = setup();
  const before = JSON.stringify([sheets.reservations.rows, sheets.cancellations.rows]);
  cancelByAdmin(1, 2, '理由');
  cancelByAdmin(1, 1, '');
  cancelByAdmin(2, 1, '理由');
  assert.strictEqual(JSON.stringify([sheets.reservations.rows, sheets.cancellations.rows]), before);
});
t('成功：状態が CANCELED になり、実行者・日時・理由・代理区分を記録（ID は文字列でも可）', () => {
  const { sheets, cancelByAdmin } = setup();
  const before = Date.now();
  assert.deepStrictEqual({ ...cancelByAdmin('1', '1', '  設備点検のため  ') }, { ok: true, message: 'キャンセルしました。' });
  assert.strictEqual(sheets.reservations.rows[1][5], 'CANCELED');
  const rec = sheets.cancellations.rows[2];
  assert.strictEqual(rec[0], 8);           // 最大 ID ＋ 1
  assert.strictEqual(rec[1], 1);           // reservation_id（数値）
  assert.strictEqual(rec[2], 1);           // canceled_by（数値）
  assert.ok(rec[3] instanceof Date && rec[3].getTime() >= before);
  assert.strictEqual(rec[4], true);        // is_proxy
  assert.strictEqual(rec[5], '設備点検のため');
  // 同じ予約をもう一度は取り消せない
  assert.deepStrictEqual({ ...cancelByAdmin(1, 1, '理由') }, NG('この予約はキャンセルできる状態ではありません。'));
});
t('成功：24 時間前を過ぎた予約も代理キャンセルできる', () => {
  const { sheets, cancelByAdmin } = setup();
  assert.deepStrictEqual({ ...cancelByAdmin(6, 1, '急な設備不良') }, { ok: true, message: 'キャンセルしました。' });
  assert.strictEqual(sheets.reservations.rows[6][5], 'CANCELED');
});

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log('OK   ' + name); }
  catch (e) { failed++; console.log('NG   ' + name + '\n     ' + e.message); }
}
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
