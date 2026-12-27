/* Overview popup (star button next to Expense calendar in Recent).
   Two rows (Money & Invest / Agenda). Each row is an auto-playing carousel: a card loads in, dwells, then slides to the next, looping forever.
   Reads existing app globals only. Real item icons / images come from the data (never hardcoded urls). */
(function () {
    "use strict";
    var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var TRANSFER = { "bank transfer": 1, "withdraw": 1, "e-wallet": 1, "": 1 };
    var FAMILY = /(mom|mommy|mother|dad|father|brother|sister|family|gia dinh|\bcat\b|\bdog\b|pet)/i;
    var DWELL = 5200, GAP = 10;
    var modal = null, rows = [], savedIdx = [0, 0], sigT = null;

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

    /* ---------- building blocks ---------- */
    function bd(shape, color, icon, text, url) {
        var img = url && /^https?:/i.test(url) ? '<img src="' + esc(url) + '" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">' : "";
        return '<span class="ov-b ' + shape + ' ' + color + (img ? " img" : "") + '"><i class="bi bi-' + icon + '"></i>' + img + (text != null && text !== "" ? '<em>' + esc(text) + '</em>' : "") + '</span>';
    }
    function panel(tone, icon, title, body, cls, extraHead, style) {
        return '<div class="ov-panel t-' + tone + ' ' + (cls || "") + '"' + (style ? ' style="' + style + '"' : "") + '><div class="ov-ph">' + icon + '<span>' + title + '</span>' + (extraHead || "") + '</div><div class="ov-txt">' + body + '</div></div>';
    }
    function row(cls, title, icon, cards) {
        return '<section class="ov-row ' + cls + '"><header class="ov-rh"><h2>' + title + icon + '</h2><div class="ov-pager">' + cards.map(function () { return '<i></i>'; }).join("") + '</div></header>' +
            '<div class="ov-view"><div class="ov-track" data-n="' + cards.length + '">' + cards.join("") + '</div></div></section>';
    }

    /* ---------- MONEY ---------- */
    function pBalance() {
        var idx = curIdx(), pts = window.currentXY || [], p = pts[idx] || {}, bal = p.balance, mom = p.momDelta;
        if (bal == null) return "";
        var goal = window.goalTarget || 0, g = goal > 0 ? Math.max(0, Math.min(100, bal / goal * 100)) : 0;
        var dd = (window.currentDebtTotalXY || [])[idx], debt = dd && dd.amount ? Math.abs(dd.amount) : 0;
        var body = '<div class="ov-line big"><b class="ov-cnt" data-n="' + Math.round(bal) + '">' + full(bal) + '</b><span>\u20ab</span>' +
            (mom != null ? bd("p", mom >= 0 ? "green" : "pink", "arrow-" + sgn(mom), vnd(mom, true) + " MoM") : "") + '</div>' +
            (debt ? '<div class="ov-line">Debt ' + bd("s", "black", "credit-card-2-front-fill") + ' <b>' + vnd(debt) + '</b></div>' : "") +
            (goal ? '<div class="ov-line">Goal ' + bd("c", "yellow", "bullseye") + ' <b class="ov-cnt" data-n="' + g.toFixed(1) + '" data-d="1" data-suf="%">' + g.toFixed(1) + '%</b> <span class="mut">of ' + vnd(goal) + '</span></div><div class="ov-bar"><i style="--w:' + g.toFixed(1) + '%"></i></div>' : "");
        return panel("blue", bd("c", "white", "wallet2"), "Balance", body);
    }
    function pSpend(st, goal) {
        if (!st.any) return "";
        var used = goal > 0 ? st.spend / goal * 100 : 0, over = goal > 0 && st.spend > goal;
        var dlt = st.prev ? (st.spend - st.prev) / st.prev * 100 : null, pm = MONTHS[(new Date().getMonth() + 11) % 12].slice(0, 3);
        var body = '<div class="ov-line big">Spent ' + bd("c", "white", "receipt") + ' <b class="ov-cnt" data-n="' + Math.round(st.spend) + '" data-fmt="vnd">' + vnd(st.spend) + '</b>' +
            (goal ? bd("p", over ? "red" : "green", over ? "exclamation-triangle-fill" : "check2-circle", used.toFixed(0) + "% budget") : "") + '</div>' +
            (goal ? '<div class="ov-bar ' + (over ? "over" : "") + '"><i style="--w:' + Math.min(100, used).toFixed(1) + '%"></i></div>' : "") +
            (dlt != null ? '<div class="ov-line">' + bd("p", dlt <= 0 ? "green" : "orange", "arrow-" + (dlt <= 0 ? "down" : "up") + "-right", pct(dlt, 0) + " vs " + pm) + '<b>' + st.n + '</b> buys ' + bd("s", "black", "bag-fill") + '<b>' + vnd(st.perDay) + '</b>/day</div>' : '<div class="ov-line"><b>' + st.n + '</b> buys ' + bd("s", "black", "bag-fill") + '<b>' + vnd(st.perDay) + '</b>/day</div>') +
            '<div class="ov-line"><b>' + st.noSpend + '</b> no-spend days ' + bd("c", "white", "moon-stars-fill") + (st.busiest ? 'Priciest ' + bd("p", "white", "calendar-week", st.busiest) : "") + '</div>' +
            '<div class="ov-line">Pace ' + bd("s", "orange", "speedometer2") + ' <b>' + vnd(st.proj) + '</b> <span class="mut">by month end</span></div>';
        return panel("pink", bd("s", "white", "credit-card-fill"), "Spending", body);
    }
    function pIncome(st) {
        var now = new Date(), inc = seriesAt(window.incomeSeries, now.getFullYear(), now.getMonth()), a = inc ? inc.amount : 0;
        if (!a) return "";
        var saved = a - st.spend, rate = a ? saved / a * 100 : 0;
        var body = '<div class="ov-line big">Income ' + bd("c", "white", "piggy-bank-fill") + ' <b class="ov-cnt" data-n="' + Math.round(a) + '" data-fmt="vnd">' + vnd(a) + '</b></div>' +
            '<div class="ov-line">Kept ' + bd("s", saved >= 0 ? "yellow" : "pink", "safe2-fill") + ' <b>' + vnd(saved) + '</b>' + bd("p", rate >= 30 ? "yellow" : "pink", "percent", rate.toFixed(0) + "% saved") + '</div>' +
            '<div class="ov-line">Spent ' + bd("s", "black", "receipt") + ' <b>' + vnd(st.spend) + '</b> <span class="mut">this month</span></div>';
        return panel("green", bd("s", "white", "cash-stack"), "Income", body);
    }
    function pTop(st) {
        if (!st.top.length) return "";
        var cols = ["brown", "yellow", "blue"], shapes = ["s", "c", "s"];
        var body = st.top.slice(0, 3).map(function (c, i) {
            return '<div class="ov-line">' + bd(shapes[i], cols[i], catIcon(c.name), "", c.icon) + '<span class="ov-nm">' + esc(c.name) + '</span><b>' + vnd(c.sum) + '</b>' + bd("p", "white", "hash", c.n + "x") + '</div>';
        }).join("");
        if (st.big) body += '<div class="ov-line">Biggest ' + bd("c", "orange", "lightning-charge-fill", "", st.big.it.icon) + ' <b>' + vnd(st.big.a) + '</b> <span class="mut ov-nm">' + esc(st.big.it.title || "") + ' \u00b7 ' + st.big.d.getDate() + '/' + (st.big.d.getMonth() + 1) + '</span></div>';
        return panel("yellow", bd("c", "white", "bar-chart-fill"), "Top spends", body);
    }

    /* ---------- INVEST ---------- */
    function pInvest() {
        var b = window.navCategoryBalances, total = window.navFullTotalValue;
        if (!b || !total) return "";
        var pn = window.navCategoryPnls || {}, im = window.navFullCategoryIconMap || {};
        var order = [["STOCK", "Stock", "graph-up-arrow", "yellow", "s", "Stock"], ["CRYPTO", "Crypto", "currency-bitcoin", "orange", "c", ""], ["FOREX", "Forex", "currency-exchange", "blue", "s", "Forex"], ["SAVING", "Saving", "bank2", "green", "c", "Saving"]];
        var body = '<div class="ov-line big"><b class="ov-cnt" data-n="' + Math.round(total) + '" data-fmt="vnd">' + vnd(total) + '</b>' + bd("c", "blue", "pie-chart-fill") + '</div>' + order.map(function (o) {
            var v = b[o[0]] || 0; if (!v) return "";
            var pl = pn[o[0]], badge = pl ? bd("p", pl >= 0 ? "green" : "pink", "arrow-" + sgn(pl), vnd(pl, true)) : "";
            return '<div class="ov-line">' + bd(o[4], o[3], o[2], "", o[5] ? im[o[5]] : "") + '<span class="ov-nm">' + o[1] + '</span><b>' + vnd(v) + '</b>' + badge + '</div>';
        }).join("");
        return panel("glass", bd("c", "blue", "pie-chart-fill"), "Invested", body);
    }
    function pMarket() {
        var parts = [], s = window.__gfGet && window.__gfGet();
        if (s && s.daily && s.daily.length) {
            var d = s.daily, last = d[d.length - 1], prev = d.length > 1 ? d[d.length - 2] : null, sell = last.sjc[1], chg = prev && prev.sjc[1] ? sell - prev.sjc[1] : 0, usd = (last.vcb && last.vcb[2]) || last.usd;
            parts.push('<div class="ov-line">SJC ' + bd("c", "brown", "gem") + '<b>' + (sell ? (sell / 1e6).toFixed(2) + 'tr' : "-") + '</b>' + (chg ? bd("p", chg > 0 ? "green" : "pink", "arrow-" + sgn(chg), vnd(chg, true)) : "") + '</div>');
            parts.push('<div class="ov-line">USD ' + bd("s", "green", "currency-dollar") + '<b>' + (usd ? full(usd) : "-") + '</b>' + (last.xau ? ' XAU ' + bd("c", "yellow", "brightness-high-fill") + '<b>$' + full(last.xau) + '</b>' : "") + '</div>');
        } else parts.push('<div class="ov-line">SJC ' + bd("c", "brown", "gem") + ' <span class="mut">loading...</span></div>');
        var items = window.__wlItems, idx = window.__wlIndex;
        function sp(x) { return (x.isPositive ? 1 : x.isZero ? 0 : -1) * (x.absPct != null ? x.absPct : Math.abs(x.pctVal || 0)); }
        var vi = document.getElementById("vnindex-icon"), viUrl = vi && vi.getAttribute("src") || "";
        if (idx) parts.push('<div class="ov-line">VN-Index ' + bd("c", "white", "graph-up", "", viUrl) + bd("p", sp(idx) >= 0 ? "green" : "pink", "arrow-" + sgn(sp(idx)), pct(sp(idx), 2)) + '</div>');
        if (items && items.length) {
            var sg = items.map(function (x) { return { s: x.symbol, p: sp(x), u: x.iconUrl || "" }; }).sort(function (a, b) { return b.p - a.p; });
            var up = sg[0], dn = sg[sg.length - 1];
            parts.push('<div class="ov-line">Best ' + bd("s", "green", "trophy-fill", "", up.u) + '<b>' + esc(up.s) + '</b>' + bd("p", up.p >= 0 ? "green" : "pink", "arrow-" + sgn(up.p), pct(up.p, 2)) + '</div>');
            parts.push('<div class="ov-line">Worst ' + bd("s", "pink", "emoji-frown-fill", "", dn.u) + '<b>' + esc(dn.s) + '</b>' + bd("p", dn.p >= 0 ? "green" : "pink", "arrow-" + sgn(dn.p), pct(dn.p, 2)) + '</div>');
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
        var when = e.date === today ? "Hôm nay " + e.time : DOW[dt.getDay()] + " " + (+d[2]) + "/" + (+d[1]) + " \u00b7 " + e.time;
        var num = [e.actual ? "A " + e.actual : "", e.forecast ? "F " + e.forecast : "", e.previous ? "P " + e.previous : ""].filter(Boolean).join("   ");
        return '<div class="ov-line ev">' + bd(ic[1] === "yellow" || ic[1] === "pink" ? "c" : "s", ic[1], ic[0]) + '<span class="ov-evm"><b>' + esc(e.title) + '</b>' + (num ? '<small>' + esc(num) + '</small>' : "") + '</span>' +
            bd("p", e.date === today ? "orange" : "white", "clock-fill", when) + '</div>';
    }
    function econRange() {
        var now = new Date(), dow = (now.getDay() + 6) % 7, f = function (n) { return ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow + n)); };
        return { today: ymd(now), wkEnd: f(6), nxEnd: f(13), last: ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30)) };
    }
    function econCard(kind) {
        var E = window.EconData, ico = bd("c", "white", "globe-americas"), R = econRange(), cap = 4;
        if (!E || !E.isLoaded()) return kind === "a" ? panel("orange", ico, "US economy", '<span class="mut">Đang tải lịch kinh tế Mỹ...</span>', "econ") : "";
        var rows_ = E.all().filter(function (e) { return e.date >= R.today; }), note = '<div class="ov-note">Giờ Việt Nam \u00b7 A thực tế \u00b7 F dự báo \u00b7 P kỳ trước</div>';
        if (kind === "a") {
            var wk = rows_.filter(function (e) { return e.date <= R.wkEnd; }), nx = rows_.filter(function (e) { return e.date > R.wkEnd && e.date <= R.nxEnd; });
            var body = "", left = cap;
            [["Tuần này", wk], ["Tuần kế", nx]].forEach(function (s) {
                if (!s[1].length || left <= 0) return;
                var show = s[1].slice(0, Math.max(1, Math.min(left, 3)));
                left -= show.length;
                body += '<div class="ov-sec">' + s[0] + ' <em>' + s[1].length + '</em></div>' + show.map(function (e) { return econLine(e, R.today); }).join("");
            });
            if (!body) body = '<div class="ov-line mut">Chưa có tin quan trọng trong 2 tuần tới</div>';
            return panel("orange", ico, "US economy \u00b7 2 tuần", body + note, "econ");
        }
        var mo = rows_.filter(function (e) { return e.date > R.nxEnd && e.date <= R.last; });
        if (!mo.length) return "";
        var show2 = mo.slice(0, cap);
        return panel("orange", ico, "US economy \u00b7 30 ngày", '<div class="ov-sec">Sắp tới <em>' + mo.length + '</em></div>' + show2.map(function (e) { return econLine(e, R.today); }).join("") + (mo.length > show2.length ? '<div class="ov-line mut">+' + (mo.length - show2.length) + ' tin nữa</div>' : "") + note, "econ");
    }
    function tripCards() {
        var tr = window.__jpTrips ? window.__jpTrips(400) : [], out = [];
        tr.slice(0, 2).forEach(function (t, k) {
            var loc = (t.location || "").trim(), place = loc || (t.note || "").trim() || "Time off";
            var rng = t.sd + " " + MONTHS[t.sm].slice(0, 3) + (t.sm !== t.em || t.sd !== t.ed ? " - " + t.ed + " " + MONTHS[t.em].slice(0, 3) : "");
            var when = t.diff <= 0 ? "Đang đi" : t.diff === 1 ? "Ngày mai" : "Còn " + t.diff + " ngày";
            var kick = loc ? "Trip to" : "Time off";
            var body = '<div class="ov-kick">' + kick + '</div><div class="ov-loc" data-fit="1">' + esc(place) + '</div>' +
                '<div class="ov-line pills">' + bd("p", "yellow", "calendar-range", t.span + (t.span > 1 ? " days" : " day")) + bd("p", "white", "calendar-event", rng) + (t.n ? bd("p", "orange", "briefcase-fill", t.n + " PTO") : "") + '</div>' +
                (loc && t.note ? '<div class="ov-line mut ov-nm">' + esc(t.note) + '</div>' : "");
            var st = /^https?:/i.test(t.imageUrl || "") ? "background-image:linear-gradient(180deg,rgba(0,0,0,.15),rgba(0,0,0,.72)),url(" + JSON.stringify(t.imageUrl).replace(/"/g, "'") + ")" : "";
            out.push(panel(k ? "blue" : "green", bd("c", "white", "airplane-fill"), "Trip", body, "trip", bd("p", t.diff <= 0 ? "red" : "white", "hourglass-split", when), st));
        });
        return out;
    }
    function pMine() {
        var ev = (window.__jpEventsBetween ? window.__jpEventsBetween(14) : []), im = iconMaps();
        var rank = { subscription: 0, dividend: 1, economic: 2, holiday: 4, birthday: 5 };
        ev = ev.filter(function (e) { return e.group !== "event" && e.group !== "pto"; });
        ev.sort(function (a, b) { return a.diff - b.diff || (rank[a.group] == null ? 9 : rank[a.group]) - (rank[b.group] == null ? 9 : rank[b.group]); });
        var ico0 = bd("c", "orange", "calendar-event-fill");
        if (!ev.length) return panel("glass", ico0, "My calendar \u00b7 14 ngày", '<div class="ov-line mut">Không có gì trong 14 ngày tới</div>');
        var ico = { subscription: ["blue", "arrow-repeat", "s"], dividend: ["green", "cash-coin", "c"], economic: ["orange", "percent", "s"], holiday: ["yellow", "flag-fill", "s"], birthday: ["pink", "gift-fill", "c"] };
        var seen = {}, rs = [];
        ev.forEach(function (e) { var k = e.diff + e.name + e.group; if (!seen[k]) { seen[k] = 1; rs.push(e); } });
        var body = rs.slice(0, 5).map(function (e) {
            var i = ico[e.group] || ["black", "star-fill", "s"], when = e.diff === 0 ? "Hôm nay" : e.diff === 1 ? "Ngày mai" : e.d + "/" + (e.m + 1), url = "";
            if (e.group === "dividend") url = im.sym[String(e.name).split(" ")[0].toUpperCase()] || "";
            else if (e.group === "subscription") { var n = String(e.name).toLowerCase(); im.subs.forEach(function (s) { if (!url && s.n && (n.indexOf(s.n) >= 0 || s.n.indexOf(n) >= 0)) url = s.u; }); }
            return '<div class="ov-line ev">' + bd(i[2], i[0], i[1], "", url) + '<span class="ov-evm"><b>' + esc(e.name) + '</b>' + (e.sub ? '<small>' + esc(e.sub) + '</small>' : "") + '</span>' + bd("p", e.diff <= 1 ? "orange" : "white", "clock-fill", when) + '</div>';
        }).join("") + (rs.length > 5 ? '<div class="ov-line mut">+' + (rs.length - 5) + ' mục nữa</div>' : "");
        return panel("glass", ico0, "My calendar \u00b7 14 ngày", body);
    }

    /* ---------- assemble ---------- */
    function build() {
        var st = spendStats(), goal = window.monthlyExpenseGoal || 0, now = new Date();
        var money = [pBalance(), pSpend(st, goal), pIncome(st), pTop(st), pInvest(), pMarket()].filter(Boolean);
        var agenda = [econCard("a"), econCard("b")].concat(tripCards(), [pMine()]).filter(Boolean);
        if (!money.length) money = [panel("glass", bd("c", "white", "hourglass-split"), "Loading", '<span class="mut">Đang tải dữ liệu...</span>')];
        var top = '<div class="ov-top"><div><div class="ov-date">' + DOW[now.getDay()] + ' \u00b7 ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + '</div><h1>Overview</h1></div>' +
            '<div class="ov-top-b">' + bd("c", "green", "wallet2") + bd("s", "blue", "graph-up-arrow") + bd("c", "yellow", "gem") + bd("s", "pink", "calendar-event-fill") + '</div>' +
            '<button class="ov-x" type="button" data-ov="close" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>';
        return '<div class="ov-bg"><i></i><i></i><i></i></div>' + top +
            row("r-money", "Money &amp; Invest", bd("s", "pink", "cash-coin"), money) +
            row("r-agenda", "Agenda", bd("s", "orange", "calendar-week-fill"), agenda);
    }

    /* ---------- count-up ---------- */
    function fmtCount(el, v) {
        if (el.getAttribute("data-fmt") === "vnd") return vnd(v);
        var d = +el.getAttribute("data-d") || 0, suf = el.getAttribute("data-suf") || "";
        return (d ? v.toFixed(d) : full(v)) + suf;
    }
    function countUp(root) {
        root.querySelectorAll(".ov-cnt").forEach(function (el) {
            var to = +el.getAttribute("data-n"), t0 = null;
            el.textContent = fmtCount(el, 0);
            function step(t) { if (t0 == null) t0 = t; var k = Math.min(1, (t - t0) / 1300), e = 1 - Math.pow(1 - k, 3); el.textContent = fmtCount(el, to * e); if (k < 1) requestAnimationFrame(step); else el.textContent = fmtCount(el, to); }
            requestAnimationFrame(step);
        });
    }

    /* ---------- fit: shrink a card's type scale until nothing wraps or overflows ---------- */
    function fit(root) {
        root.querySelectorAll(".ov-panel").forEach(function (p) {
            var fs = 1; p.style.setProperty("--fs", "1");
            for (var k = 0; k < 14; k++) {
                var over = p.scrollHeight > p.clientHeight + 1 || Array.prototype.some.call(p.querySelectorAll(".ov-line,.ov-loc,.ov-ph"), function (e) { return e.scrollWidth > e.clientWidth + 1; });
                if (!over) break;
                fs -= 0.04; if (fs < 0.55) break;
                p.style.setProperty("--fs", fs.toFixed(2));
            }
        });
    }

    /* ---------- carousel rows ---------- */
    function Row(el, startDelay) {
        var self = this;
        this.el = el; this.track = el.querySelector(".ov-track"); this.view = el.querySelector(".ov-view");
        this.n = +this.track.getAttribute("data-n"); this.pager = el.querySelectorAll(".ov-pager i"); this.i = 0; this.t = null; this.startDelay = startDelay || 0; this.alive = true;
        if (this.n > 1) this.track.appendChild(this.track.children[0].cloneNode(true)); // seamless loop: a copy of card 1 after the last
        this.pager.forEach(function (d, k) { d.addEventListener("click", function () { self.go(k, true); }); });
        var x0 = null, moved = false;
        this.view.addEventListener("pointerdown", function (e) { x0 = e.clientX; moved = false; self.hold(true); });
        this.view.addEventListener("pointermove", function (e) { if (x0 != null && Math.abs(e.clientX - x0) > 12) moved = true; });
        function up(e) {
            if (x0 == null) return;
            var dx = e.clientX - x0; x0 = null;
            if (moved && dx < -40) self.next(); else if (moved && dx > 40) self.prev(); else self.hold(false);
        }
        this.view.addEventListener("pointerup", up); this.view.addEventListener("pointercancel", up); this.view.addEventListener("pointerleave", function (e) { if (x0 != null) up(e); });
    }
    Row.prototype.cards = function () { return this.track.children; };
    Row.prototype.pos = function (i) { this.track.style.transform = "translateX(calc(" + (-i) + " * (100% + " + GAP + "px)))"; };
    Row.prototype.mark = function () {
        var on = this.i % this.n;
        this.pager.forEach(function (d, k) { d.classList.remove("on"); if (k === on) { void d.offsetWidth; d.classList.add("on"); } });
        this.el.style.setProperty("--dw", DWELL + "ms");
    };
    Row.prototype.freeze = function (fn) {
        var v = this.el; v.classList.add("frz"); this.track.classList.add("nt"); fn(); void this.track.offsetWidth;
        requestAnimationFrame(function () { requestAnimationFrame(function () { v.classList.remove("frz"); }); });
        var t = this.track; setTimeout(function () { t.classList.remove("nt"); }, 60);
    };
    Row.prototype.cleanup = function () {
        var cur = this.cards()[this.i], self = this;
        setTimeout(function () { if (!self.alive) return; var c = self.cards(), now = c[self.i]; for (var k = 0; k < c.length; k++) if (c[k] !== now) c[k].classList.remove("ov-in"); }, 950);
        return cur;
    };
    Row.prototype.schedule = function (delay) {
        var self = this; clearTimeout(this.t);
        this.t = setTimeout(function () { self.next(); }, delay == null ? DWELL : delay);
    };
    Row.prototype.activate = function (animate) {
        var card = this.cards()[this.i]; if (!card) return;
        card.classList.add("ov-in"); countUp(card); this.mark(); this.cleanup();
    };
    Row.prototype.go = function (i, animate) {
        if (i < 0 || i > this.n) return;
        this.i = i; this.track.classList.toggle("nt", !animate); this.pos(i);
        this.activate(animate); this.el.classList.remove("paused"); this.schedule();
        if (i === this.n) { // arrived on the copy of card 1 -> jump to the real one without any visible change
            var self = this;
            clearTimeout(this.jt); this.jt = setTimeout(function () {
                if (!self.alive || self.i !== self.n) return;
                self.cards()[0].classList.add("ov-in");
                self.freeze(function () { self.i = 0; self.pos(0); });
                self.mark();
            }, 900);
        }
    };
    Row.prototype.next = function () { if (this.n < 2) { this.activate(); return; } if (this.i >= this.n) this.i = 0; this.go(this.i + 1, true); };
    Row.prototype.prev = function () {
        var self = this; if (this.n < 2) return;
        if (this.i <= 0) { this.cards()[this.n].classList.add("ov-in"); this.freeze(function () { self.i = self.n; self.pos(self.n); }); }
        var go = function () { self.go(self.i - 1, true); };
        requestAnimationFrame(function () { requestAnimationFrame(go); });
    };
    Row.prototype.hold = function (on) {
        this.el.classList.toggle("paused", on);
        if (on) clearTimeout(this.t); else this.schedule();
    };
    Row.prototype.start = function (idx) {
        var self = this; this.i = Math.min(idx || 0, this.n - 1);
        this.track.classList.add("nt"); this.pos(this.i); void this.track.offsetWidth; this.track.classList.remove("nt");
        setTimeout(function () { if (!self.alive) return; self.activate(); self.schedule(DWELL + self.startDelay); }, 250 + this.startDelay * 0.15);
    };
    Row.prototype.stop = function () { this.alive = false; clearTimeout(this.t); clearTimeout(this.jt); };

    function render() {
        var box = modal.querySelector(".ov-sheet");
        rows.forEach(function (r, k) { savedIdx[k] = r.i % r.n; r.stop(); });
        box.innerHTML = build();
        box.querySelectorAll(".ov-b").forEach(function (b) { b.style.setProperty("--d", (Math.random() * 6).toFixed(2)); });
        fit(box);
        rows = Array.prototype.map.call(box.querySelectorAll(".ov-row"), function (el, k) { var r = new Row(el, k * 2200); r.start(savedIdx[k] || 0); return r; });
    }
    function close() {
        if (!modal) return;
        modal.classList.remove("open"); document.removeEventListener("keydown", onKey); window.removeEventListener("resize", onResize);
        rows.forEach(function (r) { r.stop(); }); rows = []; clearInterval(sigT);
        setTimeout(function () { if (modal && !modal.classList.contains("open")) modal.style.display = "none"; }, 260);
    }
    function onKey(e) { if (e.key === "Escape") close(); }
    var rt = null;
    function onResize() { clearTimeout(rt); rt = setTimeout(function () { if (modal && modal.classList.contains("open")) fit(modal); }, 150); }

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
        savedIdx = [0, 0];
        modal.style.display = "flex";
        render();
        void modal.offsetWidth;
        modal.classList.add("open");
        document.addEventListener("keydown", onKey); window.addEventListener("resize", onResize);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (modal.classList.contains("open")) fit(modal); });
        var again = function () { if (modal.classList.contains("open")) render(); };
        // calendar data (trips / events) can arrive after the popup opens: re-render once when it changes
        var sig = function () { try { return (window.__jpTrips ? window.__jpTrips(400).length : 0) + "/" + (window.__jpEventsBetween ? window.__jpEventsBetween(14).length : 0); } catch (e) { return ""; } };
        var s0 = sig(); clearInterval(sigT);
        sigT = setInterval(function () { if (!modal.classList.contains("open")) return clearInterval(sigT); var s1 = sig(); if (s1 !== s0) { s0 = s1; render(); } }, 1500);
        if (window.__gfLoad) window.__gfLoad().then(again).catch(function () { });
        if (window.EconData) window.EconData.load().then(again);
    };
})();
