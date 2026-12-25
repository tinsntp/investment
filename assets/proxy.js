      // ===== Google Sheet access (private Apps Script proxy only) =====
      // Code never holds a public sheet link: every sheet read is "sheet://csv?...&gid=N" and is sent to the proxy with the passcode.
      const SHEET_PROXY_URL = "https://script.google.com/macros/s/AKfycbws9SRK3DrxOa1uGmbNjhiSlUTpthTubVf5c9WXqeWOCf31w31xpueswAiz0NECvu_v/exec";
      const TOKEN_KEY = "sheet-proxy-token";
      (function () {
          const nativeFetch = window.fetch.bind(window), inflight = new Map();
          let tokenPrompt = null;
          const readToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; } };
          const saveToken = t => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch (e) {} };

          // One shared passcode dialog, however many requests are waiting for it.
          function askToken(message) {
              if (tokenPrompt) return tokenPrompt;
              tokenPrompt = new Promise(resolve => {
                  const box = document.createElement("div");
                  box.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.75);display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif";
                  box.innerHTML = '<form style="background:#161b22;color:#e6edf3;padding:22px;border-radius:14px;width:min(320px,86vw);display:flex;flex-direction:column;gap:12px;box-shadow:0 10px 40px rgba(0,0,0,.6)">' +
                      '<div style="font-weight:700;font-size:16px">Unlock dashboard</div>' +
                      '<div style="font-size:12px;color:#8b949e">' + (message || "Enter your passcode to load data.") + '</div>' +
                      '<input type="password" autocomplete="current-password" placeholder="Passcode" style="padding:10px;border-radius:8px;border:1px solid #30363d;background:#0d1117;color:#e6edf3;font-size:14px">' +
                      '<button type="submit" style="padding:10px;border:0;border-radius:8px;background:#6d28d9;color:#fff;font-weight:700;font-size:14px;cursor:pointer">Unlock</button></form>';
                  const mount = () => { document.body.appendChild(box); input.focus(); };
                  const input = box.querySelector("input");
                  document.body ? mount() : document.addEventListener("DOMContentLoaded", mount);
                  box.querySelector("form").addEventListener("submit", e => {
                      e.preventDefault();
                      const t = input.value.trim();
                      if (!t) return;
                      saveToken(t); box.remove(); tokenPrompt = null; resolve(t);
                  });
              });
              return tokenPrompt;
          }

          const csvResponse = text => new Response(text, { status: 200, headers: { "Content-Type": "text/csv" } });
          const TTL = 20000, TIMEOUT = 30000, cache = new Map();   // gid -> { t, text }: tab switches reuse data fetched in the last 20 s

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

          async function callProxy(gid, retried) {
              const token = readToken() || await askToken(retried ? "Wrong passcode, try again." : "");
              const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT);
              try {
                  const text = await (await nativeFetch(SHEET_PROXY_URL + "?gid=" + gid + "&token=" + encodeURIComponent(token), { signal: ctl.signal })).text();
                  if (text === "forbidden") { saveToken(""); if (!retried) return callProxy(gid, true); throw new Error("wrong passcode"); }
                  if (text === "not allowed" || text === "tab not found") throw new Error(text + " (gid " + gid + ")");
                  return text;
              } catch (e) {
                  throw e.name === "AbortError" ? new Error("timeout (gid " + gid + ")") : e;
              } finally { clearTimeout(timer); }
          }

          function loadSheet(gid) {
              const hit = cache.get(gid);
              if (hit && Date.now() - hit.t < TTL) return Promise.resolve(hit.text);
              if (inflight.has(gid)) return inflight.get(gid);
              pending++; showStatus();
              const p = callProxy(gid).then(text => { cache.set(gid, { t: Date.now(), text }); return text; })
                  .catch(e => { failed.push(e.message); throw e; })
                  .finally(() => { pending--; inflight.delete(gid); showStatus(); });
              inflight.set(gid, p);
              return p;
          }

          document.addEventListener("DOMContentLoaded", showStatus);
          // Start the startup tabs now (page head) so the network overlaps with parsing the big app script.
          ["311369594","1608160084","1324702331","1134096431","1737926422","1815442176","236507518","271989628","488369714","523826078","841568857","567554335","1492221762"]
              .forEach(g => loadSheet(g).catch(() => {}));

          window.sheetToken = readToken;   // for script-tag (JSONP) calls
          window.fetch = function (input, init) {
              const url = typeof input === "string" ? input : input && input.url;
              // Write endpoints (other Apps Script web apps): send the passcode as ?token= so they can reject strangers.
              if (url && url.startsWith("https://script.google.com/macros/") && !url.startsWith(SHEET_PROXY_URL) && !/[?&]token=/.test(url) && readToken())
                  return nativeFetch(url + (url.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(readToken()), init);
              if (!url || !url.startsWith("sheet://")) return nativeFetch(input, init);
              const gid = (url.match(/[?&]gid=(\d+)/) || [])[1];
              if (!gid) return Promise.reject(new Error("sheet url without gid"));
              return loadSheet(gid).then(csvResponse);
          };
      })();
