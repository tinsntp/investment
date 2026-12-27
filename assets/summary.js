/* Overview / Summary popup (button next to Expense calendar in Recent).
   Bento tiles: month spending, balance + goal, investments, gold & FX, watchlist movers, what is coming up.
   Reads existing app globals only; no network calls of its own except asking the gold module to refresh. */
(function () {
    "use strict";
    var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    var TRANSFER = { "bank transfer": 1, "withdraw": 1, "e-wallet": 1, "": 1 };
    var sel = null; // {y, m}
    var modal = null;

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
    function isTransfer(it) { return !!TRANSFER[String(it.title || "").trim().toLowerCase()]; }

    function monthItems(y, m) {
        var all = window.allParsedItems || [], out = [];
        for (var i = 0; i < all.length; i++) {
            var d = pdate(all[i].date);
            if (d && d.getFullYear() === y && d.getMonth() === m) out.push({ d: d, it: all[i], amt: Number(all[i].amount) || 0 });
        }
        return out;
    }
    function spendStats(y, m) {
        var rows = monthItems(y, m), spend = 0, n = 0, cats = {}, days = {}, big = null, transfers = 0, dowSum = [0, 0, 0, 0, 0, 0, 0];
        rows.forEach(function (r) {
            if (r.amt >= 0) return;
            if (isTransfer(r.it)) { transfers += -r.amt; return; }
            var a = -r.amt;
            spend += a; n++;
            var t = r.it.title || "Other";
            cats[t] = cats[t] || { sum: 0, n: 0 }; cats[t].sum += a; cats[t].n++;
            days[r.d.getDate()] = (days[r.d.getDate()] || 0) + a;
            dowSum[r.d.getDay()] += a;
            if (!big || a > big.a) big = { a: a, it: r.it, d: r.d };
        });
        var now = new Date(), isCur = now.getFullYear() === y && now.getMonth() === m;
        var dim = new Date(y, m + 1, 0).getDate(), elapsed = isCur ? now.getDate() : dim;
        var noSpend = 0; for (var d = 1; d <= elapsed; d++) if (!days[d]) noSpend++;
        var top = Object.keys(cats).map(function (k) { return { name: k, sum: cats[k].sum, n: cats[k].n }; }).sort(function (a, b) { return b.sum - a.sum; });
        var bd = 0, bi = -1; dowSum.forEach(function (v, i) { if (v > bd) { bd = v; bi = i; } });
        return { spend: spend, n: n, top: top, big: big, transfers: transfers, elapsed: elapsed, dim: dim, isCur: isCur, noSpend: noSpend, perDay: elapsed ? spend / elapsed : 0, busiest: bi < 0 ? "" : DOW[bi], proj: elapsed ? spend / elapsed * dim : 0, any: rows.length > 0 };
    }
    function seriesAt(arr, y, m) {
        if (!arr) return null;
        for (var i = 0; i < arr.length; i++) { var d = new Date(arr[i].date); if (d.getFullYear() === y && d.getMonth() === m) return arr[i]; }
        return null;
    }
    function curIdx() { try { if (typeof getCurrentMonthIndex === "function") return getCurrentMonthIndex(); } catch (e) { } return 0; }
    function catIcon(name) {
        var n = String(name).toLowerCase();
        var map = [["groc", "basket2-fill"], ["rest", "cup-hot-fill"], ["coffee", "cup-straw"], ["travel", "airplane-fill"], ["cat", "emoji-smile-fill"], ["health", "heart-pulse-fill"], ["shop", "bag-fill"], ["sub", "arrow-repeat"], ["electric", "lightning-charge-fill"], ["water", "droplet-fill"], ["rent", "house-fill"], ["cinema", "film"], ["mommy", "person-heart"], ["brother", "people-fill"], ["plant", "flower1"]];
        for (var i = 0; i < map.length; i++) if (n.indexOf(map[i][0]) >= 0) return map[i][1];
        return "tag-fill";
    }

    /* ---------- cards: headline text with inline icon badges (like the reference image) ---------- */
    var PAL = { green: "#12a13a", blue: "#0a5cff", black: "#111", gray: "#e9e9e9", pink: "#ffb3d1", brown: "#a88660", orange: "#ff6a00", yellow: "#ffd400", red: "#ff3b3b", white: "#fff" };
    var DARK_TXT = { gray: 1, pink: 1, yellow: 1, white: 1 };
    // shape: c = circle, s = squircle, p = pill (pill carries text)
    function bd(shape, color, icon, text) {
        return '<span class="ov-b ' + shape + ' ' + color + '"><i class="bi bi-' + icon + '"></i>' + (text != null && text !== "" ? '<em>' + esc(text) + '</em>' : "") + '</span>';
    }
    function dots(cols) { return '<div class="ov-dots2">' + cols.map(function (c) { return '<i style="background:' + PAL[c] + (c === "white" ? ";box-shadow:inset 0 0 0 1px #ddd" : "") + '"></i>'; }).join("") + '</div>'; }
    function card(cols, title, titleBadge, body, tone) {
        cols = cols.map(function (c) { return PAL[c] === ({ blue: PAL.blue, pink: PAL.pink, yellow: PAL.yellow, green: PAL.green, black: PAL.black, orange: PAL.orange }[tone]) ? "white" : c; });
        return '<section class="ov-card t-' + (tone || "white") + '">' + dots(cols) + '<h3>' + title + (titleBadge || "") + '</h3><div class="ov-txt">' + body + '</div></section>';
    }
    function sgn(n) { return n >= 0 ? "up-right" : "down-right"; }

    function cBalance() {
        var idx = curIdx(), pts = window.currentXY || [], p = pts[idx] || {}, bal = p.balance, mom = p.momDelta;
        if (bal == null) return "";
        var goal = window.goalTarget || 0, g = goal > 0 ? Math.max(0, Math.min(100, bal / goal * 100)) : 0;
        var de = seriesAt(window.debtSeries, new Date().getFullYear(), new Date().getMonth()), debt = de ? Math.abs(de.total || 0) : 0;
        var body = '<b class="ov-cnt" data-n="' + Math.round(bal) + '">' + full(bal) + '</b>₫' +
            (mom != null ? ' ' + bd("p", mom >= 0 ? "green" : "pink", "arrow-" + sgn(mom), vnd(mom, true)) + ' <span class="mut">vs last month</span>' : "") +
            (debt ? '<br>Debt ' + bd("s", "black", "credit-card-2-front-fill") + ' <b>' + vnd(debt) + '</b>' : "") +
            (goal ? ' &nbsp;Goal ' + bd("c", "yellow", "bullseye") + ' <b>' + g.toFixed(1) + '%</b> <span class="mut">of ' + vnd(goal) + '</span>' : "");
        var bar = goal ? '<div class="ov-bar"><i style="width:' + g.toFixed(1) + '%"></i></div>' : "";
        return card(["blue", "black", "green", "gray", "white"], "Balance", bd("c", "blue", "wallet2-fill".replace("-fill", "")), body + bar, "blue");
    }
    function cSpend(st, prev, goal, y, m) {
        if (!st.any) return card(["pink", "black", "gray"], "Spending", bd("c", "pink", "receipt"), '<span class="mut">No transactions in ' + MONTHS[m] + ' ' + y + '</span>', "pink");
        var used = goal > 0 ? st.spend / goal * 100 : 0, over = goal > 0 && st.spend > goal;
        var dlt = prev && prev.spend ? (st.spend - prev.spend) / prev.spend * 100 : null;
        var body = 'Spent ' + bd("c", "pink", "receipt") + ' <b>' + vnd(st.spend) + '</b>' +
            (goal ? ' ' + bd("p", over ? "red" : "green", over ? "exclamation-triangle-fill" : "check2-circle", used.toFixed(0) + "% of budget") : "") +
            (dlt != null ? ' ' + bd("p", dlt <= 0 ? "green" : "orange", "arrow-" + (dlt <= 0 ? "down" : "up") + "-right", pct(dlt, 0) + " vs " + MONTHS[(m + 11) % 12].slice(0, 3)) : "") +
            '<br><b>' + st.n + '</b> purchases ' + bd("s", "black", "bag-fill") +
            ' &nbsp;<b>' + vnd(st.perDay) + '</b>/day ' + bd("c", "yellow", "calendar-day-fill") +
            ' &nbsp;<b>' + st.noSpend + '</b> no-spend days ' + bd("c", "gray", "moon-stars-fill") +
            (st.isCur ? '<br>On pace for ' + bd("s", "orange", "speedometer2") + ' <b>' + vnd(st.proj) + '</b>' : "") +
            (st.busiest ? ' &nbsp;Priciest day ' + bd("p", "gray", "calendar-week", st.busiest) : "");
        return card(["pink", "black", "orange", "gray", "white"], "Spending", bd("s", "pink", "credit-card-fill"), body, "pink");
    }
    function cTop(st) {
        if (!st.top.length) return "";
        var cols = ["brown", "yellow", "blue", "pink"], shapes = ["s", "c", "s", "c"];
        var body = st.top.slice(0, 4).map(function (c, i) {
            return '<div class="ov-line">' + bd(shapes[i], cols[i], catIcon(c.name)) + ' <span class="ov-nm">' + esc(c.name) + '</span> <b>' + vnd(c.sum) + '</b> ' + bd("p", "gray", "hash", c.n + "x") + '</div>';
        }).join("");
        if (st.big) body += '<div class="ov-line">Biggest ' + bd("c", "orange", "lightning-charge-fill") + ' <b>' + vnd(st.big.a) + '</b> <span class="mut">' + esc((st.big.it.title || "")) + ' · ' + st.big.d.getDate() + '/' + (st.big.d.getMonth() + 1) + '</span></div>';
        return card(["brown", "yellow", "blue", "pink", "gray"], "Top spends", bd("c", "yellow", "bar-chart-fill"), body, "yellow");
    }
    function cIncome(st, y, m) {
        var inc = seriesAt(window.incomeSeries, y, m), a = inc ? inc.amount : 0;
        if (!a) return "";
        var saved = a - st.spend, rate = a ? saved / a * 100 : 0;
        var body = 'Income ' + bd("c", "green", "piggy-bank-fill") + ' <b>' + vnd(a) + '</b><br>Kept ' + bd("s", saved >= 0 ? "green" : "pink", "safe2-fill") + ' <b>' + vnd(saved) + '</b> ' + bd("p", rate >= 30 ? "green" : "yellow", "percent", rate.toFixed(0) + "% saved");
        return card(["green", "white", "gray"], "Income", bd("s", "green", "cash-stack"), body, "green");
    }
    function cInvest() {
        var b = window.navCategoryBalances, total = window.navFullTotalValue;
        if (!b || !total) return "";
        var pn = window.navCategoryPnls || {};
        var order = [["STOCK", "Stock", "graph-up-arrow", "yellow", "s"], ["CRYPTO", "Crypto", "currency-bitcoin", "orange", "c"], ["FOREX", "Forex", "currency-exchange", "blue", "s"], ["SAVING", "Saving", "bank2", "green", "c"]];
        var body = 'Invested ' + bd("c", "blue", "pie-chart-fill") + ' <b>' + vnd(total) + '</b>' + order.map(function (o) {
            var v = b[o[0]] || 0; if (!v) return "";
            var pl = pn[o[0]], badge = pl ? ' ' + bd("p", pl >= 0 ? "green" : "pink", "arrow-" + sgn(pl), vnd(pl, true)) : "";
            return '<div class="ov-line">' + bd(o[4], o[3], o[2]) + ' <span class="ov-nm">' + o[1] + '</span> <b>' + vnd(v) + '</b>' + badge + '</div>';
        }).join("");
        return card(["blue", "yellow", "orange", "green", "gray"], "Investing", bd("c", "orange", "graph-up-arrow"), body, "white");
    }
    function cMarket() {
        var parts = [], s = window.__gfGet && window.__gfGet();
        if (s && s.daily && s.daily.length) {
            var d = s.daily, last = d[d.length - 1], prev = d.length > 1 ? d[d.length - 2] : null, sell = last.sjc[1], chg = prev && prev.sjc[1] ? sell - prev.sjc[1] : 0, usd = (last.vcb && last.vcb[2]) || last.usd;
            parts.push('<div class="ov-line" id="ov-gold">SJC gold ' + bd("c", "brown", "gem") + ' <b>' + (sell ? (sell / 1e6).toFixed(2) + 'tr' : "-") + '</b>' + (chg ? ' ' + bd("p", chg > 0 ? "green" : "pink", "arrow-" + sgn(chg), vnd(chg, true)) : "") + '</div>');
            parts.push('<div class="ov-line">USD ' + bd("s", "green", "currency-dollar") + ' <b>' + (usd ? full(usd) : "-") + '</b>' + (last.xau ? ' &nbsp;XAU ' + bd("c", "yellow", "brightness-high-fill") + ' <b>$' + full(last.xau) + '</b>' : "") + '</div>');
        } else parts.push('<div class="ov-line" id="ov-gold">SJC gold ' + bd("c", "brown", "gem") + ' <span class="mut">loading...</span></div>');
        var items = window.__wlItems, idx = window.__wlIndex;
        function sp(x) { return (x.isPositive ? 1 : x.isZero ? 0 : -1) * (x.absPct != null ? x.absPct : Math.abs(x.pctVal || 0)); }
        if (idx) parts.push('<div class="ov-line">VN-Index ' + bd("c", "black", "graph-up") + ' ' + bd("p", sp(idx) >= 0 ? "green" : "pink", "arrow-" + sgn(sp(idx)), pct(sp(idx), 2)) + '</div>');
        if (items && items.length) {
            var sg = items.map(function (x) { return { s: x.symbol, p: sp(x) }; }).sort(function (a, b) { return b.p - a.p; });
            var up = sg[0], dn = sg[sg.length - 1];
            parts.push('<div class="ov-line">Best ' + bd("s", "green", "trophy-fill") + ' <b>' + esc(up.s) + '</b> ' + bd("p", up.p >= 0 ? "green" : "pink", "arrow-" + sgn(up.p), pct(up.p, 2)) + '</div>');
            parts.push('<div class="ov-line">Worst ' + bd("s", "pink", "emoji-frown-fill") + ' <b>' + esc(dn.s) + '</b> ' + bd("p", dn.p >= 0 ? "green" : "pink", "arrow-" + sgn(dn.p), pct(dn.p, 2)) + '</div>');
        }
        return card(["brown", "yellow", "black", "green", "gray"], "Markets", bd("s", "brown", "globe2"), parts.join(""), "black");
    }
    function cSoon() {
        var ev = (window.__jpEventsBetween ? window.__jpEventsBetween(14) : []);
        var rank = { subscription: 0, dividend: 1, economic: 2, pto: 3, holiday: 4, birthday: 5, event: 6 };
        ev.sort(function (a, b) { return a.diff - b.diff || (rank[a.group] || 9) - (rank[b.group] || 9); });
        if (!ev.length) return card(["orange", "gray"], "Coming up", bd("c", "orange", "calendar-event-fill"), '<span class="mut">Nothing in the next 14 days</span>');
        var ico = { subscription: ["blue", "arrow-repeat", "s"], dividend: ["green", "cash-coin", "c"], economic: ["orange", "percent", "s"], pto: ["brown", "airplane-fill", "c"], holiday: ["yellow", "flag-fill", "s"], birthday: ["pink", "gift-fill", "c"], event: ["black", "star-fill", "s"] };
        var body = ev.slice(0, 7).map(function (e) {
            var i = ico[e.group] || ico.event, when = e.diff === 0 ? "Today" : e.diff === 1 ? "Tomorrow" : e.d + "/" + (e.m + 1);
            return '<div class="ov-line">' + bd(i[2], i[0], i[1]) + ' <span class="ov-nm">' + esc(e.name) + '</span>' + (e.sub ? ' <span class="mut sm">' + esc(e.sub) + '</span>' : "") + ' ' + bd("p", e.diff <= 1 ? "orange" : "gray", "clock-fill", when) + '</div>';
        }).join("") + (ev.length > 7 ? '<div class="ov-line mut">+' + (ev.length - 7) + ' more in the calendar</div>' : "");
        return card(["orange", "blue", "green", "yellow", "pink", "gray"], "Coming up", bd("c", "orange", "calendar-event-fill"), body, "orange");
    }

    function build() {
        var now = new Date();
        if (!sel) sel = { y: now.getFullYear(), m: now.getMonth() };
        var st = spendStats(sel.y, sel.m), pm = new Date(sel.y, sel.m - 1, 1), prev = spendStats(pm.getFullYear(), pm.getMonth());
        var goal = window.monthlyExpenseGoal || 0;
        var isCur = sel.y === now.getFullYear() && sel.m === now.getMonth();
        var head = '<div class="ov-head"><div class="ov-month"><button type="button" class="ov-nav" data-ov="prev" aria-label="Previous month"><i class="bi bi-chevron-left"></i></button><span>' + MONTHS[sel.m] + ' ' + sel.y + '</span><button type="button" class="ov-nav" data-ov="next" aria-label="Next month" ' + (isCur ? "disabled" : "") + '><i class="bi bi-chevron-right"></i></button></div>' +
            '<button class="ov-x" type="button" data-ov="close" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>';
        return head + '<div class="ov-cards">' + [cBalance(), cSpend(st, prev, isCur ? goal : 0, sel.y, sel.m), st.any ? cTop(st) : "", st.any ? cIncome(st, sel.y, sel.m) : "", cInvest(), cMarket(), cSoon()].join("") + '</div>';
    }
    function render(keepScroll) {
        var box = modal.querySelector(".ov-sheet"), top = box.scrollTop;
        box.innerHTML = build();
        if (keepScroll) { box.scrollTop = top; box.classList.add("ov-still"); } else box.classList.remove("ov-still");
        var tiles = box.querySelectorAll(".ov-card");
        for (var i = 0; i < tiles.length; i++) tiles[i].style.animationDelay = (i * 70) + "ms";
        if (!keepScroll) countUp(box);
    }
    function countUp(root) {
        var els = root.querySelectorAll(".ov-cnt");
        els.forEach(function (el) {
            var to = +el.getAttribute("data-n"), t0 = null;
            function step(t) { if (t0 == null) t0 = t; var k = Math.min(1, (t - t0) / 900), e = 1 - Math.pow(1 - k, 3); el.textContent = full(to * e); if (k < 1) requestAnimationFrame(step); else el.textContent = full(to); }
            requestAnimationFrame(step);
        });
    }
    function close() { if (!modal) return; modal.classList.remove("open"); document.removeEventListener("keydown", onKey); setTimeout(function () { if (modal && !modal.classList.contains("open")) modal.style.display = "none"; }, 220); }
    function onKey(e) { if (e.key === "Escape") close(); }

    window.openOverviewModal = function () {
        if (!modal) {
            modal = document.createElement("div");
            modal.id = "overview-modal";
            modal.innerHTML = '<div class="ov-sheet"></div>';
            document.body.appendChild(modal);
            modal.addEventListener("click", function (e) {
                if (e.target === modal) return close();
                var b = e.target.closest("[data-ov]"); if (!b || b.disabled) return;
                var a = b.getAttribute("data-ov");
                if (a === "close") close();
                else if (a === "prev" || a === "next") { var d = new Date(sel.y, sel.m + (a === "next" ? 1 : -1), 1); sel = { y: d.getFullYear(), m: d.getMonth() }; render(true); }
            });
        }
        sel = null;
        modal.style.display = "flex";
        render(false);
        void modal.offsetWidth;
        modal.classList.add("open");
        document.addEventListener("keydown", onKey);
        if (window.__gfLoad) window.__gfLoad().then(function () { if (modal.classList.contains("open") && document.getElementById("ov-gold")) render(true); }).catch(function () { });
    };
})();
