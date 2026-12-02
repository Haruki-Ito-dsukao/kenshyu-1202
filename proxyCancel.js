/**
 * 会議室予約システム 要件定義書 v1.0
 * F-4｜総務部管理者による代理キャンセル
 *
 * シートの列（s7 データ定義）
 *   users         : A id / B name / C status / D role
 *   reservations  : A id / B room_id / C start_at / D end_at / E user_id / F status / G created_at
 *   cancellations : A id / B reservation_id / C canceled_by / D canceled_at / E is_proxy / F reason
 * どのシートも 1 行目は見出し、2 行目からデータ。
 */

var MSG_ = {
  NOT_FOUND:      '対象の予約が見つかりません。',
  NO_PERMISSION:  '代理キャンセルの権限がありません。',
  REASON_EMPTY:   '代理キャンセルの理由を入力してください。',
  REASON_TOO_LONG:'理由は 200 文字以内で入力してください。',
  NOT_CANCELABLE: 'この予約はキャンセルできる状態ではありません。',
  SUCCESS:        'キャンセルしました。'
};

var REASON_MAX_LENGTH_ = 200;

/**
 * 代理キャンセル（F-4）
 *
 * s9 の判定順序どおりに上から判定し、最初に該当したメッセージを返す。
 * 検証をすべて終えてから、最後に書き込む（途中まで書いて失敗しない）。
 *
 * @param {number|string} reservationId 予約 ID
 * @param {number|string} executorId    実行者（総務部管理者）の社員 ID
 * @param {string}        reason        代理キャンセルの理由（必須）
 * @return {{ok: boolean, message: string}}
 */
function proxyCancel(reservationId, executorId, reason) {
  // 判定1：予約 ID が指定されていない／該当する予約が無い
  var reservationSheet = getSheet_('reservations');
  var reservations = reservationSheet.getDataRange().getValues();
  var rowIndex = findRowById_(reservations, reservationId);
  if (rowIndex === -1) {
    return { ok: false, message: MSG_.NOT_FOUND };
  }

  // 判定2：実行者の role が ADMIN でない（users に存在しない場合も ADMIN ではない）
  var users = getSheet_('users').getDataRange().getValues();
  var userIndex = findRowById_(users, executorId);
  if (userIndex === -1 || String(users[userIndex][3]).trim() !== 'ADMIN') { // D列 = role
    return { ok: false, message: MSG_.NO_PERMISSION };
  }

  // 判定3：理由が未入力（前後の空白を除去してから判定。空白のみは未入力）
  var trimmedReason = (reason === null || reason === undefined) ? '' : String(reason).trim();
  if (trimmedReason === '') {
    return { ok: false, message: MSG_.REASON_EMPTY };
  }

  // 判定4：理由が 200 文字を超えている（前後の空白を除去してから数える）
  if (Array.from(trimmedReason).length > REASON_MAX_LENGTH_) {
    return { ok: false, message: MSG_.REASON_TOO_LONG };
  }

  // 判定5：予約の状態が BOOKED でない（利用中・利用済・キャンセル済・自動キャンセル済）
  if (String(reservations[rowIndex][5]).trim() !== 'BOOKED') { // F列 = status
    return { ok: false, message: MSG_.NOT_CANCELABLE };
  }

  // 判定6：ここまで来たら成功。予約を CANCELED にし、cancellations に記録する
  //   代理キャンセルは 24 時間前を過ぎた予約も対象（F-4-2）なので、時刻の判定はしない
  reservationSheet.getRange(rowIndex + 1, 6).setValue('CANCELED'); // F列 = status

  var cancellationSheet = getSheet_('cancellations');
  var newId = nextId_(cancellationSheet.getDataRange().getValues());
  cancellationSheet.appendRow([
    newId,                              // A id
    Number(reservations[rowIndex][0]),  // B reservation_id
    Number(users[userIndex][0]),        // C canceled_by（実行者）
    new Date(),                         // D canceled_at（実行日時）
    true,                               // E is_proxy（代理キャンセル）
    trimmedReason                       // F reason
  ]);

  return { ok: true, message: MSG_.SUCCESS };
}

// ===== 内部用の部品 =====

// シートを名前で取る。タブ名に ` などの記号や空白が付いていても見つける
function getSheet_(name) {
  var sheets = SpreadsheetApp.getActiveSpreadsheet().getSheets();
  for (var i = 0; i < sheets.length; i++) {
    if (sheets[i].getName().replace(/[`'"\s]/g, '') === name) return sheets[i];
  }
  throw new Error('シート「' + name + '」が見つかりません。');
}

// A列（id）が一致する行の添字を返す。見つからなければ -1
// ID は数値として比較する（シートの 3 と引数の '3' を同じものとみなす）
function findRowById_(values, id) {
  var target = toId_(id);
  if (target === null) return -1;
  for (var i = 1; i < values.length; i++) { // 1行目は見出し
    if (toId_(values[i][0]) === target) return i;
  }
  return -1;
}

// ID を数値にする。未指定・数値として読めないものは null
function toId_(v) {
  if (v === null || v === undefined) return null;
  var s = String(v).trim();
  if (s === '') return null;
  var n = Number(s);
  return isFinite(n) ? n : null;
}

// 既存の最大 ID ＋ 1（データ 0 行なら 1）
function nextId_(values) {
  var maxId = 0;
  for (var i = 1; i < values.length; i++) {
    var id = toId_(values[i][0]);
    if (id !== null && id > maxId) maxId = id;
  }
  return maxId + 1;
}
