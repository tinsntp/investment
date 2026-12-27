// ===== Dividends for watchlist tickers -> sheet tab DIVIDENDS =====
// Source: VNDirect finfo events API (CafeF's own calendar API needs a private X-Api-Key).
// Run setupDividends() once: creates the tab, fills it, then refreshes daily.
// Watchlist tickers are read from column P of the watchlist tab (gid 523826078), same list the app shows.
// Columns: code | kind | ex_date | pay_date | div_year | period | vnd_per_share | pct_par | stock_ratio | note | disclosed | updated
// kind: cash (Cổ tức bằng tiền) | stock (Cổ tức bằng cổ phiếu) | issue (Phát hành thêm / quyền mua)
// ex_date  = effectiveDate (ngày GD không hưởng quyền); pay_date = actualDate or expiredDate (ngày thực hiện / thanh toán).
var DIV_SHEET = "DIVIDENDS";
var DIV_SS_ID = "1lxq_OOJNzigR-kuWDx2toke9ED5nrZcumUvLtBm2jMo";
var DIV_WATCH_GID = 523826078;
var DIV_TICKER_COL = 16; // column P
var DIV_HEADER = ["code", "kind", "ex_date", "pay_date", "div_year", "period", "vnd_per_share", "pct_par", "stock_ratio", "note", "disclosed", "updated"];
var DIV_KEEP_FROM_DAYS = 800; // keep ~2 years of history + all upcoming

function setupDividends() {
  var ss = SpreadsheetApp.openById(DIV_SS_ID);
  var sh = ss.getSheetByName(DIV_SHEET) || ss.insertSheet(DIV_SHEET);
  sh.getRange(1, 1, 1, DIV_HEADER.length).setValues([DIV_HEADER]);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "updateDividends") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("updateDividends").timeBased().everyDays(1).atHour(7).create();
  updateDividends();
  Logger.log("DIVIDENDS gid = " + sh.getSheetId());
}

function divTickers_() {
  var ss = SpreadsheetApp.openById(DIV_SS_ID);
  var w = ss.getSheets().filter(function (s) { return s.getSheetId() === DIV_WATCH_GID; })[0];
  if (!w) return [];
  var vals = w.getRange(1, DIV_TICKER_COL, w.getLastRow(), 1).getValues();
  var seen = {}, out = [];
  vals.forEach(function (r) {
    var c = String(r[0] || "").trim().toUpperCase();
    if (/^[A-Z0-9]{2,5}$/.test(c) && c !== "VNINDEX" && c !== "HNX" && !seen[c]) { seen[c] = 1; out.push(c); }
  });
  return out;
}

function divFetch_(code) {
  var url = "https://api-finfo.vndirect.com.vn/v4/events?q=" + encodeURIComponent("code:" + code + "~locale:VN") +
    "&sort=" + encodeURIComponent("disclosureDate:desc") + "&size=60";
  for (var i = 0; i < 3; i++) {
    try {
      var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { "User-Agent": "Mozilla/5.0" } });
      if (r.getResponseCode() === 200) return JSON.parse(r.getContentText()).data || [];
    } catch (e) { /* retry */ }
    Utilities.sleep(700);
  }
  return null; // failed: keep old rows for this code
}

function divStockRatio_(note) {
  var m = String(note || "").match(/(\d+(?:[.,]\d+)?)\s*[:\/]\s*(\d+(?:[.,]\d+)?)/);
  return m ? m[1] + ":" + m[2] : "";
}

function divRows_(code, events) {
  var cutoff = new Date(Date.now() - DIV_KEEP_FROM_DAYS * 86400000).toISOString().slice(0, 10);
  var now = new Date().toISOString().slice(0, 19).replace("T", " ");
  var rows = [];
  events.forEach(function (e) {
    var kind = e.type === "DIVIDEND" ? "cash" : e.type === "STOCKDIV" ? "stock" : (e.type === "ISSUE" ? "issue" : "");
    if (!kind) return;
    var ex = e.effectiveDate || "";
    if ((ex || e.disclosureDate || "") < cutoff) return;
    rows.push([code, kind, ex, e.actualDate || e.expiredDate || "", e.divYear || "", e.divPeriod || "",
      kind === "cash" ? (e.dividend || "") : "", e.ratio || "", kind === "cash" ? "" : divStockRatio_(e.note),
      e.note || "", e.disclosureDate || "", now]);
  });
  return rows;
}

function updateDividends() {
  var ss = SpreadsheetApp.openById(DIV_SS_ID);
  var sh = ss.getSheetByName(DIV_SHEET);
  if (!sh) return;
  var tickers = divTickers_();
  if (!tickers.length) return;
  var old = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, DIV_HEADER.length).getValues() : [];
  var fresh = {}, failed = {};
  tickers.forEach(function (c) {
    var ev = divFetch_(c);
    if (ev === null) failed[c] = 1; else fresh[c] = divRows_(c, ev);
  });
  var out = [];
  old.forEach(function (r) { if (failed[r[0]] && tickers.indexOf(r[0]) !== -1) out.push(r); });
  tickers.forEach(function (c) { if (fresh[c]) out = out.concat(fresh[c]); });
  out.sort(function (a, b) { return a[0] === b[0] ? (a[2] < b[2] ? 1 : a[2] > b[2] ? -1 : 0) : (a[0] < b[0] ? -1 : 1); });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, DIV_HEADER.length).clearContent();
  if (out.length) {
    sh.getRange(2, 3, out.length, 2).setNumberFormat("@");
    sh.getRange(2, 9, out.length, 1).setNumberFormat("@");
    sh.getRange(2, 11, out.length, 2).setNumberFormat("@");
    sh.getRange(2, 1, out.length, DIV_HEADER.length).setValues(out);
  }
  Logger.log("DIVIDENDS: " + tickers.length + " tickers, " + out.length + " rows, failed: " + Object.keys(failed).join(","));
}
