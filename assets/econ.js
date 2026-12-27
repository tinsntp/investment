/* US economic calendar (tab ECON_US, written every 6 h by apps-script/econ.gs). Exposes window.EconData. */
(function () {
  "use strict";
  var URL_ = "sheet://csv?output=csv&gid=1310750897";
  var rows = [], loaded = false, loading = null, at = 0, subs = [];
  // Vietnamese names for US events (first match wins; unknown titles stay as published)
  var VI = [
    [/ADP.*Employment/i, "Việc làm ADP"], [/Non-?Farm Employment|Nonfarm Payroll/i, "Bảng lương phi nông nghiệp (NFP)"],
    [/FOMC.*Minutes/i, "Biên bản họp FOMC"], [/FOMC.*Projections/i, "Quyết định lãi suất FOMC + dự báo kinh tế + họp báo"], [/FOMC.*(Statement|Press)/i, "Quyết định lãi suất FOMC + họp báo"],
    [/Federal Funds Rate/i, "Lãi suất điều hành của Fed"], [/Powell/i, "Chủ tịch Fed Powell phát biểu"], [/Fed Chair.*Speaks/i, "Chủ tịch Fed phát biểu"],
    [/Core CPI/i, "CPI lõi"], [/CPI.*y\/y/i, "CPI (so với cùng kỳ)"], [/CPI/i, "CPI (so với tháng trước)"],
    [/Core PCE/i, "PCE lõi"], [/PCE/i, "PCE"], [/Core PPI/i, "PPI lõi"], [/PPI/i, "PPI (giá sản xuất)"],
    [/GDP/i, "GDP quý"], [/Unemployment Rate/i, "Tỷ lệ thất nghiệp"], [/Unemployment Claims/i, "Đơn xin trợ cấp thất nghiệp"],
    [/Retail Sales/i, "Doanh số bán lẻ"], [/ISM Manufacturing/i, "PMI sản xuất ISM"], [/ISM Services/i, "PMI dịch vụ ISM"],
    [/JOLTS/i, "Số vị trí tuyển dụng JOLTS"], [/Employment Cost/i, "Chi phí lao động (ECI)"], [/Consumer Sentiment|Consumer Confidence/i, "Niềm tin người tiêu dùng"],
    [/Durable Goods/i, "Đơn hàng hàng bền"], [/Trade Balance/i, "Cán cân thương mại"], [/Housing|Home Sales/i, "Nhà ở Mỹ"]
  ];
  function vi(t) { for (var i = 0; i < VI.length; i++) if (VI[i][0].test(t)) return VI[i][1] + (/Prelim/i.test(t) ? " (sơ bộ)" : /Advance/i.test(t) ? " (ước tính đầu)" : /Final/i.test(t) ? " (chính thức)" : ""); return t; }
  function parse(txt) {
    var res = window.Papa ? Papa.parse(txt, { header: true, skipEmptyLines: true }) : { data: [] };
    rows = res.data.map(function (r) {
      return { date: String(r.date || "").trim(), time: String(r.time_vn || "").trim(), titleEn: String(r.title || "").trim(), title: vi(String(r.title || "")), impact: String(r.impact || "").trim(), forecast: String(r.forecast || "").trim(), previous: String(r.previous || "").trim(), actual: String(r.actual || "").trim(), source: String(r.source || "").trim() };
    }).filter(function (r) { return r.impact === "High" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.title; }).sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; });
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
