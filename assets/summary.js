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
        var spend = 0, n = 0, cats = {}, days = {}, big = null, dow = [0, 0, 0, 0, 0, 0, 0], prevSpend = 0, any = false, pcs = {};
        var pm = new Date(y, m - 1, 1);
        for (var i = 0; i < all.length; i++) {
            var d = pdate(all[i].date); if (!d) continue;
            var amt = Number(all[i].amount) || 0, sameM = d.getFullYear() === y && d.getMonth() === m, prevM = d.getFullYear() === pm.getFullYear() && d.getMonth() === pm.getMonth();
            if (sameM) any = true;
            if (amt >= 0 || isTransfer(all[i])) continue;
            var a = -amt;
            if (prevM) { prevSpend += a; var pt = all[i].title || "Other"; pcs[pt] = (pcs[pt] || 0) + a; }
            if (!sameM) continue;
            spend += a; n++;
            var t = all[i].title || "Other";
            cats[t] = cats[t] || { sum: 0, n: 0, icon: all[i].icon || "" }; cats[t].sum += a; cats[t].n++;
            days[d.getDate()] = (days[d.getDate()] || 0) + a; dow[d.getDay()] += a;
            if (!FAMILY.test(t) && (!big || a > big.a)) big = { a: a, it: all[i], d: d };
        }
        var dim = new Date(y, m + 1, 0).getDate(), el = now.getDate(), noSpend = 0;
        for (var k = 1; k <= el; k++) if (!days[k]) noSpend++;
        var top = Object.keys(cats).filter(function (k) { return !FAMILY.test(k); }).map(function (k) { return { name: k, sum: cats[k].sum, n: cats[k].n, icon: cats[k].icon, prev: pcs[k] || 0 }; }).sort(function (a, b) { return b.sum - a.sum; });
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
    function blk(cls, body, style, attrs) { return '<div class="ov-blk ' + (cls || "") + '"' + (style ? ' style="' + style + '"' : "") + (attrs || "") + '>' + body + '</div>'; }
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
    /* ---------- Money group = one flat grid of "icon + figure" items (no cards, no pills) ---------- */
    var PAL = ["#ffffff", "#fff0a0", "#b9ffd6", "#ffd1e6", "#cfe5ff", "#ffd0a8"], SZ = [2.0, 1.7, 2.3, 1.85, 2.15, 1.6], ci = 0;
    function it(ic, label, val, sub, cls, isz) { // icon + figure (own colour / size) + a badge: the tag, or the label when there is no tag
        var k = ci++, col = PAL[k % PAL.length], z = SZ[(k * 5 + 1) % SZ.length], hero = /hero/.test(cls || "");
        var badge = sub && sub[0] ? '<span class="ov-tag ' + (sub[1] || "") + '"' + (sub[2] ? ' style="' + sub[2] + '"' : "") + '>' + sub[0] + '</span>' : "";
        return '<div class="ov-it ' + (cls || "") + (isz ? " sz" : "") + '"' + (isz ? ' style="--isz:' + isz.toFixed(2) + 'em"' : "") + '>' + (/title/.test(cls || "") ? '<span class="ov-lb">' + label + '</span>' : "") + ic + '<b style="color:' + col + ';font-size:' + (hero ? 2.7 : z) + 'em">' + val + '</b>' + badge + '</div>';
    }
    function cnt(n, fmt) { return '<span class="ov-cnt" data-n="' + Math.round(n) + '"' + (fmt ? ' data-fmt="vnd"' : "") + '>' + (fmt ? vnd(n) : full(n)) + '</span>'; }
    function trio(items, n4, cls) { return '<div class="ov-trio' + (n4 ? " n4" : "") + (cls ? " " + cls : "") + '">' + items.join("") + '</div>'; }
    function rw(items, cls) { return '<div class="ov-rw ' + (cls || "") + '">' + items.join("") + '</div>'; }
    // icon + (amount with a change badge at its top-right) + title underneath; colour / size from PAL/SZ unless given
    function xit(ic, val, tag, label, isz, fs, cls) {
        var k = ci++, col = PAL[k % PAL.length], z = fs || SZ[(k * 5 + 1) % SZ.length];
        var badge = tag && tag[0] ? '<span class="ov-tag ' + (tag[1] || "") + '"' + (tag[2] ? ' style="' + tag[2] + '"' : "") + '>' + tag[0] + '</span>' : "";
        return '<div class="ov-it catx ' + (cls || "") + (isz ? " sz" : "") + '"' + (isz ? ' style="--isz:' + isz.toFixed(2) + 'em"' : "") + '>' + ic + '<span class="ov-cx"><span class="ov-cv"><b style="color:' + col + ';font-size:' + z.toFixed(2) + 'em">' + val + '</b>' + badge + '</span>' + (label ? '<span class="ov-lb">' + label + '</span>' : "") + '</span></div>';
    }
    function relBadge(diff, color, icon, prefix, todayTxt) { // "Còn <big N> ngày"
        if (diff <= 0) return bd("p", color, icon, todayTxt || "Hôm nay");
        return '<span class="ov-b p ' + color + ' ov-rel"><i class="bi bi-' + icon + '"></i><em>' + (prefix ? esc(prefix) + " " : "") + '<b>' + diff + '</b> ngày</em></span>';
    }
    function hot(pct) { // pnl % badge: random orange / pink / red tone, stronger the bigger the %
        var hs = [24, 338, 352, 14, 346], h = hs[Math.floor(Math.random() * hs.length)] + Math.floor(Math.random() * 8), a = Math.min(Math.abs(pct || 0), 30), l = 66 - a * 0.9, sat = 88 + a * 0.3;
        return "background:hsl(" + h + "," + Math.min(100, sat).toFixed(0) + "%," + l.toFixed(0) + "%);color:#fff";
    }
    function sc(pct, bad) { // badge fill scaled by the value: bigger |pct| = deeper colour; bad = orange to red, good = lime to deep green
        var a = Math.min(Math.abs(pct || 0), 60) / 60, h = bad ? 38 - a * 38 : 112 + a * 40, l = 64 - a * 22, sat = 80 + a * 14;
        return "background:linear-gradient(135deg,hsl(" + h.toFixed(0) + "," + sat.toFixed(0) + "%," + (l + 6).toFixed(0) + "%),hsl(" + (h - 12).toFixed(0) + "," + sat.toFixed(0) + "%," + (l - 4).toFixed(0) + "%));color:#fff";
    }
    function dual(vn, us) { // VN and US flags joined along the diagonal, transparent background
        if (!/^https?:/i.test(vn || "") || !/^https?:/i.test(us || "")) return bd("c", "white", "currency-dollar", "", us);
        return '<span class="ov-b c white img ov-dual"><img class="a" src="' + esc(vn) + '" alt="" referrerpolicy="no-referrer"><img class="b" src="' + esc(us) + '" alt="" referrerpolicy="no-referrer"></span>';
    }
    function ud(v) { return v >= 0 ? "up" : "dn"; }
    function ar(v, t) { return '<i class="bi bi-arrow-' + (v >= 0 ? "up" : "down") + '-right"></i>' + esc(t); } // diagonal arrow instead of +/-

    function pBalance(st) {
        var idx = curIdx(), pts = window.currentXY || [], p = pts[idx] || {}, bal = p.balance, mom = p.momDelta;
        if (bal == null) return "";
        var goal = window.goalTarget || 0, g = goal > 0 ? Math.max(0, Math.min(100, bal / goal * 100)) : 0;
        var inc = (window.incomeSeries && window.incomeSeries[idx]) ? window.incomeSeries[idx].amount : 0, exp = st.spend;
        var fb = window.__fbCur, debt = fb ? fb.debt : null, cash = fb ? fb.cashflow : null;
        var incNote = "";
        if (!inc) { for (var q = idx - 1; q >= 0; q--) { var sq = window.incomeSeries && window.incomeSeries[q]; if (sq && sq.amount > 0) { inc = sq.amount; incNote = MONTHS[sq.date.getMonth()].slice(0, 3).toLowerCase(); break; } } } // this month's income not entered yet: use the latest month that has one
        if (incNote || cash == null || !isFinite(cash)) cash = inc ? inc - exp - (debt || 0) : null;
        var o = it(bd("c", "white", "wallet2"), "Balance", '<span class="ov-cnt" data-n="' + Math.round(bal) + '">' + full(bal) + '</span> \u20ab', mom != null ? [ar(mom, vnd(Math.abs(mom)) + " MoM"), ud(mom), sc(bal - mom ? Math.abs(mom) / Math.abs(bal - mom) * 100 * 6 : 0, mom < 0)] : null, "hero");
        if (goal) o += it('<span class="ov-b c black ov-ringb"><svg viewBox="0 0 36 36" aria-hidden="true"><circle class="bg" cx="18" cy="18" r="15.9"></circle><circle class="fg" cx="18" cy="18" r="15.9" pathLength="100" style="--v:' + g.toFixed(1) + '"></circle></svg></span>', "Goal", '<span class="ov-cnt" data-n="' + g.toFixed(1) + '" data-d="1" data-suf="%">' + g.toFixed(1) + '%</span>', [esc("of " + vnd(goal)), ""], "title");
        var sv = ""; if (cash != null) sv = it(bd("c", "green", "piggy-bank-fill", "", (function () { try { return A("cat-saving") || ""; } catch (e) { return ""; } })()), "Saved", cnt(cash, 1), inc ? [esc((cash / inc * 100).toFixed(0) + "% kept"), cash / inc >= 0.2 ? "up" : "dn", sc(cash / inc * 100, cash / inc < 0.2)] : null, "title");
        var pinc = (window.incomeSeries && idx > 0 && window.incomeSeries[idx - 1]) ? window.incomeSeries[idx - 1].amount : 0, pm3 = MONTHS[(new Date().getMonth() + 11) % 12].slice(0, 3), chg = null;
        if (!incNote && inc && pinc && Math.abs(inc - pinc) / pinc >= 0.02) { var di = inc - pinc; chg = [ar(di, vnd(Math.abs(di)) + " vs " + pm3), ud(di), sc(Math.abs(di) / pinc * 100 * 2, di < 0)]; } // change between two adjacent months
        var icm = ""; if (inc) icm = it(bd("c", "white", "cash-coin", "", (function () { try { return A("stat-stack-icon") || ""; } catch (e) { return ""; } })()), "Income", vnd(inc), incNote ? [esc("est. from " + incNote), ""] : chg, "title inc");
        var banks = ((fb && fb.debtBanks) || []).filter(function (x) { return x.v > 0; }).map(function (x) { var u = ""; try { u = A("ca-debt-" + x.n) || ""; } catch (e) { } return u; });
        var db = ""; if (debt != null) db = it(stk(banks), "Debt", vnd(debt), inc > 0 ? [esc(Math.round(debt / inc * 100) + "% income"), "pk", sc(debt / inc * 100, true)] : null, "sm");
        if (sv || db) o += rw([sv, db].filter(Boolean), "nw sd");
        if (icm) o += icm;
        return o;
    }
    function pSpend(st, goal) {
        if (!st.any) return "";
        var used = goal > 0 ? st.spend / goal * 100 : 0, over = goal > 0 && st.spend > goal;
        var dlt = st.prev ? (st.spend - st.prev) / st.prev * 100 : null, pm = MONTHS[(new Date().getMonth() + 11) % 12].slice(0, 3);
        var sic = ""; try { sic = A("ca-default-expense") || ""; } catch (e) { }
        var o = it(bd("c", "black", "receipt", "", sic), "Spending", cnt(st.spend, 1), goal ? [esc(used.toFixed(0) + "% budget"), over ? "dn" : "up", sc(used * 0.6, used >= 70)] : null, "title");
        var cmp = dlt != null ? '<span class="ov-vs"><span class="ov-pn ' + (dlt <= 0 ? "up" : "dn") + '">' + (dlt <= 0 ? "-" : "+") + Math.abs(dlt).toFixed(0) + '%</span> vs ' + esc(pm.toLowerCase()) + '</span>' : "";
        o = '<div class="ov-rw sp">' + o + cmp + '</div>';
        var mx3 = st.top[0] ? st.top[0].sum : 1;
        var cat = function (c, n) {
            var cd = c.prev > 0 ? (c.sum - c.prev) / c.prev * 100 : null;
            return xit(bd(n % 2 ? "s" : "c", "white", catIcon(c.name), "", c.icon), vnd(c.sum), cd != null ? [ar(cd, Math.abs(cd).toFixed(0) + "%"), cd <= 0 ? "up" : "dn", sc(cd / 2, cd > 0)] : null, esc(c.name), 1.6 + 1.2 * (c.sum / mx3), 1.5, "cat");
        };
        if (st.top.length) o += rw(st.top.slice(0, 3).map(function (c, n) { return cat(c, n); }), "nw cats3");
        return o;
    }
    function walletCash(noSaving) {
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
            var n = String(x.account || "").toUpperCase(); if (!(x.amount > 0) || n === "SOCIAL" || n === "SALARY" || (noSaving && /SAVING/.test(n))) return;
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
        var first = [it(bd("c", "black", "graph-up-arrow"), "Invested", cnt(total, 1), tp ? [ar(tp, vnd(Math.abs(tp)) + (tc > 0 ? " " + Math.abs(tp / tc * 100).toFixed(1) + "%" : "")), ud(tp), hot(tc > 0 ? tp / tc * 100 : 0)] : null, "title big")];
        if (cash != null) { var hv = holdings().reduce(function (q, x) { return q + (x.v || 0); }, 0), cns = walletCash(true) || 0, all = hv + cns, share = all > 0 ? hv / all * 100 : 0; first.push(xit(bd("c", "yellow", "cash-stack", "", (function () { try { return A("fb-cash") || ""; } catch (e) { return ""; } })()), vnd(cash), null, '<span class="ov-tag">' + esc(share.toFixed(0) + "% invested") + '</span>', 0, 2.1, "big bp")); }
        var o = rw(first, "nw big2");
        var mk = [], gs = window.__gfGet && window.__gfGet();
        function ai(k) { try { return A(k) || ""; } catch (e) { return ""; } } // pictures come from the Assets sheet (market-xauusd / market-usd)
        if (gs && gs.daily && gs.daily.length) {
            var d = gs.daily, last = d[d.length - 1], pv = d.length > 1 ? d[d.length - 2] : null;
            var usd = (last.vcb && last.vcb[2]) || last.usd, sell = last.sjc && last.sjc[1];
            var pUsd = pv ? ((pv.vcb && pv.vcb[2]) || pv.usd) : 0, pSell = pv && pv.sjc ? pv.sjc[1] : 0, pXau = 0; for (var qi = d.length - 2; qi >= 0; qi--) { if (d[qi] && d[qi].xau && Math.abs(d[qi].xau - last.xau) > 1e-9) { pXau = d[qi].xau; break; } }
            var chg = function (cur, prv, f) { var df = cur - prv; return prv && cur && Math.abs(df) > 1e-9 ? [ar(df, f(Math.abs(df))), ud(df)] : null; };
            if (sell) mk.push(xit(bd("s", "white", "gem", "", ai("market-sjc")), (sell / 1e6).toFixed(2) + "tr", chg(sell, pSell, function (x) { return (x / 1e6).toFixed(2) + "tr"; }), "", 0, 1.6, "mkx"));
            if (last.xau) mk.push(xit(bd("c", "white", "brightness-high-fill", "", ai("market-xauusd")).replace("ov-b c white", "ov-b c white ov-flat"), "$" + full(last.xau), chg(last.xau, pXau, function (x) { return "$" + full(x); }), "", 0, 1.6, "mkx"));
            if (usd) mk.push(xit(dual(ai("event-vietnam"), ai("market-usd")), full(usd), chg(usd, pUsd, function (x) { return full(x); }), "", 0, 1.6, "mkx"));
        }
        if (mk.length) o += rw(mk, "rt mk");
        var h = holdings().slice(0, 8).sort(function (a, b) { return b.p - a.p; });
        var mxp = 0; h.forEach(function (x) { mxp = Math.max(mxp, Math.abs(x.p)); });
        if (h.length) o += rw(h.map(function (x, n) { var rt = mxp ? Math.abs(x.p) / mxp : 0; return xit(bd(n % 2 ? "c" : "s", "white", "graph-up", "", x.u), '<span class="ov-pn ' + ud(x.p) + '">' + vnd(x.p, true) + '</span>', x.pc != null ? [ar(x.p, Math.abs(x.pc).toFixed(1) + "%"), ud(x.p), hot(x.pc)] : null, "", 1.8 + 1.2 * rt, 1.0 + 0.55 * rt, "hold"); }), "wr hold");
        return o;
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
            relBadge(diff, diff <= 1 ? "black" : "white", "clock-fill", "Còn") + '</div>';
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
    function placesLine(t) { // 3-7 random spots of the trip (food, cafes, sights); each chip carries the icon of its activity type
        var seen = {}, list = [], catIc = {};
        (t.activities || []).forEach(function (a) { if (a.category && /^https?:/i.test(a.icon || "") && !catIc[a.category]) catIc[a.category] = a.icon; });
        (t.activities || []).forEach(function (a) {
            if (!a.activity || !a.category || /transport|air ticket|flight|hotel|accommodation|bus|taxi|grab|xe /i.test(a.category)) return;
            var k = String(a.activity).toLowerCase().trim(); if (seen[k]) return; seen[k] = 1;
            list.push({ n: String(a.activity).trim(), ic: /^https?:/i.test(a.icon || "") ? a.icon : (catIc[a.category] || "") });
        });
        for (var i = list.length - 1; i > 0; i--) { var r = Math.floor(Math.random() * (i + 1)), x = list[i]; list[i] = list[r]; list[r] = x; }
        var n = Math.min(list.length, 3 + Math.floor(Math.random() * 5));
        if (!n) return "";
        return '<div class="ov-line wrapok ov-places">' + list.slice(0, n).map(function (o) {
            return '<span class="ov-pl">' + (o.ic ? '<img src="' + esc(o.ic) + '" alt="" referrerpolicy="no-referrer">' : '<i class="bi bi-geo-alt-fill"></i>') + esc(o.n) + '</span>';
        }).join("") + '</div>';
    }
    function tripCard() {
        var all = window.__travelTrips ? window.__travelTrips() : [], now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        var up = (all || []).filter(function (t) { return t.end && !t.isCompany && t.end >= t0; }).sort(function (a, b) { return a.start - b.start; });
        if (!up.length) return nextCard(t0);
        var t = up[0], diff = Math.round((t.start - t0) / 864e5), ongoing = diff <= 0;
        var fm = function (d) { return d.getDate() + " " + MONTHS[d.getMonth()].slice(0, 3); };
        var rng = fm(t.start) + (t.end - t.start > 0 ? " - " + fm(t.end) : "");
        var when = ongoing ? "Đang đi" : diff === 1 ? "Ngày mai" : "Còn " + diff + " ngày";
        var body = '<div class="ov-kline"><div class="ov-kick">' + (ongoing ? "Now in" : "Trip to") + '</div>' + relBadge(diff, ongoing ? "red" : "white", "hourglass-split", "Còn", "Đang đi") + '</div><div class="ov-loc" data-fit="1">' + esc(t.name) + '</div>' +
            '<div class="ov-line">' + bd("p", "yellow", "moon-stars-fill", t.nights + (t.nights > 1 ? " nights" : " night")) + bd("p", "white", "calendar-event", rng) + (t.total ? bd("p", "green", "cash-coin", full(t.total) + " \u20ab").replace("ov-b p green", "ov-b p green ov-totb") : "") + '</div>' +
            placesLine(t);
        var pics = []; // pictures of the places to stay (hotel / accommodation rows of the trip), one picked at random
        (t.activities || []).forEach(function (a) { // first photo of every place to stay (links pasted in the Notes of the hotel rows) + the trip's own default picture
            if (!a.category || !/hotel|accommodation|homestay|resort|stay/i.test(a.category)) return;
            var us = (String(a.notes || "").match(/https?:\/\/[^\s"'<>]+/g) || []).filter(function (u) { return /\.(jpe?g|png|webp)(\?|$)/i.test(u) || /bstatic|agoda|tripadvisor|hotelImages|\/images?\//i.test(u); });
            var u0 = us[0] || (/^https?:/i.test(a.coverUrl || "") ? a.coverUrl : ""); if (u0 && pics.indexOf(u0) < 0) pics.push(u0);
        });
        if (/^https?:/i.test(t.cover || "") && pics.indexOf(t.cover) < 0) pics.push(t.cover);
        var cv = pics.length ? pics[Math.floor(Math.random() * pics.length)] : t.cover;
        var st = /^https?:/i.test(cv || "") ? "background-image:linear-gradient(180deg,rgba(0,0,0,.2),rgba(0,0,0,.78)),url(" + JSON.stringify(cv).replace(/"/g, "'") + ")" : "";
        return blk("trip g14", body, st, pics.length > 1 ? ' data-pics="' + esc(JSON.stringify(pics)) + '"' : "");
    }
    function nextCard(t0) { // no trip coming up: show the next holiday / event, background from the holiday / event pictures
        var ev = [], rows = [];
        try { ev = (window.__jpEventsBetween ? window.__jpEventsBetween(90) : []).filter(function (e) { return e.group === "holiday" || e.group === "event" || e.group === "pto" || e.group === "birthday"; }); } catch (e) { }
        try { rows = window.__jpImgRows ? (window.__jpImgRows() || []) : []; } catch (e) { }
        if (!ev.length) return "";
        var n = ev[0], diff = n.diff;
        var pool = ev.filter(function (e) { return /^https?:/i.test(e.img || ""); }).map(function (e) { return e.img; });
        if (!pool.length) rows.forEach(function (r) { if (/holiday|event/i.test(r[1] || "") && /^https?:/i.test(r[2] || "")) pool.push(r[2]); });
        var cv = pool.length ? pool[Math.floor(Math.random() * pool.length)] : "";
        var st = cv ? "background-image:linear-gradient(180deg,rgba(0,0,0,.2),rgba(0,0,0,.78)),url(" + JSON.stringify(cv).replace(/"/g, "'") + ")" : "";
        var dt = new Date(n.y, n.m, n.d), body = '<div class="ov-kline"><div class="ov-kick">Next up</div>' + relBadge(diff, diff <= 1 ? "red" : "white", "hourglass-split", "Còn", "Hôm nay") + '</div><div class="ov-loc" data-fit="1">' + esc(n.name) + '</div>' +
            '<div class="ov-line">' + bd("p", "white", "calendar-event", DOW[dt.getDay()] + " " + n.d + "/" + (n.m + 1)) + (n.sub ? bd("p", "yellow", n.icon || "star-fill", n.sub) : "") + '</div>';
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
        ci = 0;
        var money = [pBalance(st), pSpend(st, goal), pInvestAll()].filter(Boolean);
        if (money.length) money = [blk("g16", '<div class="ov-grid">' + money.map(function (m, k) { return '<div class="ov-g g' + (k + 1) + '">' + m + '</div>'; }).join("") + '</div>')];
        var rs = mineItems(), mini = rs.length > 0 && rs.length <= 2; // few calendar items -> fold them into another card
        var extra = mini ? '<div class="ov-sec">My calendar <em>14 ngày</em></div>' + mineLines(rs, 2) : "";
        var trip = tripCard(), econ = econCard(extra);
        var agenda = [econ, trip, !mini && rs.length ? mineCard(rs) : ""].filter(Boolean);
        if (!money.length) money = [blk("", '<span class="mut">Đang tải dữ liệu...</span>')];
        var top = '<div class="ov-top"><div><div class="ov-date">' + DOW[now.getDay()] + ' \u00b7 ' + now.getDate() + ' ' + MONTHS[now.getMonth()] + '</div><h1>Overview</h1></div>' +
            '<div class="ov-my"><h2 class="ov-gt" data-cur="-1"></h2></div>' +
            '<button class="ov-x" type="button" data-ov="close" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>';
        var groups = [{ title: 'Money &amp; Invest' + bd("s", "pink", "cash-coin"), cards: [big("blue", money)] }];
        if (agenda.length) groups.push({ title: 'Agenda &amp; Economic' + bd("s", "orange", "calendar-week-fill"), cards: [big("dark", agenda)] });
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
            var fs = p.querySelector(".ov-grid") ? 1.7 : 1.2; p.style.setProperty("--fs", fs);
            for (var k = 0; k < 60; k++) {
                var over = p.scrollHeight > p.clientHeight + 1 || Array.prototype.some.call(p.querySelectorAll(".ov-blk"), function (b) { return b.scrollHeight > b.clientHeight + 1; }) || Array.prototype.some.call(p.querySelectorAll(".ov-line:not(.wrapok),.ov-it b,.ov-lb,.ov-ph,.ov-evm b,.ov-evm small"), function (e) { return e.scrollWidth > e.clientWidth + 1; });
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
    var BANDS = [["#1e6bff", "#5b3df5", "#c02b8f", "#ff7a2f"], ["#00a884", "#0984e3", "#6c5ce7", "#e84393"], ["#ff512f", "#dd2476", "#8e2de2", "#4a00e0"], ["#f7971e", "#e8590c", "#c2255c", "#7048e8"], ["#12b886", "#1c7ed6", "#5f3dc4", "#c2255c"], ["#7f00ff", "#e100ff", "#ff4d4d", "#ff922b"], ["#0b7285", "#364fc7", "#9c36b5", "#e03131"], ["#2b8a3e", "#0ca678", "#1971c2", "#6741d9"]], lastBand = -1;
    function randBands(card) { // each time a group appears, its three chained bands get a random colour set
        var pn = card.querySelector(".ov-grid"); if (!pn) return;
        var k = pick(BANDS, lastBand); lastBand = k;
        BANDS[k].forEach(function (c, j) { pn.style.setProperty("--c" + (j + 1), c); });
        var imgs = ["cash", "saving", "stock", "crypto", "forex", "bank"].map(function (k) { try { return A("bg-account-card-" + k) || ""; } catch (e) { return ""; } }).filter(function (u) { return /^https?:/i.test(u); }).sort(function () { return Math.random() - .5; });
        var pickImg = function (pre, n) { var a = []; for (var i = 1; i <= n; i++) { try { var u = A(pre + (i < 10 ? "0" : "") + i) || ""; if (/^https?:/i.test(u)) a.push(u); } catch (e) {} } return a.length ? a[Math.floor(Math.random() * a.length)] : ""; };
        pn.querySelectorAll(".ov-g").forEach(function (g, j) { var u = j === 0 ? pickImg("bg-overview-hero-", 8) : j === 1 ? pickImg("bg-expense-rings-", 8) : j === 2 ? pickImg("bg-portfolio-nav-", 7) : ""; u = u || imgs[j % (imgs.length || 1)]; g.style.setProperty("--bi", u ? 'url("' + u + '")' : "none"); });
        pn.style.setProperty("--ang", (95 + Math.floor(Math.random() * 130)) + "deg");
        [1, 2, 3].forEach(function (j) { pn.style.setProperty("--ad" + j, (6 + Math.random() * 9).toFixed(1) + "s"); pn.style.setProperty("--ar" + j, Math.random() < .5 ? "normal" : "reverse"); });
    }
    function bandOut(card) { // slide mode only: the bands leave the way they did not come
        if (card._bm !== "slide") return;
        var bs = card.querySelectorAll(".ov-g"); if (!bs.length || !bs[0].animate) return;
        for (var i = 0; i < bs.length; i++) { try { var a = bs[i].animate([{ transform: "translateX(0)" }, { transform: "translateX(" + (i === 1 ? 110 : -110) + "%)" }], { duration: 650, easing: "cubic-bezier(.5,0,.8,.4)", fill: "forwards" }); a.id = "bo"; } catch (e) { } }
    }
    function bandFx(card) { // each time a group appears: bands slide in alternately (1,3 from the left / 2 from the right), or each enters with its own random effect
        var bs = card.querySelectorAll(".ov-g"); if (!bs.length || !bs[0].animate) return;
        for (var q = 0; q < bs.length; q++) bs[q].getAnimations().forEach(function (a) { if (a.id === "bo") a.cancel(); });
        if (Math.random() < .45) {
            card._bm = "slide";
            for (var i = 0; i < bs.length; i++) { try { bs[i].animate([{ transform: "translateX(" + (i === 1 ? 110 : -110) + "%)" }, { transform: "translateX(0)" }], { duration: 800, easing: "cubic-bezier(.2,.9,.3,1)", delay: i * 90 }); } catch (e) { } }
            return;
        }
        card._bm = "fx";
        var idx = FX_IN.map(function (_, i) { return i; }).sort(function () { return Math.random() - .5; });
        for (var k = 0; k < bs.length; k++) { var o = FX_IN[idx[k % idx.length]]; try { bs[k].animate(o.k, { duration: o.d + 150, easing: o.e, delay: k * 60 }); } catch (e) { } }
    }
    function party(modal) { // paper confetti or fireworks over the card
        var host = modal.querySelector(".ov-view") || modal; if (!host || host.querySelector(".ov-party")) return;
        var cv = document.createElement("canvas"); cv.className = "ov-party"; var r = host.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = r.width * dpr; cv.height = r.height * dpr; cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:30";
        if (getComputedStyle(host).position === "static") host.style.position = "relative";
        host.appendChild(cv); var c = cv.getContext("2d"), W = cv.width, H = cv.height, P = [], cols = ["#ff5fa2", "#ffd23f", "#3ddc97", "#4cc9f0", "#b388ff", "#ff7a2f", "#ffffff"], fw = Math.random() < .5;
        function rc() { return cols[Math.floor(Math.random() * cols.length)]; }
        if (fw) { for (var b = 0; b < 3; b++) { var bx = W * (.2 + Math.random() * .6), by = H * (.15 + Math.random() * .35), col = rc(), t0 = b * 420; for (var n = 0; n < 46; n++) { var an = Math.PI * 2 * n / 46, sp = (2 + Math.random() * 2.6) * dpr; P.push({ x: bx, y: by, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, g: .05 * dpr, l: 70 + Math.random() * 30, t0: t0, c: col, s: 2.4 * dpr, dot: 1 }); } } }
        else { for (var m = 0; m < 90; m++) { var side = m % 2; P.push({ x: side ? W : 0, y: H * (.55 + Math.random() * .2), vx: (side ? -1 : 1) * (3 + Math.random() * 6) * dpr, vy: -(6 + Math.random() * 8) * dpr, g: .22 * dpr, l: 120 + Math.random() * 40, t0: Math.random() * 200, c: rc(), w: (5 + Math.random() * 6) * dpr, h: (3 + Math.random() * 4) * dpr, rot: Math.random() * 6, vr: (Math.random() - .5) * .4 }); } }
        var st = performance.now();
        (function loop(now) {
            var t = now - st; c.clearRect(0, 0, W, H); var alive = 0;
            P.forEach(function (p) {
                if (t < p.t0) { alive++; return; } p.l--; if (p.l <= 0) return; alive++;
                p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= .985; c.globalAlpha = Math.min(1, p.l / 30); c.fillStyle = p.c;
                if (p.dot) { c.beginPath(); c.arc(p.x, p.y, p.s, 0, 6.3); c.fill(); } else { p.rot += p.vr; c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.rot * 2) + .2)); c.restore(); }
            });
            if (alive && t < 4500) requestAnimationFrame(loop); else cv.remove();
        })(st);
    }
    Row.prototype.activate = function () {
        var card = this.cards()[this.i]; if (!card) return;
        randBands(card);
        bandFx(card);
        if (card.querySelector(".ov-g") && Math.random() < .4) { var md = card.closest("#overview-modal"); if (md) setTimeout(function () { party(md); }, 500); }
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
        bandOut(from);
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
        if (quiet) { randBands(this.cards()[this.i]); setIn(this.cards()[this.i], true); this.mark(); this.schedule(DWELL); return; } // data refresh: show the same card instantly, no replay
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
        var sig = function () { try { return Math.round((window.__liveXau || {}).price || 0) + "/" + (window.__walletAccts || []).length + "/" + JSON.stringify(window.__fbCur || {}) + "/" + ((window.__navHold || {}).total || 0) + "/" + (window.__jpTrips ? window.__jpTrips(400).length : 0) + "/" + (window.__jpEventsBetween ? window.__jpEventsBetween(14).length : 0); } catch (e) { return ""; } };
        var s0 = sig(); clearInterval(sigT);
        sigT = setInterval(function () { if (!modal.classList.contains("open")) return clearInterval(sigT); var s1 = sig(); if (s1 !== s0) { s0 = s1; render(true); } }, 1500);
        if (window.__gfLoad) window.__gfLoad().then(again).catch(function () { });
        if (window.EconData) window.EconData.load().then(again);
    };

    // trip card: slowly cycle through the hotel photos (cross-fade, only swaps once the next picture has loaded)
    setInterval(function () {
        var m = document.getElementById("overview-modal"); if (!m || !m.classList.contains("open")) return;
        m.querySelectorAll(".ov-blk[data-pics]").forEach(function (c) {
            var pics; try { pics = JSON.parse(c.getAttribute("data-pics")); } catch (e) { return; }
            if (!pics || pics.length < 2) return;
            var cur = Number(c.getAttribute("data-pi") || 0), nx = (cur + 1 + Math.floor(Math.random() * (pics.length - 1))) % pics.length, im = new Image();
            im.onload = function () {
                var f = document.createElement("div"); f.className = "ov-bgf"; f.style.backgroundImage = "linear-gradient(180deg,rgba(0,0,0,.2),rgba(0,0,0,.78)),url(" + JSON.stringify(pics[nx]) + ")";
                c.insertBefore(f, c.firstChild); void f.offsetWidth; f.style.opacity = 1;
                setTimeout(function () { c.style.backgroundImage = f.style.backgroundImage; c.setAttribute("data-pi", nx); f.remove(); }, 1000);
            };
            im.src = pics[nx];
        });
    }, 5000);
    // auto-open once per page load on only 3 days a month: the 1st, the 15th and the last day
    (function () {
        var n = new Date(), dd = n.getDate(), last = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
        if (!(dd === 1 || dd === 15 || dd === last)) return;
        var tries = 0, iv = setInterval(function () {
            tries++;
            var ready = window.__walletAccts && window.__walletAccts.length;
            if (!ready && tries < 20) return; // wait up to ~30 s for the wallet data, then open anyway
            clearInterval(iv);
            if (typeof window.openOverviewModal !== "function" || (modal && modal.classList.contains("open"))) return;
            window.openOverviewModal();
            var touched = false; modal.addEventListener("pointerdown", function () { touched = true; }, { once: true });
            setTimeout(function () { if (!touched && modal.classList.contains("open")) close(); }, 14000);
        }, 1500);
    })();
})();
