/* Overview popup (star button next to Expense calendar in Recent).
   Three groups - Money / Invest / Agenda - made of coloured panels whose text is written as sentences with inline icon badges.
   Reads existing app globals only. Real item icons (urls come from the data/sheets, never hardcoded) are used when available. */
(function () {
    "use strict";
    var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var TRANSFER = { "bank transfer": 1, "withdraw": 1, "e-wallet": 1, "": 1 };
    var FAMILY = /(mom|mommy|mother|dad|father|brother|sister|family|gia dinh|\bcat\b|\bdog\b|pet)/i;
    var modal = null, io = null, loopTimer = null;

    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    function vnd(n, signed) {
        var a = Math.abs(n), s = n < 0 ? "-" : (signed ? "+" : "");
        if (a >= 1e9) return s + (a / 1e9).toFixed(2).replace(/\.?0+$/, "") + " tỷ";
        if (a >= 1e6) return s + (a / 1e6).toFixed(1).replace(/\.0$/, "") + "tr";
        if (a >= 1e3) return s + Math.round(a / 1e3) + "k";
        return s + Math.round(a);
    }
    function full(n) { return Math.round(n).toLocaleString("en-US"); }
    function pct(n, d) { return (n >= 0 ? "+" : "-") + Math.abs(n).toFixed(d == null ? 1 : d) + "%"; }
    function pdate(s) { var m = String(s).match(/(\d+)\/(\d+)\/(\d+)/); return m ? new Date(+m[3], +m[1] - 1, +m[2]) : null; }
    function ymd(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
    function isTransfer(it) { return !!TRANSFER[String(it.title || "").trim().toLowerCase()]; }
    function sgn(n) { return n >= 0 ? "up-right" : "down-right"; }

    /* ---------- data ---------- */
    function spendStats() {
        var now = new Date(), y = now.getFullYear(), m = now.getMonth(), all = window.allParsedItems || [];
        var spend = 0, n = 0, cats = {}, days = {}, big = null, dow = [0, 0, 0, 0, 0, 0, 0], prevSpend = 0, any = false;
        var pm = new Date(y, m - 1, 1);
        for (var i = 0; i < all.length; i++) {
            var d = pdate(all[i].date); if (!d) continue;
            var amt = Number(all[i].amount) || 0, sameM = d.getFullYear() === y && d.getMonth() === m, prevM = d.getFullYear() === pm.getFullYear() && d.getMonth() === pm.getMonth();
            if (sameM) any = true;
            if (amt >= 0 || isTransfer(all[i])) continue;
            var a = -amt;
            if (prevM) prevSpend += a;
            if (!sameM) continue;
            spend += a; n++;
            var t = all[i].title || "Other";
            cats[t] = cats[t] || { sum: 0, n: 0, icon: all[i].icon || "" }; cats[t].sum += a; cats[t].n++;
            days[d.getDate()] = (days[d.getDate()] || 0) + a; dow[d.getDay()] += a;
            if (!FAMILY.test(t) && (!big || a > big.a)) big = { a: a, it: all[i], d: d };
        }
        var dim = new Date(y, m + 1, 0).getDate(), el = now.getDate(), noSpend = 0;
        for (var k = 1; k <= el; k++) if (!days[k]) noSpend++;
        var top = Object.keys(cats).filter(function (k) { return !FAMILY.test(k); }).map(function (k) { return { name: k, sum: cats[k].sum, n: cats[k].n, icon: cats[k].icon }; }).sort(function (a, b) { return b.sum - a.sum; });
        var bd = 0, bi = -1; dow.forEach(function (v, i) { if (v > bd) { bd = v; bi = i; } });
        return { spend: spend, prev: prevSpend, n: n, top: top, big: big, noSpend: noSpend, perDay: el ? spend / el : 0, proj: el ? spend / el * dim : 0, busiest: bi < 0 ? "" : DOW[bi], any: any };
    }
    function seriesAt(arr, y, m) {
        if (!arr) return null;
        for (var i = 0; i < arr.length; i++) { var d = new Date(arr[i].date); if (d.getFullYear() === y && d.getMonth() === m) return arr[i]; }
        return null;
    }
    function curIdx() { try { if (typeof getCurrentMonthIndex === "function") return getCurrentMonthIndex(); } catch (e) { } return 0; }
    function iconMaps() {
        var sym = {};
        (window.__wlItems || []).forEach(function (x) { if (x.iconUrl) sym[String(x.symbol).toUpperCase()] = x.iconUrl; });
        (window.currentPortfolioGroups || []).forEach(function (g) { if (g.iconUrl && !sym[String(g.symbol).toUpperCase()]) sym[String(g.symbol).toUpperCase()] = g.iconUrl; });
        var subs = (window.globalSubItems || []).map(function (s) { return { n: String(s.name || "").toLowerCase(), u: s.iconUrl || "" }; });
        return { sym: sym, subs: subs };
    }
    function catIcon(name) {
        var n = String(name).toLowerCase();
        var map = [["groc", "basket2-fill"], ["rest", "cup-hot-fill"], ["coffee", "cup-straw"], ["travel", "airplane-fill"], ["health", "heart-pulse-fill"], ["shop", "bag-fill"], ["sub", "arrow-repeat"], ["electric", "lightning-charge-fill"], ["water", "droplet-fill"], ["rent", "house-fill"], ["cinema", "film"], ["plant", "flower1"]];
        for (var i = 0; i < map.length; i++) if (n.indexOf(map[i][0]) >= 0) return map[i][1];
        return "tag-fill";
    }

    /* ---------- badge / panel building blocks ---------- */
    // shape: c circle, s squircle, p pill (text). url = real item icon (falls back to the bootstrap icon underneath)
    function bd(shape, color, icon, text, url) {
        var img = url && /^https?:/i.test(url) ? '<img src="' + esc(url) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : "";
        return '<span class="ov-b ' + shape + ' ' + color + (img ? " img" : "") + '"><i class="bi bi-' + icon + '"></i>' + img + (text != null && text !== "" ? '<em>' + esc(text) + '</em>' : "") + '</span>';
    }
    function panel(tone, icon, title, body, cls) {
        return '<div class="ov-panel t-' + tone + ' ' + (cls || "") + '"><div class="ov-ph">' + icon + '<span>' + title + '</span></div><div class="ov-txt">' + body + '</div></div>';
    }
    function marq(items) {
        var t = items.filter(Boolean).map(function (x) { return '<span>' + esc(x) + '</span><b>\u2726</b>'; }).join("");
        return '<div class="ov-marq"><div class="ov-marq-t">' + t + t + '</div></div>';
    }
    function group(cls, title, icon, dots, ticker, panels) {
        return '<section class="ov-group ' + cls + '"><header class="ov-gh"><div class="ov-dots2">' + dots.map(function (c) { return '<i class="' + c + '"></i>'; }).join("") + '</div><h2>' + title + icon + '</h2></header>' + (ticker || "") + '<div class="ov-panels">' + panels.join("") + '</div></section>';
    }

    /* ---------- MONEY ---------- */
    function pBalance() {
        var idx = curIdx(), pts = window.currentXY || [], p = pts[idx] || {}, bal = p.balance, mom = p.momDelta;
        if (bal == null) return "";
        var goal = window.goalTarget || 0, g = goal > 0 ? Math.max(0, Math.min(100, bal / goal * 100)) : 0;
        var dd = (window.currentDebtTotalXY || [])[idx], debt = dd && dd.amount ? Math.abs(dd.amount) : 0;
        var body = '<b class="ov-cnt" data-n="' + Math.round(bal) + '">' + full(bal) + '</b>\u20ab' +
            (mom != null ? ' ' + bd("p", mom >= 0 ? "green" : "pink", "arrow-" + sgn(mom), vnd(mom, true)) + ' <span class="mut">vs last month</span>' : "") +
            (debt ? '<div class="ov-line">Debt ' + bd("s", "black", "credit-card-2-front-fill") + ' <b>' + vnd(debt) + '</b></div>' : "") +
            (goal ? '<div class="ov-line">Goal ' + bd("c", "yellow", "bullseye") + ' <b class="ov-cnt" data-n="' + g.toFixed(1) + '" data-d="1" data-suf="%">' + g.toFixed(1) + '%</b> <span class="mut">of ' + vnd(goal) + '</span></div><div class="ov-bar"><i style="--w:' + g.toFixed(1) + '%"></i></div>' : "");
        return panel("blue", bd("c", "white", "wallet2"), "Balance", body);
    }
    function pSpend(st, goal) {
        if (!st.any) return "";
        var used = goal > 0 ? st.spend / goal * 100 : 0, over = goal > 0 && st.spend > goal;
        var dlt = st.prev ? (st.spend - st.prev) / st.prev * 100 : null, pm = MONTHS[(new Date().getMonth() + 11) % 12].slice(0, 3);
        var body = 'Spent ' + bd("c", "pink", "receipt") + ' <b>' + vnd(st.spend) + '</b>' +
            (goal ? ' ' + bd("p", over ? "red" : "green", over ? "exclamation-triangle-fill" : "check2-circle", used.toFixed(0) + "% of budget") : "") +
            (dlt != null ? ' ' + bd("p", dlt <= 0 ? "green" : "orange", "arrow-" + (dlt <= 0 ? "down" : "up") + "-right", pct(dlt, 0) + " vs " + pm) : "") +
            (goal ? '<div class="ov-bar ' + (over ? "over" : "") + '"><i style="--w:' + Math.min(100, used).toFixed(1) + '%"></i></div>' : "") +
            '<div class="ov-line"><b>' + st.n + '</b> purchases ' + bd("s", "black", "bag-fill") + ' <b>' + vnd(st.perDay) + '</b>/day ' + bd("c", "yellow", "calendar-day-fill") + '</div>' +
            '<div class="ov-line"><b>' + st.noSpend + '</b> no-spend days ' + bd("c", "white", "moon-stars-fill") + (st.busiest ? ' Priciest ' + bd("p", "white", "calendar-week", st.busiest) : "") + '</div>' +
            '<div class="ov-line">Pace ' + bd("s", "orange", "speedometer2") + ' <b>' + vnd(st.proj) + '</b> <span class="mut">by month end</span></div>';
        return panel("pink", bd("s", "white", "credit-card-fill"), "Spending", body);
    }
    function pIncome(st) {
        var now = new Date(), inc = seriesAt(window.incomeSeries, now.getFullYear(), now.getMonth()), a = inc ? inc.amount : 0;
        if (!a) return "";
        var saved = a - st.spend, rate = a ? saved / a * 100 : 0;
        var body = 'Income ' + bd("c", "white", "piggy-bank-fill") + ' <b>' + vnd(a) + '</b><div class="ov-line">Kept ' + bd("s", saved >= 0 ? "yellow" : "pink", "safe2-fill") + ' <b>' + vnd(saved) + '</b> ' + bd("p", rate >= 30 ? "yellow" : "pink", "percent", rate.toFixed(0) + "% saved") + '</div>';
        return panel("green", bd("s", "white", "cash-stack"), "Income", body);
    }
    function pTop(st) {
        if (!st.top.length) return "";
        var cols = ["brown", "yellow", "blue", "pink"], shapes = ["s", "c", "s", "c"];
        var body = st.top.slice(0, 4).map(function (c, i) {
            return '<div class="ov-line">' + bd(shapes[i], cols[i], catIcon(c.name), "", c.icon) + ' <span class="ov-nm">' + esc(c.name) + '</span> <b>' + vnd(c.sum) + '</b> ' + bd("p", "white", "hash", c.n + "x") + '</div>';
        }).join("");
        if (st.big) body += '<div class="ov-line">Biggest ' + bd("c", "orange", "lightning-charge-fill", "", st.big.it.icon) + ' <b>' + vnd(st.big.a) + '</b> <span class="mut">' + esc(st.big.it.title || "") + ' \u00b7 ' + st.big.d.getDate() + '/' + (st.big.d.getMonth() + 1) + '</span></div>';
        return panel("yellow", bd("c", "white", "bar-chart-fill"), "Top spends", body);
    }

    /* ---------- INVEST ---------- */
    function pInvest() {
        var b = window.navCategoryBalances, total = window.navFullTotalValue;
        if (!b || !total) return "";
        var pn = window.navCategoryPnls || {}, im = window.navFullCategoryIconMap || {};
        var order = [["STOCK", "Stock", "graph-up-arrow", "yellow", "s", "Stock"], ["CRYPTO", "Crypto", "currency-bitcoin", "orange", "c", ""], ["FOREX", "Forex", "currency-exchange", "blue", "s", "Forex"], ["SAVING", "Saving", "bank2", "green", "c", "Saving"]];
        var body = '<b class="ov-cnt" data-n="' + Math.round(total) + '" data-fmt="vnd">' + vnd(total) + '</b>' + order.map(function (o) {
            var v = b[o[0]] || 0; if (!v) return "";
            var pl = pn[o[0]], badge = pl ? ' ' + bd("p", pl >= 0 ? "green" : "pink", "arrow-" + sgn(pl), vnd(pl, true)) : "";
            return '<div class="ov-line">' + bd(o[4], o[3], o[2], "", o[5] ? im[o[5]] : "") + ' <span class="ov-nm">' + o[1] + '</span> <b>' + vnd(v) + '</b>' + badge + '</div>';
        }).join("");
        return panel("glass", bd("c", "blue", "pie-chart-fill"), "Invested", body);
    }
    function pMarket() {
        var parts = [], s = window.__gfGet && window.__gfGet();
        if (s && s.daily && s.daily.length) {
            var d = s.daily, last = d[d.length - 1], prev = d.length > 1 ? d[d.length - 2] : null, sell = last.sjc[1], chg = prev && prev.sjc[1] ? sell - prev.sjc[1] : 0, usd = (last.vcb && last.vcb[2]) || last.usd;
            parts.push('<div class="ov-line" id="ov-gold">SJC gold ' + bd("c", "brown", "gem") + ' <b>' + (sell ? (sell / 1e6).toFixed(2) + 'tr' : "-") + '</b>' + (chg ? ' ' + bd("p", chg > 0 ? "green" : "pink", "arrow-" + sgn(chg), vnd(chg, true)) : "") + '</div>');
            parts.push('<div class="ov-line">USD ' + bd("s", "green", "currency-dollar") + ' <b>' + (usd ? full(usd) : "-") + '</b>' + (last.xau ? ' XAU ' + bd("c", "yellow", "brightness-high-fill") + ' <b>$' + full(last.xau) + '</b>' : "") + '</div>');
        } else parts.push('<div class="ov-line" id="ov-gold">SJC gold ' + bd("c", "brown", "gem") + ' <span class="mut">loading...</span></div>');
        var items = window.__wlItems, idx = window.__wlIndex;
        function sp(x) { return (x.isPositive ? 1 : x.isZero ? 0 : -1) * (x.absPct != null ? x.absPct : Math.abs(x.pctVal || 0)); }
        var vi = document.getElementById("vnindex-icon"), viUrl = vi && vi.getAttribute("src") || "";
        if (idx) parts.push('<div class="ov-line">VN-Index ' + bd("c", "white", "graph-up", "", viUrl) + ' ' + bd("p", sp(idx) >= 0 ? "green" : "pink", "arrow-" + sgn(sp(idx)), pct(sp(idx), 2)) + '</div>');
        if (items && items.length) {
            var sg = items.map(function (x) { return { s: x.symbol, p: sp(x), u: x.iconUrl || "" }; }).sort(function (a, b) { return b.p - a.p; });
            var up = sg[0], dn = sg[sg.length - 1];
            parts.push('<div class="ov-line">Best ' + bd("s", "green", "trophy-fill", "", up.u) + ' <b>' + esc(up.s) + '</b> ' + bd("p", up.p >= 0 ? "green" : "pink", "arrow-" + sgn(up.p), pct(up.p, 2)) + '</div>');
            parts.push('<div class="ov-line">Worst ' + bd("s", "pink", "emoji-frown-fill", "", dn.u) + ' <b>' + esc(dn.s) + '</b> ' + bd("p", dn.p >= 0 ? "green" : "pink", "arrow-" + sgn(dn.p), pct(dn.p, 2)) + '</div>');
        }
        return panel("black", bd("s", "white", "globe2"), "Markets", parts.join(""));
    }

    /* ---------- AGENDA ---------- */
    function econIcon(t) {
        t = t.toLowerCase();
        if (/cpi|ppi|inflation|pce|price/.test(t)) return ["graph-up-arrow", "orange"];
        if (/employment|payroll|jobless|unemployment|jolts|job openings|adp/.test(t)) return ["people-fill", "blue"];
        if (/fomc|fed|rate|powell|minutes|speaks/.test(t)) return ["bank2", "black"];
        if (/gdp/.test(t)) return ["bar-chart-fill", "green"];
        if (/retail|sales|consumer|sentiment|confidence/.test(t)) return ["cart-fill", "pink"];
        if (/pmi|ism|manufactur|durable|factory/.test(t)) return ["gear-fill", "brown"];
        return ["globe-americas", "yellow"];
    }
    function econLine(e, today) {
        var ic = econIcon(e.titleEn || e.title), d = e.date.split("-"), dt = new Date(+d[0], +d[1] - 1, +d[2]);
        var when = e.date === today ? "Today " + e.time : DOW[dt.getDay()] + " " + (+d[2]) + "/" + (+d[1]) + " \u00b7 " + e.time;
        var num = [e.actual ? "A " + e.actual : "", e.forecast ? "F " + e.forecast : "", e.previous ? "P " + e.previous : ""].filter(Boolean).join("   ");
        return '<div class="ov-line ev">' + bd(ic[1] === "yellow" || ic[1] === "pink" ? "c" : "s", ic[1], ic[0]) + '<span class="ov-evm"><b>' + esc(e.title) + '</b>' + (num ? '<small>' + esc(num) + '</small>' : "") + '</span>' +
            (e.impact === "High" ? bd("p", "red", "exclamation-lg", "High") : "") + bd("p", e.date === today ? "orange" : "white", "clock-fill", when) + '</div>';
    }
    function pickEvents(list, cap) {
        if (list.length <= cap) return list;
        var hi = list.filter(function (e) { return e.impact === "High"; }), rest = list.filter(function (e) { return e.impact !== "High"; });
        var keep = hi.concat(rest).slice(0, cap);
        return list.filter(function (e) { return keep.indexOf(e) >= 0; });
    }
    function pEcon() {
        var E = window.EconData, ico = bd("c", "white", "globe-americas");
        if (!E || !E.isLoaded()) return panel("orange", ico, "US economy", '<span class="mut">Loading US calendar...</span>', "econ");
        var now = new Date(), today = ymd(now), dow = (now.getDay() + 6) % 7;
        var wkEnd = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow + 6));
        var nxEnd = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow + 13));
        var lastEnd = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30));
        var rows = E.all().filter(function (e) { return e.date >= today; });
        var secs = [
            ["Tuần này", rows.filter(function (e) { return e.date <= wkEnd; }), 5],
            ["Tuần kế", rows.filter(function (e) { return e.date > wkEnd && e.date <= nxEnd; }), 6],
            ["30 ngày tới", rows.filter(function (e) { return e.date > nxEnd && e.date <= lastEnd; }), 7]
        ];
        var body = secs.map(function (s) {
            var shown = pickEvents(s[1], s[2]);
            var h = '<div class="ov-sec">' + s[0] + ' <em>' + s[1].length + '</em></div>';
            return h + (shown.length ? shown.map(function (e) { return econLine(e, today); }).join("") + (s[1].length > shown.length ? '<div class="ov-line mut">+' + (s[1].length - shown.length) + ' more</div>' : "") : '<div class="ov-line mut">Chưa có tin quan trọng</div>');
        }).join("");
        return panel("orange", ico, "US economy", body + '<div class="ov-note">Giờ Việt Nam \u00b7 A thực tế \u00b7 F dự báo \u00b7 P kỳ trước</div>', "econ");
    }
    function pMine() {
        var ev = (window.__jpEventsBetween ? window.__jpEventsBetween(14) : []), im = iconMaps();
        var rank = { subscription: 0, dividend: 1, economic: 2, pto: 3, holiday: 4, birthday: 5 };
        ev = ev.filter(function (e) { return e.group !== "event"; });
        ev.sort(function (a, b) { return a.diff - b.diff || (rank[a.group] == null ? 9 : rank[a.group]) - (rank[b.group] == null ? 9 : rank[b.group]); });
        if (!ev.length) return panel("glass", bd("c", "orange", "calendar-event-fill"), "My calendar", '<span class="mut">Nothing in the next 14 days</span>');
        var ico = { subscription: ["blue", "arrow-repeat", "s"], dividend: ["green", "cash-coin", "c"], economic: ["orange", "percent", "s"], pto: ["brown", "airplane-fill", "c"], holiday: ["yellow", "flag-fill", "s"], birthday: ["pink", "gift-fill", "c"] };
        var seen = {}, rows = [];
        ev.forEach(function (e) { var k = e.diff + e.name + e.group; if (!seen[k]) { seen[k] = 1; rows.push(e); } });
        var body = rows.slice(0, 7).map(function (e) {
            var i = ico[e.group] || ["black", "star-fill", "s"], when = e.diff === 0 ? "Today" : e.diff === 1 ? "Tomorrow" : e.d + "/" + (e.m + 1), url = "";
            if (e.group === "dividend") url = im.sym[String(e.name).split(" ")[0].toUpperCase()] || "";
            else if (e.group === "subscription") { var n = String(e.name).toLowerCase(); im.subs.forEach(function (s) { if (!url && s.n && (n.indexOf(s.n) >= 0 || s.n.indexOf(n) >= 0)) url = s.u; }); }
            return '<div class="ov-line ev">' + bd(i[2], i[0], i[1], "", url) + '<span class="ov-evm"><b>' + esc(e.name) + '</b>' + (e.sub ? '<small>' + esc(e.sub) + '</small>' : "") + '</span>' + bd("p", e.diff <= 1 ? "orange" : "white", "clock-fill", when) + '</div>';
        }).join("") + (rows.length > 7 ? '<div class="ov-line mut">+' + (rows.length - 7) + ' more in the calendar</div>' : "");
        return panel("glass", bd("c", "orange", "calendar-event-fill"), "My calendar \u00b7 14 days", body);
    }

    /* ---------- assemble ---------- */
    function nextEconText() {
        var E = window.EconData; if (!E || !E.isLoaded()) return [];
        var today = ymd(new Date()), hi = E.all().filter(function (e) { return e.date >= today && e.impact === "High"; }).slice(0, 3);
        return hi.map(function (e) { var d = e.date.split("-"); return (+d[2]) + "/" + (+d[1]) + " " + e.title.split(" ").slice(0, 4).join(" ").toUpperCase(); });
    }
    function build() {
        var st = spendStats(), goal = window.monthlyExpenseGoal || 0, now = new Date();
        var pts = window.currentXY || [], p = pts[curIdx()] || {};
        var money = [pBalance(), pSpend(st, goal), pIncome(st), pTop(st)].filter(Boolean);
        var tM = [p.balance != null ? full(p.balance) + " BALANCE" : "", st.any ? vnd(st.spend) + " SPENT" : "", MONTHS[now.getMonth()].toUpperCase() + " " + now.getFullYear()];
        var s = window.__gfGet && window.__gfGet(), gold = s && s.daily && s.daily.length ? s.daily[s.daily.length - 1].sjc[1] : 0;
        var tI = [window.navFullTotalValue ? vnd(window.navFullTotalValue) + " INVESTED" : "", gold ? "SJC " + (gold / 1e6).toFixed(1) + "TR" : "", "WATCHLIST"];
        var tA = nextEconText().concat(["US ECONOMY", "MY CALENDAR"]);
        var top = '<div class="ov-top"><div class="ov-top-t"><div class="ov-date">' + DOW[now.getDay()] + ' \u00b7 ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + '</div><h1>Overview</h1></div><div class="ov-top-b">' +
            bd("c", "green", "wallet2") + bd("s", "blue", "graph-up-arrow") + bd("c", "yellow", "gem") + bd("s", "pink", "calendar-event-fill") + '</div></div>';
        return '<div class="ov-bg"><i></i><i></i><i></i></div><button class="ov-x" type="button" data-ov="close" aria-label="Close"><i class="bi bi-x-lg"></i></button>' + top +
            '<div class="ov-groups">' +
            group("g-money", "Money", bd("s", "pink", "cash-coin"), ["green", "blue", "black", "yellow"], marq(tM), money) +
            group("g-invest", "Invest", bd("c", "yellow", "graph-up-arrow"), ["yellow", "orange", "blue", "green"], marq(tI), [pInvest(), pMarket()].filter(Boolean)) +
            group("g-agenda", "Agenda", bd("s", "orange", "calendar-week-fill"), ["orange", "pink", "brown", "black"], marq(tA), [pEcon(), pMine()]) +
            '</div>';
    }
    function fmtCount(el, v) {
        var f = el.getAttribute("data-fmt");
        if (f === "vnd") return vnd(v);
        var d = +el.getAttribute("data-d") || 0, suf = el.getAttribute("data-suf") || "";
        return (d ? v.toFixed(d) : full(v)) + suf;
    }
    function countUp(root) {
        root.querySelectorAll(".ov-cnt").forEach(function (el) {
            var to = +el.getAttribute("data-n"), t0 = null;
            function step(t) { if (t0 == null) t0 = t; var k = Math.min(1, (t - t0) / 1100), e = 1 - Math.pow(1 - k, 3); el.textContent = fmtCount(el, to * e); if (k < 1) requestAnimationFrame(step); else el.textContent = fmtCount(el, to); }
            requestAnimationFrame(step);
        });
    }
    function decorate(box) {
        box.querySelectorAll(".ov-b").forEach(function (b) { b.style.setProperty("--d", (Math.random() * 6).toFixed(2)); });
        box.querySelectorAll(".ov-panels").forEach(function (g) {
            g.querySelectorAll(".ov-panel").forEach(function (p, pi) {
                p.style.setProperty("--pi", pi);
                p.querySelectorAll(".ov-line,.ov-sec").forEach(function (l, i) { l.style.setProperty("--i", i); });
            });
        });
        if (io) io.disconnect();
        if (!("IntersectionObserver" in window)) { box.querySelectorAll(".ov-panel,.ov-group,.ov-top").forEach(function (e) { e.classList.add("ov-in"); }); return; }
        io = new IntersectionObserver(function (es) {
            es.forEach(function (e) {
                if (e.isIntersecting) { if (!e.target.classList.contains("ov-in")) { e.target.classList.add("ov-in"); countUp(e.target); } }
                else e.target.classList.remove("ov-in");
            });
        }, { root: box, threshold: 0.1 });
        box.querySelectorAll(".ov-panel,.ov-group,.ov-top").forEach(function (e) { io.observe(e); });
    }
    function render() {
        var box = modal.querySelector(".ov-sheet"), top = box.scrollTop;
        box.innerHTML = build();
        decorate(box);
        box.scrollTop = top;
    }
    function close() {
        if (!modal) return;
        modal.classList.remove("open"); document.removeEventListener("keydown", onKey);
        if (loopTimer) { clearInterval(loopTimer); loopTimer = null; }
        if (io) io.disconnect();
        setTimeout(function () { if (modal && !modal.classList.contains("open")) modal.style.display = "none"; }, 260);
    }
    function onKey(e) { if (e.key === "Escape") close(); }

    window.openOverviewModal = function () {
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "overview-modal";
            modal.innerHTML = '<div class="ov-sheet"></div>';
            document.body.appendChild(modal);
            modal.addEventListener("click", function (e) {
                if (e.target === modal) return close();
                var b = e.target.closest("[data-ov]"); if (b && b.getAttribute("data-ov") === "close") close();
            });
        }
        modal.style.display = "flex";
        modal.querySelector(".ov-sheet").scrollTop = 0;
        render();
        void modal.offsetWidth;
        modal.classList.add("open");
        document.addEventListener("keydown", onKey);
        var again = function () { if (modal.classList.contains("open")) render(); };
        if (window.__gfLoad) window.__gfLoad().then(again).catch(function () { });
        if (window.EconData) window.EconData.load().then(again);
        // keeps the scene alive: numbers re-count while it stays open
        if (loopTimer) clearInterval(loopTimer);
        loopTimer = setInterval(function () {
            if (!modal.classList.contains("open")) return;
            modal.querySelectorAll(".ov-panel.ov-in").forEach(function (p) { countUp(p); });
        }, 12000);
    };
})();
