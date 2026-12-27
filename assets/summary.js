/* Overview popup (star button next to Expense calendar in Recent).
   Two rows (Money & Invest / Agenda). Each row is an auto-playing carousel: a card loads in, dwells, then slides to the next, looping forever.
   Reads existing app globals only. Real item icons / images come from the data (never hardcoded urls). */
(function () {
    "use strict";
    var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var TRANSFER = { "bank transfer": 1, "withdraw": 1, "e-wallet": 1, "": 1 };
    var FAMILY = /(mom|mommy|mother|dad|father|brother|sister|family|gia dinh|\bcat\b|\bdog\b|pet|anh b[aạ]n th[aâ]n|b[aạ]n th[aâ]n|\brental\b|\brent\b)/i;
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

    /* ---------- MONEY (3 cards) ---------- */
    function pBalance(st) {
        var idx = curIdx(), pts = window.currentXY || [], p = pts[idx] || {}, bal = p.balance, mom = p.momDelta;
        if (bal == null) return "";
        var goal = window.goalTarget || 0, g = goal > 0 ? Math.max(0, Math.min(100, bal / goal * 100)) : 0;
        var inc = (window.incomeSeries && window.incomeSeries[idx]) ? window.incomeSeries[idx].amount : 0, exp = st.spend;
        var fb = window.__fbCur, debt = fb ? fb.debt : null, cash = fb ? fb.cashflow : (inc ? inc - exp : null);
        var body = '<div class="ov-line big"><b class="ov-cnt" data-n="' + Math.round(bal) + '">' + full(bal) + '</b><span>\u20ab</span>' +
            (mom != null ? bd("p", mom >= 0 ? "green" : "pink", "arrow-" + sgn(mom), vnd(mom, true) + " MoM") : "") + '</div>' +
            (goal ? '<div class="ov-line">Goal ' + bd("c", "yellow", "bullseye") + '<b class="ov-cnt" data-n="' + g.toFixed(1) + '" data-d="1" data-suf="%">' + g.toFixed(1) + '%</b><span class="mut">of ' + vnd(goal) + '</span></div><div class="ov-bar"><i style="--w:' + g.toFixed(1) + '%"></i></div>' : "");
        if (inc) body += '<div class="ov-line">Income ' + bd("c", "green", "piggy-bank-fill") + '<b>' + vnd(inc) + '</b>Expense ' + bd("s", "pink", "basket-fill") + '<b>' + vnd(exp) + '</b></div>';
        if (debt != null && cash != null) body += '<div class="ov-line">Debt ' + bd("s", "black", "credit-card-2-front-fill") + '<b>' + vnd(debt) + '</b>Cashflow ' + bd("s", "yellow", "safe2-fill") + '<b>' + vnd(cash) + '</b>' + (inc ? bd("p", cash / inc >= 0.2 ? "yellow" : "pink", "percent", (cash / inc * 100).toFixed(0) + "%") : "") + '</div>';
        return panel("blue", bd("c", "white", "wallet2"), "Balance \u00b7 Month", body);
    }
    function pSpend(st, goal) {
        if (!st.any) return "";
        var used = goal > 0 ? st.spend / goal * 100 : 0, over = goal > 0 && st.spend > goal;
        var dlt = st.prev ? (st.spend - st.prev) / st.prev * 100 : null, pm = MONTHS[(new Date().getMonth() + 11) % 12].slice(0, 3);
        var body = '<div class="ov-line big">Spent ' + bd("c", "white", "receipt") + '<b class="ov-cnt" data-n="' + Math.round(st.spend) + '" data-fmt="vnd">' + vnd(st.spend) + '</b>' +
            (goal ? bd("p", over ? "red" : "green", over ? "exclamation-triangle-fill" : "check2-circle", used.toFixed(0) + "% budget") : "") + '</div>' +
            (goal ? '<div class="ov-bar ' + (over ? "over" : "") + '"><i style="--w:' + Math.min(100, used).toFixed(1) + '%"></i></div>' : "") +
            '<div class="ov-line">' + (dlt != null ? bd("p", dlt <= 0 ? "green" : "orange", "arrow-" + (dlt <= 0 ? "down" : "up") + "-right", pct(dlt, 0) + " vs " + pm) : "") + '<b>' + st.n + '</b> buys ' + bd("s", "black", "bag-fill") + '<b>' + vnd(st.perDay) + '</b>/day</div>' +
            '<div class="ov-line"><b>' + st.noSpend + '</b> no-spend days ' + bd("c", "white", "moon-stars-fill") + (st.busiest ? 'Priciest ' + bd("p", "white", "calendar-week", st.busiest) : "") + '</div>' +
            '<div class="ov-line">Pace ' + bd("s", "orange", "speedometer2") + '<b>' + vnd(st.proj) + '</b><span class="mut">by month end</span></div>';
        var cols = ["brown", "blue", "black"];
        if (st.top.length) body += '<div class="ov-line wrapok lg">' + st.top.slice(0, 3).map(function (c, i) { return bd("p", cols[i], catIcon(c.name), c.name + " " + vnd(c.sum), c.icon); }).join("") + '</div>';
        return panel("pink", bd("s", "white", "credit-card-fill"), "Spending \u00b7 Top", body);
    }
    function pInvestAll() {
        var b = window.navCategoryBalances, total = window.navFullTotalValue;
        if (!b || !total) return "";
        var pn = window.navCategoryPnls || {}, im = window.navFullCategoryIconMap || {}, cryptoImg = "";
        try { cryptoImg = A("cat-crypto"); } catch (e) { }
        var order = [["STOCK", "Stock", "graph-up-arrow", "yellow", im.Stock], ["CRYPTO", "Crypto", "currency-bitcoin", "orange", cryptoImg], ["FOREX", "Forex", "currency-exchange", "blue", im.Forex], ["SAVING", "Saving", "bank2", "green", im.Saving]];
        var body = '<div class="ov-line big"><b class="ov-cnt" data-n="' + Math.round(total) + '" data-fmt="vnd">' + vnd(total) + '</b><span class="mut">invested</span></div>';
        var cats = order.map(function (o) {
            var v = b[o[0]] || 0; if (!v) return "";
            var pl = pn[o[0]];
            return bd("p", o[3], o[2], o[1] + " " + vnd(v) + (pl ? " " + vnd(pl, true) : ""), o[4]);
        }).join("");
        if (cats) body += '<div class="ov-line wrapok lg">' + cats + '</div>';
        var pills = [], s = window.__gfGet && window.__gfGet();
        function ai(k) { try { return A(k) || ""; } catch (e) { return ""; } } // pictures come from the Assets sheet (keys market-sjc / market-usd / market-xauusd)
        if (s && s.daily && s.daily.length) {
            var d = s.daily, last = d[d.length - 1], prev = d.length > 1 ? d[d.length - 2] : null, sell = last.sjc[1], chg = prev && prev.sjc[1] ? sell - prev.sjc[1] : 0, usd = (last.vcb && last.vcb[2]) || last.usd;
            if (sell) pills.push(bd("p", "brown", "gem", "SJC " + (sell / 1e6).toFixed(2) + "tr" + (chg ? " " + vnd(chg, true) : ""), ai("market-sjc")));
            if (usd) pills.push(bd("p", "green", "currency-dollar", "USD " + full(usd), ai("market-usd")));
            if (last.xau) pills.push(bd("p", "yellow", "brightness-high-fill", "XAUUSD $" + full(last.xau), ai("market-xauusd")));
        }
        var items = window.__wlItems, idx = window.__wlIndex;
        function sp(x) { return (x.isPositive ? 1 : x.isZero ? 0 : -1) * (x.absPct != null ? x.absPct : Math.abs(x.pctVal || 0)); }
        var vi = document.getElementById("vnindex-icon"), viUrl = vi && vi.getAttribute("src") || "";
        if (idx) pills.push(bd("p", sp(idx) >= 0 ? "green" : "pink", "graph-up", "VNI " + pct(sp(idx), 2), viUrl));
        if (items && items.length) {
            var sg = items.map(function (x) { return { s: x.symbol, p: sp(x), u: x.iconUrl || "" }; }).sort(function (a, b) { return b.p - a.p; });
            var up = sg[0], dn = sg[sg.length - 1];
            pills.push(bd("p", "green", "trophy-fill", up.s + " " + pct(up.p, 1), up.u));
            pills.push(bd("p", "pink", "emoji-frown-fill", dn.s + " " + pct(dn.p, 1), dn.u));
        }
        if (pills.length) body += '<div class="ov-line wrapok lg">' + pills.join("") + '</div>';
        return panel("black", bd("c", "blue", "pie-chart-fill"), "Invest \u00b7 Markets", body);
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
        var ic = econIcon(e.titleEn || e.title), d = e.date.split("-"), dt = new Date(+d[0], +d[1] - 1, +d[2]), t0 = new Date(), t1 = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate());
        var diff = Math.round((dt - t1) / 864e5), rel = diff <= 0 ? "Hôm nay" : diff === 1 ? "Ngày mai" : diff + " ngày";
        var when = DOW[dt.getDay()] + " " + (+d[2]) + "/" + (+d[1]) + " \u00b7 " + e.time;
        var num = [e.actual ? "A " + e.actual : "", e.forecast ? "F " + e.forecast : "", e.previous ? "P " + e.previous : ""].filter(Boolean).join(" \u00b7 ");
        var col = ic[1] === "orange" ? "white" : ic[1], pic = "";
        try { pic = (window.__jpImgFor && (window.__jpImgFor(e.titleEn) || window.__jpImgFor(e.title))) || ""; } catch (x) { }
        return '<div class="ov-line ev">' + bd(col === "yellow" || col === "pink" || col === "white" ? "c" : "s", col, ic[0], "", pic) + '<span class="ov-evm"><b>' + esc(e.title) + '</b><small>' + esc(when + (num ? "  " + num : "")) + '</small></span>' +
            bd("p", diff <= 1 ? "black" : "white", "clock-fill", rel) + '</div>';
    }
    function econCard() {
        var E = window.EconData, ico = bd("c", "white", "globe-americas"), now = new Date(), today = ymd(now), last = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30));
        if (!E || !E.isLoaded()) return panel("orange", ico, "US economy", '<span class="mut">Đang tải lịch kinh tế Mỹ...</span>', "econ");
        var list = E.all().filter(function (e) { return e.date >= today && e.date <= last; }), cap = 5, show = list.slice(0, cap);
        var body = show.length ? show.map(function (e) { return econLine(e, today); }).join("") + (list.length > show.length ? '<div class="ov-line mut">+' + (list.length - show.length) + ' tin nữa trong 30 ngày</div>' : "") : '<div class="ov-line mut">Chưa có tin quan trọng trong 30 ngày tới</div>';
        return panel("orange", ico, "US economy \u00b7 High", body + '<div class="ov-note">Giờ Việt Nam \u00b7 A thực tế \u00b7 F dự báo \u00b7 P kỳ trước</div>', "econ");
    }
    function tripCard() {
        var all = window.__travelTrips ? window.__travelTrips() : [], now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        var up = (all || []).filter(function (t) { return t.end && !t.isCompany && t.end >= t0; }).sort(function (a, b) { return a.start - b.start; });
        if (!up.length) return "";
        var t = up[0], diff = Math.round((t.start - t0) / 864e5), ongoing = diff <= 0;
        var fm = function (d) { return d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3); };
        var rng = fm(t.start) + (t.end - t.start > 0 ? " - " + fm(t.end) : "");
        var when = ongoing ? "Đang đi" : diff === 1 ? "Ngày mai" : "Còn " + diff + " ngày";
        var body = '<div class="ov-kick">' + (ongoing ? "Now in" : "Trip to") + '</div><div class="ov-loc" data-fit="1">' + esc(t.name) + '</div>' +
            '<div class="ov-line">' + bd("p", "yellow", "moon-stars-fill", t.nights + (t.nights > 1 ? " nights" : " night")) + bd("p", "white", "calendar-event", rng) + (t.total ? bd("p", "green", "cash-coin", vnd(t.total)) : "") + '</div>' +
            (t.hotel && t.hotel.name ? '<div class="ov-line">' + bd("c", "white", "building-fill", "", t.hotel.icon) + '<span class="ov-nm"><b>' + esc(t.hotel.name) + '</b></span></div>' : "");
        var st = /^https?:/i.test(t.cover || "") ? "background-image:linear-gradient(180deg,rgba(0,0,0,.2),rgba(0,0,0,.78)),url(" + JSON.stringify(t.cover).replace(/"/g, "'") + ")" : "";
        return panel("green", bd("c", "white", "airplane-fill"), "Trip", body, "trip", bd("p", ongoing ? "red" : "white", "hourglass-split", when), st);
    }
    function pMine() {
        var ev = (window.__jpEventsBetween ? window.__jpEventsBetween(14) : []), im = iconMaps();
        var active = {};
        (window.currentPortfolioGroups || []).forEach(function (g) { if (g.symbol && !/close/i.test(g.status || "")) active[String(g.symbol).toUpperCase()] = 1; });
        var rank = { subscription: 0, dividend: 1, economic: 2, holiday: 4, birthday: 5 };
        var list = [];
        ev.forEach(function (e) {
            if (e.group === "event" || e.group === "pto") return;
            var url = "";
            if (e.group === "dividend") { var sym = String(e.name).split(" ")[0].toUpperCase(); if (!active[sym]) return; url = im.sym[sym] || ""; }
            else if (e.group === "subscription") { var n = String(e.name).toLowerCase(); im.subs.forEach(function (s) { if (!url && s.n && (n.indexOf(s.n) >= 0 || s.n.indexOf(n) >= 0)) url = s.u; }); }
            else url = e.img || "";
            if (!/^https?:/i.test(url || "")) return; // no picture -> not shown
            list.push({ e: e, url: url });
        });
        var ico0 = bd("c", "orange", "calendar-event-fill");
        if (!list.length) return "";
        list.sort(function (a, b) { return a.e.diff - b.e.diff || (rank[a.e.group] == null ? 9 : rank[a.e.group]) - (rank[b.e.group] == null ? 9 : rank[b.e.group]); });
        var ico = { subscription: ["blue", "s"], dividend: ["green", "c"], economic: ["orange", "s"], holiday: ["yellow", "s"], birthday: ["pink", "c"] };
        var seen = {}, rs = [];
        list.forEach(function (x) { var k = x.e.diff + x.e.name + x.e.group; if (!seen[k]) { seen[k] = 1; rs.push(x); } });
        var body = rs.slice(0, 5).map(function (x) {
            var e = x.e, i = ico[e.group] || ["black", "s"], when = e.diff === 0 ? "Hôm nay" : e.diff === 1 ? "Ngày mai" : e.d + "/" + (e.m + 1);
            return '<div class="ov-line ev">' + bd(i[1], i[0], "star-fill", "", x.url) + '<span class="ov-evm"><b>' + esc(e.name) + '</b>' + (e.sub ? '<small>' + esc(e.sub) + '</small>' : "") + '</span>' + bd("p", e.diff <= 1 ? "orange" : "white", "clock-fill", when) + '</div>';
        }).join("") + (rs.length > 5 ? '<div class="ov-line mut">+' + (rs.length - 5) + ' mục nữa</div>' : "");
        return panel("glass", ico0, "My calendar \u00b7 14 ngày", body);
    }

    /* ---------- assemble ---------- */
    function build() {
        var st = spendStats(), goal = window.monthlyExpenseGoal || 0, now = new Date();
        // month expense = the app's own monthly figure (same as the wallet summary), not a re-sum of transactions
        var ei = curIdx(), es = window.expenseSeries;
        if (es && es[ei] && es[ei].amount > 0) {
            var dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), el = now.getDate();
            st.spend = es[ei].amount; st.prev = es[ei - 1] ? es[ei - 1].amount : st.prev; st.perDay = st.spend / el; st.proj = st.spend / el * dim; st.any = true;
        }
        var money = [pBalance(st), pSpend(st, goal), pInvestAll()].filter(Boolean);
        var agenda = [econCard(), tripCard(), pMine()].filter(Boolean);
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
        modal.classList.add("ov-fitting"); // neutralise slide-in transforms while measuring
        root.querySelectorAll(".ov-panel").forEach(function (p) {
            var fs = 1.2; p.style.setProperty("--fs", "1.2");
            for (var k = 0; k < 22; k++) {
                var over = p.scrollHeight > p.clientHeight + 1 || Array.prototype.some.call(p.querySelectorAll(".ov-line:not(.wrapok),.ov-ph,.ov-evm b,.ov-evm small"), function (e) { return e.scrollWidth > e.clientWidth + 1; });
                if (!over) break;
                fs -= 0.04; if (fs < 0.55) break;
                p.style.setProperty("--fs", fs.toFixed(2));
            }
        });
        root.querySelectorAll(".ov-loc").forEach(function (l) { // trip title: one line, shrink only the title
            var z = 1.9; l.style.fontSize = z + "em";
            for (var k = 0; k < 30 && l.scrollWidth > l.clientWidth + 1 && z > 0.9; k++) { z -= 0.05; l.style.fontSize = z.toFixed(2) + "em"; }
        });
        modal.classList.remove("ov-fitting");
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
    Row.prototype.start = function (idx, quiet) {
        var self = this; this.i = Math.min(idx || 0, this.n - 1);
        this.track.classList.add("nt"); this.pos(this.i); void this.track.offsetWidth; this.track.classList.remove("nt");
        if (quiet) { this.cards()[this.i].classList.add("ov-in"); this.mark(); this.schedule(DWELL); return; } // data refresh: show the same card instantly, no replay
        setTimeout(function () { if (!self.alive) return; self.activate(); self.schedule(DWELL + self.startDelay); }, 250 + this.startDelay * 0.15);
    };
    Row.prototype.stop = function () { this.alive = false; clearTimeout(this.t); clearTimeout(this.jt); };

    function refit() { [60, 350, 900, 2000].forEach(function (ms) { setTimeout(function () { if (modal && modal.classList.contains("open")) fit(modal); }, ms); }); }
    var lastHtml = "";
    function render(quiet) {
        var box = modal.querySelector(".ov-sheet"), html = build();
        if (quiet && html === lastHtml) return;           // nothing changed -> no redraw, no flash
        lastHtml = html;
        rows.forEach(function (r, k) { savedIdx[k] = r.i % r.n; r.stop(); });
        if (quiet) modal.classList.add("ov-quiet");
        box.innerHTML = html;
        box.querySelectorAll(".ov-b").forEach(function (b) { b.style.setProperty("--d", (Math.random() * 6).toFixed(2)); });
        fit(box); refit();
        rows = Array.prototype.map.call(box.querySelectorAll(".ov-row"), function (el, k) { var r = new Row(el, k * 2200); r.start(savedIdx[k] || 0, quiet); return r; });
        if (quiet) requestAnimationFrame(function () { requestAnimationFrame(function () { modal.classList.remove("ov-quiet"); }); });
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
        modal.classList.add("open"); refit();
        document.addEventListener("keydown", onKey); window.addEventListener("resize", onResize);
        if (document.fonts) { if (document.fonts.ready) document.fonts.ready.then(function () { if (modal.classList.contains("open")) fit(modal); }); if (document.fonts.addEventListener && !modal.__fl) { modal.__fl = 1; document.fonts.addEventListener("loadingdone", function () { if (modal.classList.contains("open")) fit(modal); }); } }
        var again = function () { if (modal.classList.contains("open")) render(true); };
        // calendar data (trips / events) can arrive after the popup opens: re-render once when it changes
        var sig = function () { try { return (window.__jpTrips ? window.__jpTrips(400).length : 0) + "/" + (window.__jpEventsBetween ? window.__jpEventsBetween(14).length : 0); } catch (e) { return ""; } };
        var s0 = sig(); clearInterval(sigT);
        sigT = setInterval(function () { if (!modal.classList.contains("open")) return clearInterval(sigT); var s1 = sig(); if (s1 !== s0) { s0 = s1; render(true); } }, 1500);
        if (window.__gfLoad) window.__gfLoad().then(again).catch(function () { });
        if (window.EconData) window.EconData.load().then(again);
    };
})();
