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

    /* ---------- tiles ---------- */
    function tHero() {
        var idx = curIdx(), pts = window.currentXY || [], p = pts[idx] || {}, bal = p.balance, mom = p.momDelta;
        if (bal == null) return "";
        var goal = window.goalTarget || 0, g = goal > 0 ? Math.max(0, Math.min(100, bal / goal * 100)) : 0;
        var dseries = window.debtSeries || [], now = new Date(), debt = 0;
        var de = seriesAt(dseries, now.getFullYear(), now.getMonth()); if (de) debt = de.total || 0;
        return '<div class="ov-tile ov-blue ov-w4 ov-hero">' +
            '<div class="ov-k"><i class="bi bi-wallet2"></i> Balance</div>' +
            '<div class="ov-big">' + full(bal) + '<small> ₫</small></div>' +
            '<div class="ov-row">' +
            (mom != null ? '<span class="ov-pill ' + (mom >= 0 ? "up" : "dn") + '"><i class="bi bi-arrow-' + (mom >= 0 ? "up" : "down") + '-right"></i> ' + vnd(mom, true) + ' vs last month</span>' : "") +
            (debt ? '<span class="ov-pill dim"><i class="bi bi-credit-card-2-front-fill"></i> Debt ' + vnd(Math.abs(debt)) + '</span>' : "") +
            '</div>' +
            (goal ? '<div class="ov-goal"><div class="ov-goal-bar"><i style="width:' + g.toFixed(1) + '%"></i></div><div class="ov-goal-t"><span>Goal</span><b>' + g.toFixed(1) + '%</b><span>of ' + vnd(goal) + '</span></div></div>' : "") +
            '</div>';
    }
    function tSpend(st, prev, goal) {
        var used = goal > 0 ? st.spend / goal * 100 : 0, over = goal > 0 && st.spend > goal;
        var dlt = prev && prev.spend ? (st.spend - prev.spend) / prev.spend * 100 : null;
        return '<div class="ov-tile ov-black ov-w2 ov-tall">' +
            '<div class="ov-ico ov-ico-pink"><i class="bi bi-receipt"></i></div>' +
            '<div class="ov-k">Spent</div>' +
            '<div class="ov-big sm">' + vnd(st.spend) + '</div>' +
            (goal ? '<div class="ov-meter ' + (over ? "over" : "") + '"><i style="width:' + Math.min(100, used).toFixed(1) + '%"></i></div><div class="ov-sub">' + used.toFixed(0) + '% of ' + vnd(goal) + ' budget</div>' : "") +
            (dlt != null ? '<div class="ov-sub">' + (dlt <= 0 ? '<b class="g">' : '<b class="r">') + pct(dlt, 0) + '</b> vs ' + MONTHS[(sel.m + 11) % 12].slice(0, 3) + '</div>' : "") +
            (st.isCur ? '<div class="ov-sub">Pace <b>' + vnd(st.proj) + '</b> by month end</div>' : "") +
            '</div>';
    }
    function tIncome(st, y, m) {
        var inc = seriesAt(window.incomeSeries, y, m), a = inc ? inc.amount : 0;
        if (!a) return '';
        var saved = a - st.spend, rate = a ? saved / a * 100 : 0;
        return '<div class="ov-tile ov-green ov-w2 ov-tall">' +
            '<div class="ov-ico ov-ico-white"><i class="bi bi-piggy-bank-fill"></i></div>' +
            '<div class="ov-k">Income</div>' +
            '<div class="ov-big sm">' + vnd(a) + '</div>' +
            '<div class="ov-sub">Kept <b>' + vnd(saved) + '</b></div>' +
            '<div class="ov-sub">Savings rate <b>' + rate.toFixed(0) + '%</b></div>' +
            '</div>';
    }
    function tCats(st) {
        if (!st.top.length) return "";
        var max = st.top[0].sum, rows = st.top.slice(0, 4).map(function (c) {
            return '<div class="ov-cat"><span class="ov-cat-i"><i class="bi bi-' + catIcon(c.name) + '"></i></span><div class="ov-cat-m"><div class="ov-cat-t"><b>' + esc(c.name) + '</b><span>' + vnd(c.sum) + '</span></div><div class="ov-cat-b"><i style="width:' + (c.sum / max * 100).toFixed(0) + '%"></i></div></div></div>';
        }).join("");
        return '<div class="ov-tile ov-yellow ov-w4"><div class="ov-k"><i class="bi bi-bar-chart-fill"></i> Top categories</div>' + rows + '</div>';
    }
    function tBig(st) {
        if (!st.big) return "";
        var it = st.big.it;
        return '<div class="ov-tile ov-pink ov-w2"><div class="ov-k"><i class="bi bi-lightning-charge-fill"></i> Biggest spend</div><div class="ov-big sm">' + vnd(st.big.a) + '</div><div class="ov-sub">' + esc(it.title || "") + '</div><div class="ov-sub dim">' + esc((it.detail || "").slice(0, 34)) + ' · ' + st.big.d.getDate() + '/' + (st.big.d.getMonth() + 1) + '</div></div>';
    }
    function tStats(st) {
        if (!st.any) return "";
        return '<div class="ov-tile ov-gray ov-w2"><div class="ov-k"><i class="bi bi-activity"></i> Highlights</div>' +
            '<div class="ov-stats">' +
            '<div><b>' + st.n + '</b><span>purchases</span></div>' +
            '<div><b>' + vnd(st.perDay) + '</b><span>per day</span></div>' +
            '<div><b>' + st.noSpend + '</b><span>no-spend days</span></div>' +
            '<div><b>' + (st.busiest || "-") + '</b><span>priciest day</span></div>' +
            '</div></div>';
    }
    function tInvest() {
        var b = window.navCategoryBalances, total = window.navFullTotalValue;
        if (!b || !total) return "";
        var pn = window.navCategoryPnls || {}, order = [["STOCK", "Stock", "graph-up-arrow", "#ffd400"], ["CRYPTO", "Crypto", "currency-bitcoin", "#ff6a00"], ["FOREX", "Forex", "currency-exchange", "#0a5cff"], ["SAVING", "Saving", "bank2", "#16a34a"]];
        var sum = order.reduce(function (s, o) { return s + (b[o[0]] || 0); }, 0) || 1;
        var bar = order.map(function (o) { var v = b[o[0]] || 0; return v ? '<i style="width:' + (v / sum * 100).toFixed(1) + '%;background:' + o[3] + '"></i>' : ""; }).join("");
        var rows = order.map(function (o) {
            var v = b[o[0]] || 0; if (!v) return "";
            var pl = pn[o[0]]; var pls = pl != null && pl !== 0 ? '<em class="' + (pl >= 0 ? "g" : "r") + '">' + vnd(pl, true) + '</em>' : "";
            return '<div class="ov-inv"><span class="ov-dot" style="background:' + o[3] + '"></span><i class="bi bi-' + o[2] + '"></i><b>' + o[1] + '</b><span>' + vnd(v) + '</span>' + pls + '</div>';
        }).join("");
        return '<div class="ov-tile ov-white ov-w4"><div class="ov-k"><i class="bi bi-pie-chart-fill"></i> Investments</div><div class="ov-big sm dark">' + vnd(total) + '</div><div class="ov-stack">' + bar + '</div>' + rows + '</div>';
    }
    function tGold() {
        var s = window.__gfGet && window.__gfGet();
        if (!s || !s.daily || !s.daily.length) return '<div class="ov-tile ov-brown ov-w2" id="ov-gold"><div class="ov-k"><i class="bi bi-gem"></i> Gold & USD</div><div class="ov-sub">Loading prices...</div></div>';
        var d = s.daily, last = d[d.length - 1], prev = d.length > 1 ? d[d.length - 2] : null;
        var sell = last.sjc[1], chg = prev && prev.sjc[1] ? sell - prev.sjc[1] : 0;
        var usd = (last.vcb && last.vcb[2]) || last.usd;
        return '<div class="ov-tile ov-brown ov-w2" id="ov-gold"><div class="ov-k"><i class="bi bi-gem"></i> SJC gold</div><div class="ov-big sm">' + (sell ? (sell / 1e6).toFixed(2) + 'tr' : "-") + '</div>' +
            (chg ? '<div class="ov-sub"><b class="' + (chg > 0 ? "g2" : "r2") + '">' + (chg > 0 ? "+" : "-") + vnd(Math.abs(chg)) + '</b> vs yesterday</div>' : "") +
            '<div class="ov-sub">USD <b>' + (usd ? full(usd) : "-") + '</b>' + (last.xau ? ' · XAU <b>$' + full(last.xau) + '</b>' : "") + '</div></div>';
    }
    function tWatch() {
        var items = window.__wlItems; if (!items || !items.length) return "";
        var sg = items.map(function (x) { return { s: x.symbol, p: (x.isPositive ? 1 : x.isZero ? 0 : -1) * (x.absPct != null ? x.absPct : Math.abs(x.pctVal || 0)) }; });
        sg.sort(function (a, b) { return b.p - a.p; });
        var up = sg[0], dn = sg[sg.length - 1], idx = window.__wlIndex;
        function chip(x, c) { return '<div class="ov-mv"><b>' + esc(x.s) + '</b><span class="' + c + '">' + pct(x.p, 2) + '</span></div>'; }
        return '<div class="ov-tile ov-gray ov-w2"><div class="ov-k"><i class="bi bi-eye-fill"></i> Watchlist</div>' +
            (idx ? '<div class="ov-mv idx"><b>VN-Index</b><span class="' + (idx.isPositive ? "g" : idx.isZero ? "" : "r") + '">' + pct((idx.isPositive ? 1 : idx.isZero ? 0 : -1) * (idx.absPct != null ? idx.absPct : Math.abs(idx.pctVal || 0)), 2) + '</span></div>' : "") +
            chip(up, up.p >= 0 ? "g" : "r") + chip(dn, dn.p >= 0 ? "g" : "r") + '</div>';
    }
    function tSoon() {
        var ev = (window.__jpEventsBetween ? window.__jpEventsBetween(14) : []);
        var rank = { subscription: 0, dividend: 1, economic: 2, pto: 3, holiday: 4, birthday: 5, event: 6 };
        ev.sort(function (a, b) { return a.diff - b.diff || (rank[a.group] || 9) - (rank[b.group] || 9); });
        if (!ev.length) return '<div class="ov-tile ov-white ov-w4"><div class="ov-k"><i class="bi bi-calendar-event-fill"></i> Coming up</div><div class="ov-sub dark">Nothing in the next 14 days</div></div>';
        var ico = { subscription: "arrow-repeat", dividend: "cash-coin", economic: "percent", pto: "airplane", holiday: "flag-fill", birthday: "gift-fill", event: "star-fill" };
        var col = { subscription: "#0a5cff", dividend: "#16a34a", economic: "#ff6a00", pto: "#a88660", holiday: "#ffd400", birthday: "#ff9ec7", event: "#111" };
        var rows = ev.slice(0, 7).map(function (e) {
            var when = e.diff === 0 ? "Today" : e.diff === 1 ? "Tomorrow" : e.d + "/" + (e.m + 1);
            return '<div class="ov-ev"><span class="ov-ev-i" style="background:' + (col[e.group] || "#111") + '"><i class="bi bi-' + (ico[e.group] || "dot") + '"></i></span><div class="ov-ev-m"><b>' + esc(e.name) + '</b><span>' + esc(e.sub) + '</span></div><em class="' + (e.diff <= 1 ? "hot" : "") + '">' + when + '</em></div>';
        }).join("");
        return '<div class="ov-tile ov-white ov-w4"><div class="ov-k"><i class="bi bi-calendar-event-fill"></i> Coming up · 14 days</div>' + rows + (ev.length > 7 ? '<div class="ov-sub dark">+' + (ev.length - 7) + ' more in the calendar</div>' : "") + '</div>';
    }

    function build() {
        var now = new Date();
        if (!sel) sel = { y: now.getFullYear(), m: now.getMonth() };
        var st = spendStats(sel.y, sel.m), pm = new Date(sel.y, sel.m - 1, 1), prev = spendStats(pm.getFullYear(), pm.getMonth());
        var goal = window.monthlyExpenseGoal || 0;
        var isCur = sel.y === now.getFullYear() && sel.m === now.getMonth();
        var head = '<div class="ov-head"><div class="ov-dots"><i style="background:#16a34a"></i><i style="background:#0a5cff"></i><i style="background:#111"></i><i style="background:#ffd400"></i><i style="background:#ff6a00"></i><i style="background:#ff9ec7"></i><i style="background:#a88660"></i></div>' +
            '<button class="ov-x" type="button" data-ov="close" aria-label="Close"><i class="bi bi-x-lg"></i></button></div>' +
            '<div class="ov-title">Overview</div>' +
            '<div class="ov-month"><button type="button" class="ov-nav" data-ov="prev" aria-label="Previous month"><i class="bi bi-chevron-left"></i></button><span>' + MONTHS[sel.m] + ' ' + sel.y + '</span><button type="button" class="ov-nav" data-ov="next" aria-label="Next month" ' + (isCur ? "disabled" : "") + '><i class="bi bi-chevron-right"></i></button></div>';
        var tiles = [tHero(), st.any ? tSpend(st, prev, isCur ? goal : 0) : "", st.any ? tIncome(st, sel.y, sel.m) : "", tCats(st), tBig(st), tStats(st), tInvest(), tGold(), tWatch(), tSoon()].join("");
        if (!st.any) tiles = tHero() + '<div class="ov-tile ov-gray ov-w4"><div class="ov-sub dark">No transactions in ' + MONTHS[sel.m] + ' ' + sel.y + '</div></div>' + tInvest() + tGold() + tWatch() + tSoon();
        return head + '<div class="ov-grid">' + tiles + '</div>';
    }
    function render(keepScroll) {
        var box = modal.querySelector(".ov-sheet"), top = box.scrollTop;
        box.innerHTML = build();
        if (keepScroll) { box.scrollTop = top; box.classList.add("ov-still"); } else box.classList.remove("ov-still");
        var tiles = box.querySelectorAll(".ov-tile");
        for (var i = 0; i < tiles.length; i++) tiles[i].style.animationDelay = (i * 45) + "ms";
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
        if (window.__gfLoad) window.__gfLoad().then(function () { var el = document.getElementById("ov-gold"); if (el && modal.classList.contains("open")) { var t = document.createElement("div"); t.innerHTML = tGold(); var n = t.firstChild; n.style.animation = "none"; n.style.opacity = 1; el.replaceWith(n); } }).catch(function () { });
    };
})();
