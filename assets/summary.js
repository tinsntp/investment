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
    var modal = null, rows = [], savedIdx = [0], sigT = null;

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
    function stk(urls) { // overlapping bank icons
        if (!urls.length) return bd("s", "black", "credit-card-2-front-fill");
        return '<span class="ov-stk">' + urls.map(function (u) { return bd("c", "white", "bank2", "", u); }).join("") + '</span>';
    }
    function blk(cls, body, style) { return '<div class="ov-blk ' + (cls || "") + '"' + (style ? ' style="' + style + '"' : "") + '>' + body + '</div>'; }
    function big(tone, blocks) { return '<div class="ov-panel bigcard t-' + tone + '">' + blocks.join("") + '</div>'; }
    function panel(tone, icon, title, body, cls, extraHead, style) {
        return '<div class="ov-panel t-' + tone + ' ' + (cls || "") + '"' + (style ? ' style="' + style + '"' : "") + '><div class="ov-ph">' + icon + '<span>' + title + '</span>' + (extraHead || "") + '</div><div class="ov-txt">' + body + '</div></div>';
    }
    function row(groups) {
        return '<section class="ov-row"><header class="ov-rh"><div class="ov-pager">' + groups.map(function () { return '<i></i>'; }).join("") + '</div></header>' +
            '<div class="ov-view"><div class="ov-track" data-n="' + groups.length + '">' + groups.map(function (g) {
                return '<div class="ov-grp" data-title="' + esc(g.title) + '">' + g.cards.join("") + '</div>';
            }).join("") + '</div></div></section>';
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
        var pinc = (window.incomeSeries && idx > 0 && window.incomeSeries[idx - 1]) ? window.incomeSeries[idx - 1].amount : 0, pm3 = MONTHS[(new Date().getMonth() + 11) % 12].slice(0, 3);
        if (inc && pinc && Math.abs(inc - pinc) / pinc >= 0.02) { // change between two adjacent months (e.g. a raise when Jan rolls into Feb)
            var di = inc - pinc;
            body += '<div class="ov-line">' + bd("p", di > 0 ? "green" : "pink", di > 0 ? "graph-up-arrow" : "graph-down-arrow", (di > 0 ? "Lương tăng " : "Thu nhập giảm ") + vnd(di, true) + " vs " + pm3) + '</div>';
        }
        if (cash == null || !isFinite(cash)) cash = inc ? inc - exp : null;
        if (cash != null) body += '<div class="ov-line big saved">Saved ' + bd("c", "yellow", "safe2-fill") + '<b class="ov-cnt huge" data-n="' + Math.round(cash) + '" data-fmt="vnd">' + vnd(cash) + '</b>' + (inc ? bd("p", cash / inc >= 0.2 ? "yellow" : "pink", "percent", (cash / inc * 100).toFixed(0) + "% kept") : "") + '</div>';
        var banks = ((fb && fb.debtBanks) || []).filter(function (x) { return x.v > 0; }).map(function (x) { var u = ""; try { u = A("ca-debt-" + x.n) || ""; } catch (e) { } return u; });
        if (inc || debt != null) body += '<div class="ov-line ov-split">' + (inc ? '<span class="ov-half">Income ' + bd("c", "green", "piggy-bank-fill") + '<b>' + vnd(inc) + '</b></span>' : "") + (debt != null ? '<span class="ov-half">Debt ' + stk(banks) + '<b>' + vnd(debt) + '</b></span>' : "") + '</div>';
        return blk("g12", body);
    }
    function pSpend(st, goal) {
        if (!st.any) return "";
        var used = goal > 0 ? st.spend / goal * 100 : 0, over = goal > 0 && st.spend > goal;
        var dlt = st.prev ? (st.spend - st.prev) / st.prev * 100 : null, pm = MONTHS[(new Date().getMonth() + 11) % 12].slice(0, 3);
        var body = '<div class="ov-line big">Spent ' + bd("c", "white", "receipt") + '<b class="ov-cnt" data-n="' + Math.round(st.spend) + '" data-fmt="vnd">' + vnd(st.spend) + '</b>' +
            (goal ? bd("p", over ? "red" : "green", over ? "exclamation-triangle-fill" : "check2-circle", used.toFixed(0) + "% budget") : "") + '</div>' +
            (goal ? '<div class="ov-bar ' + (over ? "over" : "") + '"><i style="--w:' + Math.min(100, used).toFixed(1) + '%"></i></div>' : "") +
            '<div class="ov-line">' + (dlt != null ? bd("p", dlt <= 0 ? "green" : "orange", "arrow-" + (dlt <= 0 ? "down" : "up") + "-right", pct(dlt, 0) + " vs " + pm) : "") + '<b>' + st.n + '</b> buys ' + bd("s", "black", "bag-fill") + '<b>' + vnd(st.perDay) + '</b>/day</div>';
        if (st.top.length) body += '<div class="ov-top3">' + st.top.slice(0, 3).map(function (c) {
            return '<div class="ov-t3">' + bd("c", "white", catIcon(c.name), "", c.icon) + '<span class="ov-t3n">' + esc(c.name) + '</span><b>' + vnd(c.sum) + '</b></div>';
        }).join("") + '</div>';
        return blk("g12", body);
    }
    function walletCash() {
        var a = window.__walletAccts; if (!a || !a.length) return null;
        // cash already put into open positions (cost of on-going Stock / Forex / Crypto symbols) is not "left to buy with"
        var used = {}, pnlAdd = {};
        (window.currentPortfolioGroups || []).forEach(function (g) {
            if (!/on-going/i.test(g.status || "")) return;
            var cat = String(g.accountType || "").toUpperCase(); if (!cat || /SAVING/.test(cat)) return;
            var m = g.mainRecord, recs = g.records || [], cost = m ? m.costValue : recs.reduce(function (s, r) { return s + (r.costValue || 0); }, 0), pnl = m ? m.actualPnl : recs.reduce(function (s, r) { return s + (r.actualPnl || 0); }, 0);
            if (cat === "FOREX") pnlAdd[cat] = (pnlAdd[cat] || 0) + (pnl || 0); // forex: account balance + open P/L (position cost is margin, not cash spent)
            else used[cat] = (used[cat] || 0) + (cost || 0);
        });
        var t = 0;
        a.forEach(function (x) {
            var n = String(x.account || "").toUpperCase(); if (!(x.amount > 0) || n === "SOCIAL" || n === "SALARY") return;
            t += Math.max(0, (used[n] ? x.amount - used[n] : x.amount) + (pnlAdd[n] || 0));
        });
        return t;
    }
    function holdings() {
        var out = [];
        (window.currentPortfolioGroups || []).forEach(function (g) {
            if (!/on-going/i.test(g.status || "")) return;
            var cat = String(g.accountType || ""); if (/saving/i.test(cat)) return;
            var m = g.mainRecord, recs = g.records || [], val, pnl, cost;
            if (m) { val = m.marketValue; pnl = m.actualPnl; cost = m.costValue; }
            else { val = recs.reduce(function (a, r) { return a + (r.marketValue || 0); }, 0); pnl = recs.reduce(function (a, r) { return a + (r.actualPnl || 0); }, 0); cost = recs.reduce(function (a, r) { return a + (r.costValue || 0); }, 0); }
            if (!(val > 0)) return;
            out.push({ s: g.symbol, u: g.iconUrl || "", v: val, p: pnl || 0, pc: cost > 0 ? (pnl || 0) / cost * 100 : null });
        });
        return out.sort(function (a, b) { return b.v - a.v; });
    }
    function pInvestAll() {
        var nh = window.__navHold, total = nh ? nh.total : window.navFullTotalValue;
        if (!total) return "";
        var cash = walletCash(), tp = nh ? nh.pnl : 0, tc = nh ? nh.cost : 0;
        var body = '<div class="ov-line big"><b class="ov-cnt" data-n="' + Math.round(total) + '" data-fmt="vnd">' + vnd(total) + '</b><span class="mut">đang đầu tư</span>' +
            (tp ? bd("p", tp >= 0 ? "green" : "pink", "arrow-" + sgn(tp), vnd(tp, true) + (tc > 0 ? " " + pct(tp / tc * 100, 1) : "")) : "") + '</div>';
        if (cash != null) {
            var all = total + cash, share = all > 0 ? total / all * 100 : 0;
            body += '<div class="ov-line">Còn lại ' + bd("c", "yellow", "wallet2") + '<b>' + vnd(cash) + '</b><span class="mut">khả năng mua</span>' + bd("p", "white", "pie-chart-fill", share.toFixed(0) + "% đã đầu tư") + '</div>' +
                '<div class="ov-bar"><i style="--w:' + share.toFixed(1) + '%"></i></div>';
        }
        var pills = [], s = window.__gfGet && window.__gfGet();
        function ai(k) { try { return A(k) || ""; } catch (e) { return ""; } } // pictures come from the Assets sheet (keys market-sjc / market-usd / market-xauusd)
        if (s && s.daily && s.daily.length) {
            var d = s.daily, last = d[d.length - 1], prev = d.length > 1 ? d[d.length - 2] : null, sell = last.sjc[1], chg = prev && prev.sjc[1] ? sell - prev.sjc[1] : 0, usd = (last.vcb && last.vcb[2]) || last.usd;
            if (sell) pills.push(bd("p", "brown", "gem", "SJC " + (sell / 1e6).toFixed(2) + "tr" + (chg ? " " + vnd(chg, true) : ""), ai("market-sjc")));
            if (usd) pills.push(bd("p", "green", "currency-dollar", "USD " + full(usd), ai("market-usd")));
            if (last.xau) pills.push(bd("p", "yellow", "brightness-high-fill", "XAU $" + full(last.xau), ai("market-xauusd")));
        }
        if (pills.length) body += '<div class="ov-line wrapok xl">' + pills.join("") + '</div>';
        var h = holdings().slice(0, 8);
        if (h.length) body += '<div class="ov-line sym">' + h.map(function (x) {
            var up = x.p >= 0;
            return '<span class="ov-sy">' + bd("c", "white", "graph-up", "", x.u) + '<span class="ov-sn"><b>' + esc(x.s) + '</b><em class="' + (up ? "up" : "dn") + '">' + (x.pc != null ? pct(x.pc, 1) : vnd(x.p, true)) + '</em></span></span>';
        }).join("") + '</div>';
        return blk("g16", body);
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
    function econBg(show) {
        var u = "";
        try { for (var i = 0; i < show.length && !u; i++) u = (window.__jpImgFor && (window.__jpImgFor(show[i].titleEn) || window.__jpImgFor(show[i].title))) || ""; } catch (e) { }
        try { if (!u && window.__jpImgRows) { var r = window.__jpImgRows() || []; for (var k = 0; k < r.length && !u; k++) if (/econom/i.test(r[k][1] || "") && /^https?:/i.test(r[k][2] || "")) u = r[k][2]; } } catch (e) { }
        return /^https?:/i.test(u) ? "background-image:linear-gradient(180deg,rgba(0,0,0,.35),rgba(0,0,0,.72)),url(" + JSON.stringify(u).replace(/"/g, "'") + ")" : "";
    }
    function econCard(extra) {
        var E = window.EconData, ico = bd("c", "white", "globe-americas"), now = new Date(), today = ymd(now), last = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 30));
        if (!E || !E.isLoaded()) return blk("g14", '<span class="mut">Đang tải lịch kinh tế Mỹ...</span>');
        var list = E.all().filter(function (e) { return e.date >= today && e.date <= last; }), cap = extra ? 3 : 5, show = list.slice(0, cap);
        var body = show.length ? show.map(function (e) { return econLine(e, today); }).join("") + (list.length > show.length ? '<div class="ov-line mut">+' + (list.length - show.length) + ' tin nữa trong 30 ngày</div>' : "") : '<div class="ov-line mut">Chưa có tin quan trọng trong 30 ngày tới</div>';
        return blk("econ econbg g14", body + (extra || "") + '<div class="ov-note">US economy \u00b7 High \u00b7 Giờ Việt Nam \u00b7 A thực tế \u00b7 F dự báo \u00b7 P kỳ trước</div>', econBg(show));
    }
    function tripCard() {
        var all = window.__travelTrips ? window.__travelTrips() : [], now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        var up = (all || []).filter(function (t) { return t.end && !t.isCompany && t.end >= t0; }).sort(function (a, b) { return a.start - b.start; });
        if (!up.length) return "";
        var t = up[0], diff = Math.round((t.start - t0) / 864e5), ongoing = diff <= 0;
        var fm = function (d) { return d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3); };
        var rng = fm(t.start) + (t.end - t.start > 0 ? " - " + fm(t.end) : "");
        var when = ongoing ? "Đang đi" : diff === 1 ? "Ngày mai" : "Còn " + diff + " ngày";
        var body = '<div class="ov-kline"><div class="ov-kick">' + (ongoing ? "Now in" : "Trip to") + '</div>' + bd("p", ongoing ? "red" : "white", "hourglass-split", when) + '</div><div class="ov-loc" data-fit="1">' + esc(t.name) + '</div>' +
            '<div class="ov-line">' + bd("p", "yellow", "moon-stars-fill", t.nights + (t.nights > 1 ? " nights" : " night")) + bd("p", "white", "calendar-event", rng) + (t.total ? bd("p", "green", "cash-coin", vnd(t.total)) : "") + '</div>' +
            (t.hotel && t.hotel.name ? '<div class="ov-line">' + bd("c", "white", "building-fill", "", t.hotel.icon) + '<span class="ov-nm"><b>' + esc(t.hotel.name) + '</b></span></div>' : "");
        var st = /^https?:/i.test(t.cover || "") ? "background-image:linear-gradient(180deg,rgba(0,0,0,.2),rgba(0,0,0,.78)),url(" + JSON.stringify(t.cover).replace(/"/g, "'") + ")" : "";
        return blk("trip g14", body, st);
    }
    function mineItems() {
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
        list.sort(function (a, b) { return a.e.diff - b.e.diff || (rank[a.e.group] == null ? 9 : rank[a.e.group]) - (rank[b.e.group] == null ? 9 : rank[b.e.group]); });
        var seen = {}, rs = [];
        list.forEach(function (x) { var k = x.e.diff + x.e.name + x.e.group; if (!seen[k]) { seen[k] = 1; rs.push(x); } });
        return rs;
    }
    function mineLines(rs, cap) {
        var ico = { subscription: ["blue", "s"], dividend: ["green", "c"], economic: ["orange", "s"], holiday: ["yellow", "s"], birthday: ["pink", "c"] };
        return rs.slice(0, cap).map(function (x) {
            var e = x.e, i = ico[e.group] || ["black", "s"], when = e.diff === 0 ? "Hôm nay" : e.diff === 1 ? "Ngày mai" : e.d + "/" + (e.m + 1);
            return '<div class="ov-line ev">' + bd(i[1], i[0], "star-fill", "", x.url) + '<span class="ov-evm"><b>' + esc(e.name) + '</b>' + (e.sub ? '<small>' + esc(e.sub) + '</small>' : "") + '</span>' + bd("p", e.diff <= 1 ? "orange" : "white", "clock-fill", when) + '</div>';
        }).join("");
    }
    function mineCard(rs) {
        return blk("g10", '<div class="ov-sec">My calendar <em>14 ngày</em></div>' + mineLines(rs, 5) + (rs.length > 5 ? '<div class="ov-line mut">+' + (rs.length - 5) + ' mục nữa</div>' : ""));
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
        var rs = mineItems(), mini = rs.length > 0 && rs.length <= 2; // few calendar items -> fold them into another card
        var extra = mini ? '<div class="ov-sec">My calendar <em>14 ngày</em></div>' + mineLines(rs, 2) : "";
        var trip = tripCard(), econ = econCard(extra);
        var agenda = [econ, trip, !mini && rs.length ? mineCard(rs) : ""].filter(Boolean);
        if (!money.length) money = [blk("", '<span class="mut">Đang tải dữ liệu...</span>')];
        var top = '<div class="ov-top"><div><div class="ov-date">' + DOW[now.getDay()] + ' \u00b7 ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + '</div><h1>Overview</h1></div>' +
            '<div class="ov-my"><h2 class="ov-gt" data-cur="-1"></h2></div>' +
            '<button class="ov-x" type="button" data-ov="close" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>';
        var groups = [{ title: 'Money &amp; Invest' + bd("s", "pink", "cash-coin"), cards: [big("blue", money)] }];
        if (agenda.length) groups.push({ title: 'Agenda' + bd("s", "orange", "calendar-week-fill"), cards: [big("dark", agenda)] });
        return '<div class="ov-bg"><i></i><i></i><i></i></div>' + top + row(groups);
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
            var fs = 1.2; p.style.setProperty("--fs", fs);
            for (var k = 0; k < 30; k++) {
                var over = p.scrollHeight > p.clientHeight + 1 || Array.prototype.some.call(p.querySelectorAll(".ov-blk"), function (b) { return b.scrollHeight > b.clientHeight + 1; }) || Array.prototype.some.call(p.querySelectorAll(".ov-line:not(.wrapok),.ov-ph,.ov-evm b,.ov-evm small"), function (e) { return e.scrollWidth > e.clientWidth + 1; });
                if (!over) break;
                fs -= 0.03; if (fs < 0.45) break;
                p.style.setProperty("--fs", fs.toFixed(2));
            }
        });
        root.querySelectorAll(".ov-loc").forEach(function (l) { // trip title: one line, shrink only the title
            var z = 2.4; l.style.fontSize = z + "em";
            for (var k = 0; k < 30 && l.scrollWidth > l.clientWidth + 1 && z > 0.9; k++) { z -= 0.05; l.style.fontSize = z.toFixed(2) + "em"; }
        });
        modal.classList.remove("ov-fitting");
    }

    /* ---------- carousel rows: the group on screen plays a random "disappear" effect, then the next one a random "appear" effect ---------- */
    function setIn(g, on) { g.classList[on ? "add" : "remove"]("ov-in"); g.querySelectorAll(".ov-panel").forEach(function (p) { p.classList[on ? "add" : "remove"]("ov-in"); }); }
    var FX_OUT = [
        { d: 520, e: "cubic-bezier(.55,0,1,.45)", k: [{ transform: "scale(1)", opacity: 1, filter: "blur(0px)" }, { transform: "scale(.6)", opacity: 0, filter: "blur(14px)" }] },
        { d: 560, e: "ease-in", k: [{ transform: "translateY(0) rotate(0deg)", opacity: 1 }, { transform: "translateY(55%) rotate(9deg)", opacity: 0 }] },
        { d: 520, e: "ease-in", k: [{ transform: "perspective(900px) rotateY(0deg)", opacity: 1 }, { transform: "perspective(900px) rotateY(-88deg)", opacity: 0 }] },
        { d: 520, e: "ease-in", k: [{ transform: "translateY(0) scale(1)", opacity: 1 }, { transform: "translateY(-38%) scale(.92)", opacity: 0 }] },
        { d: 600, e: "ease-in", k: [{ transform: "rotate(0deg) scale(1)", opacity: 1 }, { transform: "rotate(-14deg) scale(.4)", opacity: 0 }] },
        { d: 620, e: "ease-in", k: [{ clipPath: "circle(150% at 50% 50%)", opacity: 1 }, { clipPath: "circle(0% at 50% 50%)", opacity: 0.2 }] },
        { d: 520, e: "ease-in", k: [{ transform: "translateX(0)", opacity: 1 }, { transform: "translateX(-70%) skewX(-12deg)", opacity: 0 }] },
        { d: 520, e: "ease-in", k: [{ transform: "perspective(900px) rotateX(0deg)", opacity: 1 }, { transform: "perspective(900px) rotateX(85deg)", opacity: 0 }] }
    ];
    var FX_IN = [
        { d: 800, e: "cubic-bezier(.2,.9,.3,1)", k: [{ transform: "scale(1.35)", opacity: 0, filter: "blur(16px)" }, { transform: "scale(1)", opacity: 1, filter: "blur(0px)" }] },
        { d: 760, e: "cubic-bezier(.2,.9,.3,1)", k: [{ transform: "translateY(45%) scale(.96)", opacity: 0 }, { transform: "translateY(0) scale(1)", opacity: 1 }] },
        { d: 760, e: "cubic-bezier(.2,.9,.3,1)", k: [{ transform: "perspective(900px) rotateY(88deg)", opacity: 0 }, { transform: "perspective(900px) rotateY(0deg)", opacity: 1 }] },
        { d: 850, e: "cubic-bezier(.2,1.3,.4,1)", k: [{ transform: "translateY(-45%)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }] },
        { d: 800, e: "cubic-bezier(.2,.9,.3,1)", k: [{ transform: "rotate(12deg) scale(.5)", opacity: 0 }, { transform: "rotate(0deg) scale(1)", opacity: 1 }] },
        { d: 820, e: "cubic-bezier(.4,0,.2,1)", k: [{ clipPath: "circle(0% at 50% 50%)", opacity: .3 }, { clipPath: "circle(150% at 50% 50%)", opacity: 1 }] },
        { d: 760, e: "cubic-bezier(.2,.9,.3,1)", k: [{ clipPath: "inset(0 100% 0 0)", opacity: 1 }, { clipPath: "inset(0 0 0 0)", opacity: 1 }] },
        { d: 760, e: "cubic-bezier(.2,.9,.3,1)", k: [{ transform: "perspective(900px) rotateX(-85deg)", opacity: 0 }, { transform: "perspective(900px) rotateX(0deg)", opacity: 1 }] }
    ];
    function pick(a, not) { var k; do { k = Math.floor(Math.random() * a.length); } while (a.length > 1 && k === not); return k; }
    function Row(el, startDelay) {
        var self = this;
        this.el = el; this.track = el.querySelector(".ov-track"); this.view = el.querySelector(".ov-view");
        this.n = +this.track.getAttribute("data-n"); this.pager = el.querySelectorAll(".ov-pager i"); this.hd = modal.querySelector(".ov-gt"); this.i = 0; this.t = null; this.startDelay = startDelay || 0; this.alive = true; this.busy = false; this.lo = -1; this.li = -1;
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
    Row.prototype.only = function (k) { var c = this.cards(); for (var j = 0; j < c.length; j++) { c[j].classList.toggle("cur", j === k); c[j].getAnimations && c[j].getAnimations().forEach(function (a) { a.cancel(); }); } };
    Row.prototype.mark = function () {
        var on = this.i % this.n;
        this.pager.forEach(function (d, k) { d.classList.remove("on"); if (k === on) { void d.offsetWidth; d.classList.add("on"); } });
        var g = this.cards()[on]; if (this.hd && g && this.hd.getAttribute("data-cur") !== String(on)) { this.hd.setAttribute("data-cur", on); this.hd.innerHTML = g.getAttribute("data-title") || ""; this.hd.classList.remove("sw"); void this.hd.offsetWidth; this.hd.classList.add("sw"); }
        this.el.style.setProperty("--dw", DWELL + "ms");
    };
    Row.prototype.schedule = function (delay) {
        var self = this; clearTimeout(this.t);
        this.t = setTimeout(function () { self.next(); }, delay == null ? DWELL : delay);
    };
    Row.prototype.activate = function () {
        var card = this.cards()[this.i]; if (!card) return;
        setIn(card, true); countUp(card); this.mark();
    };
    Row.prototype.go = function (k, animate) {
        if (k < 0 || k >= this.n || this.busy) return;
        var self = this, from = this.cards()[this.i], to = this.cards()[k];
        clearTimeout(this.t); this.el.classList.remove("paused");
        if (!animate || k === this.i || !from.animate) { this.i = k; this.only(k); this.activate(); this.schedule(); return; }
        this.busy = true;
        var fo = this.lo = pick(FX_OUT, this.lo), fi = this.li = pick(FX_IN, this.li), done = false;
        function appear() {
            if (done) return; done = true;
            from.classList.remove("cur"); setIn(from, false);
            self.i = k; self.only(k); to.classList.add("cur"); self.activate();
            var o = FX_IN[fi], b = to.animate(o.k, { duration: o.d, easing: o.e });
            var fin = function () { self.busy = false; }; b.onfinish = fin; setTimeout(fin, o.d + 200);
            self.schedule();
        }
        var o = FX_OUT[fo], a = from.animate(o.k, { duration: o.d, easing: o.e, fill: "forwards" });
        a.onfinish = appear; setTimeout(appear, o.d + 250); // fallback when the page is hidden and animations do not run
    };
    Row.prototype.next = function () { if (this.n < 2) { this.activate(); return; } this.go((this.i + 1) % this.n, true); };
    Row.prototype.prev = function () { if (this.n < 2) return; this.go((this.i - 1 + this.n) % this.n, true); };
    Row.prototype.hold = function (on) {
        this.el.classList.toggle("paused", on);
        if (on) clearTimeout(this.t); else this.schedule();
    };
    Row.prototype.start = function (idx, quiet) {
        var self = this; this.i = Math.min(idx || 0, this.n - 1); this.only(this.i);
        if (quiet) { setIn(this.cards()[this.i], true); this.mark(); this.schedule(DWELL); return; } // data refresh: show the same card instantly, no replay
        setTimeout(function () { if (!self.alive) return; self.activate(); self.schedule(DWELL + self.startDelay); }, 250 + this.startDelay * 0.15);
    };
    Row.prototype.stop = function () { this.alive = false; clearTimeout(this.t); };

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
        savedIdx = [0];
        modal.style.display = "flex";
        render();
        void modal.offsetWidth;
        modal.classList.add("open"); refit();
        document.addEventListener("keydown", onKey); window.addEventListener("resize", onResize);
        if (document.fonts) { if (document.fonts.ready) document.fonts.ready.then(function () { if (modal.classList.contains("open")) fit(modal); }); if (document.fonts.addEventListener && !modal.__fl) { modal.__fl = 1; document.fonts.addEventListener("loadingdone", function () { if (modal.classList.contains("open")) fit(modal); }); } }
        var again = function () { if (modal.classList.contains("open")) render(true); };
        // calendar data (trips / events) can arrive after the popup opens: re-render once when it changes
        if (!window.__walletAccts && typeof caLoadAccounts === "function") { try { caLoadAccounts(); } catch (e) { } }
        var sig = function () { try { return (window.__walletAccts || []).length + "/" + JSON.stringify(window.__fbCur || {}) + "/" + ((window.__navHold || {}).total || 0) + "/" + (window.__jpTrips ? window.__jpTrips(400).length : 0) + "/" + (window.__jpEventsBetween ? window.__jpEventsBetween(14).length : 0); } catch (e) { return ""; } };
        var s0 = sig(); clearInterval(sigT);
        sigT = setInterval(function () { if (!modal.classList.contains("open")) return clearInterval(sigT); var s1 = sig(); if (s1 !== s0) { s0 = s1; render(true); } }, 1500);
        if (window.__gfLoad) window.__gfLoad().then(again).catch(function () { });
        if (window.EconData) window.EconData.load().then(again);
    };
})();
