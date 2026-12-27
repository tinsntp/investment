// ===== Gold (PNJ + SJC) and USD/VND (market + Vietcombank) -> sheet tab GOLD_FX =====
// Run setupGoldFx() once: creates the tab in the spreadsheet the proxy reads, fills it, then refreshes every 30 minutes.
// Columns: time | sjc_buy | sjc_sell | pnj_buy | pnj_sell | usd_vnd | vcb_buy | vcb_transfer | vcb_sell
var GOLDFX_SHEET = "GOLD_FX";
var GOLDFX_SS_ID = "1lxq_OOJNzigR-kuWDx2toke9ED5nrZcumUvLtBm2jMo"; // spreadsheet read by the sheet-proxy
var GOLDFX_HEADER = ["time", "sjc_buy", "sjc_sell", "pnj_buy", "pnj_sell", "usd_vnd", "vcb_buy", "vcb_transfer", "vcb_sell"];

function setupGoldFx() {
  var ss = SpreadsheetApp.openById(GOLDFX_SS_ID);
  var sh = ss.getSheetByName(GOLDFX_SHEET) || ss.insertSheet(GOLDFX_SHEET);
  sh.getRange(1, 1, 1, GOLDFX_HEADER.length).setValues([GOLDFX_HEADER]);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "updateGoldFx") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("updateGoldFx").timeBased().everyMinutes(30).create();
  updateGoldFx();
  Logger.log("GOLD_FX gid = " + sh.getSheetId());
}

function updateGoldFx() {
  var sh = SpreadsheetApp.openById(GOLDFX_SS_ID).getSheetByName(GOLDFX_SHEET);
  if (!sh) return;
  if (sh.getRange(1, 9).getValue() !== "vcb_sell") sh.getRange(1, 1, 1, GOLDFX_HEADER.length).setValues([GOLDFX_HEADER]);
  var gold = JSON.parse(UrlFetchApp.fetch("https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00", { muteHttpExceptions: true }).getContentText());
  var pick = function (code) {
    var it = (gold.data || []).filter(function (x) { return x.masp === code; })[0];
    var num = function (v) { return Number(String(v).replace(/[^\d]/g, "")) * 10000; };
    return it ? [num(it.giamua), num(it.giaban)] : ["", ""];
  };
  var sjc = pick("SJC"), pnj = pick("PNJ");
  var usd = "";
  try {
    var fx = JSON.parse(UrlFetchApp.fetch("https://open.er-api.com/v6/latest/USD", { muteHttpExceptions: true }).getContentText());
    usd = fx && fx.rates ? Math.round(fx.rates.VND) : "";
  } catch (e) {}
  // VCB columns stay empty: Vietcombank does not answer requests from Google servers (call hangs).
  var vcb = ["", "", ""];
  if (!sjc[1] && !pnj[1]) return;
  sh.appendRow([new Date(), sjc[0], sjc[1], pnj[0], pnj[1], usd, vcb[0], vcb[1], vcb[2]]);
  var extra = sh.getLastRow() - 3000;
  if (extra > 1) sh.deleteRows(2, extra);
}
