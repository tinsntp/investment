      // ===== Google Sheet access (private Apps Script proxy only) =====
      // Code never holds a public sheet link: every sheet read is "sheet://csv?...&gid=N" and is sent to the proxy with the passcode.
      const SHEET_PROXY_URL = "https://script.google.com/macros/s/AKfycbws9SRK3DrxOa1uGmbNjhiSlUTpthTubVf5c9WXqeWOCf31w31xpueswAiz0NECvu_v/exec";
      const TOKEN_KEY = "sheet-proxy-token";
      (function () {
          const nativeFetch = window.fetch.bind(window), inflight = new Map();
          let tokenPrompt = null;
          const readToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; } };
          const saveToken = t => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch (e) {} };

          // One shared passcode form. On first load it sits under the logo of the loading screen
          // (the form is replaced by the spinner once the passcode is accepted); later it falls back to a small dialog.
          function askToken(message) {
              if (tokenPrompt) return tokenPrompt;
              tokenPrompt = new Promise(resolve => {
                  const form = document.createElement("form");
                  const inputCss = "padding:11px 14px;border-radius:999px;border:1px solid #30363d;background:#0d1117;color:#e6edf3;font-size:15px;text-align:center;width:min(240px,64vw);outline:none";
                  form.innerHTML = '<div class="pc-msg" style="font-size:12px;min-height:16px;color:' + (message ? "#f87171" : "#8b949e") + '">' + (message || "Enter passcode") + '</div>' +
                      '<input type="password" autocomplete="current-password" placeholder="Passcode" style="' + inputCss + '">';
                  const mount = () => {
                      const overlay = document.getElementById("loader-overlay");
                      const inLoader = overlay && !overlay.classList.contains("fade-out");
                      form.style.cssText = inLoader
                          ? "position:absolute;left:50%;top:calc(50% + 130px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px;z-index:3"
                          : "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:8px;z-index:2147483647;padding:22px;border-radius:16px;background:#161b22;box-shadow:0 10px 40px rgba(0,0,0,.6)";
                      (inLoader ? overlay : document.body).appendChild(form);
                      form.querySelector("input").focus();
                  };
                  form.addEventListener("submit", e => {
                      e.preventDefault();
                      const t = form.querySelector("input").value.trim();
                      if (!t) return;
                      saveToken(t); form.remove(); tokenPrompt = null; resolve(t);
                  });
                  document.body ? mount() : document.addEventListener("DOMContentLoaded", mount);
              });
              return tokenPrompt;
          }

          const csvResponse = text => new Response(text, { status: 200, headers: { "Content-Type": "text/csv" } });
          const TTL = 20000, TIMEOUT = 30000, cache = new Map(); let freshUntil = 0;   // gid -> { t, text }: tab switches reuse data fetched in the last 20 s

          // Small status chip so a slow or failing load is visible instead of an endless spinner.
          let pending = 0, failed = [], chip = null;
          function showStatus() {
              if (!document.body) return;
              if (!failed.length) { if (chip) { chip.remove(); chip = null; } return; }
              if (!chip) {
                  chip = document.createElement("div");
                  chip.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483000;padding:8px 12px;border-radius:10px;background:#161b22;color:#e6edf3;font:12px system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.5);text-align:center";
                  chip.onclick = () => { if (failed.length) location.reload(); };
                  document.body.appendChild(chip);
              }
              chip.textContent = "Could not load " + failed.length + " tab(s): " + failed[0] + " - tap to reload";
              chip.style.background = "#7f1d1d";
          }

          async function callProxy(gid, retried, fresh) {
              const token = readToken() || await askToken(retried ? "Wrong passcode, try again" : "");
              const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT);
              try {
                  const text = await (await nativeFetch(SHEET_PROXY_URL + "?gid=" + gid + "&token=" + encodeURIComponent(token) + ((fresh || Date.now() < freshUntil) ? "&fresh=1" : ""), { signal: ctl.signal })).text();
                  if (text === "forbidden") { saveToken(""); if (!retried) return callProxy(gid, true, fresh); throw new Error("wrong passcode"); }
                  if (text === "not allowed" || text === "tab not found") throw new Error(text + " (gid " + gid + ")");
                  return text;
              } catch (e) {
                  throw e.name === "AbortError" ? new Error("timeout (gid " + gid + ")") : e;
              } finally { clearTimeout(timer); }
          }

          const OPTIONAL_GIDS = new Set(["135405255"]);   // TravelConfig: app falls back to the old Travel columns while the proxy does not allow it yet
          function loadSheet(gid, fresh) {
              const hit = fresh ? null : cache.get(gid);
              if (hit && Date.now() - hit.t < TTL) return Promise.resolve(hit.text);
              if (!fresh && inflight.has(gid)) return inflight.get(gid);
              pending++; showStatus();
              const p = callProxy(gid, false, fresh).then(text => { cache.set(gid, { t: Date.now(), text }); return text; })
                  .catch(e => { if (!OPTIONAL_GIDS.has(String(gid))) failed.push(e.message); throw e; })
                  .finally(() => { pending--; inflight.delete(gid); showStatus(); });
              inflight.set(gid, p);
              return p;
          }

          // ===== Assets (icons / images): urls live in the "Assets" tab (key | url | type | note), never in this code =====
          // Last good map is cached in localStorage, so normal visits start instantly; the tab is re-read in the
          // background and any change shows up on the next load (pull to refresh).
          const ASSETS_GID = "1373230751", ASSET_CACHE = "asset-map-v1";
          let assetMap = {};
          try { assetMap = JSON.parse(localStorage.getItem(ASSET_CACHE) || "{}") || {}; } catch (e) {}
          const hadCache = Object.keys(assetMap).length > 0;
          window.A = key => assetMap[key] || "";
          function parseCsv(text) {
              const rows = []; let row = [], cur = "", q = false;
              for (let i = 0; i < text.length; i++) {
                  const c = text[i];
                  if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
                  else if (c === '"') q = true;
                  else if (c === ",") { row.push(cur); cur = ""; }
                  else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
                  else cur += c;
              }
              if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
              return rows;
          }
          function applyAssets() {
              const root = document.documentElement;
              for (const k in assetMap) root.style.setProperty("--a-" + k, 'url("' + assetMap[k] + '")');
              document.querySelectorAll("[data-asset]").forEach(el => {
                  const u = assetMap[el.getAttribute("data-asset")];
                  if (u) el.setAttribute(el.tagName === "LINK" ? "href" : "src", u);
              });
          }
          const fetchAssets = loadSheet(ASSETS_GID).then(text => {
              const map = {};
              parseCsv(text).slice(1).forEach(r => { if (r[0] && r[1]) map[r[0].trim()] = r[1].trim(); });
              if (Object.keys(map).length) { try { localStorage.setItem(ASSET_CACHE, JSON.stringify(map)); } catch (e) {} }
              return map;
          });
          // app.js is injected only after the map is known (cache = immediately; first visit = wait up to 8 s)
          window.__assetsReady = (hadCache ? Promise.resolve() : Promise.race([
              fetchAssets.then(m => { assetMap = m; }).catch(() => {}),
              new Promise(r => setTimeout(r, 8000))
          ])).then(() => {
              applyAssets();
              if (hadCache) fetchAssets.then(m => { if (JSON.stringify(m) !== JSON.stringify(assetMap)) { assetMap = m; applyAssets(); } }).catch(() => {});
          });
          document.addEventListener("DOMContentLoaded", () => { applyAssets(); });
          // Scripts/markup added later (modals, cards) pick data-asset up too.
          new MutationObserver(ms => { if (ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.hasAttribute && n.hasAttribute("data-asset") || n.querySelector && n.querySelector("[data-asset]"))))) applyAssets(); })
              .observe(document.documentElement, { childList: true, subtree: true });

          document.addEventListener("DOMContentLoaded", showStatus);
          // Start the startup tabs now (page head) so the network overlaps with parsing the big app script.
          ["311369594","1608160084","1324702331","1134096431","1737926422","1815442176","236507518","271989628","488369714","523826078","841568857","567554335","1492221762"]
              .forEach(g => loadSheet(g).catch(() => {}));

          window.sheetToken = readToken;   // for script-tag (JSONP) calls
          window.fetch = function (input, init) {
              const url = typeof input === "string" ? input : input && input.url;
              // Write endpoints (other Apps Script web apps): send the passcode as ?token= so they can reject strangers.
              if (url && url.startsWith("https://script.google.com/macros/") && !url.startsWith(SHEET_PROXY_URL) && !/[?&]token=/.test(url) && readToken())
                  {
                  // a write: drop every cached sheet now and again once the write finished, so the next read is never stale
                  // the proxy also keeps a 30 s server-side cache: reads right after a write must bypass it (fresh=1) or the old row comes back
                  cache.clear(); freshUntil = Date.now() + 60000;
                  return nativeFetch(url + (url.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(readToken()), init).then(r => { cache.clear(); freshUntil = Date.now() + 30000; return r; }, e => { cache.clear(); throw e; });
              }
              if (!url || !url.startsWith("sheet://")) return nativeFetch(input, init);
              const gid = (url.match(/[?&]gid=(\d+)/) || [])[1];
              if (!gid) return Promise.reject(new Error("sheet url without gid"));
              const wantFresh = /[?&]fresh=1/.test(url);
              if (wantFresh) cache.delete(gid);
              return loadSheet(gid, wantFresh).then(csvResponse);
          };
      })();
