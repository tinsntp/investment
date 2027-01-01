/* Summit: interactive "climb the mountain" view for the Balance card.
   Opens from the goal ring. Progress = balance / FIRE goal. Background + effects follow season / holiday.
   Asset keys (Assets tab): bg-summit-<theme> where theme = spring|summer|autumn|winter|tet|newyear|xmas|valentine|midautumn|halloween|national|laborday|hungking
   Optional: summit-climber, summit-sun (image urls). Missing keys fall back to a painted sky. ASCII only in this file. */
(function () {
  "use strict";
  var bal = 0, raf = 0, st = null;
  var ICO = { spring: "bi-flower1", summer: "bi-brightness-high-fill", autumn: "bi-wind", winter: "bi-snow2", tet: "bi-stars", newyear: "bi-stars", xmas: "bi-gift-fill", valentine: "bi-heart-fill", midautumn: "bi-moon-stars-fill", halloween: "bi-moon-fill", national: "bi-flag-fill", laborday: "bi-flag-fill", hungking: "bi-flag-fill" };
  var TH = {
    spring:    { n: "Spring",        sky: ["#7b8fd1", "#e7a9c4", "#fbe3d0"], gr: "#46507a", fx: "petal",  sun: "#fff2a8" },
    summer:    { n: "Summer",        sky: ["#2f6fb5", "#5fb0e0", "#ffd9a0"], gr: "#23506f", fx: "firefly", sun: "#fff06a" },
    autumn:    { n: "Autumn",        sky: ["#5b3a5e", "#c5684a", "#f3b35c"], gr: "#4a2f45", fx: "leaf",   sun: "#ffd24a" },
    winter:    { n: "Winter",        sky: ["#1b2340", "#3b4a7a", "#8fa3c9"], gr: "#2c3557", fx: "snow",   sun: "#e9f3ff" },
    tet:       { n: "Tet",           sky: ["#4a0d16", "#b3202f", "#f5a623"], gr: "#5a1620", fx: "firework", sun: "#ffe066", petals: 1 },
    newyear:   { n: "New Year",      sky: ["#0b1030", "#2a2c6b", "#7a5aa8"], gr: "#1c2050", fx: "firework", sun: "#fff3b0" },
    xmas:      { n: "Christmas",     sky: ["#0d2a2a", "#1d5a4a", "#a8c8b8"], gr: "#17403a", fx: "snow",   sun: "rgba(255,255,255,.85)", stars: 1 },
    valentine: { n: "Valentine",     sky: ["#3a1240", "#b5427a", "#f7b2c4"], gr: "#4a1f55", fx: "heart",  sun: "#ffd6e0" },
    midautumn: { n: "Mid-Autumn",    sky: ["#0d1233", "#2a2f6b", "#f0b84a"], gr: "#1c2250", fx: "lantern", sun: "#fff0b3" },
    halloween: { n: "Halloween",     sky: ["#120a1f", "#3b1a4d", "#d2691e"], gr: "#24123a", fx: "ember",  sun: "#ffb347" },
    national:  { n: "National Day",  sky: ["#5b0a12", "#c8232c", "#ffcc33"], gr: "#5a1218", fx: "star",   sun: "#ffe066" },
    laborday:  { n: "Labour Day",    sky: ["#5b0a12", "#c8232c", "#ffcc33"], gr: "#5a1218", fx: "star",   sun: "#ffe066" },
    hungking:  { n: "Hung Kings",    sky: ["#5b0a12", "#b8322a", "#f2c14e"], gr: "#5a1218", fx: "star",   sun: "#ffe066" }
  };
  function lunar(d) {
    try {
      var p = new Intl.DateTimeFormat("en-u-ca-chinese", { month: "numeric", day: "numeric" }).formatToParts(d), m = 0, dd = 0;
      p.forEach(function (x) { if (x.type === "month") m = parseInt(x.value, 10); if (x.type === "day") dd = parseInt(x.value, 10); });
      return m ? { m: m, d: dd } : null;
    } catch (e) { return null; }
  }
  function themeKey(now) {
    var q = location.search.match(/[?&]summit=([a-z]+)/); if (q && TH[q[1]]) return q[1];
    var m = now.getMonth() + 1, d = now.getDate(), l = lunar(now);
    if (l) {
      if (l.m === 1 && l.d <= 5) return "tet";
      if (l.m === 12 && l.d >= 27) return "tet";
      if (l.m === 8 && l.d >= 14 && l.d <= 16) return "midautumn";
      if (l.m === 3 && l.d === 10) return "hungking";
    }
    if (m === 1 && d <= 2) return "newyear";
    if (m === 12 && d === 31) return "newyear";
    if (m === 2 && d === 14) return "valentine";
    if ((m === 4 && d === 30) || (m === 5 && d === 1)) return "laborday";
    if (m === 9 && d <= 3) return "national";
    if (m === 10 && d === 31) return "halloween";
    if (m === 12 && d >= 23 && d <= 26) return "xmas";
    if (m >= 3 && m <= 5) return "spring";
    if (m >= 6 && m <= 8) return "summer";
    if (m >= 9 && m <= 11) return "autumn";
    return "winter";
  }
  function goal() { return (typeof goalTarget !== "undefined" && goalTarget > 0) ? goalTarget : 0; }
  function hidden() { try { return typeof balanceVisible !== "undefined" && !balanceVisible; } catch (e) { return false; } }
  function vnd(v) { return hidden() ? "***" : Math.round(v).toLocaleString("en-US") + "\u20ab"; }
  function short(v) {
    if (hidden()) return "***"; var a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toFixed(2) + "B"; if (a >= 1e6) return (v / 1e6).toFixed(1) + "M"; if (a >= 1e3) return Math.round(v / 1e3) + "K"; return String(Math.round(v));
  }
  function usd(v) { var r = (typeof USD_RATE !== "undefined" && USD_RATE) || 26300; return hidden() ? "" : "$" + Math.round(v / r).toLocaleString("en-US"); }

  /* ---------- terrain ---------- */
  var PEAK = 0.82;
  function mainP(x) {
    var b = x < PEAK ? Math.pow(x / PEAK, 1.3) : 1 - Math.pow((x - PEAK) / (1 - PEAK), 1.15) * 0.82;
    var fade = 1 - Math.min(1, Math.abs(x - PEAK) / 0.05);
    var det = 0.022 * Math.sin(x * 23 + 1.3) + 0.016 * Math.sin(x * 41 + .4) + 0.01 * Math.sin(x * 67 + 2.1);
    return Math.max(0.04, 0.1 + 0.74 * b + det * (1 - fade * .9));
  }
  function xOfP(pct) { return 0.04 + (PEAK - 0.04) * Math.max(0, Math.min(1, pct / 100)); }
  function pctOfP(x) { return Math.max(0, Math.min(100, (x - 0.04) / (PEAK - 0.04) * 100)); }


  /* ---------- projection: sheet plan until Dec 2028, then payroll net - expenses - debt payments until the goal is reached ---------- */
  var PROJ = null, projBusy = false, MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtD(d) { return d ? MON[d.getMonth()] + " " + d.getFullYear() : ""; }
  function num(v) { v = String(v || "").replace(/[^\d.\-]/g, ""); var n = parseFloat(v); return isNaN(n) ? 0 : n; }
  function buildProj() {
    var G = goal();
    if (!G || typeof fullSeries === "undefined" || !fullSeries || !fullSeries.length || typeof rawPayrollRows === "undefined" || !rawPayrollRows.length) return Promise.resolve(PROJ);
    var key = fullSeries.length + ":" + fullSeries[fullSeries.length - 1].balance + ":" + G + ":" + rawPayrollRows.length + ":" + (typeof monthlyExpenseGoal !== "undefined" ? monthlyExpenseGoal : 0);
    if (PROJ && PROJ.key === key) return Promise.resolve(PROJ);
    if (projBusy) return Promise.resolve(PROJ);
    projBusy = true;
    return fetch(DEBT_CSV_URL + "&t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.ok ? r.text() : ""; }).catch(function () { return ""; }).then(function (txt) {
      var pay = {}, lastDebt = null;
      String(txt).split("\n").forEach(function (ln) {
        if (!ln.trim()) return; var c = typeof parseCSVLine === "function" ? parseCSVLine(ln) : ln.split(","), m = String(c[0] || "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (m) { var k = m[3] + "-" + (parseInt(m[1], 10) - 1); pay[k] = Math.abs(num(c[3])) + Math.abs(num(c[4])); var dd = new Date(+m[3], +m[1] - 1, 1); if (!lastDebt || dd > lastDebt) lastDebt = dd; }
      });
      var net = {}, lastNet = 0, lastKey = null;
      rawPayrollRows.forEach(function (r) { net[r.year + "-" + (r.month - 1)] = r.net || 0; var kk = r.year * 12 + r.month; if (lastKey == null || kk > lastKey) { lastKey = kk; lastNet = r.net || 0; } });
      var E = (typeof monthlyExpenseGoal !== "undefined" && monthlyExpenseGoal > 0) ? monthlyExpenseGoal : 0;
      var cut = new Date(2029, 0, 1), dates = [], bal = [], i, last = null;
      for (i = 0; i < fullSeries.length; i++) { if (fullSeries[i].date >= cut) break; dates.push(fullSeries[i].date); bal.push(fullSeries[i].balance); }
      if (!dates.length) { projBusy = false; return PROJ; }
      var now = new Date(), todayIdx = 0; for (i = 0; i < dates.length; i++) if (dates[i].getFullYear() === now.getFullYear() && dates[i].getMonth() === now.getMonth()) todayIdx = i;
      var offs = [], j; for (j = 0; j < dates.length; j++) { var yy = dates[j].getFullYear(); if (yy < 2027 || yy > 2028 || j === 0) continue; var kk2 = yy + "-" + dates[j].getMonth(); offs.push((bal[j] - bal[j - 1]) - ((kk2 in net ? net[kk2] : lastNet) - E - (pay[kk2] || 0))); }
      offs.sort(function (a, b2) { return a - b2; }); var OFF = offs.length ? offs[Math.floor(offs.length / 2)] : 0;
      var d = new Date(dates[dates.length - 1].getFullYear(), dates[dates.length - 1].getMonth() + 1, 1), b = bal[bal.length - 1], eta = null, guard = 0, firstProj = dates.length;
      for (i = 0; i < dates.length; i++) if (bal[i] >= G && eta == null) eta = i;
      while (eta == null && guard++ < 300) {
        var k = d.getFullYear() + "-" + d.getMonth(), n = k in net ? net[k] : lastNet, dp = pay[k] || 0;
        b += n - E - dp + OFF; dates.push(new Date(d)); bal.push(b); if (b >= G) eta = dates.length - 1; d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      }
      window.__projSeries = null;
      PROJ = { key: key, dates: dates, bal: bal, todayIdx: todayIdx, firstProj: firstProj, etaIdx: eta, eta: eta != null ? dates[eta] : null, G: G, E: E, OFF: OFF };
      projBusy = false;
      window.__projSeries = dates.map(function (dd, q) { return { date: dd, balance: bal[q] }; });
      try { if (typeof currentRangeTC !== "undefined" && typeof renderChartTC === "function") renderChartTC(currentRangeTC); } catch (e) { }
      return PROJ;
    }).catch(function () { projBusy = false; return PROJ; });
  }
  function mkTerrain(P) {
    var N = P.bal.length, G = P.G, x0 = .04;
    function f(x) { return Math.max(0, Math.min(N - 1, (x - x0) / (PEAK - x0) * (N - 1))); }
    function balAt(x) { var q = f(x), i = Math.floor(q), r = q - i; return i >= N - 1 ? P.bal[N - 1] : P.bal[i] * (1 - r) + P.bal[i + 1] * r; }
    return {
      main: function (x) {
        if (x <= PEAK) return Math.max(.04, .1 + .74 * Math.min(1, Math.max(0, balAt(x)) / G) + .012 * Math.sin(x * 41 + .4));
        return .1 + .74 * Math.max(0, 1 - Math.pow((x - PEAK) / (1 - PEAK), 1.15) * .82);
      },
      xOf: function (pct) { var v = G * Math.max(0, Math.min(100, pct)) / 100, i; for (i = 0; i < N; i++) if (P.bal[i] >= v) { var pr = i ? P.bal[i - 1] : P.bal[0], dd = P.bal[i] - pr, r = dd > 0 && i ? (v - pr) / dd : 1; return x0 + (PEAK - x0) * ((i - 1 + r) < 0 ? 0 : (i - 1 + r)) / (N - 1); } return PEAK; },
      pctOf: function (x) { return Math.max(0, Math.min(100, balAt(x) / G * 100)); },
      dateOf: function (x) { return P.dates[Math.round(f(x))]; },
      dateAtPct: function (pct) { var v = G * pct / 100; for (var i = 0; i < N; i++) if (P.bal[i] >= v) return P.dates[i]; return null; }
    };
  }

  /* ---------- particles ---------- */
  function spawn(fx, W, H, init) {
    var p = { x: Math.random() * W, y: init ? Math.random() * H : -10, r: 1 + Math.random() * 2.5, vx: (Math.random() - .5) * .4, vy: .3 + Math.random() * .8, a: Math.random() * 6.28, s: Math.random() * 1.5 + .5, t: 0 };
    if (fx === "firefly") { p.y = H * (.4 + Math.random() * .5); p.vy = (Math.random() - .5) * .3; p.vx = (Math.random() - .5) * .4; }
    if (fx === "lantern" || fx === "ember") { p.y = init ? Math.random() * H : H + 10; p.vy = -(.25 + Math.random() * .5); p.r = 3 + Math.random() * 4; }
    if (fx === "heart") { p.r = 4 + Math.random() * 5; p.vy = -(.2 + Math.random() * .5); p.y = init ? Math.random() * H : H + 10; }
    if (fx === "leaf" || fx === "petal") { p.r = 3 + Math.random() * 3; p.vx = .3 + Math.random() * .6; }
    if (fx === "star") { p.r = 3 + Math.random() * 4; p.vy = .4 + Math.random() * .6; }
    return p;
  }
  function drawP(c, fx, p, th, tm) {
    c.save(); c.translate(p.x, p.y);
    if (fx === "snow") { c.fillStyle = "rgba(255,255,255,.85)"; c.beginPath(); c.arc(0, 0, p.r, 0, 6.28); c.fill(); }
    else if (fx === "petal") { c.rotate(p.a + tm * .001 * p.s); c.fillStyle = th.petals ? "rgba(255,214,102,.9)" : "rgba(255,190,214,.9)"; c.beginPath(); c.ellipse(0, 0, p.r * 1.6, p.r * .8, 0, 0, 6.28); c.fill(); }
    else if (fx === "leaf") { c.rotate(p.a + tm * .002 * p.s); c.fillStyle = ["#e0782b", "#c9402b", "#e8b339"][(p.s * 3 | 0) % 3]; c.beginPath(); c.ellipse(0, 0, p.r * 1.7, p.r * .9, 0, 0, 6.28); c.fill(); }
    else if (fx === "firefly") { var g = .4 + .6 * Math.abs(Math.sin(tm * .002 * p.s + p.a)); c.fillStyle = "rgba(255,245,150," + g + ")"; c.shadowColor = "#fff58a"; c.shadowBlur = 10; c.beginPath(); c.arc(0, 0, p.r, 0, 6.28); c.fill(); }
    else if (fx === "lantern" || fx === "ember") { var col = fx === "ember" ? "255,140,40" : "255,190,80"; c.shadowColor = "rgb(" + col + ")"; c.shadowBlur = 14; c.fillStyle = "rgba(" + col + ",.9)"; if (fx === "lantern") c.fillRect(-p.r, -p.r * 1.3, p.r * 2, p.r * 2.6); else { c.beginPath(); c.arc(0, 0, p.r * .5, 0, 6.28); c.fill(); } }
    else if (fx === "heart") { c.fillStyle = "rgba(255,120,160,.85)"; var r = p.r; c.beginPath(); c.moveTo(0, r * .35); c.bezierCurveTo(-r, -r * .6, -r * .2, -r * 1.1, 0, -r * .4); c.bezierCurveTo(r * .2, -r * 1.1, r, -r * .6, 0, r * .35); c.fill(); }
    else if (fx === "star") { c.rotate(p.a + tm * .002); c.fillStyle = "rgba(255,221,90,.9)"; c.beginPath(); for (var i = 0; i < 10; i++) { var rr = i % 2 ? p.r * .45 : p.r; c.lineTo(Math.cos(i * .6283) * rr, Math.sin(i * .6283) * rr); } c.closePath(); c.fill(); }
    c.restore();
  }

  /* ---------- modal ---------- */
  function close() { cancelAnimationFrame(raf); raf = 0; var o = document.getElementById("summitOverlay"); if (o) o.remove(); document.removeEventListener("keydown", esc); st = null; }
  function esc(e) { if (e.key === "Escape") close(); }

  function open() {
    if (document.getElementById("summitOverlay")) return;
    var G = goal(), tk = themeKey(new Date()), th = TH[tk], bgUrl = (window.A && (window.A("bg-summit-" + tk) || window.A("bg-summit-" + (th.fx === "snow" ? "winter" : "")))) || "";
    var main = mainP, xOf = xOfP, pctOf = pctOfP, dateOf = function () { return null; }, dateAtPct = function () { return null; }, TERR = null;
    var pct = G > 0 ? Math.max(0, bal / G * 100) : 0, shown = Math.min(100, pct);
    var ov = document.createElement("div"); ov.id = "summitOverlay"; ov.className = "sm-overlay";
    ov.innerHTML = '<div class="sm-card"><div class="sm-stage"><canvas class="sm-cv"></canvas>' +
      '<div class="sm-top"><div class="sm-ttl"><i class="bi bi-flag-fill"></i><span>Summit</span></div><div class="sm-theme"><i class="bi ' + ICO[tk] + '"></i><span>' + th.n + '</span></div><button type="button" class="sm-x" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>' +
      '<div class="sm-tip" style="display:none"></div></div>' +
      '<div class="sm-stats"><div class="sm-st"><em>Now</em><b id="smNow"></b><small id="smNowU"></small></div><div class="sm-st"><em>Progress</em><b id="smPct"></b><small id="smLeft"></small></div><div class="sm-st"><em>Goal</em><b id="smGoal"></b><small id="smGoalU"></small></div></div></div>';
    document.body.appendChild(ov);
    var stage = ov.querySelector(".sm-stage"), cv = ov.querySelector(".sm-cv"), tip = ov.querySelector(".sm-tip"), c = cv.getContext("2d");
    if (bgUrl && /^https?:\/\//i.test(bgUrl)) { stage.style.backgroundImage = "linear-gradient(180deg,rgba(0,0,0,.15),rgba(0,0,0,.35)),url('" + bgUrl.replace(/'/g, "%27") + "')"; stage.classList.add("has-img"); }
    else stage.style.background = "linear-gradient(180deg," + th.sky[0] + "," + th.sky[1] + " 55%," + th.sky[2] + ")";
    ov.querySelector("#smNow").textContent = vnd(bal); ov.querySelector("#smNowU").textContent = usd(bal);
    ov.querySelector("#smPct").textContent = G ? pct.toFixed(1) + "%" : "-"; ov.querySelector("#smLeft").textContent = G ? (pct >= 100 ? "Summit reached" : "Left " + short(G - bal)) : "";
    ov.querySelector("#smGoal").textContent = G ? vnd(G) : "-"; ov.querySelector("#smGoalU").textContent = usd(G);
    buildProj().then(function (P) {
      if (!P || !document.getElementById("summitOverlay")) return;
      TERR = mkTerrain(P); main = TERR.main; xOf = TERR.xOf; pctOf = TERR.pctOf; dateOf = TERR.dateOf; dateAtPct = TERR.dateAtPt || TERR.dateAtPct;
      var lf = ov.querySelector("#smLeft"); if (lf && G) lf.textContent = (pct >= 100 ? "Summit reached" : (P.eta ? "ETA " + fmtD(P.eta) : "Left " + short(G - bal)));
    });
    ov.querySelector(".sm-x").onclick = close; ov.onclick = function (e) { if (e.target === ov) close(); };
    document.addEventListener("keydown", esc);

    st = { W: 0, H: 0, t0: performance.now(), scrub: null, ps: [], hop: 0, flash: 0, bursts: [], tipT: 0 };
    var MS = [10, 25, 50, 75, 100];
    function size() {
      var dpr = Math.min(2, window.devicePixelRatio || 1), r = stage.getBoundingClientRect();
      st.W = r.width; st.H = r.height; cv.width = r.width * dpr; cv.height = r.height * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
      st.ps = []; for (var i = 0; i < (th.fx === "firework" ? 0 : 46); i++) st.ps.push(spawn(th.fx, st.W, st.H, true));
    }
    size(); window.addEventListener("resize", size, { once: true });
    function geo() { var W = st.W, H = st.H; return { x0: 14, x1: W - 14, yb: H * .66, hm: H * .5, dy: Math.max(9, H * .024) }; }
    function px(g, x) { return g.x0 + (g.x1 - g.x0) * x; }
    function py(g, x) { return g.yb - main(x) * g.hm; }
    function showTip(html, x, y, ms) {
      tip.innerHTML = html; tip.style.display = "block";
      var w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.max(8, Math.min(st.W - w - 8, x - w / 2)) + "px"; tip.style.top = Math.max(48, y - h - 14) + "px";
      clearTimeout(st.tipT); if (ms) st.tipT = setTimeout(function () { tip.style.display = "none"; }, ms);
    }
    function burst(x, y) { for (var i = 0; i < 26; i++) { var a = i / 26 * 6.283, v = 1 + Math.random() * 2.2; st.bursts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, col: ["#ffe066", "#ff7a59", "#7ce0ff", "#ff9bd2"][i % 4] }); } }

    function pos(e) { var r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function hit(p) {
      var g = geo(), i, sx = px(g, PEAK), sy = py(g, PEAK) - 46;
      if (Math.hypot(p.x - sx, p.y - sy) < 26) return { k: "sun", x: sx, y: sy };
      for (i = 0; i < MS.length - 1; i++) { var xx = px(g, xOf(MS[i])), yy = py(g, xOf(MS[i])) - 16; if (Math.hypot(p.x - xx, p.y - yy) < 20) return { k: "ms", v: MS[i], x: xx, y: yy }; }
      var cx = px(g, xOf(shown)), cy = py(g, xOf(shown)) - 14; if (Math.hypot(p.x - cx, p.y - cy) < 24) return { k: "me", x: cx, y: cy };
      return null;
    }
    function scrubTo(p) {
      var g = geo(), x = Math.max(xOf(0), Math.min(PEAK, (p.x - g.x0) / (g.x1 - g.x0))), pc = pctOf(x), v = G * pc / 100;
      st.scrub = x; var d = bal - v;
      showTip("<b>" + pc.toFixed(0) + "%</b> &middot; " + short(v) + (dateOf(x) ? " &middot; " + fmtD(dateOf(x)) : "") + (G ? (d >= 0 ? "<br><small>You passed this by " + short(d) + "</small>" : "<br><small>" + short(-d) + " to go</small>") : ""), px(g, x), py(g, x) - 20, 0);
    }
    var down = false;
    cv.addEventListener("pointerdown", function (e) {
      var p = pos(e), h = hit(p); down = true;
      if (h && h.k === "sun") { burst(h.x, h.y); showTip("<b>Goal</b><br>" + vnd(G) + "<br><small>" + usd(G) + (PROJ && PROJ.eta ? " &middot; ETA " + fmtD(PROJ.eta) : "") + "</small>", h.x, h.y - 20, 3500); st.scrub = null; down = false; return; }
      if (h && h.k === "ms") { var v = G * h.v / 100, ok = bal >= v; burst(h.x, h.y); showTip("<b>" + h.v + "% checkpoint</b><br>" + short(v) + "<br><small>" + (ok ? "Reached" : short(v - bal) + " to go") + "</small>", h.x, h.y - 10, 3500); st.scrub = null; down = false; return; }
      if (h && h.k === "me") { st.hop = performance.now(); showTip("<b>You are here</b><br>" + short(bal) + " &middot; " + pct.toFixed(1) + "%", h.x, h.y, 3000); st.scrub = null; down = false; return; }
      try { cv.setPointerCapture(e.pointerId); } catch (x) { } scrubTo(p);
    });
    cv.addEventListener("pointermove", function (e) { if (down) scrubTo(pos(e)); });
    function up() { if (!down) return; down = false; st.scrub = null; clearTimeout(st.tipT); st.tipT = setTimeout(function () { tip.style.display = "none"; }, 1400); }
    cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);

    function frame(now) {
      var tm = now - st.t0, g = geo(), W = st.W, H = st.H, i, k;
      c.clearRect(0, 0, W, H);
      // stars for night themes
      if (!stage.classList.contains("has-img") && (tk === "winter" || tk === "xmas" || tk === "newyear" || tk === "midautumn" || tk === "halloween")) {
        c.fillStyle = "rgba(255,255,255,.7)"; for (i = 0; i < 40; i++) { var sx = (i * 97.3 % 1) * W, sy = ((i * 53.7) % 1) * H * .45; c.globalAlpha = .35 + .5 * Math.abs(Math.sin(tm * .001 + i)); c.fillRect((i * 137.5) % W, (i * 71.3) % (H * .42), 1.6, 1.6); } c.globalAlpha = 1;
      }
      // goal sun at the peak
      var sunX = px(g, PEAK), sunY = py(g, PEAK) - 46, done = pct >= 100, pulse = 1 + .06 * Math.sin(tm * .003);
      var gr = c.createRadialGradient(sunX, sunY, 2, sunX, sunY, 46 * pulse); gr.addColorStop(0, th.sun); gr.addColorStop(.35, th.sun + "cc"); gr.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = gr; c.globalAlpha = done ? 1 : .8; c.beginPath(); c.arc(sunX, sunY, 46 * pulse, 0, 6.28); c.fill(); c.globalAlpha = 1;
      c.save(); c.shadowColor = th.sun; c.shadowBlur = 16; c.fillStyle = th.sun; c.beginPath(); c.arc(sunX, sunY, 15, 0, 6.28); c.fill(); c.restore(); star(c, sunX, sunY + .5, 8.5, 3.7, "#7c4a00");
      if (done) { c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 2; for (i = 0; i < 12; i++) { var a = i / 12 * 6.283 + tm * .0005; c.beginPath(); c.moveTo(sunX + Math.cos(a) * 30, sunY + Math.sin(a) * 30); c.lineTo(sunX + Math.cos(a) * 44, sunY + Math.sin(a) * 44); c.stroke(); } }
      // ridges (back to front): index 0 = main ridge, 1..8 stacked lines below
      var px0 = (st.scrubPx || 0);
      for (k = 0; k <= 8; k++) {
        c.beginPath();
        for (i = 0; i <= 120; i++) { var x = i / 120, y = py(g, x) + k * g.dy + (k ? Math.sin(x * (9 + k) + k * 1.7) * 3 * k * .4 : 0); if (i) c.lineTo(px(g, x), y); else c.moveTo(px(g, x), y); }
        if (k) { c.lineTo(g.x1, H); c.lineTo(g.x0, H); c.closePath(); var f = c.createLinearGradient(0, g.yb - g.hm * .5, 0, H); f.addColorStop(0, th.gr + "ee"); f.addColorStop(1, th.gr); c.fillStyle = f; c.fill(); }
        c.strokeStyle = "rgba(255,255,255," + (k ? Math.max(.3, .92 - k * .07) : .95) + ")"; c.lineWidth = k ? 1.1 : 1.6; c.lineJoin = "round"; if (k === 0) { c.setLineDash([2, 4]); } c.stroke(); c.setLineDash([]);
      }
      // conquered part: bright trail
      var prog = Math.min(1, tm / 1900), ease = 1 - Math.pow(1 - prog, 3), cur = xOf(shown * ease);
      c.save(); c.beginPath(); for (i = 0; i <= 80; i++) { var xx = xOf(0) + (cur - xOf(0)) * i / 80; if (i) c.lineTo(px(g, xx), py(g, xx)); else c.moveTo(px(g, xx), py(g, xx)); }
      c.strokeStyle = "#d9f24a"; c.lineWidth = 3.2; c.shadowColor = "#d9f24a"; c.shadowBlur = 12; c.lineCap = "round"; c.stroke(); c.restore();
      // checkpoint flags
      for (i = 0; i < MS.length - 1; i++) {
        var fx = px(g, xOf(MS[i])), fy = py(g, xOf(MS[i])), ok = shown * ease >= MS[i];
        c.fillStyle = ok ? "#14b8a6" : "rgba(255,255,255,.85)"; c.beginPath(); c.arc(fx, fy, 3.2, 0, 6.28); c.fill();
        pill(c, fx, fy - 10, MS[i] + "%", ok, 9);
      }
      // climber
      var cx = px(g, cur), cy = py(g, cur), walking = prog < 1, hopT = Math.max(0, 1 - (now - st.hop) / 450), hop = st.hop ? Math.sin(hopT * 3.14) * 14 * (hopT > 0 ? 1 : 0) : 0;
      drawClimber(c, cx, cy - hop, walking ? tm * .012 : 0, 1, "#ffffff");
      pill(c, cx, cy - 44 - hop, (shown * ease).toFixed(0) + "%", true, 11);
      if (st.scrub != null) { var gx = px(g, st.scrub), gy = py(g, st.scrub); c.globalAlpha = .6; drawClimber(c, gx, gy, 0, .8, "rgba(255,255,255,.85)"); c.globalAlpha = 1; c.strokeStyle = "rgba(255,255,255,.6)"; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(gx, gy); c.lineTo(gx, H - 6); c.stroke(); c.setLineDash([]); }
      // particles / fireworks
      if (th.fx === "firework") { if (Math.random() < .004) burst(W * (.15 + Math.random() * .7), H * (.12 + Math.random() * .3)); }
      else for (i = 0; i < st.ps.length; i++) {
        var p = st.ps[i]; p.x += p.vx + Math.sin(tm * .001 * p.s + p.a) * .3; p.y += p.vy; drawP(c, th.fx, p, th, tm);
        if (p.y > H + 12 || p.y < -14 || p.x > W + 14 || p.x < -14) { if (th.fx === "firefly") { p.vy = -p.vy; p.vx = -p.vx; } else st.ps[i] = spawn(th.fx, W, H, false); }
      }
      for (i = st.bursts.length - 1; i >= 0; i--) { var b = st.bursts[i]; b.x += b.vx; b.y += b.vy; b.vy += .03; b.l -= .014; if (b.l <= 0) { st.bursts.splice(i, 1); continue; } c.globalAlpha = b.l; c.fillStyle = b.col; c.beginPath(); c.arc(b.x, b.y, 2, 0, 6.28); c.fill(); } c.globalAlpha = 1;
      if (done && prog >= 1 && Math.random() < .004) burst(sunX + (Math.random() - .5) * 60, sunY + (Math.random() - .5) * 40);
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    if (!G) showTip("Goal not loaded yet", st.W / 2, st.H / 2, 2500);
  }

  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r); c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r); c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath(); }
  function pill(c, x, y, text, on, fs) {
    c.font = "700 " + (fs || 9) + "px system-ui,sans-serif"; var w = c.measureText(text).width + 12, h = (fs || 9) + 8;
    c.save(); c.shadowColor = "rgba(0,0,0,.35)"; c.shadowBlur = 6; c.shadowOffsetY = 2; c.fillStyle = on ? "#14b8a6" : "rgba(15,23,42,.72)"; rr(c, x - w / 2, y - h, w, h, h / 2); c.fill(); c.restore();
    c.fillStyle = on ? "#042f2e" : "#fff"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, x, y - h / 2 + .5); c.textBaseline = "alphabetic";
  }
  function star(c, x, y, R, r, col) { c.beginPath(); for (var i = 0; i < 10; i++) { var a = -1.5708 + i * .62832, q = i % 2 ? r : R; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fillStyle = col; c.fill(); }
  function drawClimber(c, x, y, ph, s, col) {
    c.save(); c.translate(x, y); c.scale(s, s);
    var sw = Math.sin(ph), bob = Math.abs(sw) * 1.6;
    c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(0, 1, 9 - bob * .4, 2.6, 0, 0, 6.28); c.fill();
    c.translate(0, -bob);
    c.shadowColor = "rgba(20,184,166,.55)"; c.shadowBlur = 10;
    c.fillStyle = col; rr(c, -6.5, -22, 13, 19, 6.5); c.fill();                      // body (capsule)
    c.shadowBlur = 0; c.fillStyle = "#14b8a6"; rr(c, -9.5, -19, 5, 11, 2.5); c.fill(); // backpack
    c.fillStyle = col; c.beginPath(); c.arc(1, -28, 5.4, 0, 6.28); c.fill();         // head
    c.fillStyle = "#0f766e"; c.beginPath(); c.arc(2.6, -28.4, 1.1, 0, 6.28); c.fill(); // eye
    c.fillStyle = "rgba(15,23,42,.55)"; c.beginPath(); c.ellipse(-2.5 + sw * 2, -2.6, 2.6, 1.7, 0, 0, 6.28); c.ellipse(3 - sw * 2, -2.6, 2.6, 1.7, 0, 0, 6.28); c.fill(); // feet
    c.restore();
  }

  /* ---------- live overlay: climber / ridges / flags / sun drawn directly on the balance chart ---------- */
  function initLive() {
    var wrap = document.getElementById("chart-wrap");
    if (!wrap || wrap.__live) return; wrap.__live = 1;
    var tk = themeKey(new Date()), th = TH[tk], cv = document.createElement("canvas"); cv.className = "sm-live"; wrap.appendChild(cv);
    var bgUrl = window.A ? window.A("bg-summit-" + tk) : "";
    if (bgUrl && /^https?:\/\//i.test(bgUrl)) { var bgd = document.createElement("div"); bgd.className = "sm-live-bg"; bgd.style.backgroundImage = "url('" + bgUrl.replace(/'/g, "%27") + "')"; wrap.insertBefore(bgd, wrap.firstChild); }
    var c = cv.getContext("2d"), W = 0, H = 0, t0 = performance.now(), ps = [], hop = 0, hover = -1, bursts = [], lastKey = "", seen = 0, fade = 0;
    function resize() { var r = wrap.getBoundingClientRect(); if (!r.width || !r.height) return false; var d = Math.min(2, devicePixelRatio || 1); if (Math.abs(r.width - W) > 1 || Math.abs(r.height - H) > 1) { W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); ps = []; if (th.fx !== "firework") for (var i = 0; i < 22; i++) ps.push(spawn(th.fx, W, H, true)); } return true; }
    function onlyBalance() { try { return lineVisibility.balance && !lineVisibility.invest && !lineVisibility.expense && !lineVisibility.debt; } catch (e) { return true; } }
    function xy(p) { return { x: p.x / 640 * W, y: p.y / 300 * H }; }
    function levelY(pts, G, v) {
      var hi = pts[0], lo = pts[0], i; for (i = 0; i < pts.length; i++) { if (pts[i].balance > hi.balance) hi = pts[i]; if (pts[i].balance < lo.balance) lo = pts[i]; }
      if (hi.balance === lo.balance) return null; var y = hi.y + (v - hi.balance) * (lo.y - hi.y) / (lo.balance - hi.balance); return y / 300 * H;
    }
    function burstAt(x, y) { for (var i = 0; i < 22; i++) { var a = i / 22 * 6.283, v = 1 + Math.random() * 2; bursts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, col: ["#ffe066", "#d9f24a", "#7ce0ff", "#ff9bd2"][i % 4] }); } }
    function local(e) { var r = wrap.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    var geo = { sun: null, me: null, pts: null };
    var tipEl = null, tipT = 0;
    function sunTip(x, y) {
      if (!tipEl) { tipEl = document.createElement("div"); tipEl.style.cssText = "position:absolute;z-index:6;background:#fff;color:#000;padding:6px 9px;border-radius:8px;font-size:.72rem;line-height:1.3;box-shadow:0 4px 14px rgba(0,0,0,.35);pointer-events:none;white-space:nowrap;transition:opacity .2s"; wrap.appendChild(tipEl); }
      var Gv = goal(); tipEl.innerHTML = "<b>Goal</b> " + short(Gv) + (PROJ && PROJ.eta ? "<br>ETA " + fmtD(PROJ.eta) : ""); tipEl.style.opacity = "1";
      tipEl.style.left = Math.max(4, Math.min(W - 110, x - 55)) + "px"; tipEl.style.top = Math.max(4, Math.min(H - 40, y + 16)) + "px";
      clearTimeout(tipT); tipT = setTimeout(function () { tipEl.style.opacity = "0"; }, 3000);
    }
    wrap.addEventListener("pointerdown", function (e) {
      if (!geo.sun || fade < .5) return; var p = local(e);
      if (Math.hypot(p.x - geo.sun.x, p.y - geo.sun.y) < 26) { burstAt(geo.sun.x, geo.sun.y); sunTip(geo.sun.x, geo.sun.y); }
      else if (geo.me && Math.hypot(p.x - geo.me.x, p.y - geo.me.y + 12) < 22) hop = performance.now();
    });
    wrap.addEventListener("pointermove", function (e) {
      var pts = window.currentXY; if (!pts || !pts.length || !W) return; var px = local(e).x / W * 640, bi = 0, bd = 1e9;
      for (var i = 0; i < pts.length; i++) { var d = Math.abs(pts[i].x - px); if (d < bd) { bd = d; bi = i; } } hover = bi;
    });
    wrap.addEventListener("pointerleave", function () { hover = -1; });
    function frame(now) {
      requestAnimationFrame(frame);
      if (document.hidden || !resize()) { return; }
      var pts = window.currentXY, G = goal(), show = pts && pts.length > 1 && G > 0 && onlyBalance();
      fade += ((show ? 1 : 0) - fade) * .15; if (fade < .02) { c.clearRect(0, 0, W, H); return; }
      var key = pts.length + ":" + pts[0].balance + ":" + pts[pts.length - 1].balance; if (key !== lastKey) { lastKey = key; t0 = now; }
      var tm = now - t0, i, k, idx = Math.max(0, Math.min(pts.length - 1, typeof getCurrentMonthIndex === "function" ? getCurrentMonthIndex() : pts.length - 1));
      var curBal = pts[idx].balance, pct = curBal / G * 100, todayInView = true;
      c.clearRect(0, 0, W, H); c.globalAlpha = fade;
      // stacked ridge lines under the balance line
      for (k = 1; k <= 5; k++) {
        c.beginPath(); for (i = 0; i < pts.length; i++) { var q = xy(pts[i]), yy = q.y + k * 7 + Math.sin(q.x * .03 + k) * 1.4; i ? c.lineTo(q.x, yy) : c.moveTo(q.x, yy); }
        c.strokeStyle = "rgba(255,255,255," + (.34 - k * .055) + ")"; c.lineWidth = 1; c.lineJoin = "round"; c.stroke();
      }
      // trail up to today (animated)
      var prog = Math.min(1, tm / 1800), ease = 1 - Math.pow(1 - prog, 3), fIdx = idx * ease, i0 = Math.floor(fIdx);
      c.beginPath(); for (i = 0; i <= i0; i++) { var a = xy(pts[i]); i ? c.lineTo(a.x, a.y) : c.moveTo(a.x, a.y); }
      var fp = xy(pts[Math.min(idx, i0)]), np = xy(pts[Math.min(idx, i0 + 1)]), fr = fIdx - i0, cx = fp.x + (np.x - fp.x) * fr, cy = fp.y + (np.y - fp.y) * fr; c.lineTo(cx, cy);
      c.strokeStyle = "#d9f24a"; c.lineWidth = 2.6; c.shadowColor = "#d9f24a"; c.shadowBlur = 10; c.lineCap = "round"; c.stroke(); c.shadowBlur = 0;
      // everything below is placed ON the chart line by balance value: find where the line reaches a level
      function cross(v) {
        for (var j = 0; j < pts.length; j++) if (pts[j].balance >= v) {
          if (j === 0) return xy(pts[0]); var A = xy(pts[j - 1]), B = xy(pts[j]), d = pts[j].balance - pts[j - 1].balance, f = d ? (v - pts[j - 1].balance) / d : 0; return { x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f };
        }
        return null;
      }
      var MS = [10, 25, 50, 75], nextDone = false, reached = cross(G), gp = reached || xy(pts[pts.length - 1]), sx = gp.x, sy = gp.y - 20;
      sx = Math.max(24, Math.min(W - 24, sx)); sy = Math.max(26, sy);
      for (i = 0; i < MS.length; i++) {
        var lv = G * MS[i] / 100, cp = cross(lv), ok = curBal >= lv; if (!cp) continue;
        c.fillStyle = ok ? "#14b8a6" : "rgba(255,255,255,.9)"; c.beginPath(); c.arc(cp.x, cp.y, 3, 0, 6.28); c.fill();
        pill(c, cp.x, cp.y - 8, MS[i] + "%" + (!ok && !nextDone ? " " + short(lv) : ""), ok, 8); if (!ok) nextDone = true;
      }
      // goal sun sits on the line where balance reaches the goal (or at the end of the line if it is not reached inside this range)
      var pulse = 1 + .06 * Math.sin(now * .003), g = c.createRadialGradient(sx, sy, 2, sx, sy, 28 * pulse);
      g.addColorStop(0, th.sun + "ee"); g.addColorStop(.45, th.sun + "55"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.beginPath(); c.arc(sx, sy, 28 * pulse, 0, 6.28); c.fill();
      c.save(); c.shadowColor = th.sun; c.shadowBlur = 12; c.fillStyle = th.sun; c.beginPath(); c.arc(sx, sy, 11, 0, 6.28); c.fill(); c.restore();
      star(c, sx, sy + .5, 6.4, 2.8, "#7c4a00");
      var gl = short(G) + (reached ? "" : " goal") + (PROJ && PROJ.eta ? " \u00b7 " + fmtD(PROJ.eta) : ""); c.font = "700 9px system-ui,sans-serif"; var gw = c.measureText(gl).width + 12;
      pill(c, Math.max(gw / 2 + 2, Math.min(W - gw / 2 - 2, sx)), (sy - 16 - 17 < 6 ? sy + 38 : sy - 16), gl, false, 9);
      // climber
      var ht = Math.max(0, 1 - (now - hop) / 450), hp = hop ? Math.sin(ht * 3.14) * 12 : 0, walking = prog < 1;
      drawClimber(c, cx, cy - hp, walking ? now * .012 : 0, .85, "#ffffff");
      pill(c, cx, cy - 38 - hp, (pct * ease).toFixed(0) + "%", true, 9);
      geo.sun = { x: sx, y: sy }; geo.me = { x: cx, y: cy };
      // hover ghost
      if (hover >= 0 && hover < pts.length) { var hq = xy(pts[hover]), hp2 = pts[hover].balance / G * 100; c.globalAlpha = fade * .7; drawClimber(c, hq.x, hq.y, 0, .7, "rgba(255,255,255,.85)"); c.globalAlpha = fade; c.font = "600 9px system-ui,sans-serif"; c.fillStyle = "#fff"; c.textAlign = "center"; c.fillText(hp2.toFixed(0) + "% of goal", Math.max(34, Math.min(W - 34, hq.x)), Math.max(14, hq.y - 30)); }
      // particles + bursts
      if (th.fx === "firework") { if (Math.random() < .0018) burstAt(W * (.1 + Math.random() * .7), H * (.1 + Math.random() * .3)); }
      else for (i = 0; i < ps.length; i++) { var pp = ps[i]; pp.x += pp.vx + Math.sin(now * .001 * pp.s + pp.a) * .25; pp.y += pp.vy; drawP(c, th.fx, pp, th, now); if (pp.y > H + 10 || pp.y < -12 || pp.x > W + 12 || pp.x < -12) { if (th.fx === "firefly") { pp.vy = -pp.vy; pp.vx = -pp.vx; } else ps[i] = spawn(th.fx, W, H, false); } }
      for (i = bursts.length - 1; i >= 0; i--) { var b = bursts[i]; b.x += b.vx; b.y += b.vy; b.vy += .03; b.l -= .015; if (b.l <= 0) { bursts.splice(i, 1); continue; } c.globalAlpha = fade * b.l; c.fillStyle = b.col; c.beginPath(); c.arc(b.x, b.y, 2, 0, 6.28); c.fill(); }
      c.globalAlpha = 1;
    }
    requestAnimationFrame(frame);
  }

  function init() {
    var o = window.updateGoalRing;
    if (typeof o === "function" && !o.__summit) {
      var w = function (b) { bal = +b || 0; var r = o.apply(this, arguments); try { buildProj(); } catch (e) { } return r; }; w.__summit = 1; window.updateGoalRing = w;
    }
    initLive();
    var ring = document.getElementById("goal-ring-wrap");
    if (ring && !ring.__summit) {
      ring.__summit = 1; ring.style.cursor = "pointer"; ring.title = "Summit";
      ring.addEventListener("click", function (e) { e.stopPropagation(); if (!bal && typeof totalBalanceVND !== "undefined") bal = totalBalanceVND || 0; open(); });
    }
  }
  window.openSummit = open;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
