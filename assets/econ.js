/* US economic calendar (tab ECON_US, written every 6 h by apps-script/econ.gs). Exposes window.EconData. */
(function () {
  "use strict";
  var URL_ = "sheet://csv?output=csv&gid=1310750897";
  var rows = [], loaded = false, loading = null, at = 0, subs = [];
  function parse(txt) {
    var res = window.Papa ? Papa.parse(txt, { header: true, skipEmptyLines: true }) : { data: [] };
    rows = res.data.map(function (r) {
      return { date: String(r.date || "").trim(), time: String(r.time_vn || "").trim(), title: String(r.title || "").trim(), impact: String(r.impact || "").trim(), forecast: String(r.forecast || "").trim(), previous: String(r.previous || "").trim(), actual: String(r.actual || "").trim(), source: String(r.source || "").trim() };
    }).filter(function (r) { return /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.title; }).sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; });
  }
  function load(force) {
    if (loading) return loading;
    if (!force && loaded && Date.now() - at < 600000) return Promise.resolve(rows);
    loading = fetch(URL_ + "&t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(function (t) { parse(t); loaded = true; at = Date.now(); subs.forEach(function (f) { try { f(); } catch (e) { } }); return rows; })
      .catch(function (e) { console.warn("Econ load:", e && e.message); return rows; })
      .then(function (x) { loading = null; return x; });
    return loading;
  }
  window.EconData = { load: load, all: function () { return rows; }, isLoaded: function () { return loaded; }, onChange: function (f) { subs.push(f); } };
  setTimeout(function () { load(); }, 2500);
  setInterval(function () { load(true); }, 6 * 3600 * 1000);
})();
