// ===== Gold (PNJ + SJC) and USD/VND -> Google Sheet =====
// Paste into the SAME spreadsheet's Apps Script project (Extensions > Apps Script), run setupGoldFx() once.
// It creates tab "GOLD_FX", fills it now, then refreshes every 30 minutes.
// Afterwards copy the tab's gid (the number after "gid=" in the sheet URL) into GOLDFX_GID in assets/app.js.
// Columns: time | sjc_buy | sjc_sell | pnj_buy | pnj_sell | usd_vnd    (VND per luong; one row per run)
// Sources (free, no key): PNJ official price API (has both the PNJ and the SJC bar price) and open.er-api.com.

var GOLDFX_SHEET = "GOLD_FX";

function setupGoldFx() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(GOLDFX_SHEET) || ss.insertSheet(GOLDFX_SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(["time", "sjc_buy", "sjc_sell", "pnj_buy", "pnj_sell", "usd_vnd"]);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "updateGoldFx") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("updateGoldFx").timeBased().everyMinutes(30).create();
  updateGoldFx();
  Logger.log("GOLD_FX gid = " + sh.getSheetId());
}

function updateGoldFx() {
  var sh = SpreadsheetApp.getActive().getSheetByName(GOLDFX_SHEET);
  if (!sh) return;
  var gold = JSON.parse(UrlFetchApp.fetch("https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00", { muteHttpExceptions: true }).getContentText());
  var pick = function (code) {
    var it = (gold.data || []).filter(function (x) { return x.masp === code; })[0];
    var num = function (v) { return Number(String(v).replace(/[^\d]/g, "")) * 10000; };   // "13,550" (thousand VND / chi) -> VND / luong
    return it ? [num(it.giamua), num(it.giaban)] : ["", ""];
  };
  var sjc = pick("SJC"), pnj = pick("PNJ");
  var fx = JSON.parse(UrlFetchApp.fetch("https://open.er-api.com/v6/latest/USD", { muteHttpExceptions: true }).getContentText());
  var usd = fx && fx.rates ? Math.round(fx.rates.VND) : "";
  if (!sjc[1] && !pnj[1]) return;                       // never write an empty row
  sh.appendRow([new Date(), sjc[0], sjc[1], pnj[0], pnj[1], usd]);
  var extra = sh.getLastRow() - 3000;                   // keep the tab small
  if (extra > 1) sh.deleteRows(2, extra);
}
