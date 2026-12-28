/* Transaction search: find expenses by name (detail), category or amount. Data = the full detail sheet (cachedTxData, loaded once). */
(function () {
    "use strict";
    var modal = null, input, list, info, tx = null, loading = null, timer = null;

    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\u0111/g, "d"); }
    function pdate(s) { var m = String(s || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? new Date(+m[3], +m[1] - 1, +m[2]) : null; } // sheet dates are mm/dd/yyyy
    function fmtDate(d) { return d ? ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2) + "/" + d.getFullYear() : ""; }
    function vnd(n) { return Math.round(n).toLocaleString("en-US"); }
    // "50k", "1.5tr", "1,500,000" -> number (null when the token is not an amount)
    function amt(t) {
        var m = String(t).toLowerCase().replace(/,/g, "").match(/^(\d+(?:\.\d+)?)(k|tr|m)?$/);
        if (!m) return null;
        var v = parseFloat(m[1]), u = m[2];
        return u === "k" ? v * 1e3 : (u === "tr" || u === "m") ? v * 1e6 : v;
    }

    function load() {
        if (tx) return Promise.resolve(tx);
        if (typeof cachedTxData !== "undefined" && cachedTxData && cachedTxData.length) { tx = prep(cachedTxData); return Promise.resolve(tx); }
        if (loading) return loading;
        loading = fetch(DETAIL_SHEET_URL).then(function (r) { return r.text(); }).then(function (text) {
            var lines = text.split(/\r?\n/), out = [];
            for (var i = 1; i < lines.length; i++) if (lines[i].trim()) {
                var c = parseCsvRow(lines[i]);
                if (c.length >= 9) out.push({ date: c[2], subCat: c[4], detail: c[6], cleanDetail: c[6] || "", amount: parseNum(c[5]), iconUrl: c[8] });
            }
            if (typeof cachedTxData === "undefined" || !cachedTxData) cachedTxData = out;
            tx = prep(out); return tx;
        });
        return loading;
    }
    function prep(a) {
        return a.map(function (x) {
            var d = pdate(x.date), det = x.detail || "";
            return { d: d, t: d ? d.getTime() : 0, cat: x.subCat || "", det: det, amt: Math.abs(+x.amount || 0), icon: x.iconUrl || "", key: norm(det + " " + (x.subCat || "")) };
        }).sort(function (a, b) { return b.t - a.t; });
    }

    function run() {
        var q = input.value.trim();
        if (!tx) { info.textContent = "Đang tải giao dịch..."; list.innerHTML = ""; return; }
        if (!q) { info.textContent = tx.length + " giao dịch - gõ tên, category hoặc số tiền (vd: grab, coffee, 50k, 1.5tr)"; list.innerHTML = ""; return; }
        var toks = q.split(/\s+/).filter(Boolean).map(function (t) { var a = amt(t); return { w: norm(t), a: a, raw: t.replace(/[^\d]/g, "") }; });
        var res = tx.filter(function (x) {
            return toks.every(function (t) {
                if (x.key.indexOf(t.w) >= 0) return true;
                if (t.a != null) { // amount: exact value, or typed digits are the start of the amount ("150" matches 150,000)
                    if (Math.abs(x.amt - t.a) < 1) return true;
                    if (t.raw.length >= 3 && String(Math.round(x.amt)).indexOf(t.raw) === 0) return true;
                }
                return false;
            });
        });
        var sum = res.reduce(function (s, x) { return s + x.amt; }, 0), shown = res.slice(0, 120);
        info.innerHTML = '<b>' + res.length + '</b> giao dịch \u00b7 tổng <b>' + vnd(sum) + '</b> \u20ab' + (res.length > shown.length ? ' \u00b7 hiện ' + shown.length + ' mới nhất' : "");
        list.innerHTML = shown.map(function (x) {
            return '<div class="txs-row"><span class="txs-ic">' + (/^https?:/i.test(x.icon) ? '<img src="' + esc(x.icon) + '" alt="" loading="lazy">' : '<i class="bi bi-receipt"></i>') + '</span>' +
                '<span class="txs-m"><b>' + esc(x.det || x.cat) + '</b><small>' + esc(x.cat) + ' \u00b7 ' + fmtDate(x.d) + '</small></span><span class="txs-a">' + vnd(x.amt) + '</span></div>';
        }).join("") || '<div class="txs-empty">Không tìm thấy giao dịch nào</div>';
    }

    function close() { if (!modal) return; modal.classList.remove("open"); document.removeEventListener("keydown", onKey); setTimeout(function () { if (!modal.classList.contains("open")) modal.style.display = "none"; }, 200); }
    function onKey(e) { if (e.key === "Escape") close(); }

    window.openTxSearch = function () {
        if (!modal) {
            modal = document.createElement("div"); modal.id = "txs-modal";
            modal.innerHTML = '<div class="txs-sheet"><div class="txs-top"><div class="txs-box"><i class="bi bi-search"></i><input type="text" inputmode="search" autocomplete="off" placeholder="Tìm theo tên, category hoặc số tiền" aria-label="Search transactions"><button type="button" class="txs-clr" aria-label="Clear"><i class="bi bi-x-circle-fill"></i></button></div><button type="button" class="txs-x" aria-label="Close"><i class="bi bi-x-lg"></i></button></div><div class="txs-info"></div><div class="txs-list"></div></div>';
            document.body.appendChild(modal);
            input = modal.querySelector("input"); list = modal.querySelector(".txs-list"); info = modal.querySelector(".txs-info");
            input.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(run, 120); });
            modal.querySelector(".txs-clr").addEventListener("click", function () { input.value = ""; run(); input.focus(); });
            modal.querySelector(".txs-x").addEventListener("click", close);
            modal.addEventListener("click", function (e) { if (e.target === modal) close(); });
        }
        modal.style.display = "flex"; void modal.offsetWidth; modal.classList.add("open");
        document.addEventListener("keydown", onKey);
        run(); load().then(run).catch(function () { info.textContent = "Không tải được dữ liệu giao dịch"; });
        setTimeout(function () { input.focus(); }, 120);
    };
})();
