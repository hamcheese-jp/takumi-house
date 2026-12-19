/**
 * 「匠の家づくり — みんなの街（スプレッドシート共有）」バックエンド
 *
 * 使い方：
 * 1. 新規 Google スプレッドシートを作成
 * 2. メニュー「拡張機能」→「Apps Script」を開く
 * 3. このファイルの中身を全部貼り付けて保存
 * 4. 右上「デプロイ」→「新しいデプロイ」→ 種類「ウェブアプリ」
 *    - 実行するユーザー：自分
 *    - アクセスできるユーザー：全員
 * 5. 発行された `https://script.google.com/macros/s/.../exec` URL を
 *    ゲームの「みんなの街 → ⚙ 共有URL設定」（または js/town.js の DEFAULT_TOWN_API）に貼れば完成！
 */
const SHEET_NAME = "town_plots";
const HEADERS = ["plotId", "owner", "title", "code", "status", "likes", "updatedAt"];

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || "list";
  if (action !== "list") return json_({ ok: false, error: "unknown_action" });
  const sh = getSheet_();
  const rows = sh.getDataRange().getValues();
  const plots = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r[0]) continue;
    plots.push({
      plotId: String(r[0]),
      owner: String(r[1] || "施主"),
      title: String(r[2] || "マイホーム"),
      code: String(r[3] || ""),
      status: String(r[4] || "building"),
      likes: Number(r[5] || 0),
      updatedAt: String(r[6] || ""),
    });
  }
  return json_({ ok: true, plots: plots });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return json_({ ok: false, error: "busy" });
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const action = body.action;
    const plotId = String(body.plotId || "").trim().toUpperCase();
    if (!/^[A-H][1-6]$/.test(plotId)) return json_({ ok: false, error: "invalid_plotId" });

    const sh = getSheet_();
    const rows = sh.getDataRange().getValues();
    let rowIndex = -1;
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).toUpperCase() === plotId) {
        rowIndex = i + 1;
        break;
      }
    }

    if (action === "like") {
      if (rowIndex === -1) return json_({ ok: false, error: "not_found" });
      const cur = Number(sh.getRange(rowIndex, 6).getValue() || 0) + 1;
      sh.getRange(rowIndex, 6).setValue(cur);
      return json_({ ok: true, plotId: plotId, likes: cur });
    }

    if (action === "upsert") {
      const owner = String(body.owner || "施主").slice(0, 16);
      const title = String(body.title || "マイホーム").slice(0, 24);
      const code = String(body.code || "").replace(/[^A-Z0-9\-]/gi, "").slice(0, 16);
      const status = body.status === "done" ? "done" : "building";
      const updatedAt = new Date().toISOString().slice(0, 10);
      if (rowIndex === -1) {
        sh.appendRow([plotId, owner, title, code, status, 0, updatedAt]);
      } else {
        const likes = Number(sh.getRange(rowIndex, 6).getValue() || 0);
        sh.getRange(rowIndex, 1, 1, 7).setValues([[plotId, owner, title, code, status, likes, updatedAt]]);
      }
      return json_({ ok: true, plotId: plotId, status: status });
    }

    return json_({ ok: false, error: "unknown_action" });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
