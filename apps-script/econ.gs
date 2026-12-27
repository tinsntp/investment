// ===== US economic calendar -> sheet tab ECON_US =====
// Sources: (1) Forex Factory weekly JSON (this week + next week; USD, High/Medium impact) - live, has forecast/previous/actual
//          (2) ECON_SEED below: published FOMC / BLS (NFP, CPI, PPI, ECI) dates, so the "next 30 days" view is not empty
//              beyond the 2 weeks Forex Factory covers. Seed rows inside the Forex Factory window are dropped (FF wins).
// Run setupEcon() once: creates the tab, fills it, then refreshes every 6 hours.
// Columns: date | time_vn | title | impact | forecast | previous | actual | source | when_utc | updated
// date / time_vn are in Vietnam time (Asia/Ho_Chi_Minh) and stored as text.
var ECON_SHEET = "ECON_US";
var ECON_SS_ID = "1lxq_OOJNzigR-kuWDx2toke9ED5nrZcumUvLtBm2jMo";
var ECON_HEADER = ["date", "time_vn", "title", "impact", "forecast", "previous", "actual", "source", "when_utc", "updated"];
var ECON_TZ = "Asia/Ho_Chi_Minh";
var ECON_KEEP_DAYS = 45; // keep this many days of history
var ECON_FEEDS = ["https://nfs.faireconomy.media/ff_calendar_thisweek.json", "https://nfs.faireconomy.media/ff_calendar_nextweek.json"];
// [ISO time with US Eastern offset, title, impact]
var ECON_SEED = [
  ["2027-01-08T08:30:00-05:00", "Non-Farm Employment Change", "High"],
  ["2027-01-13T08:30:00-05:00", "CPI m/m", "High"],
  ["2027-01-14T08:30:00-05:00", "PPI m/m", "Medium"],
  ["2027-01-27T14:00:00-05:00", "FOMC Statement & Press Conference", "High"],
  ["2027-01-29T08:30:00-05:00", "Employment Cost Index q/q", "Medium"],
  ["2027-02-02T10:00:00-05:00", "JOLTS Job Openings", "Medium"],
  ["2027-02-05T08:30:00-05:00", "Non-Farm Employment Change", "High"],
  ["2027-02-11T08:30:00-05:00", "CPI m/m", "High"],
  ["2027-03-05T08:30:00-05:00", "Non-Farm Employment Change", "High"],
  ["2027-03-10T08:30:00-05:00", "CPI m/m", "High"],
  ["2027-03-17T14:00:00-04:00", "FOMC Statement, Projections & Press Conference", "High"],
  ["2027-04-02T08:30:00-04:00", "Non-Farm Employment Change", "High"],
  ["2027-04-13T08:30:00-04:00", "CPI m/m", "High"],
  ["2027-04-28T14:00:00-04:00", "FOMC Statement & Press Conference", "High"],
  ["2027-05-07T08:30:00-04:00", "Non-Farm Employment Change", "High"],
  ["2027-05-12T08:30:00-04:00", "CPI m/m", "High"],
  ["2027-06-04T08:30:00-04:00", "Non-Farm Employment Change", "High"],
  ["2027-06-09T14:00:00-04:00", "FOMC Statement, Projections & Press Conference", "High"],
  ["2027-06-10T08:30:00-04:00", "CPI m/m", "High"]
];

function setupEcon() {
  var ss = SpreadsheetApp.openById(ECON_SS_ID);
  var sh = ss.getSheetByName(ECON_SHEET) || ss.insertSheet(ECON_SHEET);
  sh.getRange(1, 1, 1, ECON_HEADER.length).setValues([ECON_HEADER]);
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), ECON_HEADER.length).setNumberFormat("@");
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "updateEcon") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("updateEcon").timeBased().everyHours(6).create();
  updateEcon();
  Logger.log("ECON_US gid = " + sh.getSheetId());
}

