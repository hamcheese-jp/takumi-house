/**
 * 「匠の家づくり — みんなの街（匠のまち）」バックエンド (Google Apps Script スタンドアロン)
 * 既存ゲーム（おてんきプランター / SEIGA）の設計を踏襲：
 *   - 初回実行時に専用スプレッドシートを自動作成し ScriptProperties に ID を保持
 *   - 数式インジェクション対策（clean_）
 *   - ownerKey の SHA-256（keyhash）で他プレイヤーの区画を勝手に上書きされないよう保護
 *   - LockService で同時投稿の競合を防止
 *   - keyhash は API レスポンスには絶対に含めない
 */
const SHEET_NAME = "town_plots";
const PROP_SHEET_ID = "TAKUMI_TOWN_SHEET_ID";
const HEADERS = ["plotId", "owner", "title", "code", "status", "likes", "updatedAt", "keyhash"];
const VALID_PLOTS = {
  C1: 1, D1: 1, E1: 1, F1: 1, G1: 1,
  A2: 1, B2: 1, F2: 1, G2: 1, H2: 1,
  A3: 1, B3: 1, C3: 1, D3: 1, E3: 1, F3: 1, G3: 1,
  A5: 1, B5: 1, C5: 1, D5: 1, E5: 1, F5: 1, G5: 1,
};

function setup() {
  const ss = getSpreadsheet_();
  getSheet_();
  Logger.log("みんなの街スプレッドシート: " + ss.getUrl());
  return ss.getUrl();
}

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(PROP_SHEET_ID);
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) {}
  }
  const ss = SpreadsheetApp.create("匠の家づくり — みんなの街 管理表");
  props.setProperty(PROP_SHEET_ID, ss.getId());
  return ss;
}

function getSheet_() {
  const ss = getSpreadsheet_();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sh.setFrozenRows(1);
    const def = ss.getSheetByName("シート1") || ss.getSheetByName("Sheet1");
    if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
    // Seed starter neighbor plots so the open town feels lively on day 1
    const today = new Date().toISOString().slice(0, 10);
    sh.getRange(2, 1, 8, HEADERS.length).setValues([
      ["D1", "大工・ケンタ", "ひだまりの平屋", "TKM-075TB3", "done", 14, today, ""],
      ["F2", "葵アーキテクト", "屋上テラスの家", "TKM-33YB47", "done", 28, today, ""],
      ["B3", "ハルナ家族", "紺ガルバのL字邸", "TKM-4NG70Q", "done", 19, today, ""],
      ["F5", "ミナト工務", "焼杉モダン住宅", "TKM-7BFEQI", "done", 9, today, ""],
      ["G3", "サクラん", "レンガと桜の家", "TKM-16EXLN", "building", 22, today, ""],
      ["D3", "ユズキ家", "森グリーンの邸宅", "TKM-4FNIM4", "done", 16, today, ""],
      ["C5", "レン＆ミオ", "水辺の白い家", "TKM-1LK74Q", "done", 31, today, ""],
      ["E1", "タカハシ", "赤瓦プロバンス", "TKM-11EX2A", "done", 12, today, ""],
    ]);
  }
  return sh;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function clean_(s, maxLen) {
  return String(s == null ? "" : s).replace(/^[=+\-@]/, "'$&").slice(0, maxLen);
}

function hash_(k) {
  return Utilities.base64Encode(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, "takumi:" + k, Utilities.Charset.UTF_8)
  );
}

function validKey_(k) {
  return /^[A-Za-z0-9]{16,64}$/.test(String(k || ""));
}

function findRow_(sh, plotId) {
  const n = sh.getLastRow();
  if (n < 2) return -1;
  const vals = sh.getRange(2, 1, n - 1, 1).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).toUpperCase() === plotId) return i + 2;
  }
  return -1;
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || "list";
    if (action !== "list") return out_({ ok: false, error: "unknown_action" });
    const sh = getSheet_();
    const n = sh.getLastRow();
    const plots = [];
    if (n >= 2) {
      const rows = sh.getRange(2, 1, n - 1, 7).getValues(); // intentionally omit col 8 (keyhash)
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const pid = String(r[0] || "").toUpperCase();
        if (!VALID_PLOTS[pid]) continue;
        plots.push({
          plotId: pid,
          owner: String(r[1] || "施主").replace(/^'/, ""),
          title: String(r[2] || "マイホーム").replace(/^'/, ""),
          code: String(r[3] || "").replace(/^'/, ""),
          status: String(r[4] || "building") === "done" ? "done" : "building",
          likes: Number(r[5] || 0),
          updatedAt: String(r[6] || ""),
        });
      }
    }
    return out_({ ok: true, plots: plots });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return out_({ ok: false, error: "busy" });
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const action = String(body.action || "");
    const plotId = String(body.plotId || "").trim().toUpperCase();
    if (!VALID_PLOTS[plotId]) return out_({ ok: false, error: "invalid_plotId" });

    const sh = getSheet_();
    const rowIndex = findRow_(sh, plotId);

    if (action === "like") {
      if (rowIndex === -1) return out_({ ok: false, error: "not_found" });
      const cur = Number(sh.getRange(rowIndex, 6).getValue() || 0) + 1;
      sh.getRange(rowIndex, 6).setValue(cur);
      return out_({ ok: true, plotId: plotId, likes: cur });
    }

    if (action === "upsert") {
      const key = String(body.ownerKey || "");
      const owner = clean_(body.owner || "施主", 16);
      const title = clean_(body.title || "マイホーム", 24);
      const code = String(body.code || "").replace(/[^A-Z0-9\-]/gi, "").slice(0, 16);
      const status = body.status === "done" ? "done" : "building";
      const updatedAt = new Date().toISOString().slice(0, 10);

      if (rowIndex === -1) {
        const kh = validKey_(key) ? hash_(key) : "";
        sh.appendRow([plotId, owner, title, code, status, 0, updatedAt, kh]);
        return out_({ ok: true, plotId: plotId, status: status });
      }
      const storedKh = String(sh.getRange(rowIndex, 8).getValue() || "");
      if (storedKh && (!validKey_(key) || hash_(key) !== storedKh)) {
        return out_({ ok: false, error: "owned_by_other" });
      }
      const likes = Number(sh.getRange(rowIndex, 6).getValue() || 0);
      const nextKh = storedKh || (validKey_(key) ? hash_(key) : "");
      sh.getRange(rowIndex, 1, 1, HEADERS.length).setValues([[plotId, owner, title, code, status, likes, updatedAt, nextKh]]);
      return out_({ ok: true, plotId: plotId, status: status });
    }

    return out_({ ok: false, error: "unknown_action" });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
