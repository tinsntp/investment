/* Dividend events for the watchlist (tab DIVIDENDS, written daily by apps-script/dividends.gs).
   Exposes window.DivData for the holiday calendar and fills watchlist badges ([data-dvd-slot]). */
(function () {
  "use strict";
  var URL_ = "sheet://csv?output=csv&gid=1345059241";
  var events = [], byDate = {}, byCode = {}, loaded = false, subs = [];

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function money(v) { var n = Number(String(v || "").replace(/[^\d.]/g, "")); return n ? n.toLocaleString("vi-VN") + "\u0111/cp" : ""; }
  function dmy(s) { var p = String(s || "").split("-"); return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : s; }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  function describe(r) {
    var kind = r.kind === "cash" ? "C\u1ed5 t\u1ee9c ti\u1ec1n" : r.kind === "stock" ? "C\u1ed5 t\u1ee9c c\u1ed5 phi\u1ebfu" : "Ph\u00e1t h\u00e0nh th\u00eam";
    var parts = [kind];
    if (r.kind === "cash") { var m = money(r.vnd_per_share); if (m) parts.push(m); if (r.pct_par) parts.push(r.pct_par + "%"); }
    else if (r.stock_ratio) parts.push(r.stock_ratio);
    var ctx = [r.div_year ? "n\u0103m " + r.div_year : "", r.period ? "\u0111\u1ee3t " + r.period : ""].filter(Boolean).join(", ");
    return parts.join(" ") + (ctx ? " (" + ctx + ")" : "");
  }

  function parse(txt) {
    var res = window.Papa ? Papa.parse(txt, { header: true, skipEmptyLines: true }) : { data: [] };
    events = []; byDate = {}; byCode = {};
    res.data.forEach(function (r) {
      var code = String(r.code || "").trim().toUpperCase();
      if (!code) return;
      [["ex", r.ex_date], ["pay", r.pay_date]].forEach(function (p) {
        var d = String(p[1] || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
        if (p[0] === "pay" && d === String(r.ex_date || "").trim() && r.kind !== "cash") return;
        var ev = { code: code, ev: p[0], date: d, kind: r.kind, row: r, text: describe(r) };
        events.push(ev);
        (byDate[d] = byDate[d] || []).push(ev);
        (byCode[code] = byCode[code] || []).push(ev);
      });
    });
  }

  function load() {
    return fetch(URL_ + "&t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(function (t) { parse(t); loaded = true; fill(); subs.forEach(function (f) { try { f(); } catch (e) {} }); })
      .catch(function (e) { console.warn("Dividends load:", e && e.message); });
  }

  function weekRange() {
    var n = new Date(), dow = (n.getDay() + 6) % 7;
    var a = new Date(n.getFullYear(), n.getMonth(), n.getDate() - dow), b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6);
    var ahead = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 3), e = ymd(b) > ymd(ahead) ? ymd(b) : ymd(ahead); // this week, or the next 3 days if later
    return [ymd(a), e];
  }

  function badgesFor(code, max) {
    var list = byCode[String(code || "").toUpperCase()];
    if (!list || !list.length) return "";
    var today = ymd(new Date()), wk = weekRange(), out = [];
    ["ex", "pay"].forEach(function (kind) {
      var hit = list.filter(function (e) { return e.ev === kind && e.date >= wk[0] && e.date <= wk[1]; })
        .sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
      if (!hit) return;
      var td = hit.date === today, past = hit.date < today;
      var label = (kind === "ex" ? "GD kh\u00f4ng h\u01b0\u1edfng quy\u1ec1n" : "Thanh to\u00e1n") + (td ? " h\u00f4m nay" : " " + dmy(hit.date)) + ": " + hit.text;
      var icon = hit.kind === "stock" ? "gift-fill" : hit.kind === "issue" ? "plus-circle-fill" : "cash-coin";
      out.push('<span class="dvd-b ' + kind + (td ? " td" : past ? " past" : " wk") + '" data-dvd-date="' + hit.date + '" title="' + esc(code + " - " + label) + '"><i class="bi bi-' + icon + '"></i></span>');
    });
    if (max && out.length > max) out.sort(function (a, b) { return rank(a) - rank(b); }), out = out.slice(0, max);
    return out.join("");
  }
  function rank(h) { return (/ td"/.test(h) ? 0 : / wk"/.test(h) ? 1 : 2) * 2 + (/dvd-b ex/.test(h) ? 0 : 1); }

  function fill() {
    document.querySelectorAll("[data-dvd-slot]").forEach(function (el) { el.innerHTML = badgesFor(el.getAttribute("data-dvd-slot"), +el.getAttribute("data-dvd-max") || 0); });
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".dvd-b");
    if (!b) return;
    e.stopPropagation(); e.preventDefault();
    if (window.__jpOpenAt) window.__jpOpenAt(b.getAttribute("data-dvd-date"));
  }, true);

  window.DivData = {
    isLoaded: function () { return loaded; },
    onChange: function (f) { subs.push(f); },
    reload: load,
    all: function () { return events; },
    years: function () { var s = {}; events.forEach(function (e) { s[e.date.slice(0, 4)] = 1; }); return Object.keys(s).map(Number); },
    // d: "YYYY-MM-DD"
    on: function (d) { return byDate[d] || []; },
    badgesFor: badgesFor,
    fill: fill
  };
  window.dvdFill = fill;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", load, { once: true }); else load();
  setInterval(load, 6 * 3600 * 1000);
})();
