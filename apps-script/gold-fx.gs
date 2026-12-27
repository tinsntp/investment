// ===== Gold (PNJ + SJC), world gold (XAU) and USD/VND -> sheet tab GOLD_FX =====
// Run setupGoldFx() once: creates the tab in the spreadsheet the proxy reads, fills it, then refreshes every 30 minutes.
// Run backfillGoldFx() once to add ~1 year of daily world-gold + USD/VND history (domestic prices only accumulate from the day the script starts).
// Columns: time | sjc_buy | sjc_sell | pnj_buy | pnj_sell | usd_vnd | vcb_buy | vcb_transfer | vcb_sell | xau_usd
var GOLDFX_SHEET = "GOLD_FX";
var GOLDFX_SS_ID = "1lxq_OOJNzigR-kuWDx2toke9ED5nrZcumUvLtBm2jMo"; // spreadsheet read by the sheet-proxy
var GOLDFX_HEADER = ["time", "sjc_buy", "sjc_sell", "pnj_buy", "pnj_sell", "usd_vnd", "vcb_buy", "vcb_transfer", "vcb_sell", "xau_usd"];
var GOLDFX_MAX_ROWS = 4500;

function setupGoldFx() {
  var ss = SpreadsheetApp.openById(GOLDFX_SS_ID);
  var sh = ss.getSheetByName(GOLDFX_SHEET) || ss.insertSheet(GOLDFX_SHEET);
  sh.getRange(1, 1, 1, GOLDFX_HEADER.length).setValues([GOLDFX_HEADER]);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "updateGoldFx") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("updateGoldFx").timeBased().everyMinutes(30).create();
  updateGoldFx();
  Logger.log("GOLD_FX gid = " + sh.getSheetId());
}

function getJson_(url) {
  return JSON.parse(UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { "User-Agent": "Mozilla/5.0" } }).getContentText());
}

function updateGoldFx() {
  var sh = SpreadsheetApp.openById(GOLDFX_SS_ID).getSheetByName(GOLDFX_SHEET);
  if (!sh) return;
  if (sh.getRange(1, 10).getValue() !== "xau_usd") sh.getRange(1, 1, 1, GOLDFX_HEADER.length).setValues([GOLDFX_HEADER]);
  var gold = getJson_("https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00");
  var pick = function (code) {
    var it = (gold.data || []).filter(function (x) { return x.masp === code; })[0];
    var num = function (v) { return Number(String(v).replace(/[^\d]/g, "")) * 10000; };
    return it ? [num(it.giamua), num(it.giaban)] : ["", ""];
  };
  var sjc = pick("SJC"), pnj = pick("PNJ");
  var usd = "", xau = "";
  try { var fx = getJson_("https://open.er-api.com/v6/latest/USD"); usd = fx && fx.rates ? Math.round(fx.rates.VND) : ""; } catch (e) {}
  try { var g = getJson_("https://api.gold-api.com/price/XAU"); xau = g && g.price ? Number(g.price) : ""; } catch (e) {}
  if (!sjc[1] && !pnj[1]) return;
  // vcb_* stay empty: Vietcombank does not answer requests from Google servers (the call hangs).
  sh.appendRow([new Date(), sjc[0], sjc[1], pnj[0], pnj[1], usd, "", "", "", xau]);
  var extra = sh.getLastRow() - GOLDFX_MAX_ROWS;
  if (extra > 1) sh.deleteRows(2, extra);
}

// One-off: daily world gold (COMEX futures, close to spot) + USD/VND for the last year, placed before the live rows.
function backfillGoldFx() {
  var sh = SpreadsheetApp.openById(GOLDFX_SS_ID).getSheetByName(GOLDFX_SHEET);
  if (!sh) throw new Error("run setupGoldFx first");
  sh.getRange(1, 1, 1, GOLDFX_HEADER.length).setValues([GOLDFX_HEADER]);
  var series = function (sym) {
    var r = getJson_("https://query1.finance.yahoo.com/v8/finance/chart/" + sym + "?range=1y&interval=1d").chart.result[0];
    var out = {}, c = r.indicators.quote[0].close;
    r.timestamp.forEach(function (t, i) { if (c[i]) out[Utilities.formatDate(new Date(t * 1000), "Asia/Ho_Chi_Minh", "yyyy-MM-dd")] = c[i]; });
    return out;
  };
  var xau = series("GC=F"), vnd = series("VND=X");
  var last = sh.getLastRow();
  var live = last > 1 ? sh.getRange(2, 1, last - 1, GOLDFX_HEADER.length).getValues().filter(function (r) { return r[2] || r[4]; }) : [];
  var firstLive = live.length ? new Date(live[0][0]) : new Date();
  var firstKey = Utilities.formatDate(firstLive, "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
  var back = [], lastUsd = "";
  Object.keys(xau).sort().forEach(function (k) {
    if (vnd[k]) lastUsd = Math.round(vnd[k]);
    if (k >= firstKey || !lastUsd) return;
    back.push([new Date(k + "T12:00:00+07:00"), "", "", "", "", lastUsd, "", "", "", Math.round(xau[k] * 100) / 100]);
  });
  var all = back.concat(live.map(function (r) { while (r.length < GOLDFX_HEADER.length) r.push(""); return r; }));
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, GOLDFX_HEADER.length).clearContent();
  if (sh.getMaxRows() < all.length + 1) sh.insertRowsAfter(sh.getMaxRows(), all.length + 1 - sh.getMaxRows());
  sh.getRange(2, 1, all.length, GOLDFX_HEADER.length).setValues(all);
  Logger.log("backfilled " + back.length + " rows, kept " + live.length + " live rows");
}

// One-off: adds empty rows for the gold-view logos to the Assets tab (fill in the url column).
function addGoldAssetKeys() {
  var ss = SpreadsheetApp.openById(GOLDFX_SS_ID);
  var sh = ss.getSheets().filter(function (s) { return String(s.getSheetId()) === "1373230751"; })[0];
  var vals = sh.getDataRange().getValues();
  var have = {}; vals.forEach(function (r) { have[String(r[0]).trim()] = true; });
  var add = [
    ["logo-sjc", "", "image", "Gold view: SJC logo"],
    ["logo-pnj", "", "image", "Gold view: PNJ logo"],
    ["logo-vcb", "", "image", "Gold view: Vietcombank logo (USD source)"],
    ["logo-fx", "", "image", "Gold view: market FX logo (USD source when VCB is not available)"]
  ].filter(function (r) { return !have[r[0]]; });
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, 4).setValues(add);
}
