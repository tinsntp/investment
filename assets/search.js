/* Recent transactions search: the icon next to Overview expands to the left into a search bar; typing filters the Recent list in place (name, category or amount). */
(function () {
    "use strict";
    var wrap, input, cnt, orig = null, mine = null, timer = null, isOpen = false;

    function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\u0111/g, "d"); }
    function amt(t) { // "50k", "1.5tr", "1,500,000" -> number, null when the token is not an amount
        var m = String(t).toLowerCase().replace(/,/g, "").match(/^(\d+(?:\.\d+)?)(k|tr|m)?$/);
        if (!m) return null;
        var v = parseFloat(m[1]), u = m[2];
        return u === "k" ? v * 1e3 : (u === "tr" || u === "m") ? v * 1e6 : v;
    }
    function show(items) {
        var list = document.getElementById("tx-list"); if (!list || typeof renderNextChunk !== "function") return;
        mine = items; window.allParsedItems = items; window.loadedCount = 0; window.lastRenderedGroup = null;
        list.innerHTML = ""; list.scrollTop = 0; renderNextChunk();
    }
    function source() { // the full list; if the app reloaded it meanwhile, take the fresh one
        if (!orig || (window.allParsedItems !== mine && window.allParsedItems !== orig)) orig = window.allParsedItems;
        return orig;
    }
    function run() {
        var q = input.value.trim(), src = source();
        if (!q) { cnt.textContent = ""; show(src); return; }
        var toks = q.split(/\s+/).filter(Boolean).map(function (t) { return { w: norm(t), a: amt(t), raw: t.replace(/[^\d]/g, "") }; });
        var res = src.filter(function (x) {
            var key = norm((x.detail || x.rawDetail || "") + " " + (x.title || "")), v = Math.abs(parseFloat(x.amount) || 0);
            return toks.every(function (t) {
                if (key.indexOf(t.w) >= 0) return true;
                if (t.a != null) {
                    if (Math.abs(v - t.a) < 1) return true;
                    if (t.raw.length >= 3 && String(Math.round(v)).indexOf(t.raw) === 0) return true; // "150" matches 150,000
                }
                return false;
            });
        });
        cnt.textContent = res.length;
        show(res);
    }
    function setOpen(on) {
        isOpen = on; wrap.classList.toggle("open", on);
        if (on) { source(); setTimeout(function () { input.focus(); }, 60); }
        else { input.value = ""; cnt.textContent = ""; if (orig) { show(orig); } orig = null; mine = null; }
    }
    window.openTxSearch = function () {
        if (!wrap) {
            wrap = document.getElementById("tx-search-wrap"); input = wrap.querySelector("input"); cnt = wrap.querySelector(".txs-n");
            input.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(run, 150); });
            input.addEventListener("keydown", function (e) { if (e.key === "Escape") setOpen(false); });
        }
        setOpen(!isOpen);
        if (isOpen) { // bring the search bar + list to the top of the screen once the bar has expanded
            setTimeout(function () { var r = wrap.getBoundingClientRect(); window.scrollTo({ top: Math.max(0, window.pageYOffset + r.top - 70), behavior: "smooth" }); }, 320);
        }
    };
})();
