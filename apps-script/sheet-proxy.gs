/**
 * Read-only Google Sheet CSV proxy for recent.html
 *
 * Setup (see chat guide):
 *  1. Project Settings > Script properties, add:
 *       TOKEN      = a long random string (the passcode the dashboard will ask for once)
 *       SHEET_IDS  = comma-separated spreadsheet IDs (the ID in .../d/<ID>/edit, NOT the 2PACX... published ID)
 *  2. Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone.
 *
 * Request:  GET <web app url>?gid=311369594&token=<TOKEN>
 * Response: the tab as CSV (displayed values, same shape as "Publish to web" CSV).
 * Batch:    GET <web app url>?gids=311369594,1608160084&token=<TOKEN>  ->  JSON {gid: csv|null}
 */

// Only these tabs can be read through the proxy (gid = number after #gid= in the sheet URL).
var ALLOWED_GIDS = [
  '135405255',  // TravelConfig (locations, stay, background, type)
  '311369594',  // income / NAV / top chart
  '1608160084', // expenses
  '1324702331', // expense summary
  '1134096431', // goals / donut
  '1997456175', // drill-down
  '1492221762', // recent / transaction detail
  '1737926422', // CSV_URL
  '523826078',  // BTC / VN-Index / watchlist
  '1815442176', // FIRE
  '488369714',  // orders
  '1012065455', // symbol icons
  '271989628',  // debt
  '236507518',  // holidays
  '1158462025', // misc
  '841568857',
  '567554335',
  '1373230751', // Assets: icon/image urls (key | url | type | note)
  '273947142',  // GOLD_FX: PNJ/SJC gold + USD/VND
  '1345059241', // DIVIDENDS: watchlist dividend events
  '1310750897'  // ECON_US: US economic calendar
];

var CACHE_SECONDS = 30; // short edge cache: faster loads, still near-live

function doGet(e) {
  var p = (e && e.parameter) || {};
  var props = PropertiesService.getScriptProperties();

  if (!props.getProperty('TOKEN') || !safeEqual_(p.token || '', props.getProperty('TOKEN'))) {
    return text_('forbidden');
  }

  // Batch: ?gids=1,2,3 -> JSON {"1":"csv...","2":null}. One round trip and one spreadsheet open for many tabs.
  if (p.gids) {
    var wanted = String(p.gids).split(',').map(function (g) { return g.trim(); }).filter(Boolean);
    for (var k = 0; k < wanted.length; k++) if (ALLOWED_GIDS.indexOf(wanted[k]) === -1) return text_('not allowed');
    return json_(readMany_(props, wanted, !!p.fresh));
  }

  var gid = String(p.gid || '');
  if (ALLOWED_GIDS.indexOf(gid) === -1) return text_('not allowed');
  var one = readMany_(props, [gid], !!p.fresh)[gid];
  return one === null ? text_('tab not found') : text_(one);
}

// Reads the requested tabs (cache first, then the spreadsheets opened once each).
function readMany_(props, gids, fresh) {
  var cache = CacheService.getScriptCache();
  var out = {}, missing = [];
  gids.forEach(function (g) {
    var hit = fresh ? null : cache.get('csv:' + g);
    if (hit !== null) out[g] = hit; else missing.push(g);
  });
  if (missing.length) {
    var byGid = {};
    String(props.getProperty('SHEET_IDS') || '').split(',').forEach(function (id) {
      id = id.trim();
      if (!id) return;
      SpreadsheetApp.openById(id).getSheets().forEach(function (t) { byGid[String(t.getSheetId())] = t; });
    });
    missing.forEach(function (g) {
      var t = byGid[g];
      if (!t) { out[g] = null; return; }
      var csv = toCsv_(t.getDataRange().getDisplayValues());
      out[g] = csv;
      try {
        // CacheService limit is ~100 KB per entry; larger tabs are simply not cached.
        if (Utilities.newBlob(csv).getBytes().length < 90000) cache.put('csv:' + g, csv, CACHE_SECONDS);
      } catch (err) {}
    });
  }
  return out;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Drops trailing empty rows/columns (getDataRange keeps formatted-but-blank cells).
function trim_(rows) {
  var lastRow = -1, lastCol = -1;
  for (var i = 0; i < rows.length; i++) {
    for (var j = 0; j < rows[i].length; j++) {
      if (rows[i][j] !== '') { if (i > lastRow) lastRow = i; if (j > lastCol) lastCol = j; }
    }
  }
  return rows.slice(0, lastRow + 1).map(function (r) { return r.slice(0, lastCol + 1); });
}

function toCsv_(rows) {
  return trim_(rows).map(function (r) {
    return r.map(function (v) {
      v = String(v);
      return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }).join(',');
  }).join('\n');
}

function text_(s) {
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.TEXT);
}

// Constant-time-ish comparison so the token cannot be guessed by timing.
function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