function econFetch_(url) {
  for (var i = 0; i < 3; i++) {
    try {
      var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { "User-Agent": "Mozilla/5.0" } });
      if (r.getResponseCode() === 200) return JSON.parse(r.getContentText());
      if (r.getResponseCode() === 404) return []; // next week not published yet
    } catch (e) { }
    Utilities.sleep(1500 * (i + 1));
  }
  return null; // failed
}

function econRow_(d, title, impact, forecast, previous, actual, source) {
  return [Utilities.formatDate(d, ECON_TZ, "yyyy-MM-dd"), Utilities.formatDate(d, ECON_TZ, "HH:mm"), String(title || ""), String(impact || ""),
    String(forecast == null ? "" : forecast), String(previous == null ? "" : previous), String(actual == null ? "" : actual), source, d.toISOString(), ""];
}

function updateEcon() {
  var ss = SpreadsheetApp.openById(ECON_SS_ID);
  var sh = ss.getSheetByName(ECON_SHEET);
  if (!sh) { setupEcon(); return; }
  var now = new Date(), stamp = Utilities.formatDate(now, ECON_TZ, "yyyy-MM-dd HH:mm:ss");
  var ff = [], failed = 0;
  ECON_FEEDS.forEach(function (u) {
    var data = econFetch_(u);
    if (data === null) { failed++; return; }
    data.forEach(function (e) {
      if (e.country !== "USD" || (e.impact !== "High" && e.impact !== "Medium")) return;
      var d = new Date(e.date); if (isNaN(d.getTime())) return;
      ff.push(econRow_(d, e.title, e.impact, e.forecast, e.previous, e.actual, "ff"));
    });
  });
  var old = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, ECON_HEADER.length).getValues() : [];
  var cutoff = Utilities.formatDate(new Date(now.getTime() - ECON_KEEP_DAYS * 86400000), ECON_TZ, "yyyy-MM-dd");
  var out;
  if (ff.length) {
    var min = ff.reduce(function (m, r) { return r[0] < m ? r[0] : m; }, "9999"), max = ff.reduce(function (m, r) { return r[0] > m ? r[0] : m; }, "0000");
    var hist = old.filter(function (r) { return r[7] === "ff" && r[0] < min && r[0] >= cutoff; });
    var seeds = ECON_SEED.map(function (s) { return econRow_(new Date(s[0]), s[1], s[2], "", "", "", "seed"); }).filter(function (r) { return r[0] > max; });
    out = hist.concat(ff, seeds);
  } else {
    // feed unreachable: keep what we have, just refresh seed rows
    var kept = old.filter(function (r) { return r[7] === "ff" && r[0] >= cutoff; });
    var maxKept = kept.reduce(function (m, r) { return r[0] > m ? r[0] : m; }, "0000");
    var seeds2 = ECON_SEED.map(function (s) { return econRow_(new Date(s[0]), s[1], s[2], "", "", "", "seed"); }).filter(function (r) { return r[0] > maxKept; });
    out = kept.concat(seeds2);
  }
  out.forEach(function (r) { r[9] = stamp; });
  out.sort(function (a, b) { return a[8] < b[8] ? -1 : a[8] > b[8] ? 1 : 0; });
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), ECON_HEADER.length).clearContent();
  if (out.length) {
    sh.getRange(2, 1, out.length, ECON_HEADER.length).setNumberFormat("@");
    sh.getRange(2, 1, out.length, ECON_HEADER.length).setValues(out);
  }
  Logger.log("ECON_US rows: " + out.length + " (ff " + ff.length + ", feeds failed " + failed + ")");
}

// Monthly refresh instead of every 6 hours (requested): runs on the 1st of each month.
function installEconMonthly() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "updateEcon") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("updateEcon").timeBased().onMonthDay(1).atHour(6).create();
  Logger.log("updateEcon trigger: monthly (day 1, ~06:00)");
}
