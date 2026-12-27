// ===== Gold (PNJ + SJC), world gold (XAU) and USD/VND -> sheet tab GOLD_FX =====
// Run setupGoldFx() once: creates the tab in the spreadsheet the proxy reads, fills it, then refreshes every 30 minutes.
// Run backfillGoldFx() once to add ~1 year of daily world-gold + USD/VND history (domestic prices only accumulate from the day the script starts).
// Columns: time | sjc_buy | sjc_sell | pnj_buy | pnj_sell | usd_vnd | vcb_buy | vcb_transfer | vcb_sell | xau_usd | xau_low | xau_high
var GOLDFX_SHEET = "GOLD_FX";
var GOLDFX_SS_ID = "1lxq_OOJNzigR-kuWDx2toke9ED5nrZcumUvLtBm2jMo"; // spreadsheet read by the sheet-proxy
var GOLDFX_HEADER = ["time", "sjc_buy", "sjc_sell", "pnj_buy", "pnj_sell", "usd_vnd", "vcb_buy", "vcb_transfer", "vcb_sell", "xau_usd", "xau_low", "xau_high"];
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
  // Vietcombank itself does not answer Google servers (the call hangs). CafeF converts world gold to VND with the
  // Vietcombank USD sell rate and publishes both numbers, so rate / price gives that rate (e.g. 94,920,480 / 3,636.8 = 26,100).
  var vcbSell = "";
  try {
    var cf = getJson_("https://apiweb.cafef.vn/api/Goldprice/goldpricehistory/1w").goldPriceWorlds;
    if (cf && cf.price && cf.rate) vcbSell = Math.round(cf.rate / cf.price);
    if (!xau && cf && cf.price) xau = Number(cf.price);
  } catch (e) {}
  if (!sjc[1] && !pnj[1]) return;
  sh.appendRow([new Date(), sjc[0], sjc[1], pnj[0], pnj[1], usd, "", "", vcbSell, xau]);
  var extra = sh.getLastRow() - GOLDFX_MAX_ROWS;
  if (extra > 1) sh.deleteRows(2, extra);
}

// One-off (safe to re-run): last year of daily history placed before the live rows.
//  - world gold (COMEX futures, close to spot) + USD/VND from Yahoo Finance
//  - SJC buy/sell from CafeF (apiweb.cafef.vn ... goldpricehistory/1y, values in million VND per luong)
// Back-filled rows are stamped 12:00:00 (Vietnam time); live rows (any other time) are kept as they are.
function backfillGoldFx() {
  var sh = SpreadsheetApp.openById(GOLDFX_SS_ID).getSheetByName(GOLDFX_SHEET);
  if (!sh) throw new Error("run setupGoldFx first");
  if (sh.getMaxColumns() < GOLDFX_HEADER.length) sh.insertColumnsAfter(sh.getMaxColumns(), GOLDFX_HEADER.length - sh.getMaxColumns());
  sh.getRange(1, 1, 1, GOLDFX_HEADER.length).setValues([GOLDFX_HEADER]);
  var tz = "Asia/Ho_Chi_Minh", dayOf = function (d) { return Utilities.formatDate(d, tz, "yyyy-MM-dd"); };
  var series = function (sym, field) {
    var r = getJson_("https://query1.finance.yahoo.com/v8/finance/chart/" + sym + "?range=1y&interval=1d").chart.result[0];
    var out = {}, c = r.indicators.quote[0][field || "close"];
    r.timestamp.forEach(function (t, i) { if (c[i]) out[dayOf(new Date(t * 1000))] = c[i]; });
    return out;
  };
  var xau = series("GC=F"), xauLo = series("GC=F", "low"), xauHi = series("GC=F", "high"), vnd = series("VND=X"), sjc = {};
  try {
    getJson_("https://apiweb.cafef.vn/api/Goldprice/goldpricehistory/1y").goldPriceWorldHistories.forEach(function (h) {
      if (h.name === "SJC" && h.buyPrice && h.sellPrice) { var k = dayOf(new Date(h.createdAt)); if (!sjc[k] || h.createdAt > sjc[k].at) sjc[k] = { at: h.createdAt, b: Math.round(h.buyPrice * 1e6), s: Math.round(h.sellPrice * 1e6) }; }
    });
  } catch (e) { Logger.log("cafef history failed: " + e); }
  var last = sh.getLastRow();
  var all0 = last > 1 ? sh.getRange(2, 1, last - 1, GOLDFX_HEADER.length).getValues() : [];
  var live = all0.filter(function (r) { return r[0] && Utilities.formatDate(new Date(r[0]), tz, "HH:mm:ss") !== "12:00:00"; });
  var firstKey = live.length ? dayOf(new Date(live[0][0])) : dayOf(new Date());
  var keys = {}; Object.keys(xau).concat(Object.keys(sjc)).forEach(function (k) { keys[k] = 1; });
  var back = [], lastX = "", lastU = "";
  Object.keys(keys).sort().forEach(function (k) {
    if (xau[k]) lastX = Math.round(xau[k] * 100) / 100;
    if (vnd[k]) lastU = Math.round(vnd[k]);
    if (k >= firstKey || !lastX || !lastU) return;
    var j = sjc[k];
    back.push([new Date(k + "T12:00:00+07:00"), j ? j.b : "", j ? j.s : "", "", "", lastU, "", "", "", lastX, xauLo[k] ? Math.round(xauLo[k] * 100) / 100 : "", xauHi[k] ? Math.round(xauHi[k] * 100) / 100 : ""]);
  });
  var all = back.concat(live.map(function (r) { while (r.length < GOLDFX_HEADER.length) r.push(""); return r; }));
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, GOLDFX_HEADER.length).clearContent();
  if (sh.getMaxRows() < all.length + 1) sh.insertRowsAfter(sh.getMaxRows(), all.length + 1 - sh.getMaxRows());
  sh.getRange(2, 1, all.length, GOLDFX_HEADER.length).setValues(all);
  Logger.log("backfilled " + back.length + " rows (" + Object.keys(sjc).length + " SJC days), kept " + live.length + " live rows");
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
    ["logo-fx", "", "image", "Gold view: market FX logo (USD source when VCB is not available)"],
    ["bg-gold", "", "image", "Gold view: background image for the whole gold container"]
  ].filter(function (r) { return !have[r[0]]; });
  if (add.length) sh.getRange(sh.getLastRow() + 1, 1, add.length, 4).setValues(add);
}
