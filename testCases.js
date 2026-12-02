/**
 * 課題 §6 テストケース（10件）を Apps Script 上で実行する
 *
 * 使い方：エディタで関数「runTestCases」を選んで実行し、実行ログを確認する。
 * 予約2 は #7 でキャンセルされるため、#3〜#6 を先に、#7 を最後に実行する。
 * 実行するとシートが書き換わる（予約1・2 が CANCELED、cancellations に2行）。
 * やり直すときは「resetTestData」を実行して §3 のテストデータの状態に戻す。
 */
function runTestCases() {
  var OK = 'キャンセルしました。';
  var cases = [
    { no: 2, args: [99, 3, '設備点検のため'],        expect: { ok: false, message: '対象の予約が見つかりません。' } },
    { no: 3, args: [2, 1, '設備点検のため'],         expect: { ok: false, message: '代理キャンセルの権限がありません。' } },
    { no: 4, args: [2, 3, ''],                      expect: { ok: false, message: '代理キャンセルの理由を入力してください。' } },
    { no: 5, args: [2, 3, '   '],                   expect: { ok: false, message: '代理キャンセルの理由を入力してください。' } },
    { no: 6, args: [2, 3, 'あ'.repeat(201)],        expect: { ok: false, message: '理由は200文字以内で入力してください。' } },
    { no: 8, args: [3, 3, '設備点検のため'],         expect: { ok: false, message: 'この予約はキャンセルできる状態ではありません。' } },
    { no: 9, args: [4, 3, '設備点検のため'],         expect: { ok: false, message: 'この予約はキャンセルできる状態ではありません。' } },
    { no: 1, args: [1, 3, '来客のため'],             expect: { ok: true,  message: OK } },
    { no: 7, args: [2, 3, 'あ'.repeat(200)],        expect: { ok: true,  message: OK } }
  ];

  var passed = 0;
  var total = cases.length + 1; // #10 を含む
  cases.forEach(function (c) {
    var actual = cancelByAdmin(c.args[0], c.args[1], c.args[2]);
    var pass = actual.ok === c.expect.ok && actual.message === c.expect.message;
    if (pass) passed++;
    Logger.log('%s #%s 入力(予約%s, 実行者%s, 理由%s文字) → %s',
      pass ? 'OK' : 'NG', c.no, c.args[0], c.args[1], String(c.args[2]).length, JSON.stringify(actual));

    // #10：#1 の実行直後に cancellations の最終行を確認する
    if (c.no === 1) {
      var rows = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('cancellations').getDataRange().getValues();
      var last = rows[rows.length - 1];
      var pass10 = rows.length === 2 && Number(last[1]) === 1 && last[4] === true && last[5] === '来客のため';
      if (pass10) passed++;
      Logger.log('%s #10 cancellations 最終行 → %s', pass10 ? 'OK' : 'NG', JSON.stringify(last));
    }
  });
  Logger.log('%s/%s 件 合格', passed, total);
}

/**
 * テストデータを §3 の状態に戻す（予約1・2 を BOOKED に戻し、cancellations を見出しだけにする）
 */
function resetTestData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var reservations = ss.getSheetByName('reservations');
  reservations.getRange(2, 6).setValue('BOOKED'); // 予約1
  reservations.getRange(3, 6).setValue('BOOKED'); // 予約2

  var cancellations = ss.getSheetByName('cancellations');
  var lastRow = cancellations.getLastRow();
  if (lastRow > 1) cancellations.deleteRows(2, lastRow - 1);
  Logger.log('テストデータを §3 の状態に戻しました。');
}
