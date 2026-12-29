/* Holiday effects: a light full-screen canvas overlay shown on holidays.
 *
 * Effect choice, in order:
 *   1. the "Effect" column of the Holiday tab (any column whose header starts with "effect"; default: 9th column)
 *      values: snow, confetti, fireworks, hearts, petals, lanterns, leaves, stars, none  (several allowed: "snow,stars")
 *   2. otherwise a keyword in the holiday name (see RULES below - add your own there)
 *   3. otherwise confetti for Holiday / Public Holiday / Birthday rows (PTO and Economic rows never trigger an effect)
 * Preview any effect without waiting for a holiday:  index.html?fx=snow   (or ?fx=fireworks,hearts)
 * Respects "reduce motion"; pauses while the tab is hidden; pointer events pass through.
 */
(function () {
    var RULES = [ // [keyword regex (matched against the holiday name), effect list]
        [/christmas|xmas|noel|gi[aá]ng sinh|winter/i, "snow"],
        [/lunar new year|t[eế]t|nguy[eê]n [dđ][aá]n|spring festival|chinese new year/i, "petals,lanterns"],
        [/new year|countdown|n[aă]m m[oớ]i|nye/i, "fireworks"],
        [/independence|national day|qu[oố]c kh[aá]nh|reunification|th[oố]ng nh[aấ]t|liberation|gi[aả]i ph[oó]ng|4th of july|republic day/i, "fireworks,stars"],
        [/valentine|love|t[iì]nh y[eê]u/i, "hearts"],
        [/women|mother|ph[uụ] n[uữ]|20\/10|8\/3|m[eẹ]\b/i, "petals,hearts"],
        [/mid.?autumn|trung thu|halloween|h[uù]ng|gi[oỗ] t[oổ]/i, "lanterns"],
        [/thanksgiving|autumn|fall\b|harvest/i, "leaves"],
        [/birthday|sinh nh[aậ]t|anniversary/i, "confetti"],
        [/labou?r|may day|children|thi[eế]u nhi/i, "confetti"]
    ];
    var ELIGIBLE = /^(holiday|public holiday|birthday|event)$/i;
    var KNOWN = ["snow", "confetti", "fireworks", "hearts", "petals", "lanterns", "leaves", "stars"];

    var canvas, ctx, raf = 0, W = 0, H = 0, dpr = 1, parts = [], bursts = [], active = "", last = 0, acc = 0, nextBurst = 0;
    var rnd = function (a, b) { return a + Math.random() * (b - a); };
    var pick = function (arr) { return arr[(Math.random() * arr.length) | 0]; };

    function pickEffects(list) {
        var params = new URLSearchParams(location.search).get("fx");
        var raw = params || "";
        if (!raw) {
            for (var i = 0; i < list.length && !raw; i++) {
                var it = list[i]; if (!it) continue;
                if (it.effect) raw = it.effect;
            }
        }
        if (!raw) {
            for (var j = 0; j < list.length && !raw; j++) {
                var h = list[j]; if (!h || !ELIGIBLE.test(String(h.type || "").trim())) continue;
                for (var r = 0; r < RULES.length; r++) if (RULES[r][0].test(h.name || "")) { raw = RULES[r][1]; break; }
                if (!raw) raw = "confetti";
            }
        }
        var out = String(raw).toLowerCase().split(/[\s,;|+]+/).filter(function (e) { return KNOWN.indexOf(e) !== -1; });
        return out.filter(function (e, i) { return out.indexOf(e) === i; });
    }

    function resize() {
        if (!canvas) return;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = window.innerWidth; H = window.innerHeight;
        canvas.width = W * dpr; canvas.height = H * dpr;
        canvas.style.width = W + "px"; canvas.style.height = H + "px";
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // ---- particle factories (each returns {u(dt), d(ctx)}; u returns false when it should be recycled) ----
    var COLORS = {
        confetti: ["#f87171", "#fbbf24", "#34d399", "#60a5fa", "#c084fc", "#f472b6"],
        petals: ["#fbcfe8", "#f9a8d4", "#fde68a", "#fca5a5"],
        leaves: ["#f97316", "#b45309", "#d97706", "#a16207"],
        hearts: ["#fb7185", "#f43f5e", "#f9a8d4", "#e11d48"]
    };
    function make(kind, initial) {
        var x = rnd(0, W), y = initial ? rnd(-H, H) : rnd(-40, -10), p = { kind: kind, x: x, y: y, t: rnd(0, 6.28), rot: rnd(0, 6.28) };
        if (kind === "snow") { p.r = rnd(1.2, 3.8); p.vy = rnd(25, 65); p.sw = rnd(8, 26); p.c = "rgba(255,255,255," + rnd(.55, .95).toFixed(2) + ")"; }
        else if (kind === "confetti") { p.w = rnd(5, 9); p.h = rnd(3, 6); p.vy = rnd(60, 130); p.sw = rnd(10, 30); p.vr = rnd(-5, 5); p.c = pick(COLORS.confetti); }
        else if (kind === "petals") { p.r = rnd(4, 7); p.vy = rnd(30, 60); p.sw = rnd(20, 45); p.vr = rnd(-2, 2); p.c = pick(COLORS.petals); }
        else if (kind === "leaves") { p.r = rnd(5, 9); p.vy = rnd(35, 75); p.sw = rnd(25, 55); p.vr = rnd(-3, 3); p.c = pick(COLORS.leaves); }
        else if (kind === "hearts") { p.y = initial ? rnd(0, H) : H + 20; p.r = rnd(6, 13); p.vy = -rnd(30, 70); p.sw = rnd(10, 25); p.c = pick(COLORS.hearts); p.a = rnd(.5, .9); }
        else if (kind === "lanterns") { p.y = initial ? rnd(0, H) : H + 40; p.r = rnd(10, 18); p.vy = -rnd(14, 34); p.sw = rnd(8, 18); p.c = pick(["#f97316", "#ef4444", "#f59e0b"]); }
        else if (kind === "stars") { p.y = rnd(0, H); p.r = rnd(1, 2.6); p.vy = 0; p.sw = 0; p.tw = rnd(1, 3); p.c = "#fde68a"; }
        return p;
    }
    var COUNT = { snow: 70, confetti: 55, petals: 32, leaves: 24, hearts: 22, lanterns: 9, stars: 38 };

    function stepPart(p, dt) {
        p.t += dt;
        if (p.kind === "stars") return true;
        p.y += p.vy * dt; p.x += Math.sin(p.t * 1.3) * p.sw * dt; p.rot += (p.vr || 0) * dt;
        if (p.vy > 0 && p.y > H + 20) return false;
        if (p.vy < 0 && p.y < -50) return false;
        return true;
    }
    function drawHeart(c, x, y, s) {
        c.beginPath(); c.moveTo(x, y + s * .35);
        c.bezierCurveTo(x - s, y - s * .3, x - s * .5, y - s, x, y - s * .45);
        c.bezierCurveTo(x + s * .5, y - s, x + s, y - s * .3, x, y + s * .35); c.fill();
    }
    function drawPart(p) {
        var c = ctx;
        if (p.kind === "snow") { c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill(); }
        else if (p.kind === "confetti") { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.c; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.t * 3)) + 1); c.restore(); }
        else if (p.kind === "petals" || p.kind === "leaves") { c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.c; c.globalAlpha = .9; c.beginPath(); c.ellipse(0, 0, p.r, p.r * (p.kind === "leaves" ? .55 : .6), 0, 0, 6.283); c.fill(); c.restore(); }
        else if (p.kind === "hearts") { c.globalAlpha = p.a; c.fillStyle = p.c; drawHeart(c, p.x, p.y, p.r); c.globalAlpha = 1; }
        else if (p.kind === "lanterns") {
            var g = c.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.r * 2.6);
            g.addColorStop(0, "rgba(255,200,90,.55)"); g.addColorStop(1, "rgba(255,120,30,0)");
            c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.r * 2.6, 0, 6.283); c.fill();
            c.fillStyle = p.c; c.globalAlpha = .92; c.beginPath(); c.ellipse(p.x, p.y, p.r * .8, p.r, 0, 0, 6.283); c.fill(); c.globalAlpha = 1;
            c.fillStyle = "#fde68a"; c.fillRect(p.x - p.r * .25, p.y + p.r * .9, p.r * .5, p.r * .35);
        }
        else if (p.kind === "stars") { c.globalAlpha = .25 + .75 * Math.abs(Math.sin(p.t * p.tw)); c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 6.283); c.fill(); c.globalAlpha = 1; }
    }

    function burst() {
        var x = rnd(W * .15, W * .85), y = rnd(H * .12, H * .5), hue = rnd(0, 360), n = 46, sp = rnd(90, 170);
        for (var i = 0; i < n; i++) {
            var a = i / n * 6.283 + rnd(-.05, .05), v = sp * rnd(.55, 1);
            bursts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rnd(1, 1.7), c: "hsl(" + ((hue + rnd(-25, 25)) | 0) + ",95%,62%)" });
        }
    }

    function frame(ts) {
        raf = requestAnimationFrame(frame);
        if (document.hidden) { last = 0; return; }
        if (!last) last = ts;
        var dt = Math.min((ts - last) / 1000, .1); last = ts; acc += dt;
        if (acc < 1 / 32) return;            // ~30 fps is plenty and cheap
        dt = acc; acc = 0;
        ctx.clearRect(0, 0, W, H);
        for (var i = 0; i < parts.length; i++) {
            var p = parts[i];
            if (!stepPart(p, dt)) parts[i] = make(p.kind, false);
            drawPart(parts[i]);
        }
        if (active.indexOf("fireworks") !== -1) {
            nextBurst -= dt; if (nextBurst <= 0) { burst(); nextBurst = rnd(.7, 1.9); }
            for (var b = bursts.length - 1; b >= 0; b--) {
                var q = bursts[b]; q.life += dt;
                if (q.life > q.max) { bursts.splice(b, 1); continue; }
                q.vy += 70 * dt; q.vx *= .985; q.x += q.vx * dt; q.y += q.vy * dt;
                ctx.globalAlpha = 1 - q.life / q.max; ctx.fillStyle = q.c;
                ctx.beginPath(); ctx.arc(q.x, q.y, 2, 0, 6.283); ctx.fill();
            }
            ctx.globalAlpha = 1;
        }
    }

    function stop() {
        if (raf) cancelAnimationFrame(raf); raf = 0; parts = []; bursts = []; active = "";
        if (canvas) { canvas.remove(); canvas = null; ctx = null; }
        window.removeEventListener("resize", resize);
    }
    function start(effects) {
        canvas = document.createElement("canvas");
        canvas.id = "holiday-fx";
        canvas.setAttribute("aria-hidden", "true");
        canvas.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:5000";
        document.body.appendChild(canvas);
        ctx = canvas.getContext("2d"); resize();
        window.addEventListener("resize", resize);
        effects.forEach(function (e) {
            if (e === "fireworks") return;
            var n = Math.round((COUNT[e] || 30) * Math.min(1, (W * H) / (390 * 844)) / effects.length * (effects.length > 1 ? 1.4 : 1));
            for (var i = 0; i < Math.max(8, n); i++) parts.push(make(e, true));
        });
        raf = requestAnimationFrame(frame);
    }

    // Called by the holiday calendar every time today's holidays are (re)computed. todayList: [{name, type, effect}]
    // Only the Effect column of the Holiday tab decides (format "name - level, name - level"); no keyword / default fallback.
    // The effect plays once (a few seconds) through window.playHolidayEffects from app.js instead of running all day.
    var lastKey = null;
    window.HolidayFX = {
        set: function (todayList) {
            stop();
            var pv = new URLSearchParams(location.search).get("fx");
            var list = pv ? [{ effect: pv }] : (todayList || []);
            var key = list.map(function (x) { return x && x.effect || ""; }).join("|");
            if (key === lastKey) return;
            lastKey = key;
            if (!key.replace(/\|/g, "").trim()) return;
            var go = function () { if (typeof window.playHolidayEffects === "function") window.playHolidayEffects(list); };
            setTimeout(go, 600);
        },
        stop: stop,
        effects: pickEffects
    };
})();
