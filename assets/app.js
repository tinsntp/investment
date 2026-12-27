      // ===== Shared constants & helpers =====
      const APP_VERSION = "v1.51";
      // Forex-account symbols traded in lots with a single market quote; everything else is treated like a share.
      const FOREX_LOT_SYMBOLS = ["XAUUSD", "BTCUSD"];
      
      const ACCOUNT_TYPE_ICONS = {
          Stock: A("cat-stock"),
          Saving: A("cat-saving"),
          Crypto: A("cat-crypto"),
          Forex: A("cat-forex")
      };
      function iconForAccountType(type) {
          const key = Object.keys(ACCOUNT_TYPE_ICONS).find(k => k.toLowerCase() === String(type || "").toLowerCase());
          return key ? ACCOUNT_TYPE_ICONS[key] : "";
      }
      // End date of a saving deposit: start + term (months) or explicit exit date.
      function getSavingEndDate(r) {
          const start = parseDate(r.entryDate), term = parseInt(r.volume, 10);
          if (start && term > 0) return new Date(start.getFullYear(), start.getMonth() + term, start.getDate());
          return r.exitDate ? parseDate(r.exitDate) : null;
      }
      // A group is "active" when flagged on-going, or (saving) still has an unmatured deposit.
      function isGroupOngoing(g) {
          if ((g.status || "").toLowerCase().includes("on-going")) return true;
          if ((g.accountType || "").toLowerCase() !== "saving") return false;
          return (g.records || []).some(r => { const e = getSavingEndDate(r); return !e || e.getTime() >= Date.now(); });
      }
      // Market price: MAIN record, else group header, else latest record that has one.
      function getLivePrice(group, mainRec) {
          const direct = parseFloat(mainRec && mainRec.livePrice) || parseFloat(group.livePrice) || 0;
          if (direct > 0) return direct;
          const recs = group.records || [];
          for (let i = recs.length - 1; i >= 0; i--) { const v = parseFloat(recs[i].livePrice); if (v > 0) return v; }
          return 0;
      }
      ["app-version", "app-version-menu"].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = id === "app-version" ? APP_VERSION : "Version " + APP_VERSION; });

      var currentTab = 0;var numTabs = 7;var caDataLoaded = false;
      //  0 Expense 1 Overview 2 Portfolio 3 BTC
      var DEFAULT_TAB_ORDER = [3,0,1,2];
      var DEFAULT_ACTIVE_TAB = 0;
      var LS_TAB_ORDER_KEY = 'finance-tab-order';
      var LS_ACTIVE_TAB_KEY = 'finance-active-tab';

      let sheetData = [];
      let headers = [];
      let iconURLs = []; // Row 1 URLs
      var myChart = null;
      let currentRange = 'Year';
      let selectedColIdx = 2;
      
      function loadTabOrder(){try{var raw=localStorage.getItem(LS_TAB_ORDER_KEY);if(raw){var order=JSON.parse(raw),expectedCount="undefined"!=typeof numTabs?numTabs:DEFAULT_TAB_ORDER.length;if(Array.isArray(order)&&order.length===expectedCount)return order}}catch(e){console.warn("Could not load tab order:",e)}return DEFAULT_TAB_ORDER.slice()}
      function saveTabOrder(order){try{localStorage.setItem(LS_TAB_ORDER_KEY,JSON.stringify(order))}catch(e){console.warn("Could not save tab order:",e)}}
      function loadActiveTab(){try{var raw=localStorage.getItem(LS_ACTIVE_TAB_KEY);if(null!==raw){var idx=parseInt(raw);if(!isNaN(idx)&&idx>=0&&idx<numTabs)return idx}}catch(e){}return DEFAULT_ACTIVE_TAB}
      function saveActiveTab(idx){try{localStorage.setItem(LS_ACTIVE_TAB_KEY,String(idx))}catch(e){console.warn("Could not save active tab:",e)}}
      function applyTabOrder(order) {
          var tabGroup = document.getElementById("tab-bar").querySelector(".tab-btn-group"); // CHANGED
          var slidesWrap = document.getElementById("slides-wrap");
          var tabLine = document.getElementById("tab-line");
          var tabs = Array.prototype.slice.call(tabGroup.querySelectorAll(".tab-btn")); // CHANGED: query within tabGroup
          var slides = Array.prototype.slice.call(slidesWrap.querySelectorAll(".slide"));

          order.forEach(function(idx) {
              var btn = tabs.find(function(b) { return parseInt(b.dataset.idx) === idx; });
              if (btn) tabGroup.insertBefore(btn, tabLine); // CHANGED: insert into tabGroup, not tabBar

              var slide = slides.find(function(s) { return parseInt(s.dataset.idx) === idx; });
              if (slide) slidesWrap.appendChild(slide);
          });
      }
      function switchTab(idx) {
        currentTab = idx;
        var tabs = Array.prototype.slice.call(document.querySelectorAll(".tab-btn"));
        tabs.forEach(function(btn) {
        btn.classList.toggle("active", parseInt(btn.dataset.idx) === idx);
        });
        var slides = Array.prototype.slice.call(document.querySelectorAll("#slides-wrap .slide"));
        var visualPos = slides.findIndex(function(s) { return parseInt(s.dataset.idx) === idx; });
        if (visualPos < 0) visualPos = idx;

        var pct = visualPos * (100 / numTabs);
        document.getElementById("slides-wrap").style.transform = "translateX(-" + pct + "%)";
        //positionTabLine();
        saveActiveTab(idx); 

        // =========================================================================
        //  0 Detail 1 Recent 5 Overview 3 Subs 4 BTC 2 Transaction 6 F.I.R.E.
        // =========================================================================
        runTabLoaders(idx);
    }
    function runTabLoaders(idx) {
        switch (parseInt(idx)) {
        case 0:
            if (typeof loadExpense === "function") {loadExpense();}
            if (typeof loadRecent === "function") {loadRecent();}
            if (typeof loadSubscriptions === "function") {loadSubscriptions();}break;

        case 2:
            if (typeof loadCycles === "function") loadCycles();break;
        case 1:
            if (typeof initFinancialBreakdown === "function") {initFinancialBreakdown();}
            if (typeof caLoadAccounts === "function") {caLoadAccounts(); }
            if (typeof loadFIRE === "function") {loadFIRE(); }
            if (typeof loadTransactionHistory === "function") {
            try {loadTransactionHistory();} catch (error) {
                console.warn("Transaction history waiting on metrics data initialization:", error.message);
            }
            } break;

        default:break;
        }
    }
    function positionTabLine(){var visibleBtns=Array.prototype.slice.call(document.querySelectorAll(".tab-btn")).filter(function(b){return window.getComputedStyle(b).display!=="none"});var line=document.getElementById("tab-line");var ab=visibleBtns.find(function(b){return parseInt(b.dataset.idx)===currentTab});if(!ab)return;line.style.left=ab.offsetLeft+"px";line.style.width=ab.offsetWidth+"px"}(function(){var tabBar=document.getElementById("tab-bar");var slidesWrap=document.getElementById("slides-wrap");var dragEl=null;var startX=0;var placeholder=null;var pointerId=null;var isDragging=false;var DRAG_THRESHOLD=6;function getTabs(){return Array.prototype.slice.call(tabBar.querySelectorAll(".tab-btn"))}function beginDragVisuals(){var rect=dragEl.getBoundingClientRect();placeholder=document.createElement("div");placeholder.className="tab-btn";placeholder.style.visibility="hidden";placeholder.style.flex=window.getComputedStyle(dragEl).flex;tabBar.insertBefore(placeholder,dragEl);dragEl.style.position="fixed";dragEl.style.left=rect.left+"px";dragEl.style.top=rect.top+"px";dragEl.style.width=rect.width+"px";dragEl.style.height=rect.height+"px";dragEl.style.zIndex="1000";dragEl.style.pointerEvents="none";dragEl.style.transition="none";document.getElementById("tab-line").style.display="none"}function onPointerDown(e){var btn=e.target.closest(".tab-btn");if(!btn)return;dragEl=btn;pointerId=e.pointerId;startX=e.clientX;isDragging=false;dragEl.setPointerCapture(pointerId);tabBar.addEventListener("pointermove",onPointerMove);tabBar.addEventListener("pointerup",onPointerUp);tabBar.addEventListener("pointercancel",onPointerCancel)}function onPointerMove(e){if(!dragEl)return;var dx=e.clientX-startX;if(!isDragging){if(Math.abs(dx)<DRAG_THRESHOLD)return;isDragging=true;beginDragVisuals()}var rect=placeholder.getBoundingClientRect();dragEl.style.left=(rect.left+dx)+"px";var dragCenter=e.clientX;var tabs=getTabs().filter(function(t){return t!==dragEl&&t!==placeholder});for(var i=0;i<tabs.length;i++){var r=tabs[i].getBoundingClientRect();var center=r.left+r.width/2;if(dragCenter<center){if(tabs[i]!==placeholder.nextSibling){tabBar.insertBefore(placeholder,tabs[i])}return}}tabBar.appendChild(placeholder)}function cleanupListeners(){tabBar.removeEventListener("pointermove",onPointerMove);tabBar.removeEventListener("pointerup",onPointerUp);tabBar.removeEventListener("pointercancel",onPointerCancel);if(dragEl&&pointerId!==null){try{dragEl.releasePointerCapture(pointerId)}catch(e){}}}function onPointerUp(e){if(!dragEl)return;if(!isDragging){var tappedIdx=parseInt(dragEl.dataset.idx);cleanupListeners();dragEl=null;placeholder=null;if(!(isNaN(tappedIdx)&&window.innerWidth>480))switchTab(tappedIdx);return}cleanupListeners();tabBar.insertBefore(dragEl,placeholder);placeholder.remove();placeholder=null;dragEl.style.position="";dragEl.style.left="";dragEl.style.top="";dragEl.style.width="";dragEl.style.height="";dragEl.style.zIndex="";dragEl.style.pointerEvents="";dragEl.style.transition="";document.getElementById("tab-line").style.display="";var droppedIdx=parseInt(dragEl.dataset.idx);dragEl=null;var newOrder=getTabs().map(function(b){return parseInt(b.dataset.idx)});var slides=Array.prototype.slice.call(slidesWrap.querySelectorAll(".slide"));newOrder.forEach(function(idx){var slide=slides.find(function(s){return parseInt(s.dataset.idx)===idx});if(slide)slidesWrap.appendChild(slide)});switchTab(droppedIdx);saveTabOrder(newOrder)}function onPointerCancel(){if(!dragEl)return;cleanupListeners();if(isDragging&&placeholder){tabBar.insertBefore(dragEl,placeholder);placeholder.remove();dragEl.style.position="";dragEl.style.left="";dragEl.style.top="";dragEl.style.width="";dragEl.style.height="";dragEl.style.zIndex="";dragEl.style.pointerEvents="";dragEl.style.transition="";document.getElementById("tab-line").style.display=""}placeholder=null;dragEl=null;isDragging=false;positionTabLine()}tabBar.addEventListener("pointerdown",onPointerDown)})(); 
    function parseCsvRow(line){var cols=[],cur="",inQ=false;for(var i=0;i<line.length;i++){var c=line[i];if(c==='"'){inQ=!inQ}else if(c===','&&!inQ){cols.push(cur.replace(/^"|"$/g,"").trim());cur=""}else{cur+=c}}cols.push(cur.replace(/^"|"$/g,"").trim());return cols}
    function parseNum(s){if(!s)return 0;s=s.trim();if(s.charAt(0)==="("&&s.charAt(s.length-1)===")") s="-"+s.slice(1,-1);s=s.replace(/[^\d.\-]/g,"");var v=parseFloat(s);return isNaN(v)?0:v;}
    function parseVal(s){if(!s)return NaN;s=s.trim();if(s.charAt(0)==="("&&s.charAt(s.length-1)===")") s="-"+s.slice(1,-1);s=s.replace(/[^\d.\-]/g,"");return parseFloat(s);}
    function fmtK(v){var a=Math.abs(v);if(a>=1000000)return"\u20ab"+(v/1000000).toFixed(1)+"M";if(a>=1000)return"\u20ab"+Math.round(v/1000)+"K";return"\u20ab"+Math.round(v);}
    function pctInfo(curr,last){if(!last||last===0)return{html:"\u2014",cls:"flat"};var pct=(curr-last)/Math.abs(last)*100;if(Math.abs(pct)<0.5)return{html:"\u00b10%",cls:"flat"};var cls=pct>0?"up":"down";var arrow=pct>0?'<i class="bi bi-caret-up-fill"></i>':'<i class="bi bi-caret-down-fill"></i>';return{html:arrow+Math.abs(pct).toFixed(0)+"%",cls:cls}}
    function fmtBalance(amount){return(Number(amount)||0).toLocaleString("en-US")+"₫"}function fmtPnl(amount){var num=Number(amount)||0;return 0===num?"0₫":(num>0?"+":"−")+Math.abs(num).toLocaleString("en-US")+"₫"}
    function ringColor(pct){if(pct>90)return"rgba(255,255,255,0.8)";if(pct>70)return"#fbbf24";return"#14b8a6";}
    
    let cardsList=[],isBalanceHidden=!1,totalBalanceVND=0,totalBalanceUSD=0,socialAccountData=null,salaryAccountData=null;
    var GOOGLE_SHEET_CSV_URL="sheet://csv?output=csv&gid=";
    var TOP_CHART_CSV_URL = GOOGLE_SHEET_CSV_URL + "311369594";
    var DEBT_CSV_URL = GOOGLE_SHEET_CSV_URL + "271989628";
    var GOAL_CSV_URL = GOOGLE_SHEET_CSV_URL + "1134096431";
    var monthlyExpenseGoal = 0; // raw value from B2
    var goalTarget = 0;         // monthlyExpenseGoal * 12 * 15
    var TEAL = "#2dd4bf";
    var TEAL_DIM = "#14b8a6";
    var RED = "#f87171";
    var USD_RATE = 26300;

    var PAD_LEFT = 0, PAD_RIGHT = 0, PAD_TOP = 0, PAD_BOTTOM = 0;
    var VB_W = 640, VB_H = 300;

    window.innerWidth<=400&&(VB_H=300,document.getElementById("chart-svg").setAttribute("viewBox",`0 0 ${VB_W} ${VB_H}`));

    var fullSeries = [];   // [{date: Date, balance: number}], ascending, cumulative
    var expenseSeries = []; // [{date: Date, amount: number}], aligned 1:1 with fullSeries by index — NOT cumulative
    var currentRangeTC = "today";
    var lineVisibility = { balance: true, expense: false, debt: false };
    var lastExpenseIndex = -1;
    var debtSeries = [];var incomeSeries = [];
    var investSeries = [];
    var currentInvestXY = [];
    var currentSavingXY = [], currentStockXY = [], currentForexXY = [], currentCryptoXY = [], currentGoldXY = [];
    lineVisibility.invest = false;

    function fmtUSDTC(v){return"$"+(v/USD_RATE).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}const today=new Date,date=today.toLocaleDateString("ja-JP",{month:"long",day:"numeric"}),weekday=today.toLocaleDateString("ja-JP",{weekday:"short"});function csvRowTopChart(line){for(var cols=[],cur="",inQ=!1,i=0;i<line.length;i++){var c=line[i];'"'===c?inQ=!inQ:","!==c||inQ?cur+=c:(cols.push(cur),cur="")}return cols.push(cur),cols.map(function(s){return s.replace(/^"|"$/g,"").trim()})}function parseAmtTopChart(raw){if(!raw)return NaN;var s=raw.trim(),neg=!1;if("("===s.charAt(0)&&")"===s.charAt(s.length-1)&&(neg=!0,s=s.slice(1,-1)),""===(s=s.replace(/[^\d,.\-]/g,""))||"-"===s)return NaN;"-"===s.charAt(0)&&(neg=!0,s=s.slice(1));var lastComma=s.lastIndexOf(","),lastDot=s.lastIndexOf(".");if(lastComma>-1&&lastDot>-1)s=lastComma>lastDot?s.replace(/\./g,"").replace(",","."):s.replace(/,/g,"");else if(lastComma>-1){var afterComma=s.length-lastComma-1,commaCount=(s.match(/,/g)||[]).length;s=1===commaCount&&afterComma<=2?s.replace(",","."):s.replace(/,/g,"")}else if(lastDot>-1){var afterDot=s.length-lastDot-1;1===(s.match(/\./g)||[]).length&&afterDot<=2||(s=s.replace(/\./g,""))}var v=parseFloat(s);return isNaN(v)?NaN:neg?-v:v}function parseSheetDateTopChart(raw){if(!raw)return null;var s=raw.trim(),iso=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(iso)return new Date(parseInt(iso[1]),parseInt(iso[2])-1,parseInt(iso[3]));var dmy=s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);if(dmy){var a=parseInt(dmy[1]),b=parseInt(dmy[2]),y=parseInt(dmy[3]),day=a,month=b;return a<=12&&b>12&&(day=b,month=a),new Date(y,month-1,day)}var d=new Date(s);return isNaN(d.getTime())?null:d}function parseMonthYear(raw){if(!raw)return null;var m=raw.trim().match(/^(\d{1,2})[\/\-](\d{2,4})$/);if(!m)return null;var month=parseInt(m[1])-1;if(month<0||month>11)return null;var yearPart=m[2],year=yearPart.length<=2?2e3+parseInt(yearPart):parseInt(yearPart);return new Date(year,month,1)}
    function fmtFullTC(v){return(v<0?"−":"+")+"₫"+Math.round(Math.abs(v)).toLocaleString("en-US")}function fmtAxis(v){var a=Math.abs(v),sign=v<0?"-":"";return a>=1e9?sign+(a/1e9).toFixed(1)+"B":a>=1e6?sign+(a/1e6).toFixed(1)+"M":a>=1e3?sign+Math.round(a/1e3)+"K":sign+Math.round(a)}function monthShort(d){return["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()]}function monthYearLabel(d){return monthShort(d)+" "+d.getFullYear()}
    function updateGoalRing(balance){var svg=document.getElementById("goal-ring-svg");if(svg){svg.innerHTML="";var ns="http://www.w3.org/2000/svg",pct=goalTarget>0?balance/goalTarget*100:0,clampedPct=Math.max(0,Math.min(100,pct)),circ=2*Math.PI*32,dash=clampedPct/100*circ,color=pct>=100?"#fbbf24":TEAL,angleRad=(clampedPct/100*360-90)*Math.PI/180,dotX=40+32*Math.cos(angleRad),dotY=40+32*Math.sin(angleRad),style=document.createElementNS(ns,"style");style.textContent=`\n            @keyframes ringFill {\n                from { stroke-dashoffset: ${circ}; }\n                to { stroke-dashoffset: ${circ-dash}; }\n            }\n            @keyframes dotPulse {\n                0% { transform: scale(1); opacity: 1; }\n                50% { transform: scale(1.5); opacity: 0.5; }\n                100% { transform: scale(1); opacity: 1; }\n            }\n            .animated-ring {\n                stroke-dasharray: ${circ};\n                stroke-dashoffset: ${circ-dash};\n                animation: ringFill 1.8s cubic-bezier(0.16, 1, 0.3, 1) forwards;\n            }\n            .animated-dot {\n                animation: dotPulse 2.2s ease-in-out infinite;\n                transform-origin: ${dotX}px ${dotY}px;\n            }\n        `,svg.appendChild(style);var bg=document.createElementNS(ns,"circle");bg.setAttribute("cx",40),bg.setAttribute("cy",40),bg.setAttribute("r",32),bg.setAttribute("fill","none"),bg.setAttribute("stroke","rgba(255,255,255,0.1)"),bg.setAttribute("stroke-width",9),svg.appendChild(bg);var fg=document.createElementNS(ns,"circle");if(fg.setAttribute("cx",40),fg.setAttribute("cy",40),fg.setAttribute("r",32),fg.setAttribute("fill","none"),fg.setAttribute("stroke",color),fg.setAttribute("stroke-width",9),fg.setAttribute("stroke-linecap","round"),fg.setAttribute("transform","rotate(-90 40 40)"),fg.setAttribute("class","animated-ring"),svg.appendChild(fg),clampedPct>0){var dot=document.createElementNS(ns,"circle");dot.setAttribute("cx",dotX.toFixed(2)),dot.setAttribute("cy",dotY.toFixed(2)),dot.setAttribute("r",4.5),dot.setAttribute("fill","#ffffff"),dot.setAttribute("stroke",color),dot.setAttribute("stroke-width",2),dot.setAttribute("class","animated-dot"),svg.appendChild(dot)}var txt=document.createElementNS(ns,"text");txt.setAttribute("x",40),txt.setAttribute("y",40),txt.setAttribute("text-anchor","middle"),txt.setAttribute("dominant-baseline","middle"),txt.setAttribute("fill","#fff"),txt.setAttribute("font-size","22"),txt.setAttribute("font-weight","700"),txt.textContent=Math.round(pct)+"%",svg.appendChild(txt)}}
    function diffYMD(from,to){var years=to.getFullYear()-from.getFullYear(),months=to.getMonth()-from.getMonth(),days=to.getDate()-from.getDate();return days<0&&(months--,days+=new Date(to.getFullYear(),to.getMonth(),0).getDate()),months<0&&(years--,months+=12),{years,months,days}}
    var dayNumber = new Date().getDate();
    document.querySelector("#today-jp span").innerHTML = 
      '<span style="font-size: 14px; font-weight: 600; color: rgb(var(--k-255-255-255)); line-height: 1;">' + dayNumber + '</span>' +
      '<span style="font-size: 10px; color: rgba(var(--k-255-255-255),0.6); line-height: 1; margin-top: 2px;">（' + weekday + '）</span>';
    function updateCountdown(){var el=document.getElementById("countdown-text");if(el){var targetDate=new Date("2028-12-31T00:00:00"),now=new Date;if(targetDate<=now)el.textContent="";else{var diff=diffYMD(now,targetDate),partsTC=[];diff.years>0&&partsTC.push(diff.years+(1===diff.years?" year":" years")),diff.months>0&&partsTC.push(diff.months+(1===diff.months?" month":" months")),window.innerWidth>400&&window.innerWidth<=1024&&partsTC.push(diff.days+(1===diff.days?" day":" days")),el.textContent=partsTC.join(" ")+" left"}}}
    function loadBalanceHistoryTC(){Promise.all([fetch(TOP_CHART_CSV_URL+"&t="+Date.now(),{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.text()}),fetch(DEBT_CSV_URL+"&t="+Date.now(),{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.text()}),fetch(GOAL_CSV_URL+"&t="+Date.now(),{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error("HTTP "+r.status);return r.text()})]).then(function(results){var balanceText=results[0],debtText=results[1],goalText=results[2],rows=balanceText.split("\n").filter(function(l){return l.trim()}).map(csvRowTopChart),excluded={};rows.forEach(function(cols){var v=(cols[8]||"").trim();v&&(excluded[v.toLowerCase()]=!0)});var maxDate=new Date(2026,1,1);rows.forEach(function(cols){var dateStr=cols[10]||"";if(dateStr){var d=parseSheetDateTopChart(dateStr);d&&d>maxDate&&(maxDate=new Date(d))}var qStr=cols[16]||"";if(qStr){var qd=parseMonthYear(qStr);qd&&qd>maxDate&&(maxDate=new Date(qd))}});for(var investStartMonth=new Date(2026,2,1),endMonth=new Date(maxDate.getFullYear(),maxDate.getMonth(),1),investKeys=[],monthObjs={},curr=new Date(investStartMonth);curr<=endMonth;){var k=curr.getFullYear()+"-"+curr.getMonth();investKeys.push(k),monthObjs[k]=new Date(curr),curr.setMonth(curr.getMonth()+1)}var balanceStartMonth=new Date(2026,4,1),balanceKeys=investKeys.filter(function(k){return monthObjs[k]>=balanceStartMonth}),byMonth={};investKeys.forEach(function(k){byMonth[k]=0}),rows.forEach(function(cols){var dateStr=cols[10]||"",group=(cols[11]||"").trim(),amt=parseAmtTopChart(cols[12]||"");if(dateStr){var d=parseSheetDateTopChart(dateStr);if(d&&!(isNaN(amt)||group&&excluded[group.toLowerCase()])){var key=d.getFullYear()+"-"+d.getMonth();void 0!==byMonth[key]&&(byMonth[key]+=amt)}}}),rows.forEach(function(cols){var qStr=cols[16]||"";if(qStr){var qd=parseMonthYear(qStr);if(qd){var key=qd.getFullYear()+"-"+qd.getMonth(),rAmt=parseAmtTopChart(cols[17]||"");isNaN(rAmt)||void 0!==byMonth[key]&&(byMonth[key]+=rAmt)}}});var byMonthSaving={},byMonthStock={},byMonthForex={},byMonthCrypto={},byMonthGold={},byMonthComp={},byMonthExpense={},byMonthIncome={};rows.forEach(function(cols){var qStr=cols[16]||"";if(qStr){var qd=parseMonthYear(qStr);if(qd){var key=qd.getFullYear()+"-"+qd.getMonth(),savingAmt=parseAmtTopChart(cols[24]||""),stockAmt=parseAmtTopChart(cols[25]||""),forexAmt=parseAmtTopChart(cols[26]||""),cryptoAmt=parseAmtTopChart(cols[27]||""),goldAmt=parseAmtTopChart(cols[28]||""),compAmt=parseAmtTopChart(cols[21]||""),rAmt=parseAmtTopChart(cols[17]||""),sAmt=parseAmtTopChart(cols[18]||"");isNaN(savingAmt)||(byMonthSaving[key]=(byMonthSaving[key]||0)+savingAmt),isNaN(stockAmt)||(byMonthStock[key]=(byMonthStock[key]||0)+stockAmt),isNaN(forexAmt)||(byMonthForex[key]=(byMonthForex[key]||0)+forexAmt),isNaN(cryptoAmt)||(byMonthCrypto[key]=(byMonthCrypto[key]||0)+cryptoAmt),isNaN(goldAmt)||(byMonthGold[key]=(byMonthGold[key]||0)+goldAmt),isNaN(compAmt)||(byMonthComp[key]=(byMonthComp[key]||0)+compAmt),isNaN(rAmt)||(byMonthExpense[key]=(byMonthExpense[key]||0)+rAmt),isNaN(sAmt)||(byMonthIncome[key]=(byMonthIncome[key]||0)+sAmt)}}}),investSeries=investKeys&&investKeys.length?investKeys.map(function(k){var saving=byMonthSaving[k]||0,stock=byMonthStock[k]||0,forex=byMonthForex[k]||0,crypto=byMonthCrypto[k]||0,gold=byMonthGold[k]||0,comp=byMonthComp[k]||0;return{date:monthObjs[k],saving,stock,forex,crypto,gold,comp,total:saving+stock+forex+crypto+gold+comp}}):[];var running=0;fullSeries=balanceKeys.map(function(k){var mVal=byMonth[k]||0;return running+=mVal,{date:monthObjs[k],balance:running,delta:mVal}}),expenseSeries=balanceKeys.map(function(k){return{date:monthObjs[k],amount:Math.abs(byMonthExpense[k]||0)}}),lastExpenseIndex=-1;for(let i=expenseSeries.length-1;i>=0;i--)if(expenseSeries[i].amount>0){lastExpenseIndex=i;break}incomeSeries=balanceKeys.map(function(k){return{date:monthObjs[k],amount:Math.abs(byMonthIncome[k]||0)}});var debtRows=debtText.split("\n").filter(function(l){return l.trim()}).map(csvRowTopChart);debtRows=debtRows.slice(1);var debtByMonth={};debtRows.forEach(function(cols){var m=cols[0].trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(m){var month=parseInt(m[1],10),day=parseInt(m[2],10),year=parseInt(m[3],10),d=new Date(year,month-1,day);if(d){var key=d.getFullYear()+"-"+d.getMonth(),shinhan=parseAmtTopChart(cols[2]),sc=parseAmtTopChart(cols[1]);isNaN(shinhan)&&(shinhan=0),isNaN(sc)&&(sc=0),debtByMonth[key]={sc,shinhan}}}}),debtSeries=balanceKeys.map(function(k){var debt=debtByMonth[k]||{sc:0,shinhan:0};return{date:monthObjs[k],total:debt.shinhan+debt.sc,sc:debt.sc,shinhan:debt.shinhan}});var goalRows=goalText.split("\n").filter(function(l){return l.trim()}).map(csvRowTopChart),b2raw=goalRows[1]?goalRows[1][1]:"",b3raw=goalRows[2]?goalRows[2][1]:"",b2val=parseAmtTopChart(b2raw||""),b3val=parseAmtTopChart(b3raw||"");isNaN(b2val)&&(b2val=0),isNaN(b3val)&&(b3val=0),monthlyExpenseGoal=b2val,goalTarget=12*monthlyExpenseGoal*15,document.getElementById("loading-msg-tc").style.display="none",document.getElementById("chart-wrap").style.display="block",renderChartTC("undefined"!=typeof currentRangeTC?currentRangeTC:"today")}).catch(function(err){document.getElementById("loading-msg-tc").textContent="Error: "+err.message})}
    /* ══ RANGE FILTERING (by month-count, since points are now one-per-month) ══ */
    var RANGE_MONTHS = { "-2y": -24,"-1y": -12,"-6m": -6,"-3m": -3,"today": 0,"+3m":3, "+6m":6, "+1y":12, "+2y":24, "max":null };
    var RANGE_LABELS = { "-2y":"2 years","-1y":"1 year","-6m":"6 months","-3m":"3 months","+3m":"3 months", "+6m":"6 months", "+1y":"1 year", "+2y":"2 years", "max":"all time" };

    function filterByRange(range){if(!fullSeries.length)return[];if("max"===range)return fullSeries.slice();var months=RANGE_MONTHS[range],today=new Date,start=new Date(today.getFullYear(),today.getMonth()-3,1),end=new Date(today.getFullYear(),today.getMonth()+months,1);return fullSeries.filter(function(p){return p.date>=start&&p.date<=end})}
    function buildSmoothPathTC(pts){if(pts.length<2)return{line:"",area:""};for(var d="M "+pts[0].x+" "+pts[0].y,i=0;i<pts.length-1;i++){var p0=pts[i],p1=pts[i+1],cx=(p0.x+p1.x)/2;d+=" C "+cx+" "+p0.y+" "+cx+" "+p1.y+" "+p1.x+" "+p1.y}return{line:d,area:d+" L "+pts[pts.length-1].x+" "+(VB_H-PAD_BOTTOM)+" L "+pts[0].x+" "+(VB_H-PAD_BOTTOM)+" Z"}}

    var currentXY = []; 
    var currentExpenseXY = [];var currentIncomeXY = [];
    var currentDebtTotalXY = []; 
    var currentDebtShinhanXY = []; 
    var currentDebtSCXY = []; var currentPts = [];
    function animateChartSwitchTC(renderFn){var svgEl=document.getElementById("chart-svg");svgEl?(svgEl.classList.add("tc-fading"),setTimeout(function(){renderFn(),requestAnimationFrame(function(){svgEl.classList.remove("tc-fading")})},180)):renderFn()}
    function getMonthIndex(monthOffset){if(!currentXY.length)return 0;for(var currentIndex=getCurrentMonthIndex(),currentDate=currentXY[currentIndex].date,targetTC=new Date(currentDate.getFullYear(),currentDate.getMonth()+monthOffset,1),targetYear=targetTC.getFullYear(),targetMonth=targetTC.getMonth(),idx=currentIndex,i=0;i<currentXY.length;i++){var d=currentXY[i].date;d.getFullYear()===targetYear&&d.getMonth()===targetMonth&&(idx=i)}return idx}
    function renderChartTC(range) {
      var pts;
      var currentYear = new Date().getFullYear();
      
      if(currentRangeTC=range,lineVisibility.invest){for(var now=new Date,past12M=new Date(now.getFullYear(),now.getMonth()-12,1),future12M=new Date(now.getFullYear(),now.getMonth()+6,1),investKeys=[],investMonthObjs={},curr=new Date(past12M);curr<=future12M;){var k=curr.getFullYear()+"-"+curr.getMonth();investKeys.push(k),investMonthObjs[k]=new Date(curr),curr.setMonth(curr.getMonth()+1)}pts=investKeys.map(function(k){var monthObj=investMonthObjs[k],foundInv=investSeries.find(function(inv){return inv.date.getFullYear()===monthObj.getFullYear()&&inv.date.getMonth()===monthObj.getMonth()}),invItem=foundInv||{saving:0,stock:0,forex:0,crypto:0,gold:0,comp:0,total:0},foundBal=fullSeries.find(function(b){return b.date.getFullYear()===monthObj.getFullYear()&&b.date.getMonth()===monthObj.getMonth()});return{balance:foundBal?foundBal.balance:fullSeries.length>0?fullSeries[fullSeries.length-1].balance:0,expense:0,invest:invItem.total,date:monthObj,originalIndex:foundInv?investSeries.indexOf(foundInv):-1,investData:invItem}})}else if(lineVisibility.expense&&!lineVisibility.balance){pts=[];for(var currentIndex=getCurrentMonthIndex(),i=0;i<fullSeries.length;i++)(expenseSeries[i].amount>0||i>currentIndex&&i<=currentIndex+12)&&pts.push({balance:fullSeries[i].balance,expense:expenseSeries[i].amount,debtTotal:debtSeries[i]?debtSeries[i].total:0,debtShinhan:debtSeries[i]?debtSeries[i].shinhan:0,debtSC:debtSeries[i]?debtSeries[i].sc:0,date:fullSeries[i].date,originalIndex:i})}else pts=fullSeries.map(function(p,i){return{balance:p.balance,expense:expenseSeries[i].amount,debtTotal:debtSeries[i]?debtSeries[i].total:0,debtShinhan:debtSeries[i]?debtSeries[i].shinhan:0,debtSC:debtSeries[i]?debtSeries[i].sc:0,date:p.date,originalIndex:i}});if(lineVisibility.expense&&!lineVisibility.invest&&pts.length>0){now=new Date;var past6M=new Date(now.getFullYear(),now.getMonth()-12,1);future12M=new Date(now.getFullYear(),now.getMonth()+12,1);pts=pts.filter(function(p){var d=p.date;return d>=past6M&&d<=future12M})}
      currentPts = pts;

      if(pts.length){var svg=document.getElementById("chart-svg");svg.innerHTML="";var ns="http://www.w3.org/2000/svg",values=[];
      
      // ISOLATE SCALING: If balance is active, compute scale primarily using balance to prevent debt/expense from squishing it.
      if (lineVisibility.balance) {
        values = values.concat(pts.map(function(p){ return p.balance; }));
      }
      if (lineVisibility.expense) {
        values = values.concat(pts.map(function(p){ return expenseSeries[p.originalIndex].amount; }))
                       .concat(pts.map(function(p){ return incomeSeries[p.originalIndex].amount; }));
      }
      if (lineVisibility.invest) {
        values = values.concat(pts.map(function(p){ return p.invest; }));
        // stacked bars: include positive-stack and negative-stack extents so negative P/L is drawn
        var _invKeys = ["saving","stock","forex","crypto","gold","comp"];
        pts.forEach(function(p){
          var it = p.investData || {}, pos = 0, neg = 0;
          _invKeys.forEach(function(k){ var v = it[k] || 0; v >= 0 ? pos += v : neg += v; });
          values.push(pos); values.push(neg);
        });
      }
      // If debt is active alone or with balance, include debt values safely without breaking balance scale bounds if balance is primary
      if (lineVisibility.debt && !lineVisibility.balance) {
        values = values.concat(pts.map(function(p){ return p.debtTotal; }))
                       .concat(pts.map(function(p){ return p.debtShinhan; }))
                       .concat(pts.map(function(p){ return p.debtSC; }));
      }
      
      values.length || (values = [0, 1]);
      
      var minV = Math.min.apply(null, values), maxV = Math.max.apply(null, values), range_ = maxV - minV;
      if (0 === range_) { range_ = Math.abs(maxV) || 1; }
      
      if(lineVisibility.expense)minV=Math.min(0,minV),maxV=maxV>0?1.8*maxV:.82*maxV;else if(lineVisibility.invest)minV=Math.min(0,minV),maxV=maxV>0?2.3*maxV:.85*maxV;else{var padV=.12*range_;minV-=padV,maxV+=padV}
      var plotW=VB_W-PAD_LEFT-PAD_RIGHT,plotH=VB_H-PAD_TOP-PAD_BOTTOM,
          xy=pts.map(function(p,i){var x=PAD_LEFT+(1===pts.length?0:i/(pts.length-1)*plotW),y=PAD_TOP+(1-(p.balance-minV)/(maxV-minV))*plotH,fullIdx=p.originalIndex,prevBalance=fullIdx>0&&fullIdx<fullSeries.length?fullSeries[fullIdx-1].balance:p.balance;return{x,y,date:p.date,balance:p.balance,momDelta:p.balance-prevBalance}});
      
      currentXY=xy,currentExpenseXY=[],currentIncomeXY=[],currentInvestXY=[],currentSavingXY=[],currentStockXY=[],currentForexXY=[],currentCryptoXY=[],currentGoldXY=[];
      
      pts.forEach(function(p,i){var origIdx=p.originalIndex,balancePoint=currentXY[i],expense=expenseSeries[origIdx];if(expense){var expY=PAD_TOP+(1-(expense.amount-minV)/(maxV-minV))*plotH,prevExpAmount=origIdx>0?expenseSeries[origIdx-1].amount:expense.amount;currentExpenseXY.push({x:balancePoint.x,y:expY,date:expense.date,amount:expense.amount,momDelta:expense.amount-prevExpAmount})}var income=incomeSeries[origIdx];if(income){var incY=PAD_TOP+(1-(income.amount-minV)/(maxV-minV))*plotH,prevIncAmount=origIdx>0?incomeSeries[origIdx-1].amount:income.amount;currentIncomeXY.push({x:balancePoint.x,y:incY,date:income.date,amount:income.amount,momDelta:income.amount-prevIncAmount})}var inv=p.investData||(-1!==origIdx?investSeries[origIdx]:null);if(inv){var baseValY=PAD_TOP+(1-(0-minV)/(maxV-minV))*plotH;currentInvestXY.push({x:balancePoint.x,y:baseValY,date:inv.date,amount:inv.total}),currentSavingXY.push({x:balancePoint.x,y:PAD_TOP+(1-(inv.saving-minV)/(maxV-minV))*plotH,amount:inv.saving}),currentStockXY.push({x:balancePoint.x,y:PAD_TOP+(1-(inv.stock-minV)/(maxV-minV))*plotH,amount:inv.stock}),currentForexXY.push({x:balancePoint.x,y:PAD_TOP+(1-(inv.forex-minV)/(maxV-minV))*plotH,amount:inv.forex}),currentCryptoXY.push({x:balancePoint.x,y:PAD_TOP+(1-(inv.crypto-minV)/(maxV-minV))*plotH,amount:inv.crypto}),currentGoldXY.push({x:balancePoint.x,y:PAD_TOP+(1-(inv.gold-minV)/(maxV-minV))*plotH,amount:inv.gold})}});

      // Separate Debt Scaling Mapping if Balance is present so Debt has its own coordinate calculation space if needed, or maps cleanly using current minV/maxV
      var debtMinV = minV, debtMaxV = maxV;
      if (lineVisibility.debt && lineVisibility.balance) {
        var debtValues = pts.map(function(p){return p.debtTotal;}).concat(pts.map(function(p){return p.debtShinhan;})).concat(pts.map(function(p){return p.debtSC;}));
        var dMin = Math.min.apply(null, debtValues), dMax = Math.max.apply(null, debtValues);
        var dRange = dMax - dMin || 1;
        debtMinV = dMin - (0.12 * dRange);
        debtMaxV = dMax + (0.12 * dRange);
      }

      currentDebtTotalXY=pts.map(function(p,i){return{x:PAD_LEFT+(1==pts.length?0:i/(pts.length-1)*plotW),y:PAD_TOP+(1-(p.debtTotal-debtMinV)/(debtMaxV-debtMinV))*plotH,date:p.date,amount:p.debtTotal}});
      currentDebtShinhanXY=pts.map(function(p,i){return{x:PAD_LEFT+(1==pts.length?0:i/(pts.length-1)*plotW),y:PAD_TOP+(1-(p.debtShinhan-debtMinV)/(debtMaxV-debtMinV))*plotH,date:p.date,amount:p.debtShinhan}});
      currentDebtSCXY=pts.map(function(p,i){return{x:PAD_LEFT+(1==pts.length?0:i/(pts.length-1)*plotW),y:PAD_TOP+(1-(p.debtSC-debtMinV)/(debtMaxV-debtMinV))*plotH,date:p.date,amount:p.debtSC}});

      var defsTC = document.createElementNS(ns, "defs");
      
      var balanceGrad=document.createElementNS(ns,"linearGradient");balanceGrad.setAttribute("id","balanceGreenGrad"),balanceGrad.setAttribute("x1","0"),balanceGrad.setAttribute("y1","1"),balanceGrad.setAttribute("x2","0"),balanceGrad.setAttribute("y2","0");var bs1=document.createElementNS(ns,"stop");bs1.setAttribute("offset","0%"),bs1.setAttribute("stop-color","#042f2e"),bs1.setAttribute("stop-opacity","0.95");var bs2=document.createElementNS(ns,"stop");bs2.setAttribute("offset","100%"),bs2.setAttribute("stop-color","#14b8a6"),bs2.setAttribute("stop-opacity","0.55"),balanceGrad.appendChild(bs1),balanceGrad.appendChild(bs2),defsTC.appendChild(balanceGrad);var tealBlueColumnGrad=document.createElementNS(ns,"linearGradient");tealBlueColumnGrad.setAttribute("id","tealBlueColumnFill"),tealBlueColumnGrad.setAttribute("x1","0"),tealBlueColumnGrad.setAttribute("y1","0"),tealBlueColumnGrad.setAttribute("x2","0"),tealBlueColumnGrad.setAttribute("y2","1");var tbc1=document.createElementNS(ns,"stop");tbc1.setAttribute("offset","0%"),tbc1.setAttribute("stop-color","#2dd4bf"),tbc1.setAttribute("stop-opacity","0.85");var tbc2=document.createElementNS(ns,"stop");tbc2.setAttribute("offset","100%"),tbc2.setAttribute("stop-color","#014f56"),tbc2.setAttribute("stop-opacity","0.45"),tealBlueColumnGrad.appendChild(tbc1),tealBlueColumnGrad.appendChild(tbc2),defsTC.appendChild(tealBlueColumnGrad);var lemonColumnGrad=document.createElementNS(ns,"linearGradient");lemonColumnGrad.setAttribute("id","lemonColumnFill"),lemonColumnGrad.setAttribute("x1","0"),lemonColumnGrad.setAttribute("y1","0"),lemonColumnGrad.setAttribute("x2","0"),lemonColumnGrad.setAttribute("y2","1");var lc1=document.createElementNS(ns,"stop");lc1.setAttribute("offset","0%"),lc1.setAttribute("stop-color","#d9f99d"),lc1.setAttribute("stop-opacity","0.85");var lc2=document.createElementNS(ns,"stop");lc2.setAttribute("offset","100%"),lc2.setAttribute("stop-color","#a3e635"),lc2.setAttribute("stop-opacity","0.80"),lemonColumnGrad.appendChild(lc1),lemonColumnGrad.appendChild(lc2),defsTC.appendChild(lemonColumnGrad);var gradPink=document.createElementNS(ns,"linearGradient");gradPink.setAttribute("id","pinkFill"),gradPink.setAttribute("x1","0"),gradPink.setAttribute("y1","0"),gradPink.setAttribute("x2","0"),gradPink.setAttribute("y2","1");var p1=document.createElementNS(ns,"stop");p1.setAttribute("offset","0%"),p1.setAttribute("stop-color","#f472b6"),p1.setAttribute("stop-opacity","1");var p2=document.createElementNS(ns,"stop");p2.setAttribute("offset","100%"),p2.setAttribute("stop-color","#f472b6"),p2.setAttribute("stop-opacity","0.95"),gradPink.appendChild(p1),gradPink.appendChild(p2),defsTC.appendChild(gradPink);var BLOCK_CELL=7,BLOCK_GAP=1.4;function makeBlockPattern(id,color,opacity){var pat=document.createElementNS(ns,"pattern");pat.setAttribute("id",id),pat.setAttribute("patternUnits","userSpaceOnUse"),pat.setAttribute("width",BLOCK_CELL),pat.setAttribute("height",BLOCK_CELL);var sq=document.createElementNS(ns,"rect");sq.setAttribute("x",0),sq.setAttribute("y",0),sq.setAttribute("width",BLOCK_CELL-BLOCK_GAP),sq.setAttribute("height",BLOCK_CELL-BLOCK_GAP),sq.setAttribute("fill",color),sq.setAttribute("opacity",opacity),pat.appendChild(sq),defsTC.appendChild(pat)}makeBlockPattern("expenseBlockFill","#f472b6","0.95"),makeBlockPattern("incomeBlockFill","#ccf244","0.95"),makeBlockPattern("currentBlockFill","#2dd4bf","0.95");var cellMaskPat=document.createElementNS(ns,"pattern");cellMaskPat.setAttribute("id","blockCellPattern"),cellMaskPat.setAttribute("patternUnits","userSpaceOnUse"),cellMaskPat.setAttribute("width",BLOCK_CELL),cellMaskPat.setAttribute("height",BLOCK_CELL);var cellMaskSq=document.createElementNS(ns,"rect");cellMaskSq.setAttribute("width",BLOCK_CELL-BLOCK_GAP),cellMaskSq.setAttribute("height",BLOCK_CELL-BLOCK_GAP),cellMaskSq.setAttribute("fill","#ffffff"),cellMaskPat.appendChild(cellMaskSq),defsTC.appendChild(cellMaskPat);var cellMask=document.createElementNS(ns,"mask");cellMask.setAttribute("id","blockCellMask"),cellMask.setAttribute("maskUnits","userSpaceOnUse"),cellMask.setAttribute("x",0),cellMask.setAttribute("y",0),cellMask.setAttribute("width",VB_W),cellMask.setAttribute("height",VB_H);var cellMaskRect=document.createElementNS(ns,"rect");cellMaskRect.setAttribute("x",0),cellMaskRect.setAttribute("y",0),cellMaskRect.setAttribute("width",VB_W),cellMaskRect.setAttribute("height",VB_H),cellMaskRect.setAttribute("fill","url(#blockCellPattern)"),cellMask.appendChild(cellMaskRect),defsTC.appendChild(cellMask);var expColGrad=document.createElementNS(ns,"linearGradient");expColGrad.setAttribute("id","expenseColumnGrad"),expColGrad.setAttribute("x1","0"),expColGrad.setAttribute("y1","0"),expColGrad.setAttribute("x2","0"),expColGrad.setAttribute("y2","1");var ec1=document.createElementNS(ns,"stop");ec1.setAttribute("offset","0%"),ec1.setAttribute("stop-color","#f472b6"),ec1.setAttribute("stop-opacity","1");var ec2=document.createElementNS(ns,"stop");ec2.setAttribute("offset","100%"),ec2.setAttribute("stop-color","#9d174d"),ec2.setAttribute("stop-opacity","0.55"),expColGrad.appendChild(ec1),expColGrad.appendChild(ec2),defsTC.appendChild(expColGrad);var edgeMask=document.createElementNS(ns,"mask");edgeMask.setAttribute("id","lineEdgeFadeMask"),edgeMask.setAttribute("maskUnits","userSpaceOnUse");var maskRect=document.createElementNS(ns,"rect");maskRect.setAttribute("x","0"),maskRect.setAttribute("y","0"),maskRect.setAttribute("width","100%"),maskRect.setAttribute("height","100%"),maskRect.setAttribute("fill","url(#edgeFadeGrad)");var edgeGrad=document.createElementNS(ns,"linearGradient");edgeGrad.setAttribute("id","edgeFadeGrad"),edgeGrad.setAttribute("x1","0%"),edgeGrad.setAttribute("y1","0%"),edgeGrad.setAttribute("x2","100%"),edgeGrad.setAttribute("y2","0%");var s1=document.createElementNS(ns,"stop");s1.setAttribute("offset","0%"),s1.setAttribute("stop-color","white"),s1.setAttribute("stop-opacity","0.1");var s2=document.createElementNS(ns,"stop");s2.setAttribute("offset","10%"),s2.setAttribute("stop-color","white"),s2.setAttribute("stop-opacity","1");var s3=document.createElementNS(ns,"stop");s3.setAttribute("offset","90%"),s3.setAttribute("stop-color","white"),s3.setAttribute("stop-opacity","1");var s4=document.createElementNS(ns,"stop");s4.setAttribute("offset","100%"),s4.setAttribute("stop-color","white"),s4.setAttribute("stop-opacity","0.15"),edgeGrad.appendChild(s1),edgeGrad.appendChild(s2),edgeGrad.appendChild(s3),edgeGrad.appendChild(s4),defsTC.appendChild(edgeGrad),edgeMask.appendChild(maskRect),defsTC.appendChild(edgeMask),svg.appendChild(defsTC);
      
      // 1. Balance Chart Layer with Background Image Clipped to Area Gradient
      if(lineVisibility.balance&&!lineVisibility.invest){for(var pathD="M "+xy[0].x.toFixed(1)+" "+xy[0].y.toFixed(1),i=1;i<xy.length;i++)pathD+=" L "+xy[i].x.toFixed(1)+" "+xy[i].y.toFixed(1);var areaD=pathD+" L "+xy[xy.length-1].x.toFixed(1)+" "+(VB_H-PAD_BOTTOM)+" L "+xy[0].x.toFixed(1)+" "+(VB_H-PAD_BOTTOM)+" Z",clipId="balanceAreaClip",clipPath=document.createElementNS(ns,"clipPath");clipPath.setAttribute("id",clipId);var clipRectPath=document.createElementNS(ns,"path");clipRectPath.setAttribute("d",areaD),clipPath.appendChild(clipRectPath),defsTC.appendChild(clipPath);var areaPath=document.createElementNS(ns,"path");areaPath.setAttribute("d",areaD),areaPath.setAttribute("fill","url(#balanceGreenGrad)"),areaPath.setAttribute("class","anim-area"),svg.appendChild(areaPath);var bgImage=document.createElementNS(ns,"image");bgImage.setAttribute("x",PAD_LEFT),bgImage.setAttribute("y",PAD_TOP),bgImage.setAttribute("width",plotW),bgImage.setAttribute("height",plotH),bgImage.setAttribute("preserveAspectRatio","none"),bgImage.setAttribute("href",A("bg-overview-main-chart")),bgImage.setAttribute("opacity","0.35"),bgImage.setAttribute("clip-path","url(#"+clipId+")"),svg.appendChild(bgImage);var shadowLinePath=document.createElementNS(ns,"path");shadowLinePath.setAttribute("d",pathD),shadowLinePath.setAttribute("fill","none"),shadowLinePath.setAttribute("stroke","rgba(0, 0, 0, 0.75)"),shadowLinePath.setAttribute("stroke-width","8"),shadowLinePath.setAttribute("stroke-linecap","round"),shadowLinePath.setAttribute("stroke-linejoin","round"),shadowLinePath.setAttribute("transform","translate(0, 2)"),svg.appendChild(shadowLinePath);var linePath=document.createElementNS(ns,"path");linePath.setAttribute("d",pathD),linePath.setAttribute("fill","none"),linePath.setAttribute("stroke","#ffffff"),linePath.setAttribute("stroke-width","2"),linePath.setAttribute("stroke-linecap","round"),linePath.setAttribute("stroke-linejoin","round"),svg.appendChild(linePath),animateLineReveal(linePath,900),setTimeout(function(){bgImage.classList.add("post-load-pulse"),linePath.classList.add("post-load-line-glow")},920)}
      
      // 2. Invest Mode Layer
      if(lineVisibility.invest&&pts.length>0){var stackGroup=document.createElementNS(ns,"g");stackGroup.setAttribute("mask","url(#lineEdgeFadeMask)");var pastelCategories=[{key:"saving",light:"#b483ff",mid:"#9d65f8",dark:"#7c3aed"},{key:"stock",light:"#6ee7b7",mid:"#34d399",dark:"#059669"},{key:"forex",light:"#fef08a",mid:"#fde047",dark:"#eab308"},{key:"crypto",light:"#fde047",mid:"#eab308",dark:"#ca8a04"},{key:"gold",light:"#fbbf24",mid:"#d97706",dark:"#b45309"},{key:"comp",light:"#7dd3fc",mid:"#38bdf8",dark:"#0284c7"}],defs=svg.querySelector("defs")||svg;function roundedBoxPath(x,y,w,h,rTL,rTR,rBR,rBL){var maxR=Math.min(w,h)/2;return"M "+(x+(rTL=Math.min(rTL,maxR)))+" "+y+" H "+(x+w-(rTR=Math.min(rTR,maxR)))+(rTR?" A "+rTR+" "+rTR+" 0 0 1 "+(x+w)+" "+(y+rTR):"")+" V "+(y+h-(rBR=Math.min(rBR,maxR)))+(rBR?" A "+rBR+" "+rBR+" 0 0 1 "+(x+w-rBR)+" "+(y+h):"")+" H "+(x+(rBL=Math.min(rBL,maxR)))+(rBL?" A "+rBL+" "+rBL+" 0 0 1 "+x+" "+(y+h-rBL):"")+" V "+(y+rTL)+(rTL?" A "+rTL+" "+rTL+" 0 0 1 "+(x+rTL)+" "+y:"")+" Z"}pastelCategories.forEach(function(cat){var gradId="pastelGrad_"+cat.key;if(!document.getElementById(gradId)){var grad=document.createElementNS(ns,"linearGradient");grad.setAttribute("id",gradId),grad.setAttribute("x1","0"),grad.setAttribute("y1","0"),grad.setAttribute("x2","0"),grad.setAttribute("y2","1"),[{offset:"0%",color:cat.light},{offset:"33.3%",color:cat.light},{offset:"33.3%",color:cat.mid},{offset:"66.6%",color:cat.mid},{offset:"66.6%",color:cat.dark},{offset:"100%",color:cat.dark}].forEach(function(s){var stopEl=document.createElementNS(ns,"stop");stopEl.setAttribute("offset",s.offset),stopEl.setAttribute("stop-color",s.color),stopEl.setAttribute("stop-opacity","1"),grad.appendChild(stopEl)}),defs.appendChild(grad)}});pastelCategories.forEach(function(cat){var pid="negPat_"+cat.key;if(!document.getElementById(pid)){var pat=document.createElementNS(ns,"pattern");pat.setAttribute("id",pid),pat.setAttribute("width","6"),pat.setAttribute("height","6"),pat.setAttribute("patternUnits","userSpaceOnUse"),pat.setAttribute("patternTransform","rotate(45)");var ln=document.createElementNS(ns,"rect");ln.setAttribute("width","2.4"),ln.setAttribute("height","6"),ln.setAttribute("fill",cat.mid),ln.setAttribute("opacity",".85"),pat.appendChild(ln),defs.appendChild(pat)}});var colWidth=Math.max(18,Math.min(24,plotW/pts.length*1)),SEG_GAP=1.5,capR=4,segsByPoint=pts.map(function(){return[]}),lowerCumulative=pts.map(function(){return 0}),upperCumulative=pts.map(function(){return 0});pastelCategories.forEach(function(cat){var nextLower=[],nextUpper=[];pts.forEach(function(p,i){var invItem=p.investData||(-1!==p.originalIndex?investSeries[p.originalIndex]:{saving:0,stock:0,forex:0,crypto:0,gold:0,comp:0,total:0}),val=invItem&&invItem[cat.key]||0,lowVal=lowerCumulative[i],upVal=upperCumulative[i];val>=0?(nextLower[i]=upVal,nextUpper[i]=upVal+val):(nextLower[i]=lowVal+val,nextUpper[i]=lowVal);var yLow=PAD_TOP+(1-(nextLower[i]-minV)/(maxV-minV))*plotH,yUp=PAD_TOP+(1-(nextUpper[i]-minV)/(maxV-minV))*plotH,colY=Math.min(yLow,yUp),colHeight=Math.abs(yLow-yUp);colHeight>.5&&0!==val&&segsByPoint[i].push({key:cat.key,y:colY,h:colHeight,neg:val<0})}),lowerCumulative=nextLower,upperCumulative=nextUpper}),segsByPoint.forEach(function(segs,i){if(segs.length){segs.sort(function(a,b){return a.y-b.y});var topMost=segs[0],botMost=segs[segs.length-1],staggerDelay=.08*i;segs.forEach(function(s){var isTop=s===topMost,isBot=s===botMost,rTL=isTop?capR:0,rTR=isTop?capR:0,rBR=isBot?capR:0,rBL=isBot?capR:0,drawY=s.y+SEG_GAP/2,drawH=s.h-SEG_GAP;drawH<1&&(drawH=s.h,drawY=s.y);var path=document.createElementNS(ns,"path");path.setAttribute("d",roundedBoxPath(+(xy[i].x-colWidth/2).toFixed(2),+drawY.toFixed(2),+colWidth.toFixed(2),+drawH.toFixed(2),rTL,rTR,rBR,rBL)),s.neg?(path.setAttribute("fill","url(#negPat_"+s.key+")"),path.setAttribute("stroke",(pastelCategories.find(function(c){return c.key===s.key})||{}).mid||"#fff"),path.setAttribute("stroke-width","1.2")):path.setAttribute("fill","url(#pastelGrad_"+s.key+")"),path.setAttribute("class","invest-bar-wave"),path.style.transformBox="fill-box",path.style.transformOrigin="center bottom",path.style.animation=`investBarEntrance 0.7s cubic-bezier(0.34, 1.56, 0.64, 1) ${staggerDelay}s backwards, investBarContinuousWave 3s ease-in-out ${staggerDelay+.7}s infinite alternate`,stackGroup.appendChild(path)})}}),svg.appendChild(stackGroup)}

      // 3. Expense / Income Layer
      if(!lineVisibility.invest){var top3Indices=[];currentIncomeXY.length>0&&(top3Indices=currentIncomeXY.map(function(pt,idx){return{idx,amount:pt.amount}}).sort(function(a,b){return b.amount-a.amount}).slice(0,3).map(function(item){return item.idx}));var currentIdx=getCurrentMonthIndex();if(lineVisibility.expense&&currentIncomeXY.length>1&&currentExpenseXY.length>1){var diffPaths=buildDiffBandPaths(currentIncomeXY,currentExpenseXY),diffGroup=document.createElementNS(ns,"g");if(diffGroup.setAttribute("mask","url(#lineEdgeFadeMask)"),diffPaths.greenD){var greenFill=document.createElementNS(ns,"path");greenFill.setAttribute("d",diffPaths.greenD),greenFill.setAttribute("fill","url(#diffStripeGreen)"),greenFill.setAttribute("stroke","none"),diffGroup.appendChild(greenFill)}if(diffPaths.pinkD){var pinkFill=document.createElementNS(ns,"path");pinkFill.setAttribute("d",diffPaths.pinkD),pinkFill.setAttribute("fill","url(#diffStripePink)"),pinkFill.setAttribute("stroke","none"),diffGroup.appendChild(pinkFill)}svg.appendChild(diffGroup)}if(lineVisibility.expense&&currentIncomeXY.length>1){for(var incNow=new Date,incPast=[],incFuture=[],ii=0;ii<currentIncomeXY.length;ii++)currentIncomeXY[ii].date<=incNow?incPast.push(currentIncomeXY[ii]):(0===incFuture.length&&incPast.length>0&&incFuture.push(incPast[incPast.length-1]),incFuture.push(currentIncomeXY[ii]));var incGroup=document.createElementNS(ns,"g");function incPathD(arr){for(var d="",n=0;n<arr.length;n++)d+=(0===n?"M ":" L ")+arr[n].x.toFixed(1)+" "+arr[n].y.toFixed(1);return d}function addIncLine(arr,dash,opacity){if(arr.length<2)return null;var p=document.createElementNS(ns,"path");return p.setAttribute("d",incPathD(arr)),p.setAttribute("fill","none"),p.setAttribute("stroke","#ccf244"),p.setAttribute("stroke-width","2.5"),p.setAttribute("stroke-linecap","round"),p.setAttribute("stroke-linejoin","round"),dash&&p.setAttribute("stroke-dasharray",dash),null!=opacity&&p.setAttribute("opacity",opacity),incGroup.appendChild(p),p}incGroup.setAttribute("mask","url(#lineEdgeFadeMask)");var incPastPathEl=addIncLine(incPast,null,null),incFuturePathEl=addIncLine(incFuture,null,null);svg.appendChild(incGroup),incPastPathEl&&animateLineReveal(incPastPathEl,800),incFuturePathEl&&animateLineReveal(incFuturePathEl,800)}if(lineVisibility.expense&&currentIncomeXY.length>0){var markerGroup=document.createElementNS(ns,"g");markerGroup.setAttribute("mask","url(#lineEdgeFadeMask)"),top3Indices.forEach(function(idx){var pt=currentIncomeXY[idx];if(pt&&pt.amount>0){var markerColor=idx===currentIdx?"#2dd4bf":"#ccf244",bgRect=document.createElementNS(ns,"rect");bgRect.setAttribute("x",pt.x-28),bgRect.setAttribute("y",pt.y-28),bgRect.setAttribute("width","56"),bgRect.setAttribute("height","18"),bgRect.setAttribute("rx","4"),bgRect.setAttribute("fill","#0f172a"),bgRect.setAttribute("opacity","0.9"),markerGroup.appendChild(bgRect);var txtEl=document.createElementNS(ns,"text");txtEl.setAttribute("x",pt.x),txtEl.setAttribute("y",pt.y-14),txtEl.setAttribute("text-anchor","middle"),txtEl.setAttribute("font-size","18"),txtEl.setAttribute("font-family","DM Sans"),txtEl.setAttribute("font-weight","500"),txtEl.setAttribute("fill",markerColor),txtEl.textContent=fmtShort(pt.amount),markerGroup.appendChild(txtEl)}}),svg.appendChild(markerGroup)}if(lineVisibility.expense&&currentIncomeXY.length>currentIdx){var livePt=currentIncomeXY[currentIdx];if(livePt&&livePt.amount>0){var currentMarkerGroup=document.createElementNS(ns,"g");currentMarkerGroup.setAttribute("mask","url(#lineEdgeFadeMask)");var pulseRing=document.createElementNS(ns,"circle");pulseRing.setAttribute("cx",livePt.x),pulseRing.setAttribute("cy",livePt.y),pulseRing.setAttribute("r","10"),pulseRing.setAttribute("fill","none"),pulseRing.setAttribute("stroke","#2dd4bf"),pulseRing.setAttribute("stroke-width","1.5"),pulseRing.setAttribute("opacity","0.8");var animateR=document.createElementNS(ns,"animate");animateR.setAttribute("attributeName","r"),animateR.setAttribute("values","4;14"),animateR.setAttribute("dur","1.8s"),animateR.setAttribute("repeatCount","indefinite"),pulseRing.appendChild(animateR);var animateOpacity=document.createElementNS(ns,"animate");animateOpacity.setAttribute("attributeName","opacity"),animateOpacity.setAttribute("values","0.9;0"),animateOpacity.setAttribute("dur","1.8s"),animateOpacity.setAttribute("repeatCount","indefinite"),pulseRing.appendChild(animateOpacity),currentMarkerGroup.appendChild(pulseRing);var dotCore=document.createElementNS(ns,"circle");dotCore.setAttribute("cx",livePt.x),dotCore.setAttribute("cy",livePt.y),dotCore.setAttribute("r","5"),dotCore.setAttribute("fill","#2dd4bf"),dotCore.setAttribute("stroke","#0f172a"),dotCore.setAttribute("stroke-width","1.5"),currentMarkerGroup.appendChild(dotCore),svg.appendChild(currentMarkerGroup)}}lineVisibility.expense&&currentExpenseXY.length>0&&drawSegmentedExpenseLine(currentExpenseXY,"#f472b6","#f472b6","url(#expenseAreaFill)",null,svg,ns,!0)}
      
      // 4. Debt Layer (Completely Independent Toggle and Scale)
      lineVisibility.debt&&(drawDebtLine(currentDebtTotalXY,"#ffffff",3,null,"url(#debtTotalFill)"),drawDebtLine(currentDebtShinhanXY,"#60a5fa",2,"6 4","url(#debtShinhanFill)"),drawDebtLine(currentDebtSCXY,"#fbbf24",2,"2 2","url(#debtSCFill)"));
      
      var lastLabelX=-1e3,prevQuarter=null;
      if(!lineVisibility.balance)for(i=0;i<xy.length;i++){var d=xy[i].date,x=xy[i].x,year=d.getFullYear(),month=d.getMonth(),quarter=Math.floor(month/3),text="",important=!1;if(lineVisibility.invest?(text=monthShort(d),important=!0):0===month?(text=year,important=!0):quarter!==prevQuarter&&(text=monthShort(d),important=!0),important&&!(x-lastLabelX<45)){var lbl=document.createElementNS(ns,"text");lbl.setAttribute("x",x),lbl.setAttribute("y",VB_H-10),lbl.setAttribute("text-anchor","middle"),lbl.setAttribute("font-size",0!==month||lineVisibility.invest?"11":"12"),lbl.setAttribute("font-weight",0!==month||lineVisibility.invest?"500":"700"),lbl.setAttribute("fill",0!==month||lineVisibility.invest?"rgba(255,255,255,0.45)":"rgba(255,255,255,0.85)"),lbl.textContent=text,svg.appendChild(lbl),lastLabelX=x,prevQuarter=quarter}}

      var gradDebtTotal=document.createElementNS(ns,"linearGradient");gradDebtTotal.setAttribute("id","debtTotalFill"),gradDebtTotal.setAttribute("x1","0"),gradDebtTotal.setAttribute("y1","0"),gradDebtTotal.setAttribute("x2","0"),gradDebtTotal.setAttribute("y2","1");var dt1=document.createElementNS(ns,"stop");dt1.setAttribute("offset","0%"),dt1.setAttribute("stop-color","#ffffff"),dt1.setAttribute("stop-opacity","0.20");var dt2=document.createElementNS(ns,"stop");dt2.setAttribute("offset","100%"),dt2.setAttribute("stop-color","#ffffff"),dt2.setAttribute("stop-opacity","0"),gradDebtTotal.appendChild(dt1),gradDebtTotal.appendChild(dt2),defsTC.appendChild(gradDebtTotal);
      var gradDebtShinhan=document.createElementNS(ns,"linearGradient");gradDebtShinhan.setAttribute("id","debtShinhanFill"),gradDebtShinhan.setAttribute("x1","0"),gradDebtShinhan.setAttribute("y1","0"),gradDebtShinhan.setAttribute("x2","0"),gradDebtShinhan.setAttribute("y2","1");var ds1=document.createElementNS(ns,"stop");ds1.setAttribute("offset","0%"),ds1.setAttribute("stop-color","#60a5fa"),ds1.setAttribute("stop-opacity","0.20");var ds2=document.createElementNS(ns,"stop");ds2.setAttribute("offset","100%"),ds2.setAttribute("stop-color","#60a5fa"),ds2.setAttribute("stop-opacity","0"),gradDebtShinhan.appendChild(ds1),gradDebtShinhan.appendChild(ds2),defsTC.appendChild(gradDebtShinhan);
      var gradExpenseArea=document.createElementNS(ns,"linearGradient");gradExpenseArea.setAttribute("id","expenseAreaFill"),gradExpenseArea.setAttribute("x1","0"),gradExpenseArea.setAttribute("y1","0"),gradExpenseArea.setAttribute("x2","0"),gradExpenseArea.setAttribute("y2","1");var ea1=document.createElementNS(ns,"stop");ea1.setAttribute("offset","0%"),ea1.setAttribute("stop-color","#f472b6"),ea1.setAttribute("stop-opacity","0.22");var ea2=document.createElementNS(ns,"stop");ea2.setAttribute("offset","100%"),ea2.setAttribute("stop-color","#f472b6"),ea2.setAttribute("stop-opacity","0"),gradExpenseArea.appendChild(ea1),gradExpenseArea.appendChild(ea2),defsTC.appendChild(gradExpenseArea);
      
      function ensureDiffStripePattern(defs,ns,id,color){if(!defs.querySelector("#"+id)){var pat=document.createElementNS(ns,"pattern");pat.setAttribute("id",id),pat.setAttribute("patternUnits","userSpaceOnUse"),pat.setAttribute("width","14"),pat.setAttribute("height","14"),pat.setAttribute("patternTransform","rotate(45)");var anim=document.createElementNS(ns,"animateTransform");anim.setAttribute("attributeName","patternTransform"),anim.setAttribute("type","translate"),anim.setAttribute("from","0 0"),anim.setAttribute("to","14 0"),anim.setAttribute("dur","1.2s"),anim.setAttribute("repeatCount","indefinite"),pat.appendChild(anim);var bg=document.createElementNS(ns,"rect");bg.setAttribute("x","0"),bg.setAttribute("y","0"),bg.setAttribute("width","14"),bg.setAttribute("height","14"),bg.setAttribute("fill",color),bg.setAttribute("opacity","0.08"),pat.appendChild(bg);var stripe=document.createElementNS(ns,"rect");stripe.setAttribute("x","0"),stripe.setAttribute("y","0"),stripe.setAttribute("width","7"),stripe.setAttribute("height","14"),stripe.setAttribute("fill",color),stripe.setAttribute("opacity","0.55"),pat.appendChild(stripe),defs.appendChild(pat)}}

      ensureDiffStripePattern(defsTC, ns, "diffStripeGreen", "#38bdf8");
      ensureDiffStripePattern(defsTC, ns, "diffStripePink", "#a78bfa");

      var hoverLine=document.createElementNS(ns,"line");hoverLine.setAttribute("id","hover-line"),hoverLine.setAttribute("y1",PAD_TOP+(lineVisibility.debt?155:85)),hoverLine.setAttribute("y2",VB_H-PAD_BOTTOM),hoverLine.setAttribute("stroke","rgba(255,255,255,0.35)"),hoverLine.setAttribute("stroke-width","1.3"),hoverLine.setAttribute("stroke-dasharray","4 4"),svg.appendChild(hoverLine);
      var hoverDot=document.createElementNS(ns,"circle");hoverDot.setAttribute("id","hover-dot"),hoverDot.setAttribute("r","5"),hoverDot.setAttribute("fill",TEAL),hoverDot.setAttribute("stroke","#0a0a0c"),hoverDot.setAttribute("stroke-width","2"),svg.appendChild(hoverDot);
      var hoverDotExp=document.createElementNS(ns,"circle");hoverDotExp.setAttribute("id","hover-dot-expense"),hoverDotExp.setAttribute("r","5"),hoverDotExp.setAttribute("fill","#f472b6"),hoverDotExp.setAttribute("stroke","#0a0a0c"),hoverDotExp.setAttribute("stroke-width","2"),svg.appendChild(hoverDotExp);
      var hoverDotInc=document.createElementNS(ns,"circle");hoverDotInc.setAttribute("id","hover-dot-income"),hoverDotInc.setAttribute("r","5"),hoverDotInc.setAttribute("stroke","#0a0a0c"),hoverDotInc.setAttribute("stroke-width","2"),svg.appendChild(hoverDotInc);
      
      var hoverIndex = getDefaultHoverIndex();
      
      var origShowPointAt = window.showPointAt || showPointAt;
      window.showPointAt=function(idx){"function"==typeof origShowPointAt&&origShowPointAt(idx);var curIdx=getCurrentMonthIndex(),hDotInc=document.getElementById("hover-dot-income");hDotInc&&hDotInc.setAttribute("fill",idx===curIdx?"#2dd4bf":"#ccf244")};
      showPointAt(hoverIndex);

      var targetIndex=currentIndex=getCurrentMonthIndex();
      switch(range){case"today":targetIndex=getMonthIndex(-1);break;case"-3m":targetIndex=getMonthIndex(-3);break;case"-6m":targetIndex=getMonthIndex(-6);break;case"-1y":targetIndex=getMonthIndex(-12);break;case"-2y":targetIndex=getMonthIndex(-24);break;case"+3m":targetIndex=getMonthIndex(3);break;case"+6m":targetIndex=getMonthIndex(6);break;case"+1y":targetIndex=getMonthIndex(12);break;case"+2y":targetIndex=getMonthIndex(24);break;case"max":targetIndex=currentXY.length-1}
      var current=xy[currentIndex],targetTC=xy[targetIndex],diff="today"===range||range.startsWith("-")?current.balance-targetTC.balance:targetTC.balance-current.balance,pct=0!==current.balance?diff/Math.abs(current.balance)*100:0,isPos=diff>=0;
      balanceVisible?(animateNumberValue("balance-val",current.balance,fmtFullTC,1e3),animateNumberValue("balance-usd",current.balance,fmtUSDTC,1e3)):(document.getElementById("balance-val").textContent="*********",document.getElementById("balance-usd").textContent=fmtUSDTC(0)),updateGoalRing(current.balance),updateCountdown();
      function animateNumberValue(elementId,targetValue,formatFn,duration){var el=document.getElementById(elementId);if(el){var durationMs=duration||500,startTime=null;requestAnimationFrame(function step(timestamp){startTime||(startTime=timestamp);var progress=Math.min((timestamp-startTime)/durationMs,1),easeOutProgress=1-Math.pow(1-progress,3),currentVal=0+(targetValue-0)*easeOutProgress;el.textContent=formatFn(currentVal),progress<1?requestAnimationFrame(step):el.textContent=formatFn(targetValue)})}}

      var directionText={today:"over the last month","-3m":"in the last 3 months","-6m":"in the last 6 months","-1y":"in the last year","-2y":"in the last 2 years","+3m":"over the next 3 months","+6m":"over the next 6 months","+1y":"over the next year","+2y":"over the next 2 years",max:"across all future projections"}[range]||"",verb="today"===range?"You "+(isPos?"gain ":"loss "):range.startsWith("-")?isPos?"You gained ":"You lost ":"You "+(isPos?"gain ":"loss ");
      document.getElementById("sub-text").innerHTML='<span id="amt-hl" class="amt-hl '+(isPos?"pos":"neg")+'">'+formatPnlValue(Math.abs(diff))+"</span> ";
      var pill=document.getElementById("change-pill");
      pill.style.display="inline-flex",pill.className="pill "+(isPos?"pos":"neg"),pill.innerHTML=`<i class="bi ${isPos?'bi-caret-up-fill':'bi-caret-down-fill'}" style="font-size: 10px;"></i>`+Math.abs(pct).toFixed(1)+"%";
      var existingDirSpan=document.getElementById("pill-direction-text");
      if(existingDirSpan&&existingDirSpan.remove(),window.matchMedia("(min-width: 1024px)").matches){var dirSpan=document.createElement("span");dirSpan.id="pill-direction-text",dirSpan.textContent=directionText,dirSpan.className="card-sub-text",dirSpan.style.marginLeft="6px",pill.parentNode.insertBefore(dirSpan,pill.nextSibling)}

      // --- OVERLAY CONTROLS VISIBILITY (Balance Chart Only) ---
      var balanceOverlayGroup = document.getElementById('balance-overlay-group');
      var refreshRowEl = document.querySelector('.refresh-row');
      
      if (lineVisibility.balance && !lineVisibility.invest) {
        if (balanceOverlayGroup) balanceOverlayGroup.style.display = "flex";
        if (refreshRowEl) refreshRowEl.style.display = "flex";
      } else {
        if (balanceOverlayGroup) balanceOverlayGroup.style.display = "none";
        if (refreshRowEl) refreshRowEl.style.display = "none";
      }

      // --- INVEST MODE ITEM & YEARLY SUMMARY LEGEND ON CANVAS (With Divider) ---
      if (typeof lineVisibility !== 'undefined' && lineVisibility.invest && typeof pts !== 'undefined' && pts.length > 0) {
        var currYearNum = new Date().getFullYear();
        var prevYearNum = currYearNum - 1;
        var sumCurrYear = 0;
        var sumPrevYear = 0;
        var catTotals = { saving: 0, stock: 0, forex: 0, crypto: 0, gold: 0, comp: 0 };
        "undefined"!=typeof investSeries&&investSeries.length&&investSeries.forEach(function(item){if(item&&item.date){var itemYr=item.date.getFullYear(),itemTotal=item.total||0;itemYr===currYearNum?sumCurrYear+=itemTotal:itemYr===prevYearNum&&(sumPrevYear+=itemTotal),catTotals.saving+=item.saving||0,catTotals.stock+=item.stock||0,catTotals.forex+=item.forex||0,catTotals.crypto+=item.crypto||0,catTotals.gold+=item.gold||0,catTotals.comp+=item.comp||0}});
        var assetItems = [];
        if (catTotals.saving !== 0) assetItems.push({icon: "bi-piggy-bank", label: "Saving", val: fmtShort(catTotals.saving), color: "#d8b4fe"});
        if (catTotals.stock !== 0) assetItems.push({icon: "bi-graph-up-arrow", label: "Stock", val: fmtShort(catTotals.stock), color: "#14b8a6"});
        if (catTotals.forex !== 0) assetItems.push({icon: "bi-currency-exchange", label: "Forex", val: fmtShort(catTotals.forex), color: "#eab308"});
        if (catTotals.crypto !== 0) assetItems.push({icon: "bi-coin", label: "Crypto", val: fmtShort(catTotals.crypto), color: "#ca8a04"});
        if (catTotals.gold !== 0) assetItems.push({icon: "bi-gem", label: "Gold", val: fmtShort(catTotals.gold), color: "#f97316"});
        if (catTotals.comp !== 0) assetItems.push({icon: "bi-briefcase", label: "Comp", val: fmtShort(catTotals.comp), color: "#38bdf8"});
        var yearItems = [];
        if (sumPrevYear !== 0) yearItems.push({icon: "bi-calendar-event", label: prevYearNum, val: fmtShort(sumPrevYear), color: "#94a3b8"});
        if (sumCurrYear !== 0) yearItems.push({icon: "bi-calendar-check", label: currYearNum, val: fmtShort(sumCurrYear), color: "#94a3b8"});
        var totalRows = assetItems.length + yearItems.length + (assetItems.length > 0 && yearItems.length > 0 ? 1 : 0);
        if(totalRows>0){var legendGroup=document.createElementNS(ns,"g");legendGroup.setAttribute("mask","url(#lineEdgeFadeMask)");var boxWidth=165,rowHeight=30,boxHeight=totalRows*rowHeight+16,offsetX=PAD_LEFT+20,offsetY=PAD_TOP+35,legBg=document.createElementNS(ns,"rect");legBg.setAttribute("x",offsetX),legBg.setAttribute("y",offsetY),legBg.setAttribute("width",boxWidth),legBg.setAttribute("height",boxHeight),legBg.setAttribute("rx","6"),legBg.setAttribute("fill","transparent"),legBg.setAttribute("opacity","0.9"),legendGroup.appendChild(legBg);var foreignObj=document.createElementNS(ns,"foreignObject");foreignObj.setAttribute("x",offsetX+8),foreignObj.setAttribute("y",offsetY+8),foreignObj.setAttribute("width",boxWidth-16),foreignObj.setAttribute("height",boxHeight-12);var containerDiv=document.createElement("div");if(containerDiv.style.cssText="display: flex; flex-direction: column; gap: 6px; font-family: 'DM Sans', sans-serif; font-size: 16px; font-weight: 600;",assetItems.forEach(function(item){var itemRow=document.createElement("div");itemRow.style.cssText="display: flex; align-items: center; justify-content: space-between; color: "+item.color+"; height: 24px;",itemRow.innerHTML='<span style="display: flex; align-items: center; gap: 6px;">'+item.label+":</span> <span>"+item.val+"</span>",containerDiv.appendChild(itemRow)}),assetItems.length>0&&yearItems.length>0){var divider=document.createElement("div");divider.style.cssText="height: 1px; background: rgba(var(--k-255-255-255),0.2); margin: 4px 0;",containerDiv.appendChild(divider)}yearItems.forEach(function(item){var itemRow=document.createElement("div");itemRow.style.cssText="display: flex; align-items: center; justify-content: space-between; color: "+item.color+"; height: 24px;",itemRow.innerHTML='<span style="display: flex; align-items: center; gap: 6px;"><i class="bi '+item.icon+'" style="opacity: 0.9;"></i> '+item.label+":</span> <span>"+item.val+"</span>",containerDiv.appendChild(itemRow)}),foreignObj.appendChild(containerDiv),legendGroup.appendChild(foreignObj),svg.appendChild(legendGroup)}}
      }

      function drawDebtLine(points, color, width, dash, fillUrl) {
        var paths = buildSmoothPathTC(points);
        if (fillUrl) {
          // 1. Create clip path for grid lines inside the debt area
          var clipId = "debtAreaClip-" + Math.random().toString(36).substring(2, 9);
          var defs = svg.querySelector("defs") || svg;
          var clipPath = document.createElementNS(ns, "clipPath");
          clipPath.setAttribute("id", clipId);
          var clipAreaPath = document.createElementNS(ns, "paaddIncLineth");
          clipAreaPath.setAttribute("d", paths.area);
          clipPath.appendChild(clipAreaPath);
          defs.appendChild(clipPath);

          // 2. Render vertical dashed grid lines every 3 months and horizontal grid lines restricted to the area clip path
          var gridGroup = document.createElementNS(ns, "g");
          gridGroup.setAttribute("clip-path", "url(#" + clipId + ")");
          gridGroup.setAttribute("mask", "url(#lineEdgeFadeMask)");
          
          var prevQuarter = null;
          for (var k = 0; k < pts.length; k++) {
            var d = pts[k].date;
            var month = d.getMonth();
            var quarter = Math.floor(month / 3);
            
            if (quarter !== prevQuarter || k === 0) {
              var vLine = document.createElementNS(ns, "line");
              vLine.setAttribute("x1", points[k].x);
              vLine.setAttribute("x2", points[k].x);
              vLine.setAttribute("y1", PAD_TOP);
              vLine.setAttribute("y2", VB_H - PAD_BOTTOM);
              vLine.setAttribute("stroke", "rgba(255, 255, 255, 0.12)");
              vLine.setAttribute("stroke-width", "1");
              vLine.setAttribute("stroke-dasharray", "3 3");
              gridGroup.appendChild(vLine);
              prevQuarter = quarter;
            }
          }
          
          var plotH = VB_H - PAD_TOP - PAD_BOTTOM;
          for (var g = 0; g <= 4; g++) {
            var gy = PAD_TOP + (1 - g / 4) * plotH;
            var hLine = document.createElementNS(ns, "line");
            hLine.setAttribute("x1", PAD_LEFT);
            hLine.setAttribute("x2", VB_W - PAD_RIGHT);
            hLine.setAttribute("y1", gy);
            hLine.setAttribute("y2", gy);
            hLine.setAttribute("stroke", "rgba(255, 255, 255, 0.12)");
            hLine.setAttribute("stroke-width", "1");
            hLine.setAttribute("stroke-dasharray", "3 3");
            gridGroup.appendChild(hLine);
          }
          svg.appendChild(gridGroup);

          // 3. Render the area gradient fill
          var areaEl = document.createElementNS(ns, "path");
          areaEl.setAttribute("d", paths.area);
          areaEl.setAttribute("fill", fillUrl);
          areaEl.setAttribute("stroke", "none");
          svg.appendChild(areaEl);
        }

        // 4. Render the top stroke line
        var line = document.createElementNS(ns, "path");
        line.setAttribute("d", paths.line);
        line.setAttribute("fill", "none");
        line.setAttribute("stroke", color);
        line.setAttribute("stroke-width", width);
        line.setAttribute("stroke-linecap", "round");
        line.setAttribute("stroke-linejoin", "round");
        dash && line.setAttribute("stroke-dasharray", dash);
        svg.appendChild(line);
        animateLineReveal(line, 800);
      }
    }

    function buildDiffBandPaths(topPts,botPts){var greenSegs=[],pinkSegs=[],n=Math.min(topPts.length,botPts.length);function sign(v){return v>0?1:v<0?-1:0}function quadPath(x1,aY1,bY1,x2,aY2,bY2){return"M "+x1.toFixed(1)+" "+aY1.toFixed(1)+" L "+x2.toFixed(1)+" "+aY2.toFixed(1)+" L "+x2.toFixed(1)+" "+bY2.toFixed(1)+" L "+x1.toFixed(1)+" "+bY1.toFixed(1)+" Z "}for(var i=0;i<n-1;i++){var a1=topPts[i],b1=botPts[i],a2=topPts[i+1],b2=botPts[i+1];if(a1&&b1&&a2&&b2){var d1=a1.amount-b1.amount,d2=a2.amount-b2.amount,s1=sign(d1),s2=sign(d2);if(s1===s2||0===s1||0===s2){var seg=quadPath(a1.x,a1.y,b1.y,a2.x,a2.y,b2.y);(s1+s2>=0?greenSegs:pinkSegs).push(seg)}else{var t=d1/(d1-d2),xi=a1.x+(a2.x-a1.x)*t,ayi=a1.y+(a2.y-a1.y)*t,byi=b1.y+(b2.y-b1.y)*t,segA=quadPath(a1.x,a1.y,b1.y,xi,ayi,byi),segB=quadPath(xi,ayi,byi,a2.x,a2.y,b2.y);s1>0?(greenSegs.push(segA),pinkSegs.push(segB)):(pinkSegs.push(segA),greenSegs.push(segB))}}}return{greenD:greenSegs.join(""),pinkD:pinkSegs.join("")}}
    function drawSegmentedExpenseLine(pts, mainColor, futureColor, fillUrl, glowFilterId, svg, ns, showLiveDot) {
      if (pts && pts.length) {
        for (var now = new Date, pastPts = [], futurePts = [], i = 0; i < pts.length; i++) pts[i].date <= now ? pastPts.push(pts[i]) : (0 === futurePts.length && pastPts.length > 0 && futurePts.push(pastPts[pastPts.length - 1]), futurePts.push(pts[i]));
        var fullPaths=buildSharpPathTC(pts),clipId="areaClip-"+Math.random().toString(36).substring(2,9),defs=svg.querySelector("defs")||svg,clipPath=document.createElementNS(ns,"clipPath");clipPath.setAttribute("id",clipId);var clipAreaPath=document.createElementNS(ns,"path");clipAreaPath.setAttribute("d",fullPaths.area),clipPath.appendChild(clipAreaPath),defs.appendChild(clipPath);var gridGroup=document.createElementNS(ns,"g");gridGroup.setAttribute("clip-path","url(#"+clipId+")"),gridGroup.setAttribute("mask","url(#lineEdgeFadeMask)");
        for (var k = 0; k < pts.length; k++) {var vLine = document.createElementNS(ns, "line");vLine.setAttribute("x1", pts[k].x), vLine.setAttribute("x2", pts[k].x), vLine.setAttribute("y1", PAD_TOP), vLine.setAttribute("y2", VB_H - PAD_BOTTOM), vLine.setAttribute("stroke", "rgba(255, 255, 255, 0.12)"), vLine.setAttribute("stroke-width", "1"), vLine.setAttribute("stroke-dasharray", "3 3"), gridGroup.appendChild(vLine)}
        for (var plotH = VB_H - PAD_TOP - PAD_BOTTOM, g = 0; g <= 4; g++) {var gy = PAD_TOP + (1 - g / 4) * plotH,hLine = document.createElementNS(ns, "line");hLine.setAttribute("x1", PAD_LEFT), hLine.setAttribute("x2", VB_W - PAD_RIGHT), hLine.setAttribute("y1", gy), hLine.setAttribute("y2", gy), hLine.setAttribute("stroke", "rgba(255, 255, 255, 0.12)"), hLine.setAttribute("stroke-width", "1"), hLine.setAttribute("stroke-dasharray", "3 3"), gridGroup.appendChild(hLine)}
        svg.appendChild(gridGroup);

        if(pastPts.length>1){var pastPaths=buildSharpPathTC(pastPts),areaEl=document.createElementNS(ns,"path");areaEl.setAttribute("d",pastPaths.area),areaEl.setAttribute("fill",fillUrl),areaEl.setAttribute("mask","url(#lineEdgeFadeMask)"),svg.appendChild(areaEl);var lineEl=document.createElementNS(ns,"path");lineEl.setAttribute("d",pastPaths.line),lineEl.setAttribute("fill","none"),lineEl.setAttribute("stroke",mainColor),lineEl.setAttribute("stroke-width","3.5"),lineEl.setAttribute("stroke-linecap","butt"),lineEl.setAttribute("stroke-linejoin","miter"),lineEl.setAttribute("stroke-miterlimit","10"),glowFilterId&&lineEl.setAttribute("filter","url(#"+glowFilterId+")"),lineEl.setAttribute("mask","url(#lineEdgeFadeMask)"),svg.appendChild(lineEl),animateLineReveal(lineEl,800)}
        if(futurePts.length>1){var futurePaths=buildSharpPathTC(futurePts),futureAreaEl=document.createElementNS(ns,"path");futureAreaEl.setAttribute("d",futurePaths.area),futureAreaEl.setAttribute("fill",fillUrl),futureAreaEl.setAttribute("opacity","1"),futureAreaEl.setAttribute("mask","url(#lineEdgeFadeMask)"),svg.appendChild(futureAreaEl);var futureLineEl=document.createElementNS(ns,"path");futureLineEl.setAttribute("d",futurePaths.line),futureLineEl.setAttribute("fill","none"),futureLineEl.setAttribute("stroke",mainColor),futureLineEl.setAttribute("stroke-width","3.5"),futureLineEl.setAttribute("stroke-linecap","round"),futureLineEl.setAttribute("stroke-linejoin","round"),futureLineEl.setAttribute("mask","url(#lineEdgeFadeMask)"),svg.appendChild(futureLineEl),animateLineReveal(futureLineEl,800)}
        if(showLiveDot&&pastPts.length>0){var lastPastPt=pastPts[pastPts.length-1],pulseRing=document.createElementNS(ns,"circle");pulseRing.setAttribute("cx",lastPastPt.x),pulseRing.setAttribute("cy",lastPastPt.y),pulseRing.setAttribute("r","10"),pulseRing.setAttribute("fill","none"),pulseRing.setAttribute("stroke","#f472b6"),pulseRing.setAttribute("stroke-width","1.5"),pulseRing.setAttribute("opacity","0.8");var animateR=document.createElementNS(ns,"animate");animateR.setAttribute("attributeName","r"),animateR.setAttribute("values","4;14"),animateR.setAttribute("dur","1.8s"),animateR.setAttribute("repeatCount","indefinite"),pulseRing.appendChild(animateR);var animateOpacity=document.createElementNS(ns,"animate");animateOpacity.setAttribute("attributeName","opacity"),animateOpacity.setAttribute("values","0.9;0"),animateOpacity.setAttribute("dur","1.8s"),animateOpacity.setAttribute("repeatCount","indefinite"),pulseRing.appendChild(animateOpacity),svg.appendChild(pulseRing);var dotGlow=document.createElementNS(ns,"circle");dotGlow.setAttribute("cx",lastPastPt.x),dotGlow.setAttribute("cy",lastPastPt.y),dotGlow.setAttribute("r","8"),dotGlow.setAttribute("fill","#f472b6"),dotGlow.setAttribute("opacity","0.35"),glowFilterId&&dotGlow.setAttribute("filter","url(#"+glowFilterId+")"),svg.appendChild(dotGlow);var dotCore=document.createElementNS(ns,"circle");dotCore.setAttribute("cx",lastPastPt.x),dotCore.setAttribute("cy",lastPastPt.y),dotCore.setAttribute("r","5"),dotCore.setAttribute("fill","#f472b6"),dotCore.setAttribute("stroke","#0f172a"),dotCore.setAttribute("stroke-width","1.5"),svg.appendChild(dotCore)}
        var maxPt = pts.reduce(function(prev, current) {return current.amount > prev.amount ? current : prev;}, pts[0]);
        if(maxPt&&maxPt.amount>0){var valTxt=fmtShort(maxPt.amount),bx=maxPt.x-30,by=maxPt.y-26,labelGroup=document.createElementNS(ns,"g");labelGroup.setAttribute("mask","url(#lineEdgeFadeMask)");var peakMarker=document.createElementNS(ns,"circle");peakMarker.setAttribute("cx",maxPt.x),peakMarker.setAttribute("cy",maxPt.y),peakMarker.setAttribute("r","4"),peakMarker.setAttribute("fill","#0f172a"),peakMarker.setAttribute("stroke",mainColor),peakMarker.setAttribute("stroke-width","2"),labelGroup.appendChild(peakMarker);var rect=document.createElementNS(ns,"rect");rect.setAttribute("x",bx),rect.setAttribute("y",by),rect.setAttribute("width","60"),rect.setAttribute("height","18"),rect.setAttribute("rx","4"),rect.setAttribute("fill","#0f172a"),rect.setAttribute("stroke-width","1"),rect.setAttribute("opacity","0.9"),labelGroup.appendChild(rect);var txt=document.createElementNS(ns,"text");txt.setAttribute("x",maxPt.x),txt.setAttribute("y",by+18),txt.setAttribute("text-anchor","middle"),txt.setAttribute("font-size","14"),txt.setAttribute("font-weight","700"),txt.setAttribute("fill",mainColor),txt.textContent=valTxt,labelGroup.appendChild(txt),svg.appendChild(labelGroup)}
      }
    }
    
    function getCurrentMonthIndex(){if(!currentXY.length)return 0;for(var now=new Date,year=now.getFullYear(),month=now.getMonth(),idx=0,i=0;i<currentXY.length;i++){var d=currentXY[i].date;if(!(d.getFullYear()<year||d.getFullYear()===year&&d.getMonth()<=month))break;idx=i}return idx}
    function getDefaultHoverIndex(){var currentIdx=getCurrentMonthIndex();return"undefined"!=typeof lineVisibility&&(lineVisibility.invest||lineVisibility.expense)?Math.max(0,Math.min(currentXY.length-1,currentIdx)):Math.min(currentXY.length-1,currentIdx+6)}
    function fmtShort(v){var a=Math.abs(v),sign=v<0?"-":"";return a>=1e9?sign+(a/1e9).toFixed(1).replace(/\.0$/,"")+"B":a>=1e6?sign+(a/1e6).toFixed(1).replace(/\.0$/,"")+"M":a>=1e3?sign+(a/1e3).toFixed(1).replace(/\.0$/,"")+"K":sign+Math.round(a)}
    function showPointAt(idx){
      if(currentXY.length){
        idx = Math.max(0, Math.min(currentXY.length - 1, idx));
        var pt = currentXY[idx],
            ptExp = currentExpenseXY && currentExpenseXY[idx] ? currentExpenseXY[idx] : null,
            ptInc = currentIncomeXY && currentIncomeXY[idx] ? currentIncomeXY[idx] : null,
            hoverLine = document.getElementById("hover-line"),
            hoverDot = document.getElementById("hover-dot"),
            hoverDotExp = document.getElementById("hover-dot-expense"),
            hoverDotInc = document.getElementById("hover-dot-income");
        
        hoverLine && (hoverLine.setAttribute("x1", pt.x), hoverLine.setAttribute("x2", pt.x));
        hoverDot && (lineVisibility.balance ? (hoverDot.setAttribute("cx", pt.x), hoverDot.setAttribute("cy", pt.y), hoverDot.style.display = "") : hoverDot.style.display = "none");
        hoverDotExp && (lineVisibility.expense && ptExp ? (hoverDotExp.setAttribute("cx", ptExp.x), hoverDotExp.setAttribute("cy", ptExp.y), hoverDotExp.setAttribute("fill", "#f472b6"), hoverDotExp.style.display = "") : hoverDotExp.style.display = "none");
        hoverDotInc && (lineVisibility.expense && ptInc ? (hoverDotInc.setAttribute("cx", ptInc.x), hoverDotInc.setAttribute("cy", ptInc.y), hoverDotInc.style.display = "") : hoverDotInc.style.display = "none");
        
        var anchorY, tooltip = document.getElementById("tooltip"),
            wrapRect = document.getElementById("chart-wrap").getBoundingClientRect(),
            scaleX = wrapRect.width / VB_W,
            scaleY = wrapRect.height / VB_H;
        
        tooltip.style.display = "block";
        !lineVisibility.expense || lineVisibility.balance || lineVisibility.debt ? !lineVisibility.debt || lineVisibility.balance || lineVisibility.expense ? (anchorY = pt.y, lineVisibility.expense && ptExp && (anchorY = Math.min(anchorY, ptExp.y)), lineVisibility.debt && (anchorY = Math.min(anchorY, currentDebtTotalXY[idx].y, currentDebtShinhanXY[idx].y, currentDebtSCXY[idx].y))) : anchorY = Math.min(currentDebtTotalXY[idx].y, currentDebtShinhanXY[idx].y, currentDebtSCXY[idx].y) : anchorY = ptExp ? ptExp.y : pt.y;
        !lineVisibility.debt || lineVisibility.balance || lineVisibility.expense || (anchorY = currentDebtTotalXY[idx].y - 55);
        lineVisibility.expense && (ptExp && ptInc ? anchorY = Math.min(ptExp.y, ptInc.y) : ptExp ? anchorY = ptExp.y : ptInc && (anchorY = ptInc.y));
        
        var monthLbl = monthYearLabel(pt.date);
        var html = '';
        
        if (lineVisibility.expense && ptExp) {
        var expDeltaIsPos = ptExp.momDelta >= 0;
        var expDeltaVal = Math.abs(ptExp.momDelta);
        var expDeltaStr = expDeltaVal >= 1e9 ? (expDeltaVal/1e9).toFixed(3)+"B" : expDeltaVal >= 1e6 ? (expDeltaVal/1e6).toFixed(3)+"M" : expDeltaVal >= 1e3 ? (expDeltaVal/1e3).toFixed(3)+"K" : expDeltaVal.toFixed(0);
        var expDeltaText = (expDeltaIsPos ? "+" : "−") + expDeltaStr;
        
        html += '<div id="tooltip-month" class="tt-month" style="display:flex; justify-content:space-between; align-items:baseline;">' +
                '<span>' + monthLbl + '</span>' +
                '<span class="tt-delta" style="color:' + (expDeltaIsPos ? "#f87171" : "#2dd4bf") + '; font-size:11px; font-weight:500;"><i class="bi bi-basket"></i> ' + expDeltaText + '</span>' +
                '</div>';
        } else {
        html += '<div id="tooltip-month" class="tt-month">' + monthLbl + '</div>';
        }

        if (lineVisibility.balance) {
        var deltaIsPos = pt.momDelta >= 0;
        var deltaVal = Math.abs(pt.momDelta);
        var deltaStr = deltaVal >= 1e9 ? (deltaVal/1e9).toFixed(1)+"B" : deltaVal >= 1e6 ? (deltaVal/1e6).toFixed(1)+"M" : deltaVal >= 1e3 ? (deltaVal/1e3).toFixed(1)+"K" : deltaVal.toFixed(0);
        var deltaTxt = (deltaIsPos ? "+" : "−") + deltaStr;
        html += '<div id="tooltip-balance" style="display:flex; justify-content:space-between; align-items:baseline;">' +
                '<span>' + fmtFullTC(pt.balance) + '</span>' +
                '<span class="tt-delta ' + (deltaIsPos ? "pos" : "neg") + '" style="margin-left:3px;">' + " " + deltaTxt + '</span>' +
                '</div>';
                
        }

        if(lineVisibility.invest&&"undefined"!=typeof currentPts&&currentPts[idx]){var originalIdx=currentPts[idx].originalIndex,inv=-1!==originalIdx?investSeries[originalIdx]:{saving:0,stock:0,forex:0,crypto:0,gold:0,comp:0,total:0};if(inv){var items=[];if(inv.saving&&items.push({name:"Saving",val:inv.saving,formatVal:(inv.saving>=0?"":"-")+fmtShort(Math.abs(inv.saving)),color:"#d8b4fe"}),inv.stock&&items.push({name:"Stock",val:inv.stock,formatVal:(inv.stock>=0?"":"-")+fmtShort(Math.abs(inv.stock)),color:"#14b8a6"}),inv.forex&&items.push({name:"Forex",val:inv.forex,formatVal:(inv.forex>=0?"+":"-")+fmtShort(Math.abs(inv.forex)),color:"#eab308"}),inv.crypto&&items.push({name:"Crypto",val:inv.crypto,formatVal:(inv.crypto>=0?"":"-")+fmtShort(Math.abs(inv.crypto)),color:"#ca8a04"}),inv.gold&&items.push({name:"Gold",val:inv.gold,formatVal:(inv.gold>=0?"":"-")+fmtShort(Math.abs(inv.gold)),color:"#f97316"}),inv.comp&&items.push({name:"Comp",val:inv.comp,formatVal:(inv.comp>=0?"":"-")+fmtShort(Math.abs(inv.comp)),color:"#38bdf8"}),items.length>0){if(html+='<div style="margin-top:2px; padding-bottom:3px; font-size:11px;">',1===items.length)html+='<div><span style="color:'+items[0].color+';"><b>'+items[0].name+":</b> "+items[0].formatVal+"</span></div>";else{var summaryStr=items.map(function(it,i){return(0===i?"":it.val>=0?" + ":" ")+'<span style="color:'+it.color+';">'+it.name+": "+it.formatVal+"</span>"}).join(""),netTotalStr=fmtShort(inv.total);html+="<div>"+summaryStr+" = <b>"+netTotalStr+"</b></div>"}html+="</div>"}}}
        if(lineVisibility.expense){var debtAmt=new Date<new Date(2029,0,1)?32453e3:19793347,incAmt=ptInc?ptInc.amount:0,expAmt=ptExp?ptExp.amount:0,cashflow=incAmt-expAmt-debtAmt,cfIsPos=cashflow>=0,cfColor=cfIsPos?"#2dd4bf":"#f87171";html+='<div id="tooltip-cashflow-amt" style="margin-top:0px;font-weight:600;"><span style="color:#ccf244;">'+fmtShort(incAmt)+'</span> <span style="color:rgba(var(--k-255-255-255),0.6);">−</span> <span style="color:#f472b6;">'+fmtShort(expAmt)+'</span> <span style="color:rgba(var(--k-255-255-255),0.6);">−</span> <span style="color:rgb(var(--k-255-255-255));">'+fmtShort(debtAmt)+'</span> <span style="color:rgba(var(--k-255-255-255),0.6);">=</span> <span style="color:'+cfColor+';">'+(cfIsPos?"":"−")+fmtShort(Math.abs(cashflow))+'</span> <span style="color:'+cfColor+';"></span></div>'}
        if(lineVisibility.debt){var partsTC=[];0!==currentDebtShinhanXY[idx].amount&&partsTC.push('<span id="tooltip-debt" style="color:#60a5fa;font-weight:600;font-size:11px">'+fmtShort(currentDebtShinhanXY[idx].amount)+"</span>"),0!==currentDebtSCXY[idx].amount&&partsTC.push('<span id="tooltip-debt" style="color:#fbbf24;font-weight:600;font-size:11px">'+fmtShort(currentDebtSCXY[idx].amount)+"</span>"),partsTC.length>1&&partsTC.push("= "+fmtShort(currentDebtTotalXY[idx].amount)),partsTC.length&&(html+='<div id="tooltip-debt" style="margin-top:6px;font-weight:700;color:rgb(var(--k-255-255-255));font-size:11px">'+partsTC.join("  ")+"</div>")}

        // Show balance-overlay-group and refresh-row only when Balance chart is active
        var balanceOverlayGroup = document.getElementById('balance-overlay-group');
        var refreshRowEl = document.querySelector('.refresh-row');
        
        if (lineVisibility.balance && !lineVisibility.invest) {
            if (balanceOverlayGroup) balanceOverlayGroup.style.display = "flex";
            if (refreshRowEl) refreshRowEl.style.display = "flex";
        } else {
            if (balanceOverlayGroup) balanceOverlayGroup.style.display = "none";
            if (refreshRowEl) refreshRowEl.style.display = "none";
        }

        var refreshRowEl = document.querySelector('.refresh-row');
        if (refreshRowEl) {
        if (lineVisibility.balance && !lineVisibility.invest) {
            refreshRowEl.style.display = "flex";
        } else {
            refreshRowEl.style.display = "none";
        }
        }
        
        tooltip.innerHTML = html;
        var finalTop, tooltipH = tooltip.offsetHeight, chartH = wrapRect.height, anchorScreenY = anchorY * scaleY, topSafeMargin = 78;
        anchorScreenY - 12 - tooltipH < topSafeMargin ? (tooltip.classList.add("tt-below"), tooltip.classList.remove("tt-above"), finalTop = anchorScreenY + 12) : (tooltip.classList.add("tt-above"), tooltip.classList.remove("tt-below"), finalTop = anchorScreenY - 12 - tooltipH);
        lineVisibility.expense ? topSafeMargin = 80 : lineVisibility.debt && lineVisibility.balance ? topSafeMargin = 110 : lineVisibility.debt && (topSafeMargin = 145);
        finalTop = Math.max(topSafeMargin, Math.min(finalTop, chartH - tooltipH - 15));
        lineVisibility.expense && (finalTop = 70);
        var tooltipW = tooltip.offsetWidth, chartW = wrapRect.width, rawLeft = pt.x * scaleX, halfW = tooltipW / 2, minLeft = halfW + 4, maxLeft = chartW - halfW - 4, clampedLeft = Math.max(minLeft, Math.min(rawLeft, maxLeft));
        tooltip.style.left = clampedLeft + "px", tooltip.style.top = finalTop + "px";
      }
    }

    !function(){var chartWrap=document.getElementById("chart-wrap");function nearestIndexFromClientX(clientX){var rect=chartWrap.getBoundingClientRect(),svgX=(clientX-rect.left)/rect.width*VB_W,plotW=VB_W-PAD_LEFT-PAD_RIGHT,frac=(svgX-PAD_LEFT)/plotW;return frac=Math.max(0,Math.min(1,frac)),Math.round(frac*(currentXY.length-1))}chartWrap.addEventListener("mousemove",function(e){currentXY.length&&showPointAt(nearestIndexFromClientX(e.clientX))}),chartWrap.addEventListener("mouseleave",function(){currentXY.length&&showPointAt(getDefaultHoverIndex())}),chartWrap.addEventListener("touchstart",function(e){currentXY.length&&showPointAt(nearestIndexFromClientX(e.touches[0].clientX))},{passive:!0}),chartWrap.addEventListener("touchmove",function(e){currentXY.length&&showPointAt(nearestIndexFromClientX(e.touches[0].clientX))},{passive:!0})}();
    document.querySelectorAll(".range-btn").forEach(function(btn){btn.addEventListener("click",function(){document.querySelectorAll(".range-btn").forEach(b=>b.classList.remove("active")),this.classList.add("active"),this.scrollIntoView({behavior:"smooth",inline:"center",block:"nearest"}),renderChartTC(this.dataset.range)});const selector=document.getElementById("range-selector");selector.addEventListener("wheel",function(e){e.preventDefault(),selector.scrollLeft+=e.deltaY},{passive:!1})});
    var balanceVisible=!0;function updateBalanceVisibility(){[{el:document.getElementById("balance-val"),mask:"*********"},{el:document.getElementById("balance-usd"),mask:"*********"},{el:document.getElementById("amt-hl"),mask:"*********"},{el:document.getElementById("tooltip-balance"),mask:"*********"},{el:document.getElementById("tooltip-gain"),mask:"*********"},{el:document.getElementById("tooltip-month"),mask:"*********"}].forEach(function(item){var el=item.el;el&&(balanceVisible?el.dataset.realHtml&&el.innerHTML===item.mask&&(el.innerHTML=el.dataset.realHtml):el.innerHTML!==item.mask&&(el.dataset.realHtml=el.innerHTML,el.innerHTML=item.mask))})}document.addEventListener("click",function(event){var balanceValEl=document.getElementById("balance-overlay-group");balanceValEl&&(event.target===balanceValEl||balanceValEl.contains(event.target))&&(balanceVisible=!balanceVisible,updateBalanceVisibility())});
    document.getElementById("balance-toggle-area").addEventListener("click",function(){balanceVisible=!balanceVisible,updateBalanceVisibility()});
    window.addEventListener("resize", function(){ if (fullSeries.length) renderChartTC(currentRangeTC); });
    document.addEventListener("DOMContentLoaded",function(){const ranges=["-2y","-1y","-6m","-3m","today","+3m","+6m","+1y","+2y","max"];let currentIndex=ranges.indexOf("today");const rangeLabel=document.getElementById("range-label"),dropdownBtn=document.getElementById("rangeDropdownBtn"),dropdownMenu=document.getElementById("rangeDropdownMenu"),options=document.querySelectorAll(".range-option");function updateRangeSelection(newRange){currentIndex=ranges.indexOf(newRange),-1===currentIndex&&(currentIndex=ranges.indexOf("today"));const selectedOpt=document.querySelector(`.range-option[data-range="${newRange}"]`);rangeLabel&&selectedOpt&&(rangeLabel.textContent=selectedOpt.textContent),options.forEach(opt=>{opt.dataset.range===newRange?(opt.classList.add("active"),opt.style.background="rgba(255,255,255,0.1)"):(opt.classList.remove("active"),opt.style.background="transparent")}),dropdownMenu.style.display="none","undefined"!=typeof currentRangeTC&&(currentRangeTC=newRange),"function"==typeof renderChartTC&&renderChartTC(newRange)}dropdownBtn.addEventListener("click",function(e){e.stopPropagation();const isVisible="block"===dropdownMenu.style.display;dropdownMenu.style.display=isVisible?"none":"block"}),document.addEventListener("click",function(){dropdownMenu&&(dropdownMenu.style.display="none")}),options.forEach(function(option){option.addEventListener("click",function(e){e.preventDefault();updateRangeSelection(this.dataset.range)}),option.addEventListener("mouseenter",function(){this.classList.contains("active")||(this.style.background="rgba(255,255,255,0.05)")}),option.addEventListener("mouseleave",function(){this.classList.contains("active")||(this.style.background="transparent")})});const btnPrev=document.getElementById("range-prev");btnPrev&&btnPrev.addEventListener("click",function(e){e.stopPropagation(),currentIndex>0&&(currentIndex--,updateRangeSelection(ranges[currentIndex]))});const btnNext=document.getElementById("range-next");btnNext&&btnNext.addEventListener("click",function(e){e.stopPropagation(),currentIndex<ranges.length-1&&(currentIndex++,updateRangeSelection(ranges[currentIndex]))})});
    document.querySelectorAll(".line-toggle-btn").forEach(function(btn){btn.addEventListener("click",function(){var line=this.dataset.line;lineVisibility[line]=!lineVisibility[line],"expense"===line&&lineVisibility.expense?(lineVisibility.balance=!1,lineVisibility.debt=!1,lineVisibility.invest=!1):"invest"===line&&lineVisibility.invest?(lineVisibility.balance=!1,lineVisibility.expense=!1,lineVisibility.debt=!1):("balance"===line&&lineVisibility.balance||"debt"===line&&lineVisibility.debt)&&(lineVisibility.expense=!1,lineVisibility.invest=!1),lineVisibility.balance||lineVisibility.expense||lineVisibility.debt||lineVisibility.invest||(lineVisibility[line]=!0),document.querySelectorAll(".line-toggle-btn").forEach(function(b){var l=b.dataset.line;b.classList.toggle("active",!!lineVisibility[l])}),fullSeries.length&&animateChartSwitchTC(function(){renderChartTC(currentRangeTC)})})});
    function animateLineReveal(pathEl,duration){if(duration=duration||700,pathEl.getAttribute("stroke-dasharray")){var targetOpacity=pathEl.getAttribute("opacity")||pathEl.style.opacity||"1";return pathEl.style.opacity="0",void requestAnimationFrame(function(){pathEl.style.transition="opacity "+duration+"ms ease-out",pathEl.style.opacity=targetOpacity})}try{var len=pathEl.getTotalLength();pathEl.style.transition="none",pathEl.setAttribute("stroke-dasharray",len),pathEl.setAttribute("stroke-dashoffset",len),pathEl.getBoundingClientRect(),pathEl.style.transition="stroke-dashoffset "+duration+"ms ease-out",pathEl.style.strokeDashoffset="0"}catch(e){}}
    function buildSharpPathTC(pts){if(!pts||!pts.length)return{line:"",area:""};for(var first=pts[0],last=pts[pts.length-1],lineCmds=["M",first.x.toFixed(2),first.y.toFixed(2)],i=1;i<pts.length;i++)lineCmds.push("L",pts[i].x.toFixed(2),pts[i].y.toFixed(2));var lineD=lineCmds.join(" "),bottomY=(VB_H-PAD_BOTTOM).toFixed(2);return{line:lineD,area:lineD+" L "+last.x.toFixed(2)+" "+bottomY+" L "+first.x.toFixed(2)+" "+bottomY+" Z"}}
    
    /* ══ DETAIL TAB ══ */
    var CSV_EXPENSE = "sheet://csv?output=csv&gid=1324702331";
    var allExpanded=!1,monthlyBudget=0,currentExpense=0,lastExpense=0;

    function buildRing(label, spent, budget, iconUrl, hideOnMobile, gids) {
      var item = document.createElement("div");
      item.className = "ring-item", hideOnMobile && (item.dataset.hideOnMobile = "1"), item.dataset.gids = gids.join(",");
      var isMobile = window.innerWidth < 401,
          displayLabel = label;
      (label.includes("Family") ? displayLabel = "Family" : label.includes("Bills") ? displayLabel = "Bills & Ins." : label.includes("Rental") ? displayLabel = "Rental" : label.includes("Food") && (displayLabel = "Groceries"));
      var pct=budget>0?Math.min(100,spent/budget*100):0,displayPct=budget>0?spent/budget*100:0,ringPct=Math.min(displayPct,100),circ=2*Math.PI*28,dash=ringPct/100*circ,gap=circ-dash,baseColor=ringColor(pct),remain=budget-spent,remCls=remain<0?"over":remain<.2*budget?"low":"ok",remText=remain>=0?fmtK(remain)+" left":fmtK(Math.abs(remain))+" over",ringIcoEl=null;
      iconUrl && 0 === iconUrl.indexOf("http") && ((ringIcoEl = document.createElement("img")).className = "ring-icon", ringIcoEl.src = iconUrl, ringIcoEl.onerror = function() {
          this.style.display = "none"
      });
      var ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 80 80"),svg.className="ring-svg";var initRingSz=isMobile?"calc(13*var(--vw,1vw))":"calc(6*var(--vw,1vw))";svg.style.width=initRingSz,svg.style.height=initRingSz;var gradId="grad-"+Math.random().toString(36).substr(2,9),defs=document.createElementNS(ns,"defs"),realPct=budget>0?spent/budget*100:0,gradColors="";
      gradColors = realPct > 100 ? '<stop offset="0%" stop-color="#fff" /><stop offset="100%" stop-color="#ff0055" />' : realPct > 90 ? '<stop offset="0%" stop-color="#14b8a6" /><stop offset="50%" stop-color="#f97316" />' : realPct > 80 ? '<stop offset="0%" stop-color="#14b8a6" /><stop offset="70%" stop-color="#eab308" />' : `<stop offset="0%" stop-color="#008080" /><stop offset="100%" stop-color="${baseColor}" />`, defs.innerHTML = `<linearGradient id="${gradId}" x1="0%" y1="100%" x2="100%" y2="0%">${gradColors}</linearGradient>`, svg.appendChild(defs);
      var bg = document.createElementNS(ns, "circle");
      bg.setAttribute("cx", 40), bg.setAttribute("cy", 40), bg.setAttribute("r", 28), bg.setAttribute("fill", "rgba(0, 0, 0, 0.1)"), bg.setAttribute("stroke", "rgba(255,255,255,0.08)"), bg.setAttribute("stroke-width", 8), svg.appendChild(bg);
      var fg = document.createElementNS(ns, "circle");
      fg.setAttribute("cx", 40), fg.setAttribute("cy", 40), fg.setAttribute("r", 28), fg.setAttribute("fill", "none"), fg.setAttribute("stroke", `url(#${gradId})`), fg.setAttribute("stroke-width", 8), fg.setAttribute("stroke-linecap", "round"), fg.setAttribute("stroke-dasharray", dash + " " + gap), fg.setAttribute("stroke-dashoffset", "0"), fg.setAttribute("transform", "rotate(-90 40 40)"), svg.appendChild(fg);
      var pctTxt = document.createElementNS(ns, "text");
      pctTxt.setAttribute("x", "40"), pctTxt.setAttribute("y", "41"), pctTxt.setAttribute("text-anchor", "middle"), pctTxt.setAttribute("dominant-baseline", "middle"), pctTxt.setAttribute("fill", "#fff"), pctTxt.setAttribute("font-size", "18"), pctTxt.setAttribute("font-family", "JetBrains Mono"), pctTxt.setAttribute("font-weight", "600"), pctTxt.textContent = Math.round(displayPct) + "%", svg.appendChild(pctTxt);
      var lblEl = document.createElement("div");
      lblEl.className = "ring-label", lblEl.textContent = displayLabel;
      var remEl = document.createElement("div");
      return remEl.className = "ring-remain " + remCls, remEl.textContent = remText, item.appendChild(svg), ringIcoEl && item.appendChild(ringIcoEl), item.appendChild(lblEl), item.appendChild(remEl), item.addEventListener("click", function() {
          var alreadySel = this.classList.contains("selected"),
          gids2 = (this.dataset.gids || "").split(",").filter(function(g) {
              return g
          });
          document.querySelectorAll(".ring-item.selected").forEach(function(r2) {
          r2.classList.remove("selected")
          }), alreadySel ? (document.querySelectorAll(".main-row.ring-highlighted").forEach(function(r) {
          r.classList.remove("ring-highlighted")
          }), gids2.forEach(function(gid) {
          var mainRow = document.querySelector(".main-row[data-id='" + gid + "']");
          if (mainRow) {
              mainRow.dataset.open = "0";
              var chev2 = document.getElementById("chev-" + gid);
              chev2 && (chev2.className = "chevron bi bi-chevron-right"), document.querySelectorAll(".sub-row[data-group='" + gid + "']").forEach(function(s) {
              s.classList.remove("visible")
              })
          }
          })) : (this.classList.add("selected"), document.querySelectorAll(".main-row.ring-highlighted").forEach(function(r) {
          r.classList.remove("ring-highlighted")
          }), gids2.forEach(function(gid) {
          var mainRow = document.querySelector(".main-row[data-id='" + gid + "']");
          if (mainRow) {
              mainRow.classList.add("ring-highlighted"), mainRow.dataset.open = "1";
              var chev2 = document.getElementById("chev-" + gid);
              chev2 && (chev2.className = "chevron bi bi-chevron-down"), document.querySelectorAll(".sub-row[data-group='" + gid + "']").forEach(function(s) {
              s.classList.add("visible")
              })
          }
          }))
      }), item
    }
    var DETAIL_SHEET_URL = GOOGLE_SHEET_CSV_URL + "1492221762";
    var cachedTxData = null; 
            
    function renderTxRows(subCatName,containerEl){containerEl.innerHTML="";var cleanStr=function(str){return(str||"").toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g,"").replace(/\s+/g," ").trim()},targetName=cleanStr(subCatName),filtered=cachedTxData.filter(function(tx){if(cleanStr(tx.subCat)!==targetName)return!1;if(!tx.date)return!1;var d=new Date(tx.date);return!isNaN(d.getTime())&&d.getFullYear()===monthPickerState.selectedYear&&d.getMonth()===monthPickerState.selectedMonth});0!==filtered.length?filtered.forEach(function(tx){var row=document.createElement("div");row.className="tx-detail-row";var shortDay="";if(tx.date){var parts=tx.date.split(" ")[0].split(/[\/\-\.]/);if(parts.length>=2){var dayPart=parts[1];parts[0].length>2&&(dayPart=parts[2]),dayPart&&1===dayPart.length&&(dayPart="0"+dayPart),shortDay=dayPart||""}}var iconHtml;iconHtml=tx.iconUrl&&0===tx.iconUrl.indexOf("http")?`<img src="${tx.iconUrl}" class="cat-ico" style="width:calc(3*var(--vw,1vw)); height:calc(3*var(--vw,1vw)); margin-right:calc(1*var(--vw,1vw)); border-radius:50%; object-fit:cover; flex-shrink:0;" onerror="this.outerHTML='<div class=&quot;cat-ico-fb&quot; style=&quot;width:calc(3*var(--vw,1vw)); height:calc(3*var(--vw,1vw)); font-size:calc(1.6*var(--vw,1vw)); margin-right:calc(1*var(--vw,1vw)); flex-shrink:0;&quot;>&bull;</div>'">`:'<div class="cat-ico-fb" style="width:calc(3*var(--vw,1vw)); height:calc(3*var(--vw,1vw)); font-size:calc(1.6*var(--vw,1vw)); margin-right:calc(1*var(--vw,1vw)); flex-shrink:0;">&bull;</div>',row.innerHTML=`\n            <div class="td-desc">\n                ${iconHtml}\n                <span class="td-detail">${tx.detail?cleanDetail(tx.detail):"—"}</span>\n            </div>\n            <div class="td-amt">${fmtK(tx.amount)}</div>\n            <div class="td-date">\n                ${shortDay?`<span class="tx-date-badge">${shortDay}</span>`:"—"}\n            </div>\n            `,containerEl.appendChild(row)}):containerEl.innerHTML="<div class='tx-detail-row'><div class='td-desc' style='color:rgba(var(--k-255-255-255),0.4)'>No transactions found</div></div>"}
    function fetchTransactionDetails(subCatName,containerEl){cachedTxData?renderTxRows(subCatName,containerEl):(containerEl.innerHTML="<div class='tx-detail-row'><div class='td-desc'>Loading details...</div></div>",fetch(DETAIL_SHEET_URL).then(res=>res.text()).then(text=>{var lines=text.split(/\r?\n/);cachedTxData=[];for(var skippedRows=0,i=1;i<lines.length;i++)if(lines[i].trim()){var cols=parseCsvRow(lines[i]);cols.length>=9?cachedTxData.push({date:cols[2],subCat:cols[4],detail:cols[6],cleanDetail:cols[6]||"",amount:parseNum(cols[5]),iconUrl:cols[8]}):skippedRows++}renderTxRows(subCatName,containerEl)}).catch(err=>{containerEl.innerHTML="<div class='tx-detail-row'><div class='td-desc'>Error loading data</div></div>",console.error("Fetch error:",err)}))}
    function toggleSubCategoryTx(subRowEl,subCatName){var nextEl=subRowEl.nextSibling;if(!(nextEl&&nextEl.classList&&nextEl.classList.contains("tx-details-container"))){var container=document.createElement("div");container.className="tx-details-container",subRowEl.parentNode.insertBefore(container,nextEl),nextEl=container}nextEl.classList.contains("visible")?(nextEl.classList.remove("visible"),subRowEl.classList.remove("visible-tx")):(nextEl.classList.add("visible"),subRowEl.classList.add("visible-tx"),fetchTransactionDetails(subCatName,nextEl))}
    function makeIcon(iconUrl,fallback){if(iconUrl&&0===iconUrl.indexOf("http")){var img=document.createElement("img");return img.className="cat-ico",img.src=iconUrl,img.onerror=(fb=fallback,function(){var d=document.createElement("div");d.className="cat-ico-fb",d.textContent=fb||"•",this.parentNode.replaceChild(d,this)}),img}var fb,d=document.createElement("div");return d.className="cat-ico-fb",d.textContent=iconUrl||fallback||"•",d}
    document.getElementById("expand-btn").addEventListener("click",function(){allExpanded=!allExpanded,this.innerHTML=allExpanded?'<i class="bi bi-chevron-up"></i> Collapse All':'<i class="bi bi-chevron-down"></i> Expand All',allExpanded?document.querySelectorAll(".main-row").forEach(function(r){r.classList.add("ring-highlighted")}):(document.querySelectorAll(".main-row.ring-highlighted").forEach(function(r){r.classList.remove("ring-highlighted")}),document.querySelectorAll(".ring-item.selected").forEach(function(r){r.classList.remove("selected")}),closeAllTxDetails()),document.querySelectorAll(".sub-row").forEach(function(s){allExpanded?s.classList.add("visible"):s.classList.remove("visible")}),document.querySelectorAll(".main-row").forEach(function(r){r.dataset.open=allExpanded?"1":"0"}),document.querySelectorAll(".chevron").forEach(function(c){c.textContent=(allExpanded,"")})});
    
    const GRID_COLS = () => (window.innerWidth < 1024 ? "4.4fr 1.5fr 1.5fr 1.3fr" : "5.4fr 1.5fr 1.5fr 1.4fr");
    const SUB_TO_MAIN_MAP = { Electricity: "Bills & Insurances", Water: "Bills & Insurances", Internet: "Bills & Insurances", Phone: "Bills & Insurances", Subscriptions: "Bills & Insurances", Service: "Bills & Insurances", Paperwork: "Bills & Insurances", Insurance: "Bills & Insurances", Healthcare: "Bills & Insurances", Groceries: "Food & Beverage", Restaurant: "Food & Beverage", "Coffee shop": "Food & Beverage", Withdraw: "Food & Beverage", Lottery: "Shop & Travel", Shopping: "Shop & Travel", "Plant&Flower": "Shop & Travel", Cosmetic: "Shop & Travel", Electronic: "Shop & Travel", Cinema: "Shop & Travel", "Study & Others": "Shop & Travel", Travel: "Shop & Travel", Mommy: "Family", "Dad & Bro": "Family", Brother: "Family", "Anh ban than": "Family", Friends: "Family", Cat: "Family" };
    const EXCLUDED_LABELS = ["Insurance & Health", "Bills & Subscription"];
    const isExcludedLabel = (l) => l && EXCLUDED_LABELS.some((ex) => ex.trim().toLowerCase() === l.trim().toLowerCase());

    var categoryExpandState = { "Bills & Insurances": true, "Family & Pets": false };
    const isCategoryExpanded = (c) => !!Object.prototype.hasOwnProperty.call(categoryExpandState, c) && categoryExpandState[c];
    const toggleCategoryExpand = (c) => { categoryExpandState[c] = !isCategoryExpanded(c); };

    function applyRowGrid(el){el&&(el.style.display="grid",el.style.gridTemplateColumns=GRID_COLS(),el.style.alignItems="center",el.style.columnGap="6px")}function buildColHdr(){var hdr=document.getElementById("col-hdr");hdr&&(hdr.innerHTML="",hdr.style.fontSize="13px",applyRowGrid(hdr),[["Category","bi-list","left"],["Previous","bi-clock-history","right"],["Current","bi-cash","right"],["","bi-droplet-half","right"]].forEach(function([t,ico,align]){var d=document.createElement("div");d.className="ch",d.style.textAlign=align,d.style.whiteSpace="nowrap",d.innerHTML=`<i class="bi ${ico}" style="margin-right:4px;font-size:12px"></i>${t}`,hdr.appendChild(d)}))}function buildCatRow(item,isSub,gid){var row=document.createElement("div");row.className="cat-row"+(isSub?" sub-row":" main-row"),isSub?row.dataset.group=gid:(row.dataset.id=gid,row.dataset.open="0"),applyRowGrid(row);var p=pctInfo(item.curr,item.last),nameCell=document.createElement("div");nameCell.className="name-cell",nameCell.style.minWidth="0",nameCell.style.overflow="hidden",nameCell.innerHTML=`<span class="chevron ${isSub?"sub-chev ":""}bi bi-chevron-right" ${isSub?'style="font-size:calc(2.5*var(--vw,1vw))"':""}></span>`,nameCell.appendChild(makeIcon(item.icon,item.name?item.name.charAt(0):"•"));var nameSpan=document.createElement("span");nameSpan.className="cat-name",nameSpan.textContent=item.name,nameCell.appendChild(nameSpan);var makeNum=(txt,cls,extraStyle="")=>{var el=document.createElement("div");return el.className=cls,el.style.cssText=`text-align:right;white-space:nowrap;${extraStyle}`,el.textContent=txt,el},lastEl=makeNum(item.last?fmtK(item.last):"—","amt-val last-amt-val","opacity:.65;font-size:.9em;"),amtEl=makeNum(item.curr?fmtK(item.curr):"—","amt-val last-amt-val","opacity:.65;font-size:.9em;"),pctEl=document.createElement("div");return pctEl.className="pct-val "+p.cls,pctEl.style.cssText="text-align:right;white-space:nowrap;",pctEl.innerHTML=p.html,row.append(nameCell,lastEl,amtEl,pctEl),isSub?row.addEventListener("click",function(e){e.stopPropagation(),toggleSubCategoryTx(row,item.name)}):row.addEventListener("click",function(){var isOpen="1"===this.dataset.open;this.dataset.open=isOpen?"0":"1";var chev2=document.getElementById("chev-"+gid);chev2&&(chev2.className="bi "+(isOpen?"bi-chevron-right":"bi-chevron-down")),document.querySelectorAll(".sub-row[data-group='"+gid+"']").forEach(function(s){s.classList.toggle("visible",!isOpen),isOpen&&s.classList.contains("visible-tx")&&toggleSubCategoryTx(s,"")})}),row}function findSheetRowForMonth(year,month){var target=String(month+1).padStart(2,"0")+"/"+String(year).slice(-2);return sheetData.find(r=>r[0]===target)||null}
    function renderCatListByMonth(containerEl){containerEl.innerHTML="";var filtered=cachedTxData.filter(tx=>{if(!tx.date)return!1;var d=new Date(tx.date);return!isNaN(d.getTime())&&d.getFullYear()===monthPickerState.selectedYear&&d.getMonth()===monthPickerState.selectedMonth});filtered.length?filtered.forEach(function(tx){var row=document.createElement("div"),shortDay="";if(row.className="tx-detail-row",tx.date){var parts=tx.date.split(" ")[0].split(/[\/\-\.]/);if(parts.length>=2){var dayPart=parts[0].length>2?parts[2]:parts[1];shortDay=dayPart?dayPart.padStart(2,"0"):""}}var iconHtml=tx.iconUrl&&0===tx.iconUrl.indexOf("http")?`<img src="${tx.iconUrl}" class="cat-ico" style="width:calc(5*var(--vw,1vw));height:calc(5*var(--vw,1vw));margin-right:calc(1*var(--vw,1vw))" onerror="this.style.display='none'">`:'<div class="cat-ico-fb" style="width:calc(5*var(--vw,1vw));height:calc(5*var(--vw,1vw));font-size:calc(1.8*var(--vw,1vw));margin-right:calc(1*var(--vw,1vw))">&bull;</div>';row.innerHTML=`<div class="td-desc">${iconHtml}<span class="td-detail">${tx.detail?cleanDetail(tx.cleanDetail):"—"}</span></div><div class="td-amt">${fmtK(tx.amount)}</div><div class="td-empty"></div><div class="td-date">${shortDay?`<span class="tx-date-badge">${shortDay}</span>`:"—"}</div>`,containerEl.appendChild(row)}):containerEl.innerHTML="<div class='tx-detail-row'><div class='td-desc' style='color:rgba(var(--k-255-255-255),0.4)'>No transactions found</div></div>"}function renderCategoryGroups(groupedData,parentContainer){parentContainer.innerHTML="",Object.keys(groupedData).forEach(function(catName){var catItems=groupedData[catName],isExpanded=isCategoryExpanded(catName),catHeaderEl=document.createElement("div");catHeaderEl.className="cat-group-header",catHeaderEl.style.cssText="cursor:pointer;display:flex;justify-content:space-between;align-items:center;padding:8px 12px;",catHeaderEl.innerHTML=`<div style="display:flex;align-items:center;gap:8px;font-weight:600"><i class="bi ${isExpanded?"bi-chevron-down":"bi-chevron-right"} cat-chevron"></i><span>${catName}</span></div><div style="font-weight:600">${fmtK(catItems.totalAmount)}</div>`;var subItemsContainer=document.createElement("div");subItemsContainer.className="cat-subitems-container",subItemsContainer.style.display=isExpanded?"block":"none",renderCatListByMonthItems(subItemsContainer,catItems.transactions),catHeaderEl.addEventListener("click",function(){toggleCategoryExpand(catName);var open=isCategoryExpanded(catName);subItemsContainer.style.display=open?"block":"none";var icon=catHeaderEl.querySelector(".cat-chevron");icon&&(icon.className="bi cat-chevron "+(open?"bi-chevron-down":"bi-chevron-right"))}),parentContainer.append(catHeaderEl,subItemsContainer)})}
    function renderCatListForMonth() {
      var list = document.getElementById("cat-list");
      if (!list) return;
      list.innerHTML = "";

      var currentRow = findSheetRowForMonth(monthPickerState.selectedYear, monthPickerState.selectedMonth);
      if (!currentRow) {
        list.innerHTML = "<div class='cat-row'><div class='name-cell' style='color:rgba(var(--k-255-255-255),0.4)'>No data for this month</div></div>";
        buildColHdr();
        if (typeof applyLayout === "function") applyLayout();
        window.__detAltRender && window.__detAltRender();
        return;
      }

      var prevMonth = monthPickerState.selectedMonth === 0 ? 11 : monthPickerState.selectedMonth - 1;
      var prevYear = monthPickerState.selectedMonth === 0 ? monthPickerState.selectedYear - 1 : monthPickerState.selectedYear;
      var prevRow = findSheetRowForMonth(prevYear, prevMonth);

      var makeItem = (idx, label) => ({
        idx,
        name: label,
        icon: iconURLs[idx] || "",
        curr: Math.abs(currentRow[idx] || 0),
        last: prevRow ? Math.abs(prevRow[idx] || 0) : 0
      });

      var mains = [];
      for (var idx = 3; idx <= 9; idx++) if (headers[idx] && !isExcludedLabel(headers[idx])) mains.push({ ...makeItem(idx, headers[idx]), subs: [] });
      for (var idx2 = 10; idx2 <= 36; idx2++) {
        var label2 = headers[idx2];
        if (label2 && !isExcludedLabel(label2)) {
          var subItem = makeItem(idx2, label2);
          var parentMain = mains.find((m) => m.name === SUB_TO_MAIN_MAP[label2]) || mains[mains.length - 1];
          if (parentMain) parentMain.subs.push(subItem);
        }
      }

      mains.forEach(function (m, i) {
        if (m.curr !== 0 || m.last !== 0) {
          var gid = "cm" + i, mainRowEl = buildCatRow(m, false, gid);
          var chevEl = mainRowEl.querySelector(".chevron:not(.sub-chev)");
          if (chevEl) chevEl.id = "chev-" + gid;
          list.appendChild(mainRowEl);
          m.subs.forEach(function (s) { if (s.curr !== 0 || s.last !== 0) list.appendChild(buildCatRow(s, true, gid)); });
        }
      });

      mains.forEach(function (m, i) {
        var mn = m.name.toLowerCase();
        if (["food", "shop", "travel", "bill", "insurance"].some((k) => mn.includes(k))) {
          var gid = "cm" + i, mRow = document.querySelector(".main-row[data-id='" + gid + "']");
          if (mRow) {
            mRow.dataset.open = "1";
            mRow.classList.add("ring-highlighted");
            var chev = document.getElementById("chev-" + gid);
            if (chev) chev.className = "bi bi-chevron-down";
            document.querySelectorAll(".sub-row[data-group='" + gid + "']").forEach((s) => s.classList.add("visible"));
          }
        }
      });

      buildColHdr();
      buildRingsForMonth(mains);
      if (typeof applyLayout === "function") applyLayout();
      window.__detAltRender && window.__detAltRender();
    }
    
    var cachedBudgetMap = null;
    function fetchBudgetMap(callback){cachedBudgetMap?callback(cachedBudgetMap):fetch(CSV_EXPENSE+"&t="+Date.now(),{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.text()}).then(function(text){for(var lines=text.split("\n"),rows=[],i=0;i<lines.length;i++)rows.push(parseCsvRow(lines[i]));function g(ri,col){var ci=col.toUpperCase().charCodeAt(0)-65;return rows[ri]&&rows[ri][ci]||""}function n(ri,col){return parseNum(g(ri,col))}for(var budgetMap={},bi=1;bi<=8;bi++){var bn=g(bi,"B"),bv=n(bi,"C");bn&&(budgetMap[bn.toLowerCase().trim()]=bv)}cachedBudgetMap=budgetMap,callback(budgetMap)}).catch(function(err){console.error("Budget fetch error:",err),callback({})})}function buildRingsForMonth(mains){fetchBudgetMap(function(budgetMap){mains.forEach(function(m){var key=m.name.toLowerCase().trim();if(void 0!==budgetMap[key])m.budget=budgetMap[key];else for(var bk in budgetMap)if(key.indexOf(bk)>=0||bk.indexOf(key)>=0){m.budget=budgetMap[bk];break}void 0===m.budget&&(m.budget=0)});var ringsWrap=document.getElementById("rings-wrap");if(ringsWrap){ringsWrap.innerHTML="";var billsSpent=0,billsBudget=0,billsIcon="",billsGids=[];if(mains.forEach(function(m,i){var gid="cm"+i,mn=m.name.toLowerCase(),isRental=mn.indexOf("rental")>=0||mn.indexOf("rent")>=0;if(mn.indexOf("bill")>=0||mn.indexOf("insurance")>=0||mn.indexOf("health")>=0)return billsSpent+=m.curr,billsBudget+=m.budget,billsGids.push(gid),void(billsIcon||(billsIcon=m.icon));if(m.budget>0){var ringEl=buildRing(m.name,m.curr,m.budget,m.icon,isRental,[gid]);ringEl.addEventListener("click",function(){var matchedIdx=headers.findIndex(function(h){return h&&h.trim().toLowerCase()===m.name.trim().toLowerCase()});matchedIdx>=0&&"function"==typeof selectCategory&&selectCategory(matchedIdx,m.name,m.icon,!0)}),ringsWrap.appendChild(ringEl)}}),billsBudget>0||billsSpent>0){var billsRingEl=buildRing("Bills & Insurance",billsSpent,billsBudget,billsIcon,!1,billsGids);billsRingEl.addEventListener("click",function(){var matchedIdx=headers.findIndex(function(h){if(!h)return!1;var hl=h.trim().toLowerCase();return hl.indexOf("bill")>=0||hl.indexOf("insurance")>=0||hl.indexOf("health")>=0});matchedIdx>=0&&"function"==typeof selectCategory&&selectCategory(matchedIdx,"Bills & Insurance",billsIcon,!0)}),ringsWrap.appendChild(billsRingEl)}"function"==typeof applyLayout&&applyLayout()}})}function loadCatListForMonth(){if("undefined"!=typeof sheetData&&sheetData&&sheetData.length>0)renderCatListForMonth();else{fetchSheetCSV();var checkInterval=setInterval(function(){"undefined"!=typeof sheetData&&sheetData&&sheetData.length>0&&(clearInterval(checkInterval),renderCatListForMonth())},100)}}function closeAllTxDetails(){document.querySelectorAll(".tx-details-container.visible").forEach(function(container){container.classList.remove("visible");var prevSibling=container.previousElementSibling;prevSibling&&prevSibling.classList.remove("visible-tx")})}function filterCatListByMonth(){closeAllTxDetails(),loadCatListForMonth()}
    var monthPickerState = {
        selectedYear: new Date().getFullYear(),
        selectedMonth: new Date().getMonth(), // 0-indexed
        fullPickerViewYear: new Date().getFullYear()
    };

    var MONTH_ABBR = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

    /* ===== Detail tab: Card / Table / Performance toggle ===== */
    (function(){
      var mode = "card";
      function monthRow(y, m){ var d = new Date(y, m, 1); return findSheetRowForMonth(d.getFullYear(), d.getMonth()); }
      function buildGroups(){
        var mains = [];
        for (var i = 3; i <= 9; i++) if (headers[i] && !isExcludedLabel(headers[i])) mains.push({ idx: i, name: headers[i], icon: iconURLs[i] || "", subs: [] });
        for (var j = 10; j <= 36; j++) {
          var l = headers[j];
          if (l && !isExcludedLabel(l)) {
            var par = mains.find(function(m){ return m.name === SUB_TO_MAIN_MAP[l]; }) || mains[mains.length - 1];
            par && par.subs.push({ idx: j, name: l, icon: iconURLs[j] || "" });
          }
        }
        return mains;
      }
      function val(row, idx){ return row ? Math.abs(Number(row[idx]) || 0) : 0; }
      function groupVal(row, g){ return val(row, g.idx); }
      function delta(curr, base){
        if (!base) return { html: "\u2014", cls: "flat", amt: "" };
        var pct = (curr - base) / Math.abs(base) * 100;
        var amt = curr - base;
        if (Math.abs(pct) < 0.5) return { html: "\u00b10%", cls: "flat", amt: "" };
        var up = pct > 0;
        return { html: '<i class="bi bi-caret-' + (up ? "up" : "down") + '-fill"></i>' + Math.abs(pct).toFixed(0) + "%", cls: up ? "up" : "down", amt: (up ? "+" : "\u2212") + fmtK(Math.abs(amt)) };
      }
      function iconEl(item){ var w = document.createElement("span"); w.className = "dv-ico"; w.appendChild(makeIcon(item.icon, item.name ? item.name.charAt(0) : "\u2022")); return w; }
      function esc(t){ return String(t).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
      function shortName(n){ var t = String(n).split(/\s*(?:&|\band\b)\s*/i)[0].trim() || String(n); return t.length > 12 ? t.slice(0, 11) + "\u2026" : t; }

      function renderTable(host, y, m, groups){
        var icons = [];
        function ico(o){ icons.push(o); return '<span class="dv-ico" data-k="' + (icons.length - 1) + '"></span>'; }
        var cols = [];
        for (var k = 5; k >= 0; k--) { var d = new Date(y, m - k, 1); cols.push({ y: d.getFullYear(), m: d.getMonth(), row: findSheetRowForMonth(d.getFullYear(), d.getMonth()) }); }
        var html = '<div class="dv-scroll"><table class="dv-table"><thead><tr><th class="dv-first">Category</th>' + cols.map(function(c){ return "<th>" + MONTH_ABBR[c.m] + "<small>'" + String(c.y).slice(-2) + "</small></th>"; }).join("") + "</tr></thead><tbody>";
        var totals = cols.map(function(){ return 0; });
        groups.forEach(function(g, gi){
          var vals = cols.map(function(c){ return groupVal(c.row, g); });
          if (!vals.some(function(v){ return v; })) return;
          vals.forEach(function(v, i){ totals[i] += v; });
          var mx = Math.max.apply(null, vals);
          html += '<tr class="dv-main" data-g="' + gi + '"><td class="dv-first"><span class="dv-chev bi bi-chevron-right"></span>' + ico(g) + '<span class="dv-name" data-gi="' + gi + '" title="' + esc(g.name) + '">' + esc(shortName(g.name)) + "</span></td>" + vals.map(function(v, i){ return '<td class="' + (v && v === mx && vals.length > 1 ? "dv-max" : "") + (i === vals.length - 1 ? " dv-cur" : "") + '">' + (v ? fmtK(v) : "\u2014") + "</td>"; }).join("") + "</tr>";
          g.subs.forEach(function(sb){
            var sv = cols.map(function(c){ return val(c.row, sb.idx); });
            if (!sv.some(function(v){ return v; })) return;
            html += '<tr class="dv-sub" data-g="' + gi + '"><td class="dv-first">' + ico(sb) + '<span class="dv-name" title="' + esc(sb.name) + '">' + esc(shortName(sb.name)) + "</span></td>" + sv.map(function(v, i){ return '<td class="' + (i === sv.length - 1 ? "dv-cur" : "") + '">' + (v ? fmtK(v) : "\u2014") + "</td>"; }).join("") + "</tr>";
          });
        });
        html += '<tr class="dv-total"><td class="dv-first">Total</td>' + totals.map(function(v, i){ return '<td class="' + (i === totals.length - 1 ? "dv-cur" : "") + '">' + (v ? fmtK(v) : "\u2014") + "</td>"; }).join("") + "</tr></tbody></table></div>";
        host.innerHTML = html;
        host.querySelectorAll(".dv-ico").forEach(function(el){ var o = icons[+el.dataset.k]; o && el.appendChild(makeIcon(o.icon, o.name ? o.name.charAt(0) : "\u2022")); });
        var sc = host.querySelector(".dv-scroll"); sc && (sc.scrollLeft = sc.scrollWidth);
      }

      function bindExpand(host){
        host.querySelectorAll("tr.dv-main").forEach(function(tr){
          tr.addEventListener("click", function(){
            var open = tr.classList.toggle("open");
            var chev = tr.querySelector(".dv-chev");
            chev && (chev.className = "dv-chev bi " + (open ? "bi-chevron-down" : "bi-chevron-right"));
            host.querySelectorAll('tr.dv-sub[data-g="' + tr.dataset.g + '"]').forEach(function(s){ s.classList.toggle("show", open); });
          });
        });
      }

      function apply(){
        var tg = document.getElementById("det-view-toggle"), host = document.getElementById("det-alt-view");
        if (!tg || !host) return;
        tg.querySelectorAll("button").forEach(function(b){ var on = b.dataset.v === mode; b.style.background = on ? "rgb(var(--k-55-65-81))" : "transparent"; b.style.color = on ? "rgb(var(--k-255-255-255))" : "#94a3b8"; });
        var card = mode === "card";
        document.body.classList.toggle("det-alt", !card);
        host.style.display = card ? "none" : "block";
        if (card) return;
        if (typeof sheetData === "undefined" || !sheetData || !sheetData.length) { host.innerHTML = '<div class="dv-empty">Loading...</div>'; return; }
        var y = monthPickerState.selectedYear, m = monthPickerState.selectedMonth, groups = buildGroups();
        if (!monthRow(y, m)) { host.innerHTML = '<div class="dv-empty">No data for this month</div>'; return; }
        renderTable(host, y, m, groups);
        bindExpand(host);
      }
      window.__detAltRender = function(){ mode !== "card" && apply(); };
      var exb = document.getElementById("expand-btn");
      exb && exb.addEventListener("click", function(){
        if (mode === "card") return;
        var open = /Collapse/i.test(exb.textContent || "");
        document.querySelectorAll("#det-alt-view tr.dv-main").forEach(function(tr){
          tr.classList.toggle("open", open);
          var chev = tr.querySelector(".dv-chev"); chev && (chev.className = "dv-chev bi " + (open ? "bi-chevron-down" : "bi-chevron-right"));
          document.querySelectorAll('#det-alt-view tr.dv-sub[data-g="' + tr.dataset.g + '"]').forEach(function(sr){ sr.classList.toggle("show", open); });
        });
      });
      window.setDetailView = function(v){ mode = v; apply(); };
      document.addEventListener("click", function(e){
        var b = e.target.closest && e.target.closest("#det-view-toggle button");
        b && window.setDetailView(b.dataset.v);
      });
    })();
    function expenseNavigateMonth(delta){var newMonth=monthPickerState.selectedMonth+delta,newYear=monthPickerState.selectedYear;newMonth>11?(newMonth=0,newYear++):newMonth<0&&(newMonth=11,newYear--);var today=new Date,isFuture=newYear>today.getFullYear()||newYear===today.getFullYear()&&newMonth>today.getMonth();delta>0&&isFuture||(monthPickerState.selectedMonth=newMonth,monthPickerState.selectedYear=newYear,expenseUpdateMonthPickerLabel(),"function"==typeof filterCatListByMonth&&filterCatListByMonth())}function expenseUpdateMonthPickerLabel(){var label=document.getElementById("month-picker-label");label&&(label.textContent=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][monthPickerState.selectedMonth]+" "+monthPickerState.selectedYear);var leftBtn=document.querySelector(".mp-btn-prev");leftBtn&&(leftBtn.disabled=!1,leftBtn.style.opacity="1",leftBtn.style.cursor="pointer",leftBtn.style.pointerEvents="auto");var today=new Date,isAtCurrent=monthPickerState.selectedYear===today.getFullYear()&&monthPickerState.selectedMonth===today.getMonth(),rightBtn=document.querySelector(".mp-btn-next");rightBtn&&(rightBtn.disabled=isAtCurrent,rightBtn.style.opacity=isAtCurrent?"0.3":"1",rightBtn.style.cursor=isAtCurrent?"not-allowed":"pointer",rightBtn.style.pointerEvents=isAtCurrent?"none":"auto")}function expenseToggleMonthPickerFull(e){e.stopPropagation();var popup=document.getElementById("month-picker-full"),isOpen=popup.classList.contains("open");if(document.querySelectorAll(".month-picker-full, .col-menu").forEach(function(m){m.classList.remove("open")}),!isOpen){var rect=e.currentTarget.getBoundingClientRect();popup.style.top=rect.bottom+6+"px",popup.style.left=rect.left+"px",popup.classList.add("open"),monthPickerState.fullPickerViewYear=monthPickerState.selectedYear,expenseRenderMonthPickerFullGrid()}}function expenseRenderMonthPickerFullGrid(){var yearLabel=document.getElementById("mpf-year-label"),grid=document.getElementById("mpf-grid");if(yearLabel&&grid){yearLabel.textContent=monthPickerState.fullPickerViewYear,grid.innerHTML="";for(var fullNames=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],today=new Date,m=0;m<12;m++){var cell=document.createElement("div");cell.className="mpf-month-cell";var isFuture=monthPickerState.fullPickerViewYear>today.getFullYear()||monthPickerState.fullPickerViewYear===today.getFullYear()&&m>today.getMonth();m===today.getMonth()&&monthPickerState.fullPickerViewYear===today.getFullYear()&&cell.classList.add("current-month"),m===monthPickerState.selectedMonth&&monthPickerState.fullPickerViewYear===monthPickerState.selectedYear&&cell.classList.add("selected"),isFuture&&cell.classList.add("disabled"),cell.textContent=fullNames[m],isFuture||function(monthIdx){cell.addEventListener("click",function(e){e.stopPropagation(),monthPickerState.selectedMonth=monthIdx,monthPickerState.selectedYear=monthPickerState.fullPickerViewYear,expenseUpdateMonthPickerLabel(),document.getElementById("month-picker-full").classList.remove("open"),filterCatListByMonth()})}(m),grid.appendChild(cell)}}}function expenseMpfNavigateYear(delta,e){e.stopPropagation(),monthPickerState.fullPickerViewYear+=delta,expenseRenderMonthPickerFullGrid()}
    function toggleMonthPickerFull(e){e.stopPropagation();var popup=document.getElementById("month-picker-full"),isOpen=popup.classList.contains("open");if(document.querySelectorAll(".month-picker-full, .col-menu").forEach(function(m){m.classList.remove("open")}),!isOpen){var rect=e.currentTarget.getBoundingClientRect();popup.style.top=rect.bottom+6+"px",popup.style.left=rect.left+"px",popup.classList.add("open"),monthPickerState.fullPickerViewYear=monthPickerState.selectedYear,renderMonthPickerFullGrid()}}function renderMonthPickerFullGrid(){var yearLabel=document.getElementById("mpf-year-label"),grid=document.getElementById("mpf-grid");if(yearLabel&&grid){yearLabel.textContent=monthPickerState.fullPickerViewYear,grid.innerHTML="";for(var fullNames=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],today=new Date,m=0;m<12;m++){var cell=document.createElement("div");cell.className="mpf-month-cell";var isFuture=monthPickerState.fullPickerViewYear>today.getFullYear()||monthPickerState.fullPickerViewYear===today.getFullYear()&&m>today.getMonth();m===today.getMonth()&&monthPickerState.fullPickerViewYear===today.getFullYear()&&cell.classList.add("current-month"),m===monthPickerState.selectedMonth&&monthPickerState.fullPickerViewYear===monthPickerState.selectedYear&&cell.classList.add("selected"),isFuture&&cell.classList.add("disabled"),cell.textContent=fullNames[m],isFuture||function(monthIdx){cell.addEventListener("click",function(e){e.stopPropagation(),monthPickerState.selectedMonth=monthIdx,monthPickerState.selectedYear=monthPickerState.fullPickerViewYear,updateMonthPickerLabel(),document.getElementById("month-picker-full").classList.remove("open"),filterCatListByMonth()})}(m),grid.appendChild(cell)}}}function mpfNavigateYear(delta,e){e.stopPropagation(),monthPickerState.fullPickerViewYear+=delta,renderMonthPickerFullGrid()}
    document.addEventListener("click",function(){document.querySelectorAll(".month-picker-full").forEach(function(m){m.classList.remove("open")})}),document.addEventListener("DOMContentLoaded",function(){expenseUpdateMonthPickerLabel(),"function"==typeof loadCatListForMonth&&loadCatListForMonth()});

    
    function fetchSheetCSV(){var csvUrl="sheet://csv?output=csv&gid=1608160084&t="+Date.now();fetch(csvUrl,{cache:"no-store"}).then(function(response){if(!response.ok)throw new Error("HTTP "+response.status);return response.text()}).then(function(text){parseCSVData(text)}).catch(function(err){console.error("Widget load error:",err);var msgEl=document.getElementById("det-msg");msgEl&&(msgEl.style.display="block",msgEl.textContent="Chart Error: "+err.message)})}function parseCSVLine(line){for(var values=[],currentVal="",inQuotes=!1,i=0;i<line.length;i++){var char=line.charAt(i);'"'===char&&'"'===line.charAt(i+1)?(currentVal+='"',i++):'"'===char?inQuotes=!inQuotes:","!==char||inQuotes?currentVal+=char:(values.push(currentVal.trim()),currentVal="")}return values.push(currentVal.trim()),values}function parseCSVData(csvText){const lines=csvText.trim().split(/\r?\n/);if(lines.length<3)return;iconURLs=parseCSVLine(lines[0]),headers=parseCSVLine(lines[1]),buildCustomCategoryDropdown(headers,iconURLs);const now=new Date,currentYear=now.getFullYear()%100,currentMonth=now.getMonth()+1;sheetData=[],lines.slice(2).forEach(line=>{const parsedRow=parseCSVLine(line),dateStr=parsedRow[0];if(!dateStr)return;let isFuture=!1;if(dateStr.includes("/")){const parts=dateStr.split("/"),m=parseInt(parts[0],10),y=parseInt(parts[1],10);isNaN(m)||isNaN(y)||(y>currentYear||y===currentYear&&m>currentMonth)&&(isFuture=!0)}if(isFuture)return;const rowObj={0:dateStr};parsedRow.forEach((cellVal,idx)=>{if(0!==idx)if(cellVal){let clean=cellVal.replace(/[\$,\s]/g,"");clean.startsWith("(")&&clean.endsWith(")")&&(clean="-"+clean.slice(1,-1));const num=parseFloat(clean);rowObj[idx]=isNaN(num)?0:num}else rowObj[idx]=0}),sheetData.push(rowObj)}),renderWidget()}
    function buildCustomCategoryDropdown(colHeaders,urls){const menu=document.getElementById("dropdownMenu");menu.innerHTML="";const excludedLabels=["Insurance & Health","Bills & Subscription","Dad & Bro"];function isExcluded(label){return label&&excludedLabels.some(ex=>label.trim().toLowerCase()===ex.trim().toLowerCase())}const categories=[];categories.push({idx:2,label:colHeaders[2]||"Total Expense",icon:urls[2]||"",type:"total"}),colHeaders.forEach((label,idx)=>{!label||idx<3||idx>=3&&idx<=8&&!isExcluded(label)&&categories.push({idx,label,icon:urls[idx]||"",type:"main"})}),colHeaders.forEach((label,idx)=>{!label||idx<9||isExcluded(label)||categories.push({idx,label,icon:urls[idx]||"",type:"sub"})});let currentGroup="";categories.forEach(item=>{if("main"===item.type&&"main"!==currentGroup){currentGroup="main";const divider=document.createElement("hr");divider.className="dropdown-divider",menu.appendChild(divider)}else if("sub"===item.type&&"sub"!==currentGroup){currentGroup="sub";const divider=document.createElement("hr");divider.className="dropdown-divider",menu.appendChild(divider)}const itemEl=document.createElement("div");if(itemEl.className="dropdown-item "+(item.idx===selectedColIdx?"selected":""),itemEl.onclick=()=>selectCategory(item.idx,item.label,item.icon),item.icon){const img=document.createElement("img");img.src=item.icon,img.className="cat-icon",img.alt="",itemEl.appendChild(img)}const span=document.createElement("span");span.textContent=item.label,itemEl.appendChild(span),menu.appendChild(itemEl)}),selectCategory(selectedColIdx,categories[0].label,categories[0].icon,!1)}
    function selectCategory(colIdx,label,iconUrl,shouldRender=!0){selectedColIdx=colIdx;const selectedLabel=document.getElementById("selectedLabel"),selectedIcon=document.getElementById("selectedIcon");selectedLabel.textContent=label,iconUrl?(selectedIcon.src=iconUrl,selectedIcon.style.display="block"):selectedIcon.style.display="none",document.querySelectorAll(".dropdown-item").forEach(el=>{el.classList.remove("selected")}),closeDropdown(),shouldRender&&renderWidget()}function toggleDropdown(event){event&&event.stopPropagation();const menu=document.getElementById("dropdownMenu"),dropdown=document.getElementById("customDropdown");menu&&dropdown&&(menu.classList.toggle("show"),dropdown.classList.toggle("open"))}function closeDropdown(){const menu=document.getElementById("dropdownMenu"),dropdown=document.getElementById("customDropdown");menu&&menu.classList.remove("show"),dropdown&&dropdown.classList.remove("open")}
    function handleCategoryChange(val){selectedColIdx=parseInt(val,10),renderWidget()}function updateView(range,btn){currentRange=range,document.querySelectorAll(".segment-btn").forEach(b=>b.classList.remove("active")),btn.classList.add("active"),renderWidget()}document.addEventListener("click",function(e){const wrap=document.querySelector(".category-select-wrap");wrap&&!wrap.contains(e.target)&&closeDropdown()}),document.addEventListener("click",function(e){const selectWrap=document.querySelector(".category-select-wrap");selectWrap&&!selectWrap.contains(e.target)&&closeDropdown()}),document.addEventListener("keydown",function(e){"Escape"===e.key&&closeDropdown()}),document.addEventListener("click",e=>{const wrap=document.querySelector(".category-select-wrap");wrap&&!wrap.contains(e.target)&&closeDropdown()});
    function formatShortCurrency(value){const absVal=Math.abs(value),sign=value<0?"-":"";return absVal>=1e6?sign+"$"+(absVal/1e6).toFixed(1)+"M":absVal>=1e3?sign+"$"+(absVal/1e3).toFixed(1)+"k":sign+"$"+absVal.toFixed(0)}
    function formatValue(val){const num=parseFloat(val)||0,sign=num>0?"+":"";return window.innerWidth<=1e3?Math.abs(num)>=1e6?(num/1e6).toFixed(1)+"M₫":Math.abs(num)>=1e3?(num/1e3).toFixed(1)+"K₫":num.toFixed(1)+" ₫":Math.round(num).toLocaleString("vi-VN")+"₫"}
    function renderSVGLineChart(chartLabels, rawLabels, currentValues, baselineValues) {
        const chartWrapper = document.querySelector('.chart-wrapper');
        let container = document.getElementById('expenseChart');if (!container) return;

        if (!container && chartWrapper) {container = chartWrapper;}
        const width = container.clientWidth || 320;
        const height = 90;const paddingX = 0;const paddingTop = 0;const paddingBottom = 0;const maxVal = Math.max(...currentValues, ...baselineValues, 1);
        const rect = container.getBoundingClientRect();

        container.setAttribute('width', width);
        container.setAttribute('height', height);

        if (!container.dataset.resizeInitialized && window.ResizeObserver) {
          container.dataset.resizeInitialized = "true";
          const resizeObserver = new ResizeObserver(entries => {
            for (let entry of entries) {
              if (entry.contentRect.width > 0) {
                renderSVGLineChart(chartLabels, rawLabels, currentValues, baselineValues);
              }
            }
          });
          if (chartWrapper) resizeObserver.observe(chartWrapper);
        }
        function getX(i,total){return total<=1?width/2:paddingX+i/(total-1)*(width-2*paddingX)}
        function getY(val){const usableHeight=height-paddingTop-paddingBottom;return height-paddingBottom-val/maxVal*usableHeight}
        function createSmoothPath(values){if(!values||0===values.length)return"";let d=`M ${getX(0,values.length)},${getY(values[0])}`;for(let i=0;i<values.length-1;i++){const x1=getX(i+1,values.length),y1=getY(values[i+1]);d+=` L ${x1},${y1}`}return d}
        
        const currentPathD=createSmoothPath(currentValues),baselinePathD=createSmoothPath(baselineValues),lastIdx=currentValues.length-1,lastX=getX(lastIdx,currentValues.length),lastY=getY(currentValues[lastIdx]),firstX=getX(0,currentValues.length),areaPathD=`${currentPathD} L ${lastX},${height-paddingBottom} L ${firstX},${height-paddingBottom} Z`,xCoords=currentValues.map((_,i)=>getX(i,currentValues.length));

        // find the highest point in currentValues
        let highestIdx = 0;
        for (let i = 1; i < currentValues.length; i++) {
            if (currentValues[i] > currentValues[highestIdx]) highestIdx = i;
        }
        const highestX = getX(highestIdx, currentValues.length);
        const highestY = getY(currentValues[highestIdx]);
        const highestValFormatted = formatValue(currentValues[highestIdx]);

        // Current month is the last element
        const currentIdx = lastIdx;
        const currentX = lastX;
        const currentY = lastY;
        const currentValFormatted = formatValue(currentValues[currentIdx]);

        // Badge X offsets
        const highestBadgeX = highestIdx === 0 ? highestX + 8 : highestX - 25;
        const currentBadgeX = currentIdx === currentValues.length - 1 ? currentX - 58 : currentX - 25;
        const badgeW=54,badgeH=18,padSide=4,padTop=Math.max(4,paddingTop-22),padBottom=height-paddingBottom-18-4;function clampX(x){return Math.max(4,Math.min(width-54-4,x))}function clampY(y){return Math.max(padTop,Math.min(padBottom,y))}function isOverlap(ax,ay,bx,by,gapX=6,gapY=4){return!(ax+54+gapX<bx||bx+54+gapX<ax||ay+18+gapY<by||by+18+gapY<ay)}let finalHighestX=clampX(highestBadgeX??highestX-27),finalHighestY=clampY(highestY-18-8),finalCurrentX=clampX(currentBadgeX??currentX-27),finalCurrentY=clampY(currentY-18-8);if(isOverlap(finalHighestX,finalHighestY,finalCurrentX,finalCurrentY)){const belowY=clampY(currentY+10);if(isOverlap(finalHighestX,finalHighestY,finalCurrentX,belowY)){const shiftRightX=clampX(finalHighestX+54+6),shiftLeftX=clampX(finalHighestX-54-6);finalCurrentX=Math.abs(shiftRightX-(currentX-27))<=Math.abs(shiftLeftX-(currentX-27))?shiftRightX:shiftLeftX}else finalCurrentY=belowY}
        let html = `
        <div id="svgChartWrap" style="position: relative; width: 100%; height: ${height}px; user-select: none; touch-action: none;">
            <svg width="100%" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" style="display: block; overflow: visible;">
            <defs>
                <linearGradient id="pinkStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stop-color="#ff528e" stop-opacity="0" />
                    <stop offset="12%" stop-color="#ff528e" stop-opacity="1" />
                    <stop offset="88%" stop-color="#e0407b" stop-opacity="1" />
                    <stop offset="100%" stop-color="#e0407b" stop-opacity="0" />
                </linearGradient>
                <linearGradient id="pinkArea" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="rgba(255, 82, 142, 0.35)" />
                <stop offset="100%" stop-color="rgba(24, 25, 40, 0.0)" />
                </linearGradient>
            </defs>

            <path d="${areaPathD}" fill="url(#pinkArea)" />

            <!-- Animated Baseline Path -->
            <path class="svg-anim-path-base" d="${baselinePathD}" fill="none" stroke="rgba(142, 144, 166, 0.55)" stroke-width="1" />

            <!-- Animated Main Expense Path -->
            <path class="svg-anim-path-main" d="${currentPathD}" fill="none" stroke="url(#pinkStroke)" stroke-width="2" stroke-linejoin="miter" stroke-linecap="butt" />

            <line id="svgHoverLine" x1="0" y1="${paddingTop - 10}" x2="0" y2="${height - paddingBottom}" 
                    stroke="rgba(255, 255, 255, 0.4)" stroke-width="1.5" stroke-dasharray="4 4" style="display: none;" />
            <circle id="svgActiveBaseCircle" cx="0" cy="0" r="4.5" fill="#8e90a6" stroke="#ffffff" stroke-width="2" style="display: none;" />

            <!-- Highest value marker -->
            <circle cx="${highestX}" cy="${highestY}" r="3" fill="none" stroke="#ff528e" stroke-width="2" />
            <g id="svgHighestBadge" transform="translate(${finalHighestX}, ${finalHighestY})" style="cursor: pointer;">
                <rect x="0" y="0" width="${badgeW}" height="${badgeH}" rx="6" fill="#e11d74" fill-opacity="0.92"/>
                <text x="${badgeW / 2}" y="13" fill="#ffffff" font-family="'DM Sans', sans-serif" font-size="10" font-weight="bold" text-anchor="middle">${highestValFormatted}</text>
            </g>

            <!-- Current month marker with live effect -->
            <circle class="svg-live-pulse" cx="${currentX}" cy="${currentY}" r="5" fill="#ff528e" stroke="#ffffff" stroke-width="2.5" />
            <g id="svgCurrentBadge" transform="translate(${finalCurrentX}, ${finalCurrentY})" style="cursor: pointer;">
                <rect x="0" y="0" width="${badgeW}" height="${badgeH}" rx="6" fill="#ff528e" fill-opacity="0.92"/>
                <text x="${badgeW / 2}" y="13" fill="#ffffff" font-family="'DM Sans', sans-serif" font-size="10" font-weight="bold" text-anchor="middle">${currentValFormatted}</text>
            </g>

            </svg>
            <div id="svgTooltip" style="display: none; position: absolute; top: 0; left: 0; pointer-events: none;
            background: rgba(var(--k-255-255-255),0.85); backdrop-filter: blur(4px); color: #181928; padding: 6px 10px; border-radius: 10px;
            box-shadow: 0 6px 18px rgba(0,0,0,0.35); font-family: 'DM Sans', sans-serif; font-size: 11px;
            z-index: 50; transform: translate(-50%, -110%); white-space: nowrap;">
            <div id="svgTooltipTitle" style="font-weight: normal; font-size: 10px; color: #666; text-align: center; margin-bottom: 2px;"></div>
            <div style="display: flex; align-items: center; gap: 6px; font-weight: bold;">
                <span style="width: 6px; height: 6px; border-radius: 50%; background: #ff528e; display: inline-block;"></span>
                <span id="svgTooltipCurr"></span>
            </div>
            <div id="svgTooltipBaseRow" style="display: flex; align-items: center; gap: 6px; font-size: 10px; color: #777; margin-top: 1px;">
                <span style="width: 6px; height: 6px; border-radius: 50%; background: #8e90a6; display: inline-block;"></span>
                <span id="svgTooltipBase"></span>
            </div>
            </div>
            <div style="display: flex; justify-content: space-between; position: absolute; bottom: 5px; left: ${paddingX}px; right: ${paddingX}px; pointer-events: none;">
            ${chartLabels.map(lbl => `<span style="font-size: 11px; color: #8e90a6; font-family: 'DM Sans', sans-serif;">${lbl}</span>`).join('')}
            </div>
        </div>
        `;
        container.innerHTML = html;

        // Line paths stroke-dasharray animation
        const mainPath = container.querySelector('.svg-anim-path-main');
        const basePath = container.querySelector('.svg-anim-path-base');

        if (mainPath) {
            const length = mainPath.getTotalLength();
            mainPath.style.strokeDasharray = length;
            mainPath.style.strokeDashoffset = length;
            mainPath.style.animation = 'svgDrawLine 0.9s cubic-bezier(0.16, 1, 0.3, 1) forwards';
        }

        if (basePath) {
            const length = basePath.getTotalLength();
            basePath.style.strokeDasharray = length;
            basePath.style.strokeDashoffset = length;
            basePath.style.animation = 'svgDrawLine 1.1s cubic-bezier(0.16, 1, 0.3, 1) forwards';
        }

        const wrap=document.getElementById("svgChartWrap"),hoverLine=document.getElementById("svgHoverLine"),activeBaseCircle=document.getElementById("svgActiveBaseCircle"),tooltip=document.getElementById("svgTooltip"),tooltipTitle=document.getElementById("svgTooltipTitle"),tooltipCurr=document.getElementById("svgTooltipCurr"),tooltipBase=document.getElementById("svgTooltipBase"),highestBadge=document.getElementById("svgHighestBadge"),currentBadge=document.getElementById("svgCurrentBadge");
        function handleMove(e){const rect=wrap.getBoundingClientRect(),mouseX=(e.touches?e.touches[0].clientX:e.clientX)-rect.left;let nearestIdx=0,minDistance=Math.abs(mouseX-xCoords[0]);for(let i=1;i<xCoords.length;i++){const dist=Math.abs(mouseX-xCoords[i]);dist<minDistance&&(minDistance=dist,nearestIdx=i)}const targetX=xCoords[nearestIdx],targetYCurr=getY(currentValues[nearestIdx]),targetYBase=getY(baselineValues[nearestIdx]),currVal=currentValues[nearestIdx],baseVal=baselineValues[nearestIdx];hoverLine.setAttribute("x1",targetX),hoverLine.setAttribute("x2",targetX),hoverLine.style.display="block",activeBaseCircle.setAttribute("cx",targetX),activeBaseCircle.setAttribute("cy",targetYBase),activeBaseCircle.style.display="block",tooltipTitle.innerText=rawLabels[nearestIdx]||chartLabels[nearestIdx]||"",tooltipCurr.innerText=`Current: ${formatValue(currVal)}`,tooltipBase.innerText=`Baseline: ${formatValue(baseVal)}`,tooltip.style.display="block";let clampX=Math.max(45,Math.min(targetX,rect.width-45));const highestPointY=Math.min(targetYCurr,targetYBase);tooltip.style.left=clampX+"px",tooltip.style.top=Math.max(highestPointY-8,35)+"px",highestBadge&&(highestBadge.style.opacity=nearestIdx===highestIdx?"1":"0.2"),currentBadge&&(currentBadge.style.opacity=nearestIdx===currentIdx?"1":"0.2")}function handleLeave(){hoverLine&&(hoverLine.style.display="none"),activeBaseCircle&&(activeBaseCircle.style.display="none"),tooltip&&(tooltip.style.display="none"),highestBadge&&(highestBadge.style.opacity="1"),currentBadge&&(currentBadge.style.opacity="1")}
        
        wrap.addEventListener("mousemove",handleMove);
        wrap.addEventListener("mouseleave",handleLeave);
        wrap.addEventListener("touchmove",handleMove,{passive:!0});
        wrap.addEventListener("touchend",handleLeave);
    }

    function renderWidget() {
        if (!sheetData || sheetData.length === 0) return;
        var activeData=sheetData.slice();"6M"===currentRange?activeData=activeData.slice(-6):"Year"===currentRange&&(activeData=activeData.slice(-12));for(var rawLabels=[],currentValues=[],i=0;i<activeData.length;i++){var d=activeData[i];rawLabels.push(d[0]?String(d[0]).trim():"");var val=Number(d[selectedColIdx]);currentValues.push(isNaN(val)?0:Math.abs(val))}


        var currentFullYear = new Date().getFullYear();
        var baselineFullYear = currentFullYear - 1;
        var baselineYearSuffix = String(baselineFullYear).slice(-2);

        for(var baselineValues=[],j=0;j<rawLabels.length;j++){var label=rawLabels[j],valBaseline=0;if(label&&-1!==label.indexOf("/"))for(var monthStr=label.split("/")[0].trim(),targetBaselineLabel=monthStr+"/"+baselineYearSuffix,k=0;k<sheetData.length;k++){var rowLabel=sheetData[k][0]?String(sheetData[k][0]).trim():"";if(rowLabel===targetBaselineLabel){var rawBaselineVal=Number(sheetData[k][selectedColIdx]);valBaseline=isNaN(rawBaselineVal)?0:Math.abs(rawBaselineVal);break}}baselineValues.push(valBaseline)}

        for(var formattedChartLabels=[],l=0;l<rawLabels.length;l++){var lbl=rawLabels[l];if(-1!==lbl.indexOf("/")){var parts=lbl.split("/"),monthNum=parseInt(parts[0].trim(),10);if(1===monthNum||0===l)formattedChartLabels.push(lbl);else{var mStr=String(monthNum);formattedChartLabels.push(1===mStr.length?"0"+mStr:mStr)}}else formattedChartLabels.push(lbl)}

        var totalCurr = 0; for (var c = 0; c < currentValues.length; c++) totalCurr += currentValues[c];
        var avgCurr = currentValues.length > 0 ? totalCurr / currentValues.length : 0;

        var totalBaseline = 0; for (var b = 0; b < baselineValues.length; b++) totalBaseline += baselineValues[b];
        var avgBaseline = baselineValues.length > 0 ? totalBaseline / baselineValues.length : 0;

        var currEl = document.getElementById('currPeriodVal'); var prevEl = document.getElementById('prevPeriodVal');
        if(currEl&&(currEl.innerHTML=formatCurrencyResponsive(avgCurr)),prevEl&&(prevEl.innerHTML=formatCurrencyResponsive(avgBaseline)),rawLabels.length>0){var currSub=document.getElementById("currPeriodSub"),prevSub=document.getElementById("prevPeriodSub");currSub&&(currSub.innerText=rawLabels[rawLabels.length-1]||"For Now"),prevSub&&(prevSub.innerText="Same Period "+baselineFullYear)}


        var prevLabelEl = document.getElementById("prevPeriodLabel");
        if (prevLabelEl) prevLabelEl.innerText = baselineFullYear + " Avg Baseline";

        requestAnimationFrame(function() {
        renderSVGLineChart(formattedChartLabels, rawLabels, currentValues, baselineValues);
        });
    }

    function updateHeaderDisplay(currVal,prevVal,currSub,prevSub){document.getElementById("currPeriodVal").innerHTML=formatCurrencyResponsive(currVal),document.getElementById("prevPeriodVal").innerHTML=formatCurrencyResponsive(prevVal),document.getElementById("currPeriodSub").innerText=currSub,document.getElementById("prevPeriodSub").innerText=prevSub}
    function formatCurrencyResponsive(val){return window.innerWidth>400?Math.round(val).toLocaleString("vi-VN")+'<span class="unit"> ₫</span>':val>=1e6?(val/1e6).toFixed(2)+'<span class="unit">M ₫</span>':val>=1e3?(val/1e3).toFixed(0)+'<span class="unit">K ₫</span>':Math.round(val).toLocaleString("en-US")+'<span class="unit">₫</span>'}
    window.addEventListener("resize",()=>{sheetData.length>0&&renderWidget()});
    function loadFallbackData(){const dummyVals=[182e5,214e5,195e5,24e6,221e5,285e5,31e6];sheetData=["01/26","02/26","03/26","04/26","05/26","06/26","07/26"].map((lbl,idx)=>({0:lbl,2:dummyVals[idx]})),renderWidget()}

    /* ══ OVERVIEW TAB ══ */
    var CA_CSV_BI   = "sheet://csv?output=csv&gid=311369594";
    var CA_CSV_DNUT = "sheet://csv?output=csv&gid=1134096431";
    var CA_CSV_DRILL = "sheet://csv?output=csv&gid=1997456175";
    var CA_PALETTE  = [
        {from:"rgba(255,255,255,2.5)",to:"rgba(255,255,255,0.95)",solid:"rgba(255,255,255,0.85)",glow:"rgba(255,255,255,0.1)",id:"cag0"},
        {from:"#FFB6C1",to:"#FF8FA3",solid:"#FFB6C1",glow:"rgba(255,182,193,0.4)",id:"cag1"},
        {from:"#FF69B4",to:"#e0408a",solid:"#FF69B4",glow:"rgba(255,105,180,0.4)",id:"cag2"}
    ];
    var caActiveIdx=null, caGlobalData=[], caTab1Cache=[];var caActiveDataset = [];

    function caFmt(v){var a=Math.abs(v),s=v<0?"\u2212":"";if(a>=1e9)return s+"\u20ab"+(a/1e9).toFixed(1)+"B";if(a>=1e6)return s+"\u20ab"+(a/1e6).toFixed(1)+"M";if(a>=1e3)return s+"\u20ab"+Math.round(a/1e3)+"K";return s+"\u20ab"+Math.round(a);}
    function caFmtSh(v){var a=Math.abs(v);return(v<0?"\u2212":"")+"\u0111"+(a>=1e9?(a/1e9).toFixed(1)+"B":a>=1e6?(a/1e6).toFixed(1)+"M":a>=1e3?Math.round(a/1e3)+"K":String(Math.round(a)));}
    function caFmtSgn(v){var a=Math.abs(v),s=a>=1e9?(a/1e9).toFixed(1)+"B":a>=1e6?(a/1e6).toFixed(1)+"M":a>=1e3?(a/1e3).toFixed(1)+"K":String(Math.round(a));return(v<0?"-":"+")+s;}
    function caStrip(str){return str.replace(/\p{Emoji}/gu,"").trim();}
    function caSocial(n){return caStrip(n).toUpperCase().indexOf("SOCIAL")>=0;}
    function caCSV(row){var cols=[],cur="",q=false;for(var i=0;i<row.length;i++){var ch=row[i];if(ch==='"')q=!q;else if(ch===","&&!q){cols.push(cur);cur="";}else cur+=ch;}cols.push(cur);return cols;}
    function caNum(s){if(!s)return NaN;s=s.trim();if(s.charAt(0)==="("&&s.charAt(s.length-1)===")") s="-"+s.slice(1,-1);s=s.replace(/[^\d.\-]/g,"");return parseFloat(s);}
    function caArc(cx,cy,r,sa,ea){var toR=function(a){return(a-90)*Math.PI/180;};var x1=cx+r*Math.cos(toR(sa)),y1=cy+r*Math.sin(toR(sa)),x2=cx+r*Math.cos(toR(ea)),y2=cy+r*Math.sin(toR(ea));return"M "+x1+" "+y1+" A "+r+" "+r+" 0 "+((ea-sa)>180?1:0)+" 1 "+x2+" "+y2;}
    function caFmtFull(v){var a=Math.abs(v);return(v<0?"−":"")+"₫"+Math.round(a).toLocaleString("en-US")}
    function caSetCenter(l,v){var cl=document.getElementById("ca-center-label"),cv=document.getElementById("ca-center-val");if(cl)cl.textContent=l;if(cv)cv.textContent=v;}
    function caHighlight(idx,selectedName,selectedVal){caActiveIdx=idx;var data=caActiveDataset||[];document.querySelectorAll(".ca-seg").forEach(function(el){var segIdx=parseInt(el.getAttribute("data-index"),10),isMatch=null!==idx&&segIdx===idx;el.style.opacity=null===idx||isMatch?"1":"0.2",el.setAttribute("stroke-width",isMatch?"32":"28")}),document.querySelectorAll(".ca-list-row").forEach(function(el,i){el.classList.toggle("ca-dimmed",null!==idx&&i!==idx)});var filterTerm="",filterDisplayLabel="";if(null===idx){var totalVal=data.reduce(function(s,d){return s+(d.val||0)},0),centerLabel="undefined"!=typeof caActiveTab&&"income"===caActiveTab?"Incomes":"Expenses",formattedVal=(totalVal<0?"-":"")+caFmtSh(Math.abs(totalVal));caSetCenter(centerLabel,formattedVal),filterTerm="all",filterDisplayLabel="All"}else if(void 0!==selectedName&&void 0!==selectedVal){var cleanSelectedName=selectedName.replace(/[^\x00-\x7F]/g,"").replace(/\bPNL\b/gi,"").trim(),formattedSelectedVal=(selectedVal<0?"-":"")+caFmtSh(Math.abs(selectedVal));caSetCenter(cleanSelectedName,formattedSelectedVal),filterTerm="expense"===caActiveTab?"all":cleanSelectedName,filterDisplayLabel="expense"===caActiveTab?"All":cleanSelectedName}else{var fallbackItem=data[idx];if(fallbackItem&&!isNaN(fallbackItem.val)){var cleanFallbackName=fallbackItem.name.replace(/[^\x00-\x7F]/g,"").replace(/\bPNL\b/gi,"").trim(),formattedFallbackVal=(fallbackItem.val<0?"-":"")+caFmtSh(Math.abs(fallbackItem.val));caSetCenter(cleanFallbackName,formattedFallbackVal);var extractedTerm=fallbackItem.type||fallbackItem.category||cleanFallbackName;filterTerm="expense"===caActiveTab?"all":extractedTerm,filterDisplayLabel="expense"===caActiveTab?"All":cleanFallbackName}else caSetCenter("Selected","₫0"),filterTerm="all",filterDisplayLabel="All"}if("function"==typeof window.selectTransactionFilter){var filterIcon=null!==idx&&data[idx]&&data[idx].icon?data[idx].icon:"filter_list";"income"===caActiveTab?window.selectTransactionFilter(filterTerm,filterDisplayLabel,filterIcon):window.selectTransactionFilter("all","All",filterIcon)}}
    function caLoadDonut(){fetch(CA_CSV_DNUT+"&t="+Date.now(),{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.text()}).then(function(text){var data=text.trim().split("\n").filter(function(r){return r.trim()}).map(function(row){var cols=caCSV(row);return{name:cols[0].replace(/^"|"$/g,"").trim(),val:caNum(cols[1])}}).filter(function(d){return d.name&&!isNaN(d.val)});if(data.length){caGlobalData=data,caActiveDataset=data;var currentTab=caActiveTab||"income";caRenderDonut(data,currentTab)}}).catch(function(err){console.warn("ca-donut:",err.message)})}

    var CA_PALETTE_EXPENSE = [
        { id: "e1", from: "#E8C5E5", to: "#D297D0", solid: "#E8C5E5", glow: "rgba(232,197,229,0.35)" },
        { id: "e2", from: "#E8C3FE", to: "#C89DF2", solid: "#E8C3FE", glow: "rgba(232,195,254,0.4)" },
        { id: "e3", from: "#FFB6C1", to: "#FFA6C9", solid: "#FFB6C1", glow: "rgba(255,182,193,0.4)" }
    ];
    var CA_PALETTE_INCOME = [
        { id: "i1", from: "#12d3a6", to: "#028090", solid: "#12d3a6", glow: "rgba(18,211,166,0.3)" },
        { id: "i2", from: "#00b4d8", to: "#0077b6", solid: "#00b4d8", glow: "rgba(0,180,216,0.3)" },
        { id: "i3", from: "#90e0ef", to: "#0096c7", solid: "#90e0ef", glow: "rgba(144,224,239,0.3)" }
    ];

    var caActiveTab = "income"; var caActiveIdx = null;var caGlobalData = [];var caIncomeData = [];
    function caMiniRingMarkup(pct,color){var circ=2*Math.PI*14,dash=pct/100*circ,gap=circ-dash;return'<svg class="ca-list-ring" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="2.5"/><circle cx="16" cy="16" r="14" fill="none" stroke="'+color+'" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="'+dash.toFixed(2)+" "+gap.toFixed(2)+'" stroke-dashoffset="0"/></svg>'}
    function caGetPalette() {return caActiveTab === "income" ? CA_PALETTE_INCOME : CA_PALETTE_EXPENSE;}
    function caRenderDonut(data,tabType){var svg=document.getElementById("ca-donut-svg");if(svg){svg.innerHTML="",caActiveDataset=data,tabType&&(caActiveTab=tabType);var total=data.reduce(function(s,d){return s+Math.abs(d.val||0)},0),ns="http://www.w3.org/2000/svg",palette=caGetPalette(),defs=document.createElementNS(ns,"defs");palette.forEach(function(p){var g=document.createElementNS(ns,"linearGradient");g.setAttribute("id",p.id),g.setAttribute("x1","0%"),g.setAttribute("y1","0%"),g.setAttribute("x2","100%"),g.setAttribute("y2","100%"),[["0%",p.from],["100%",p.to]].forEach(function(pair){var s=document.createElementNS(ns,"stop");s.setAttribute("offset",pair[0]),s.setAttribute("stop-color",pair[1]),g.appendChild(s)}),defs.appendChild(g)}),svg.appendChild(defs);var tr=document.createElementNS(ns,"circle");tr.setAttribute("cx",100),tr.setAttribute("cy",100),tr.setAttribute("r",78),tr.setAttribute("fill","none"),tr.setAttribute("stroke","rgba(255,255,255,0.06)"),tr.setAttribute("stroke-width",28),svg.appendChild(tr);var angle=0;data.forEach(function(item,i){var val=Math.abs(item.val||0),pct=total>0?val/total:0,sweep=360*pct-4;if(sweep<=0)angle+=360*pct;else{var ii,path=document.createElementNS(ns,"path");path.setAttribute("d",caArc(100,100,78,angle,angle+sweep)),path.setAttribute("fill","none"),path.setAttribute("stroke","url(#"+palette[i%palette.length].id+")"),path.setAttribute("stroke-width",28),path.setAttribute("stroke-linecap","round"),path.setAttribute("class","ca-seg"),path.setAttribute("data-index",i),path.style.cursor="pointer",path.style.transition="opacity 0.25s, stroke-width 0.2s",ii=i,path.addEventListener("click",function(e){e.stopPropagation(),caHighlight(caActiveIdx===ii?null:ii)}),svg.appendChild(path),angle+=360*pct}}),svg.addEventListener("click",function(){caHighlight(null)}),caHighlight(null)}}
    function caRenderList(data){var list=document.getElementById("ca-list");if(list){list.innerHTML="";var total=data.reduce(function(s,d){return s+Math.abs(d.val)},0),palette=caGetPalette(),defaultIcons=[A("ca-default-cash"),A("ca-default-expense"),A("ca-default-bank-loan")];data.forEach(function(item,i){var p=palette[i%palette.length],pct=total>0?Math.abs(item.val)/total*100:0,row=document.createElement("div");row.className="ca-list-row",window.innerWidth;var ii,pcMw=window.innerWidth<400?"100px":"45px",amtNumber=window.innerWidth<401?caFmtFull(item.val):caFmt(item.val),maxVal=Math.max.apply(Math,data.map(function(item){return Math.abs(item.val)})),isMax=Math.abs(item.val)>=maxVal-.01,iconUrl=item.icon||defaultIcons[i%defaultIcons.length],cleanName=item.name.replace(/[^\x00-\x7F]/g,"").replace(/\bPNL\b/gi,"").replace(/\s+/g," ").trim(),valColor=item.val<0?"#ff5252":"#e0e0e0",pctBg="rgba(255, 255, 255, 0.06)",pctText="#a0a0a5";"income"===caActiveTab?isMax?pctBg="rgba(46, 229, 157, 0.15)":item.val<0&&(pctBg="rgba(255, 82, 82, 0.15)",pctText="#ff69b4",valColor="#ff69b4"):"expense"===caActiveTab&&isMax&&(pctBg="rgba(255, 82, 82, 0.15)",pctText="#ff69b4",valColor="#ff69b4"),row.innerHTML=`\n        <div class="ca-list-left" style="margin-right: 1px; display: flex; align-items: center; position: relative; flex-shrink: 0;">\n          ${caMiniRingMarkup(pct,p.solid)}\n          <img class="ca-list-img" src="${iconUrl}" onerror="this.style.opacity='0';" style="position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);" />\n        </div>\n        <div class="ca-list-name" style="flex-grow: 1; min-width: 0; padding-right: 0px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: rgb(var(--k-239-239-244)); font-weight: 300; font-size: 12px; letter-spacing: -0.1px;">\n          ${cleanName}\n        </div>\n        <div class="ca-list-pct-container" style="display: flex; align-items: center; padding-right: 0px; flex-shrink: 0;">\n          <span class="ca-list-pct" style="font-weight: 400; font-size: 11.5px!important; color: ${pctText}; background: ${pctBg}; padding: 2px 6px; border-radius: 10px;">\n            ${pct.toFixed(0)}%\n          </span>\n        </div>\n        <div class="ca-list-val" style="text-align: right; flex-shrink: 0; min-width: ${pcMw}; font-weight: 400; font-size: 12.5px; color: ${valColor}; font-variant-numeric: tabular-nums; letter-spacing: -0.3px;">\n          ${amtNumber}\n        </div>\n      `,ii=i,row.addEventListener("click",function(){"expense"===caActiveTab?1===ii?(caHighlight(1),caFetchExpense(function(t1){var ei=[A("ca-expense-shop"),A("ca-expense-heart"),A("ca-expense-transaction"),A("ca-expense-shield")];caRenderDrill(t1.slice(0,4).map(function(d,idx){return{name:d.name,val:d.val,icon:ei[idx]}}),"Average Expenses",p.solid)})):2===ii?(caHighlight(2),caFetchExpense(function(t1){var di=[A("ca-debt-sc"),A("ca-debt-shinhan")];caRenderDrill(t1.slice(6,8).filter(function(d){return d.name&&!isNaN(d.val)}).map(function(d,idx){return{name:d.name,val:d.val,icon:di[idx]}}),"With Debts",p.solid)})):caHighlight(caActiveIdx===ii?null:ii,cleanName,item.val):caHighlight(caActiveIdx===ii?null:ii,cleanName,item.val)}),list.appendChild(row)}),caApplyLayout()}}
    function caFetchExpense(cb){caTab1Cache.length?cb(caTab1Cache):fetch(CA_CSV_DRILL+"&t="+Date.now(),{cache:"no-store"}).then(function(r){return r.text()}).then(function(text){caTab1Cache=text.trim().split("\n").filter(function(r){return r.trim()}).map(function(row){var cols=caCSV(row);return{name:cols[0].replace(/^"|"$/g,"").trim(),val:caNum(cols[1])}}).filter(function(d){return d.name&&!isNaN(d.val)}),cb(caTab1Cache)})}
    function caRenderDrill(items,title,color){var list=document.getElementById("ca-list");list.innerHTML="";var header=document.createElement("div"),drPcFs=window.innerWidth<400?"calc(3.9*var(--vw,1vw))":"calc(2.4*var(--vw,1vw))",drIS=window.innerWidth<400?"calc(4*var(--vw,1vw))":"calc(2.4*var(--vw,1vw))";header.style.cssText="display:flex;align-items:center;gap:calc(2*var(--vw,1vw));padding:calc(2*var(--vw,1vw)) 0 calc(3*var(--vw,1vw));cursor:pointer;",header.innerHTML='<span style="font-size:'+drPcFs+";color:"+color+';"><i class="bi bi-chevron-left"></i></span><span style="font-size:'+drPcFs+";font-weight:500;color:"+color+';">'+title+"</span>",header.addEventListener("click",function(){caHighlight(null),caRenderList(caGlobalData)}),list.appendChild(header);var total=items.reduce(function(s,d){return s+Math.abs(d.val)},0),pcSMw=window.innerWidth<401?"110px":"45px",maxPct=Math.max.apply(Math,items.map(function(item){return Math.abs(item.val)/total*100}));items.forEach(function(item){var pct=Math.abs(item.val)/total*100,row=(Math.PI,document.createElement("div"));row.className="ca-list-row",row.style.cursor="default";var cleanName=item.name.replace(/[^\x00-\x7F]/g,"").replace(/\s+/g," ").trim(),displayName=window.innerWidth>400?cleanName.split(" ")[0]:cleanName,amtNumber=window.innerWidth<401?caFmtFull(item.val):caFmt(item.val),pctBg="rgba(255, 255, 255, 0.06)",pctText="#a0a0a5";pct>=maxPct-.01&&(pctBg="rgba(255, 82, 82, 0.15)",pctText="#ff69b4"),row.innerHTML='<img src="'+item.icon+'" style="width:'+drIS+";height:"+drIS+';object-fit:contain;flex-shrink:0;" /><div class="ca-list-name" style="font-size:'+drPcFs+'; flex-grow: 1;">'+displayName+'</div><div class="ca-list-pct-container" style="display: flex; align-items: center; padding-right: 0px; flex-shrink: 0;"><span class="ca-list-pct" style="font-weight: 400;font-size:11.5px;background: '+pctBg+";color: "+pctText+'; padding: 2px 6px; border-radius: 10px;flex-shrink:0;">'+pct.toFixed(0)+'%</span></div><div class="ca-list-val" style="min-width: '+pcSMw+"; font-weight: 500; font-size:"+drPcFs+";color: "+pctText+'; text-align: right;">'+amtNumber+"</div>",list.appendChild(row)}),caApplyLayout()}
    function caSwitchTab(tabName){caActiveTab=tabName,caActiveIdx=null,document.querySelectorAll(".ca-filter-btn").forEach(function(btn){btn.classList.remove("active")}),"expense"===tabName?(document.getElementById("ca-btn-expense").classList.add("active"),caGlobalData.length>0?(caRenderDonut(caGlobalData),caRenderList(caGlobalData)):fetch(CA_CSV_DNUT+"&t="+Date.now(),{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.text()}).then(function(text){var data=text.trim().split("\n").filter(function(r){return r.trim()}).map(function(row){var cols=caCSV(row);return{name:cols[0].replace(/^"|"$/g,"").trim(),val:caNum(cols[1])}}).filter(function(d){return d.name&&!isNaN(d.val)});data.length&&(caGlobalData=data,caRenderDonut(data),caRenderList(data))}).catch(function(err){console.warn("ca-donut fetch error:",err.message)})):(document.getElementById("ca-btn-income").classList.add("active"),caIncomeData.length>0?(caRenderDonut(caIncomeData),caRenderList(caIncomeData)):fetch(CA_CSV_BI+"&t="+Date.now(),{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.text()}).then(function(text){var rows=text.trim().split("\n").filter(function(r){return r.trim()}),parsedIncome=[];rows.forEach(function(row,index){if(0!==index){var cols=caCSV(row),colE=(cols[4]||"").replace(/^"|"$/g,"").trim(),colF=(cols[5]||"").replace(/^"|"$/g,"").trim(),colG=caNum(cols[6]);colF&&!isNaN(colG)&&parsedIncome.push({icon:colE,name:colF,val:colG})}}),parsedIncome.length&&(caIncomeData=parsedIncome,caRenderDonut(parsedIncome),caRenderList(parsedIncome))}).catch(function(err){console.warn("ca-bi fetch error:",err.message)}))}
    document.getElementById("ca-btn-expense").addEventListener("click", function() {caSwitchTab("expense");});
    document.getElementById("ca-btn-income").addEventListener("click", function() {caSwitchTab("income");});
    caSwitchTab("income");

    function caApplyLayout(){
      var isMobile=window.innerWidth<480;
      var wrap=document.getElementById("ca-wrap");
      var sWx=document.getElementById("ca-section-weather");
      var donutWrap=document.getElementById("ca-donut-wrap");
      var sInc=document.getElementById("ca-section-income");
      var sExp=document.getElementById("ca-section-expense");
      if(isMobile){
      if(wrap){wrap.style.flexDirection="column";wrap.style.overflowY="auto";wrap.style.overflowX="hidden";wrap.style.height="auto";wrap.style.minHeight="100%";}
      if(sWx)sWx.style.display="none";
      if(donutWrap){donutWrap.style.width="calc(45*var(--vw,1vw))";donutWrap.style.height="calc(45*var(--vw,1vw))";}
      var sInc = document.getElementById("ca-section-income");
      if (sInc) sInc.style.marginTop = "calc(5*var(--vw,1vw))";
      document.querySelectorAll(".ca-col-pct").forEach(function(el){el.style.fontSize="calc(4.8*var(--vw,1vw))";});
      document.querySelectorAll(".ca-col-val").forEach(function(el){el.style.fontSize="calc(4.4*var(--vw,1vw))";});
      document.querySelectorAll(".ca-col-icon-wrap").forEach(function(el){el.style.width="calc(8*var(--vw,1vw))";el.style.height="calc(8*var(--vw,1vw))";});
      document.querySelectorAll(".ca-col-icon-wrap img").forEach(function(el){el.style.width="calc(5*var(--vw,1vw))";el.style.height="calc(5*var(--vw,1vw))";});

      document.querySelectorAll(".ca-list-item").forEach(function(el){el.style.padding="calc(2*var(--vw,1vw)) calc(3*var(--vw,1vw))";el.style.gap="calc(2.5*var(--vw,1vw))";el.style.borderRadius="calc(4*var(--vw,1vw))";});
      document.querySelectorAll(".ca-list-icon").forEach(function(el){el.style.width="calc(8*var(--vw,1vw))";el.style.height="calc(8*var(--vw,1vw))";});
      document.querySelectorAll(".ca-bi-name").forEach(function(el){el.style.fontSize="calc(4.5*var(--vw,1vw))";});
      document.querySelectorAll(".ca-bi-val").forEach(function(el){el.style.fontSize="calc(4.5*var(--vw,1vw))";});
      document.querySelectorAll(".ca-mini-ring").forEach(function(el){el.style.width="calc(9*var(--vw,1vw))";el.style.height="calc(9*var(--vw,1vw))";});

      document.querySelectorAll(".ca-list-name").forEach(function(el){el.style.fontSize="calc(3.8*var(--vw,1vw))";});
      document.querySelectorAll(".ca-list-val").forEach(function(el){el.style.fontSize="calc(4*var(--vw,1vw))";});
      document.querySelectorAll(".ca-donut-center-label").forEach(function(el){el.style.fontSize="calc(3.1*var(--vw,1vw))";});
      document.querySelectorAll(".ca-donut-center-val").forEach(function(el){el.style.fontSize="calc(4.5*var(--vw,1vw))";});
      document.querySelectorAll("#ca-list img").forEach(function(el){el.style.width="calc(4.8*var(--vw,1vw))";el.style.height="calc(4.8*var(--vw,1vw))";});
      
      } else {
      if(wrap){wrap.style.flexDirection="row";wrap.style.overflowY="hidden";wrap.style.height="100%";wrap.style.minHeight="";}
      if(sWx){sWx.style.display="flex";sWx.style.flexDirection="column";}
      if(donutWrap){donutWrap.style.width="calc(25*var(--vw,1vw))";donutWrap.style.height="calc(25*var(--vw,1vw))";donutWrap.style.marginTop="20px"}

      var sInc = document.getElementById("ca-section-income");
      document.querySelectorAll(".ca-col-pct").forEach(function(el){el.style.fontSize="calc(2.76*var(--vw,1vw))";});
      document.querySelectorAll(".ca-col-val").forEach(function(el){el.style.fontSize="calc(2.6*var(--vw,1vw))";});
      document.querySelectorAll(".ca-col-icon-wrap").forEach(function(el){el.style.width="calc(4*var(--vw,1vw))";el.style.height="calc(4*var(--vw,1vw))";});
      document.querySelectorAll(".ca-col-icon-wrap img").forEach(function(el){el.style.width="calc(2.6*var(--vw,1vw))";el.style.height="calc(2.6*var(--vw,1vw))";});

      document.querySelectorAll(".ca-list-item").forEach(function(el){el.style.padding="calc(0.575*var(--vw,1vw)) calc(1.8*var(--vw,1vw))";el.style.gap="calc(1.6*var(--vw,1vw))";el.style.borderRadius="calc(1.8*var(--vw,1vw))";});
      document.querySelectorAll(".ca-list-icon").forEach(function(el){el.style.width="calc(4*var(--vw,1vw))";el.style.height="calc(4*var(--vw,1vw))";});
      document.querySelectorAll(".ca-bi-name").forEach(function(el){el.style.fontSize="calc(2.88*var(--vw,1vw))";});
      document.querySelectorAll(".ca-bi-val").forEach(function(el){el.style.fontSize="calc(2.92*var(--vw,1vw))";});
      document.querySelectorAll(".ca-mini-ring").forEach(function(el){el.style.width="calc(5*var(--vw,1vw))";el.style.height="calc(5*var(--vw,1vw))";});

      document.querySelectorAll(".ca-list-name").forEach(function(el){el.style.fontSize="calc(2.3*var(--vw,1vw))";});
      document.querySelectorAll(".ca-list-val").forEach(function(el){el.style.fontSize="calc(2.3*var(--vw,1vw))";});
      document.querySelectorAll(".ca-donut-center-label").forEach(function(el){el.style.fontSize="calc(2*var(--vw,1vw))";});
      document.querySelectorAll(".ca-donut-center-val").forEach(function(el){el.style.fontSize="calc(2.8*var(--vw,1vw))";});
      document.querySelectorAll("#ca-list img").forEach(function(el){el.style.width="calc(3.2*var(--vw,1vw))";el.style.height="calc(3.2*var(--vw,1vw))";});
      }
    }

    function parseAmt(raw){if(!raw)return NaN;var s=raw.trim(),neg=!1;if("("===s.charAt(0)&&")"===s.charAt(s.length-1)&&(neg=!0,s=s.slice(1,-1)),""===(s=s.replace(/[^\d,.\-]/g,""))||"-"===s)return NaN;"-"===s.charAt(0)&&(neg=!0,s=s.slice(1));var lastComma=s.lastIndexOf(","),lastDot=s.lastIndexOf(".");if(lastComma>-1&&lastDot>-1)s=lastComma>lastDot?s.replace(/\./g,"").replace(",","."):s.replace(/,/g,"");else if(lastComma>-1){var afterComma=s.length-lastComma-1,commaCount=(s.match(/,/g)||[]).length;s=1===commaCount&&afterComma<=2?s.replace(",","."):s.replace(/,/g,"")}else if(lastDot>-1){var afterDot=s.length-lastDot-1;1===(s.match(/\./g)||[]).length&&afterDot<=2||(s=s.replace(/\./g,""))}var v=parseFloat(s);return isNaN(v)?NaN:neg?-v:v}function fmtFull(v){return(v<0?"−":"")+"₫"+Math.round(Math.abs(v)).toLocaleString("en-US")}function fmtAxis(v){var a=Math.abs(v),sign=v<0?"-":"";return a>=1e9?sign+(a/1e9).toFixed(1)+"B":a>=1e6?sign+(a/1e6).toFixed(1)+"M":a>=1e3?sign+Math.round(a/1e3)+"K":sign+Math.round(a)}
    function loadExpense() {
      fetch(CSV_EXPENSE + "&t=" + Date.now(), { cache: "no-store" })
      .then(function(r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
      .then(function(text) {
          var lines = text.split("\n"); 
          var rows = [];
          for (var i = 0; i < lines.length; i++) rows.push(parseCsvRow(lines[i]));

          function g(ri, col) { var ci = col.toUpperCase().charCodeAt(0) - 65; return rows[ri] ? rows[ri][ci] || "" : ""; }
          function n(ri, col) { return parseNum(g(ri, col)); }

          var budgetMap = {};
          for (var bi = 1; bi <= 8; bi++) { 
              var bn = g(bi, "B"), bv = n(bi, "C"); 
              if (bn) budgetMap[bn.toLowerCase().trim()] = bv; 
          }

          var mains = [];
          for (var mi = 12; mi <= 17; mi++) { 
              var nm = g(mi, "B"); 
              if (!nm) continue; 
              mains.push({ rowIdx: mi, name: nm, icon: g(mi, "F"), curr: n(mi, "C"), last: n(mi, "D"), groupE: g(mi, "E"), budget: 0, subs: [] }); 
          }

          var subs = [];
          for (var si = 18; si < rows.length; si++) { 
              var sn = g(si, "B"); 
              if (!sn) continue; 
              var sc = n(si, "C"); 
              if (sc === 0) continue; 
              subs.push({ rowIdx: si, name: sn, icon: g(si, "F"), curr: sc, last: n(si, "D"), parentE: g(si, "E") }); 
          }

          for (var mc = 0; mc < mains.length; mc++) { 
              var key = mains[mc].name.toLowerCase().trim(); 
              if (budgetMap[key] !== undefined) { mains[mc].budget = budgetMap[key]; continue; } 
              for (var bk in budgetMap) { 
                  if (key.indexOf(bk) >= 0 || bk.indexOf(key) >= 0) { mains[mc].budget = budgetMap[bk]; break; } 
              } 
          }

          for (var sc2 = 0; sc2 < subs.length; sc2++) { 
              var pk = subs[sc2].parentE.toLowerCase().trim(); 
              var done = false; 
              for (var pm = 0; pm < mains.length; pm++) { 
                  var mk = mains[pm].name.toLowerCase().trim(), mg = mains[pm].groupE.toLowerCase().trim(); 
                  if (pk && (pk === mk || pk === mg || mk.indexOf(pk) >= 0 || pk.indexOf(mk) >= 0)) { mains[pm].subs.push(subs[sc2]); done = true; break; } 
              } 
              if (!done) { 
                  var best = mains[0]; 
                  for (var cm = 1; cm < mains.length; cm++) { 
                      if (mains[cm].rowIdx < subs[sc2].rowIdx) best = mains[cm]; 
                  } 
                  best.subs.push(subs[sc2]); 
              } 
          }

          for (var rc = 0; rc < mains.length; rc++) { 
              if (mains[rc].subs.length > 0) { 
                  var s3 = 0, l3 = 0; 
                  for (var s4 = 0; s4 < mains[rc].subs.length; s4++) { s3 += mains[rc].subs[s4].curr; l3 += mains[rc].subs[s4].last; } 
                  if (s3 > 0) { mains[rc].curr = s3; mains[rc].last = l3; } 
              } 
          }

          var ringsWrap = document.getElementById("rings-wrap"); 
          ringsWrap.innerHTML = ""; 
          ringsWrap.style.marginTop = "5px";

          var billsSpent = 0, billsBudget = 0, billsIcon = "", billsGids = [];
          for (var ri = 0; ri < mains.length; ri++) { 
              var mn = mains[ri].name.toLowerCase(); 
              var isRental = mn.indexOf("rental") >= 0 || mn.indexOf("rent") >= 0; 
              var isBills = mn.indexOf("bill") >= 0 || mn.indexOf("insurance") >= 0 || mn.indexOf("health") >= 0; 
              if (isBills) { 
                  billsSpent += mains[ri].curr; 
                  billsBudget += mains[ri].budget; 
                  billsGids.push("g" + ri); 
                  if (!billsIcon) billsIcon = mains[ri].icon; 
                  continue; 
              } 
              if (mains[ri].budget > 0) { 
                  ringsWrap.appendChild(buildRing(mains[ri].name, mains[ri].curr, mains[ri].budget, mains[ri].icon, isRental, ["g" + ri])); 
              } 
          }

          if (billsBudget > 0 || billsSpent > 0) { 
              ringsWrap.appendChild(buildRing("Bills & Insurance", billsSpent, billsBudget, billsIcon, false, billsGids)); 
          }

          var list = document.getElementById("cat-list"); 
          list.innerHTML = "";
          for (var r2 = 0; r2 < mains.length; r2++) { 
              var gid = "g" + r2; 
              list.appendChild(buildCatRow(mains[r2], false, gid)); 
              for (var s5 = 0; s5 < mains[r2].subs.length; s5++) list.appendChild(buildCatRow(mains[r2].subs[s5], true, gid)); 
          }

          for (var dr = 0; dr < mains.length; dr++) { 
              var dmn = mains[dr].name.toLowerCase(); 
              // Added "family" to the condition below
              if (dmn.indexOf("food") >= 0 || dmn.indexOf("shop") >= 0 || dmn.indexOf("travel") >= 0 || dmn.indexOf("family") >= 0) { 
                  var dgid = "g" + dr; 
                  var dRow = document.querySelector(".main-row[data-id='" + dgid + "']"); 
                  if (dRow) { 
                      dRow.dataset.open = "1"; 
                      var dc = document.getElementById("chev-" + dgid); 
                      if (dc) dc.textContent = "\u25be"; 
                      document.querySelectorAll(".sub-row[data-group='" + dgid + "']").forEach(function(s) { s.classList.add("visible"); }); 
                      dRow.classList.add("ring-highlighted"); 
                  } 
              } 
          }

          document.getElementById("det-msg").style.display = "none";
          
          var row = rows[11];
          currentExpense = parseAmt(row[2]);  // Column C
          lastMonthExpense = parseAmt(row[3]); // Column D
          averageExpense = parseAmt(row[4]);   // Column E
          if (!averageExpense) return;

          var percent = currentExpense / averageExpense;
          var remaining = averageExpense - currentExpense;
          var pctVal = percent * 100;

          var badgeBg, gradColors;
          if (pctVal > 120) {
              badgeBg = "#ef4444"; // red
              gradColors = "linear-gradient(135deg, #ef4444 0%, #f87171 100%)";
          } else if (pctVal >= 100) {
              badgeBg = "#e286d4"; // pink
              gradColors = "linear-gradient(135deg, #e286d4 0%, #ffa6f6 100%)";
          } else if (pctVal > 80) {
              badgeBg = "#eab308"; // yellow
              gradColors = "linear-gradient(135deg, #eab308 0%, #fde047 100%)";
          } else {
              badgeBg = "#2bbba0"; // default / safe
              gradColors = "linear-gradient(135deg, #2bbba0 0%, #34d399 100%)";
          }

          document.getElementById("budget-average").textContent = fmtBudgetNum(averageExpense);
          document.getElementById("budget-spent").innerHTML = fmtBudgetNum(currentExpense) + 
              " <span class='budget-percent' style='background-color: " + badgeBg + " !important; color: rgb(var(--k-255-255-255)) !important;'>" + pctVal.toFixed(0) + "%</span>";
          
          var remEl = document.getElementById("budget-remaining");
          remEl.textContent = fmtBudgetNum(remaining);
          remEl.style.setProperty("background", gradColors, "important");
          remEl.style.setProperty("-webkit-background-clip", "text", "important");
          remEl.style.setProperty("-webkit-text-fill-color", "transparent", "important");
          remEl.style.setProperty("background-clip", "text", "important");

          function buildAllocationBar(mains,currentExpense,lastMonthExpense,averageExpense){for(var categoryPalette=[{bg:"#0f52ba",text:"#ffffff",dot:"#0f52ba"},{bg:"#2bbba0",text:"#ffffff",dot:"#2bbba0"},{bg:"#e286d4",text:"#ffffff",dot:"#e286d4"},{bg:"#f34e2c",text:"#ffffff",dot:"#f34e2c"},{bg:"#8a6be7",text:"#ffffff",dot:"#8a6be7"},{bg:"#0032c8",text:"#ffffff",dot:"#0032c8"}],cats=[],total=0,i=0;i<mains.length;i++)mains[i].curr>0&&(cats.push(mains[i]),total+=mains[i].curr);var barTrack=document.getElementById("budget-fill-track"),barEl=document.getElementById("budget-fill-container"),legendEl=document.getElementById("budget-fill-legend");if(barTrack&&barEl&&legendEl){if(barEl.innerHTML="",legendEl.innerHTML="",total<=0)return;var isMobile=window.innerWidth<1024,scaleMax=Math.max(lastMonthExpense,currentExpense,1),barWidthPct=Math.min(currentExpense/scaleMax*100,100);barEl.style.transition="width 0.8s cubic-bezier(0.25, 1, 0.5, 1)",barEl.style.width="0%",barEl.style.borderRadius="9999px",barTrack.style.width="100%",barTrack.style.borderRadius="9999px",requestAnimationFrame(function(){barEl.style.width=barWidthPct+"%"});var markerPercent=Math.min(lastMonthExpense/scaleMax,1),marker=document.getElementById("last-month-marker");marker&&(marker.style.transition="left 0.8s cubic-bezier(0.25, 1, 0.5, 1)",marker.style.left=100*markerPercent+"%",marker.innerHTML='<i class="bi bi-caret-up Custom-triangle" style="margin-top:24px!important;display:block;"></i>');var lastMonthEl=document.getElementById("last-month-display");lastMonthEl&&(lastMonthEl.innerHTML='<div class="budget-label" style="font-size:11px;">Last month</div><div style="font-family:DM Sans;font-size:16px;color:var(--fg-dim)">'+fmtBudgetNum(lastMonthExpense)+"</div>");var overEl=document.getElementById("budget-over-indicator");if(overEl)if(averageExpense>0&&scaleMax>averageExpense){var budgetPct=averageExpense/scaleMax*100,overWidthPct=(scaleMax-averageExpense)/scaleMax*100;overEl.style.setProperty("display","block","important"),overEl.style.position="absolute",overEl.style.top="0",overEl.style.bottom="0",overEl.style.backgroundColor="rgba(226, 134, 212, 0.2)",overEl.style.zIndex="5",overEl.style.transition="all 0.8s cubic-bezier(0.25, 1, 0.5, 1)",overEl.style.left=budgetPct+"%",overEl.style.width="0%",requestAnimationFrame(function(){overEl.style.left=budgetPct+"%",overEl.style.width=overWidthPct+"%"}),overEl.title="Budget limit to Max: "+fmtAxis(scaleMax-averageExpense)}else overEl.style.setProperty("display","none","important");for(var c=0;c<cats.length;c++){var paletteItem=categoryPalette[c%categoryPalette.length],pct=cats[c].curr/total*100,seg=document.createElement("div");if(seg.className="budget-fill-seg",seg.style.flex=pct+" 1 0%",seg.style.height="100%",seg.style.backgroundColor=paletteItem.bg,seg.style.color="#ffffff",c>0&&c<cats.length-1?seg.classList.add("pill-overlay"):0===c?(seg.style.borderTopLeftRadius="9999px",seg.style.borderBottomLeftRadius="9999px"):c===cats.length-1&&(seg.style.borderTopRightRadius="9999px",seg.style.borderBottomRightRadius="9999px"),pct>=1){var label=document.createElement("span");label.textContent=pct.toFixed(0)+"%",label.style.fontWeight="700",pct<8&&(label.style.fontSize="10px"),seg.appendChild(label)}barEl.appendChild(seg);var item=document.createElement("span");item.className="legend-item",item.style.animationDelay=.1+.05*c+"s";var rawName=cats[c].name,shortName=rawName;isMobile?rawName.includes("Family")?shortName="Family":rawName.includes("Bills")?shortName="Bills":rawName.includes("Rental")?shortName="Rental":rawName.includes("Food")?shortName="Groceries":rawName.includes("Shop")&&(shortName="Shop/Travel"):shortName=rawName.length>12?rawName.slice(0,10)+"…":rawName,item.innerHTML='<span class="legend-dot" style="background:'+paletteItem.dot+'"></span>'+shortName,legendEl.appendChild(item)}}}
          buildAllocationBar(mains, currentExpense, lastMonthExpense, averageExpense);
          buildColHdr(); 
          applyLayout();
      })
      .catch(function(err) {
          document.getElementById("det-msg").textContent = "Error: " + err.message;
      });
    }

    /* ══ RECENT TAB ══ */
    var CSV_RECENT = "sheet://csv?output=csv&gid=1492221762";
    var NOISE_PATTERNS = [/GIAO DICH THE\s*[\d*]{4}\s*TAI/i,/NAP TIEN VI/i,/NAP VI DIEN TU/i,/TT QR VNPAY/i,/MOMO - /i,/MOMO-CASHIN-/i,/SHOPEEPAY - /i,/Grab/i,/NGUYEN TRUNG TIN /i,/ xie xie m nhieu/i];
    function cleanDetail(s){if(!s)return"";for(var i=0;i<NOISE_PATTERNS.length;i++)s=s.replace(NOISE_PATTERNS[i],"").trim();return s.replace(/\s+/g," ").trim();}
    function fmtMoney(v){var amount=Math.round(Number(v)||0);return 0===amount?"₫0":(amount<0?"-₫":"₫")+Math.abs(amount).toLocaleString("en-US")}
    function fmtDate(raw){if(!raw)return"";var d=new Date(raw);return isNaN(d.getTime())?raw:d.toLocaleDateString("en-US",{timeZone: "Asia/Bangkok",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).replace(",","")}
    function startOfDay(d){return new Date(d.getFullYear(),d.getMonth(),d.getDate());}
    function relativeGroupLabel(raw){if(!raw)return"Unknown";var d=new Date(raw);if(isNaN(d.getTime()))return"Unknown";var today=startOfDay(new Date),day=startOfDay(d),diffDays=Math.round((today-day)/864e5);if(0===diffDays)return"Today";if(1===diffDays)return"Yesterday";if(diffDays>1&&diffDays<7)return"This Week";if(day.getFullYear()===today.getFullYear()&&day.getMonth()===today.getMonth())return"This Month";var lastMonth=new Date(today.getFullYear(),today.getMonth()-1,1);return day.getFullYear()===lastMonth.getFullYear()&&day.getMonth()===lastMonth.getMonth()?"Last Month":d.toLocaleDateString("en-US",{month:"long",year:"numeric"})}
    function buildGroupHeader(label){var hdr=document.createElement("div");return hdr.className="tx-group-hdr",hdr.textContent=label,hdr}
    
    var allParsedItems=[],loadedCount=0,PAGE_SIZE=20,lastRenderedGroup=null;window.allParsedItems=[],window.loadedCount=0,window.PAGE_SIZE=20,window.lastRenderedGroup=null,window.allParsedItems=[],window.loadedCount=0,window.PAGE_SIZE=20,window.lastRenderedGroup=null;
    function loadRecent(){const addCashBtn=document.getElementById("add-cash"),list=document.getElementById("tx-list");addCashBtn&&(addCashBtn.classList.add("loading"),addCashBtn.innerHTML='<span class="btn-spinner"></span>'),fetch(CSV_RECENT+"&t="+Date.now(),{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.text()}).then(function(text){var lines=text.trim().split("\n").filter(function(l){return l.trim()}),start=0,first=parseCsvRow(lines[0]);isNaN(parseVal(first[3]))&&(start=1),window.allParsedItems=[],window.loadedCount=0,window.lastRenderedGroup=null;for(var i=start;i<lines.length;i++){var cols=parseCsvRow(lines[i]);cols[2]&&window.allParsedItems.push({date:cols[2]||"",icon:cols[8]||"",title:cols[4]||"",rawDetail:cols[6]||"",detail:cleanDetail(cols[6]||""),amount:"-"+parseVal(cols[5]),badgeSource:cols[7]||""})}list&&(list.classList.remove("tx-list-dimmed"),list.innerHTML=""),renderNextChunk(),addCashBtn&&(addCashBtn.classList.remove("loading"),addCashBtn.classList.add("success-confirm")),setTimeout(function(){addCashBtn&&(addCashBtn.classList.remove("success-confirm"),addCashBtn.innerHTML="+")},500),applyLayout(),setupInfiniteScrollObserver()}).catch(function(err){list&&list.classList.remove("tx-list-dimmed"),document.getElementById("rec-msg").textContent="Error: "+err.message,addCashBtn&&(addCashBtn.classList.remove("loading","success-confirm"),addCashBtn.innerHTML="+")})}
    function renderNextChunk(){var list=document.getElementById("tx-list");if(list&&!(window.loadedCount>=window.allParsedItems.length)){var nextBatch=window.allParsedItems.slice(window.loadedCount,window.loadedCount+window.PAGE_SIZE),fragment=document.createDocumentFragment();nextBatch.forEach(function(item,idx){var group=relativeGroupLabel(item.date);group!==window.lastRenderedGroup&&(fragment.appendChild(buildGroupHeader(group)),window.lastRenderedGroup=group);var rowNode=buildTxRow(item,idx);fragment.appendChild(rowNode)});var oldSentinel=document.getElementById("tx-list-sentinel");if(oldSentinel&&oldSentinel.remove(),list.appendChild(fragment),window.loadedCount+=nextBatch.length,window.loadedCount<window.allParsedItems.length){var sentinel=document.createElement("div");sentinel.id="tx-list-sentinel",sentinel.style.height="20px",sentinel.style.width="100%",list.appendChild(sentinel),window.txObserver&&window.txObserver.observe(sentinel)}document.querySelectorAll("#tx-list .sub-swipe-container").forEach(function(container){var row=container.querySelector(".row");row&&!container.dataset.swipeAttached&&(attachSwipeEvents(row,container),container.dataset.swipeAttached="true")}),"function"==typeof applyLayout&&applyLayout()}}
    function buildTxRow(item,batchIdx){var container=document.createElement("div");container.className="sub-swipe-container",Object.assign(container.style,{position:"relative",overflow:"hidden"}),container.setAttribute("data-date",item.date),container.setAttribute("data-detail",item.detail||item.rawDetail||""),container.setAttribute("data-amount",item.amount),container.setAttribute("data-title",item.title||"");var editBtn=document.createElement("div");editBtn.className="sub-edit-action",editBtn.setAttribute("data-id",item.id),Object.assign(editBtn.style,{position:"absolute",right:"60px",top:"0",width:"60px",height:"100%",backgroundColor:"#14b8a6",display:"flex",alignItems:"center",justifyContent:"center",color:"#ffffff",cursor:"pointer",zIndex:"1"}),editBtn.onclick=function(){"function"==typeof editTx&&editTx(this)},editBtn.innerHTML='\n            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">\n            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>\n            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4z"></path>\n            </svg>\n        ',container.appendChild(editBtn);var deleteBtn=document.createElement("div");deleteBtn.className="sub-delete-action",deleteBtn.setAttribute("data-id",item.id),Object.assign(deleteBtn.style,{position:"absolute",right:"0",top:"0",width:"60px",height:"100%",backgroundColor:"#ef4444",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",zIndex:"1"}),deleteBtn.onclick=function(){deleteTx(this)},deleteBtn.innerHTML='\n            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">\n            <polyline points="3 6 5 6 21 6"></polyline>\n            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>\n            <line x1="10" y1="11" x2="10" y2="17"></line>\n            <line x1="14" y1="11" x2="14" y2="17"></line>\n            </svg>\n        ',container.appendChild(deleteBtn);var iconEl,t,row=document.createElement("div");row.className="row subs-row",row.setAttribute("data-id",item.id),Object.assign(row.style,{position:"relative",zIndex:"2",transition:"transform 0.2s ease"});var staggerDelay=("number"==typeof batchIdx?.04*batchIdx:0)+"s";item.icon&&0===item.icon.indexOf("http")?((iconEl=document.createElement("img")).className="ico sub-icon-bounce",iconEl.style.animationDelay=staggerDelay,iconEl.src=item.icon,iconEl.onerror=(t=item.title,function(){var fb=document.createElement("div");fb.className="ico-fb sub-icon-bounce",fb.style.animationDelay=staggerDelay,fb.textContent=t?t.charAt(0):"?",this.parentNode&&this.parentNode.replaceChild(fb,this)})):((iconEl=document.createElement("div")).className="ico-fb sub-icon-bounce",iconEl.style.animationDelay=staggerDelay,iconEl.textContent=item.icon||(item.title?item.title.charAt(0):"?"));var mid=document.createElement("div");mid.className="mid";var ttl=document.createElement("div");ttl.className="ttl",ttl.textContent=item.title;var badgeText="",rawColE=item.title?item.title.trim().toUpperCase():"",rawColH=item.badgeSource?item.badgeSource.trim():"",rawColG=item.rawDetail?item.rawDetail.trim().toUpperCase():"";if(rawColG.includes("GIAO DICH THE")&&rawColG.includes("GRAB")?badgeText='<i class="bi bi-credit-card-2-back"></i> ***4768':rawColG.includes("GIAO DICH THE")&&!rawColG.includes("GRAB")?badgeText='<i class="bi bi-apple"></i> Pay':rawColH?rawColG.includes("MOMO")?badgeText='<img src="'+A("pay-momo")+'" style="width: 14px; height: 14px; vertical-align: middle; margin-top:-1px;filter: brightness(0) saturate(100%) invert(57%) sepia(38%) saturate(545%) hue-rotate(129deg) brightness(91%) contrast(92%);"> Momo':rawColG.includes("SHOPEEPAY")?badgeText='<img src="'+A("pay-shopeepay")+'" style="width: 14px; height: 14px; vertical-align: middle; margin-top:-1px;filter: brightness(0) saturate(100%) invert(57%) sepia(38%) saturate(545%) hue-rotate(129deg) brightness(91%) contrast(92%);"> Pay':rawColE.includes("WITHDRAW")?badgeText='<i class="bi bi-credit-card-2-back"></i> ***000':(rawColH.includes("*000")||rawColH.includes("*003")||rawColH.includes("*309"))&&(badgeText='<i class="bi bi-qr-code-scan"></i> Transfer'):badgeText='<i class="bi bi-cash-stack"></i> Cash',badgeText){var badgeEl=document.createElement("span");badgeEl.className="recent-badge",badgeEl.innerHTML=badgeText,ttl.appendChild(badgeEl)}var dtl=document.createElement("div");dtl.className="dtl",dtl.textContent=item.detail,mid.appendChild(ttl),mid.appendChild(dtl);var rgt=document.createElement("div");rgt.className="rgt";var amt=document.createElement("div");amt.className="amt",amt.textContent=fmtMoney(item.amount);var dte=document.createElement("div");return dte.className="dte",dte.textContent=fmtDate(item.date),rgt.appendChild(amt),rgt.appendChild(dte),row.appendChild(iconEl),row.appendChild(mid),row.appendChild(rgt),container.appendChild(row),container}
    function setupInfiniteScrollObserver(){window.txObserver&&window.txObserver.disconnect(),window.txObserver=new IntersectionObserver(function(entries){entries[0].isIntersecting&&renderNextChunk()},{root:null,rootMargin:"200px",threshold:.1});var sentinel=document.getElementById("tx-list-sentinel");sentinel&&window.txObserver.observe(sentinel)}
    document.getElementById("tx-list").addEventListener("click",function(e){var target=e.target;if(!(target.closest(".sub-edit-action")||target.closest(".sub-delete-action")||target.closest(".edit-tx-btn")||target.closest(".edit-btn")||target.closest(".delete-btn")||target.closest(".swipe-delete-btn")||target.closest("[onclick*='deleteTx']")||target.closest("[onclick*='editTx']"))){var row=target.closest(".row");if(row){var container=row.closest(".sub-swipe-container");if(container&&container.classList.contains("swiped"))return container.classList.remove("swiped"),void(row.style.transform="translateX(0px)");var isExp=row.classList.contains("expanded");document.querySelectorAll(".row.expanded").forEach(function(el){el.classList.remove("expanded")}),isExp||row.classList.add("expanded"),"function"==typeof applyLayout&&applyLayout()}}});
    function applyLayout(){
        var isMobile = window.innerWidth < 481;
        if (!caDataLoaded) { caDataLoaded=true; }

        document.querySelectorAll(".tab-btn").forEach(function(el){el.style.fontSize=isMobile?"14px":"13px";});
        document.querySelectorAll(".tab-btn").forEach(function(el){el.style.padding=isMobile?"calc(2.4*var(--vw,1vw)) 0":"calc(1.5*var(--vw,1vw)) 0";});
        document.querySelectorAll(".tab-btn img").forEach(function(el){el.style.width=isMobile?"calc(5.5*var(--vw,1vw))":"calc(4*var(--vw,1vw))";el.style.height=isMobile?"calc(5.5*var(--vw,1vw))":"calc(4*var(--vw,1vw))";});

        var ringSz=isMobile?"calc(20*var(--vw,1vw))":"calc(7*var(--vw,1vw))";
        document.querySelectorAll(".ring-svg").forEach(function(el){el.style.width=ringSz;el.style.height=ringSz;});
        document.querySelectorAll(".ring-label").forEach(function(el){el.style.fontSize=isMobile?"calc(2.8*var(--vw,1vw))":"calc(1.4*var(--vw,1vw))";});
        document.querySelectorAll(".ring-remain").forEach(function(el){el.style.fontSize=isMobile?"calc(2.8*var(--vw,1vw))":"calc(1.4*var(--vw,1vw))";});
        document.querySelectorAll(".ring-icon").forEach(function(el){el.style.width=isMobile?"calc(7*var(--vw,1vw))":"calc(4*var(--vw,1vw))";el.style.height=isMobile?"calc(7*var(--vw,1vw))":"calc(2*var(--vw,1vw))";});
        document.querySelectorAll(".ring-item[data-hide-on-mobile]").forEach(function(el){el.style.display=isMobile?"none":"flex";});
        document.getElementById("expand-btn").style.fontSize=isMobile?"calc(2.8*var(--vw,1vw))":"13px";

        var gridCols=isMobile?"4.2fr 1.6fr 1.6fr 1.6fr":"5.8fr 1.6fr 1.6fr";
        var mainNmFs=isMobile?"calc(3.0*var(--vw,1vw))":"calc(1.9*var(--vw,1vw))",subNmFs=isMobile?"calc(3.0*var(--vw,1vw))":"calc(1.8*var(--vw,1vw))";
        var amtFs=isMobile?"calc(3.0*var(--vw,1vw))":"calc(1.9*var(--vw,1vw))",subAmtFs=isMobile?"calc(3.0*var(--vw,1vw))":"calc(1.7*var(--vw,1vw))";
        var lastFs=isMobile?"calc(3.0*var(--vw,1vw))":"calc(1.9*var(--vw,1vw))",pctFs=isMobile?"calc(3.0*var(--vw,1vw))":"calc(1.7*var(--vw,1vw))";
        var catIcoSz=isMobile?"calc(6*var(--vw,1vw))":"calc(4*var(--vw,1vw))",subIcoSz=isMobile?"calc(5*var(--vw,1vw))":"calc(3.1*var(--vw,1vw))";
        var chevFs=isMobile?"calc(5.5*var(--vw,1vw))":"calc(3*var(--vw,1vw))",rowPad=isMobile?"calc(1*var(--vw,1vw)) calc(0.5*var(--vw,1vw))":"calc(0.5*var(--vw,1vw)) calc(0.5*var(--vw,1vw))";

        document.querySelectorAll(".chevron").forEach(function(el){el.style.fontSize=chevFs;});
        document.querySelectorAll(".main-row,.sub-row.visible").forEach(function(el){el.style.gridTemplateColumns=gridCols;el.style.padding=rowPad;});
        document.querySelectorAll(".main-row").forEach(function(el){
        var nc=el.querySelector(".cat-name");if(nc)nc.style.fontSize=mainNmFs;
        var av=el.querySelector(".amt-val");if(av)av.style.fontSize=amtFs;
        var lv=el.querySelector(".last-val");if(lv){lv.style.display=isMobile?"none":"block";lv.style.fontSize=lastFs;}
        var pv=el.querySelector(".pct-val");if(pv)pv.style.fontSize=pctFs;
        var ico=el.querySelector(".cat-ico,.cat-ico-fb");if(ico){ico.style.width=catIcoSz;ico.style.height=catIcoSz;if(ico.className.indexOf("fb")>=0)ico.style.fontSize=isMobile?"calc(4*var(--vw,1vw))":"calc(2.3*var(--vw,1vw))";}
        });
        document.querySelectorAll(".sub-row").forEach(function(el){
        el.style.gridTemplateColumns=gridCols;el.style.padding=rowPad;
        var nc=el.querySelector(".cat-name");if(nc)nc.style.fontSize=subNmFs;
        var av=el.querySelector(".amt-val");if(av)av.style.fontSize=subAmtFs;
        var lv=el.querySelector(".last-val");if(lv){lv.style.display=isMobile?"none":"block";lv.style.fontSize=lastFs;}
        var pv=el.querySelector(".pct-val");if(pv)pv.style.fontSize=pctFs;
        var ico=el.querySelector(".cat-ico,.cat-ico-fb");if(ico){ico.style.width=subIcoSz;ico.style.height=subIcoSz;if(ico.className.indexOf("fb")>=0)ico.style.fontSize=isMobile?"calc(3.5*var(--vw,1vw))":"calc(2*var(--vw,1vw))";}
        });

        //RECENT
        var txIcoSz=isMobile?"calc(12*var(--vw,1vw))":"calc(5*var(--vw,1vw))";
        document.querySelectorAll(".td-detail").forEach(function(el){el.style.fontSize=isMobile?"calc(2.6*var(--vw,1vw))":"calc(2.0*var(--vw,1vw))";});
        document.querySelectorAll(".ttl").forEach(function(el){el.style.fontSize=isMobile?"calc(3.0*var(--vw,1vw))":"calc(1.8*var(--vw,1vw))";});
        document.querySelectorAll(".dtl").forEach(function(el){el.style.fontSize=isMobile?"calc(2.8*var(--vw,1vw))":"calc(1.6*var(--vw,1vw))";});
        document.querySelectorAll(".amt").forEach(function(el){el.style.fontSize=isMobile?"calc(3.2*var(--vw,1vw))":"calc(2.0*var(--vw,1vw))";});
        document.querySelectorAll(".dte").forEach(function(el){el.style.fontSize=isMobile?"calc(2.8*var(--vw,1vw))":"calc(1.6*var(--vw,1vw))";});
        document.querySelectorAll(".tx-group-hdr").forEach(function(el){el.style.fontSize=isMobile?"calc(2.8*var(--vw,1vw))":"calc(1.4*var(--vw,1vw))";});
        document.querySelectorAll(".ico").forEach(function(el){el.style.width=txIcoSz;el.style.height=txIcoSz;});
        document.querySelectorAll(".ico-fb").forEach(function(el){el.style.width=txIcoSz;el.style.height=txIcoSz;el.style.fontSize=isMobile?"calc(6*var(--vw,1vw))":"calc(4*var(--vw,1vw))";});
        document.querySelectorAll(".row").forEach(function(el){el.style.padding=isMobile?"calc(3.3*var(--vw,1vw)) 0":"calc(2*var(--vw,1vw)) 0";});
        document.querySelectorAll(".row.expanded").forEach(function(el){el.style.padding=isMobile?"calc(3.3*var(--vw,1vw)) calc(1.5*var(--vw,1vw))":"calc(2*var(--vw,1vw)) calc(1.5*var(--vw,1vw))";});

        caApplyLayout();
        buildColHdr();
        //positionTabLine();
    }

    var CSV_URL = "sheet://csv?output=csv&gid=1737926422";
    var COL_ACTIVE=0,COL_NAME=1,COL_START=3,COL_EXPIRY=4,COL_PRICE=5,COL_ICON=9;
    function csvRow(line){var cols=[],cur="",inQ=false;for(var i=0;i<line.length;i++){var c=line[i];if(c==='"')inQ=!inQ;else if(c===','&&!inQ){cols.push(cur);cur=""}else cur+=c}cols.push(cur);return cols.map(function(s){return s.replace(/^"|"$/g,"").trim()})}function parseBool(s){if(!s)return false;var v=s.trim().toLowerCase();return v==="true"||v==="1"||v==="yes"||v==="active"||v==="x"||v==="✓"}function parseAmt(raw){if(!raw)return 0;var s=raw.trim();var neg=false;if(s.charAt(0)==="("&&s.charAt(s.length-1)===")"){neg=true;s=s.slice(1,-1)}s=s.replace(/[^\d,.\-]/g,"");if(s===""||s==="-")return 0;if(s.charAt(0)==="-"){neg=true;s=s.slice(1)}var lastComma=s.lastIndexOf(","),lastDot=s.lastIndexOf(".");if(lastComma>-1&&lastDot>-1){if(lastComma>lastDot)s=s.replace(/\./g,"").replace(",",".");else s=s.replace(/,/g,"")}else if(lastComma>-1){var afterComma=s.length-lastComma-1;var commaCount=(s.match(/,/g)||[]).length;if(commaCount===1&&afterComma<=2)s=s.replace(",",".");else s=s.replace(/,/g,"")}else if(lastDot>-1){var afterDot=s.length-lastDot-1;var dotCount=(s.match(/\./g)||[]).length;if(!(dotCount===1&&afterDot<=2))s=s.replace(/\./g,"")}var v=parseFloat(s);if(isNaN(v))return 0;return neg?-v:v}function parseSheetDate(raw){if(!raw)return null;var s=raw.trim();var iso=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(iso)return new Date(parseInt(iso[1]),parseInt(iso[2])-1,parseInt(iso[3]));var dmy=s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);if(dmy){var a=parseInt(dmy[1]),b=parseInt(dmy[2]),y=parseInt(dmy[3]);var day=a,month=b;if(a<=12&&b>12){day=b;month=a}return new Date(y,month-1,day)}var d=new Date(s);return isNaN(d.getTime())?null:d}function fmtFull(v){var sign=v<0?"\u2212":"";return sign+"\u20ab"+Math.round(Math.abs(v)).toLocaleString("en-US")}function fmtBudgetNum(v){if(window.innerWidth>480&&window.innerWidth<1100){return(v<0?"\u2212":"")+"\u20ab"+formatCleanShortNumber(Math.abs(v))}return fmtFull(v)}function fmtExpiryDate(d){if(!d)return"\u2014";var months=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];return d.getDate()+" "+months[d.getMonth()]+", "+d.getFullYear()}function stripEmoji(str){return(str||"").replace(/\p{Emoji_Presentation}|\p{Extended_Pictographic}/gu,"").trim()}
    var TABLET_SHORT_NAMES={"kungfu stocks pro":"KFSP","youtube premium":"Youtube"};function getTabletName(n){var k=(n||"").toLowerCase();return TABLET_SHORT_NAMES[k]||n}var MOBILE_SHORT_NAMES=[{match:"kungfu stocks pro",short:"Kungfu Stocks Pro"},{match:"youtube premium",short:"Youtube Premium"}];
    function getDisplayName(fullName,isMobile){if(!isMobile)return fullName;for(var n=(fullName||"").toLowerCase(),i=0;i<MOBILE_SHORT_NAMES.length;i++)if(n===MOBILE_SHORT_NAMES[i].match)return MOBILE_SHORT_NAMES[i].short;return fullName}
    function iconFor(name){for(var n=(name||"").toLowerCase(),palette=["#7c6cff","#f472b6","#14b8a6","#fbbf24","#60a5fa","#f87171","#a78bfa"],hash=0,j=0;j<n.length;j++)hash=31*hash+n.charCodeAt(j)>>>0;return{bg:palette[hash%palette.length],ltr:(name||"?").trim().charAt(0).toUpperCase()||"?"}}
    var lastLoadedItems=[],globalSubItems=[],globalTxItems=[];
    function loadSubscriptions(){var totalVal=document.getElementById("sub-total-val"),totalExclVal=document.getElementById("sub-total-excl-val"),loadingEl=document.getElementById("sub-loading");document.getElementById("sub-list"),loadingEl&&(loadingEl.style.display="block"),totalVal&&(totalVal.classList.add("sub-loading-pulse"),totalVal.textContent="—"),totalExclVal&&(totalExclVal.classList.add("sub-loading-pulse"),totalExclVal.textContent="—"),fetch(CSV_URL+"&t="+Date.now(),{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.text()}).then(function(text){var rows=text.split("\n").filter(function(l){return l.trim()}).map(csvRow);rows=rows.slice(1);var items=[];rows.forEach(function(cols,index){if(parseBool(cols[COL_ACTIVE])){var rawName=(cols[COL_NAME]||"").trim();if(rawName){var name=stripEmoji(rawName)||rawName,price=parseAmt(cols[COL_PRICE]),startdate=parseSheetDate(cols[COL_START]||""),expiry=parseSheetDate(cols[COL_EXPIRY]||""),iconUrl=(cols[COL_ICON]||"").trim();items.push({id:index,name,price,startdate,expiry,iconUrl})}}});var priorityKeywords=["youtube","netflix","icloud"];function isPriorityItem(item){var nameLower=(item.name||"").toLowerCase();return priorityKeywords.some(function(keyword){return-1!==nameLower.indexOf(keyword)})}items.sort(function(a,b){var aPriority=isPriorityItem(a),bPriority=isPriorityItem(b);if(aPriority&&!bPriority)return-1;if(!aPriority&&bPriority)return 1;var now=Date.now(),timeA=a.expiry?new Date(a.expiry).getTime():1/0,timeB=b.expiry?new Date(b.expiry).getTime():1/0;return isNaN(timeA)&&(timeA=1/0),isNaN(timeB)&&(timeB=1/0),Math.abs(timeA-now)-Math.abs(timeB-now)}),lastLoadedItems=items,globalSubItems=items,totalVal&&totalVal.classList.remove("sub-loading-pulse"),totalExclVal&&totalExclVal.classList.remove("sub-loading-pulse"),renderSubscriptions(items);var now=new Date,hh=String(now.getHours()).padStart(2,"0"),mm=String(now.getMinutes()).padStart(2,"0"),lastUpdatedEl=document.getElementById("sub-last-updated");lastUpdatedEl&&(lastUpdatedEl.textContent=hh+":"+mm+" ago")}).catch(function(err){totalVal&&totalVal.classList.remove("sub-loading-pulse"),totalExclVal&&totalExclVal.classList.remove("sub-loading-pulse");var errLoadingEl=document.getElementById("sub-loading");errLoadingEl&&(errLoadingEl.style.display="block",errLoadingEl.textContent="Error: "+err.message)})}
    function renderSubscriptions(items){globalSubItems=items,window.__jpSubsChanged&&setTimeout(window.__jpSubsChanged,0),document.getElementById("sub-loading").style.display="none";var listEl=document.getElementById("sub-list");if(listEl.innerHTML="",!items.length){var empty=document.createElement("div");empty.id="sub-empty",empty.textContent="No active subscriptions found.",listEl.appendChild(empty)}var isMobile=window.innerWidth<=1024,total=0,totalExclKfs=0;function animateNumber(elementId,targetVal){var el=document.getElementById(elementId);if(el){var formattedStr=fmtFull(targetVal);el.innerHTML="",el.classList.add("sub-num-container");for(var i=0;i<formattedStr.length;i++){var char=formattedStr[i],charSpan=document.createElement("span");if(charSpan.className="sub-char-box",/\d/.test(char)){var digit=parseInt(char,10),reel=document.createElement("span");reel.className="sub-digit-reel";for(var stripHtml="",d=0;d<=9;d++)stripHtml+='<span class="sub-digit-item">'+d+"</span>";reel.innerHTML=stripHtml;var delay=.04*i+"s";reel.style.animationDelay=delay,reel.style.setProperty("--target-y","-"+10*digit+"%"),reel.classList.add("roll-up"),charSpan.appendChild(reel)}else charSpan.className="sub-char-static",charSpan.textContent=char;el.appendChild(charSpan)}}}items.forEach(function(item,index){total+=item.price,item.name.toLowerCase().indexOf("kungfu stocks pro")<0&&(totalExclKfs+=item.price);var icon=iconFor(item.name),swipeContainer=document.createElement("div");swipeContainer.className="sub-swipe-container sub-row-animate",swipeContainer.style.animationDelay=.05*index+"s";var itemId=item.id||index;swipeContainer.setAttribute("data-id",itemId);var editAction=document.createElement("div");editAction.className="sub-edit-action",editAction.style.position="absolute",editAction.style.right="60px",editAction.style.top="0",editAction.style.bottom="0",editAction.style.width="60px",editAction.addEventListener("click",function(e){e.preventDefault(),e.stopPropagation(),editSubscription(itemId)}),editAction.addEventListener("touchend",function(e){e.preventDefault(),e.stopPropagation(),editSubscription(itemId)},{passive:!1}),editAction.innerHTML='\n                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">\n                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>\n                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>\n                </svg>\n            ';var deleteAction=document.createElement("div");deleteAction.className="sub-delete-action",deleteAction.style.position="absolute",deleteAction.style.right="0px",deleteAction.style.top="0",deleteAction.style.bottom="0",deleteAction.style.width="60px",deleteAction.addEventListener("click",function(e){e.preventDefault(),e.stopPropagation(),deleteSubscription(itemId)}),deleteAction.addEventListener("touchend",function(e){e.preventDefault(),e.stopPropagation(),deleteSubscription(itemId)},{passive:!1}),deleteAction.innerHTML='\n                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">\n                <polyline points="3 6 5 6 21 6"></polyline>\n                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>\n                <line x1="10" y1="11" x2="10" y2="17"></line>\n                <line x1="14" y1="11" x2="14" y2="17"></line>\n                </svg>\n            ';var row=document.createElement("div");row.className="subs-row",row.style.outline="none",row.style.position="relative",row.style.borderRadius="10px",row.style.overflow="hidden",row.style.backgroundImage="linear-gradient(rgba(255,255,255,0.08), rgba(255,255,255,0.08))",row.style.backgroundSize="100% 0.5px",row.style.backgroundRepeat="no-repeat",row.style.backgroundPosition="center bottom";var nowTime=Date.now(),startTime=item.startdate?new Date(item.startdate).getTime():nowTime,expiryTime=item.expiry?new Date(item.expiry).getTime():nowTime,progressPct=100;progressPct=expiryTime>startTime?Math.max(0,Math.min(100,(nowTime-startTime)/(expiryTime-startTime)*100)):expiryTime<=nowTime?100:0;var progLine=document.createElement("div");progLine.style.position="absolute",progLine.style.bottom="0",progLine.style.left="0",progLine.style.height="1px",progLine.style.width=progressPct+"%",progLine.style.backgroundImage="linear-gradient(to right, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.8))",progLine.style.borderTopRightRadius="9999px",progLine.style.borderBottomRightRadius="9999px",progLine.style.zIndex="2";var el,fallbackIcon,iconEl=document.createElement("div");if(iconEl.className="sub-icon sub-icon-animate",iconEl.style.animationDelay=.05*index+.1+"s",item.iconUrl){iconEl.style.background="rgba(255,255,255,0.08)";var imgEl=document.createElement("img");imgEl.src=item.iconUrl,imgEl.style.width="100%",imgEl.style.height="100%",imgEl.style.objectFit="contain",imgEl.style.borderRadius="50%",imgEl.onerror=(el=iconEl,fallbackIcon=icon,function(){el.style.background=fallbackIcon.bg,el.textContent=fallbackIcon.ltr,el.style.display="flex",el.style.alignItems="center",el.style.justifyContent="center"}),iconEl.appendChild(imgEl),iconEl.style.display="flex",iconEl.style.alignItems="center",iconEl.style.justifyContent="center"}else iconEl.style.background=icon.bg,iconEl.textContent=icon.ltr;var mid=document.createElement("div");mid.className="sub-mid";var nameRow=document.createElement("div");nameRow.className="sub-name-row";var nameLeft=document.createElement("div");nameLeft.className="sub-name-left";var nameEl=document.createElement("span");nameEl.className="sub-name",nameEl.textContent=window.innerWidth>480&&window.innerWidth<1100?getTabletName(item.name):getDisplayName(item.name,isMobile);var badge=document.createElement("span");badge.className="sub-badge",badge.textContent="Active",nameLeft.appendChild(nameEl),nameLeft.appendChild(badge);var priceEl=document.createElement("div");priceEl.className="sub-price",priceEl.innerHTML=fmtFull(item.price),nameRow.appendChild(nameLeft),nameRow.appendChild(priceEl);var expEl=document.createElement("div");expEl.className="sub-expiry",expEl.style.display="flex",expEl.style.alignItems="center",expEl.style.justifyContent="space-between",expEl.style.width="100%",expEl.innerHTML='<div class="sub-expiry-left" style="display: flex; align-items: center; gap: 4px;"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg><span>Expired: '+fmtExpiryDate(item.expiry)+'</span></div><span class="sub-price-unit" style="font-size: 14px; font-weight:300; color:rgba(var(--k-255-255-255),0.45);opacity: 0.8; text-align: right;">per month</span>',mid.appendChild(nameRow),mid.appendChild(expEl),row.appendChild(iconEl),row.appendChild(mid),row.appendChild(progLine),swipeContainer.appendChild(editAction),swipeContainer.appendChild(deleteAction),swipeContainer.appendChild(row),attachSwipeEvents(row,swipeContainer),listEl.appendChild(swipeContainer)}),animateNumber("sub-total-val",total),animateNumber("sub-total-excl-val",totalExclKfs),document.getElementById("sub-total-label").innerHTML=items.length+' <span class="hl-teal">active</span> subscription'+(1===items.length?"":"s"),document.getElementById("sub-total-excl-label").innerHTML=' <span class="hl-teal">Excl.</span> KungfuStocksPro'}
    function closeAllSwipeRows(){document.querySelectorAll(".sub-swipe-container").forEach(function(container){container.classList.remove("swiped");var cardRow=container.querySelector(".subs-row, .row");cardRow&&(cardRow.style.transition="transform 0.25s cubic-bezier(0.16, 1, 0.3, 1)",cardRow.style.transform="translateX(0px)");var btn=container.querySelector(".sub-delete-action");btn&&(btn.style.zIndex="1")})}
    function attachSwipeEvents(cardRow,container){var startX=0,currentX=0,isDragging=!1;function handleStart(clientX){document.querySelectorAll(".sub-swipe-container.swiped").forEach(function(el){if(!(window.matchMedia("(min-pointer: fine)").matches&&window.innerWidth>401)&&el!==container){el.classList.remove("swiped");var activeRow=el.querySelector(".subs-row, .row");activeRow&&(activeRow.style.transform="translateX(0px)");var activeDelBtn=el.querySelector(".sub-delete-action");activeDelBtn&&(activeDelBtn.style.zIndex="1");var activeEditBtn=el.querySelector(".sub-edit-action");activeEditBtn&&(activeEditBtn.style.zIndex="1")}}),startX=clientX,cardRow.style.transition="none"}function handleMove(clientX){var diffX=(currentX=clientX)-startX;if(diffX<0){var translateAmount=Math.max(diffX,-120);cardRow.style.transform="translateX("+translateAmount+"px)"}}function handleEnd(){var delBtn,editBtn,diffX=currentX-startX;(cardRow.style.transition="transform 0.2s cubic-bezier(0.16, 1, 0.3, 1)",diffX<-60)?(container.classList.add("swiped"),cardRow.style.transform="translateX(-120px)",(delBtn=container.querySelector(".sub-delete-action"))&&(delBtn.style.zIndex="3"),(editBtn=container.querySelector(".sub-edit-action"))&&(editBtn.style.zIndex="3")):(container.classList.remove("swiped"),cardRow.style.transform="translateX(0px)",(delBtn=container.querySelector(".sub-delete-action"))&&(delBtn.style.zIndex="1"),(editBtn=container.querySelector(".sub-edit-action"))&&(editBtn.style.zIndex="1"));startX=0,currentX=0}cardRow.addEventListener("touchstart",function(e){handleStart(e.touches[0].clientX)},{passive:!0}),cardRow.addEventListener("touchmove",function(e){handleMove(e.touches[0].clientX)},{passive:!0}),cardRow.addEventListener("touchend",function(){handleEnd()}),cardRow.addEventListener("mousedown",function(e){isDragging=!0,handleStart(e.clientX),cardRow.style.cursor="grabbing"}),window.addEventListener("mousemove",function(e){isDragging&&handleMove(e.clientX)}),window.addEventListener("mouseup",function(){isDragging&&(isDragging=!1,cardRow.style.cursor="grab",handleEnd())})}
    window.addEventListener("resize",function(){globalSubItems&&globalSubItems.length&&renderSubscriptions(globalSubItems)}),window.addEventListener("resize",function(){globalTxItems&&globalTxItems.length&&buildTxRow(globalTxItems)});

    /* ══ ADD RECORD (writes to the sheet via Apps Script Web App) ══ */
    var APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzQgjm2gs0eWjUPm7HA3zLzbT8BjSt3nN3wTBkBU4Iq7va6pT7H9kxKJ8Z9MykmJWMj/exec";
    var EXPENSE_APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzyQQ3gTY3beE1ZFtb0Ft_EELa3GtEbuvYTS0JUq9OOYkxQzxjaRcTRXYbWwVtMn7vERQ/exec";

    var addOverlay = document.getElementById("add-modal-overlay");
    var addStatusEl = document.getElementById("add-status");
    var addSubmitBtn = document.getElementById("add-submit-btn");

    document.getElementById("add-fab").addEventListener("click",function(){document.getElementById("add-title").value="",document.getElementById("add-total-amount").value="",document.getElementById("add-amount").value="","undefined"!=typeof addSubCalState&&(addSubCalState.rangeStart=null,addSubCalState.rangeEnd=null,addSubCalState.hoverDate=null);var startDateEl=document.getElementById("add-start-date");startDateEl&&(startDateEl.value="");var endDateEl=document.getElementById("add-end-date");endDateEl&&(endDateEl.value="");var triggerTextEl=document.getElementById("add-sub-date-trigger-text");triggerTextEl&&(triggerTextEl.textContent="Select date range");var addUserEl=document.getElementById("add-user");addUserEl&&(addUserEl.value="1"),addStatusEl&&(addStatusEl.textContent="",addStatusEl.className="add-status"),addOverlay&&addOverlay.classList.add("open"),selectPriceMode("monthly")});
    document.getElementById("add-cancel-btn").addEventListener("click",function(){addOverlay.classList.remove("open"),document.querySelectorAll('[id="add-sub-cal-menu"]').forEach(function(el){el.remove()})});
    var addCancelBtn = document.getElementById("add-cancel-btn") || document.getElementById("add-close-btn");
    var addSubmitBtn = document.getElementById("add-submit-btn");
    var addStatusEl = document.getElementById("add-status-el") || document.getElementById("add-status");
    var addOverlay = document.getElementById("add-modal-overlay") || document.getElementById("add-overlay");

    addCancelBtn&&(Object.assign(addCancelBtn.style,{flex:"1",background:"rgba(255, 255, 255, 0.1)",border:"none",color:"#fff",padding:"12px",borderRadius:"8px",fontSize:"14px",fontWeight:"500",cursor:"pointer",transition:"background 0.2s"}),addCancelBtn.addEventListener("click",function(){addOverlay&&addOverlay.classList.remove("open")}));
    if(addSubmitBtn){Object.assign(addSubmitBtn.style,{flex:"1",background:"#2b394a",border:"none",color:"#fff",padding:"12px",borderRadius:"8px",fontSize:"14px",fontWeight:"600",cursor:"pointer",transition:"background 0.2s"});var actionContainer=addSubmitBtn.parentElement;actionContainer&&(actionContainer.style.display="flex",actionContainer.style.gap="12px",actionContainer.style.marginTop="16px")}
    function showStatusInPlace(msg,isError){addStatusEl&&(addStatusEl.textContent=msg,addStatusEl.className="add-status "+(isError?"error":"success"),addCancelBtn&&(addCancelBtn.style.display="none"),addSubmitBtn&&(addSubmitBtn.style.display="none"))}
    function restoreButtons(){addCancelBtn&&(addCancelBtn.style.display="block"),addSubmitBtn&&(addSubmitBtn.style.display="block"),addStatusEl&&(addStatusEl.textContent="",addStatusEl.className="add-status")}
    document.getElementById("add-submit-btn").addEventListener("click",function(){var title=document.getElementById("add-title").value.trim(),totalamount=document.getElementById("add-total-amount").value,amount=document.getElementById("add-amount").value,startdate=document.getElementById("add-start-date").value,enddate=document.getElementById("add-end-date").value,users=document.getElementById("add-user").value;if(!startdate||!enddate||!title||!amount&&!totalamount)return showStatusInPlace("Dates, Title, and Amount are required.",!0),void setTimeout(restoreButtons,2e3);addSubmitBtn.disabled=!0,showStatusInPlace("Saving…",!1),fetch(APPS_SCRIPT_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain"},body:JSON.stringify({title,totalamount,amount,startdate,enddate,users})}).then(function(){showStatusInPlace("Saved!",!1),triggerPaperFirework(null),setTimeout(function(){addOverlay.classList.remove("open"),addSubmitBtn.disabled=!1,restoreButtons(),loadSubscriptions()},700)}).catch(function(err){showStatusInPlace("Error: "+err.message,!0),addSubmitBtn.disabled=!1,setTimeout(restoreButtons,2500)})});

    function deleteSubscription(itemId){var targetItem=globalSubItems.find(function(i){return i.id===itemId})||globalSubItems[itemId]||null;if(targetItem){var existingModal=document.getElementById("custom-delete-modal");existingModal&&existingModal.remove();var modalOverlay=document.createElement("div");modalOverlay.id="custom-delete-modal",Object.assign(modalOverlay.style,{position:"fixed",top:"0",left:"0",width:"100%",height:"100%",backgroundColor:"rgba(0, 0, 0, 0.6)",backdropFilter:"blur(4px)",webkitBackdropFilter:"blur(4px)",zIndex:"999999",display:"flex",alignItems:"flex-start",justifyContent:"center",paddingTop:"200px",justifyContent:"center",opacity:"0",transition:"opacity 0.2s ease"});var iconStr=(targetItem.iconUrl||"").trim(),iconHtml="",fallbackChar=targetItem.name?targetItem.name.charAt(0):"?",fallbackDivString=`<div class=\\'ico-fb\\' style=\\'width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); background: rgba(255,255,255,0.1); color: rgba(255,255,255,0.7); display: flex; align-items: center; justify-content: center; border-radius: 6px; font-size: 13px; font-weight: 600; text-transform: uppercase;\\'>${fallbackChar}</div>`;iconHtml=0===iconStr.indexOf("http")?`<img src="${iconStr}" class="ico" style="width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); object-fit: contain; flex-shrink: 0; border-radius: 50%;" onerror="this.outerHTML='${fallbackDivString}'"/>`:`<div class="ico-fb" style="width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); background: rgba(var(--k-255-255-255),0.1); color: rgba(var(--k-255-255-255),0.7); display: flex; align-items: center; justify-content: center; border-radius: 6px; font-size: 13px; font-weight: 600; text-transform: uppercase;">${iconStr||fallbackChar}</div>`,modalOverlay.innerHTML=`\n        <div class="expense-edit-modal"><div style="width: 100%;">\n            <div style="display: flex; align-items: center; justify-content: center;">${iconHtml}</div>\n            <h3 style="color: rgb(var(--k-255-255-255)); margin: 0 0 12px 0; text-align: center; font-size: 16px!important; font-weight: 600;">Delete Subscription?</h3>\n            <p style="color: rgba(var(--k-255-255-255),0.6); text-align: center;margin: 0 0 24px 0; font-size: 14px; line-height: 1.4;">Are you sure you want to permanently remove <strong style="color: rgb(var(--k-255-255-255)); font-weight: 500;">${targetItem.name}</strong>?</p>\n            <div style="display: flex; gap: 12px;">\n            <button id="custom-del-cancel" style="flex: 1; background: rgba(var(--k-255-255-255),0.08); border: none; color: rgb(var(--k-255-255-255)); padding: 12px; border-radius: 8px; font-size: 14px!important;font-weight: 500; cursor: pointer;">Cancel</button>\n            <button id="custom-del-confirm" style="flex: 1; background: #ff4d4d; border: none; color: #fff; padding: 12px; border-radius: 8px; font-size: 14px!important;font-weight: 600; cursor: pointer;">Delete</button>\n            </div>\n        </div></div>\n        `,document.body.insertAdjacentElement("beforeend",modalOverlay),setTimeout(function(){modalOverlay.style.opacity="1"},10);var cleanupModal=function(){modalOverlay.style.opacity="0",setTimeout(function(){modalOverlay.remove()},200),closeAllSwipeRows()};document.getElementById("custom-del-cancel").addEventListener("click",function(e){e.preventDefault(),cleanupModal()}),document.getElementById("custom-del-confirm").addEventListener("click",function(e){e.preventDefault();var targetContainer=document.querySelector(`[data-id="${itemId}"]`);targetContainer&&(targetContainer.style.opacity="0.3",targetContainer.style.pointerEvents="none"),cleanupModal();var deletePayload={action:"delete",date:targetItem.date,detail:targetItem.detail||targetItem.rawDetail,amount:targetItem.amount};fetch(APPS_SCRIPT_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain"},body:JSON.stringify(deletePayload)}).then(function(){triggerPaperFirework(null),setTimeout(function(){loadSubscriptions()},300)}).catch(function(err){alert("Failed to delete records: "+err.message),loadSubscriptions()})})}else alert("Subscription could not be verified.")}
    function editSubscription(elementOrItem) {
      var targetItem = null;
      var rowContainer = null;
      if (elementOrItem && typeof elementOrItem.closest === "function") {
          rowContainer = elementOrItem.closest(".sub-swipe-container");
      }
      rowContainer || (rowContainer = document.querySelector(".sub-swipe-container.swiped") || document.querySelector(".sub-swipe-container:hover") || document.querySelector(".sub-swipe-container"));
      
      if (rowContainer && !targetItem) {
          var itemId = rowContainer.getAttribute("data-id");
          if (typeof globalSubItems !== "undefined" && globalSubItems) {
              targetItem = globalSubItems.find(function(item, idx) {
                  return (item.id || idx).toString() === itemId.toString();
              });
          }
      }
      
      if (!targetItem) {
          console.error("FAIL: Target subscription item is null.");
          alert("Unable to validate subscription details: No data received.");
          return;
      }

      var modalId="edit-sub-modal-overlay",existingModal=document.getElementById(modalId);existingModal&&existingModal.remove();var modalOverlay=document.createElement("div");modalOverlay.className="add-modal-overlay open",modalOverlay.id=modalId;var fallbackChar="",fallbackDivString=`<div class="ico-fb" style="width: 28px; height: 28px; background: rgba(var(--k-255-255-255),0.1); color: rgba(var(--k-255-255-255),0.7); display: inline-flex; align-items: center; justify-content: center; border-radius: 6px; font-size: 12px; font-weight: 600; text-transform: uppercase; vertical-align: middle;">${fallbackChar}</div>`,iconHtml=fallbackDivString;targetItem.iconUrl&&0===targetItem.iconUrl.trim().indexOf("http")&&(iconHtml=`<img src="${targetItem.iconUrl}" class="ico" style="width: 28px; height: 28px; object-fit: contain; border-radius: 50%; vertical-align: middle;" onerror="this.outerHTML='${fallbackDivString}`);var monthlyVal=targetItem.price||0,yearlyVal=12*monthlyVal,startVal="",startDateObj=null;targetItem.startdate&&(startDateObj=new Date(targetItem.startdate),isNaN(startDateObj.getTime())||(startVal=startDateObj.toISOString().split("T")[0]));var endVal="",endDateObj=null;(targetItem.expiry||targetItem.enddate)&&(endDateObj=new Date(targetItem.expiry||targetItem.enddate),isNaN(endDateObj.getTime())||(endVal=endDateObj.toISOString().split("T")[0])),"undefined"!=typeof addSubCalState&&(addSubCalState.rangeStart=startDateObj&&!isNaN(startDateObj.getTime())?startDateObj:null,addSubCalState.rangeEnd=endDateObj&&!isNaN(endDateObj.getTime())?endDateObj:null,addSubCalState.hoverDate=null,startDateObj&&!isNaN(startDateObj.getTime())&&(addSubCalState.viewMonth=startDateObj.getMonth(),addSubCalState.viewYear=startDateObj.getFullYear()));var initialRangeText="Select a date range";startDateObj&&endDateObj&&!isNaN(startDateObj.getTime())&&!isNaN(endDateObj.getTime())?initialRangeText=formatDateLong(startDateObj)+" - "+formatDateLong(endDateObj):startDateObj&&!isNaN(startDateObj.getTime())&&(initialRangeText=formatDateLong(startDateObj)+"  →  Select end date");var triggerTextVal="Select date range";startDateObj&&endDateObj&&!isNaN(startDateObj.getTime())&&!isNaN(endDateObj.getTime())?triggerTextVal=formatDateLong(startDateObj)+" - "+formatDateLong(endDateObj):startDateObj&&!isNaN(startDateObj.getTime())&&(triggerTextVal=formatDateLong(startDateObj)+"  →  Select end date");

      modalOverlay.innerHTML = `
      <div class="expense-edit-modal"><div style="width: 100%;">
          <div style="display: flex; padding-bottom: 16px; gap:8px;">
            <div style="display: flex;">
                <div style="display: flex; align-items: center; flex-shrink: 0;">${iconHtml}</div>
                <input type="text" id="edit-sub-title" value="${targetItem.name || ''}" style="width: 100%; text-align:left!important;background: transparent; border-width: medium medium 1px; border-style: none none dashed; border-color: currentcolor currentcolor rgba(var(--k-255-255-255),0.2); border-image: none; padding: 0px 0px 2px; color: rgb(var(--k-255-255-255)); font-size: 20px; font-weight: 300; font-family: &quot;DM Sans&quot;; text-align: right; outline: none;">
            </div>
          </div>

          <div class="price-toggle-wrap">
              <div class="price-toggle-card selected" id="edit-monthly-price-card" onclick="selectPriceMode('monthly')">
                  <div class="price-toggle-label">Monthly</div>
                  <div class="price-toggle-amt-row">
                      <span class="price-toggle-currency">₫</span>
                      <input type="text" inputmode="decimal" id="edit-sub-amount"
                          class="price-toggle-input"
                          value="${monthlyVal ? new Intl.NumberFormat('en-US').format(monthlyVal) : ''}"
                          placeholder="0"
                          oninput="handleAddSubAmountInput(this)"
                          onclick="event.stopPropagation(); selectPriceMode('monthly');">
                  </div>
              </div>

              <div class="price-toggle-card" id="edit-total-price-card" onclick="selectPriceMode('total')">
                  <div class="price-toggle-label">Yearly</div>
                  <div class="price-toggle-amt-row">
                      <span class="price-toggle-currency">₫</span>
                      <input type="text" inputmode="decimal" id="edit-sub-total-amount"
                          class="price-toggle-input"
                          value="${yearlyVal ? new Intl.NumberFormat('en-US').format(yearlyVal) : ''}"
                          placeholder="0"
                          oninput="handleAddSubAmountInput(this)"
                          onclick="event.stopPropagation(); selectPriceMode('total');">
                  </div>
              </div>
          </div>

          <div class="add-field">
              <label>Subscription Period</label>
              <div class="th-filter-wrap" onclick="toggleAddSubDatePicker(event)" style="position: relative; width: 100%;">
                  <div id="edit-sub-date-trigger" class="add-sub-date-trigger">
                      <span id="edit-sub-date-trigger-text">${triggerTextVal}</span>
                      <i class="bi bi-calendar" style="color: rgba(var(--k-255-255-255),0.5); font-size: 16px!important;"></i>
                  </div>
                  <input type="hidden" id="edit-sub-start-date" value="${startVal}">
                  <input type="hidden" id="edit-sub-end-date" value="${endVal}">
                  <div class="col-menu col-menu-date-range" id="edit-sub-cal-menu">
                    <div class="cal-header">
                        <button type="button" class="cal-nav-btn" onclick="addSubCalNavigate(event, -1)"><i class="bi bi-chevron-left"></i></button>
                        <div class="cal-month-label" id="edit-sub-cal-month-label">—</div>
                        <button type="button" class="cal-nav-btn" onclick="addSubCalNavigate(event, 1)"><i class="bi bi-chevron-right"></i></button>
                    </div>
                    <div class="cal-range-display" id="edit-sub-cal-range-display">${initialRangeText}</div>
                    <div class="cal-weekdays">
                        <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
                    </div>
                    <div class="cal-grid" id="edit-sub-cal-grid"></div>
                    <div class="col-menu-divider"></div>
                    <div class="date-range-actions">
                        <button type="button" class="date-range-btn date-range-clear" onclick="clearAddSubDateRange(event)">Clear</button>
                        <button type="button" class="date-range-btn date-range-apply" onclick="applyAddSubDateRange(event)">Apply</button>
                    </div>
                </div>
              </div>
          </div>

          <div class="add-actions">
            <button class="add-cancel-btn" id="sub-edit-cancel-btn">Cancel</button>
            <button class="add-submit-btn" id="sub-edit-save-btn">Update</button>
          </div>
          <div class="add-status" id="edit-sub-status"></div>
        </div>
      </div></div>
      `;

      document.body.insertAdjacentElement("beforeend",modalOverlay);var cleanupModal=function(){modalOverlay.remove(),document.querySelectorAll(".sub-swipe-container.swiped").forEach(function(item){item.classList.remove("swiped")})},resetRowInterface=function(){document.querySelectorAll(".sub-swipe-container").forEach(function(el){el.style.opacity="1",el.style.transform="translateX(0px)",el.classList.remove("swiped")})};document.getElementById("sub-edit-cancel-btn").addEventListener("click",function(e){e.preventDefault(),cleanupModal(),resetRowInterface()});
      document.getElementById("sub-edit-save-btn").addEventListener("click",function(e){e.preventDefault();var titleEl=document.getElementById("edit-sub-title"),monthlyEl=document.getElementById("edit-sub-amount"),yearlyEl=document.getElementById("edit-sub-total-amount"),startDateEl=document.getElementById("edit-sub-start-date"),endDateEl=document.getElementById("edit-sub-end-date"),statusEl=document.getElementById("edit-sub-status"),updatedTitle=titleEl?titleEl.value.trim():"",updatedMonthly=monthlyEl&&Number(monthlyEl.value.replace(/,/g,""))||0,updatedYearly=yearlyEl&&Number(yearlyEl.value.replace(/,/g,""))||0,updatedStart=startDateEl?startDateEl.value:"",updatedEnd=endDateEl?endDateEl.value:"";if(updatedTitle){var finalMonthly=updatedMonthly>0?updatedMonthly:updatedYearly>0?updatedYearly/12:0,finalTotal=updatedYearly>0?updatedYearly:updatedMonthly>0?12*updatedMonthly:0,updatePayload={action:"edit",oldTitle:targetItem.name,title:updatedTitle,amount:finalMonthly,totalamount:finalTotal,startdate:updatedStart,enddate:updatedEnd};statusEl&&(statusEl.textContent="Processing...",statusEl.style.color="#f8f9fa"),fetch(APPS_SCRIPT_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain"},body:JSON.stringify(updatePayload)}).then(function(){statusEl&&(statusEl.textContent="Successfully updated!",statusEl.style.color="#75b798"),triggerPaperFirework(null),setTimeout(function(){cleanupModal(),resetRowInterface(),"function"==typeof loadSubscriptions&&loadSubscriptions()},1200)}).catch(function(err){statusEl&&(statusEl.textContent="Failed: "+err.message,statusEl.style.color="#ea868f")})}else statusEl&&(statusEl.textContent="Service name cannot be empty.",statusEl.style.color="#ea868f")});
    }
    
    function handleAddSubAmountInput(el){var raw=el.value.replace(/[^\d]/g,"");el.value=""===raw?"":parseInt(raw,10).toLocaleString("en-US");var isEdit=0===el.id.indexOf("edit-"),monthlyId=isEdit?"edit-sub-amount":"add-amount",totalId=isEdit?"edit-sub-total-amount":"add-total-amount",monthlyInput=document.getElementById(monthlyId),yearlyInput=document.getElementById(totalId);if(el.id===totalId){var yearlyVal=""===raw?0:parseInt(raw,10);if(monthlyInput)if(yearlyVal>0){var calculatedMonthly=Math.round(yearlyVal/12);monthlyInput.value=calculatedMonthly.toLocaleString("en-US"),monthlyInput.dataset.autoCalculated="true"}else monthlyInput.value="",delete monthlyInput.dataset.autoCalculated}else if(el.id===monthlyId){var monthlyVal=""===raw?0:parseInt(raw,10);if(yearlyInput)if(monthlyVal>0){var calculatedYearly=12*monthlyVal;yearlyInput.value=calculatedYearly.toLocaleString("en-US"),yearlyInput.dataset.autoCalculated="true"}else yearlyInput.value="",delete yearlyInput.dataset.autoCalculated;delete el.dataset.autoCalculated}}function selectPriceMode(mode){currentPriceMode=mode;var monthlyCard=document.getElementById("monthly-price-card");monthlyCard&&monthlyCard.classList.toggle("selected","monthly"===mode);var totalCard=document.getElementById("total-price-card");totalCard&&totalCard.classList.toggle("selected","total"===mode);var editMonthlyCard=document.getElementById("edit-monthly-price-card");editMonthlyCard&&editMonthlyCard.classList.toggle("selected","monthly"===mode);var editTotalCard=document.getElementById("edit-total-price-card");editTotalCard&&editTotalCard.classList.toggle("selected","total"===mode)}var FULL_MONTH_NAMES=["January","February","March","April","May","June","July","August","September","October","November","December"];function formatDateLong(d){return d?FULL_MONTH_NAMES[d.getMonth()]+" "+String(d.getDate()).padStart(2,"0")+", "+d.getFullYear():""}
    function adjustUserCount(delta){var input=document.getElementById("add-user"),next=(parseInt(input.value,10)||1)+delta;next<1&&(next=1),next>999&&(next=999),input.value=next}var currentPriceMode="monthly";function selectPriceMode(mode){currentPriceMode=mode,document.getElementById("monthly-price-card").classList.toggle("selected","monthly"===mode),document.getElementById("total-price-card").classList.toggle("selected","total"===mode)}function syncPriceToggleDisplay(){}
    var addSubCalState={viewMonth:(new Date).getMonth(),viewYear:(new Date).getFullYear(),rangeStart:null,rangeEnd:null,hoverDate:null};function getActiveCalContext(e){var isEdit=!1;e&&e.currentTarget?(0===(e.currentTarget.id||"").indexOf("edit-")||e.currentTarget.closest("#edit-sub-modal-overlay"))&&(isEdit=!0):isEdit=!!document.getElementById("edit-sub-cal-menu")&&document.getElementById("edit-sub-cal-menu").classList.contains("open");return{isEdit,menuId:isEdit?"edit-sub-cal-menu":"add-sub-cal-menu",labelId:isEdit?"edit-sub-cal-month-label":"add-sub-cal-month-label",gridId:isEdit?"edit-sub-cal-grid":"add-sub-cal-grid",displayId:isEdit?"edit-sub-cal-range-display":"add-sub-cal-range-display",startDateId:isEdit?"edit-sub-start-date":"add-start-date",endDateId:isEdit?"edit-sub-end-date":"add-end-date",triggerTextId:isEdit?"edit-sub-date-trigger-text":"add-sub-date-trigger-text"}}function toggleAddSubDatePicker(e){e.stopPropagation();var ctx=getActiveCalContext(e),menu=document.getElementById(ctx.menuId);if(menu){var isOpen=menu.classList.contains("open");if(document.querySelectorAll(".col-menu").forEach(function(m){m.classList.remove("open")}),!isOpen){var rect=e.currentTarget.getBoundingClientRect();document.body.appendChild(menu),menu.style.position="fixed",menu.style.top=rect.bottom+6+"px",menu.style.left=rect.left+"px",menu.style.width=Math.max(rect.width,280)+"px",menu.style.zIndex="9999999",menu.style.transform="none",menu.style.margin="0",menu.classList.add("open"),renderAddSubCalendar(ctx)}}}function renderAddSubCalendar(ctx){ctx||(ctx=getActiveCalContext());var label=document.getElementById(ctx.labelId),grid=document.getElementById(ctx.gridId);if(label&&grid){label.textContent=FULL_MONTH_NAMES[addSubCalState.viewMonth]+" "+addSubCalState.viewYear,updateAddSubRangeDisplay(ctx),grid.innerHTML="";for(var startDow=new Date(addSubCalState.viewYear,addSubCalState.viewMonth,1).getDay(),daysInMonth=new Date(addSubCalState.viewYear,addSubCalState.viewMonth+1,0).getDate(),daysInPrevMonth=new Date(addSubCalState.viewYear,addSubCalState.viewMonth,0).getDate(),today=new Date,i=0;i<42;i++){var cellDate,isOtherMonth=!1,dayNum=i-startDow+1;dayNum<1?(cellDate=new Date(addSubCalState.viewYear,addSubCalState.viewMonth-1,daysInPrevMonth+dayNum),isOtherMonth=!0):dayNum>daysInMonth?(cellDate=new Date(addSubCalState.viewYear,addSubCalState.viewMonth+1,dayNum-daysInMonth),isOtherMonth=!0):cellDate=new Date(addSubCalState.viewYear,addSubCalState.viewMonth,dayNum);var cellEl=document.createElement("div");cellEl.className="cal-day"+(isOtherMonth?" other-month":""),cellEl.dataset.time=cellDate.getTime(),isSameDay(cellDate,today)&&cellEl.classList.add("today"),cellEl.textContent=cellDate.getDate(),function(d,el,currentCtx){el.addEventListener("click",function(e){e.stopPropagation(),addSubSelectDate(d,currentCtx)}),el.addEventListener("mouseenter",function(){addSubCalState.rangeStart&&!addSubCalState.rangeEnd&&(addSubCalState.hoverDate=d,updateAddSubRangeClassesOnly(currentCtx))})}(cellDate,cellEl,ctx),grid.appendChild(cellEl)}updateAddSubRangeClassesOnly(ctx)}}function updateAddSubRangeClassesOnly(ctx){ctx||(ctx=getActiveCalContext());var grid=document.getElementById(ctx.gridId);if(grid){var cells=grid.querySelectorAll(".cal-day"),effectiveEnd=addSubCalState.rangeEnd||addSubCalState.hoverDate;cells.forEach(function(cellEl){cellEl.classList.remove("in-range","range-start","range-end");var cellDate=new Date(parseInt(cellEl.dataset.time,10));if(addSubCalState.rangeStart&&effectiveEnd){var rs=addSubCalState.rangeStart<effectiveEnd?addSubCalState.rangeStart:effectiveEnd,re=addSubCalState.rangeStart<effectiveEnd?effectiveEnd:addSubCalState.rangeStart;cellDate>=rs&&cellDate<=re&&cellEl.classList.add("in-range"),isSameDay(cellDate,rs)&&cellEl.classList.add("range-start"),isSameDay(cellDate,re)&&cellEl.classList.add("range-end")}else addSubCalState.rangeStart&&isSameDay(cellDate,addSubCalState.rangeStart)&&cellEl.classList.add("range-start")}),updateAddSubRangeDisplay(ctx)}}function updateAddSubRangeDisplay(ctx){ctx||(ctx=getActiveCalContext());var display=document.getElementById(ctx.displayId);display&&(addSubCalState.rangeStart&&addSubCalState.rangeEnd?display.textContent=formatDateLong(addSubCalState.rangeStart)+" - "+formatDateLong(addSubCalState.rangeEnd):addSubCalState.rangeStart?display.textContent=formatDateLong(addSubCalState.rangeStart)+"  →  Select end date":display.textContent="Select a date range")}function addSubSelectDate(d,ctx){ctx||(ctx=getActiveCalContext()),!addSubCalState.rangeStart||addSubCalState.rangeStart&&addSubCalState.rangeEnd?(addSubCalState.rangeStart=d,addSubCalState.rangeEnd=null,addSubCalState.hoverDate=null):(d<addSubCalState.rangeStart?(addSubCalState.rangeEnd=addSubCalState.rangeStart,addSubCalState.rangeStart=d):addSubCalState.rangeEnd=d,addSubCalState.hoverDate=null),updateAddSubRangeClassesOnly(ctx)}function addSubCalNavigate(e,dir){e&&(e.stopPropagation(),e.preventDefault());var isEditMenu=document.getElementById("edit-sub-cal-menu")&&document.getElementById("edit-sub-cal-menu").classList.contains("open"),ctx={isEdit:isEditMenu,menuId:isEditMenu?"edit-sub-cal-menu":"add-sub-cal-menu",labelId:isEditMenu?"edit-sub-cal-month-label":"add-sub-cal-month-label",gridId:isEditMenu?"edit-sub-cal-grid":"add-sub-cal-grid",displayId:isEditMenu?"edit-sub-cal-range-display":"add-sub-cal-range-display",startDateId:isEditMenu?"edit-sub-start-date":"add-start-date",endDateId:isEditMenu?"edit-sub-end-date":"add-end-date",triggerTextId:isEditMenu?"edit-sub-date-trigger-text":"add-sub-date-trigger-text"};addSubCalState.viewMonth+=dir,addSubCalState.viewMonth>11?(addSubCalState.viewMonth=0,addSubCalState.viewYear++):addSubCalState.viewMonth<0&&(addSubCalState.viewMonth=11,addSubCalState.viewYear--),renderAddSubCalendar(ctx)}function applyAddSubDateRange(e){e&&(e.stopPropagation(),e.preventDefault());var isEditMenu=document.getElementById("edit-sub-cal-menu")&&document.getElementById("edit-sub-cal-menu").classList.contains("open"),ctx={menuId:isEditMenu?"edit-sub-cal-menu":"add-sub-cal-menu",startDateId:isEditMenu?"edit-sub-start-date":"add-start-date",endDateId:isEditMenu?"edit-sub-end-date":"add-end-date",triggerTextId:isEditMenu?"edit-sub-date-trigger-text":"add-sub-date-trigger-text"};if(addSubCalState.rangeStart&&addSubCalState.rangeEnd){var startISO=addSubCalState.rangeStart.toISOString().slice(0,10),endISO=addSubCalState.rangeEnd.toISOString().slice(0,10),startEl=document.getElementById(ctx.startDateId),endEl=document.getElementById(ctx.endDateId);startEl&&(startEl.value=startISO),endEl&&(endEl.value=endISO);var triggerText=document.getElementById(ctx.triggerTextId);triggerText&&(triggerText.textContent=formatDateLong(addSubCalState.rangeStart)+" - "+formatDateLong(addSubCalState.rangeEnd));var menu=document.getElementById(ctx.menuId);menu&&menu.classList.remove("open")}}function clearAddSubDateRange(e){e.stopPropagation();var ctx=getActiveCalContext(e);addSubCalState.rangeStart=null,addSubCalState.rangeEnd=null,addSubCalState.hoverDate=null;var startEl=document.getElementById(ctx.startDateId),endEl=document.getElementById(ctx.endDateId);startEl&&(startEl.value=""),endEl&&(endEl.value="");var triggerText=document.getElementById(ctx.triggerTextId);triggerText&&(triggerText.textContent="Select date range"),renderAddSubCalendar(ctx)}document.addEventListener("DOMContentLoaded",function(){["add-sub-cal-menu","edit-sub-cal-menu"].forEach(function(id){var menu=document.getElementById(id);menu&&menu.addEventListener("click",function(e){e.stopPropagation()})})});
    function initCashModal() {
      var CASH_APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbw0gHOLH6bNZSOxIsXHRlu7WbXa5e0hpAxwtNquiLBBl4_Lkf79BClUZuCgwgj7CGWO/exec";

      var addCashBtn = document.getElementById("add-cash");
      var cashOverlay = document.getElementById("cash-modal-overlay");
      var cashInput = document.getElementById("cash-modal-input");
      var cashCancel = document.getElementById("cash-modal-cancel");
      var cashSubmit = document.getElementById("cash-modal-submit");
      var cashStatus = document.getElementById("cash-modal-status");
      var cashIconsContainer = document.getElementById("cash-modal-icons");

      if (!addCashBtn || !cashOverlay || !cashSubmit) {
          console.warn("Cash modal elements missing from the DOM. Skipping initialization.");
          return;
      }

      Object.assign(cashOverlay.style,{position:"fixed",top:"0",left:"0",width:"100%",height:"100%",backgroundColor:"rgba(0, 0, 0, 0.75)",backdropFilter:"blur(4px)",webkitBackdropFilter:"blur(4px)",zIndex:"999",display:"none",alignItems:"flex-start",justifyContent:"center",paddingTop:"30px",opacity:"1",overflowX:"hidden"});

      // 1. Click outside overlay to close modal
      cashOverlay.addEventListener("click", function(e) {
          if (e.target === cashOverlay) {
              cashOverlay.style.display = "none";
          }
      });

      // Fixed String Normalizer: Strips Unicode accents/diacritics safely on iOS WebKit
      function normalizeStr(str) {
          if (!str) return "";
          return String(str)
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "") // Strips Unicode accent marks
              .replace(/₫/g, "d").replace(/₫/g, "d")
              .toLowerCase()
              .replace(/[^a-z0-9\s]/gi, "")
              .trim();
      }

      // Lookup Icon matching exact or partial Transaction Detail in cachedTxData
      function getIconForDetail(detailText) {
          if (!detailText) return null;
          var inputNorm = normalizeStr(detailText);
          if (!inputNorm) return null;

          if (typeof cachedTxData !== "undefined" && Array.isArray(cachedTxData)) {
              // First pass: Direct/exact match
              for (var i = 0; i < cachedTxData.length; i++) {
                  var tx = cachedTxData[i];
                  var txDetailNorm = normalizeStr(tx.detail || tx.cleanDetail);
                  if (txDetailNorm && tx.iconUrl && String(tx.iconUrl).trim().indexOf("http") === 0) {
                      if (txDetailNorm === inputNorm) {
                          return tx.iconUrl;
                      }
                  }
              }

              // Second pass: Substring match (e.g. "pho" matches "pho bo")
              for (var j = 0; j < cachedTxData.length; j++) {
                  var tx2 = cachedTxData[j];
                  var txDetailNorm2 = normalizeStr(tx2.detail || tx2.cleanDetail);
                  if (txDetailNorm2 && tx2.iconUrl && String(tx2.iconUrl).trim().indexOf("http") === 0) {
                      if (txDetailNorm2.indexOf(inputNorm) !== -1 || inputNorm.indexOf(txDetailNorm2) !== -1) {
                          return tx2.iconUrl;
                      }
                  }
              }
          }

          return null;
      }

      // Render detected items line by line with Icon, Description, Amount & Total Amount
      function updateLiveIcons() {
          if (!cashIconsContainer) return;
          cashIconsContainer.innerHTML = "";
          var rawText = cashInput.value.trim();
          if (!rawText) return;

          var items = rawText.split(";");
          var parsedItems = [];
          var totalAmount = 0;

          items.forEach(function(item) {
              var trimmed = item.trim();
              if (trimmed) {
                  var parts = trimmed.split("-");
                  if (parts.length >= 2) {
                      var detail = parts[0].trim();
                      var rawAmount = parseFloat(parts[1].trim());
                      var iconUrl = getIconForDetail(detail);

                      if (!isNaN(rawAmount)) {
                          totalAmount += rawAmount;
                      }

                      parsedItems.push({
                          detail: detail,
                          amount: isNaN(rawAmount) ? parts[1].trim() : rawAmount,
                          iconUrl: iconUrl
                      });
                  } else {
                      var detail = trimmed;
                      var iconUrl = getIconForDetail(detail);
                      parsedItems.push({
                          detail: detail,
                          amount: "",
                          iconUrl: iconUrl
                      });
                  }
              }
          });

          if (parsedItems.length === 0) return;

          // Wrapper chứa danh sách các dòng item (có thanh cuộn nếu danh sách dài)
          var listWrapper = document.createElement("div");
          listWrapper.style.cssText = "display: flex; flex-direction: column; gap: 6px; max-height: 180px; overflow-y: auto; width: 100%; padding-right: 2px;font-family:'Alegreya'!important;";

          parsedItems.forEach(function(item) {
              var row = document.createElement("div");
              row.style.cssText = "display: flex; align-items: center; justify-content: space-between; background: rgba(var(--k-255-255-255),0.06); padding: 0px 10px; border-radius: 8px; border: 1px solid rgba(var(--k-255-255-255),0.1);";

              // Phần trái: Icon + Mô tả
              var leftSide = document.createElement("div");
              leftSide.style.cssText = "display: flex; align-items: center; gap: 10px; overflow: hidden;";

              var img = document.createElement("img");
              img.src = item.iconUrl || "";
              img.style.cssText = "width: 28px; height: 28px; border-radius: 50%; border: 1px solid rgba(var(--k-255-255-255),0.2); background: rgb(var(--k-30-34-43)); object-fit: cover; flex-shrink: 0;" + (item.iconUrl ? "" : "display: none;");

              var descSpan = document.createElement("span");
              descSpan.style.cssText = "color: rgb(var(--k-255-255-255)); font-size: 16px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;";
              descSpan.innerText = item.detail || "";

              leftSide.appendChild(img);
              leftSide.appendChild(descSpan);

              // Phần phải: Số tiền
              var amountSpan = document.createElement("span");
              amountSpan.style.cssText = "color: rgb(var(--k-255-255-255)); font-weight: 600; font-size: 16px; flex-shrink: 0; margin-left: 10px;";
              amountSpan.innerText = item.amount !== "" ? (typeof item.amount === 'number' ? item.amount + "k" : item.amount) : "";

              row.appendChild(leftSide);
              row.appendChild(amountSpan);
              listWrapper.appendChild(row);
          });

          cashIconsContainer.appendChild(listWrapper);

          // Dòng hiển thị tổng tiền (Total amount) ở phía cuối
          if (totalAmount > 0) {
              var totalRow = document.createElement("div");
              totalRow.style.cssText = "display: flex; align-items: center; justify-content: space-between; margin-top: 8px; padding: 8px 10px; background: rgba(74, 222, 128, 0.12); border: 1px solid rgba(74, 222, 128, 0.35); border-radius: 8px;font-family:'Alegreya'!important;";
              
              var totalLabel = document.createElement("span");
              totalLabel.style.cssText = "color: rgb(var(--k-255-255-255)); font-weight: 600; font-size: 16px;";
              totalLabel.innerText = "Total amount:";

              var totalValue = document.createElement("span");
              totalValue.style.cssText = "color: rgb(var(--k-255-255-255)); font-weight: 700; font-size: 16px;";
              totalValue.innerText = totalAmount + "k";

              totalRow.appendChild(totalLabel);
              totalRow.appendChild(totalValue);
              cashIconsContainer.appendChild(totalRow);
          }
      }

      // Textarea input event + Enter key handler to submit
      if (cashInput) {
          cashInput.addEventListener("input", function() {
              this.style.height = 'auto';
              this.style.height = (this.scrollHeight) + 'px';
              updateLiveIcons();
          });

          // Enter key submits; Shift+Enter creates a new line
          cashInput.addEventListener("keydown", function(e) {
              if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  cashSubmit.click();
              }
          });
      }

      addCashBtn.addEventListener("click", function() {
          cashInput.value = "";
          cashInput.style.height = '38px';
          if (cashIconsContainer) cashIconsContainer.innerHTML = "";
          cashStatus && (cashStatus.className = "add-status", cashStatus.innerText = "");
          cashOverlay.style.display = "flex";

          // Pre-fetch transaction details if not cached yet
          if ((typeof cachedTxData === "undefined" || !cachedTxData || cachedTxData.length === 0) && typeof fetchTransactionDetails === "function") {
              var dummyContainer = document.createElement("div");
              fetchTransactionDetails("", dummyContainer);
          }

          setTimeout(function() { cashInput.focus(); }, 50);
      });

      cashCancel && cashCancel.addEventListener("click", function() {
          cashOverlay.style.display = "none";
      });

      cashSubmit.addEventListener("click", function() {
          var rawText = cashInput.value.trim();
          if (rawText) {
              cashSubmit.disabled = true;
              var d = new Date();
              var formatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
              var todayStr = formatter.format(d).replace(' ', ' ');
              for (var items = rawText.split(";"), payloadBatch = [], i = 0; i < items.length; i++) {
                  var item = items[i].trim();
                  if (item) {
                      var parts = item.split("-");
                      if (!(parts.length < 2)) {
                          var detail = parts[0].trim(),
                              rawAmount = parseFloat(parts[1].trim());
                          isNaN(rawAmount) || (payloadBatch.push({ type: "Cash", date: todayStr, detail: detail, amount: 1e3 * rawAmount }), console.log(payloadBatch));
                      }
                  }
              }

              if (payloadBatch.length > 0) {
                  fetch(CASH_APPS_SCRIPT_URL, {
                      method: "POST",
                      headers: {
                          "Content-Type": "text/plain"
                      },
                      body: JSON.stringify(payloadBatch)
                  }).catch(function(err) {
                      console.error("Background transmission failed:", err);
                  });

                  cashOverlay.style.display = "none";
                  cashSubmit.disabled = false;
                  cashStatus && (cashStatus.className = "add-status", cashStatus.innerText = "Processing...");
                  addCashBtn && (addCashBtn.classList.add("loading"), addCashBtn.innerHTML = '<span class="btn-spinner"></span>');

                  if (typeof triggerPaperFirework === "function") triggerPaperFirework(null);

                  setTimeout(function() {
                      "function" == typeof loadRecent && loadRecent();
                      cashStatus && (cashStatus.innerText = "Successfully added!");
                      addCashBtn && (addCashBtn.classList.remove("loading"), addAddCashBtnSuccess = true, addCashBtn.classList.add("success-confirm"), addCashBtn.innerHTML = "&#10003;");

                      setTimeout(function() {
                          addCashBtn && (addCashBtn.classList.remove("success-confirm"), addCashBtn.innerHTML = "+");
                      }, 1500);
                  }, 11e3);
              } else {
                  cashStatus && (cashStatus.className = "add-status error", cashStatus.innerText = "Error: Input formatting issue.");
                  cashSubmit.disabled = false;
              }
          }
      });
    }
    window.triggerPaperFirework=function(containerElement){let targetParent=containerElement&&containerElement.nodeType?containerElement:document.body,startX=window.innerWidth/2,startY=window.innerHeight/2;const overlay=document.createElement("div");overlay.style.position="fixed",overlay.style.top="0",overlay.style.left="0",overlay.style.width="100vw",overlay.style.height="100vh",overlay.style.pointerEvents="none",overlay.style.zIndex="2147483647",targetParent.appendChild(overlay);const colors=["#75b798","#0ea5e9","#f59e0b","#f43f5e","#a855f7","#ec4899","#10b981"];for(let i=0;i<60;i++){const piece=document.createElement("div");piece.style.position="absolute",piece.style.left=startX+"px",piece.style.top=startY+"px",piece.style.width=4+4*Math.random()+"px",piece.style.height=10+8*Math.random()+"px",piece.style.backgroundColor=colors[Math.floor(Math.random()*colors.length)],piece.style.borderRadius="0px",piece.style.transition="transform 1s cubic-bezier(0.15, 0.85, 0.35, 1), opacity 1s ease-in",overlay.appendChild(piece);const angle=Math.random()*Math.PI*2,velocity=90+180*Math.random(),targetX=Math.cos(angle)*velocity,targetY=Math.sin(angle)*velocity-60;requestAnimationFrame(()=>{piece.style.transform=`\n                translate(${targetX}px, ${targetY}px) \n                rotateX(${360*Math.random()}deg) \n                rotateY(${360*Math.random()}deg) \n                rotateZ(${720*Math.random()}deg) \n                scale(${.6+.4*Math.random()})\n            `,piece.style.opacity="0"})}setTimeout(()=>{overlay.remove()},1200)};
    function deleteTx(elementOrItem){var targetItem=null,rowContainer=null;if(elementOrItem&&"function"==typeof elementOrItem.closest)rowContainer=elementOrItem.closest("[data-raw-detail]")||elementOrItem.closest(".sub-swipe-container")||elementOrItem.closest(".subs-row");else if(elementOrItem&&"object"==typeof elementOrItem&&(elementOrItem.date||elementOrItem.detail)){var dateVal=elementOrItem.date||elementOrItem.Ngay||elementOrItem.time||"",detailVal=elementOrItem.detail||elementOrItem.rawDetail||elementOrItem.MoTa||"",amountVal=elementOrItem.amount||elementOrItem.SoTien||0,titleVal=elementOrItem.title||elementOrItem.Ten||"Transaction",iconVal=elementOrItem.icon||"";targetItem={date:dateVal,detail:detailVal,amount:Number(amountVal),title:titleVal,icon:iconVal}}if(targetItem||rowContainer||(rowContainer=document.querySelector(".sub-swipe-container.swiped")||document.querySelector("[data-raw-detail]")||document.querySelector(".sub-swipe-container:hover")||document.querySelector(".sub-swipe-container")),rowContainer&&!targetItem){var domIcon=rowContainer.getAttribute("data-icon")||"";if(!domIcon){var imgIconEl=rowContainer.querySelector(".ico"),divIconEl=rowContainer.querySelector(".ico-fb");imgIconEl?domIcon=imgIconEl.getAttribute("src"):divIconEl&&(domIcon=divIconEl.innerHTML||divIconEl.textContent)}targetItem={date:rowContainer.getAttribute("data-date"),detail:rowContainer.getAttribute("data-detail")||rowContainer.getAttribute("data-raw-detail"),amount:Number(rowContainer.getAttribute("data-amount")),title:rowContainer.getAttribute("data-title")||"Transaction",icon:domIcon}}var iconStr=(targetItem.icon||"").trim(),iconHtml="",fallbackChar=targetItem.title?targetItem.title.charAt(0):"?",fallbackDivString=`<div class=\\'ico-fb\\' style=\\'width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); background: rgba(255,255,255,0.1); color: rgba(255,255,255,0.7); display: flex; align-items: center; justify-content: center; border-radius: 6px; font-size: 13px; font-weight: 600; text-transform: uppercase;\\'>${fallbackChar}</div>`;if(iconHtml=0===iconStr.indexOf("http")?`<img src="${iconStr}" class="ico" style="width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); object-fit: contain; flex-shrink: 0; border-radius: 50%;" onerror="this.outerHTML='${fallbackDivString}'"/>`:`<div class="ico-fb" style="width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); background: rgba(var(--k-255-255-255),0.1); color: rgba(var(--k-255-255-255),0.7); display: flex; align-items: center; justify-content: center; border-radius: 6px; font-size: 13px; font-weight: 600; text-transform: uppercase;">${iconStr||fallbackChar}</div>`,!targetItem)return console.error("FAIL: Target item is completely null."),void alert("Unable to validate transaction details: No data received.");if(!targetItem.date)return console.error("FAIL: Missing 'date' property."),void alert("Unable to validate transaction: Missing Date.");if(!targetItem.detail)return console.error("FAIL: Missing 'detail' property."),void alert("Unable to validate transaction: Missing Details.");var existingModal=document.getElementById("expense-delete-modal");existingModal&&existingModal.remove();var modalOverlay=document.createElement("div");modalOverlay.id="expense-delete-modal",Object.assign(modalOverlay.style,{position:"fixed",top:"0",left:"0",width:"100%",height:"100%",backgroundColor:"rgba(0, 0, 0, 0.75)",backdropFilter:"blur(4px)",webkitBackdropFilter:"blur(4px)",zIndex:"999",display:"flex",alignItems:"flex-start",justifyContent:"center",paddingTop:"200px",justifyContent:"center",opacity:"1"});var displayName=targetItem.title||targetItem.detail,displayAmount=(targetItem.icon,"function"==typeof fmtMoney?fmtMoney(targetItem.amount):targetItem.amount);modalOverlay.innerHTML=`\n        <div class="expense-edit-modal"><div style="width: 100%; text-align: center;">\n            <div>${iconHtml} </div>\n            <h3 style="color: rgb(var(--k-255-255-255)); margin: 0 0 12px 0; font-size: 16px!important; font-weight: 600; letter-spacing: -0.2px;">Delete expense transaction?</h3>\n            <p style="color: rgba(var(--k-255-255-255),0.6); margin: 0 0 24px 0; font-size: 14px; line-height: 1.5;">\n            Are you sure you want to permanently delete <strong style="color: rgb(var(--k-255-255-255)); font-weight: 500;">${displayName}</strong> <strong style="color: rgb(var(--k-255-255-255)); font-weight: 500;">${displayAmount}</strong>?\n            </p>\n            <div style="display: flex; gap: 12px;">\n            <button id="expense-del-cancel" style="flex: 1; background: rgba(var(--k-255-255-255),0.08); border: none; color: rgb(var(--k-255-255-255)); padding: 12px; border-radius: 8px; font-size: 14px!important; font-weight: 500; cursor: pointer; transition: background 0.2s;">Cancel</button>\n            <button id="expense-del-confirm" style="flex: 1; background: #ff4d4d; border: none; color: #fff; padding: 12px; border-radius: 8px; font-size: 14px!important; font-weight: 600; cursor: pointer; transition: background 0.2s;">Delete</button>\n            </div>\n        </div></div>\n        `,document.body.insertAdjacentElement("beforeend",modalOverlay);var cleanupModal=function(){modalOverlay.remove(),document.querySelectorAll(".sub-swipe-container.swiped").forEach(function(item){item.classList.remove("swiped")})};document.getElementById("expense-del-cancel").addEventListener("click",function(e){e.preventDefault(),cleanupModal(),["#tx-list .sub-swipe-container","#tx-list .subs-row","#tx-list .sub-swipe-row",'[class*="swipe"]','[class*="row"]'].forEach(selector=>{document.querySelectorAll(selector).forEach(el=>{el.style.opacity="1",el.style.display="",el.style.visibility="visible",el.style.pointerEvents="auto",el.style.transition="transform 0.2s ease, opacity 0.2s ease",el.style.transform="translateX(0px)",el.classList.remove("swiped","active","open","deleting")})}),document.querySelectorAll('.delete-btn, .swipe-delete-btn, [class*="del-btn"]').forEach(btn=>{btn.style.opacity="0",btn.style.pointerEvents="none"})}),document.getElementById("expense-del-confirm").addEventListener("click",function(e){e.preventDefault(),rowContainer&&(rowContainer.style.opacity="0.3",rowContainer.style.pointerEvents="none"),cleanupModal();var addCashBtn=document.getElementById("add-cash"),deletePayload={action:"delete",date:targetItem.date,detail:targetItem.detail,amount:targetItem.amount};fetch(EXPENSE_APPS_SCRIPT_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain"},body:JSON.stringify(deletePayload)}).then(function(){addCashBtn&&(addCashBtn.classList.add("loading"),addCashBtn.innerHTML='<span class="btn-spinner"></span>'),setTimeout(function(){"function"==typeof loadExpenses?loadExpenses():"function"==typeof loadTransactions&&loadTransactions(),setTimeout(function(){addCashBtn&&(addCashBtn.classList.remove("loading"),addCashBtn.classList.add("success-confirm"),addCashBtn.innerHTML="&#10003;"),setTimeout(function(){addCashBtn&&(addCashBtn.classList.remove("success-confirm"),addCashBtn.innerHTML="+");var listContainer=document.getElementById("tx-list");triggerPaperFirework(null),listContainer&&listContainer.classList.add("data-refreshing"),"function"==typeof loadRecent&&loadRecent(),setTimeout(function(){listContainer&&(listContainer.classList.remove("data-refreshing"),listContainer.classList.add("data-refreshed"),setTimeout(function(){listContainer.classList.remove("data-refreshed")},600))},400)},500)},500)},300)}).catch(function(err){alert("Failed to delete transaction: "+err.message),"function"==typeof loadExpenses&&loadExpenses()})})}
    function editTx(elementOrItem) {
      var targetItem = null;
      var rowContainer = null;
      if (elementOrItem && typeof elementOrItem.closest === "function") {
          rowContainer = elementOrItem.closest("[data-raw-detail]") || elementOrItem.closest(".sub-swipe-container") || elementOrItem.closest(".subs-row");
      } else if (elementOrItem && typeof elementOrItem === "object" && (elementOrItem.date || elementOrItem.detail)) {
          var dateVal=elementOrItem.date||elementOrItem.Ngay||elementOrItem.time||"",detailVal=elementOrItem.detail||elementOrItem.MoTa||"",rawDetailVal=elementOrItem.rawDetail||elementOrItem.detail||"",amountVal=elementOrItem.amount||elementOrItem.SoTien||0,titleVal=elementOrItem.title||elementOrItem.Ten||"Transaction",iconVal=elementOrItem.icon||"";
          targetItem = {
              date: dateVal,
              detail: detailVal,
              rawDetail: rawDetailVal,
              amount: Number(amountVal),
              title: titleVal,
              icon: iconVal
          };
      }
      targetItem||rowContainer||(rowContainer=document.querySelector(".sub-swipe-container.swiped")||document.querySelector("[data-raw-detail]")||document.querySelector(".sub-swipe-container:hover")||document.querySelector(".sub-swipe-container"));
      if(rowContainer&&!targetItem){var domIcon=rowContainer.getAttribute("data-icon")||"";if(!domIcon){var imgIconEl=rowContainer.querySelector(".ico"),divIconEl=rowContainer.querySelector(".ico-fb");imgIconEl?domIcon=imgIconEl.getAttribute("src"):divIconEl&&(domIcon=divIconEl.innerHTML||divIconEl.textContent)}targetItem={date:rowContainer.getAttribute("data-date"),detail:rowContainer.getAttribute("data-detail")||rowContainer.getAttribute("data-raw-detail"),rawDetail:rowContainer.getAttribute("data-raw-detail")||rowContainer.getAttribute("data-detail"),amount:Number(rowContainer.getAttribute("data-amount")),title:rowContainer.getAttribute("data-title")||"Transaction",icon:domIcon}}
      if (!targetItem) {console.error("FAIL: Target item is completely null.");alert("Unable to validate transaction details: No data received.");return;}
      var modalId = "expense-edit-modal";var existingModal = document.getElementById(modalId);if (existingModal) existingModal.remove();
      var modalOverlay = document.createElement("div");modalOverlay.id = modalId;
      Object.assign(modalOverlay.style,{position:"fixed",top:"0",left:"0",width:"100%",height:"100%",backgroundColor:"rgba(0, 0, 0, 0.75)",backdropFilter:"blur(4px)",webkitBackdropFilter:"blur(4px)",zIndex:"999",display:"flex",alignItems:"flex-start",justifyContent:"center",paddingTop:"200px",opacity:"1"});
      var iconHtml = '';var fallbackChar = targetItem.title ? targetItem.title.charAt(0) : "?";
      var fallbackDivString = `<div class=\\'ico-fb\\' style=\\'width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); background: rgba(255,255,255,0.1); color: rgba(255,255,255,0.7); display: flex; align-items: center; justify-content: center; border-radius: 6px; font-size: 13px; font-weight: 600; text-transform: uppercase;\\'>${fallbackChar}</div>`;
      var iconStr = targetItem.icon.trim();
      if (iconStr.indexOf("http") === 0) {iconHtml = `<img src="${iconStr}" class="ico" style="margin-left:0!important;width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); object-fit: contain; flex-shrink: 0; border-radius: 50%;" onerror="this.outerHTML='${fallbackDivString}'"/>`;} 
      var formattedAmount = new Intl.NumberFormat('en-US').format(targetItem.amount || 0);
      modalOverlay.innerHTML = `
      <div class="expense-edit-modal"><div style="width: 100%;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 16px; border-bottom: 0px solid rgba(var(--k-255-255-255),0.05);">
                  <div style="display: flex; align-items: center; gap: 10px; text-align: left; max-width: 55%;">
              ${iconHtml} 
              <div>    
              <div style="color: rgba(var(--k-255-255-255),0.7); font-size: 14px; font-weight: 500; word-break: break-word;">${targetItem.title || ''}</div>
              <input type="hidden" id="expense-edit-title" value="${targetItem.title || ''}" />
              </div>
          </div>

          <div style="text-align: right; width: 42%; flex-shrink: 0;">
              <label style="color: rgba(var(--k-255-255-255),0.4); font-size: 11px; display: block; margin-bottom: 2px;">Amount</label>
              <input type="text" 
                  id="expense-edit-amount" inputmode="numeric"
                  value="${formattedAmount}" 
                  style="width: 100%; background: transparent; border: none; padding: 0; color: rgb(var(--k-255-255-255)); font-size: 20px; font-weight: 500; font-family: 'DM Sans'; text-align: right; outline: none; border-bottom: 1px dashed rgba(var(--k-255-255-255),0.2); padding-bottom: 2px;"
                  onfocus="this.style.borderBottomColor='rgba(255,255,255,0.6)'"
                  onblur="this.style.borderBottomColor='rgba(255,255,255,0.2)'" />
          </div>
          </div>

          <div style="margin-bottom: 24px; text-align: left;">
          <label style="color: rgba(var(--k-255-255-255),0.5); font-size: 12px; display: block; margin-bottom: 6px;">Description</label>
          <input type="text" id="expense-edit-detail" value="${targetItem.detail || ''}" style="font-family:Lexend!important;width: 100%; background: rgba(var(--k-255-255-255),0.05); border: 0px solid rgba(var(--k-255-255-255),0.1); border-radius: 8px; padding: 10px; color: rgb(var(--k-255-255-255)); font-size: 14px; box-sizing: border-box; outline: none; transition: border-color 0.2s;" onfocus="this.style.borderColor='rgba(255,255,255,0.25)'" onblur="this.style.borderColor='rgba(255,255,255,0.1)'"/>
          </div>

          <div id="modalFooterZone">
          <div id="modalErrorMessage" style="display: none; padding: 14px; background: rgba(220, 53, 69, 0.15); border: 0px solid #dc3545; color: #ea868f; border-radius: 12px; font-size: 14px; font-weight: 500; text-align: center; align-items: center; justify-content: center; gap: 8px; cursor: pointer;">
              <span class="material-icons-round" style="color: #dc3545; font-size: 18px;">error</span>
              <span id="errorText">Validation failed!</span>
          </div>
          
          <div id="modalSuccessMessage" style="display: none; padding: 14px; background: rgba(40, 167, 69, 0.15); border: 0px solid #28a745; color: #75b798; border-radius: 12px; font-size: 14px; font-weight: 500; text-align: center; align-items: center; justify-content: center; gap: 8px;">
              <span class="material-icons-round" style="color: #28a745; font-size: 18px;">check_circle</span>
              <span id="successText">Transaction successfully processed!</span>
          </div>

          <div id="modalActionButtonsContainer" style="display: flex; gap: 12px;">
              <button id="expense-edit-cancel" style="flex: 1; font-family:Lexend!important; font-size:14px!important; padding: 14px; background: rgb(var(--k-30-34-43)); border: 0px solid rgb(var(--k-45-49-60)); color: rgb(var(--k-203-213-225)); border-radius: 12px; font-weight: 600; cursor: pointer;">Cancel</button>
              <button id="expense-edit-save" style="flex: 2; font-family:Lexend!important; font-size:14px!important; padding: 14px; background: rgb(var(--k-45-55-72)); border: none; color: rgb(var(--k-255-255-255)); border-radius: 12px; font-weight: 600; cursor: pointer;">Update</button>
          </div>
          </div>
      </div></div>
      `;

      modalOverlay.addEventListener("input",function(e){if(e.target&&"expense-edit-amount"===e.target.id){var inputEl=e.target,value=inputEl.value.replace(/[^0-9]/g,"");if(""===value)return void(inputEl.value="");inputEl.value=new Intl.NumberFormat("en-US").format(parseInt(value,10))}}),document.body.insertAdjacentElement("beforeend",modalOverlay);var cleanupModal=function(){modalOverlay.remove(),document.querySelectorAll(".sub-swipe-container.swiped").forEach(function(item){item.classList.remove("swiped")})};
      var resetRowInterface=function(){[".sub-swipe-container",".subs-row",".sub-swipe-row",'[class*="swipe"]','[class*="row"]'].forEach(selector=>{document.querySelectorAll(selector).forEach(el=>{el.style.opacity="1",el.style.display="",el.style.visibility="visible",el.style.pointerEvents="auto",el.style.transform="translateX(0px)",el.classList.remove("swiped","active","open","editing")})})};
      document.getElementById("expense-edit-cancel").addEventListener("click",function(e){e.preventDefault(),cleanupModal(),resetRowInterface()});
      var restoreButtonsFromError=function(){var buttonsContainer=document.getElementById("modalActionButtonsContainer"),errorEl=document.getElementById("modalErrorMessage"),saveBtn=document.getElementById("expense-edit-save"),cancelBtn=document.getElementById("expense-edit-cancel");errorEl&&(errorEl.style.display="none"),buttonsContainer&&(buttonsContainer.style.display="flex"),saveBtn&&(saveBtn.disabled=!1,saveBtn.style.opacity="1",saveBtn.textContent="Confirm Transaction"),cancelBtn&&(cancelBtn.disabled=!1),rowContainer&&(rowContainer.style.opacity="1",rowContainer.style.pointerEvents="auto")};
      document.getElementById("modalErrorMessage").addEventListener("click", restoreButtonsFromError);
      document.getElementById("expense-edit-save").addEventListener("click", function(e) {
        e.preventDefault();

        var saveBtn=document.getElementById("expense-edit-save"),cancelBtn=document.getElementById("expense-edit-cancel"),addCashBtn=document.getElementById("add-cash"),buttonsContainer=document.getElementById("modalActionButtonsContainer"),errorEl=document.getElementById("modalErrorMessage"),errorTextEl=document.getElementById("errorText"),successEl=document.getElementById("modalSuccessMessage"),successTextEl=document.getElementById("successText");
        if (errorEl) errorEl.style.display = "none";
        if (successEl) successEl.style.display = "none";

        var updatedTitle = document.getElementById("expense-edit-title").value.trim();
        var amountRawString = document.getElementById("expense-edit-amount").value.replace(/,/g, "");
        var updatedAmount = Number(amountRawString) || 0;
        var updatedDetail = document.getElementById("expense-edit-detail").value.trim();

        if (!updatedDetail) {
            if (buttonsContainer) buttonsContainer.style.display = "none";
            if (errorTextEl) errorTextEl.textContent = "Details field cannot be empty.";
            if (errorEl) {
                errorEl.style.display = "flex";
                setTimeout(restoreButtonsFromError, 2500);
            }
            return;
        }

        // Fire network request asynchronously in the background without awaiting response
        var updatePayload = {
            action: "update",
            date: targetItem.date,
            oldDetail: targetItem.detail,
            oldAmount: targetItem.amount,
            title: updatedTitle,
            detail: updatedDetail,
            amount: updatedAmount
        };

        fetch(EXPENSE_APPS_SCRIPT_URL, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain" },
            body: JSON.stringify(updatePayload)
        }).catch(function(err) {
            console.error("Background save error:", err);
        });

        // Immediate UI Optimistic Feedback & Pop-up Close
        if (buttonsContainer) buttonsContainer.style.display = "none";
        if (errorEl) errorEl.style.display = "none";
        if (successTextEl) successTextEl.textContent = "Expense updated!";
        if (successEl) successEl.style.display = "flex";
        triggerPaperFirework(null);

        setTimeout(function() { 
            cleanupModal();
            if("undefined"!=typeof rowContainer&&rowContainer){rowContainer.style.opacity="1",rowContainer.style.pointerEvents="auto",rowContainer.style.transform="";var targetInner=rowContainer.querySelector(".subs-row, .row, [style*='transform']");targetInner&&(targetInner.style.transform="")}
            document.querySelectorAll(".sub-swipe-container, .swiped").forEach(function(item){item.classList.remove("swiped"),item.style.transform="",item.querySelectorAll(".subs-row, .row, div").forEach(function(inner){inner.style.transform&&(inner.style.transform="")});var delAct=item.querySelector(".sub-delete-action"),editAct=item.querySelector(".sub-edit-action");delAct&&(delAct.style.zIndex="1"),editAct&&(editAct.style.zIndex="1")});
            addCashBtn&&(addCashBtn.classList.add("loading"),addCashBtn.innerHTML='<span class="btn-spinner"></span>');
            if (typeof loadExpenses === "function") {
                loadExpenses(); 
            } else if (typeof loadTransactions === "function") {
                loadTransactions();
            }
            setTimeout(function(){addCashBtn&&(addCashBtn.classList.remove("loading"),addCashBtn.classList.add("success-confirm"),addCashBtn.innerHTML="&#10003;"),setTimeout(function(){addCashBtn&&(addCashBtn.classList.remove("success-confirm"),addCashBtn.innerHTML="+");var listContainer=document.getElementById("tx-list");listContainer&&listContainer.classList.add("data-refreshing"),"function"==typeof loadRecent&&loadRecent(),setTimeout(function(){listContainer&&(listContainer.classList.remove("data-refreshing"),listContainer.classList.add("data-refreshed"),setTimeout(function(){listContainer.classList.remove("data-refreshed")},600))},400)},1500)},1500);
        }, 400); // Closes popup quickly after brief success feedback
    });
    }
    function deleteHistoryTx(elementOrItem){var targetItem=null,rowContainer=null;if(elementOrItem&&"function"==typeof elementOrItem.closest)rowContainer=elementOrItem.closest(".sub-swipe-container");else if(elementOrItem&&"object"==typeof elementOrItem&&(elementOrItem.date||elementOrItem.detail)){var dateVal=elementOrItem.date||elementOrItem.Ngay||elementOrItem.time||"",detailVal=elementOrItem.detail||elementOrItem.rawDetail||elementOrItem.MoTa||"",amountVal=elementOrItem.amount||elementOrItem.SoTien||0,titleVal=elementOrItem.title||elementOrItem.Ten||"History Transaction",iconVal=elementOrItem.icon||"",idVal=elementOrItem.id||"";targetItem={id:idVal,date:dateVal,detail:detailVal,amount:Number(amountVal),icon:iconVal,title:titleVal}}if(!targetItem&&!rowContainer){const historyContainer=document.getElementById("historyListContainer");rowContainer=historyContainer?historyContainer.querySelector(".sub-swipe-container.swiped")||historyContainer.querySelector(".sub-swipe-container:hover")||historyContainer.querySelector(".sub-swipe-container"):document.querySelector(".sub-swipe-container.swiped")}if(rowContainer&&!targetItem){var domIcon=rowContainer.getAttribute("data-icon")||"";if(!domIcon){var imgIconEl=rowContainer.querySelector(".ico"),divIconEl=rowContainer.querySelector(".ico-fb");imgIconEl?domIcon=imgIconEl.getAttribute("src"):divIconEl&&(domIcon=divIconEl.innerHTML||divIconEl.textContent)}targetItem={id:rowContainer.getAttribute("data-id")||"",date:rowContainer.getAttribute("data-date"),detail:rowContainer.getAttribute("data-detail")||rowContainer.getAttribute("data-raw-detail"),amount:Number(rowContainer.getAttribute("data-amount")),title:rowContainer.getAttribute("data-title")||"History Transaction",icon:domIcon}}if(!targetItem)return console.error("FAIL: Target history item is completely null."),void alert("Unable to validate history transaction details: No data received.");if(!targetItem.date&&!targetItem.id)return console.error("FAIL: Missing 'date' or 'id' property."),void alert("Unable to validate history transaction: Missing Date/ID.");var existingModal=document.getElementById("history-delete-modal");existingModal&&existingModal.remove();var modalOverlay=document.createElement("div");modalOverlay.id="history-delete-modal",Object.assign(modalOverlay.style,{position:"fixed",top:"0",left:"0",width:"100%",height:"100%",backgroundColor:"rgba(0, 0, 0, 0.75)",backdropFilter:"blur(4px)",webkitBackdropFilter:"blur(4px)",zIndex:"999",display:"flex",alignItems:"flex-start",justifyContent:"center",paddingTop:"200px",opacity:"1"});var displayName=targetItem.title||targetItem.detail||"Transaction",displayAmount="function"==typeof fmtMoney?fmtMoney(targetItem.amount):targetItem.amount,iconHtml="",fallbackDivString=`<div class=\\'ico-fb\\' style=\\'width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); background: rgba(255,255,255,0.1); color: rgba(255,255,255,0.7); display: flex; align-items: center; justify-content: center; border-radius: 6px; font-size: 13px; font-weight: 600; text-transform: uppercase;\\'>${targetItem.title?targetItem.title.charAt(0):"?"}</div>`,iconStr=(targetItem.icon||"").trim();0===iconStr.indexOf("http")&&(iconHtml=`<img src="${iconStr}" class="ico" style="margin-left:0!important;width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); object-fit: contain; flex-shrink: 0; border-radius: 50%;" onerror="this.outerHTML='${fallbackDivString}'"/>`),modalOverlay.innerHTML=`\n        <div class="expense-edit-modal"><div style="width: 100%; text-align: center;">\n            <div> ${iconHtml}</div>\n            <h3 style="color: rgb(var(--k-255-255-255)); margin: 0 0 12px 0; font-size: 16px!important; font-weight: 600; letter-spacing: -0.2px;">Delete history transaction?</h3>\n            <p style="color: rgba(var(--k-255-255-255),0.6); margin: 0 0 24px 0; font-size: 14px; line-height: 1.5;">\n            Are you sure you want to permanently delete <strong style="color: rgb(var(--k-255-255-255)); font-weight: 500;">${displayName}</strong> <strong style="color: rgb(var(--k-255-255-255)); font-weight: 500;">${displayAmount}</strong>?\n            </p>\n            <div style="display: flex; gap: 12px;">\n            <button id="history-del-cancel" style="flex: 1; background: rgba(var(--k-255-255-255),0.08); border: none; color: rgb(var(--k-255-255-255)); padding: 12px; border-radius: 8px; font-size: 14px!important; font-weight: 500; cursor: pointer; transition: background 0.2s;">Cancel</button>\n            <button id="history-del-confirm" style="flex: 1; background: #ff4d4d; border: none; color: #fff; padding: 12px; border-radius: 8px; font-size: 14px!important; font-weight: 600; cursor: pointer; transition: background 0.2s;">Delete</button>\n            </div>\n        </div></div>\n        `,document.body.insertAdjacentElement("beforeend",modalOverlay);var cleanupModal=function(){modalOverlay.remove(),document.querySelectorAll(".sub-swipe-container.swiped").forEach(function(item){item.classList.remove("swiped")})};document.getElementById("history-del-cancel").addEventListener("click",function(e){e.preventDefault(),cleanupModal(),["#historyListContainer .sub-swipe-container","#historyListContainer .ca-history-row","#historyListContainer .subs-row","#historyListContainer .sub-swipe-row",'[class*="swipe"]','[class*="row"]'].forEach(selector=>{document.querySelectorAll(selector).forEach(el=>{el.style.opacity="1",el.style.display="",el.style.visibility="visible",el.style.pointerEvents="auto",el.style.transition="transform 0.2s ease, opacity 0.2s ease",el.style.transform="translateX(0px)",el.classList.remove("swiped","active","open","deleting")})})}),document.getElementById("history-del-confirm").addEventListener("click",function(e){e.preventDefault(),fetch(EXPENSE_APPS_SCRIPT_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain"},body:JSON.stringify({action:"deleteHistory",id:targetItem.id,date:targetItem.date,detail:targetItem.detail,amount:targetItem.amount})}).catch(err=>{console.error("Background delete error:",err)}),"function"==typeof triggerPaperFirework&&triggerPaperFirework(null),rowContainer&&rowContainer.remove(),cleanupModal(),"function"==typeof loadHistoryTransactions?loadHistoryTransactions():"function"==typeof loadTransactions&&loadTransactions()})}
    // ----------------------------------------------------
    // TRANSACTION HISTORY: EDIT HANDLER
    // ----------------------------------------------------
    function editHistoryTx(elementOrItem) {
        var targetItem = null;
        var rowContainer = null;

        if (elementOrItem && typeof elementOrItem.closest === "function") {
            rowContainer = elementOrItem.closest("[data-raw-detail]") || 
                        elementOrItem.closest(".sub-swipe-container") || 
                        elementOrItem.closest(".subs-row");
        } else if (elementOrItem && typeof elementOrItem === "object" && (elementOrItem.date || elementOrItem.detail)) {
            var dateVal = elementOrItem.date || elementOrItem.Ngay || elementOrItem.time || "";
            var detailVal = elementOrItem.detail || elementOrItem.MoTa || "";
            var rawDetailVal = elementOrItem.rawDetail || elementOrItem.detail || "";
            var amountVal = elementOrItem.amount || elementOrItem.SoTien || 0;
            var titleVal = elementOrItem.title || elementOrItem.Ten || "History Transaction";
            var iconVal = elementOrItem.icon || "";
            var idVal = elementOrItem.id || "";
            var accountVal = elementOrItem.account || elementOrItem.Vi || "";
            

            targetItem = {
                id: idVal,
                date: dateVal,
                detail: detailVal,
                rawDetail: rawDetailVal,
                amount: Number(amountVal),
                title: titleVal,
                icon: iconVal,
                account: accountVal
            };
        }

        if (!targetItem && !rowContainer) {
            var historyContainer = document.getElementById("historyListContainer");
            if (historyContainer) {
                rowContainer = historyContainer.querySelector(".sub-swipe-container.swiped") || 
                            historyContainer.querySelector("[data-raw-detail]") || 
                            historyContainer.querySelector(".sub-swipe-container:hover") ||
                            historyContainer.querySelector(".sub-swipe-container");
            } else {
                rowContainer = document.querySelector(".sub-swipe-container.swiped") || 
                            document.querySelector("[data-raw-detail]") || 
                            document.querySelector(".sub-swipe-container:hover") ||
                            document.querySelector(".sub-swipe-container");
            }
        }

        if (rowContainer && !targetItem) {
            var domIcon = rowContainer.getAttribute("data-icon") || "";
            if (!domIcon) {
                var imgIconEl = rowContainer.querySelector(".ico");
                var divIconEl = rowContainer.querySelector(".ico-fb");
                if (imgIconEl) domIcon = imgIconEl.getAttribute("src");
                else if (divIconEl) domIcon = divIconEl.innerHTML || divIconEl.textContent;
            }

            targetItem = {
                id: rowContainer.getAttribute("data-id") || "",
                date: rowContainer.getAttribute("data-date"),
                detail: rowContainer.getAttribute("data-detail") || rowContainer.getAttribute("data-raw-detail"), 
                rawDetail: rowContainer.getAttribute("data-raw-detail") || rowContainer.getAttribute("data-detail"),
                amount: Number(rowContainer.getAttribute("data-amount")),
                title: rowContainer.getAttribute("data-title") || "History Transaction",
                icon: domIcon,
                account: (function() {
                    var acc = rowContainer.getAttribute("data-tx-account") || "";
                    return acc === "***000" ? "TPBANK***000" : acc;
                })()
            };
        }

        if (!targetItem) {
            console.error("FAIL: History target item is completely null.");
            alert("Unable to validate history transaction details: No data received.");
            return;
        }

        var formatIsoDate = function(rawDate) {
            if (!rawDate) return new Date().toISOString().split('T')[0];
            var d = new Date(rawDate);
            if (isNaN(d.getTime())) return new Date().toISOString().split('T')[0];
            var month = '' + (d.getMonth() + 1);
            var day = '' + d.getDate();
            var year = d.getFullYear();
            if (month.length < 2) month = '0' + month;
            if (day.length < 2) day = '0' + day;
            return [year, month, day].join('-');
        };

        var inputFormattedDate = formatIsoDate(targetItem.date);

        var modalId = "history-edit-modal";
        var existingModal = document.getElementById(modalId);
        if (existingModal) existingModal.remove();

        var modalOverlay = document.createElement("div");
        modalOverlay.id = modalId;
        
        Object.assign(modalOverlay.style,{position:"fixed",top:"0",left:"0",width:"100%",height:"100%",backgroundColor:"rgba(0, 0, 0, 0.75)",backdropFilter:"blur(4px)",webkitBackdropFilter:"blur(4px)",zIndex:"999",display:"flex",alignItems:"flex-start",justifyContent:"center",paddingTop:"200px",opacity:"1"});

        var iconHtml = '';
        var fallbackChar = targetItem.title ? targetItem.title.charAt(0) : "?";
        var fallbackDivString = `<div class=\\'ico-fb\\' style=\\'width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); background: rgba(255,255,255,0.1); color: rgba(255,255,255,0.7); display: flex; align-items: center; justify-content: center; border-radius: 6px; font-size: 13px; font-weight: 600; text-transform: uppercase;\\'>${fallbackChar}</div>`;
        var iconStr = (targetItem.icon || "").trim();
        if (iconStr.indexOf("http") === 0) {
            iconHtml = `<img src="${iconStr}" class="ico" style="margin-left:0!important;width: calc(9*var(--vw,1vw)); height: calc(9*var(--vw,1vw)); object-fit: contain; flex-shrink: 0; border-radius: 50%;" onerror="this.outerHTML='${fallbackDivString}'"/>`;
        } 

        var formattedAmount = new Intl.NumberFormat('en-US').format(targetItem.amount || 0);

        modalOverlay.innerHTML = `
        <div class="expense-edit-modal"><div style="width: 100%;">
            <!-- HEADER ROW: TYPE & AMOUNT -->
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 16px; margin-bottom: 16px; border-bottom: 0px solid rgba(var(--k-255-255-255),0.05);">
            <div style="display: flex; align-items: center; gap: 10px; text-align: left; max-width: 55%; flex: 1;">
                ${iconHtml} 
                <div style="flex: 1;">    
                <label style="color: rgba(var(--k-255-255-255),0.4); font-size: 11px; display: block; margin-bottom: 2px;">Type</label>
                <input type="text" 
                        id="history-edit-title" 
                        value="${targetItem.title || ''}" 
                        style="width: 100%; background: transparent; border: none; padding: 0; color: rgba(var(--k-255-255-255),0.9); font-size: 14px; font-weight: 500; font-family: 'Lexend', sans-serif; outline: none; border-bottom: 1px dashed rgba(var(--k-255-255-255),0.2); padding-bottom: 2px;"
                        onfocus="this.style.borderBottomColor='rgba(255,255,255,0.6)'"
                        onblur="this.style.borderBottomColor='rgba(255,255,255,0.2)'" />
                </div>
            </div>

            <div style="text-align: right; width: 40%; flex-shrink: 0;">
                <label style="color: rgba(var(--k-255-255-255),0.4); font-size: 11px; display: block; margin-bottom: 2px;">Amount</label>
                <input type="text" 
                    id="history-edit-amount" inputmode="numeric"
                    value="${formattedAmount}" 
                    style="width: 100%; background: transparent; border: none; padding: 0; color: rgb(var(--k-255-255-255)); font-size: 16px; font-weight: 700; font-family: 'Lexend', sans-serif; text-align: right; outline: none; border-bottom: 1px dashed rgba(var(--k-255-255-255),0.2); padding-bottom: 2px;"
                    onfocus="this.style.borderBottomColor='rgba(255,255,255,0.6)'"
                    onblur="this.style.borderBottomColor='rgba(255,255,255,0.2)'" />
            </div>
            </div>

            <!-- LEFT-RIGHT INLINE ROW: DATE & DESCRIPTION / DETAILS -->
            <div style="display: flex; gap: 12px; margin-bottom: 24px; text-align: left;">
            
            <div style="flex: 1;">
                <label style="color: rgba(var(--k-255-255-255),0.5); font-size: 12px; display: block; margin-bottom: 6px;">Description</label>
                <input type="text" 
                    id="history-edit-detail" 
                    value="${targetItem.detail || ''}" 
                    style="font-family: 'Lexend', sans-serif !important; height:calc(10*var(--vw,1vw))!important;width: 100%; background: rgba(var(--k-255-255-255),0.05); border: 0px solid rgba(var(--k-255-255-255),0.1); border-radius: 8px; padding: 10px; color: rgb(var(--k-255-255-255)); font-size: 14px; box-sizing: border-box; outline: none; transition: border-color 0.2s;" 
                    onfocus="this.style.borderColor='rgba(255,255,255,0.25)'" 
                    onblur="this.style.borderColor='rgba(255,255,255,0.1)'"/>
            </div>
            <div style="width: 40%; flex-shrink: 0;">
                <label style="color: rgba(var(--k-255-255-255),0.5); font-size: 12px; display: block; margin-bottom: 6px;">Date</label>
                <div class="th-filter-wrap" onclick="toggleHistoryEditDatePicker(event)" style="position: relative; width: 100%;">
                    <div id="history-edit-date-trigger" style="font-family: 'Lexend', sans-serif !important; width:100% !important; height:calc(10*var(--vw,1vw)) !important; background: rgba(var(--k-255-255-255),0.05); border: 0px solid rgba(var(--k-255-255-255),0.1); border-radius: 8px; padding: 10px 8px; color: rgb(var(--k-255-255-255)); font-size: 13px; box-sizing: border-box; outline: none; display: flex; align-items: center; justify-content: space-between; cursor: pointer;">
                        <span id="history-edit-date-text">${inputFormattedDate ? formatDateShort(new Date(inputFormattedDate)) : "Select date"}</span>
                        <i class="bi bi-calendar" style="color: rgba(var(--k-255-255-255),0.5); font-size: 14px!important;"></i>
                    </div>
                    <input type="hidden" id="history-edit-date" value="${inputFormattedDate}" />
                    <div class="col-menu col-menu-date-single" id="history-edit-cal-menu">
                        <div class="cal-header">
                            <button type="button" class="cal-nav-btn" onclick="historyEditCalNavigate(event, -1)"><i class="bi bi-chevron-left"></i></button>
                            <div class="cal-month-label" id="history-edit-cal-month-label">—</div>
                            <button type="button" class="cal-nav-btn" onclick="historyEditCalNavigate(event, 1)"><i class="bi bi-chevron-right"></i></button>
                        </div>
                        <div class="cal-weekdays">
                            <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
                        </div>
                        <div class="cal-grid" id="history-edit-cal-grid"></div>
                    </div>
                </div>
            </div>
            </div>

            <!-- FOOTER / BUTTONS -->
            <div id="modalFooterZone">
            <div id="modalErrorMessage" style="display: none; padding: 14px; background: rgba(220, 53, 69, 0.15); border: 0px solid #dc3545; color: #ea868f; border-radius: 12px; font-size: 14px; font-weight: 500; text-align: center; align-items: center; justify-content: center; gap: 8px; cursor: pointer;">
                <span class="material-icons-round" style="color: #dc3545; font-size: 18px;">error</span>
                <span id="errorText">Validation failed!</span>
            </div>
            
            <div id="modalSuccessMessage" style="display: none; padding: 14px; background: rgba(40, 167, 69, 0.15); border: 0px solid #28a745; color: #75b798; border-radius: 12px; font-size: 14px; font-weight: 500; text-align: center; align-items: center; justify-content: center; gap: 8px;">
                <span class="material-icons-round" style="color: #28a745; font-size: 18px;">check_circle</span>
                <span id="successText">Transaction successfully processed!</span>
            </div>

            <div id="modalActionButtonsContainer" style="display: flex; gap: 12px;">
                <button id="history-edit-cancel" style="flex: 1; font-family:Lexend!important; font-size:14px!important; padding: 14px; background: rgb(var(--k-30-34-43)); border: 0px solid rgb(var(--k-45-49-60)); color: rgb(var(--k-203-213-225)); border-radius: 12px; font-weight: 600; cursor: pointer;">Cancel</button>
                <button id="history-edit-save" style="flex: 2; font-family:Lexend!important; font-size:14px!important; padding: 14px; background: rgb(var(--k-45-55-72)); border: none; color: rgb(var(--k-255-255-255)); border-radius: 12px; font-weight: 600; cursor: pointer;">Update</button>
            </div>
            </div>
        </div></div>
        `;
        modalOverlay.addEventListener("input",function(e){if(e.target&&"history-edit-amount"===e.target.id){var inputEl=e.target,value=inputEl.value.replace(/[^0-9]/g,"");if(""===value)return void(inputEl.value="");inputEl.value=new Intl.NumberFormat("en-US").format(parseInt(value,10))}});
        document.body.insertAdjacentElement('beforeend', modalOverlay);
        var cleanupModal=function(){modalOverlay.remove(),document.querySelectorAll(".sub-swipe-container.swiped").forEach(function(item){item.classList.remove("swiped")})};
        var resetRowInterface=function(){[".sub-swipe-container",".subs-row",".sub-swipe-row",'[class*="swipe"]','[class*="row"]'].forEach(selector=>{document.querySelectorAll(selector).forEach(el=>{el.style.opacity="1",el.style.display="",el.style.visibility="visible",el.style.pointerEvents="auto",el.style.transform="translateX(0px)",el.classList.remove("swiped","active","open","editing")})})};
        document.getElementById("history-edit-cancel").addEventListener("click",function(e){e.preventDefault(),cleanupModal(),resetRowInterface()});
        var restoreButtonsFromError=function(){var buttonsContainer=document.getElementById("modalActionButtonsContainer"),errorEl=document.getElementById("modalErrorMessage"),saveBtn=document.getElementById("history-edit-save"),cancelBtn=document.getElementById("history-edit-cancel");errorEl&&(errorEl.style.display="none"),buttonsContainer&&(buttonsContainer.style.display="flex"),saveBtn&&(saveBtn.disabled=!1,saveBtn.style.opacity="1",saveBtn.textContent="Update"),cancelBtn&&(cancelBtn.disabled=!1),rowContainer&&(rowContainer.style.opacity="1",rowContainer.style.pointerEvents="auto")};
        document.getElementById("modalErrorMessage").addEventListener("click", restoreButtonsFromError);
        document.getElementById("history-edit-save").addEventListener("click", function(e) {
        e.preventDefault();
        var saveBtn = document.getElementById("history-edit-save"),
            cancelBtn = document.getElementById("history-edit-cancel"),
            buttonsContainer = document.getElementById("modalActionButtonsContainer"),
            errorEl = document.getElementById("modalErrorMessage"),
            errorTextEl = document.getElementById("errorText"),
            successEl = document.getElementById("modalSuccessMessage"),
            successTextEl = document.getElementById("successText");
        errorEl && (errorEl.style.display = "none"), successEl && (successEl.style.display = "none");
        var updatedTitle = document.getElementById("history-edit-title").value.trim(),
            amountRawString = document.getElementById("history-edit-amount").value.replace(/,/g, ""),
            updatedAmount = Number(amountRawString) || 0,
            updatedDetail = document.getElementById("history-edit-detail").value.trim(),
            updatedDate = document.getElementById("history-edit-date").value;
        if (!updatedTitle) return buttonsContainer && (buttonsContainer.style.display = "none"), errorTextEl && (errorTextEl.textContent = "Title / Category cannot be empty."), void(errorEl && (errorEl.style.display = "flex", setTimeout(restoreButtonsFromError, 2500)));
        if (!updatedDate) return buttonsContainer && (buttonsContainer.style.display = "none"), errorTextEl && (errorTextEl.textContent = "Date field cannot be empty."), void(errorEl && (errorEl.style.display = "flex", setTimeout(restoreButtonsFromError, 2500)));
        saveBtn && (saveBtn.disabled = !0, saveBtn.style.opacity = "0.5", saveBtn.textContent = "Processing..."), cancelBtn && (cancelBtn.disabled = !0), rowContainer && (rowContainer.style.opacity = "0.3", rowContainer.style.pointerEvents = "none");
        var updatePayload = {
            action: "updateHistory",
            date: targetItem.date,
            title: targetItem.title,
            account: targetItem.account,
            oldAmount: targetItem.amount,
            oldDetail: targetItem.detail,
            newDate: updatedDate,
            newTitle: updatedTitle,
            newAmount: updatedAmount,
            newDetail: updatedDetail
        };
        console.log(updatePayload);
        fetch(EXPENSE_APPS_SCRIPT_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain"},body:JSON.stringify(updatePayload)}).then(function(){buttonsContainer&&(buttonsContainer.style.display="none"),errorEl&&(errorEl.style.display="none"),successTextEl&&(successTextEl.textContent="History updated!"),successEl&&(successEl.style.display="flex"),setTimeout(function(){if(cleanupModal(),rowContainer){rowContainer.style.opacity="1",rowContainer.style.pointerEvents="auto",rowContainer.style.transform="";var targetInner=rowContainer.querySelector(".ca-history-row, .subs-row, .row, [style*='transform']");triggerPaperFirework(null),targetInner&&(targetInner.style.transform="")}document.querySelectorAll(".sub-swipe-container, .swiped").forEach(function(item){item.classList.remove("swiped"),item.style.transform="",item.querySelectorAll(".ca-history-row, .subs-row, .row, div").forEach(function(inner){inner.style.transform&&(inner.style.transform="")});var delAct=item.querySelector(".sub-delete-action"),editAct=item.querySelector(".sub-edit-action");delAct&&(delAct.style.zIndex="1"),editAct&&(editAct.style.zIndex="1")});var historyContainer=document.getElementById("historyListContainer");historyContainer&&historyContainer.classList.add("data-refreshing"),"function"==typeof loadHistoryTransactions?loadHistoryTransactions():"function"==typeof loadTransactions&&loadTransactions(),setTimeout(function(){historyContainer&&(historyContainer.classList.remove("data-refreshing"),historyContainer.classList.add("data-refreshed"),setTimeout(function(){historyContainer.classList.remove("data-refreshed")},600))},500)},1200)}).catch(function(err){rowContainer&&(rowContainer.style.opacity="1",rowContainer.style.pointerEvents="auto"),buttonsContainer&&(buttonsContainer.style.display="none"),successEl&&(successEl.style.display="none"),errorTextEl&&(errorTextEl.textContent="Failed: "+err.message),errorEl&&(errorEl.style.display="flex"),setTimeout(restoreButtonsFromError,3e3)});
      });
    }
    // ============ HISTORY EDIT DATE PICKER ============
    var historyEditCalState={viewYear:(new Date).getFullYear(),viewMonth:(new Date).getMonth(),selectedDate:null};
    function toggleHistoryEditDatePicker(e){e.stopPropagation();var menu=document.getElementById("history-edit-cal-menu"),isOpen=menu.classList.contains("open");if(document.querySelectorAll(".col-menu").forEach(function(m){m.classList.remove("open")}),!isOpen){document.querySelectorAll('[id="history-edit-cal-menu"]').forEach(function(el){el!==menu&&el.remove()}),document.body.appendChild(menu);var rect=e.currentTarget.getBoundingClientRect();window.innerWidth<=400?(menu.style.position="fixed",menu.style.top=rect.bottom+6+"px",menu.style.left="50%",menu.style.right="auto",menu.style.transform="translateX(-50%)",menu.style.margin="0"):(menu.style.position="fixed",menu.style.top=rect.bottom+6+"px",menu.style.left=rect.left+"px",menu.style.transform="none"),menu.classList.add("open");var existingVal=document.getElementById("history-edit-date").value;if(existingVal){var d=new Date(existingVal);isNaN(d)||(historyEditCalState.selectedDate=d,historyEditCalState.viewYear=d.getFullYear(),historyEditCalState.viewMonth=d.getMonth())}renderHistoryEditCalendar()}}function renderHistoryEditCalendar(){var label=document.getElementById("history-edit-cal-month-label"),grid=document.getElementById("history-edit-cal-grid");if(label&&grid){label.textContent=MONTH_NAMES[historyEditCalState.viewMonth]+" "+historyEditCalState.viewYear,grid.innerHTML="";for(var startDow=new Date(historyEditCalState.viewYear,historyEditCalState.viewMonth,1).getDay(),daysInMonth=new Date(historyEditCalState.viewYear,historyEditCalState.viewMonth+1,0).getDate(),daysInPrevMonth=new Date(historyEditCalState.viewYear,historyEditCalState.viewMonth,0).getDate(),today=new Date,i=0;i<42;i++){var cellDate,isOtherMonth=!1,dayNum=i-startDow+1;dayNum<1?(cellDate=new Date(historyEditCalState.viewYear,historyEditCalState.viewMonth-1,daysInPrevMonth+dayNum),isOtherMonth=!0):dayNum>daysInMonth?(cellDate=new Date(historyEditCalState.viewYear,historyEditCalState.viewMonth+1,dayNum-daysInMonth),isOtherMonth=!0):cellDate=new Date(historyEditCalState.viewYear,historyEditCalState.viewMonth,dayNum);var cellEl=document.createElement("div");cellEl.className="cal-day"+(isOtherMonth?" other-month":""),isSameDay(cellDate,today)&&cellEl.classList.add("today"),historyEditCalState.selectedDate&&isSameDay(cellDate,historyEditCalState.selectedDate)&&cellEl.classList.add("range-start","range-end"),cellEl.textContent=cellDate.getDate(),function(d){cellEl.addEventListener("click",function(e){e.stopPropagation(),historyEditCalState.selectedDate=d;var hiddenInput=document.getElementById("history-edit-date"),triggerText=document.getElementById("history-edit-date-text"),yyyy=d.getFullYear(),mm=String(d.getMonth()+1).padStart(2,"0"),dd=String(d.getDate()).padStart(2,"0");hiddenInput.value=yyyy+"-"+mm+"-"+dd,triggerText&&(triggerText.textContent=formatDateShort(d)),document.getElementById("history-edit-cal-menu").classList.remove("open")})}(cellDate),grid.appendChild(cellEl)}}}function historyEditCalNavigate(e,dir){e.stopPropagation(),historyEditCalState.viewMonth+=dir,historyEditCalState.viewMonth>11&&(historyEditCalState.viewMonth=0,historyEditCalState.viewYear++),historyEditCalState.viewMonth<0&&(historyEditCalState.viewMonth=11,historyEditCalState.viewYear--),renderHistoryEditCalendar()}

    /* ══ BTC Cycle Tracker ══ */
    var BTC_CSV_URL = "sheet://csv?output=csv&gid=523826078";
    var globalPoints=[],zoomX=1,zoomY=1,offsetX=0,offsetY=0,activeDragMode=null,lastMouseX=0,lastMouseY=0;
    var FIXED_NOW_TIME = new Date("2026-07-12").getTime();

    function csvRow(line){for(var cols=[],cur="",inQ=!1,i=0;i<line.length;i++){var c=line[i];'"'===c?inQ=!inQ:","!==c||inQ?cur+=c:(cols.push(cur),cur="")}return cols.push(cur),cols.map(function(s){return s.replace(/^"|"$/g,"").trim()})}function parseAmt(raw){if(!raw)return NaN;var s=raw.replace(/[^\d,.\-]/g,"");return parseFloat(s.replace(/,/g,""))}function parseSheetDate(raw){if(!raw)return null;var match=raw.trim().match(/^(\d{1,2})[\/\-\s]([A-Za-z]{3,})[\/\-\s](\d{2,4})$/);if(match){var mon={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11}[match[2].toLowerCase().slice(0,3)],yr=match[3].length<=2?2e3+parseInt(match[3]):parseInt(match[3]);return new Date(yr,mon,parseInt(match[1]))}var d=new Date(raw);return isNaN(d.getTime())?null:d}function fmtUSD(v){return isNaN(v)||null===v?"—":"$"+Math.round(v).toLocaleString("en-US")}function fmtDateCompact(d){if(!d)return"—";return String(d.getDate()).padStart(2,"0")+"-"+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()]+"-"+String(d.getFullYear()).slice(-2)}
    function buildSmoothPath(pts){if(pts.length<2)return"";for(var d="M "+pts[0].x+" "+pts[0].y,i=0;i<pts.length-1;i++){var p0=pts[i],p1=pts[i+1],cx=(p0.x+p1.x)/2;d+=" C "+cx+" "+p0.y+" "+cx+" "+p1.y+" "+p1.x+" "+p1.y}return d}
    function loadCycles(){fetch(BTC_CSV_URL+"&t="+Date.now(),{cache:"no-store"}).then(function(r){return r.text()}).then(function(text){var rows=text.split("\n").filter(function(l){return l.trim()}).map(csvRow).slice(1);globalPoints=[],rows.forEach(function(cols){var d=parseSheetDate(cols[2]);if(d){var ath=parseAmt(cols[3]),atl=parseAmt(cols[4]),type=isNaN(ath)?isNaN(atl)?null:"atl":"ath";type&&globalPoints.push({cycleNum:cols[0]?parseInt(cols[0]):null,rangeDay:parseAmt(cols[1]),date:d,value:"ath"===type?ath:atl,type,changeStr:cols[5]||"",isCurrent:!!cols[6]&&"true"===cols[6].trim().toLowerCase()})}}),globalPoints.sort(function(a,b){return a.date-b.date}),document.getElementById("loading-msg").style.display="none",document.getElementById("table-container").style.display="block",renderTradingViewChart(),renderStructuredTable(globalPoints),setupGlobalInteractivePhysics(),loadMetrics()})}
    var _waveRevealRafId = null;

function stopWaveRevealAnimation() {
    if (_waveRevealRafId !== null) {
        cancelAnimationFrame(_waveRevealRafId);
        _waveRevealRafId = null;
    }
}

function renderTradingViewChart(replayAnim) {
    var svg = document.getElementById("wave-svg");
    if (!svg || !globalPoints || !globalPoints.length) return;

    stopWaveRevealAnimation();
    svg.innerHTML = "";

    var ns = "http://www.w3.org/2000/svg",
        W = 640,
        H = window.innerWidth >= 401 && window.innerWidth <= 1024 ? 240 : 200;

    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
    svg.style.overflow = "hidden";

    function addSvgEl(parent, tag, attrs) {
        var el = document.createElementNS(ns, tag);
        Object.keys(attrs || {}).forEach(function (k) {
            el.setAttribute(k, attrs[k]);
        });
        if (parent) parent.appendChild(el);
        return el;
    }

    var plotTop = 55,
        plotBottom = H - 24,
        plotH = plotBottom - plotTop,
        logVals = globalPoints.map(function (p) { return Math.log10(p.value); }),
        baseMinL = Math.min.apply(null, logVals),
        baseMaxL = Math.max.apply(null, logVals),
        logRange = baseMaxL - baseMinL,
        midL = (baseMinL -= 0.1 * logRange) + ((baseMaxL += 0.1 * logRange) - baseMinL) / 2,
        minT = globalPoints[0].date.getTime(),
        totalRangeT = globalPoints[globalPoints.length - 1].date.getTime() - minT || 1,
        midT = minT + totalRangeT / 2,
        currentMinT = midT + offsetX - (totalRangeT / 2) * zoomX,
        currentMaxT = midT + offsetX + (totalRangeT / 2) * zoomX,
        currentMinL = midL + offsetY - ((baseMaxL - baseMinL) / 2) * zoomY,
        currentMaxL = midL + offsetY + ((baseMaxL - baseMinL) / 2) * zoomY;

    function getX(date) {
        return ((date.getTime() - currentMinT) / (currentMaxT - currentMinT)) * 730 - 145;
    }

    function getY(val) {
        return plotTop + (1 - (Math.log10(val) - currentMinL) / (currentMaxL - currentMinL)) * plotH;
    }

    var defs = addSvgEl(svg, "defs");

    var grad = addSvgEl(defs, "linearGradient", {
        id: "waveGrad",
        gradientUnits: "userSpaceOnUse",
        x1: -145,
        y1: "0",
        x2: 585,
        y2: "0"
    });
    [
        ["0%", "#f472b6"],
        ["50%", "#a78bfa"],
        ["100%", "#2dd4bf"]
    ].forEach(function (st) {
        addSvgEl(grad, "stop", { offset: st[0], "stop-color": st[1] });
    });

    var areaGrad = addSvgEl(defs, "linearGradient", {
        id: "waveGlassArea",
        x1: "0",
        y1: "0",
        x2: "0",
        y2: "1"
    });
    [
        ["0%", "rgba(167, 139, 250, 0.14)"],
        ["100%", "rgba(15, 23, 42, 0.0)"]
    ].forEach(function (st) {
        addSvgEl(areaGrad, "stop", { offset: st[0], "stop-color": st[1] });
    });

    [100, 300, 1e3, 3e3, 1e4, 3e4, 7e4, 1e5, 18e4, 3e5].forEach(function (tk) {
        var y = getY(tk);
        if (y > plotTop && y < plotBottom) {
            addSvgEl(svg, "line", {
                x1: 0,
                x2: 585,
                y1: y,
                y2: y,
                stroke: "rgba(148, 163, 184, 0.11)",
                "stroke-dasharray": "2 3",
                "class": "grid-line"
            });
        }
    });

    var xy = globalPoints.map(function (p) {
        return { x: getX(p.date), y: getY(p.value), p: p };
    });

    if (xy.length > 1) {
        var areaD = buildSmoothPath(xy) +
            " L " + xy[xy.length - 1].x + "," + plotBottom +
            " L " + xy[0].x + "," + plotBottom + " Z";
        addSvgEl(svg, "path", {
            d: areaD,
            fill: "url(#waveGlassArea)"
        });
    }

    var revealLines = [];
    for (var i = 0; i < xy.length - 1; i++) {
        var p0 = xy[i], p1 = xy[i + 1];
        var isFutureSegment = p0.p.date.getTime() > FIXED_NOW_TIME || p1.p.date.getTime() > FIXED_NOW_TIME;
        var segEl;
        if (isFutureSegment) {
            var projectionColor = p1.p.value > p0.p.value ? "#6ee7b7" : "#fda4af";
            segEl = addSvgEl(svg, "path", {
                d: buildSmoothPath([p0, p1]),
                fill: "none",
                stroke: projectionColor,
                "stroke-width": "1.8",
                "stroke-dasharray": "4 4",
                opacity: "0.85"
            });
        } else {
            segEl = addSvgEl(svg, "path", {
                d: buildSmoothPath([p0, p1]),
                fill: "none",
                stroke: "url(#waveGrad)",
                "stroke-width": "2.1",
                "stroke-linecap": "round"
            });
            var segLen = segEl.getTotalLength ? segEl.getTotalLength() : 0;
            if (segLen > 0) {
                revealLines.push({ el: segEl, len: segLen });
            }
        }
    }

    for (i = 0; i < xy.length - 1; i++) {
        p0 = xy[i];
        p1 = xy[i + 1];
        var midX = (p0.x + p1.x) / 2,
            midY = (p0.y + p1.y) / 2;
        if (midX > -145 && midX < 585 && midY > plotTop && midY < plotBottom) {
            var labelTxtStr = Math.round(Math.abs(p1.p.date - p0.p.date) / 864e5) + " d",
                rectW = 6 * labelTxtStr.length + 10;

            addSvgEl(svg, "rect", {
                x: midX - rectW / 2,
                y: midY - 7.5,
                width: rectW,
                height: 15,
                rx: 5,
                fill: "rgba(15, 23, 42, 0.78)",
                stroke: "rgba(255, 255, 255, 0.14)",
                "stroke-width": "0.8",
                "class": "trend-label-bg"
            });

            var lTx = addSvgEl(svg, "text", {
                x: midX,
                y: midY + 3,
                fill: "#cbd5e1",
                "class": "trend-label-text"
            });
            lTx.textContent = labelTxtStr;
        }
    }

    var targetMarkerPoint = null;
    xy.forEach(function (item) {
        if (2026 === item.p.date.getFullYear() && 9 === item.p.date.getMonth()) {
            targetMarkerPoint = item;
        }
    });
    if (targetMarkerPoint) {
        var targetX = targetMarkerPoint.x;
        var targetY = targetMarkerPoint.y;
        if (targetX >= -145 && targetX <= 585) {
            addSvgEl(svg, "line", {
                x1: targetX,
                x2: targetX,
                y1: 0,
                y2: plotBottom,
                stroke: "rgba(167, 139, 250, 0.45)",
                "stroke-width": "1",
                "stroke-dasharray": "4 4"
            });

            var tgtLabel = addSvgEl(svg, "text", {
                x: targetX + 6,
                y: 14,
                "font-size": "13px",
                fill: "#c4b5fd",
                "font-weight": "600"
            });
            tgtLabel.textContent = "next cycle";

            if (targetY >= plotTop && targetY <= plotBottom) {
                var livePing = addSvgEl(svg, "circle", {
                    cx: targetX,
                    cy: targetY,
                    r: 4,
                    fill: "rgba(167, 139, 250, 0.45)",
                    stroke: "#a78bfa",
                    "stroke-width": "1.2"
                });
                addSvgEl(livePing, "animate", {
                    attributeName: "r",
                    values: "4;13;4",
                    dur: "1.8s",
                    repeatCount: "indefinite"
                });
                addSvgEl(livePing, "animate", {
                    attributeName: "opacity",
                    values: "0.9;0;0.9",
                    dur: "1.8s",
                    repeatCount: "indefinite"
                });

                var liveCore = addSvgEl(svg, "circle", {
                    cx: targetX,
                    cy: targetY,
                    r: 4.2,
                    fill: "#c4b5fd",
                    stroke: "#0f172a",
                    "stroke-width": "1.5"
                });
                addSvgEl(liveCore, "animate", {
                    attributeName: "r",
                    values: "3.6;5.2;3.6",
                    dur: "1.4s",
                    repeatCount: "indefinite"
                });
            }
        }
    }

    xy.forEach(function (pt) {
        if (!(pt.x < -145 || pt.x > 585 || pt.y < plotTop || pt.y > plotBottom)) {
            var isTop = "ath" === pt.p.type,
                isFuture = pt.p.date.getTime() > FIXED_NOW_TIME,
                markerColor = isTop ? "#34d399" : "#fb7185";

            addSvgEl(svg, "circle", {
                cx: pt.x,
                cy: pt.y,
                r: "7",
                fill: markerColor,
                "fill-opacity": isFuture ? "0.14" : "0.22"
            });

            addSvgEl(svg, "circle", {
                cx: pt.x,
                cy: pt.y,
                r: "3.6",
                stroke: markerColor,
                "stroke-width": "2",
                fill: isFuture ? "#0f172a" : markerColor
            });

            var lblPrice = addSvgEl(svg, "text", {
                x: pt.x,
                y: isTop ? pt.y - 28 : pt.y + 23,
                "text-anchor": "middle",
                fill: "#f8fafc",
                "class": "wave-pt-label"
            });
            lblPrice.textContent = fmtUSD(pt.p.value);

            if (pt.p.changeStr) {
                var lblPct = addSvgEl(svg, "text", {
                    x: pt.x,
                    y: isTop ? pt.y - 12 : pt.y + 43,
                    "text-anchor": "middle",
                    "class": "wave-pt-sublabel",
                    fill: "-" === pt.p.changeStr.charAt(0) ? "#fda4af" : "#6ee7b7"
                });
                lblPct.textContent = pt.p.changeStr;
            }

            addSvgEl(svg, "line", {
                x1: pt.x,
                x2: pt.x,
                y1: plotBottom,
                y2: plotBottom - 4,
                "class": "axis-line"
            });

            var tmTx = addSvgEl(svg, "text", {
                x: pt.x,
                y: H - 8,
                fill: "#94a3b8",
                "class": "axis-text",
                "text-anchor": "middle"
            });
            tmTx.textContent = String(pt.p.date.getFullYear()).slice(-2);
        }
    });

    addSvgEl(svg, "line", {
        x1: 585,
        x2: 585,
        y1: 0,
        y2: plotBottom,
        stroke: "rgba(255, 255, 255, 0.14)",
        "class": "axis-line"
    });

    addSvgEl(svg, "line", {
        x1: 0,
        x2: W,
        y1: plotBottom,
        y2: plotBottom,
        stroke: "rgba(255, 255, 255, 0.14)",
        "class": "axis-line"
    });

    var bodyHit = addSvgEl(svg, "rect", {
        x: 0,
        y: 0,
        width: 585,
        height: plotBottom,
        "class": "chart-body-hitbox"
    });

    addSvgEl(svg, "rect", {
        x: 0,
        y: plotBottom,
        width: 585,
        height: 24,
        "class": "x-axis-hitbox"
    });

    addSvgEl(svg, "rect", {
        x: 585,
        y: 0,
        width: 55,
        height: plotBottom,
        "class": "y-axis-hitbox"
    });

    var hCH = addSvgEl(svg, "line", {
        "class": "crosshair",
        stroke: "rgba(226, 232, 240, 0.45)",
        "stroke-dasharray": "3 3"
    });

    var vCH = addSvgEl(svg, "line", {
        "class": "crosshair",
        stroke: "rgba(226, 232, 240, 0.45)",
        "stroke-dasharray": "3 3"
    });

    var tagY = addSvgEl(svg, "rect", {
        "class": "crosshair-tag",
        width: 51,
        height: 16,
        rx: 4,
        fill: "rgba(30, 41, 59, 0.92)",
        stroke: "rgba(167, 139, 250, 0.5)"
    });

    var txtY = addSvgEl(svg, "text", {
        "class": "crosshair-text",
        fill: "#f8fafc"
    });

    bodyHit.addEventListener("mousemove", function (e) {
        if (!activeDragMode) {
            var rect = svg.getBoundingClientRect(),
                mX = (e.clientX - rect.left) * (W / rect.width),
                mY = (e.clientY - rect.top) * (H / rect.height);
            hCH.setAttribute("x1", 0);
            hCH.setAttribute("x2", 585);
            hCH.setAttribute("y1", mY);
            hCH.setAttribute("y2", mY);
            vCH.setAttribute("x1", mX);
            vCH.setAttribute("x2", mX);
            vCH.setAttribute("y1", 0);
            vCH.setAttribute("y2", plotBottom);
            var calcLog = currentMinL + (1 - (mY - plotTop) / plotH) * (currentMaxL - currentMinL),
                calcPrice = Math.pow(10, calcLog);
            tagY.setAttribute("x", 587);
            tagY.setAttribute("y", mY - 8);
            txtY.setAttribute("x", 590);
            txtY.setAttribute("y", mY + 4);
            txtY.textContent = Math.round(calcPrice).toLocaleString();
            hCH.style.opacity = 1;
            vCH.style.opacity = 1;
            tagY.style.opacity = 1;
            txtY.style.opacity = 1;
        }
    });

    bodyHit.addEventListener("mouseleave", function () {
        if (!activeDragMode) {
            hCH.style.opacity = 0;
            vCH.style.opacity = 0;
            tagY.style.opacity = 0;
            txtY.style.opacity = 0;
        }
    });

    if (replayAnim !== false && revealLines.length > 0) {
        var totalRevealLen = revealLines.reduce(function (acc, item) { return acc + item.len; }, 0);
        var cumBefore = 0;
        var segs = revealLines.map(function (item) {
            var s = {
                el: item.el,
                len: item.len,
                startRatio: cumBefore / totalRevealLen,
                endRatio: (cumBefore + item.len) / totalRevealLen
            };
            cumBefore += item.len;
            item.el.setAttribute("stroke-dasharray", item.len);
            item.el.setAttribute("stroke-dashoffset", item.len);
            return s;
        });

        var revealStart = null;
        var revealDuration = 750;

        function stepReveal(ts) {
            if (!revealStart) revealStart = ts;
            var rawT = Math.min(1, (ts - revealStart) / revealDuration);
            var eased = 1 - Math.pow(1 - rawT, 3);

            segs.forEach(function (s) {
                var spanRatio = s.endRatio - s.startRatio || 1;
                var localP = Math.max(0, Math.min(1, (eased - s.startRatio) / spanRatio));
                var offset = s.len * (1 - localP);
                s.el.setAttribute("stroke-dashoffset", offset);
            });

            if (rawT < 1) {
                _waveRevealRafId = requestAnimationFrame(stepReveal);
            } else {
                segs.forEach(function (s) {
                    s.el.removeAttribute("stroke-dasharray");
                    s.el.removeAttribute("stroke-dashoffset");
                });
                _waveRevealRafId = null;
            }
        }

        _waveRevealRafId = requestAnimationFrame(stepReveal);
    }
}

function setupGlobalInteractivePhysics() {
    var svg = document.getElementById("wave-svg"),
        lastTouchDist = 0;
    if (!svg) return;

    function getMouseOrTouchPos(e) {
        var rect = svg.getBoundingClientRect(),
            H = window.innerWidth >= 401 && window.innerWidth <= 1024 ? 240 : 200,
            clientX = e.clientX,
            clientY = e.clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        }
        return {
            x: (clientX - rect.left) * (640 / rect.width),
            y: (clientY - rect.top) * (H / rect.height),
            clientX: clientX,
            clientY: clientY
        };
    }

    function handleStart(clientX, clientY, mX, mY, isMultiTouch) {
        var H = window.innerWidth >= 768 && window.innerWidth <= 1024 ? 340 : 220;
        lastMouseX = clientX;
        lastMouseY = clientY;
        if (isMultiTouch) {
            activeDragMode = "pinch";
        } else if (mY >= H - 24 && mX < 585) {
            activeDragMode = "scaleX";
        } else if (mX >= 585 && mY < H - 24) {
            activeDragMode = "scaleY";
        } else if (mX < 585 && mY < H - 24) {
            activeDragMode = "pan";
        }
    }

    svg.addEventListener("mousedown", function (e) {
        var pos = getMouseOrTouchPos(e);
        handleStart(pos.clientX, pos.clientY, pos.x, pos.y, false);
        e.preventDefault();
    });

    svg.addEventListener("touchstart", function (e) {
        if (2 === e.touches.length) {
            var dx = e.touches[0].clientX - e.touches[1].clientX,
                dy = e.touches[0].clientY - e.touches[1].clientY;
            lastTouchDist = Math.sqrt(dx * dx + dy * dy);
            handleStart(e.touches[0].clientX, e.touches[0].clientY, 0, 0, true);
        } else {
            var pos = getMouseOrTouchPos(e);
            handleStart(pos.clientX, pos.clientY, pos.x, pos.y, false);
        }
        if (e.cancelable) e.preventDefault();
    }, { passive: false });

    var handleMove = function (e, clientX, clientY) {
        if (activeDragMode && globalPoints && globalPoints.length > 1) {
            var minT = globalPoints[0].date.getTime(),
                totalRangeT = globalPoints[globalPoints.length - 1].date.getTime() - minT;
            if ("pinch" === activeDragMode && e.touches && 2 === e.touches.length) {
                var dx = e.touches[0].clientX - e.touches[1].clientX,
                    dy = e.touches[0].clientY - e.touches[1].clientY,
                    dist = Math.sqrt(dx * dx + dy * dy),
                    scaleFactor = 0.005 * (lastTouchDist - dist);
                zoomX = Math.max(0.1, Math.min(4, zoomX + scaleFactor));
                zoomY = Math.max(0.1, Math.min(4, zoomY + scaleFactor));
                lastTouchDist = dist;
                renderTradingViewChart();
                return;
            }
            var deltaX = clientX - lastMouseX,
                deltaY = clientY - lastMouseY;
            lastMouseX = clientX;
            lastMouseY = clientY;
            if ("pan" === activeDragMode) {
                var timeShiftPerPixel = (totalRangeT * zoomX) / 550;
                offsetX -= deltaX * timeShiftPerPixel;
                var logShiftPerPixel = (1.5 * zoomY) / 260;
                offsetY += deltaY * logShiftPerPixel;
            } else if ("scaleX" === activeDragMode) {
                zoomX = Math.max(0.1, Math.min(4, zoomX + 0.005 * deltaX));
            } else if ("scaleY" === activeDragMode) {
                zoomY = Math.max(0.1, Math.min(4, zoomY - 0.005 * deltaY));
            }
            renderTradingViewChart();
        }
    };

    window.addEventListener("mousemove", function (e) {
        handleMove(e, e.clientX, e.clientY);
    });

    window.addEventListener("touchmove", function (e) {
        if (activeDragMode) {
            handleMove(e, e.touches[0].clientX, e.touches[0].clientY);
            if (e.cancelable) e.preventDefault();
        }
    }, { passive: false });

    var handleEnd = function () { activeDragMode = null; };
    window.addEventListener("mouseup", handleEnd);
    window.addEventListener("touchend", handleEnd);
    window.addEventListener("touchcancel", handleEnd);
}
function renderStructuredTable(points){var tbody=document.getElementById("table-body");tbody.innerHTML="";var cycles={};points.forEach(function(p){var dateObj,year,cNum=p.cycleNum||(dateObj=p.date,(year=dateObj.getFullYear())>=2030?5+Math.floor((year-2030)/4):year>=2026?4:year>=2022?3:year>=2018?2:1);cycles[cNum]||(cycles[cNum]={id:cNum,ath:null,atl:null,isCurrent:!1}),p.isCurrent&&(cycles[cNum].isCurrent=!0),"ath"===p.type&&(cycles[cNum].ath=p),"atl"===p.type&&(cycles[cNum].atl=p)});var sortedCycles=Object.keys(cycles).map(function(k){return cycles[k]});sortedCycles.sort(function(a,b){return b.id-a.id});var activeCycleObj=sortedCycles.find(function(c){return!0===c.isCurrent}),subtitleTrackedNum=activeCycleObj?activeCycleObj.id:sortedCycles[0]?sortedCycles[0].id:"?";sortedCycles.forEach(function(c){var tr=document.createElement("tr");c.id===subtitleTrackedNum&&(c.isCurrent=!0,tr.className="current-row");var tdId=document.createElement("td"),bdy=document.createElement("span");bdy.className="cycle-num-badge",bdy.textContent=c.id,tdId.appendChild(bdy),tr.appendChild(tdId);var tdDates=document.createElement("td");tdDates.className="font-mono";var pDateStr=c.ath?fmtDateCompact(c.ath.date):"—",fDateStr=c.atl?fmtDateCompact(c.atl.date):"—";tdDates.innerHTML="<span class='text-teal'><i class='bi bi-caret-up-fill'></i> "+pDateStr+"</span><br><span class='text-pink'><i class='bi bi-caret-down-fill'></i> "+fDateStr+"</span>",tr.appendChild(tdDates);var tdDuration=document.createElement("td");tdDuration.className="font-mono text-muted";var athDays=c.ath&&c.ath.rangeDay?c.ath.rangeDay+"d":"—",atlDays=c.atl&&c.atl.rangeDay?c.atl.rangeDay+"d":"—";tdDuration.innerHTML="<span>"+athDays+"</span><br><span>"+atlDays+"</span>",tr.appendChild(tdDuration);var tdPrices=document.createElement("td");tdPrices.className="font-mono text-right";var pPrice=c.ath?fmtUSD(c.ath.value):"—",fPrice=c.atl?fmtUSD(c.atl.value):"—";tdPrices.innerHTML="<span class='text-teal'>"+pPrice+"</span><br><span class='text-pink'>"+fPrice+"</span>",tr.appendChild(tdPrices);var tdChanges=document.createElement("td");tdChanges.className="font-mono text-right";var athChg=c.ath&&c.ath.changeStr?c.ath.changeStr:"—",atlChg=c.atl&&c.atl.changeStr?c.atl.changeStr:"—",athClass="-"===athChg.charAt(0)?"text-pink":"text-teal",atlClass="-"===atlChg.charAt(0)?"text-pink":"text-teal";tdChanges.innerHTML="<span class='"+athClass+"'>"+athChg+"</span><br><span class='"+atlClass+"'>"+atlChg+"</span>",tr.appendChild(tdChanges),tbody.appendChild(tr)}),document.getElementById("subtitle").innerHTML="Fractal cycle matrix &middot; <span class='now-pill'>Tracking Cycle "+subtitleTrackedNum+"</span>"}

    /*F.I.R.E.*/
    var FIRE_CSV_URL = "sheet://csv?output=csv&gid=1815442176";
    var CHART_COLORS = ['#ec4899','#06b6d4', '#f59e0b','#8b5cf6', '#3b82f6', '#10b981'];

    function parseCSVLine(line){for(var cols=[],cur="",inQ=!1,i=0;i<line.length;i++){var c=line[i];'"'===c?inQ=!inQ:","!==c||inQ?cur+=c:(cols.push(cur),cur="")}return cols.push(cur),cols.map(function(s){return s.replace(/^"|"$/g,"")})}function parseMAmt(raw){if(!raw)return null;var m=raw.trim().match(/([+\-]?[\d,]+(?:\.\d+)?)\s*M/i);return m?parseFloat(m[1].replace(/,/g,"")):null}function parsePct(raw){if(!raw)return null;var m=raw.trim().match(/([+\-]?[\d.]+)\s*%/);return m?parseFloat(m[1]):null}
    function fireShort(v){var a=Math.abs(v);return a>=1e9?(v/1e9).toFixed(2).replace(/\.?0+$/,"")+"B":formatCleanShortNumber(v)}function fireTablet(){return window.innerWidth>480&&window.innerWidth<1100}function fmtM(t,i){if(null==t)return null;var n=t>0&&i?"+":t<0?"−":"",e=Math.abs(t);if(fireTablet())return n+fireShort(e)+" ₫";return n+(e%1==0?e.toLocaleString("en-US"):e.toLocaleString("en-US",{minimumFractionDigits:0,maximumFractionDigits:6}))+" ₫"}function fmtPct(t){return null==t?null:(t>0?"+":t<0?"−":"")+Math.abs(t).toFixed(1)+"%"}function parseTitleDesc(t){if(!t)return{title:"",desc:""};var i=t.trim(),n=[];return{title:(n=-1!==i.indexOf("+")?i.split("+"):-1!==i.indexOf(":")?i.split(":"):-1!==i.indexOf(" - ")?i.split(" - "):[i])[0].trim(),desc:n.length>1?n.slice(1).join(" ").trim():""}}
    function extractAndCleanBadge(titleText){var badgeType=null,badgeLabel="",clean=titleText;return/core/i.test(clean)?(badgeType="badge-core",badgeLabel="Core",clean=clean.replace(/\s*\(?\s*Core\s*\)?/gi,"")):/growth/i.test(clean)?(badgeType="badge-growth",badgeLabel="Growth",clean=clean.replace(/\s*\(?\s*Growth\s*\)?/gi,"")):/high\s*risk/i.test(clean)?(badgeType="badge-highrisk",badgeLabel="High Risk",clean=clean.replace(/\s*\(?\s*High\s*Risk\s*\)?/gi,"")):/medium\s*risk|med\s*risk/i.test(clean)&&(badgeType="badge-medrisk",badgeLabel="Medium Risk",clean=clean.replace(/\s*\(?\s*(Medium|Med)\s*Risk\s*\)?/gi,"")),{cleanTitle:(clean=clean.replace(/^[\s\-–—:]+|[\s\-–—:]+$/g,"").trim())||titleText,badgeType,badgeLabel}}
    function loadFIRE(){fetch(FIRE_CSV_URL+"&t="+Date.now(),{cache:"no-store"}).then(function(r){return r.text()}).then(function(text){var rows=text.split("\n").filter(function(l){return l.trim()}).map(parseCSVLine).slice(1),overview=null,categories=[],currentCat=null;rows.forEach(function(cols){var iconUrl=(cols[0]||"").trim(),name=(cols[1]||"").trim(),invested=parseMAmt(cols[2]),pct=parsePct(cols[3]),returned=parseMAmt(cols[4]),currentBal=parseMAmt(cols[5]);name||null===invested&&null===pct||overview?name&&(iconUrl.length>0&&0===iconUrl.indexOf("http")||!currentCat?(currentCat={icon:iconUrl,rawName:name,invested,pct,returned,currentBal,children:[]},categories.push(currentCat)):currentCat.children.push({rawName:name,invested,pct,returned,currentBal})):overview={invested,pct,returned}}),document.getElementById("loading-msg").style.display="none",document.getElementById("category-section").style.display="block",renderFireOverview(overview,categories),renderChart(categories),renderCategories(categories)}).catch(function(err){document.getElementById("loading-msg").innerHTML='<span style="color:var(--accent-rose)">Failed to sync portfolio.</span>'})}
    function renderFireOverview(overview,categories){var heroEl=document.getElementById("hero-card");if(!overview){var totalInvested=categories.reduce(function(s,c){return s+(c.invested||0)},0),totalReturned=categories.reduce(function(s,c){return s+(c.returned||0)},0);overview={invested:totalInvested,returned:totalReturned,pct:totalInvested?totalReturned/totalInvested*100:null}}if(overview.invested){heroEl.style.display="block",document.getElementById("hero-invested").textContent=null!=overview.invested?(1e6*overview.invested).toLocaleString("en-US")+" ₫":"—";var pctEl=document.getElementById("hero-pct"),amtEl=document.getElementById("hero-amt");pctEl.textContent=null!==overview.pct?fmtPct(overview.pct):"—",pctEl.className="hero-stat-num "+(overview.pct>0?"pos":overview.pct<0?"neg":"neutral"),amtEl.textContent=null!==overview.returned?(1e6*overview.returned).toLocaleString("en-US")+" ₫":"—",amtEl.className="hero-stat-num "+(overview.returned>0?"pos":overview.returned<0?"neg":"neutral")}}
    function extractLegendKeyword(rawTitle){var str=rawTitle.toLowerCase();return/tiết kiệm|tiet kiem|thang|saving|savings|deposit|bank/i.test(str)?"Savings":/chứng khoán|chung khoan|stock|stocks/i.test(str)?"Stocks":/crypto|cryptocurrency|coin|btc|eth|token/i.test(str)?"Crypto":/forex|fx|currency|currencies|foreign exchange/i.test(str)?"Forex":/chung cư|chung cu|bất ₫ộng sản|bat dong san|nhà|₫ất|real estate|property|estate|housing|apartment|condo/i.test(str)?"Real Estate":rawTitle.split(/\s+/).slice(0,2).join(" ")}
    function renderChart(categories){var chartCard=document.getElementById("chart-card"),stackedBar=document.getElementById("stacked-bar"),legend=document.getElementById("chart-legend");if(chartCard&&stackedBar&&legend){stackedBar.innerHTML="",legend.innerHTML="";var totalVal=categories.reduce(function(s,c){return s+(c.invested||0)},0);if(totalVal<=0)chartCard.style.display="none";else{chartCard.style.display="block";var activeCategories=categories.filter(function(c){return(c.invested||0)>0});Object.assign(stackedBar.style,{width:"100%",height:"15px",borderRadius:"999px",overflow:"visible",position:"relative",display:"block",background:"rgba(255, 255, 255, 0.06)",marginBottom:"8px"}),Object.assign(legend.style,{marginTop:"8px",display:"flex",flexWrap:"wrap",alignItems:"center",gap:"10px",width:"100%"});var cumulativePct=0;activeCategories.forEach(function(cat,idx){var pct=cat.invested/totalVal*100,parsed=parseTitleDesc(cat.rawName),badgeInfo=extractAndCleanBadge(parsed.title),shortLabel=extractLegendKeyword(badgeInfo.cleanTitle),color="#0f52ba",lowerLabel=shortLabel.toLowerCase();if(lowerLabel.includes("monthly")||lowerLabel.includes("interest"))color="#e286d4";else if(lowerLabel.includes("crypto"))color="#0f52ba";else{var fallbackPalette=["#0f52ba","#2bbba0","#e286d4","#f34e2c","#8a6be7","#0032c8"];color=fallbackPalette[idx%fallbackPalette.length]}var seg=document.createElement("div"),segStyles={height:"100%",width:Math.max(pct,12)+"%",display:"flex",alignItems:"center",justifyContent:"center",overflow:"hidden",backgroundColor:color,color:"#ffffff",borderRadius:"9999px",position:"absolute",top:"0",left:Math.max(0,cumulativePct-3*idx)+"%",zIndex:activeCategories.length-idx,boxShadow:idx>0?"inset 4px 0 0 rgba(0, 0, 0, 0.25)":"none",opacity:"0",transform:"scaleX(0.8) translateY(4px)",transformOrigin:"left center",transition:"opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1), transform 0.6s cubic-bezier(0.16, 1, 0.3, 1)"};if(Object.assign(seg.style,segStyles),cumulativePct+=pct,pct>=5){var label=document.createElement("span");label.textContent=pct.toFixed(0)+"%",Object.assign(label.style,{fontSize:"10px",fontWeight:"600",color:"rgba(255, 255, 255, 0.9)",whiteSpace:"nowrap"}),seg.appendChild(label)}stackedBar.appendChild(seg),setTimeout(function(){seg.style.opacity="1",seg.style.transform="scaleX(1) translateY(0)"},60*idx);var item=document.createElement("div");Object.assign(item.style,{display:"flex",alignItems:"center",flexShrink:"0",fontSize:"12px",color:"#b4b4bd",whiteSpace:"nowrap",opacity:"0",transform:"translateY(6px)",transition:"opacity 0.5s ease, transform 0.5s ease"}),item.innerHTML='<span style="width:7px;height:7px;border-radius:50%;display:inline-block;margin-right:4px;flex-shrink:0;background:'+color+'"></span>'+shortLabel,legend.appendChild(item),setTimeout(function(){item.style.opacity="1",item.style.transform="translateY(0)"},100+60*idx)})}}}
    function renderCategories(categories){var list=document.getElementById("category-list");list.innerHTML="",Math.max.apply(null,categories.map(function(c){return c.invested||0}).concat([1])),categories.forEach(function(cat,idx){var card=document.createElement("div");card.className="cat-card cat-card-animate",card.style.animationDelay=.04*idx+"s";var parsedCat=parseTitleDesc(cat.rawName),badgeInfo=extractAndCleanBadge(parsedCat.title),head=document.createElement("div");head.className="cat-head";var iconContainer=document.createElement("div");if(iconContainer.className="cat-icon-container",cat.icon&&0===cat.icon.indexOf("http")){var img=document.createElement("img");img.className="cat-icon-img",img.src=cat.icon,img.onerror=function(){iconContainer.innerHTML='<span class="cat-icon-fallback">'+badgeInfo.cleanTitle.charAt(0)+"</span>"},iconContainer.appendChild(img)}else iconContainer.innerHTML='<span class="cat-icon-fallback">'+badgeInfo.cleanTitle.charAt(0)+"</span>";var info=document.createElement("div");info.className="cat-info";var titleWithBadge=document.createElement("div");titleWithBadge.className="title-with-badge";var title=document.createElement("div");if(title.className="cat-title",title.textContent=badgeInfo.cleanTitle,titleWithBadge.appendChild(title),badgeInfo.badgeType){var badgeSpan=document.createElement("span");badgeSpan.className="risk-badge "+badgeInfo.badgeType,badgeSpan.textContent=badgeInfo.badgeLabel,titleWithBadge.appendChild(badgeSpan)}if(info.appendChild(titleWithBadge),parsedCat.desc){var descEl=document.createElement("div");descEl.className="cat-desc",descEl.textContent=parsedCat.desc,info.appendChild(descEl)}var metrics=document.createElement("div");metrics.className="cat-metrics";var valMain=document.createElement("div");if(valMain.className="cat-val-main",valMain.textContent=null!==cat.invested?fmtM(cat.invested*1000000,!1):"—",metrics.appendChild(valMain),null!==cat.pct||null!==cat.returned){var valSub=document.createElement("div");if(valSub.className="cat-val-sub",null!==cat.pct){var pctSpan=document.createElement("span");pctSpan.className=cat.pct>0?"pos":cat.pct<0?"neg":"neutral",pctSpan.textContent=fmtPct(cat.pct),valSub.appendChild(pctSpan)}if(null!==cat.returned){var amtSpan=document.createElement("span");amtSpan.className=cat.returned>0?"pos":cat.returned<0?"neg":"neutral",amtSpan.textContent=fmtM(cat.returned*1000000,!0),valSub.appendChild(amtSpan)}metrics.appendChild(valSub)}head.appendChild(iconContainer),head.appendChild(info),head.appendChild(metrics);var chevron=document.createElement("div");if(chevron.className="chevron-btn",cat.children.length>0&&(chevron.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"></polyline></svg>',head.style.cursor="pointer"),head.appendChild(chevron),card.appendChild(head),cat.invested){var barContainer=document.createElement("div");barContainer.className="cat-bar-container";var barFill=document.createElement("div");barFill.className="cat-bar-fill bar-fill-animate";var targetPct=Math.min(100,cat.currentBal/cat.invested*100)+"%";barFill.style.width="0%",barContainer.appendChild(barFill),card.appendChild(barContainer),requestAnimationFrame(function(){setTimeout(function(){barFill.style.width=targetPct},50+30*idx)})}if(cat.children.length>0){idx<categories.length-1&&!fireTablet()&&card.classList.add("open");var wrapper=document.createElement("div");wrapper.className="cat-children-wrapper",cat.children.forEach(function(ch){var childRow=document.createElement("div");childRow.className="child-row";var chParsed=parseTitleDesc(ch.rawName),chInfoBlock=document.createElement("div");chInfoBlock.className="child-info-block";var chTitle=document.createElement("div");if(chTitle.className="child-title",chTitle.textContent=chParsed.title,chInfoBlock.appendChild(chTitle),chParsed.desc){var chDesc=document.createElement("div");chDesc.className="child-desc",chDesc.textContent=chParsed.desc,chInfoBlock.appendChild(chDesc)}var chMetrics=document.createElement("div");chMetrics.className="child-metrics";var chValMain=document.createElement("div");if(chValMain.className="child-val-main",chValMain.textContent=null!==ch.invested?fmtM(ch.invested*1000000,!1):"—",chMetrics.appendChild(chValMain),null!==ch.pct||null!==ch.returned){var chValSub=document.createElement("div");if(chValSub.className="child-val-sub",null!==ch.pct){var chPctSpan=document.createElement("span");chPctSpan.className=ch.pct>0?"pos":ch.pct<0?"neg":"neutral",chPctSpan.textContent=fmtPct(ch.pct),chValSub.appendChild(chPctSpan)}if(null!==ch.returned){var chAmtSpan=document.createElement("span");chAmtSpan.className=ch.returned>0?"pos":ch.returned<0?"neg":"neutral",chAmtSpan.textContent=fmtM(ch.returned*1000000,!0),chValSub.appendChild(chAmtSpan)}chMetrics.appendChild(chValSub)}childRow.appendChild(chInfoBlock),childRow.appendChild(chMetrics),wrapper.appendChild(childRow)}),card.appendChild(wrapper),head.addEventListener("click",function(){card.classList.toggle("open"),updateToggleButtonState()})}list.appendChild(card)});var btn=document.getElementById("toggle-all-btn");btn&&(btn.onclick=toggleExpandAll),updateToggleButtonState()}
    function toggleExpandAll(){var expandableCards=Array.from(document.querySelectorAll(".cat-card")).filter(function(c){return null!==c.querySelector(".cat-children-wrapper")}),shouldExpand=expandableCards.filter(function(c){return c.classList.contains("open")}).length<expandableCards.length;expandableCards.forEach(function(card){shouldExpand?card.classList.add("open"):card.classList.remove("open")}),updateToggleButtonState()}
    function updateToggleButtonState(){var btn=document.getElementById("toggle-all-btn");if(btn){var expandableCards=Array.from(document.querySelectorAll(".cat-card")).filter(function(c){return null!==c.querySelector(".cat-children-wrapper")}),openCards=expandableCards.filter(function(c){return c.classList.contains("open")});expandableCards.length>0&&openCards.length===expandableCards.length?btn.textContent="Collapse All":btn.textContent="Expand All"}}
    !function(){var order=loadTabOrder(),activeIdx=loadActiveTab();applyTabOrder(order),switchTab(activeIdx)}();
      // Tablet / web (>=768px): every tab lives on the same page, so load all of them (not only the active one).
      !function(){var mq=window.matchMedia("(min-width:1100px)");function syncWL(){try{var wt=document.getElementById("watchlist-view-table-mode");if(window.innerWidth>=481&&wt&&"none"===wt.style.display&&window.switchWatchlistView)switchWatchlistView("heatmap")}catch(e){}}window.addEventListener("load",function(){setTimeout(syncWL,300)});window.travelPanelSide=function(open){try{var bw=document.querySelector(".big-wrap"),right=document.getElementById("exp-split-right"),pd=document.getElementById("panel-detail");if(!pd||!right)return;var tablet=window.innerWidth>480&&window.innerWidth<1100&&bw&&bw.classList.contains("expense-split");if(open&&tablet){if(pd.parentNode!==right){window.__pdHome={p:pd.parentNode,n:pd.nextSibling};right.appendChild(pd)}right.classList.add("tv-detail-open")}else{right.classList.remove("tv-detail-open");if(pd.parentNode===right&&window.__pdHome){var h=window.__pdHome;h.n&&h.n.parentNode===h.p?h.p.insertBefore(pd,h.n):h.p.appendChild(pd)}}}catch(e){}};var mq2=window.matchMedia("(min-width:481px)");function dots(){var b=document.querySelector("[data-tabgroup=wallet-fire]");b&&b.style.setProperty("display",mq2.matches?"flex":"none","important")}dots();if(mq2.addEventListener)mq2.addEventListener("change",dots);else if(mq2.addListener)mq2.addListener(dots);function apply(){document.body.classList.toggle("unified",mq.matches);syncWL();document.querySelectorAll("[data-tabgroup=portfolio-btc]").forEach(function(b){if(mq.matches){b.style.setProperty("display","flex","important")}else{b.style.setProperty("display","none","important")}});if(mq.matches){[0,1,2].forEach(function(i){if(i!==currentTab)runTabLoaders(i)})}}apply();if(mq.addEventListener)mq.addEventListener("change",apply);else if(mq.addListener)mq.addListener(apply)}();
    document.addEventListener("DOMContentLoaded", () => {
    const subTabs = document.querySelectorAll(".sub-tab-btn"),
        subSlidesWrap = document.getElementById("sub-slides-wrap"),
        totalTabs = subTabs.length;

    let chartTabTimer = null;

    function activateTab(idx) {
        const numIdx = Number(idx) || 0;
        subTabs.forEach(t => t.classList.remove("active"));
        if (subTabs[numIdx]) subTabs[numIdx].classList.add("active");

        if (subSlidesWrap && totalTabs > 0) {
            const stepPct = 100 / totalTabs;
            subSlidesWrap.style.transform = `translateX(-${numIdx * stepPct}%)`;
        }

        if (chartTabTimer) clearTimeout(chartTabTimer);

        if (numIdx === 1 && typeof renderTradingViewChart === "function") {
            // 1. Hiện loading line ngay khi mở tab 2
            renderTradingViewChart(true);

            // 2. Sau khi slide trượt xong (300ms) và data đã sẵn sàng -> render chart thật
            chartTabTimer = setTimeout(() => {
                if (typeof globalPoints !== "undefined" && Array.isArray(globalPoints) && globalPoints.length > 0) {
                    requestAnimationFrame(() => {
                        renderTradingViewChart(false, true);
                    });
                }
            }, 300);
        }
    }

    if (subSlidesWrap && totalTabs > 0) {
        subSlidesWrap.style.display = "flex";
        subSlidesWrap.style.width = 100 * totalTabs + "%";
        subSlidesWrap.style.transition = "transform 0.3s ease";
        Array.from(subSlidesWrap.children).forEach(slide => {
            slide.style.flex = `0 0 ${100 / totalTabs}%`;
            slide.style.width = 100 / totalTabs + "%";
            slide.style.minWidth = "0";
            slide.style.overflow = "hidden";
        });
    }

    if (subTabs.length > 0) activateTab(0);

    subTabs.forEach((btn, i) => {
        btn.addEventListener("click", () => {
            activateTab(btn.getAttribute("data-sub-idx") ?? i);
        });
    });
});
    const halvingDates = [
        new Date("2012-11-28"), new Date("2016-07-09"), 
        new Date("2020-05-11"), new Date("2024-04-20"), 
        new Date("2028-04-17"), new Date("2032-04-10")
        ];

    function getMetrics(){const now=new Date;let prev=null,next=null,idx=0;for(let i=0;i<halvingDates.length-1;i++)if(now>=halvingDates[i]&&now<halvingDates[i+1]){prev=halvingDates[i],next=halvingDates[i+1],idx=i+1;break}prev||(prev=halvingDates[halvingDates.length-2],next=halvingDates[halvingDates.length-1],idx=halvingDates.length-1);const total=Math.round((next-prev)/864e5),since=Math.round((now-prev)/864e5);return{since,until:Math.round((next-now)/864e5),progress:(since/total*100).toFixed(1),idx}}
    const data = getMetrics();
    const radius = 31;
    const circumference = 2 * Math.PI * radius;
    function setRingProgress(elementId,valueId,percent,isCrossed=!1){const el=document.getElementById(elementId),valEl=document.getElementById(valueId);if(!el||!valEl)return;const offset=circumference-Math.min(percent,100)/100*circumference;el.style.strokeDashoffset=offset,valEl.innerText=Math.round(percent)+"%","ring-risk"===elementId&&(el.style.stroke=percent<30?"#00f5d4":percent<60?"#ffb11a":"#f72585"),isCrossed&&(el.style.stroke="#ff4757")}
    function loadMetrics(){fetch(BTC_CSV_URL+"&t="+Date.now(),{cache:"no-store"}).then(r=>r.text()).then(text=>{const lines=text.split("\n").filter(l=>l.trim()),getVal=(rowIdx,colIdx)=>(lines[rowIdx]||"").split(",")[colIdx]?.replace(/"/g,"").trim()||"",piConv=parseFloat(getVal(6,12))||0,macroRisk=parseFloat(getVal(8,11))||0,isCrossed="true"===getVal(9,12).toLowerCase(),targetPrice=getVal(4,12)||0;setRingProgress("ring-pi","val-pi",piConv,isCrossed),setRingProgress("ring-risk","val-risk",macroRisk),setRingProgress("ring-halving","val-halving",parseFloat(data.progress));const numericPrice=Number(targetPrice);isNaN(numericPrice)?document.getElementById("target-price-display").innerText="$"+targetPrice:document.getElementById("target-price-display").innerText="$"+numericPrice.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})}).catch(err=>console.error("Error loading metrics:",err))}

    const halvingProg = parseFloat(data.progress);
    const basePrice = 110000;
    const multiplier = Math.pow(1.8, data.idx - 4);
    let riskStatus = "Moderate";
    let riskColor="#ffffff";halvingProg<45?(riskStatus="Low Risk",riskColor="#00f5d4"):halvingProg>=45&&halvingProg<80?(riskStatus="Moderate",riskColor="#ffffff"):halvingProg>=80&&halvingProg<92?(riskStatus="High Risk",riskColor="#ffb11a"):(riskStatus="Extreme",riskColor="#f72585");
    function initFullyAutomatedTimeline(){const ANCHOR_HALVING_DATE=new Date("2024-04-19T00:00:00Z"),now=new Date,timeDeltasFromAnchor=now.getTime()-ANCHOR_HALVING_DATE.getTime(),cyclesElapsedSinceAnchor=Math.floor(timeDeltasFromAnchor/126e9),currentCycleNumber=4+cyclesElapsedSinceAnchor,currentCycleStartMs=ANCHOR_HALVING_DATE.getTime()+126e9*cyclesElapsedSinceAnchor,currentCycleEndMs=currentCycleStartMs+126e9,start=new Date(currentCycleStartMs),end=new Date(currentCycleEndMs),totalDuration=currentCycleEndMs-currentCycleStartMs;let progressPercentage=(now.getTime()-currentCycleStartMs)/totalDuration*100;progressPercentage=Math.max(0,Math.min(100,progressPercentage));const progressString=progressPercentage.toFixed(1)+"%",track=document.getElementById("timeline-track-element"),textLabel=document.getElementById("progress-text-label");track&&textLabel&&(track.style.setProperty("--progress",progressString),textLabel.innerText=`YOU ARE HERE: ${progressString}`);const formatHeaderDate=d=>d.toLocaleString("en-US",{month:"short",year:"numeric"});document.getElementById("lbl-start-halving").innerText=`Halving ${currentCycleNumber} (${formatHeaderDate(start)})`,document.getElementById("lbl-end-halving").innerText=`Halving ${currentCycleNumber+1} (${formatHeaderDate(end)})`;const lastHalving=new Date("2024-04-20T00:00:00Z"),today=new Date;let cycleStart=new Date(lastHalving.getTime()),peakEnd=new Date(cycleStart.getTime());peakEnd.setMonth(peakEnd.getMonth()+18),today>peakEnd&&(cycleStart=new Date(cycleStart.getTime()+1262304e5));let peakStart=new Date(cycleStart.getTime());peakStart.setMonth(peakStart.getMonth()+12);let peakEndNew=new Date(cycleStart.getTime());peakEndNew.setMonth(peakEndNew.getMonth()+18);const formatMonth=date=>date.toLocaleString("en-US",{month:"short"}),formatYear=date=>date.toLocaleString("en-US",{year:"numeric"});let displayString="";displayString=peakStart.getFullYear()===peakEndNew.getFullYear()?`${formatMonth(peakStart)}-${formatMonth(peakEndNew)} ${formatYear(peakEndNew)}`:`${formatMonth(peakStart)} ${formatYear(peakStart)} - ${formatMonth(peakEndNew)} ${formatYear(peakEndNew)}`;const dateAxisContainer=document.getElementById("dynamic-date-axis");if(dateAxisContainer){dateAxisContainer.innerHTML="";[0,.25,.5,.75,1].forEach(fraction=>{const intervalDate=new Date(currentCycleStartMs+totalDuration*fraction),monthLabel=intervalDate.toLocaleString("en-US",{month:"short"}),yearShort=intervalDate.getFullYear().toString().substring(2),spanNode=document.createElement("span");spanNode.innerText=`${monthLabel} '${yearShort}`,dateAxisContainer.appendChild(spanNode)})}}
    
    document.addEventListener("DOMContentLoaded",function(){function closeAllSwipedRows(exceptContainer){document.querySelectorAll(".sub-swipe-container.swiped").forEach(item=>{if(item!==exceptContainer){item.classList.remove("swiped");const otherInnerRow=item.querySelector(".ca-history-row, .subs-row, .row");otherInnerRow&&(otherInnerRow.style.transform="translateX(0px)")}})}document.querySelectorAll("#tx-list, #historyListContainer").forEach(txList=>{if("true"===txList.dataset.swipeInitialized)return;txList.dataset.swipeInitialized="true",txList.addEventListener("click",function(e){const isHistory=Boolean(e.target.closest("#historyListContainer")),deleteBtn=e.target.closest(".sub-delete-action");if(deleteBtn){e.stopPropagation();const container=deleteBtn.closest(".sub-swipe-container"),itemId=deleteBtn.getAttribute("data-id");return void(container&&(isHistory&&"function"==typeof deleteHistoryTx?deleteHistoryTx(itemId,container):isHistory||"function"!=typeof deleteTx||deleteTx(itemId,container)))}const editBtn=e.target.closest(".sub-edit-action");if(editBtn){e.stopPropagation();const container=editBtn.closest(".sub-swipe-container"),itemId=editBtn.getAttribute("data-id");return void(container&&(isHistory&&"function"==typeof editHistoryTx?editHistoryTx(itemId,container):isHistory||"function"!=typeof editTx||editTx(itemId,container)))}const rowItem=e.target.closest(".ca-history-row")||e.target.closest(".subs-row")||e.target.closest(".row");if(rowItem){const container=rowItem.closest(".sub-swipe-container");if(container){const isSwiped=container.classList.contains("swiped"),innerRow=container.querySelector(".ca-history-row, .subs-row, .row");if(closeAllSwipedRows(container),isSwiped){container.classList.remove("swiped"),innerRow&&(innerRow.style.transform="translateX(0px)");const delAct=container.querySelector(".sub-delete-action"),editAct=container.querySelector(".sub-edit-action");delAct&&(delAct.style.zIndex="1"),editAct&&(editAct.style.zIndex="1")}else{container.classList.add("swiped"),innerRow&&(innerRow.style.transform="translateX(-120px)");const delAct=container.querySelector(".sub-delete-action"),editAct=container.querySelector(".sub-edit-action");delAct&&(delAct.style.zIndex="3"),editAct&&(editAct.style.zIndex="3")}}}});let startX=0,currentX=0,activeRow=null,activeContainer=null;txList.addEventListener("touchstart",function(e){const row=e.target.closest(".ca-history-row")||e.target.closest(".subs-row")||e.target.closest(".row");row&&(activeRow=row,activeContainer=row.closest(".sub-swipe-container"),startX=e.touches[0].clientX,currentX=startX,activeRow&&(activeRow.style.transition="none"))},{passive:!0}),txList.addEventListener("touchmove",function(e){if(!activeRow)return;currentX=e.touches[0].clientX;const diffX=currentX-startX;if(diffX<0){const translateX=Math.max(diffX,-120);activeRow.style.transform=`translateX(${translateX}px)`}else if(activeContainer&&activeContainer.classList.contains("swiped")){const translateX=Math.min(-120+diffX,0);activeRow.style.transform=`translateX(${translateX}px)`}},{passive:!0}),txList.addEventListener("touchend",function(){if(!activeRow||!activeContainer)return;activeRow.style.transition="transform 0.2s ease";const diffX=currentX-startX;if(diffX<-30){closeAllSwipedRows(activeContainer),activeContainer.classList.add("swiped"),activeRow.style.transform="translateX(-120px)";const delAct=activeContainer.querySelector(".sub-delete-action"),editAct=activeContainer.querySelector(".sub-edit-action");delAct&&(delAct.style.zIndex="3"),editAct&&(editAct.style.zIndex="3")}else if(diffX>30||Math.abs(diffX)<=5){activeContainer.classList.remove("swiped"),activeRow.style.transform="translateX(0px)";const delAct=activeContainer.querySelector(".sub-delete-action"),editAct=activeContainer.querySelector(".sub-edit-action");delAct&&(delAct.style.zIndex="1"),editAct&&(editAct.style.zIndex="1")}activeRow=null,activeContainer=null})})});

    var accountsData = [];
    function caLoadAccounts(){fetch(CA_CSV_BI+"&t="+Date.now(),{cache:"no-store"}).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.text()}).then(function(text){var rows=text.trim().split("\n").filter(function(r){return r.trim()}),temporaryAccounts=[];rows.forEach(function(row,index){if(0!==index){var cols=caCSV(row),colA=(cols[0]||"").replace(/^"|"$/g,"").trim(),colB=(cols[1]||"").replace(/^"|"$/g,"").trim(),colC=caNum(cols[2]);colB&&!isNaN(colC)&&temporaryAccounts.push({icon:colA,account:colB,amount:colC})}}),accountsData=temporaryAccounts,initCardWidget(accountsData)}).catch(function(err){console.warn("ca-accounts:",err.message)})}
    const EXCLUDED_FROM_TOTAL = ['SOCIAL', 'SALARY']; const exchangeRateVNDtoUSD = 26300; const CARD_OVERLAP_OFFSET = 30; 
    function initCardWidget(data){socialAccountData=data.find(acc=>"SOCIAL"===acc.account.toUpperCase()),salaryAccountData=data.find(acc=>"SALARY"===acc.account.toUpperCase());const validAccounts=data.filter(acc=>{const uppercaseName=acc.account.toUpperCase();return acc.amount>0&&!EXCLUDED_FROM_TOTAL.includes(uppercaseName)}),savingAccounts=validAccounts.filter(acc=>acc.account.toUpperCase().includes("SAVING")),piggyAccounts=validAccounts.filter(acc=>acc.account.toUpperCase().includes("PIGGY"));let otherAccounts=validAccounts.filter(acc=>{const uppercaseName=acc.account.toUpperCase();return!uppercaseName.includes("SAVING")&&!uppercaseName.includes("PIGGY")}),mergedSavingCard=null,accountsToMerge=[];validAccounts.length>4?accountsToMerge=[...savingAccounts,...piggyAccounts]:(accountsToMerge=savingAccounts,otherAccounts=[...otherAccounts,...piggyAccounts]),accountsToMerge.length>0&&(mergedSavingCard={...accountsToMerge[0],account:"Saving & Cash",amount:accountsToMerge.reduce((sum,acc)=>sum+acc.amount,0),_mergedAccounts:accountsToMerge}),cardsList=[...otherAccounts,...mergedSavingCard?[mergedSavingCard]:[]].sort((a,b)=>{const nameA=a.account.toUpperCase(),nameB=b.account.toUpperCase(),hasTpBankA=nameA.includes("TPBANK"),hasTpBankB=nameB.includes("TPBANK");return hasTpBankA&&hasTpBankB?b.amount-a.amount:hasTpBankA?-1:hasTpBankB?1:b.amount-a.amount}),totalBalanceVND=cardsList.reduce((sum,acc)=>sum+acc.amount,0),totalBalanceUSD=totalBalanceVND/exchangeRateVNDtoUSD,updateBalanceDisplay(),renderCards()}
    function toggleVisibility(){isBalanceHidden=!isBalanceHidden;document.getElementById("visibilityToggle").innerText=isBalanceHidden?"visibility_off":"visibility",updateBalanceDisplay(),renderCards()}
    function updateBalanceDisplay(){const balanceValueEl=document.getElementById("totalBalance"),usdValueEl=document.getElementById("usdBalance"),socialBalanceEl=document.getElementById("socialBalance"),salaryBalanceEl=document.getElementById("salaryBalance"),cardBalanceEl=document.getElementById("card-balance-number");isBalanceHidden?(balanceValueEl.innerText="••••••••₫",usdValueEl.innerText="•••••••• USD",socialBalanceEl.innerText="••••••••₫",salaryBalanceEl.innerText="••••••••₫",cardBalanceEl.innerText="••••••••₫"):(balanceValueEl.innerText=`${totalBalanceVND.toLocaleString("en-US")}₫`,usdValueEl.innerText=`$${totalBalanceUSD.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})} USD`,socialAccountData&&(socialBalanceEl.innerText=`${socialAccountData.amount.toLocaleString("en-US")}₫`),salaryAccountData&&(salaryBalanceEl.innerText=`${salaryAccountData.amount.toLocaleString("en-US")}₫`))}
    function renderCards() {
        const container = document.getElementById('cardsStack');
        container.innerHTML = '';
        cardsList.forEach((acc, index) => {
        const card = document.createElement('div');
        const accountName = acc.account.toLowerCase();
        const displayAmount = isBalanceHidden 
            ? '•••••••• ₫' 
            : `${acc.amount.toLocaleString('en-US')}₫`;
        
        let cardGradient = 'linear-gradient(135deg, #0f0f11 0%, #1e1e24 50%, #2a2a35 100%)'; // Fallback background
        //linear-gradient(135deg, #4facfe 0%, #00f2fe 100%) baby blue
        //linear-gradient(135deg, #0b090a 0%, #161a1d 50%, #3f1dcb 100%)
        //linear-gradient(135deg, #141414 0%, #282828 60%, #b59410 100%) dark gold
        let textColor = '#ffffff'; // Fallback text color
        const name = accountName.toLowerCase();
        if (name.includes('cash')) {
            cardGradient = 'url("'+A("bg-account-card-cash")+'") center 15% / cover no-repeat';
            textColor = '#f1f3f5';
        } else if (name.includes('saving')) {
            cardGradient = 'url("'+A("bg-account-card-saving")+'") center 65% / cover no-repeat';
            textColor = '#f1f3f5'; 
        } else if (name.includes('stock')) {
            cardGradient = 'url("'+A("bg-account-card-stock")+'") center 15% / cover no-repeat';
            textColor = '#1c2541';
        } else if (name.includes('crypto')) {
            cardGradient = 'url("'+A("bg-account-card-crypto")+'") center 15% / cover no-repeat';
            textColor = '#f1f3f5'; 
        } else if (name.includes('forex')) {
            cardGradient = 'url("'+A("bg-account-card-forex")+'") center 75% / cover no-repeat';
            textColor = '#f1f3f5';     
        } else if (name.includes('bank')) {
            cardGradient = 'url("'+A("bg-account-card-bank")+'") center 30% / cover no-repeat';
            textColor = '#1c2541';
        }

        let positionClass = 'middle-card';
        if (index === 0) {
            positionClass = 'first-card';
        } else if (index === cardsList.length - 1) {
            positionClass = 'last-card';
        }

        card.className = `account-card ${positionClass}`;
        const offsetTop = index * CARD_OVERLAP_OFFSET; 
        card.style.top = `${offsetTop}px`;
        card.style.zIndex = index + 2;
        card.style.background = cardGradient;
        //card.style.backgroundSize = "cover";
        card.style.opacity = '0';
        card.style.animation = `walletCardFanIn 0.45s cubic-bezier(0.25, 1, 0.5, 1) ${index * 0.07}s forwards`;

        card.innerHTML = `
            <div class="left-section">
            <img class="icon-img" src="${acc.icon}" alt="${acc.account}" onerror="this.src=A('fallback-icon')">
            <span style="color: ${textColor} !important;">
                ${acc.account.charAt(0).toUpperCase() + acc.account.slice(1).toLowerCase()}
            </span>
            </div>
            <div class="balance" id="card-balance-number" style="color: ${textColor} !important;">
            ${displayAmount}
            </div>
        `;

        card.addEventListener('click', () => {reorderCards(index);});
        container.appendChild(card);
        });
        // Trích ₫oạn cuối hàm renderCards()
        const walletContainer = document.querySelector('.wallet-container');
        
        if (walletContainer && cardsList.length > 0) {
        const CARD_OVERLAP_OFFSET = 6+(4*cardsList.length);
        const individualCardHeight = 15; 
        const stackHeight = ((cardsList.length - 1) * CARD_OVERLAP_OFFSET) + individualCardHeight;
        const balanceBoardHeight = 220; 
        const computedHeight = stackHeight + balanceBoardHeight;
        
        walletContainer.style.height = `${computedHeight}px`;
        walletContainer.style.overflow = "visible"; // ₫ảm bảo không bị cắt ngọn
        }
        
    }

    function loadTransactionHistory() {
        const container = document.getElementById('historyListContainer');
        if (!container) return;
        if (!document.getElementById('ca-history-responsive-styles')) {
        const styleNode = document.createElement('style');
        styleNode.id = 'ca-history-responsive-styles';
        styleNode.innerHTML = `
            .sub-swipe-container:last-child { border-bottom: none !important; }
            
            /* Base Responsive Display Utilities */
            .ca-d-inline { display: inline !important; }
            .ca-d-none { display: none !important; }
            .tx-group-hdr { margin-top: 0px !important; }
            .ca-history-ttl{opacity:0.85;}
            /* Action buttons layer positioning & SWIPE TRANSFORM */
            .sub-swipe-container { position: relative; overflow: hidden; background:none!important; }
            .ca-history-row {display: flex; align-items: center;transition: transform 0.2s ease; position: relative; z-index: 3;  }
            .sub-swipe-container.swiped .ca-history-row { transform: translateX(-80px) !important; }
            
            /* --- Adaptive Layout Sizing using vw units --- */
            @media (max-width: 480px) {
            .ca-history-row { display: flex; align-items: center;padding: calc(1.2*var(--vw,1vw)) calc(1.2*var(--vw,1vw)) !important; gap: calc(2.5*var(--vw,1vw)) !important; }
            .ca-history-icon-wrap { width: calc(4.5*var(--vw,1vw)) !important; }
            .ca-history-ico { width: calc(4.5*var(--vw,1vw)) !important; height: calc(4.5*var(--vw,1vw)) !important; max-width: calc(7*var(--vw,1vw)) !important; max-height: calc(7*var(--vw,1vw)) !important; }
            .ca-history-fb { width: calc(4.5*var(--vw,1vw)) !important; height: calc(4.5*var(--vw,1vw)) !important; font-size: calc(4*var(--vw,1vw)) !important; }
            
            .ca-history-ttl, .ca-history-dtl { font-size: calc(2.7*var(--vw,1vw)) !important; }
            .ca-history-badge-txt { font-size: calc(2.3*var(--vw,1vw)) !important; }
            .ca-history-dte, .tx-group-hdr { font-family:DM Sans;font-size: calc(2.5*var(--vw,1vw)) !important; }
            
            .ca-history-rgt-wrap { display: flex; flex-direction: row; align-items: center; gap: calc(2.5*var(--vw,1vw)); flex-shrink: 0;}
            .ca-history-amt { font-family:DM Sans;font-size: calc(2.9*var(--vw,1vw)) !important; min-width: 70px; text-align: right; font-weight: 600; white-space: nowrap; }
            
            .ca-display-desktop { display: none !important; }
            .ca-display-mobile { display: inline !important; }
            }

            @media (min-width: 481px) {
            .ca-history-row { display: flex; align-items: center;padding: 5px 5px !important; gap: calc(2*var(--vw,1vw)) !important; }
            .ca-history-icon-wrap { width: calc(1.5*var(--vw,1vw)) !important; }
            .ca-history-ico { width: calc(3*var(--vw,1vw)) !important; height: calc(3*var(--vw,1vw)) !important;  }
            .ca-history-fb { width: calc(3*var(--vw,1vw)) !important; height: calc(3*var(--vw,1vw)) !important; font-size: calc(2.4*var(--vw,1vw)) !important; }
            
            .ca-history-ttl { font-size: calc(1.6*var(--vw,1vw)) !important; }
            .ca-history-dtl { font-size: calc(1.6*var(--vw,1vw)) !important; }
            .ca-history-badge-txt { font-size: calc(1.6*var(--vw,1vw)) !important; }
            .ca-history-dte, .tx-group-hdr { font-size: calc(1.6*var(--vw,1vw)) !important; }
            
            .ca-history-rgt-wrap { display: flex; flex-direction: row; align-items: center; gap: calc(1*var(--vw,1vw)); flex-shrink: 0; min-width: max-content; }
            .ca-history-amt { font-family:DM Sans;font-size: calc(1.8*var(--vw,1vw)) !important; min-width: 70px;text-align: right; font-weight: 600; white-space: nowrap; }
            
            .ca-display-desktop { display: inline !important; }
            .ca-display-mobile { display: none !important; }
            }
        `;
        document.head.appendChild(styleNode);
        }
        
        showFilterSpinner();
        function getPeriodHeader(dateStr){try{var d=new Date(dateStr);if(isNaN(d.getTime()))return"Other";var now=new Date,diffMonths=12*(now.getFullYear()-d.getFullYear())+(now.getMonth()-d.getMonth());return 0===diffMonths?"This Month":1===diffMonths?"Last Month":now.getFullYear()===d.getFullYear()?"This Year":d.getFullYear().toString()}catch(e){return"Other"}}
        function formatShortNum(num){var val,absNum=Math.abs(num);return absNum>=1e6?((val=absNum/1e6)%1==0?val:val.toFixed(3))+"M":absNum>=1e3?((val=absNum/1e3)%1==0?val:val.toFixed(1))+"K":absNum.toString()}
        fetch(CA_CSV_BI + "&t=" + Date.now(), { cache: "no-store" })
        .then(function(r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return r.text();
        })
        .then(function(text) {
            var rawRows = text.trim().split("\n").filter(function(r) { return r.trim(); });
            var htmlMarkup = '';
            var currentPeriod = '';
            var uniqueTypesMap = new Map();

            var dataRows = rawRows.slice(1);
            var currentYear = new Date().getFullYear();

            dataRows.sort(function(rowA,rowB){var colsA=caCSV(rowA),colsB=caCSV(rowB),dateAStr=(colsA[10]||"").replace(/^"|"$/g,"").trim(),dateBStr=(colsB[10]||"").replace(/^"|"$/g,"").trim(),dateA=new Date(dateAStr),dateB=new Date(dateBStr),timeA=dateA.getTime()||0,timeB=dateB.getTime()||0,yearA=dateA.getFullYear(),yearB=dateB.getFullYear(),isFutureA=yearA>currentYear;return isFutureA!==yearB>currentYear?isFutureA?1:-1:timeB-timeA});
            dataRows.forEach(function(row, index) {
            var cols = caCSV(row);
            
            var txId       = (cols[0] || index).toString().replace(/^"|"$/g, "").trim();
            var dateVal    = (cols[10] || "").replace(/^"|"$/g, "").trim();
            var typeVal    = (cols[11] || "").replace(/^"|"$/g, "").trim();
            var amountRaw  = (cols[12] || "").replace(/^"|"$/g, "").trim();
            var accountVal = (cols[13] || "").replace(/^"|"$/g, "").trim();
            var detailVal  = (cols[14] || "").replace(/^"|"$/g, "").trim();
            var incomeIconUrl  = (cols[22] || "").replace(/^"|"$/g, "").trim();
            var accountIconUrl = (cols[23] || "").replace(/^"|"$/g, "").trim();

            var lowerType = typeVal.toLowerCase();
            if (lowerType.indexOf('salary') !== -1 || lowerType.indexOf('social') !== -1) {
                return;
            }
            if (accountVal && accountVal.toUpperCase().includes("BANK")) {accountVal = accountVal.slice(-6);}
            var cleanAmt = caNum(amountRaw);
            
            if (dateVal && typeVal) {
                incomeIconUrl&&"n/a"!==incomeIconUrl.toLowerCase()?uniqueTypesMap.set(typeVal,incomeIconUrl):uniqueTypesMap.has(typeVal)||uniqueTypesMap.set(typeVal,"");var periodGroup=getPeriodHeader(dateVal);periodGroup!==currentPeriod&&(currentPeriod=periodGroup,htmlMarkup+=`<div class="tx-group-hdr" style="padding: calc(1*var(--vw,1vw)) 0 calc(0.3*var(--vw,1vw)); margin-top: calc(0.1*var(--vw,1vw)); font-size: calc(1.8*var(--vw,1vw));">${currentPeriod}</div>`);var formattedDateStr="MMM dd";try{var dObj=new Date(dateVal);if(!isNaN(dObj.getTime())){var monthName=dObj.toLocaleDateString("en-US",{month:"short"}),dayNum=String(dObj.getDate()).padStart(2,"0");formattedDateStr=monthName+" "+dayNum}}catch(e){}var absoluteAmt=Math.abs(cleanAmt),
                fullAmountText=isNaN(absoluteAmt)?amountRaw:new Intl.NumberFormat("vi-VN").format(absoluteAmt),
                shortAmountText=formatShortNum(cleanAmt),isNegative=cleanAmt<0,amountPrefix=isNegative?"-":"+",themeColor=isNegative?"rgb(255, 105, 180)":"#14b8a6",badgeBg=isNegative?"rgba(255, 105, 180, 0.1)":"rgba(20, 184, 166, 0.1)",iconHtml="";
                incomeIconUrl&&"n/a"!==incomeIconUrl.toLowerCase()&&(iconHtml=`<img src="${incomeIconUrl}" class="ca-history-ico" style="padding: calc(0.1*var(--vw,1vw));" alt="" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">`);var fallbackLetter=(typeVal||"?").charAt(0).toUpperCase();iconHtml+=`<div class="ico-fb ca-history-fb" style="display: ${incomeIconUrl?"none":"flex"}">${fallbackLetter}</div>`;
                var accountBadgeHtml="";accountVal&&(accountBadgeHtml=`\n                <div style="display: inline-flex; align-items: center; ">\n                  ${accountIconUrl?`<img src="${accountIconUrl}" style="width: calc(3*var(--vw,1vw)); height: calc(3*var(--vw,1vw)); object-fit: contain;" />`:""}\n                  <span class="ca-history-badge-txt" style="color: ${themeColor}; font-weight: 600; letter-spacing: 0.02em;"></span>\n                </div>\n              `);
                htmlMarkup += `
                <div class="sub-swipe-container"
                    data-tx-id="${txId}"
                    data-tx-type="${typeVal}"
                    data-tx-amt="${cleanAmt}"
                    data-tx-date="${dateVal}"
                    data-tx-detail="${detailVal}"
                    data-tx-account="${accountVal}"
                    data-date="${dateVal}"
                    data-detail="${detailVal}"
                    data-amount="${cleanAmt}"
                    data-title="${typeVal}"
                    style="position: relative; overflow: hidden; border-bottom: 1px solid rgba(var(--k-255-255-255),0.02);">
                    
                    <!-- Hidden Edit Action Layer -->
                    <div class="sub-edit-action" data-id="${txId}"
                        style="position: absolute; right: 40px; top: 0; width: 40px; height: 100%; background-color: #14b8a6; display: flex; align-items: center; justify-content: center; color: #ffffff; cursor: pointer; z-index: 1;">
                    <svg style="pointer-events: none;" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4z"></path>
                    </svg>
                    </div>

                    <!-- Hidden Delete Action Layer -->
                    <div class="sub-delete-action" data-id="${txId}"
                        style="position: absolute; right: 0; top: 0; width: 40px; height: 100%; background-color: #ef4444; display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 1;">
                    <svg style="pointer-events: none;" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        <line x1="10" y1="11" x2="10" y2="17"></line>
                        <line x1="14" y1="11" x2="14" y2="17"></line>
                    </svg>
                    </div>

                    <!-- Main Visible Surface Row -->
                    <div class="subs-row ca-history-row" data-id="${txId}" style="border-bottom:1px solid rgba(var(--k-255-255-255),0.08)!important">
                    <div class="ca-history-icon-wrap" style="display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                        ${iconHtml}
                    </div>
                    
                    <div class="mid" style="display: flex; align-items: center; justify-content: space-between; gap: calc(1.2*var(--vw,1vw)); min-width: 140px;">
                        <div style="display: flex; align-items: center; gap: calc(0.8*var(--vw,1vw)); min-width: 0; flex: 1;">
                        <span class="ttl ca-history-ttl" style="margin-bottom: 0; flex-shrink: 0;">${typeVal}</span>
                        <span class="dtl ca-history-dtl" style="color: rgba(var(--k-255-255-255),0.35); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1;">
                            — ${detailVal}
                        </span>
                        
                        </div>
                    </div>
                    <div class="rgt ca-history-rgt-wrap">
                        <div class="dte ca-history-dte" style="font-family:DM Sans!important;background: rgba(var(--k-255-255-255),0.04);  border-radius: 3px; font-family: sans-serif; color: rgba(var(--k-255-255-255),0.5);">
                        ${formattedDateStr}
                        </div>
                        <div class="amt ca-history-amt" style="color: ${themeColor};">
                        <span class="ca-display-desktop">${amountPrefix}${shortAmountText}</span>
                        <span class="ca-display-mobile">${amountPrefix}${shortAmountText}</span>
                        </div>
                        ${accountBadgeHtml}
                    </div>
                    </div>
                </div>
                `;
            }
            });

            const filterOptionsContainer = document.getElementById('transactionFilterOptions');
            if (filterOptionsContainer) {
                // Start with the default "All" option
                let filterItemsHtml = `
                    <div class="filter-option-item" onclick="selectTransactionFilter('all', 'All', 'filter_list')" style="padding: 8px 12px; cursor: pointer; display: flex; align-items: center; gap: 8px;">
                    <span class="material-icons-round" style="font-size: 12px;">filter_list</span>
                    <span style="font-size: 12px;">All</span>
                    </div>
                `;

                // Dynamically add every unique transaction type found in your CSV (Salary, Deposit, etc.)
                uniqueTypesMap.forEach((iconUrl, typeName) => {
                    const iconHtml = (iconUrl && iconUrl.toLowerCase() !== 'n/a')
                    ? `<img src="${iconUrl}" style="width: 16px; height: 16px; object-fit: contain; border-radius: 2px;" alt="" />`
                    : `<span class="material-icons-round" style="font-size: 12px;">label</span>`;

                    // Safe escaped string for onclick handler
                    const safeType = typeName.replace(/'/g, "\\'");

                    filterItemsHtml += `
                    <div class="filter-option-item" onclick="selectTransactionFilter('${safeType}', '${safeType}', '${iconUrl || 'label'}')" style="padding: 8px 12px; cursor: pointer; display: flex; align-items: center; gap: 8px;">
                        ${iconHtml}
                        <span style="font-size: 12px;font-family:Lexend!important">${typeName}</span>
                    </div>
                    `;
                });
                filterOptionsContainer.innerHTML = filterItemsHtml;
            }

            container.innerHTML = htmlMarkup || '<div style="padding: calc(2*var(--vw,1vw)); text-align: center; color: rgba(var(--k-255-255-255),0.3);">No transactions found.</div>';
            // Add touch/swipe handler via Delegation
        })
        .catch(function(err) {
            console.error("Error loading history:", err);
            container.innerHTML = '<div style="padding: calc(2*var(--vw,1vw)); text-align: center; color: #ef4444;">Failed to load transaction history.</div>';
        }).finally(function() {
            // ALWAYS EXECUTES (on success or error)
            if (typeof hideFilterSpinner === "function") {
            hideFilterSpinner();
            }
        });
    }

    function reorderCards(selectedIndex){const targetCard=cardsList.splice(selectedIndex,1)[0];cardsList.push(targetCard),renderCards()}
    function showFilterSpinner(){var icon=document.getElementById("filterIcon");icon&&(icon.innerText="sync",icon.classList.add("filter-icon-spinner"))}
    function hideFilterSpinner(){var icon=document.getElementById("filterIcon");icon&&(icon.innerText="filter_list",icon.classList.remove("filter-icon-spinner"))}

    let currentActiveAccount = null; 
    function openModal(type, defaultAccountName = null) {
        const backdrop = document.getElementById('modalBackdrop');
        const title = document.getElementById('modalTitle');
        const body = document.getElementById('modalBody');
        const isDeposit = type === 'Deposit';
        const isTransfer = type === 'Transfer';
        let iconColor = '#dc3545';
        let iconName = 'arrow_circle_up';

        isDeposit?(iconColor="#28a745",iconName="arrow_circle_down"):isTransfer&&(iconColor="#8a3ffc",iconName="swap_horizontal_circle");
        window.currentTransactionType = type;
        let initialTriggerText = "Select Account";
        let accountOptionsHTML = ''; 
        let hiddenInputValue = '';
        let usableAccounts = [];
        let defaultAccountObj = null;
        let fallbackDestinationObj = null;

        if (typeof accountsData !== 'undefined' && Array.isArray(accountsData)) {
        usableAccounts = accountsData.filter(acc => acc.account !== "Salary" && acc.account !== "SOCIAL");
        defaultAccountObj = usableAccounts.find(acc => acc.account === defaultAccountName);
        if (!defaultAccountObj && usableAccounts.length > 0) {
            defaultAccountObj = usableAccounts.find(acc => acc.account === "TPBank***000") || 
                                usableAccounts.find(acc => acc.account === "SAVING") || 
                                usableAccounts[0];
        }
        fallbackDestinationObj = usableAccounts.find(acc => acc.account !== (defaultAccountObj ? defaultAccountObj.account : '')) || usableAccounts[0];
        if (defaultAccountObj) {
            hiddenInputValue = defaultAccountObj.account;
        }
        usableAccounts.forEach(function(acc) {
            const balanceFormatted ='₫'+Math.round(acc.amount).toLocaleString('vi-VN');
            const iconUrl = acc.icon || A("fallback-icon");
            const displayName = acc.account.toUpperCase().startsWith('SAVING') ? 'SAVING' : acc.account;
            
            const innerContentHTML = `
            <img src="${iconUrl}" 
                style="width: 20px; height: 20px; border-radius: 4px; object-fit: cover;" 
                onerror="this.src=A('fallback-icon')">
            <span>${displayName} (${balanceFormatted})</span>
            `;
            
            if (defaultAccountObj && acc.account === defaultAccountObj.account) {
            initialTriggerText = innerContentHTML;
            }
            
            accountOptionsHTML += `
            <div class="custom-option-item" data-value="${acc.account}" onclick="handleCustomSelect(this)">
                ${innerContentHTML}
            </div>
            `;
        });
        }
        if (isTransfer) {
            if (!window.swapState) {
                window.swapState = {
                    fromAccount: defaultAccountObj ? defaultAccountObj.account : "",
                    fromIcon: defaultAccountObj ? (defaultAccountObj.icon || A("fallback-icon")) : A("fallback-icon"),
                    fromBalance: defaultAccountObj ? Math.round(defaultAccountObj.amount) : 0,
                    toAccount: fallbackDestinationObj ? fallbackDestinationObj.account : "",
                    toIcon: fallbackDestinationObj ? (fallbackDestinationObj.icon || A("fallback-icon")) : A("fallback-icon")
                };
            }
        }
        title.innerHTML = `
        <span class="material-icons-round" style="color: ${iconColor}; font-size: 24px;">${iconName}</span>
        <span style="color: rgb(var(--k-248-249-250)); font-weight: 600;">${isTransfer ? 'Transfer Accounts' : type + ' Account'}</span>
        `;
        if (isTransfer) {
        let tpBankData = usableAccounts.find(acc => 
            acc.account && acc.account.toLowerCase().includes("tpbank")
        );
        let initialSrcAcc = tpBankData || defaultAccountObj || usableAccounts[0];       
        let initialDstAcc = usableAccounts.find(acc => acc.account !== initialSrcAcc.account) || usableAccounts[0];

        window.swapState = {
            fromAccount: initialSrcAcc ? initialSrcAcc.account : "TPBank***000",
            fromIcon: initialSrcAcc ? (initialSrcAcc.icon || A("fallback-icon")) : A("fallback-icon"),
            fromBalance: initialSrcAcc ? Math.round(initialSrcAcc.amount) : 0,
            toAccount: initialDstAcc ? initialDstAcc.account : "Select Account",
            toIcon: initialDstAcc ? (initialDstAcc.icon || A("fallback-icon")) : A("fallback-icon"),
            // FIX: Capture the destination account balance so it's ready on first load
            toBalance: initialDstAcc ? Math.round(initialDstAcc.amount) : 0
        };
        }
        if (isTransfer) {
        let fromOptionsHTML = '';
        let toOptionsHTML = '';

        usableAccounts.forEach(acc => {
        const balanceFormatted ='₫'+Math.round(acc.amount).toLocaleString('vi-VN');
        const iconUrl = acc.icon || A("fallback-icon");
        const accIndex = accountsData.indexOf(acc);
        const displayName = acc.account.toUpperCase().startsWith('SAVING') ? 'SAVING' : acc.account;
        
        const optionRow = `
            <div class="custom-option-item" style="display:flex; align-items:center; gap:8px; padding:10px; cursor:pointer;" data-value="${acc.account}" data-index="${accIndex}">
            <img src="${iconUrl}" style="width:18px; height:18px; border-radius:4px; object-fit:cover;">
            <span>${displayName} (${balanceFormatted})</span>
            </div>
        `;
        fromOptionsHTML += optionRow;
        toOptionsHTML += optionRow;
        });

        const rawFromAccount = window.swapState?.fromAccount || 'TPBank***000';
        const rawToAccount = window.swapState?.toAccount || 'Select Account';
        const currentFromAccount = rawFromAccount.toUpperCase().startsWith('SAVING') ? 'SAVING' : rawFromAccount;
        const currentToAccount = rawToAccount.toUpperCase().startsWith('SAVING') ? 'SAVING' : rawToAccount;
        const fromBalanceValue = window.swapState?.fromBalance;
        const fromBalanceText = (fromBalanceValue !== undefined && fromBalanceValue !== null)? ` (₫${Math.round(fromBalanceValue).toLocaleString('vi-VN')})` : '';
        let toBalanceValue = window.swapState?.toBalance;
        if ((toBalanceValue === undefined || toBalanceValue === null) && window.swapState?.accounts) {
            const matchedAccount = window.swapState.accounts.find(acc => acc.accountName === currentToAccount || acc.id === currentToAccount);
            if (matchedAccount) {
            toBalanceValue = matchedAccount.balance;
            }
        }
        const toBalanceText = (currentToAccount !== 'Select Account' && toBalanceValue !== undefined && toBalanceValue !== null)
            ? ` (₫${Math.round(toBalanceValue).toLocaleString('vi-VN')})` 
            : '';

        body.innerHTML = `
            <div style="">
            <div style="display: flex; flex-direction: column; gap: 12px;">
                
                <!-- TOP CARD: STACKED ACCOUNT PICKERS (TOP-BOTTOM) -->
                <div style="background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 16px; padding: 14px; box-sizing: border-box; display: flex; flex-direction: column; gap: 12px; position: relative;">
                
                <!-- FROM SECTION (TOP) -->
                <div style="display: flex; flex-direction: column; width: 100%; gap: 6px;">         
                    <div class="premium-select-wrapper" style="position: relative; width: 100%;">
                    <div class="custom-select-trigger" id="transferFromTrigger" onclick="window.toggleTransferDropdown('from', event)" style="padding: 10px 12px; background: rgb(var(--k-34-37-45)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-size: 13px; font-weight: 500; display: flex; align-items: center; justify-content: space-between; width: 100%; box-sizing: border-box; cursor: pointer;">
                        <div style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
                        <img id="transferFromIcon" src="${window.swapState?.fromIcon || ''}" style="width: 18px; height: 18px; border-radius: 4px; object-fit: cover; flex-shrink: 0;">
                        <span id="fromAccountLabel" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                            ${currentFromAccount}${fromBalanceText}
                        </span>
                        </div>
                    </div>
                    <div class="custom-select-options" id="transferFromOptions" style="display:none; position:absolute; left:0; top:calc(100% + 4px); background:rgb(var(--k-30-34-43)); border:0px solid rgb(var(--k-45-49-60)); border-radius:12px; width:100%; max-height:200px; overflow-y:auto; z-index:100; box-shadow:0 8px 24px rgba(0,0,0,0.5);">
                        ${fromOptionsHTML}
                    </div>
                    </div>
                </div>

                <!-- MIDDLE LAYER: DIRECTIONAL GLYPH DIVIDER -->
                <div style="display: flex; align-items: center; justify-content: center; width: 100%; position: relative; margin: -4px 0;">
                    <div style="position: absolute; left: 0; right: 0; top: 50%; height: 1px; background: rgb(var(--k-45-49-60)); z-index: 1;"></div>
                    <button type="button" onclick="window.flipTransferDirection()" style="background: rgb(var(--k-34-37-45)); border: 0px solid rgb(var(--k-45-49-60)); color: rgb(var(--k-248-249-250)); width: 30px; height: 30px; min-width: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; position: relative; z-index: 2; box-shadow: 0 2px 8px rgba(0,0,0,0.4);">
                    <span class="material-icons-round" style="font-size: 16px;">swap_vert</span>
                    </button>
                </div>

                <!-- TO SECTION (BOTTOM) -->
                <div style="display: flex; flex-direction: column; width: 100%; gap: 6px;">
                    <div class="premium-select-wrapper" style="position: relative; width: 100%;">
                    <div class="custom-select-trigger" id="transferToTrigger" onclick="window.toggleTransferDropdown('to', event)" style="padding: 10px 12px; background: rgb(var(--k-34-37-45)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-size: 13px; font-weight: 500; display: flex; align-items: center; justify-content: space-between; width: 100%; box-sizing: border-box; cursor: pointer;">
                        <div style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
                        <img id="transferToIcon" src="${window.swapState?.toIcon || ''}" style="width: 18px; height: 18px; border-radius: 4px; object-fit: cover; flex-shrink: 0;">
                        <span id="toAccountLabel" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                            ${currentToAccount}${toBalanceText}
                        </span>
                        </div>
                    </div>
                    <div class="custom-select-options" id="transferToOptions" style="display:none; position:absolute; left:0; top:calc(100% + 4px); background:rgb(var(--k-30-34-43)); border:0px solid rgb(var(--k-45-49-60)); border-radius:12px; width:100%; max-height:200px; overflow-y:auto; z-index:100; box-shadow:0 8px 24px rgba(0,0,0,0.5);">
                        ${toOptionsHTML}
                    </div>
                    </div>
                </div>
                
                </div>

                <!-- BOTTOM CARD: VALUE TRACKING NUMERIC ELEMENT -->
                <div style="background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 16px; padding: 14px; box-sizing: border-box;">

                <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
                                    <div style="color: #6c757d; font-size: 11px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 4px;">Amount (VND)</div>
                    <span onclick="window.applyMaxBalance()" style="color: #8a3ffc; font-size: 11px; font-weight: 600; cursor: pointer; background: rgba(138, 63, 252, 0.1); padding: 2px 6px; border-radius: 4px; user-select: none;">MAX</span>
                    </div>
                <div style="position: relative; display: flex; align-items: center;">
                    <input type="text" 
                        id="transactionAmount" inputmode="numeric"
                        placeholder="0" 
                        oninput="window.handleTransferAmountInput(this)"
                        style="width: 100%; padding: 4px 32px 4px 0; background: transparent; border: none; color: rgb(var(--k-248-249-250)); font-family:DM Sans!important;font-size: 28px; font-weight: 500; outline: none; box-sizing: border-box;" />
                    <span class="material-icons-round" 
                        id="clearAmountBtn"
                        onclick="window.clearAmountField()"
                        style="display: none; position: absolute; right: 0; top: 50%; transform: translateY(-50%); color: #6c757d; font-size: 20px; cursor: pointer; user-select: none;">
                    cancel
                    </span>
                </div>
                </div>

            </div>
            <div class="quick-amt-group" id="dynamicChipsContainer" style="font-family:DM Sans!important;display: flex; gap: 6px; flex-wrap: wrap; margin-top: 12px; justify-content: flex-start;"></div>
            </div>
        `;
        } else {
            // Fallback layout style for Deposit/Withdraw remains standard
            body.innerHTML = `
            <div class="modal-field-group" style="margin-bottom: 16px;">
                <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;">Select Account:</label>
                <div class="premium-select-wrapper">
                <div class="custom-select-trigger" id="customSelectTrigger" onclick="toggleCustomDropdown(event)" style="font-weight:600;border:none;">
                    ${initialTriggerText}
                </div>
                <input type="hidden" id="targetAccount" value="${hiddenInputValue}" />
                <div class="custom-select-options" id="customSelectOptions">
                    ${accountOptionsHTML}
                </div>
                </div>
            </div>

            <div class="modal-field-group" style="margin-bottom: 16px;">
                <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;">Enter Amount (VND):</label>
                <div style="position: relative; width: 100%;">
                <input type="text" 
                        id="transactionAmount" inputmode="numeric"
                        placeholder="0" 
                        oninput="handleAmountInput(this)"
                        style="width: 100%; padding: 14px 44px 14px 16px; background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-family:DM Sans; font-size: 28px; box-sizing: border-box; outline: none;" />
                <span class="material-icons-round" 
                        id="clearAmountBtn"
                        onclick="clearAmountField()"
                        style="display: none; position: absolute; right: 14px; top: 50%; transform: translateY(-50%); color: #6c757d; font-size: 20px; cursor: pointer; transition: color 0.2s; user-select: none;"
                        onmouseover="this.style.color='#f8f9fa'" 
                        onmouseout="this.style.color='#6c757d'">
                    cancel
                </span>
                </div>
                <div class="quick-amt-group" id="dynamicChipsContainer" style="font-family:DM Sans!important;margin-top: 12px;"></div>
            </div>

            <div class="modal-field-group" style="margin-bottom: 16px;">
                <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;">${isDeposit ? 'Income Type/Detail Note:' : 'Detail Note:'}</label>
                <input type="text" 
                    id="transactionDetail" placeholder="Comp/Expense"
                    style="width: 100%; padding: 14px 16px; background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-family:Lexend;font-size: 14px; font-weight:300!important;box-sizing: border-box; outline: none;" />
            </div>
            `;
        }

        body.innerHTML += `
        <div id="modalErrorMessage" style="display: none; padding: 12px; margin-bottom: 16px; background: rgba(220, 53, 69, 0.1); border: 0px solid #dc3545; color: #ea868f; border-radius: 8px; font-size: 13px; font-weight: 500;"></div>
        <div id="modalSuccessMessage" style="display: none; padding: 14px; margin-bottom: 16px; background: rgba(40, 167, 69, 0.15); border: 0px solid #28a745; color: #75b798; border-radius: 12px; font-size: 14px; font-weight: 500; text-align: center; align-items: center; justify-content: center; gap: 8px;">
            <span class="material-icons-round" style="color: #28a745; font-size: 18px;">check_circle</span>
            <span id="successText">Transaction successfully processed!</span>
        </div>

        <div style="display: flex; gap: 12px;margin-top: 16px; ">
            <button onclick="closeModal()" id="modalCancelBtn" style="flex: 1; font-family:Lexend!important; font-size:14px!important; padding: 13px; background: rgb(var(--k-30-34-43)); border: 0px solid rgb(var(--k-45-49-60)); color: rgb(var(--k-203-213-225)); border-radius: 12px; font-weight: 600; cursor: pointer;">Cancel</button>
            <button onclick="processTransaction('${type}')" class="btn-submit-tx" style="flex: 2; font-family:Lexend!important; font-size:13px!important;padding: 14px; background: rgb(var(--k-45-55-72)); border: none; color: rgb(var(--k-255-255-255)); border-radius: 12px; font-weight: 600; cursor: pointer;">Confirm Transaction</button>
        </div>
        `;

        backdrop.classList.add('active');
        backdrop.style.pointerEvents = 'auto';
        window.generateDynamicChips("");
        if (isTransfer) {window.initTransferDropdownListeners();}
        setTimeout(function() {const amountInput = document.getElementById('transactionAmount');if (amountInput) amountInput.focus();}, 50);
    }

    function handleAmountSuggestions(val){const container=document.getElementById("quickAmountContainer");container.innerHTML="";const numericBase=parseFloat(val);if(isNaN(numericBase)||numericBase<=0)return;[1e5,1e6,1e7].forEach(function(factor){const calculatedValue=numericBase*factor;if(calculatedValue<=5e9){const displayString=calculatedValue.toLocaleString("vi-VN")+" ₫",chipElement=document.createElement("div");chipElement.className="quick-amt-chip",chipElement.textContent=displayString,chipElement.onclick=function(){document.getElementById("transactionAmount").value=calculatedValue,container.innerHTML=""},container.appendChild(chipElement)}})}
    function handleCustomSelect(element){const selectedValue=element.getAttribute("data-value"),selectedInnerHtml=element.innerHTML;document.getElementById("targetAccount").value=selectedValue,document.getElementById("customSelectTrigger").innerHTML=selectedInnerHtml,document.getElementById("customSelectOptions").classList.remove("show")}
    function processTransaction(type){const accountSelect=document.getElementById("targetAccount"),amountInput=document.getElementById("transactionAmount"),detailInput=document.getElementById("transactionDetail"),errorDiv=(document.getElementById("incomeTypeSelect"),document.getElementById("modalErrorMessage")),submitBtn=(document.getElementById("modalSuccessMessage"),document.getElementById("successText"),document.querySelector(".btn-submit-tx")),cancelBtn=document.getElementById("modalCancelBtn"),rawAmountString=amountInput?amountInput.value.replace(/[\.,\s]/g,""):"0",amount=parseFloat(rawAmountString);let detailText=detailInput?detailInput.value.trim():"";const isTransfer="Transfer"===type;if(isNaN(amount)||amount<=0)return void(errorDiv?(errorDiv.textContent="Please enter a valid amount.",errorDiv.style.display="block"):alert("Please enter a valid amount."));if(isTransfer&&window.swapState){if(amount>(window.swapState.fromBalance||0))return void(errorDiv?(errorDiv.textContent="Insufficient balance in source account.",errorDiv.style.display="block"):alert("Insufficient balance in source account."));if("Select Account"===window.swapState.toAccount||!window.swapState.toAccount)return void(errorDiv?(errorDiv.textContent="Please select a valid destination account.",errorDiv.style.display="block"):alert("Please select a valid destination account."))}errorDiv&&(errorDiv.textContent="",errorDiv.style.display="none");let payload={};if(isTransfer&&window.swapState){const fromAccountName=window.swapState.fromAccount||"",savingDetail=fromAccountName.toUpperCase().startsWith("SAVING")?fromAccountName:"";payload={action:"wallet_transfer",fromAccount:window.swapState.fromAccount,toAccount:window.swapState.toAccount,amount,detail:savingDetail||detailText||`Transfer from ${window.swapState.fromAccount} to ${window.swapState.toAccount}`}}else{const selectedAccountName=accountSelect?accountSelect.value:"SAVING",actionPayloadName="Deposit"===type?"wallet_deposit":"wallet_withdraw";if("Deposit"===type){let incomeType="Deposit",cleanDetail=detailText.trim();if(""!==cleanDetail){const lowerText=cleanDetail.toLowerCase();if(incomeType=lowerText.includes("forex")?"Forex PNL":lowerText.includes("crypto")?"Crypto PNL":lowerText.includes("comp")?"Comp.":lowerText.includes("interest")?"Interest":lowerText.includes("others")||lowerText.includes("other")?"Others":"Income",cleanDetail.includes("/")){const parts=cleanDetail.split("/");cleanDetail=parts[1].trim()}else{const checkRaw=cleanDetail.toLowerCase().replace(".","");["comp","forex","crypto","interest","others","other"].includes(checkRaw)&&(cleanDetail="")}}payload={action:actionPayloadName,account:selectedAccountName,amount,incomeType,detail:cleanDetail}}else payload={action:actionPayloadName,account:selectedAccountName,amount,detail:detailText}}isTransfer&&window.swapState&&(window.swapState.fromBalance-=amount,void 0!==window.swapState.toBalance&&(window.swapState.toBalance+=amount)),"function"==typeof caLoadAccounts&&caLoadAccounts(),"function"==typeof triggerPaperFirework&&triggerPaperFirework(null),"function"==typeof closeModal&&closeModal(),submitBtn&&(submitBtn.disabled=!1,submitBtn.style.opacity="1",submitBtn.textContent=isTransfer?"Confirm Transfer":"Confirm Transaction"),cancelBtn&&(cancelBtn.disabled=!1,cancelBtn.style.opacity="1"),fetch(EXPENSE_APPS_SCRIPT_URL,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(payload)}).catch(function(err){console.error("Background transaction sync error:",err)})}
    function fetchVnIndexData(isUserRefresh){var now=new Date,vnTime=new Date(now.toLocaleString("en-US",{timeZone:"Asia/Ho_Chi_Minh"})),day=vnTime.getDay(),totalMins=60*vnTime.getHours()+vnTime.getMinutes();if(day>=1&&day<=5&&totalMins>=555&&totalMins<=900){var reloadBtn=document.getElementById("vnindex-reload-btn");reloadBtn&&reloadBtn.classList.add("spinning"),fetch(EXPENSE_APPS_SCRIPT_URL+"?action=vnindex&t="+Date.now(),{cache:"no-store"}).then(function(response){if(!response.ok)throw new Error("HTTP "+response.status);return response.json()}).then(function(result){if("success"!==result.status)throw new Error(result.message||"Failed");var vnindexVal=Number(result.data.close)||0,changeVal=Number(result.data.change)||0,pctChangeVal=Number(result.data.pctChange)||0,isPositive=changeVal>0,isZero=0===changeVal;document.getElementById("vnindex-bal").textContent=vnindexVal.toLocaleString("en-US");var changeSign=isZero?"":isPositive?"+":"",valEl=document.getElementById("vnindex-val");valEl.textContent=changeSign+changeVal.toLocaleString("en-US"),valEl.className=isZero||isPositive?"text-teal":"text-pink";var badgeEl=document.getElementById("vnindex-badge"),pctSign=isZero?"":isPositive?"+":"";badgeEl.textContent=pctSign+pctChangeVal.toFixed(2)+"%",badgeEl.className="badge-pill "+(isZero||isPositive?"badge-teal":"badge-pink")}).catch(function(err){console.warn("VNINDEX realtime failed, falling back to CSV:",err.message),fetchVnIndexData2()}).finally(function(){reloadBtn&&reloadBtn.classList.remove("spinning")})}else fetchVnIndexData2()}
    document.addEventListener("DOMContentLoaded", function(){ fetchVnIndexData(true); });
    function fetchVnIndexData2(){var csvUrl="sheet://csv?output=csv&gid=523826078&t="+Date.now();fetch(csvUrl,{cache:"no-store"}).then(function(response){if(!response.ok)throw new Error("HTTP "+response.status);return response.text()}).then(function(text){var targetLine=text.split(/\r?\n/)[12];if(targetLine){var cols=parseCsvRow(targetLine),vnindexRaw=cols[10]||"",changeRaw=cols[11]||"",pctChangeRaw=cols[12]||"",vnindexVal=cleanNum(vnindexRaw),changeVal=cleanNum(changeRaw),pctChangeVal=cleanNum(pctChangeRaw),isPositive=changeVal>0,isZero=0===changeVal;document.getElementById("vnindex-bal").textContent=vnindexVal.toLocaleString("en-US");var changeSign=isZero?"":isPositive?"+":"",valEl=document.getElementById("vnindex-val");valEl.textContent=changeSign+changeVal.toLocaleString("en-US"),valEl.className=isZero||isPositive?"text-teal":"text-pink";var badgeEl=document.getElementById("vnindex-badge"),pctSign=isZero?"":isPositive?"+":"";badgeEl.textContent=pctSign+pctChangeVal.toFixed(2)+"%",badgeEl.className="badge-pill "+(isZero||isPositive?"badge-teal":"badge-pink")}function cleanNum(val){if(!val)return 0;var c=val.toString().replace(/[\$,%\s]/g,"");c.startsWith("(")&&c.endsWith(")")&&(c="-"+c.slice(1,-1));var n=parseFloat(c);return isNaN(n)?0:n}}).catch(function(err){console.error("VNINDEX fetch error:",err)})}
    function updateMarketStatusDot(){const now=new Date,utc=now.getTime()+6e4*now.getTimezoneOffset(),vnTime=new Date(utc+252e5),day=vnTime.getDay(),currentTimeMinutes=60*vnTime.getHours()+vnTime.getMinutes(),isMarketHours=day>=1&&day<=5&&currentTimeMinutes>=540&&currentTimeMinutes<=900,dot=document.getElementById("market-live-dot");dot&&(isMarketHours?(dot.style.backgroundColor="#2dd4bf",dot.style.boxShadow="0 0 6px #2dd4bf",dot.title="Market is Open"):(dot.style.backgroundColor="#64748b",dot.style.boxShadow="none",dot.title="Market is Closed"))}
    function parseCsvRow(rowStr){for(var cols=[],current="",inQuotes=!1,i=0;i<rowStr.length;i++){var char=rowStr[i];'"'===char||"'"===char?inQuotes=!inQuotes:","!==char||inQuotes?current+=char:(cols.push(current),current="")}return cols.push(current),cols}function cleanNum(val){if(!val)return 0;var cleaned=String(val).replace(/[^0-9.-]/g,"");return parseFloat(cleaned)||0}
    function switchWatchlistView(mode) {
            const heatmapBtn = document.getElementById('btn-watchlist-heatmap');
            const worldBtn = document.getElementById('btn-watchlist-world');
            const tableBtn = document.getElementById('btn-watchlist-table');

            const heatmapView = document.getElementById('watchlist-view-heatmap-mode');
            const worldView = document.getElementById('watchlist-view-world-mode');
            const tableView = document.getElementById('watchlist-view-table-mode');

            const activeBtn = mode === 'heatmap' ? heatmapBtn : mode === 'world' ? worldBtn : tableBtn;
            [heatmapBtn, worldBtn, tableBtn].forEach(btn => {
                if (!btn) return;
                const isActive = btn === activeBtn;
                btn.style.background = isActive ? '#374151' : 'transparent';
                btn.style.color = isActive ? '#fff' : '#94a3b8';
            });

            if (heatmapView) heatmapView.style.display = mode === 'heatmap' ? 'grid' : 'none';
            if (worldView) worldView.style.display = mode === 'world' ? 'block' : 'none';
            if (tableView) tableView.style.display = mode === 'table' ? 'block' : 'none';
        }

        function fetchWatchlistData() {
    var csvUrl = "sheet://csv?output=csv&gid=523826078&t=" + Date.now(),
        container = document.getElementById("watchlist-items-container"),
        heatmapContainer = document.getElementById("watchlist-view-heatmap-mode");

    if (heatmapContainer) {
        heatmapContainer.style.gridTemplateColumns = "repeat(6, 1fr)";
        heatmapContainer.style.gridAutoRows = "42px";
        heatmapContainer.style.gridAutoFlow = "dense";
        heatmapContainer.style.gap = "3px";
        heatmapContainer.style.padding = "3px";
        heatmapContainer.style.borderRadius = "14px";
    }

    var skeletonHeatmapHtml = '';
    skeletonHeatmapHtml += '<div class="skeleton-card" style="grid-column: span 3; grid-row: span 2; height: 100%; min-height: 84px; border-radius: 6px; opacity: 0.7;"></div>';
    for (var s = 0; s < 2; s++) {
        skeletonHeatmapHtml += '<div class="skeleton-card" style="grid-column: span 3; grid-row: span 1; height: 100%; min-height: 42px; border-radius: 6px; opacity: 0.7;"></div>';
    }

    var skeletonTableHtml = '';
    for (var t = 0; t < 3; t++) {
        skeletonTableHtml += '<div class="skeleton-card" style="height: 50px; width: 100%; margin-bottom: 8px; border-radius: 6px;"></div>';
    }

    if (container) container.innerHTML = skeletonTableHtml;
    if (heatmapContainer) heatmapContainer.innerHTML = skeletonHeatmapHtml;

    var now = new Date(), day = now.getDay(), currentTimeVal = 100 * now.getHours() + now.getMinutes(),
        isMarketOpen = day >= 1 && day <= 5 && currentTimeVal >= 900 && currentTimeVal <= 1500,
        liveIndicatorHtml = `<span class="${isMarketOpen ? "tv-live-dot active" : "tv-live-dot closed"}" title="${isMarketOpen ? "Market Live" : "Market Closed"}"></span>`;

    function getHeatCellStyle(item) {
    var t = Math.min(1, Math.max(0.2, item.absPct / 6));

    // 1. Tham chiếu / đứng giá -> Vàng
    if (item.isZero) {
        return "background: linear-gradient(135deg, #facc15, #eab308); border: 1px solid rgba(254, 240, 138, 0.45); color: #111827;";
    }

    // 2. Giảm sâu >= 6.5% -> Xanh dương sáng (giống ô sàn/giảm mạnh trên heatmap)
    if (!item.isPositive && item.absPct >= 6.5) {
        return "background: linear-gradient(135deg, #60a5fa, #3b82f6); border: 1px solid rgba(191, 219, 254, 0.45); color: #ffffff;";
    }

    // 3. Tăng mạnh >= 6.8% -> Tím
    if (item.isPositive && item.absPct >= 6.8) {
        return "background: linear-gradient(135deg, #a855f7, #7e22ce); border: 1px solid rgba(233, 213, 255, 0.45); color: #ffffff;";
    }

    // 4. Giảm thường -> Đỏ đậm/nhạt theo biên độ %
    if (!item.isPositive) {
        var r = Math.round(224 - t * 84);
        var g = Math.round(74 - t * 46);
        var b = Math.round(74 - t * 40);
        var borderAlpha = (0.28 + t * 0.32).toFixed(2);
        return `background: rgb(${r}, ${g}, ${b}); border: 1px solid rgba(254, 202, 202, ${borderAlpha}); color: #ffffff;`;
    }

    // 5. Tăng thường -> Teal (#089981) đậm/nhạt theo biên độ %
    var gr = Math.round(20 - t * 12);     // 18 -> 8 (#08)
    var gg = Math.round(184 - t * 31);    // 178 -> 153 (#99)
    var gb = Math.round(166 - t * 37);    // 159 -> 129 (#81)
    var gBorderAlpha = (0.28 + t * 0.32).toFixed(2);
    return `background: rgb(${gr}, ${gg}, ${gb}); border: 1px solid rgba(153, 246, 228, ${gBorderAlpha}); color: #ffffff;`;
}

    fetch(csvUrl, { cache: "no-store" }).then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.text();
    }).then(function (text) {
        var lines = text.split(/\r?\n/), items = [], vnindexItem = null;

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (line) {
                var cols = parseCsvRow(line),
                    symbol = (cols[15] || "").replace(/["']/g, "").trim(),
                    priceRaw = (cols[16] || "").replace(/["']/g, "").trim(),
                    changeRaw = (cols[17] || "").replace(/["']/g, "").trim(),
                    pctRaw = (cols[18] || "").replace(/["']/g, "").trim(),
                    desc = (cols[19] || "").replace(/["']/g, "").trim(),
                    iconUrl = (cols[20] || "").replace(/["']/g, "").trim();

                if (symbol && priceRaw) {
                    var rawPriceNum = cleanNum(priceRaw),
                        rawChangeNum = cleanNum(changeRaw),
                        pctVal = cleanNum(pctRaw),
                        changeVal = rawChangeNum;

                    var parsedObj = {
                        symbol: symbol,
                        price: (1e3 * rawPriceNum).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 1 }),
                        change: Math.abs(changeVal).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                        pctVal: pctVal,
                        absPct: Math.abs(pctVal),
                        isPositive: changeVal > 0,
                        isZero: 0 === changeVal,
                        desc: desc,
                        iconUrl: iconUrl
                    };

                    if (symbol === "VNINDEX") {
                        vnindexItem = parsedObj;
                    } else {
                        items.push(parsedObj);
                    }
                }
            }
        }

        if (vnindexItem) {
    var badgeEl = document.getElementById("vnindex-header-badge");
    var iconEl = document.getElementById("vnindex-icon");
    var priceEl = document.getElementById("vnindex-price");
    var changeEl = document.getElementById("vnindex-change");
    var pctSpan = document.getElementById("vnindex-pct");

    if (badgeEl && iconEl && priceEl && pctSpan) {
        var changeSign = vnindexItem.isZero ? "" : vnindexItem.isPositive ? "+" : "-";
        var colorClass = vnindexItem.isZero || vnindexItem.isPositive ? "text-teal" : "text-pink";

        iconEl.src = vnindexItem.iconUrl;
        priceEl.textContent = vnindexItem.price;

        if (changeEl) {
            changeEl.textContent = `${changeSign}${vnindexItem.change}`;
            changeEl.className = colorClass;
        }

        pctSpan.textContent = `${changeSign}${vnindexItem.absPct.toFixed(2)}%`;
        pctSpan.className = colorClass;
        badgeEl.style.display = "flex";
    }
}

        items.sort(function (a, b) {
            return b.absPct - a.absPct;
        });

        var listHtml = "", heatmapHtml = "";

        items.forEach(function (item, index) {
            var colorClass = item.isZero || item.isPositive ? "text-teal" : "text-pink";
            var changeSign = item.isZero ? "" : item.isPositive ? "+" : "-";
            var cellStyle = getHeatCellStyle(item);

            // Giới hạn span gọn để không đội chiều cao khi có nhiều mã % lớn
            var gridSpan = "", iconSize = "14px", symSize = "10px", priceSize = "9px", pctSize = "10px";

            if (index === 0 && item.absPct >= 2.0) {
                gridSpan = "grid-column: span 3; grid-row: span 2;";
                iconSize = "22px"; symSize = "14px"; priceSize = "11px"; pctSize = "14px";
            } else if (item.absPct >= 3.0 && index < 4) {
                gridSpan = "grid-column: span 2; grid-row: span 2;";
                iconSize = "18px"; symSize = "12px"; priceSize = "10px"; pctSize = "12px";
            } else if (item.absPct >= 1.2) {
                gridSpan = "grid-column: span 2; grid-row: span 1;";
                iconSize = "16px"; symSize = "11px"; priceSize = "9.5px"; pctSize = "11px";
            } else {
                gridSpan = index % 3 === 0 ? "grid-column: span 2; grid-row: span 1;" : "grid-column: span 1; grid-row: span 1;";
                iconSize = "14px"; symSize = "10px"; priceSize = "9px"; pctSize = "10px";
            }

            listHtml += `
                <div class="tv-item-row">
                  <div class="tv-item-left">
                    <img class="tv-item-icon" src="${item.iconUrl}" onerror="this.src='https://via.placeholder.com/32'" />
                    <div class="tv-item-symbol-wrap">
                      <div class="tv-symbol-title">
                        ${item.symbol}
                        ${liveIndicatorHtml}
                      </div>
                      <div class="tv-symbol-desc" title="${item.desc}">${item.desc}</div>
                    </div>
                  </div>
                  <div class="tv-item-right">
                    <div class="tv-item-price">${item.price}</div>
                    <div class="tv-item-changes ${colorClass}">
                      <span class="${colorClass}">${changeSign}${item.change}</span>
                      <span class="${colorClass}">${changeSign}${item.absPct.toFixed(2)}%</span>
                    </div>
                  </div>
                </div>
            `;

            heatmapHtml += `
                <div style="${gridSpan} ${cellStyle} padding: 5px 7px; display: flex; flex-direction: column; justify-content: space-between; box-sizing: border-box; cursor: pointer; border-radius: 6px; overflow: hidden; transition: filter 0.15s;" onmouseover="this.style.filter='brightness(1.08)'" onmouseout="this.style.filter='brightness(1)'" title="${item.symbol} - ${item.desc}">
                    <div style="display: flex; align-items: center; gap: 4px; overflow: hidden;">
                        <img src="${item.iconUrl}" style="width: ${iconSize}; height: ${iconSize}; object-fit: contain; border-radius: 50%; background: rgba(var(--k-255-255-255),0.92); padding: 1px; flex-shrink: 0;" onerror="this.src='https://via.placeholder.com/14'" />
                        <span style="font-weight: 800; color: rgb(var(--k-255-255-255)); font-size: ${symSize}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${item.symbol}</span>
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 0px; align-items: flex-end; text-align: right; white-space: nowrap;">
                        <span style="font-size: ${priceSize}; font-weight: 600; color: rgba(var(--k-255-255-255),0.88); line-height: 1.05;">${item.price}</span>
                        <span style="font-size: ${pctSize}; font-weight: 800; color: rgb(var(--k-255-255-255)); line-height: 1.15;">${changeSign}${item.absPct.toFixed(2)}%</span>
                    </div>
                </div>
            `;
        });

        if (container) container.innerHTML = listHtml || '<div style="text-align:center; color: #94a3b8; padding: 20px;">No watchlist items found.</div>';
        if (heatmapContainer) heatmapContainer.innerHTML = heatmapHtml || '<div style="text-align:center; color: #f43f5e; padding: 20px; grid-column: 1 / -1;">Failed to load heatmap.</div>';
    }).catch(function (err) {
        console.error("Watchlist fetch error:", err);
        if (container) container.innerHTML = '<div style="text-align:center; color: #f43f5e; padding: 20px;">Failed to load watchlist.</div>';
        if (heatmapContainer) heatmapContainer.innerHTML = '<div style="text-align:center; color: #f43f5e; padding: 20px; grid-column: 1 / -1;">Failed to load heatmap.</div>';
    });
}


    document.addEventListener("DOMContentLoaded", fetchWatchlistData);
    
    var navSelectedCatIdx = null;function navUpdateHighlight(){var svg=document.getElementById("nav-donut-svg"),statList=document.getElementById("nav-stat-list");svg&&statList&&(svg.querySelectorAll("path[data-seg]").forEach(function(p){var idx=parseInt(p.getAttribute("data-seg"));p.style.opacity=null===navSelectedCatIdx||navSelectedCatIdx===idx?"1":"0.2"}),statList.querySelectorAll(".nav-stat-item").forEach(function(el){var idx=parseInt(el.getAttribute("data-seg"));el.style.opacity=null===navSelectedCatIdx||navSelectedCatIdx===idx?"1":"0.35"}))}
    function cleanNum(val){if(!val)return 0;let c=val.toString().replace(/[\$,%\s]/g,"");c.startsWith("(")&&c.endsWith(")")&&(c="-"+c.slice(1,-1));const n=parseFloat(c);return isNaN(n)?0:n}function formatShortNumber(val){if(null==val||isNaN(val))return"-";if(0===val)return"0";const absNum=Math.abs(val),sign=val<0?"-":"",decimals=window.innerWidth>480?3:3;let formatted="";return formatted=absNum>=1e9?(absNum/1e9).toFixed(decimals)+"B":absNum>=1e6?(absNum/1e6).toFixed(decimals)+"M":absNum>=1e3?(absNum/1e3).toFixed(decimals)+"K":absNum.toLocaleString(void 0,{minimumFractionDigits:0,maximumFractionDigits:decimals}),`${sign}${formatted}`}function formatStockPrice(price){if(!price||isNaN(price))return"0.0";let formatted=(price>1e3?price/1e3:price).toFixed(2);return(formatted.endsWith("0")&&!formatted.endsWith(".00")||formatted.endsWith(".00"))&&(formatted=formatted.slice(0,-1)),formatted}function formatCryptoPrice(price){return!price||isNaN(price)?"0.000":price.toLocaleString(void 0,{minimumFractionDigits:0,maximumFractionDigits:0})}function formatPnlValue(num){if(0===num||null==num)return"-";return(num>0?"+":"")+formatShortNumber(num)}function formatPnlPct(pctVal){if(0===pctVal||null==pctVal||isNaN(pctVal))return"-";return`${pctVal>0?"+":""}${pctVal.toFixed(2)}%`}function parseDate(dateStr){if(!dateStr)return null;if(dateStr.includes("-")){const parts=dateStr.split("-");return new Date(parseInt(parts[0],10),parseInt(parts[1],10)-1,parseInt(parts[2],10))}if(dateStr.includes("/")){const parts=dateStr.split("/");return new Date(parseInt(parts[2],10),parseInt(parts[1],10)-1,parseInt(parts[0],10))}return new Date(dateStr)}function formatNoYearDate(dateObj){if(!dateObj)return"-";return`${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][dateObj.getMonth()]} ${String(dateObj.getDate()).padStart(2,"0")}`}
    function formatDateRangeTwoLinesNoYear(startDateStr,exitDateStr,isSaving=!1,volumeMonths=0){const sDate=parseDate(startDateStr);let eDate=null;isSaving&&volumeMonths>0&&sDate?(eDate=new Date(sDate),eDate.setMonth(eDate.getMonth()+parseInt(volumeMonths,10))):exitDateStr&&""!==exitDateStr.trim()&&(eDate=parseDate(exitDateStr));return`<div class="val-primary">${sDate?formatNoYearDate(sDate):"-"}</div><div class="val-secondary">${eDate?formatNoYearDate(eDate):"Present"}</div>`}
    function cleanNoteText(noteStr,statusStr){if(!noteStr||""===noteStr.trim())return statusStr||"";let cleaned=noteStr.replace(/MAIN\b/gi,"").replace(/LOG\b/gi,"").replace(/\bC\d+\b/gi,"").replace(/[\+\-]/g,"").trim();return""===cleaned?statusStr:cleaned}function getShortLogKeyword(text){if(!text)return"Log";const lower=text.toLowerCase();return lower.includes("dca")?"DCA":lower.includes("buy")?"Buy":lower.includes("sell")?"Sell":lower.includes("close")?"Close":lower.includes("deposit")||lower.includes("saving")?"Deposit":text.split(" ")[0].slice(0,5)}function parseCSVLine(line){for(var values=[],currentVal="",inQuotes=!1,i=0;i<line.length;i++){var char=line.charAt(i);'"'===char&&'"'===line.charAt(i+1)?(currentVal+='"',i++):'"'===char?inQuotes=!inQuotes:","!==char||inQuotes?currentVal+=char:(values.push(currentVal.trim()),currentVal="")}return values.push(currentVal.trim()),values}
    function fetchOrderSheetCSV(){const addOrderBtn=document.getElementById("add-order");addOrderBtn&&(addOrderBtn.classList.add("loading"),addOrderBtn.innerHTML='<span class="btn-spinner"></span>'),fetch("sheet://csv?output=csv&gid=488369714",{cache:"no-store"}).then(res=>{if(!res.ok)throw new Error("HTTP "+res.status);return res.text()}).then(csvText=>{processAndRenderData(csvText);if(typeof fetchForexNavBalance==="function")fetchForexNavBalance();addOrderBtn&&(addOrderBtn.classList.remove("loading"),addOrderBtn.classList.add("success-confirm")),setTimeout(function(){addOrderBtn&&(addOrderBtn.classList.remove("success-confirm"),addOrderBtn.innerHTML="+")},500)}).catch(err=>{console.error("Widget load error:",err);var msgEl=document.getElementById("det-msg");msgEl&&(msgEl.style.display="block",msgEl.textContent="CSV Fetch Error: "+err.message),addOrderBtn&&(addOrderBtn.classList.remove("loading","success-confirm"),addOrderBtn.innerHTML="+")})}
    var portfolioFilters = {
        asset: "all",
        dateFrom: null,
        dateTo: null,
        dateSort: "newest",
        pnl: "all"
    };  

    function switchPortfolioView(mode) {
        var views = { chart: document.getElementById('portfolio-view-chart-mode'), table: document.getElementById('portfolio-view-table-mode'), perf: document.getElementById('portfolio-view-perf-mode') };
        var btns = { chart: document.getElementById('btn-mode-chart'), table: document.getElementById('btn-mode-table'), perf: document.getElementById('btn-mode-perf') };
        if (!views[mode]) mode = 'chart';
        Object.keys(views).forEach(function (k) {
            if (!views[k]) return;
            views[k].style.display = k === mode ? (k === 'chart' ? 'grid' : 'block') : 'none';
            if (btns[k]) { btns[k].style.background = k === mode ? '#374151' : 'transparent'; btns[k].style.color = k === mode ? '#fff' : '#94a3b8'; }
        });
        if (mode === 'perf') {
            renderPortfolioPerf();
            var bar = btns.perf && btns.perf.parentElement;
            bar && setTimeout(function () { bar.style.scrollMarginTop = '52px'; bar.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60);
        }
    }

    /* ===== Portfolio performance analysis ===== */
    function renderPortfolioPerf() {
        var host = document.getElementById('portfolio-view-perf-mode');
        if (!host) return;
        var groups = window.currentPortfolioGroups || [];
        function dmy(v) { if (!v) return null; var p = String(v).split('/'); var d = p.length === 3 ? new Date(+p[2], +p[1] - 1, +p[0]) : new Date(v); return isNaN(d.getTime()) ? null : d; }
        var sg = function (v) { return v > 0 ? '+' : v < 0 ? '\u2212' : ''; };
        var sh = function (v) { return sg(v) + formatCleanShortNumber(Math.abs(v)) + '\u20ab'; };
        var col = function (v) { return v > 0 ? 'var(--teal-primary)' : v < 0 ? 'var(--pink-primary)' : 'var(--text-secondary)'; };
        var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
        var savEnd = function (r) { var st = dmy(r.entryDate), term = parseInt(r.volume, 10); if (st && term > 0) return new Date(st.getFullYear(), st.getMonth() + term, st.getDate()); return dmy(r.exitDate); };
        var typeIcon = function (t) { return (window.navFullCategoryIconMap && window.navFullCategoryIconMap[t]) || (typeof ACCOUNT_TYPE_ICONS !== 'undefined' && ACCOUNT_TYPE_ICONS[t]) || ''; };

        // Realized = closed trades. Open = PNL of ACTIVE symbols only (MAIN row).
        // Saving follows the Portfolio card: group PNL = MAIN record PNL; matured deposits count as realized.
        var trades = [], symInfo = {}, typeOpen = {}, typeSeen = {}, typeSavTotal = {};
        groups.forEach(function (g) {
            var ty = g.accountType || 'Other', low = ty.toLowerCase(), isSav = low === 'saving';
            var active = /on-?going/i.test(g.status || '');
            var main = (low === 'stock' || low === 'crypto' || low === 'forex' || isSav) && g.mainRecord ? g.mainRecord : null;
            var recs = g.records || [];
            var open = 0;
            if (isSav) {
                // Saving PNL is recognised as it accrues: use the Portfolio card value (MAIN row) as realized, nothing is "open"
                var gp = main ? main.actualPnl : recs.reduce(function (a, r) { return a + (r.actualPnl || 0); }, 0);
                var es = recs.map(function (r) { return dmy(r.entryDate); }).filter(Boolean), xs = recs.map(function (r) { return savEnd(r); }).filter(Boolean);
                var mxEnd = xs.length ? new Date(Math.max.apply(null, xs)) : null, nowD = new Date();
                if (gp) trades.push({ sym: g.symbol, type: ty, pnl: gp, cost: main ? main.costValue : recs.reduce(function (a, r) { return a + (r.costValue || 0); }, 0), entry: es.length ? new Date(Math.min.apply(null, es)) : (dmy(main && main.entryDate)), exit: mxEnd && mxEnd < nowD ? mxEnd : nowD, open: false, grp: true });
            } else {
                open = !active ? 0 : (main ? main.actualPnl : recs.filter(function (r) { return /on-?going/i.test(r.status || ''); }).reduce(function (a, r) { return a + (r.actualPnl || 0); }, 0) + (g.mainRecord ? g.mainRecord.actualPnl : 0));
            }
            typeSeen[ty] = true; typeOpen[ty] = (typeOpen[ty] || 0) + open;
            var si = symInfo[g.symbol] = symInfo[g.symbol] || { pnl: 0, icon: '', real: 0, n: 0 };
            si.pnl += open; si.icon = si.icon || g.iconUrl || typeIcon(ty);
            if (isSav) { var tg = trades.length && trades[trades.length - 1].grp && trades[trades.length - 1].sym === g.symbol ? trades[trades.length - 1] : null; if (tg) { si.pnl += tg.pnl; si.n++; } }
            else recs.forEach(function (r) {
                var isOpen = /on-?going/i.test(r.status || '');
                if (!isOpen) { si.pnl += r.actualPnl || 0; si.n++; }
                trades.push({ sym: g.symbol, type: ty, pnl: r.actualPnl || 0, cost: r.costValue || 0, entry: dmy(r.entryDate), exit: dmy(r.exitDate), open: isOpen });
            });
        });
        // Saving realized = the Saving PNL shown on the overview card (read straight from its text)
        (function () {
            var domVal = null;
            Array.prototype.forEach.call(document.querySelectorAll('#nav-stat-list .nav-stat-item'), function (it) {
                var lb = it.querySelector('.nav-stat-label'), pn = it.querySelector('.nav-stat-pnl');
                if (!lb || !pn || !/^\s*saving/i.test(lb.textContent)) return;
                var m = pn.textContent.replace(/\(.*$/, '').match(/([+\-\u2212])?\s*([\d.,]+)/);
                if (!m) return;
                var num = parseFloat(m[2].replace(/[.,]/g, '')); if (isNaN(num)) return;
                domVal = (m[1] === '-' || m[1] === '\u2212') ? -num : num;
            });
            if (domVal == null) return;
            var sv = trades.filter(function (t) { return t.type.toLowerCase() === 'saving' && !t.open; });
            var cur = sv.reduce(function (a, t) { return a + t.pnl; }, 0), diff = domVal - cur;
            if (!diff) return;
            var tg = sv.slice().sort(function (a, b) { return Math.abs(b.pnl) - Math.abs(a.pnl); })[0];
            if (!tg) { var gs = groups.filter(function (g) { return (g.accountType || '').toLowerCase() === 'saving'; })[0]; tg = { sym: gs ? gs.symbol : 'Saving', type: gs ? gs.accountType : 'Saving', pnl: 0, cost: 0, entry: null, exit: new Date(), open: false }; trades.push(tg); typeSeen[tg.type] = true; symInfo[tg.sym] = symInfo[tg.sym] || { pnl: 0, icon: (gs && gs.iconUrl) || typeIcon(tg.type), real: 0, n: 0 }; symInfo[tg.sym].n++; }
            tg.pnl += diff; if (symInfo[tg.sym]) symInfo[tg.sym].pnl += diff;
        })();
        Object.keys(symInfo).forEach(function (k) { if (!symInfo[k].n && !symInfo[k].pnl) { /* nothing */ } });
        if (!trades.length) { host.innerHTML = '<div class="pf-empty">No data yet</div>'; return; }

        var closed = trades.filter(function (t) { return !t.open; });
        var sum = function (a, f) { return a.reduce(function (x, t) { return x + f(t); }, 0); };

        // ---- realized PNL curve ----
        var todayD = new Date(); todayD = new Date(todayD.getFullYear(), todayD.getMonth(), todayD.getDate(), 23, 59);
        var ordered = closed.filter(function (t) { return t.exit || t.entry; }).map(function (t) { t.d = t.exit || t.entry; return t; }).filter(function (t) { return t.d <= todayD; }).sort(function (a, b) { return a.d - b.d; });
        var svg = '<div class="pf-empty">Not enough closed trades for a curve</div>', cum = 0, mdd = 0, ddA = 0, ddB = 0, ddPeak = 0;
        var curve = [];
        if (ordered.length >= 2) {
            var first = ordered[0];
            var t0 = Math.min(first.entry ? first.entry.getTime() : Infinity, first.d.getTime());
            curve.push({ v: 0, t: t0, start: true });
            var pk = 0, pkI = 0;
            ordered.forEach(function (t, i) {
                cum += t.pnl; curve.push({ v: cum, t: t.d.getTime(), sym: t.sym, pnl: t.pnl, ic: (symInfo[t.sym] || {}).icon || '' });
                if (cum > pk) { pk = cum; pkI = i + 1; }
                if (pk - cum > mdd) { mdd = pk - cum; ddA = pkI; ddB = i + 1; ddPeak = pk; }
            });
            curve.push({ v: cum, t: todayD.getTime(), today: true });
            var t1 = todayD.getTime(); if (t1 <= t0) t1 = t0 + 864e5;
            var W = 320, H = 120, py = 8, vs = curve.map(function (c) { return c.v; }), mn = Math.min.apply(null, vs.concat([0])), mx = Math.max.apply(null, vs.concat([0]));
            if (mx === mn) { mx += 1; mn -= 1; }
            curve.forEach(function (c) { c.f = (c.t - t0) / (t1 - t0); c.y = py + (mx - c.v) / (mx - mn) * (H - py * 2); });
            var pts = curve.map(function (c) { return (c.f * W).toFixed(1) + ',' + c.y.toFixed(1); }).join(' ');
            var zy = (py + (mx - 0) / (mx - mn) * (H - py * 2)).toFixed(1), lc = cum >= 0 ? '#14b8a6' : '#ff69b4';
            // month labels
            var MS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ticks = [];
            var dm = new Date(t0); dm = new Date(dm.getFullYear(), dm.getMonth() + 1, 1);
            while (dm.getTime() <= t1) { ticks.push(new Date(dm.getTime())); dm = new Date(dm.getFullYear(), dm.getMonth() + 1, 1); }
            var step = Math.max(1, Math.ceil(ticks.length / 6));
            var axis = ticks.filter(function (d, i) { return i % step === 0; }).map(function (d) { var f = (d.getTime() - t0) / (t1 - t0); return '<span style="left:' + (f * 100).toFixed(1) + '%">' + MS[d.getMonth()] + (d.getMonth() === 0 ? " '" + String(d.getFullYear()).slice(-2) : '') + '</span>'; }).join('');
            if (!axis) { var d0 = new Date(t0), d1 = new Date(t1); axis = '<span style="left:0">' + d0.getDate() + ' ' + MS[d0.getMonth()] + '</span><span style="left:100%">' + d1.getDate() + ' ' + MS[d1.getMonth()] + '</span>'; }
            var ddBand = '';
            if (mdd > 0 && ddB > ddA) { var xa = curve[ddA].f * W, xb = curve[ddB].f * W; ddBand = '<rect x="' + xa.toFixed(1) + '" y="0" width="' + Math.max(2, xb - xa).toFixed(1) + '" height="' + H + '" fill="rgba(255,105,180,.13)"/>'; }
            var cm0 = new Date(todayD.getFullYear(), todayD.getMonth(), 1).getTime(), curBand = '';
            if (cm0 < t1) { var bx = Math.max(0, (cm0 - t0) / (t1 - t0) * W); curBand = '<rect x="' + bx.toFixed(1) + '" y="0" width="' + (W - bx).toFixed(1) + '" height="' + H + '" fill="rgba(148,163,184,.14)"/>'; }
            var grid = ticks.filter(function (d, i) { return i % step === 0; }).map(function (d) { var x = ((d.getTime() - t0) / (t1 - t0) * W).toFixed(1); return '<line x1="' + x + '" x2="' + x + '" y1="0" y2="' + H + '" stroke="rgba(148,163,184,.12)"/>'; }).join('');
            var pts2 = curve.filter(function (c) { return c.sym; }).map(function (c) { var tp = (c.y / H * 100).toFixed(1), lf = (c.f * 100).toFixed(2), cc = c.pnl >= 0 ? '#14b8a6' : '#ff69b4'; return c.ic ? '<img class="pf-pt" src="' + esc(c.ic) + '" alt="" style="left:' + lf + '%;top:' + tp + '%;border-color:' + cc + '" onerror="this.className=\'pf-pt pf-pt-dot\';this.removeAttribute(\'src\');this.style.background=\'' + cc + '\'">' : '<i class="pf-pt pf-pt-dot" style="left:' + lf + '%;top:' + tp + '%;background:' + cc + '"></i>'; }).join('');
            // month stacks (above the month labels): symbols traded in each month
            var stacks = '', mons = {};
            ordered.forEach(function (t) { var k = t.d.getFullYear() + '-' + t.d.getMonth(); var o = mons[k] = mons[k] || { y: t.d.getFullYear(), m: t.d.getMonth(), syms: {}, order: [] }; if (!o.syms[t.sym]) { o.syms[t.sym] = { pnl: 0, ic: (symInfo[t.sym] || {}).icon || '' }; o.order.push(t.sym); } o.syms[t.sym].pnl += t.pnl; });
            Object.keys(mons).forEach(function (k) {
                var o = mons[k], ms = new Date(o.y, o.m, 1).getTime(), me = new Date(o.y, o.m + 1, 1).getTime();
                var a = Math.max(ms, t0), b = Math.min(me, t1), f = ((a + b) / 2 - t0) / (t1 - t0);
                var syms = o.order.slice().sort(function (x, y) { return Math.abs(o.syms[y].pnl) - Math.abs(o.syms[x].pnl); });
                var ic = syms.slice(0, 2).map(function (q) { var c = o.syms[q].pnl >= 0 ? '#14b8a6' : '#ff69b4', u = o.syms[q].ic; return u ? '<img src="' + esc(u) + '" alt="" style="border-color:' + c + '" onerror="this.style.background=\'' + c + '\';this.removeAttribute(\'src\')">' : '<i style="background:' + c + '"></i>'; }).join('');
                if (syms.length > 2) ic += '<b>+' + (syms.length - 2) + '</b>';
                stacks += '<div class="pf-stack" style="left:' + (f * 100).toFixed(2) + '%">' + ic + '</div>';
            });
            svg = '<div class="pf-curvewrap" id="pf-curvewrap"><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" class="pf-curve">' + curBand + ddBand + grid + '<line x1="0" x2="' + W + '" y1="' + zy + '" y2="' + zy + '" stroke="rgba(148,163,184,.4)" stroke-dasharray="3 3"/><polyline fill="none" stroke="' + lc + '" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" points="' + pts + '"/></svg>' + (mdd > 0 ? '<div class="pf-ddlabel">Max drawdown \u2212' + formatCleanShortNumber(mdd) + '\u20ab</div>' : '') + '<div class="pf-cx"></div><div class="pf-cdot" style="background:' + lc + '"></div><div class="pf-tip"></div></div><div class="pf-stackrow">' + stacks + '</div><div class="pf-axis">' + axis + '</div>';
        }

        // ---- by account type ----
        var types = {};
        Object.keys(typeSeen).forEach(function (k) { types[k] = { n: 0, w: 0, l: 0, gw: 0, gl: 0, real: 0, open: typeOpen[k] || 0 }; });
        closed.forEach(function (t) { var o = types[t.type]; if (!o) return; o.n++; o.real += t.pnl; if (t.pnl > 0) { o.w++; o.gw += t.pnl; } else if (t.pnl < 0) { o.l++; o.gl += -t.pnl; } });
        var typeRows = Object.keys(types).map(function (k) { var o = types[k], dec = o.w + o.l; return { k: k, o: o, total: o.real + o.open, wr: dec ? o.w / dec * 100 : null, pf: o.gl ? o.gw / o.gl : (o.gw ? Infinity : null) }; }).sort(function (a, b) { return b.total - a.total; });
        var typeHtml = typeRows.map(function (r) {
            var ic = typeIcon(r.k);
            return '<tr><td class="pf-l">' + (ic ? '<img class="pf-ti" src="' + esc(ic) + '" alt="">' : '') + esc(r.k) + '</td><td>' + r.o.n + '</td><td>' + (r.wr == null ? '\u2014' : r.wr.toFixed(0) + '%') + '</td><td>' + (r.pf == null ? '\u2014' : (r.pf === Infinity ? '\u221e' : r.pf.toFixed(2))) + '</td><td style="color:' + col(r.o.real) + '">' + sh(r.o.real) + '</td><td style="color:' + col(r.o.open) + '">' + sh(r.o.open) + '</td><td style="color:' + col(r.total) + '">' + sh(r.total) + '</td></tr>';
        }).join('');

        // ---- contributors / detractors ----
        var symArr = Object.keys(symInfo).map(function (k) { return { k: k, v: symInfo[k].pnl, ic: symInfo[k].icon }; });
        var top = symArr.filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 5);
        var bot = symArr.filter(function (x) { return x.v < 0; }).sort(function (a, b) { return a.v - b.v; }).slice(0, 5);
        var smax = Math.max.apply(null, top.concat(bot).map(function (x) { return Math.abs(x.v); }).concat([1]));
        var symList = function (arr) { return arr.length ? arr.map(function (x) { return '<div class="pf-sym"><span class="pf-sn">' + (x.ic ? '<img class="pf-si" src="' + esc(x.ic) + '" alt="" onerror="this.style.visibility=\'hidden\'">' : '<span class="pf-si"></span>') + esc(x.k) + '</span><span class="pf-sbar"><i style="width:' + Math.max(3, Math.abs(x.v) / smax * 100).toFixed(0) + '%;background:' + col(x.v) + '"></i></span><span class="pf-sv" style="color:' + col(x.v) + '">' + sh(x.v) + '</span></div>'; }).join('') : '<div class="pf-none">\u2014</div>'; };

        var cumAll = sum(closed, function (t) { return t.pnl; }), costAll = sum(closed, function (t) { return t.cost; }), cumPct = costAll > 0 ? cumAll / costAll * 100 : null;
        host.innerHTML =
            '<div class="pf-sec"><div class="pf-st">Realized PNL curve <span class="pf-badge" style="color:' + col(cumAll) + ';background:' + (cumAll >= 0 ? 'rgba(20,184,166,.16)' : 'rgba(255,105,180,.16)') + '">' + sh(cumAll) + (cumPct == null ? '' : ' (' + sg(cumPct) + Math.abs(cumPct).toFixed(1) + '%)') + '</span></div>' + svg + '</div>' +
            '<div class="pf-sec"><div class="pf-st">By account type</div><div class="pf-scroll"><table class="pf-table"><thead><tr><th class="pf-l">Type</th><th>Trades</th><th>Win</th><th title="Profit factor = total profit / total loss of closed trades">PF</th><th>Realized</th><th>Open</th><th>Total</th></tr></thead><tbody>' + typeHtml + '</tbody></table></div></div>' +
            '<div class="pf-two"><div class="pf-sec"><div class="pf-st">Top contributors</div>' + symList(top) + '</div><div class="pf-sec"><div class="pf-st">Top detractors</div>' + symList(bot) + '</div></div>';

        // ---- hover / touch interaction on the curve ----
        var wrap = document.getElementById('pf-curvewrap');
        if (wrap && curve.length) {
            var cx = wrap.querySelector('.pf-cx'), dot = wrap.querySelector('.pf-cdot'), tip = wrap.querySelector('.pf-tip');
            var MSn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            var show = function (clientX) {
                var r = wrap.getBoundingClientRect(), f = Math.max(0, Math.min(1, (clientX - r.left) / r.width)), best = curve[0], bd = 9;
                curve.forEach(function (c) { var d = Math.abs(c.f - f); if (d < bd) { bd = d; best = c; } });
                var d = new Date(best.t), px = best.f * r.width;
                cx.style.display = dot.style.display = tip.style.display = 'block';
                cx.style.left = px + 'px'; dot.style.left = px + 'px'; dot.style.top = (best.y / 120 * r.height) + 'px';
                tip.innerHTML = '<b>' + d.getDate() + ' ' + MSn[d.getMonth()] + ' ' + d.getFullYear() + '</b><span style="color:' + col(best.v) + '">' + (best.start ? 'Start' : (best.today ? 'Today \u00b7 ' : 'Cumulative ') + sh(best.v)) + '</span>' + (best.start || best.today ? '' : '<span>' + esc(best.sym) + ' <i style="color:' + col(best.pnl) + ';font-style:normal">' + sh(best.pnl) + '</i></span>');
                var tw = tip.offsetWidth, left = Math.max(0, Math.min(r.width - tw, px - tw / 2));
                tip.style.left = left + 'px';
            };
            var hide = function () { cx.style.display = dot.style.display = tip.style.display = 'none'; };
            wrap.addEventListener('pointermove', function (e) { show(e.clientX); });
            wrap.addEventListener('pointerdown', function (e) { show(e.clientX); });
            wrap.addEventListener('pointerleave', hide);
            wrap.addEventListener('pointerup', function (e) { e.pointerType !== 'mouse' && setTimeout(hide, 1800); });
        }
    }
    var calState={viewYear:(new Date).getFullYear(),viewMonth:(new Date).getMonth(),rangeStart:null,rangeEnd:null,hoverDate:null},MONTH_NAMES=["January","February","March","April","May","June","July","August","September","October","November","December"];function formatDateShort(d){return d?d.getMonth()+1+"/"+d.getDate()+"/"+d.getFullYear():""}function isSameDay(a,b){return a&&b&&a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate()}
    function renderCalendar(){var label=document.getElementById("cal-month-label"),grid=document.getElementById("cal-grid");document.getElementById("cal-range-display");if(label&&grid){label.textContent=MONTH_NAMES[calState.viewMonth]+" "+calState.viewYear,updateRangeDisplay(),grid.innerHTML="";for(var startDow=new Date(calState.viewYear,calState.viewMonth,1).getDay(),daysInMonth=new Date(calState.viewYear,calState.viewMonth+1,0).getDate(),daysInPrevMonth=new Date(calState.viewYear,calState.viewMonth,0).getDate(),today=new Date,i=0;i<42;i++){var cellDate,isOtherMonth=!1,dayNum=i-startDow+1;dayNum<1?(cellDate=new Date(calState.viewYear,calState.viewMonth-1,daysInPrevMonth+dayNum),isOtherMonth=!0):dayNum>daysInMonth?(cellDate=new Date(calState.viewYear,calState.viewMonth+1,dayNum-daysInMonth),isOtherMonth=!0):cellDate=new Date(calState.viewYear,calState.viewMonth,dayNum);var cellEl=document.createElement("div");cellEl.className="cal-day"+(isOtherMonth?" other-month":""),cellEl.dataset.time=cellDate.getTime(),isSameDay(cellDate,today)&&cellEl.classList.add("today"),cellEl.textContent=cellDate.getDate(),function(d,el){el.addEventListener("click",function(e){e.stopPropagation(),calSelectDate(d)}),el.addEventListener("mouseenter",function(){calState.rangeStart&&!calState.rangeEnd&&(calState.hoverDate=d,updateRangeClassesOnly())})}(cellDate,cellEl),grid.appendChild(cellEl)}updateRangeClassesOnly()}}
    function updateRangeClassesOnly(){var grid=document.getElementById("cal-grid");if(grid){var cells=grid.querySelectorAll(".cal-day"),effectiveEnd=calState.rangeEnd||calState.hoverDate;cells.forEach(function(cellEl){cellEl.classList.remove("in-range","range-start","range-end");var cellDate=new Date(parseInt(cellEl.dataset.time,10));if(calState.rangeStart&&effectiveEnd){var rs=calState.rangeStart<effectiveEnd?calState.rangeStart:effectiveEnd,re=calState.rangeStart<effectiveEnd?effectiveEnd:calState.rangeStart;cellDate>=rs&&cellDate<=re&&cellEl.classList.add("in-range"),isSameDay(cellDate,rs)&&cellEl.classList.add("range-start"),isSameDay(cellDate,re)&&cellEl.classList.add("range-end")}else calState.rangeStart&&isSameDay(cellDate,calState.rangeStart)&&cellEl.classList.add("range-start")}),updateRangeDisplay()}}function updateRangeDisplay(){var display=document.getElementById("cal-range-display");display&&(calState.rangeStart&&calState.rangeEnd?display.textContent=formatDateShort(calState.rangeStart)+"  →  "+formatDateShort(calState.rangeEnd):calState.rangeStart?display.textContent=formatDateShort(calState.rangeStart)+"  →  Select end date":display.textContent="Select a date range")}function calSelectDate(d){!calState.rangeStart||calState.rangeStart&&calState.rangeEnd?(calState.rangeStart=d,calState.rangeEnd=null,calState.hoverDate=null):(d<calState.rangeStart?(calState.rangeEnd=calState.rangeStart,calState.rangeStart=d):calState.rangeEnd=d,calState.hoverDate=null),updateRangeClassesOnly()}function calSelectDate(d){!calState.rangeStart||calState.rangeStart&&calState.rangeEnd?(calState.rangeStart=d,calState.rangeEnd=null,calState.hoverDate=null):(d<calState.rangeStart?(calState.rangeEnd=calState.rangeStart,calState.rangeStart=d):calState.rangeEnd=d,calState.hoverDate=null),renderCalendar()}function calNavigate(e,dir){e.stopPropagation(),calState.viewMonth+=dir,calState.viewMonth>11&&(calState.viewMonth=0,calState.viewYear++),calState.viewMonth<0&&(calState.viewMonth=11,calState.viewYear--),renderCalendar()}
    function calQuickRange(e,days){e.stopPropagation();var end=new Date,start=new Date;start.setDate(start.getDate()-days),calState.rangeStart=start,calState.rangeEnd=end,calState.viewYear=end.getFullYear(),calState.viewMonth=end.getMonth(),renderCalendar()}
    function applyDateFilter(e){e.stopPropagation(),portfolioFilters.dateFrom=calState.rangeStart?calState.rangeStart.toISOString().slice(0,10):null,portfolioFilters.dateTo=calState.rangeEnd?calState.rangeEnd.toISOString().slice(0,10):null;var icon=document.getElementById("date-filter-icon");icon&&icon.classList.toggle("active-filter",!(!portfolioFilters.dateFrom||!portfolioFilters.dateTo)),document.getElementById("col-menu-date").classList.remove("open"),applyPortfolioFiltersAndRender()}
    function clearDateFilter(e){e.stopPropagation(),calState.rangeStart=null,calState.rangeEnd=null,calState.hoverDate=null,portfolioFilters.dateFrom=null,portfolioFilters.dateTo=null;var icon=document.getElementById("date-filter-icon");icon&&icon.classList.remove("active-filter"),renderCalendar(),document.getElementById("col-menu-date").classList.remove("open"),applyPortfolioFiltersAndRender()}
    var origToggleColMenu=toggleColMenu;
    function toggleColMenu(e,colKey){e.stopPropagation();var menu=document.getElementById("col-menu-"+colKey),isOpen=menu.classList.contains("open");if(document.querySelectorAll(".col-menu").forEach(function(m){m.classList.remove("open")}),!isOpen){document.body.appendChild(menu);var rect=e.currentTarget.getBoundingClientRect();"asset"===colKey?(menu.style.position="fixed",menu.style.top=rect.bottom+6+"px",menu.style.left="20%",menu.style.right="auto",menu.style.transform="none",menu.style.margin="0"):window.innerWidth<=400?(menu.style.position="fixed",menu.style.top=rect.bottom+6+"px",menu.style.left="50%",menu.style.right="auto",menu.style.transform="translateX(-50%)",menu.style.margin="0"):(menu.style.position="fixed",menu.style.top=rect.bottom+6+"px",menu.style.left=rect.left+"px",menu.style.transform="none"),menu.classList.add("open"),"date"===colKey&&renderCalendar()}}
    document.addEventListener("DOMContentLoaded",function(){var dateMenu=document.getElementById("col-menu-date");dateMenu&&dateMenu.addEventListener("click",function(e){e.stopPropagation()})});
    document.addEventListener("click",function(){document.querySelectorAll(".col-menu").forEach(function(m){m.classList.remove("open")})});
    document.addEventListener("click",function(e){var item=e.target.closest(".col-menu-item");if(item){e.stopPropagation();var filterType=item.getAttribute("data-filter-type"),filterValue=item.getAttribute("data-filter-value");portfolioFilters[filterType]=filterValue;var menu=item.closest(".col-menu");menu.querySelectorAll(".col-menu-item").forEach(function(el){el.classList.remove("selected")}),item.classList.add("selected");var icon=document.getElementById(filterType+"-filter-icon");if(icon){var isDefault="date"!==filterType&&"all"===filterValue;icon.classList.toggle("active-filter",!isDefault)}menu.classList.remove("open"),applyPortfolioFiltersAndRender()}});
    function getForexDisplaySymbol(symbol){return{BTCUSD:"BTC",XAUUSD:"XAU"}[symbol]||symbol}
    // ============================================================
// INJECT COMPACT & HIERARCHICAL SUMMARY SUB-ROW STYLES
// ============================================================
(function injectForexSubRowStyles() {
    if (document.getElementById("forex-subrow-enhance-style")) return;
    const style = document.createElement("style");
    style.id = "forex-subrow-enhance-style";
    style.textContent = `
        tr.log-row td {
            padding-top: 5px !important;
            padding-bottom: 5px !important;
            vertical-align: middle !important;
        }
        tr.year-summary-row {
            background-color: rgba(255, 255, 255, 0.065) !important;
            cursor: pointer;
            transition: background-color 0.15s ease;
        }
        tr.year-summary-row:hover {
            background-color: rgba(255, 255, 255, 0.1) !important;
        }
        tr.month-summary-row {
            background-color: rgba(255, 255, 255, 0.05) !important;
            cursor: pointer;
            transition: background-color 0.15s ease;
        }
        tr.month-summary-row:hover {
            background-color: rgba(255, 255, 255, 0.085) !important;
        }
        tr.week-summary-row {
            background-color: rgba(255, 255, 255, 0.035) !important;
            cursor: pointer;
            transition: background-color 0.15s ease;
        }
        tr.week-summary-row:hover {
            background-color: rgba(255, 255, 255, 0.07) !important;
        }
        tr.day-summary-row {
            background-color: rgba(255, 255, 255, 0.022) !important;
            cursor: pointer;
            transition: background-color 0.15s ease;
        }
        tr.day-summary-row:hover {
            background-color: rgba(255, 255, 255, 0.055) !important;
        }
        tr.summary-sub-row .sum-chevron {
            display: inline-flex;
            transition: transform 0.2s ease;
            color: var(--text-secondary);
            font-size: 11px;
        }
        tr.summary-sub-row.expanded .sum-chevron {
            transform: rotate(90deg);
            color: var(--teal-primary);
        }
    `;
    document.head.appendChild(style);
})();

// ============================================================
// FOREX HIERARCHY & LAZY-LOAD HELPERS
// ============================================================
window.forexLazyStore = window.forexLazyStore || {};
window.forexHierarchyStore = window.forexHierarchyStore || {};

function getForexOrderDateObj(r) {
    return parseDate(r.exitDate) || parseDate(r.entryDate);
}

function getForexYearKey(dateObj) {
    if (!dateObj || isNaN(dateObj)) return "unknown";
    return String(dateObj.getFullYear());
}

function getForexQuarterKey(dateObj) {
    if (!dateObj || isNaN(dateObj)) return "unknown";
    const q = Math.floor(dateObj.getMonth() / 3) + 1;
    return `${dateObj.getFullYear()}-Q${q}`;
}

function getForexMonthKey(dateObj) {
    if (!dateObj || isNaN(dateObj)) return "unknown";
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
}

function formatForexMonthLabel(dateObj) {
    if (!dateObj || isNaN(dateObj)) return "-";
    return dateObj.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

function getForexWeekInMonth(dateObj) {
    if (!dateObj || isNaN(dateObj)) return { key: "w0", label: "W?", sortVal: 0 };

    const day = dateObj.getDate();
    const jsDay = dateObj.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
    const mondayOffset = jsDay === 0 ? 6 : jsDay - 1;
    const weekMondayDate = day - mondayOffset;
    const weekNum = Math.floor((weekMondayDate - 1) / 7) + 2;
    const safeWeekNum = Math.max(1, weekNum);

    const monthKey = getForexMonthKey(dateObj);
    return {
        key: `${monthKey}-W${safeWeekNum}`,
        label: `W${safeWeekNum}`,
        sortVal: safeWeekNum
    };
}

function getForexDayKey(dateObj) {
    if (!dateObj || isNaN(dateObj)) return "unknown";
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function calcAvgVolume(recs) {
    if (!recs || recs.length === 0) return 0;
    const sum = recs.reduce((acc, r) => acc + (Number(r.volume) || 0), 0);
    return Number((sum / recs.length).toFixed(2));
}

function getPnlColor(val) {
    if (val === 0) return "var(--text-secondary)";
    return val > 0 ? "var(--teal-primary)" : "var(--pink-primary)";
}

// Chỉ tạo dòng "Loading more..." khi nhóm lệnh chi tiết thực sự có > 20 records
function createLeafSentinelIfNeeded({ tbody, leafId, records, chainClass }) {
    if (!tbody || !records || records.length <= 20) return;
    const sentinelTr = document.createElement("tr");
    sentinelTr.id = `sentinel-${leafId}`;
    sentinelTr.className = `log-row ${chainClass} ${leafId}-sentinel`;
    sentinelTr.style.display = "none";
    sentinelTr.innerHTML = `
        <td colspan="5" style="text-align: center; padding: 6px !important; font-size: 11px; color: var(--text-muted); cursor: pointer;"
            onclick="appendNextForexBatch('${leafId}')">
            <span class="lazy-status-text">Scroll to load more (20/${records.length})...</span>
        </td>
    `;
    tbody.appendChild(sentinelTr);
}

function buildForexSubRowHTML(r, group, rowClassName, categoryKey, isLastRow, indentPx) {
    const logTr = document.createElement("tr");
    logTr.className = `log-row ${rowClassName}`;
    logTr.setAttribute("data-category-key", categoryKey);
    logTr.style.backgroundColor = "rgba(0, 0, 0, 0.22)";

    logTr.onmouseover = () => {
        logTr.style.backgroundColor = "rgba(255, 255, 255, 0.05)";
    };
    logTr.onmouseout = () => {
        logTr.style.backgroundColor = "rgba(0, 0, 0, 0.22)";
    };

    const subBorder = isLastRow
        ? "1px solid rgba(255, 255, 255, 0.12)"
        : "1px dashed rgba(255, 255, 255, 0.08)";

    const subPnlPct = r.colCPnlPct || 0;
    const pnlColor = getPnlColor(Number(r.actualPnl) || 0);

    const displayDateObj = getForexOrderDateObj(r);
    const subDateStr = displayDateObj ? formatNoYearDate(displayDateObj) : "-";

    const cleanedDetailNote = cleanNoteText(r.note, r.status);
    const normalizedLabel = (cleanedDetailNote || "").trim().toLowerCase();
    const badgeHtml = orderTypeBadge(
        normalizedLabel === "sell"
            ? "Short"
            : normalizedLabel === "buy"
            ? "Long"
            : cleanedDetailNote
    );

    logTr.innerHTML = `
        <td class="sub-indent" style="padding-left: ${indentPx}px;">
            <div class="asset-cell" style="gap: 6px;">
                <span style="color: var(--text-muted); font-size: 10px;"><i class="bi bi-arrow-return-right"></i></span>
                ${badgeHtml}
            </div>
        </td>
        <td><div class="val-primary" style="font-size: 12px;">${subDateStr}</div></td>
        <td><div class="val-secondary" style="font-size: 12px;">${Number(r.volume || 0).toLocaleString()}</div></td>
        <td>
            <div class="val-secondary" style="color: ${pnlColor}; font-weight: 700; font-size: 12px;">
                ${r.actualPnl ? formatPnlValue(r.actualPnl) : "0"}
            </div>
        </td>
        <td>
            <div class="val-secondary" style="color: ${pnlColor}; font-weight: 600; font-size: 12px;">
                ${subPnlPct ? formatPnlPct(subPnlPct) : "0.00%"}
            </div>
        </td>
    `;

    logTr.querySelectorAll("td").forEach(td => {
        td.style.setProperty("border-bottom", subBorder, "important");
    });

    return logTr;
}

function appendNextForexBatch(leafId) {
    const store = window.forexLazyStore[leafId];
    if (!store || store.renderedCount >= store.records.length) return;

    const batchSize = 20;
    const nextSlice = store.records.slice(store.renderedCount, store.renderedCount + batchSize);
    const sentinel = document.getElementById(`sentinel-${leafId}`);
    const anchorRow = sentinel || document.querySelector(`tr[data-node-id="${leafId}"]`);
    if (!anchorRow || !anchorRow.parentNode) return;

    const frag = document.createDocumentFragment();
    nextSlice.forEach((r, idx) => {
        const globalIdx = store.renderedCount + idx;
        const isLast = globalIdx === store.records.length - 1;
        const tr = buildForexSubRowHTML(
            r,
            store.group,
            `forex-detail-row ${store.parentChainClass} ${leafId}-details`,
            store.categoryKey,
            isLast,
            store.indentPx || 54
        );
        tr.style.display = store.isExpanded ? "table-row" : "none";
        frag.appendChild(tr);
    });

    if (sentinel) {
        sentinel.parentNode.insertBefore(frag, sentinel);
    } else {
        anchorRow.parentNode.insertBefore(frag, anchorRow.nextSibling);
    }

    store.renderedCount += nextSlice.length;

    if (sentinel) {
        if (store.renderedCount >= store.records.length) {
            sentinel.remove();
        } else {
            const label = sentinel.querySelector(".lazy-status-text");
            if (label) {
                label.textContent = `Scroll to load more (${store.renderedCount}/${store.records.length})...`;
            }
        }
    }
}

function collapseForexSubtree(nodeId) {
    const hStore = window.forexHierarchyStore[nodeId];
    if (hStore) {
        hStore.isExpanded = false;
        const rowEl = document.querySelector(`tr[data-node-id="${nodeId}"]`);
        if (rowEl) rowEl.classList.remove("expanded");
        (hStore.childIds || []).forEach(childId => {
            collapseForexSubtree(childId);
        });
    }
    const lStore = window.forexLazyStore[nodeId];
    if (lStore) {
        lStore.isExpanded = false;
    }
    document.querySelectorAll(`tr.${nodeId}-child, tr.${nodeId}-details, #sentinel-${nodeId}`).forEach(tr => {
        tr.style.display = "none";
    });
}

function toggleForexLeaf(leafId, rowEl) {
    const lStore = window.forexLazyStore[leafId];
    if (!lStore) return;

    lStore.isExpanded = !lStore.isExpanded;
    if (rowEl) rowEl.classList.toggle("expanded", lStore.isExpanded);

    if (lStore.isExpanded && lStore.renderedCount === 0) {
        appendNextForexBatch(leafId);
    }

    document.querySelectorAll(`tr.${leafId}-details`).forEach(tr => {
        tr.style.display = lStore.isExpanded ? "table-row" : "none";
    });

    const sentinel = document.getElementById(`sentinel-${leafId}`);
    if (sentinel) {
        sentinel.style.display = lStore.isExpanded ? "table-row" : "none";
    }
}

window.toggleForexYear = function (yearId, yearTr) {
    const yStore = window.forexHierarchyStore[yearId];
    if (!yStore) return;

    yStore.isExpanded = !yStore.isExpanded;
    if (yearTr) yearTr.classList.toggle("expanded", yStore.isExpanded);

    if (yStore.isExpanded) {
        document.querySelectorAll(`tr.${yearId}-child`).forEach(tr => {
            tr.style.display = "table-row";
        });
    } else {
        (yStore.childIds || []).forEach(childId => collapseForexSubtree(childId));
    }
};

window.toggleForexMonth = function (monthId, monthTr) {
    const mStore = window.forexHierarchyStore[monthId];
    if (mStore) {
        mStore.isExpanded = !mStore.isExpanded;
        if (monthTr) monthTr.classList.toggle("expanded", mStore.isExpanded);

        if (mStore.isExpanded) {
            // Current week auto-opens (day detail) when its month is opened
            (mStore.childIds || []).forEach(childId => {
                const lS = window.forexLazyStore[childId];
                if (lS && lS.autoExpand) {
                    lS.isExpanded = true;
                    const wr = document.querySelector(`tr[data-node-id="${childId}"]`);
                    if (wr) wr.classList.add("expanded");
                }
            });
            document.querySelectorAll(`tr.${monthId}-child`).forEach(tr => {
                tr.style.display = "table-row";
            });
        } else {
            (mStore.childIds || []).forEach(childId => collapseForexSubtree(childId));
        }
        return;
    }

    toggleForexLeaf(monthId, monthTr);
};

window.toggleForexWeek = function (weekId, weekTr) {
    const hStore = window.forexHierarchyStore[weekId];
    if (hStore) {
        hStore.isExpanded = !hStore.isExpanded;
        if (weekTr) weekTr.classList.toggle("expanded", hStore.isExpanded);

        if (hStore.isExpanded) {
            document.querySelectorAll(`tr.${weekId}-child`).forEach(tr => {
                tr.style.display = "table-row";
            });
        } else {
            (hStore.childIds || []).forEach(childId => collapseForexSubtree(childId));
        }
        return;
    }

    toggleForexLeaf(weekId, weekTr);
};

window.toggleForexDay = function (dayId, dayTr) {
    toggleForexLeaf(dayId, dayTr);
};

(function initForexInfiniteScroll() {
    if (window._fxScrollBound) return;
    window._fxScrollBound = true;

    const checkSentinels = () => {
        Object.keys(window.forexLazyStore || {}).forEach(leafId => {
            const store = window.forexLazyStore[leafId];
            if (!store || !store.isExpanded || store.renderedCount >= store.records.length) return;
            const sentinel = document.getElementById(`sentinel-${leafId}`);
            if (!sentinel) return;
            const rect = sentinel.getBoundingClientRect();
            if (rect.top <= window.innerHeight + 250) {
                appendNextForexBatch(leafId);
            }
        });
    };

    window.addEventListener("scroll", checkSentinels, { passive: true, capture: true });
})();

// ============================================================
// HELPER RENDER CÁC DÒNG TUẦN (WEEKLY SUM) TRONG THÁNG HIỆN TẠI
// ============================================================
// ============================================================
// HELPER RENDER CÁC DÒNG TUẦN (WEEKLY SUM) TRONG THÁNG HIỆN TẠI
// ============================================================
function renderForexWeeklyRowsInMonth({
    tbody,
    records,
    group,
    groupGroupId,
    categoryKey,
    parentChainClass,
    indentPx,
    expandCurrentWeekToDay,
    currentWeekKey,
    monthLabel,
    deferExpand
}) {
    const weekMap = new Map();
    records.forEach(r => {
        const dObj = getForexOrderDateObj(r);
        const wInfo = getForexWeekInMonth(dObj);
        if (!weekMap.has(wInfo.key)) {
            weekMap.set(wInfo.key, {
                weekKey: wInfo.key,
                label: wInfo.label,
                sortVal: wInfo.sortVal,
                records: []
            });
        }
        weekMap.get(wInfo.key).records.push(r);
    });

    const weekBuckets = Array.from(weekMap.values()).sort((a, b) => b.sortVal - a.sortVal);
    const weekIds = [];

    weekBuckets.forEach((wBucket, wIdx) => {
        const weekId = `${parentChainClass.replace(/\s+/g, "-")}-w-${wIdx}`;
        weekIds.push(weekId);
        const wRecords = wBucket.records;
        const wPnl = wRecords.reduce((acc, r) => acc + (Number(r.actualPnl) || 0), 0);
        const wPnlPct = wRecords.reduce((acc, r) => acc + (Number(r.colCPnlPct) || 0), 0);
        const wAvgVol = calcAvgVolume(wRecords);
        const wColor = getPnlColor(wPnl);

        const isCurrentWeek = expandCurrentWeekToDay && wBucket.weekKey === currentWeekKey;
        const weekChainClass = `${groupGroupId} ${parentChainClass} ${weekId}-child`;

        const weekTr = document.createElement("tr");
        weekTr.className = `log-row summary-sub-row week-summary-row ${groupGroupId} ${parentChainClass} ${isCurrentWeek && !deferExpand ? "expanded" : ""}`;
        weekTr.setAttribute("data-category-key", categoryKey);
        weekTr.setAttribute("data-node-id", weekId);
        weekTr.setAttribute("onclick", `toggleForexWeek('${weekId}', this)`);

        weekTr.innerHTML = `
            <td class="sub-indent" style="padding-left: ${indentPx}px;">
                <div class="asset-cell" style="gap: 6px;">
                    <span class="sum-chevron"><i class="bi bi-chevron-right"></i></span>
                    <span style="font-size: 11px; font-weight: 600; color: var(--text-primary);">
                        ${wBucket.label}
                    </span>
                    <span style="font-size: 10px; padding: 1px 6px; border-radius: 99px; background: rgba(var(--k-255-255-255),0.07); color: var(--text-secondary);">
                        ${wRecords.length}
                    </span>
                </div>
            </td>
            <td><div class="val-secondary" style="font-size: 11px;">${isCurrentWeek ? "Current Wk" : monthLabel}</div></td>
            <td><div class="val-secondary" style="font-size: 12px;">${wAvgVol.toLocaleString()}</div></td>
            <td>
                <div class="val-secondary" style="color: ${wColor}; font-weight: 700; font-size: 12px;">
                    ${formatPnlValue(wPnl)}
                </div>
            </td>
            <td>
                <div class="val-secondary" style="color: ${wColor}; font-weight: 700; font-size: 12px;">
                    ${formatPnlPct(wPnlPct)}
                </div>
            </td>
        `;
        weekTr.querySelectorAll("td").forEach(td => {
            td.style.setProperty("border-bottom", "1px dashed rgba(255, 255, 255, 0.08)", "important");
        });
        tbody.appendChild(weekTr);

        if (isCurrentWeek) {
    // Current week: đánh dấu isExpanded = true, nhưng lúc mới render thì ẩn chờ main-row mở
    window.forexLazyStore[weekId] = {
        records: wRecords,
        renderedCount: wRecords.length,
        isExpanded: !deferExpand,
        autoExpand: !!deferExpand,
        group: group,
        categoryKey: categoryKey,
        parentChainClass: weekChainClass,
        indentPx: indentPx + 16
    };

    const frag = document.createDocumentFragment();
    wRecords.forEach((r, idx) => {
        const detailTr = buildForexSubRowHTML(
            r,
            group,
            `forex-detail-row ${weekChainClass} ${weekId}-details`,
            categoryKey,
            idx === wRecords.length - 1,
            indentPx + 16
        );
        detailTr.style.display = "none";
        frag.appendChild(detailTr);
    });
    tbody.appendChild(frag);
} else {
            // Các tuần khác: thu gọn, click mới bung & lazy-load
            window.forexLazyStore[weekId] = {
                records: wRecords,
                renderedCount: 0,
                isExpanded: false,
                group: group,
                categoryKey: categoryKey,
                parentChainClass: weekChainClass,
                indentPx: indentPx + 16
            };

            createLeafSentinelIfNeeded({
                tbody,
                leafId: weekId,
                records: wRecords,
                chainClass: weekChainClass
            });
        }
    });
    return weekIds;
}

// ============================================================
// MAIN RENDER ACCORDION
// ============================================================
function renderAccordion(portfolioGroups) {
    const tbody = document.getElementById("portfolio-tbody");
    if (tbody) tbody.innerHTML = "";
    window.forexLazyStore = {};
    window.forexHierarchyStore = {};

    let totalPnlVnd = 0,
        totalMarketValVnd = 0,
        totalCostVnd = 0,
        activeMarketValVnd = 0,
        activePositions = 0;
    const activeIcons = [],
        now = new Date();
    const currentYearKey = getForexYearKey(now);
    const currentQuarterKey = getForexQuarterKey(now);
    const currentMonthKey = getForexMonthKey(now);
    const currentWeekKey = getForexWeekInMonth(now).key;

    let lastRenderedCategory = null;
    const hasForexInView = portfolioGroups.some(function (g) {
        return "forex" === (g.accountType || "").toLowerCase();
    });
    const categoryPnlTotals = {},
        categoryValueTotals = {},
        categoryIconMap = {};

    portfolioGroups.forEach(group => {
        const records = group.records || [],
            isStock = "stock" === group.accountType.toLowerCase(),
            isCrypto = "crypto" === group.accountType.toLowerCase(),
            isForex = "forex" === group.accountType.toLowerCase(),
            isSaving = "saving" === group.accountType.toLowerCase(),
            mainRec = (isStock || isCrypto || isForex || isSaving) && group.mainRecord ? group.mainRecord : null,
            sumPnl = mainRec
                ? mainRec.actualPnl
                : records.reduce((acc, r) => acc + r.actualPnl, 0) + (group.mainRecord ? group.mainRecord.actualPnl : 0),
            sumValue = mainRec
                ? mainRec.marketValue
                : records.reduce((acc, r) => acc + r.marketValue, 0) + (group.mainRecord ? group.mainRecord.marketValue : 0),
            cat = group.accountType || "Other";
        categoryPnlTotals[cat] = (categoryPnlTotals[cat] || 0) + sumPnl;
        categoryValueTotals[cat] = (categoryValueTotals[cat] || 0) + sumValue;
        if (!categoryIconMap[cat]) categoryIconMap[cat] = ACCOUNT_TYPE_ICONS[cat] || "";
    });

    window.navFullCategoryValueTotals = Object.assign({}, categoryValueTotals);
    window.navFullCategoryPnlTotals = Object.assign({}, categoryPnlTotals);
    window.navFullCategoryIconMap = Object.assign({}, categoryIconMap);
    window.navFullTotalValue = Object.values(categoryValueTotals).reduce(function (s, v) {
        return s + v;
    }, 0);

    renderActiveChartCards(portfolioGroups);

    portfolioGroups.forEach((group, index) => {
        const records = group.records || [],
            isSaving = "saving" === group.accountType.toLowerCase(),
            isStock = "stock" === group.accountType.toLowerCase(),
            isCrypto = "crypto" === group.accountType.toLowerCase(),
            isForex = "forex" === group.accountType.toLowerCase();

        // Large quotes (XAUUSD, BTCUSD...) as integers, smaller ones (XAGUSD, USDJPY...) keep 2 decimals.
        function forexPrice(v) {
            const n = Number(v || 0);
            return "$" + n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: n >= 1000 ? 0 : 2 });
        }

        const categoryLabel = group.accountType || "Other",
            categoryKey = categoryLabel.toLowerCase().replace(/\s+/g, "-");

        if (categoryLabel !== lastRenderedCategory && tbody) {
            lastRenderedCategory = categoryLabel;
            const headerTr = document.createElement("tr");
            headerTr.className = "portfolio-group-hdr-row";
            headerTr.setAttribute("data-category-key", categoryKey);
            headerTr.setAttribute("onclick", `toggleCategoryGroup('${categoryKey}', this)`);
            headerTr.innerHTML = `
                <td class="portfolio-group-hdr" colspan="5">
                    <div class="portfolio-group-hdr-inner">
                        <span class="portfolio-group-hdr-label">
                            ${categoryLabel}
                        </span>
                        <span class="portfolio-group-hdr-chevron"><i class="bi bi-chevron-down"></i></span>
                    </div>
                </td>
            `;
            tbody.appendChild(headerTr);
        }

        function splitRecordsIntoCycles(recs, liveMainRecord) {
            const result = [];
            let bucket = [];
            recs.forEach(r => {
                bucket.push(r);
                const noteUp = (r.note || "").toUpperCase(),
                    statusUp = (r.status || "").toUpperCase();
                if (-1 !== noteUp.indexOf("CLOSE") || -1 !== statusUp.indexOf("CLOSE")) {
                    result.push({ records: bucket, mainRecord: r, isOpen: !1 });
                    bucket = [];
                }
            });
            if (bucket.length > 0) result.push({ records: bucket, mainRecord: liveMainRecord || null, isOpen: !0 });
            if (0 === result.length) result.push({ records: recs, mainRecord: liveMainRecord || null, isOpen: !0 });
            return result;
        }

        const cycles =
            isStock || isCrypto
                ? splitRecordsIntoCycles(records, group.mainRecord).reverse()
                : [{ records: records, mainRecord: (isForex || isSaving) && group.mainRecord ? group.mainRecord : null, isOpen: !0 }];

        cycles.forEach((cycle, cycleIdx) => {
            const groupGroupId = `group-${index}-${cycleIdx}`,
                cycleRecords = cycle.records || [],
                visibleRecords = isForex
                    ? cycleRecords.filter(r => "" !== (r.status || "").toLowerCase())
                    : cycleRecords;

            const mainRec = cycle.mainRecord,
                sumMarketValue = mainRec ? mainRec.marketValue : cycleRecords.reduce((acc, r) => acc + r.marketValue, 0),
                sumCost = mainRec ? mainRec.costValue : cycleRecords.reduce((acc, r) => acc + r.costValue, 0),
                sumPnl = mainRec ? mainRec.actualPnl : cycleRecords.reduce((acc, r) => acc + r.actualPnl, 0);

            let overallPnlPct = 0;
            overallPnlPct = mainRec
                ? mainRec.colCPnlPct
                : isSaving && cycleRecords.length > 0
                ? cycleRecords[0].colCPnlPct
                : sumCost > 0
                ? (sumPnl / sumCost) * 100
                : 0;
            totalPnlVnd += sumPnl;
            totalMarketValVnd += sumMarketValue;
            totalCostVnd += sumCost;

            let activeSavingSubrowsCount = 0;
            if (isSaving) {
                cycleRecords.forEach(r => {
                    const sDate = parseDate(r.entryDate);
                    let eDate = null;
                    if (sDate && r.volume > 0) {
                        eDate = new Date(sDate.getFullYear(), sDate.getMonth() + parseInt(r.volume, 10), sDate.getDate());
                    } else if (r.exitDate) {
                        eDate = parseDate(r.exitDate);
                    }
                    const isMatured = eDate && eDate.getTime() < now.getTime();
                    if (!isMatured) {
                        activeSavingSubrowsCount++;
                    }
                });
            }

            const isOngoing = !!cycle.isOpen && (group.status.toLowerCase().includes("on-going") || activeSavingSubrowsCount > 0);
            if (isOngoing) {
                if (!isForex) activeMarketValVnd += sumMarketValue;
                activePositions++;
                const hasIconUrlForStack = group.iconUrl && group.iconUrl.trim().startsWith("http");
                activeIcons.push({ iconUrl: hasIconUrlForStack ? group.iconUrl : null, symbol: group.symbol || "?" });
            }

            const dotClass = isOngoing ? "ongoing" : "close",
                pnlColorStyle = 0 === sumPnl ? "var(--text-secondary)" : sumPnl > 0 ? "var(--teal-primary)" : "var(--pink-primary)",
                hasIconUrl = group.iconUrl && group.iconUrl.trim().startsWith("http"),
                iconStyle = hasIconUrl ? `background-image: url('${group.iconUrl}');` : "background-color: #21262D;",
                iconText = hasIconUrl ? "" : group.symbol.slice(0, 4);

            let displayAccountTitle = group.accountType;
            if (isSaving && cycleRecords.length > 0) {
                const maxRec = cycleRecords.reduce((max, r) => (r.costValue > max.costValue ? r : max), cycleRecords[0]);
                if (maxRec && maxRec.accountType) displayAccountTitle = maxRec.accountType;
            }

            if (tbody) {
                const mainTr = document.createElement("tr");
                mainTr.className = "main-row";
                mainTr.setAttribute("onclick", `toggleGroup('${groupGroupId}', this)`);
                mainTr.setAttribute("data-category-key", categoryKey);
                mainTr.setAttribute("data-group-id", groupGroupId);

                const firstRec = cycleRecords[0],
                    lastRec = mainRec || cycleRecords[cycleRecords.length - 1],
                    startDate = firstRec?.entryDate,
                    endDate = cycle.isOpen ? lastRec?.exitDate : lastRec?.exitDate || lastRec?.entryDate,
                    durationHTML = formatDateRangeTwoLinesNoYear(startDate, endDate, isSaving, lastRec?.volume);

                const isClosedCycle = !cycle.isOpen;
                const totalVol = cycleRecords.reduce((a, r) => a + (parseFloat(r.volume) || 0), 0);
                const priceRec = mainRec || lastRec || {};
                const wavgEntry = parseFloat(priceRec.entryPrice) || 0;
                const execPrice = parseFloat(priceRec.execPrice) || 0;

                const modeVolume = (() => {
                    const freq = {};
                    cycleRecords.forEach(r => {
                        const v = parseFloat(r.volume);
                        if (!v || isNaN(v)) return;
                        freq[v] = (freq[v] || 0) + 1;
                    });
                    const keys = Object.keys(freq);
                    if (keys.length === 0) return null;
                    return parseFloat(keys.sort((a, b) => freq[b] - freq[a] || parseFloat(b) - parseFloat(a))[0]);
                })();

                const tradeStats = (() => {
                    const closed = cycleRecords.filter(r => r.actualPnl !== undefined && r.actualPnl !== null && r.actualPnl !== 0);
                    const wins = closed.filter(r => r.actualPnl > 0).length;
                    const winRate = closed.length > 0 ? (wins / closed.length) * 100 : null;

                    const dayKeys = new Set();
                    let minT = null,
                        maxT = null;
                    cycleRecords.forEach(r => {
                        const d = parseDate(r.entryDate);
                        if (!d || isNaN(d)) return;
                        dayKeys.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
                        const t = d.getTime();
                        if (minT === null || t < minT) minT = t;
                        if (maxT === null || t > maxT) maxT = t;
                    });
                    let daysPerMonth = null;
                    if (dayKeys.size > 0 && minT !== null) {
                        const spanMonths = Math.max(1, (maxT - minT) / 86400000 / 30.44);
                        daysPerMonth = dayKeys.size / spanMonths;
                    }
                    return { winRate, daysPerMonth, tradeCount: closed.length };
                })();

                // Vol/Price cell: market price is shown next to the average price while the position is active.
                const rawLive = getLivePrice(group, mainRec);
                const showLive = isOngoing && (parseFloat(rawLive) || 0) > 0;
                const liveSpan = txt => `<span style="color: ${pnlColorStyle}; font-weight: 600;">${txt}</span>`;
                const volPriceCell = (vol, price) => `<div class="val-primary">${vol}</div><div class="val-secondary">${price}</div>`;

                let mainVolPriceHTML;
                if (isSaving) {
                    mainVolPriceHTML = `<div class="val-primary">${activeSavingSubrowsCount}/${cycleRecords.length}</div><div class="val-secondary" style="text-transform: lowercase;">${activeSavingSubrowsCount > 0 ? "on-going" : "closed"}</div>`;
                } else if (isCrypto) {
                    const entry = mainRec ? mainRec.entryPrice || mainRec.execPrice : cycleRecords[0]?.entryPrice || cycleRecords[0]?.execPrice || 0;
                    mainVolPriceHTML = volPriceCell("$" + formatCryptoPrice(entry), showLive ? liveSpan("$" + formatCryptoPrice(rawLive)) : "-");
                } else if (isStock) {
                    const entryStr = wavgEntry > 0 ? formatStockPrice(wavgEntry) : "";
                    const sep = '<span style="color: var(--text-muted);">/</span>';
                    const priceLine = isClosedCycle && execPrice > 0
                        ? entryStr + sep + formatStockPrice(execPrice)
                        : showLive
                        ? entryStr + sep + liveSpan(formatStockPrice(rawLive))
                        : entryStr;
                    mainVolPriceHTML = volPriceCell(totalVol.toLocaleString(), priceLine);
                } else if (isForex && !FOREX_LOT_SYMBOLS.includes(group.symbol)) {
                    // Share-like symbols on the Forex account (ANT, GOOGLE...): total volume + avg / market price, like Stock.
                    let wVol = 0, wCost = 0;
                    cycleRecords.forEach(r => {
                        const v = parseFloat(r.volume) || 0, pr = parseFloat(r.entryPrice) || 0;
                        if (v > 0 && pr > 0) { wVol += v; wCost += v * pr; }
                    });
                    const avgEntry = (mainRec && wavgEntry > 0) ? wavgEntry : (wVol > 0 ? wCost / wVol : wavgEntry);
                    const num = n => Number(n).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: n >= 1000 ? 0 : 1 });
                    const sep = '<span style="color: var(--text-muted);">/</span>';
                    const entryStr = avgEntry > 0 ? num(avgEntry) : "";
                    mainVolPriceHTML = volPriceCell(totalVol.toLocaleString(), showLive ? entryStr + sep + liveSpan(num(rawLive)) : entryStr);
                } else if (isForex) {
                    mainVolPriceHTML = volPriceCell(modeVolume !== null ? modeVolume.toLocaleString() : "", rawLive ? forexPrice(rawLive) : "");
                } else {
                    const avgPrice = (cycleRecords[0]?.entryPrice || cycleRecords[0]?.execPrice || 0).toLocaleString();
                    mainVolPriceHTML = volPriceCell(totalVol.toLocaleString(), showLive ? `${avgPrice}/${liveSpan(Number(rawLive).toLocaleString())}` : avgPrice);
                }

                const FOREX_AVG_BALANCE = (typeof window !== "undefined" && window.forexAvgBalance) || 20000000;
                const displayPnlPct = isForex
                    ? FOREX_AVG_BALANCE > 0
                        ? (sumPnl / FOREX_AVG_BALANCE) * 100
                        : 0
                    : overallPnlPct;

                let mainValueHTML;
                if (isForex) {
                    const wr = tradeStats.winRate;
                    const wrColor = wr === null ? "var(--text-secondary)" : wr >= 50 ? "var(--teal-primary)" : "var(--pink-primary)";
                    mainValueHTML = `
                        <div class="val-primary" style="color: ${wrColor};">${wr !== null ? `${wr.toFixed(0)}% WR` : ""}</div>
                        <div class="val-secondary">${tradeStats.daysPerMonth !== null ? `${tradeStats.daysPerMonth.toFixed(1)}d/mo` : ""}</div>
                    `;
                } else {
                    mainValueHTML = `
                        <div class="val-primary">${formatShortNumber(sumCost)}</div>
                        <div class="val-secondary">${formatShortNumber(sumMarketValue)}</div>
                    `;
                }

                mainTr.innerHTML = `
                    <td>
                        <div class="asset-cell">
                            <span class="chevron-icon">
                                ${visibleRecords.length > 0 ? '<i class="bi bi-chevron-right"></i>' : '<i class="bi bi-dot"></i>'}
                            </span>
                            <div class="asset-icon-wrapper">
                                <div class="asset-icon" style="${iconStyle}">${iconText}</div>
                                <span class="status-dot ${dotClass}" title="${isOngoing ? group.status : "Closed"}"></span>
                            </div>
                            <div style="overflow: hidden;">
                                <div class="val-primary">${isForex ? getForexDisplaySymbol(group.symbol) : group.symbol}</div>
                            </div>
                        </div>
                    </td>
                    <td>${durationHTML}</td>
                    <td>${mainVolPriceHTML}</td>
                    <td>
                        <div class="val-primary" style="color: ${pnlColorStyle};">${formatPnlValue(sumPnl)}</div>
                        <div style="margin-top: 2px;"><span class="badge-pill ${displayPnlPct >= 0 ? "badge-teal" : "badge-pink"}">${formatPnlPct(displayPnlPct)}</span></div>
                    </td>
                    <td>${mainValueHTML}</td>
                `;

                const sortDateObj = cycle.isOpen
                    ? parseDate(firstRec?.entryDate)
                    : parseDate(lastRec?.exitDate) || parseDate(lastRec?.entryDate);
                mainTr.setAttribute("data-sort-ts", sortDateObj && !isNaN(sortDateObj) ? sortDateObj.getTime() : 0);

                tbody.appendChild(mainTr);

                mainTr.querySelectorAll("td").forEach(td => {
                    td.style.setProperty("border-bottom", "1px solid rgba(255, 255, 255, 0.1)", "important");
                });

                // ============================================================
                // SUB-ROWS RENDERING
                // ============================================================
                if (visibleRecords.length > 0) {
                    if (isForex) {
                        const sortedForexRecords = [...visibleRecords].sort((a, b) => {
                            const dA = getForexOrderDateObj(a);
                            const dB = getForexOrderDateObj(b);
                            const tA = dA && !isNaN(dA) ? dA.getTime() : 0;
                            const tB = dB && !isNaN(dB) ? dB.getTime() : 0;
                            return tB - tA;
                        });

                        if (sortedForexRecords.length > 5) {
                            const currentYearRecs = [];
                            const pastYearMap = new Map();

                            sortedForexRecords.forEach(r => {
                                const dObj = getForexOrderDateObj(r);
                                const yKey = getForexYearKey(dObj);
                                if (yKey === currentYearKey) {
                                    currentYearRecs.push(r);
                                } else {
                                    if (!pastYearMap.has(yKey)) {
                                        pastYearMap.set(yKey, { yearKey: yKey, records: [] });
                                    }
                                    pastYearMap.get(yKey).records.push(r);
                                }
                            });

                            // 1. NĂM HIỆN TẠI
                            if (currentYearRecs.length > 0) {
                                const currMonthMap = new Map();
                                currentYearRecs.forEach(r => {
                                    const dObj = getForexOrderDateObj(r);
                                    const mKey = getForexMonthKey(dObj);
                                    if (!currMonthMap.has(mKey)) {
                                        currMonthMap.set(mKey, {
                                            monthKey: mKey,
                                            quarterKey: getForexQuarterKey(dObj),
                                            dateObj: dObj,
                                            records: []
                                        });
                                    }
                                    currMonthMap.get(mKey).records.push(r);
                                });

                                const currMonthBuckets = Array.from(currMonthMap.values()).sort((a, b) => {
                                    const tA = a.dateObj && !isNaN(a.dateObj) ? a.dateObj.getTime() : 0;
                                    const tB = b.dateObj && !isNaN(b.dateObj) ? b.dateObj.getTime() : 0;
                                    return tB - tA;
                                });

                                currMonthBuckets.forEach((mBucket, mIdx) => {
                                    const mRecords = mBucket.records;
                                    const mLabel = formatForexMonthLabel(mBucket.dateObj);
                                    const mPnl = mRecords.reduce((acc, r) => acc + (Number(r.actualPnl) || 0), 0);
                                    const mPnlPct = mRecords.reduce((acc, r) => acc + (Number(r.colCPnlPct) || 0), 0);
                                    const mAvgVol = calcAvgVolume(mRecords);
                                    const mColor = getPnlColor(mPnl);

                                    if (mBucket.monthKey === currentMonthKey) {
                                        // Tháng hiện tại: dòng sum theo tháng (giống các tháng khác), bên trong là sum theo tuần,
                                        // tuần hiện tại show detail theo ngày
                                        const cMonthId = `${groupGroupId}-curr-mo-${mIdx}`;
                                        const cMonthTr = document.createElement("tr");
                                        cMonthTr.className = `log-row summary-sub-row month-summary-row ${groupGroupId}`;
                                        cMonthTr.setAttribute("data-category-key", categoryKey);
                                        cMonthTr.setAttribute("data-node-id", cMonthId);
                                        cMonthTr.setAttribute("onclick", `toggleForexMonth('${cMonthId}', this)`);
                                        cMonthTr.innerHTML = `
                                            <td class="sub-indent" style="padding-left: 26px;">
                                                <div class="asset-cell" style="gap: 6px;">
                                                    <span class="sum-chevron"><i class="bi bi-chevron-right"></i></span>
                                                    <span style="font-size: 11px; font-weight: 700; color: var(--text-primary);">${mLabel}</span>
                                                    <span style="font-size: 10px; padding: 1px 6px; border-radius: 99px; background: rgba(var(--k-255-255-255),0.08); color: var(--text-secondary);">${mRecords.length}</span>
                                                </div>
                                            </td>
                                            <td><div class="val-secondary" style="font-size: 11px;">${mBucket.quarterKey.split("-")[1] || "Month"}</div></td>
                                            <td><div class="val-secondary" style="font-size: 12px;">${mAvgVol.toLocaleString()}</div></td>
                                            <td><div class="val-secondary" style="color: ${mColor}; font-weight: 700; font-size: 12px;">${formatPnlValue(mPnl)}</div></td>
                                            <td><div class="val-secondary" style="color: ${mColor}; font-weight: 700; font-size: 12px;">${formatPnlPct(mPnlPct)}</div></td>
                                        `;
                                        cMonthTr.querySelectorAll("td").forEach(td => {
                                            td.style.setProperty("border-bottom", "1px dashed rgba(255, 255, 255, 0.1)", "important");
                                        });
                                        tbody.appendChild(cMonthTr);

                                        const cChildIds = [];
                                        window.forexHierarchyStore[cMonthId] = { isExpanded: false, childIds: cChildIds };
                                        const wIds = renderForexWeeklyRowsInMonth({
                                            tbody,
                                            records: mRecords,
                                            group,
                                            groupGroupId,
                                            categoryKey,
                                            parentChainClass: `${cMonthId}-child`,
                                            indentPx: 40,
                                            expandCurrentWeekToDay: true,
                                            currentWeekKey,
                                            monthLabel: mLabel,
                                            deferExpand: true
                                        });
                                        (wIds || []).forEach(id => cChildIds.push(id));
                                    } else {
                                        // Các tháng còn lại của năm hiện tại
                                        const monthId = `${groupGroupId}-m-${mIdx}`;
                                        const isCurrentQuarter = mBucket.quarterKey === currentQuarterKey;

                                        const monthTr = document.createElement("tr");
                                        monthTr.className = `log-row summary-sub-row month-summary-row ${groupGroupId}`;
                                        monthTr.setAttribute("data-category-key", categoryKey);
                                        monthTr.setAttribute("data-node-id", monthId);
                                        monthTr.setAttribute("onclick", `toggleForexMonth('${monthId}', this)`);

                                        monthTr.innerHTML = `
                                            <td class="sub-indent" style="padding-left: 26px;">
                                                <div class="asset-cell" style="gap: 6px;">
                                                    <span class="sum-chevron"><i class="bi bi-chevron-right"></i></span>
                                                    <span style="font-size: 11px; font-weight: 700; color: var(--text-primary);">
                                                        ${mLabel}
                                                    </span>
                                                    <span style="font-size: 10px; padding: 1px 6px; border-radius: 99px; background: rgba(var(--k-255-255-255),0.08); color: var(--text-secondary);">
                                                        ${mRecords.length}
                                                    </span>
                                                </div>
                                            </td>
                                            <td><div class="val-secondary" style="font-size: 11px;">${mBucket.quarterKey.split("-")[1] || "Month"}</div></td>
                                            <td><div class="val-secondary" style="font-size: 12px;">${mAvgVol.toLocaleString()}</div></td>
                                            <td>
                                                <div class="val-secondary" style="color: ${mColor}; font-weight: 700; font-size: 12px;">
                                                    ${formatPnlValue(mPnl)}
                                                </div>
                                            </td>
                                            <td>
                                                <div class="val-secondary" style="color: ${mColor}; font-weight: 700; font-size: 12px;">
                                                    ${formatPnlPct(mPnlPct)}
                                                </div>
                                            </td>
                                        `;
                                        monthTr.querySelectorAll("td").forEach(td => {
                                            td.style.setProperty("border-bottom", "1px dashed rgba(255, 255, 255, 0.1)", "important");
                                        });
                                        tbody.appendChild(monthTr);

                                        if (isCurrentQuarter) {
                                            // Quý hiện tại: expand theo weekly
                                            const weekMap = new Map();
                                            mRecords.forEach(r => {
                                                const dObj = getForexOrderDateObj(r);
                                                const wInfo = getForexWeekInMonth(dObj);
                                                if (!weekMap.has(wInfo.key)) {
                                                    weekMap.set(wInfo.key, {
                                                        weekKey: wInfo.key,
                                                        label: wInfo.label,
                                                        sortVal: wInfo.sortVal,
                                                        records: []
                                                    });
                                                }
                                                weekMap.get(wInfo.key).records.push(r);
                                            });

                                            const weekBuckets = Array.from(weekMap.values()).sort((a, b) => b.sortVal - a.sortVal);
                                            const childIds = [];
                                            window.forexHierarchyStore[monthId] = {
                                                isExpanded: false,
                                                childIds: childIds
                                            };

                                            weekBuckets.forEach((wBucket, wIdx) => {
                                                const weekId = `${monthId}-w-${wIdx}`;
                                                childIds.push(weekId);
                                                const wRecords = wBucket.records;
                                                const wPnl = wRecords.reduce((acc, r) => acc + (Number(r.actualPnl) || 0), 0);
                                                const wPnlPct = wRecords.reduce((acc, r) => acc + (Number(r.colCPnlPct) || 0), 0);
                                                const wAvgVol = calcAvgVolume(wRecords);
                                                const wColor = getPnlColor(wPnl);
                                                const weekChainClass = `${groupGroupId} ${monthId}-child ${weekId}-child`;

                                                window.forexLazyStore[weekId] = {
                                                    records: wRecords,
                                                    renderedCount: 0,
                                                    isExpanded: false,
                                                    group: group,
                                                    categoryKey: categoryKey,
                                                    parentChainClass: weekChainClass,
                                                    indentPx: 54
                                                };

                                                const weekTr = document.createElement("tr");
                                                weekTr.className = `log-row summary-sub-row week-summary-row ${groupGroupId} ${monthId}-child`;
                                                weekTr.setAttribute("data-category-key", categoryKey);
                                                weekTr.setAttribute("data-node-id", weekId);
                                                weekTr.setAttribute("onclick", `toggleForexWeek('${weekId}', this)`);
                                                weekTr.style.display = "none";

                                                weekTr.innerHTML = `
                                                    <td class="sub-indent" style="padding-left: 40px;">
                                                        <div class="asset-cell" style="gap: 6px;">
                                                            <span class="sum-chevron"><i class="bi bi-chevron-right"></i></span>
                                                            <span style="font-size: 11px; font-weight: 600; color: var(--text-primary);">
                                                                ${wBucket.label}
                                                            </span>
                                                            <span style="font-size: 10px; padding: 1px 6px; border-radius: 99px; background: rgba(var(--k-255-255-255),0.07); color: var(--text-secondary);">
                                                                ${wRecords.length}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td><div class="val-secondary" style="font-size: 11px;">${mLabel}</div></td>
                                                    <td><div class="val-secondary" style="font-size: 12px;">${wAvgVol.toLocaleString()}</div></td>
                                                    <td>
                                                        <div class="val-secondary" style="color: ${wColor}; font-weight: 700; font-size: 12px;">
                                                            ${formatPnlValue(wPnl)}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <div class="val-secondary" style="color: ${wColor}; font-weight: 700; font-size: 12px;">
                                                            ${formatPnlPct(wPnlPct)}
                                                        </div>
                                                    </td>
                                                `;
                                                weekTr.querySelectorAll("td").forEach(td => {
                                                    td.style.setProperty("border-bottom", "1px dashed rgba(255, 255, 255, 0.08)", "important");
                                                });
                                                tbody.appendChild(weekTr);

                                                createLeafSentinelIfNeeded({
                                                    tbody,
                                                    leafId: weekId,
                                                    records: wRecords,
                                                    chainClass: weekChainClass
                                                });
                                            });
                                        } else {
                                            // Các quý còn lại trong năm hiện tại: chỉ show expand theo monthly
                                            window.forexLazyStore[monthId] = {
                                                records: mRecords,
                                                renderedCount: 0,
                                                isExpanded: false,
                                                group: group,
                                                categoryKey: categoryKey,
                                                parentChainClass: `${groupGroupId} ${monthId}-child`,
                                                indentPx: 42
                                            };

                                            createLeafSentinelIfNeeded({
                                                tbody,
                                                leafId: monthId,
                                                records: mRecords,
                                                chainClass: `${groupGroupId} ${monthId}-child`
                                            });
                                        }
                                    }
                                });
                            }

                            // 2. CÁC NĂM TRƯỚC ĐÓ: show expand theo yearly
                            const pastYearBuckets = Array.from(pastYearMap.values()).sort(
                                (a, b) => (parseInt(b.yearKey, 10) || 0) - (parseInt(a.yearKey, 10) || 0)
                            );

                            pastYearBuckets.forEach((yBucket, yIdx) => {
                                const yearId = `${groupGroupId}-y-${yIdx}`;
                                const yRecords = yBucket.records;
                                const yPnl = yRecords.reduce((acc, r) => acc + (Number(r.actualPnl) || 0), 0);
                                const yPnlPct = yRecords.reduce((acc, r) => acc + (Number(r.colCPnlPct) || 0), 0);
                                const yAvgVol = calcAvgVolume(yRecords);
                                const yColor = getPnlColor(yPnl);

                                const yearTr = document.createElement("tr");
                                yearTr.className = `log-row summary-sub-row year-summary-row ${groupGroupId}`;
                                yearTr.setAttribute("data-category-key", categoryKey);
                                yearTr.setAttribute("data-node-id", yearId);
                                yearTr.setAttribute("onclick", `toggleForexYear('${yearId}', this)`);

                                yearTr.innerHTML = `
                                    <td class="sub-indent" style="padding-left: 26px;">
                                        <div class="asset-cell" style="gap: 6px;">
                                            <span class="sum-chevron"><i class="bi bi-chevron-right"></i></span>
                                            <span style="font-size: 11px; font-weight: 700; color: var(--text-primary);">
                                                ${yBucket.yearKey}
                                            </span>
                                            <span style="font-size: 10px; padding: 1px 6px; border-radius: 99px; background: rgba(var(--k-255-255-255),0.08); color: var(--text-secondary);">
                                                ${yRecords.length}
                                            </span>
                                        </div>
                                    </td>
                                    <td><div class="val-secondary" style="font-size: 11px;">Year</div></td>
                                    <td><div class="val-secondary" style="font-size: 12px;">${yAvgVol.toLocaleString()}</div></td>
                                    <td>
                                        <div class="val-secondary" style="color: ${yColor}; font-weight: 700; font-size: 12px;">
                                            ${formatPnlValue(yPnl)}
                                        </div>
                                    </td>
                                    <td>
                                        <div class="val-secondary" style="color: ${yColor}; font-weight: 700; font-size: 12px;">
                                            ${formatPnlPct(yPnlPct)}
                                        </div>
                                    </td>
                                `;
                                yearTr.querySelectorAll("td").forEach(td => {
                                    td.style.setProperty("border-bottom", "1px dashed rgba(255, 255, 255, 0.12)", "important");
                                });
                                tbody.appendChild(yearTr);

                                const pMonthMap = new Map();
                                yRecords.forEach(r => {
                                    const dObj = getForexOrderDateObj(r);
                                    const mKey = getForexMonthKey(dObj);
                                    if (!pMonthMap.has(mKey)) {
                                        pMonthMap.set(mKey, { monthKey: mKey, dateObj: dObj, records: [] });
                                    }
                                    pMonthMap.get(mKey).records.push(r);
                                });

                                const pMonthBuckets = Array.from(pMonthMap.values()).sort((a, b) => {
                                    const tA = a.dateObj && !isNaN(a.dateObj) ? a.dateObj.getTime() : 0;
                                    const tB = b.dateObj && !isNaN(b.dateObj) ? b.dateObj.getTime() : 0;
                                    return tB - tA;
                                });

                                const yChildIds = [];
                                window.forexHierarchyStore[yearId] = {
                                    isExpanded: false,
                                    childIds: yChildIds
                                };

                                pMonthBuckets.forEach((pmBucket, pmIdx) => {
                                    const pMonthId = `${yearId}-m-${pmIdx}`;
                                    yChildIds.push(pMonthId);
                                    const pmRecords = pmBucket.records;
                                    const pmPnl = pmRecords.reduce((acc, r) => acc + (Number(r.actualPnl) || 0), 0);
                                    const pmPnlPct = pmRecords.reduce((acc, r) => acc + (Number(r.colCPnlPct) || 0), 0);
                                    const pmAvgVol = calcAvgVolume(pmRecords);
                                    const pmColor = getPnlColor(pmPnl);
                                    const pmLabel = formatForexMonthLabel(pmBucket.dateObj);
                                    const pmChainClass = `${groupGroupId} ${yearId}-child ${pMonthId}-child`;

                                    window.forexLazyStore[pMonthId] = {
                                        records: pmRecords,
                                        renderedCount: 0,
                                        isExpanded: false,
                                        group: group,
                                        categoryKey: categoryKey,
                                        parentChainClass: pmChainClass,
                                        indentPx: 54
                                    };

                                    const pmTr = document.createElement("tr");
                                    pmTr.className = `log-row summary-sub-row month-summary-row ${groupGroupId} ${yearId}-child`;
                                    pmTr.setAttribute("data-category-key", categoryKey);
                                    pmTr.setAttribute("data-node-id", pMonthId);
                                    pmTr.setAttribute("onclick", `toggleForexMonth('${pMonthId}', this)`);
                                    pmTr.style.display = "none";

                                    pmTr.innerHTML = `
                                        <td class="sub-indent" style="padding-left: 40px;">
                                            <div class="asset-cell" style="gap: 6px;">
                                                <span class="sum-chevron"><i class="bi bi-chevron-right"></i></span>
                                                <span style="font-size: 11px; font-weight: 600; color: var(--text-primary);">
                                                    ${pmLabel}
                                                </span>
                                                <span style="font-size: 10px; padding: 1px 6px; border-radius: 99px; background: rgba(var(--k-255-255-255),0.07); color: var(--text-secondary);">
                                                    ${pmRecords.length}
                                                </span>
                                            </div>
                                        </td>
                                        <td><div class="val-secondary" style="font-size: 11px;">Month</div></td>
                                        <td><div class="val-secondary" style="font-size: 12px;">${pmAvgVol.toLocaleString()}</div></td>
                                        <td>
                                            <div class="val-secondary" style="color: ${pmColor}; font-weight: 700; font-size: 12px;">
                                                ${formatPnlValue(pmPnl)}
                                            </div>
                                        </td>
                                        <td>
                                            <div class="val-secondary" style="color: ${pmColor}; font-weight: 700; font-size: 12px;">
                                                ${formatPnlPct(pmPnlPct)}
                                            </div>
                                        </td>
                                    `;
                                    pmTr.querySelectorAll("td").forEach(td => {
                                        td.style.setProperty("border-bottom", "1px dashed rgba(255, 255, 255, 0.08)", "important");
                                    });
                                    tbody.appendChild(pmTr);

                                    createLeafSentinelIfNeeded({
                                        tbody,
                                        leafId: pMonthId,
                                        records: pmRecords,
                                        chainClass: pmChainClass
                                    });
                                });
                            });
                        } else {
                            // <= 5 records: render thẳng sub-row bình thường
                            sortedForexRecords.forEach((r, subIdx) => {
                                const isLast = subIdx === sortedForexRecords.length - 1;
                                const logTr = buildForexSubRowHTML(
                                    r,
                                    group,
                                    groupGroupId,
                                    categoryKey,
                                    isLast,
                                    28
                                );
                                tbody.appendChild(logTr);
                            });
                        }
                    } else {
                        visibleRecords.forEach((r, subIdx) => {
                            const logTr = document.createElement("tr");
                            logTr.className = `log-row ${groupGroupId}`;
                            logTr.setAttribute("data-category-key", categoryKey);
                            logTr.style.backgroundColor = "rgba(0, 0, 0, 0.2)";

                            logTr.onmouseover = () => {
                                logTr.style.backgroundColor = "rgba(255, 255, 255, 0.05)";
                            };
                            logTr.onmouseout = () => {
                                logTr.style.backgroundColor = "rgba(0, 0, 0, 0.2)";
                            };

                            const subBorder =
                                subIdx < visibleRecords.length - 1
                                    ? "1px dashed rgba(255, 255, 255, 0.1)"
                                    : "1px solid rgba(255, 255, 255, 0.12)";

                            const subPnlPct =
                                    isSaving || isStock || isCrypto
                                        ? r.colCPnlPct
                                        : r.costValue > 0
                                        ? (r.actualPnl / r.costValue) * 100
                                        : 0,
                                isSubPositive = r.actualPnl > 0,
                                isSubZero = 0 === r.actualPnl,
                                execDateObj = parseDate(r.entryDate),
                                subExecDateStr = execDateObj ? formatNoYearDate(execDateObj) : "-",
                                cleanedDetailNote = cleanNoteText(r.note, r.status),
                                shortKeyword = getShortLogKeyword(cleanedDetailNote),
                                subAssetLabel = isSaving ? r.symbol : cleanedDetailNote;

                            let subVolumePriceHTML = "";
                            if (isSaving) {
                                subVolumePriceHTML = `<div class="val-primary">${r.volume} Mos</div>`;
                            } else {
                                const rawPrice = r.execPrice || r.entryPrice || 0,
                                    subPriceDisplay = isCrypto
                                        ? "$" + formatCryptoPrice(rawPrice)
                                        : isStock
                                        ? formatStockPrice(rawPrice)
                                        : rawPrice.toLocaleString();
                                subVolumePriceHTML = `<div class="val-primary">${r.volume.toLocaleString()}</div><div class="val-secondary">${subPriceDisplay}</div>`;
                            }

                            let subEndDateHTML = "";
                            if (isSaving) {
                                let subEndObj = null;
                                const termMos = parseInt(r.volume, 10);
                                if (execDateObj && termMos > 0) {
                                    subEndObj = new Date(execDateObj.getFullYear(), execDateObj.getMonth() + termMos, execDateObj.getDate());
                                } else if (r.exitDate) {
                                    subEndObj = parseDate(r.exitDate);
                                }
                                if (subEndObj && !isNaN(subEndObj)) {
                                    subEndDateHTML = `<div class="val-secondary">${formatNoYearDate(subEndObj)}</div>`;
                                }
                            }

                            const assetBadgeText = isSaving ? r.symbol : shortKeyword,
                                badgeHtml = orderTypeBadge(assetBadgeText) + " ";

                            logTr.innerHTML = `
                                <td class="sub-indent" style="padding-left: 28px;">
                                    <div class="asset-cell">
                                        <span style="color: var(--text-muted); flex-shrink: 0;"><i class="bi bi-arrow-return-right"></i></span>
                                        <span class="val-primary" style="font-size: 11px; display: flex; align-items: center; gap: 6px;">
                                            ${badgeHtml}
                                            ${isStock ? `<span class="sub-symbol" style="font-weight:600; color: var(--text-primary);">${group.symbol}</span>` : ""}
                                            <span class="full-log-text">${subAssetLabel}</span>
                                        </span>
                                    </div>
                                </td>
                                <td><div class="val-primary">${subExecDateStr}</div>${subEndDateHTML}</td>
                                <td>${subVolumePriceHTML}</td>
                                <td>
                                    <div class="val-secondary" style="color: ${isSubZero ? "var(--text-secondary)" : isSubPositive ? "var(--teal-primary)" : "var(--pink-primary)"}; font-weight: 700;">${r.actualPnl ? formatPnlValue(r.actualPnl) : ""}</div>
                                    <div class="val-secondary" style="color: ${isSubZero ? "var(--text-secondary)" : isSubPositive ? "var(--teal-primary)" : "var(--pink-primary)"};">${subPnlPct ? formatPnlPct(subPnlPct) : ""}</div>
                                </td>
                                <td>
                                    <div class="val-secondary" style="font-weight: 700; color: var(--text-primary);">${r.costValue ? formatShortNumber(r.costValue) : ""}</div>
                                    <div class="val-secondary">${r.marketValue ? formatShortNumber(r.marketValue) : ""}</div>
                                </td>
                            `;
                            tbody.appendChild(logTr);

                            logTr.querySelectorAll("td").forEach(td => {
                                td.style.setProperty("border-bottom", subBorder, "important");
                            });
                        });
                    }
                }
            }
        });
    });

    // Sort lại main row của STOCK theo ngày close (open thì theo ngày entry)
    (function sortStockMainRows() {
        if (!tbody) return;
        const stockMains = Array.from(tbody.querySelectorAll("tr.main-row")).filter(tr =>
            (tr.getAttribute("data-category-key") || "").toLowerCase().includes("stock")
        );
        if (stockMains.length < 2) return;

        const blocks = stockMains.map(tr => {
            const rows = [tr];
            let next = tr.nextElementSibling;
            while (next && !next.classList.contains("main-row")) {
                rows.push(next);
                next = next.nextElementSibling;
            }
            return { ts: parseInt(tr.getAttribute("data-sort-ts"), 10) || 0, rows: rows };
        });

        const placeholder = document.createComment("stock-block");
        tbody.insertBefore(placeholder, blocks[0].rows[0]);

        blocks.sort((a, b) => b.ts - a.ts);

        const frag = document.createDocumentFragment();
        blocks.forEach(b => b.rows.forEach(r => frag.appendChild(r)));
        tbody.insertBefore(frag, placeholder);
        placeholder.remove();
    })();

    if (hasForexInView && null !== window.forexNavBalance && void 0 !== window.forexNavBalance) {
        activeMarketValVnd += window.forexNavBalance;
    }
    if (typeof renderActivePositionsStat === "function") {
        renderActivePositionsStat(activePositions, activeIcons);
    }

    var balances,
        pnls,
        CAT_KEY_DISPLAY,
        donutValues = {},
        donutPnls = {},
        donutCosts = {},
        donutIcons = {},
        donutHasActive = {},
        CAT_ICONS = {
            Stock: A("cat-stock"),
            Saving: A("cat-saving"),
            Crypto: A("cat-crypto"),
            Forex: A("cat-forex")
        };

    (window.currentPortfolioGroups || []).forEach(function (group) {
        var cat = group.accountType || "Other",
            isStock = "stock" === cat.toLowerCase(),
            isCrypto = "crypto" === cat.toLowerCase(),
            isForex = "forex" === cat.toLowerCase(),
            isSaving = "saving" === cat.toLowerCase(),
            isOngoing = group.status.toLowerCase().includes("on-going"),
            mainRec = isStock || isCrypto || isForex || isSaving ? group.mainRecord : null,
            val = mainRec
                ? mainRec.marketValue
                : (group.records || []).reduce(function (a, r) {
                      return a + (r.marketValue || 0);
                  }, 0) + ((group.mainRecord && group.mainRecord.marketValue) || 0),
            pnl = mainRec
                ? mainRec.actualPnl
                : (group.records || []).reduce(function (a, r) {
                      return a + (r.actualPnl || 0);
                  }, 0) + ((group.mainRecord && group.mainRecord.actualPnl) || 0),
            cost = mainRec
                ? mainRec.costValue
                : (group.records || []).reduce(function (a, r) {
                      return a + (r.costValue || 0);
                  }, 0) + ((group.mainRecord && group.mainRecord.costValue) || 0);
        if (isOngoing) {
            donutValues[cat] = (donutValues[cat] || 0) + val;
            donutHasActive[cat] = !0;
        } else if (!(cat in donutHasActive)) {
            donutHasActive[cat] = !1;
        }
        donutPnls[cat] = (donutPnls[cat] || 0) + pnl;
        donutCosts[cat] = (donutCosts[cat] || 0) + cost;
        if (!donutIcons[cat]) donutIcons[cat] = CAT_ICONS[cat] || "";
    });

    if (window.navCategoryBalances) {
        balances = window.navCategoryBalances;
        pnls = window.navCategoryPnls;
        CAT_KEY_DISPLAY = { FOREX: "Forex", CRYPTO: "Crypto", STOCK: "Stock", GOLD: "Gold", SAVING: "Saving" };
        Object.keys(balances).forEach(function (k) {
            var dispName = CAT_KEY_DISPLAY[k] || k.charAt(0) + k.slice(1).toLowerCase();
            donutValues[dispName] = balances[k];
            donutHasActive[dispName] = !0;
            if (!donutIcons[dispName]) donutIcons[dispName] = CAT_ICONS[dispName] || "";
        });
        if (pnls) {
            Object.keys(pnls).forEach(function (k) {
                var dispName = CAT_KEY_DISPLAY[k] || k.charAt(0) + k.slice(1).toLowerCase();
                donutPnls[dispName] = pnls[k];
            });
        }
    }

    var donutTotal = Object.values(donutValues).reduce(function (s, v) {
            return s + v;
        }, 0),
        navTotalBalVnd = donutTotal,
        navTotalPnlVnd = Object.values(donutPnls).reduce(function (s, v) {
            return s + v;
        }, 0),
        navTotalCostVnd = Object.values(donutCosts).reduce(function (s, v) {
            return s + v;
        }, 0);
    var balEl = document.getElementById("total-profit-bal");
    if (balEl) balEl.textContent = navTotalBalVnd.toLocaleString() + "₫";
    var valEl = document.getElementById("total-profit-val");
    if (valEl) valEl.textContent = fmtPnl(navTotalPnlVnd);

    var navOverallPct = navTotalCostVnd > 0 ? (navTotalPnlVnd / navTotalCostVnd) * 100 : 0,
        badgeEl = document.getElementById("total-profit-badge");
    if (badgeEl) {
        badgeEl.textContent = formatPnlPct(navOverallPct);
        badgeEl.className = "badge-pill " + (navTotalPnlVnd >= 0 ? "badge-teal" : "badge-pink");
    }

    if (typeof renderNavDonut === "function") {
        renderNavDonut(donutValues, donutPnls, donutIcons, donutTotal, donutHasActive, donutCosts);
    }
}

    function formatCleanShortNumber(val){if(null==val||isNaN(val))return"0";var absVal=Math.abs(val);return absVal>=1e6?(val/1e6).toFixed(1).replace(/\.?0+$/,"")+"M":absVal>=1e3?(val/1e3).toFixed(1).replace(/\.?0+$/,"")+"K":val.toLocaleString()}function formatPreciseShortNumber(val){if(null==val||isNaN(val))return"0";var absVal=Math.abs(val);return absVal>=1e6?(val/1e6).toFixed(3)+"M":absVal>=1e3?(val/1e3).toFixed(3)+"K":val.toLocaleString()}

    function renderActiveChartCards(portfolioGroups) {
        const barsContainer = document.getElementById('chart-bars-container');
        const groupContainer = document.getElementById('group-summary-blocks-container');
        const leftLoading = document.getElementById('chart-left-loading');
        const rightLoading = document.getElementById('chart-right-loading');

        if (!barsContainer || !groupContainer) return;

        if (leftLoading) leftLoading.style.display = 'flex';
        if (rightLoading) rightLoading.style.display = 'flex';

        if (!document.getElementById('chart-anim-styles')) {
            const styleEl = document.createElement('style');
            styleEl.id = 'chart-anim-styles';
            styleEl.innerHTML = `
                @keyframes fadeInUp {
                    from {
                        opacity: 0;
                        transform: translateY(15px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }
            `;
            document.head.appendChild(styleEl);
        }

        setTimeout(() => {
            barsContainer.innerHTML = '';
            groupContainer.innerHTML = '';

            const activeFilter = (typeof portfolioFilters !== 'undefined' && portfolioFilters.asset) ? portfolioFilters.asset.toLowerCase() : 'all';
            const isForexFilteredOut = activeFilter !== 'all' && activeFilter !== 'forex' && activeFilter !== 'on-going';
            const hasForexNav = !isForexFilteredOut && window.forexNavBalance && window.forexNavBalance > 0;

            const activeItems = portfolioGroups.filter(g => {
                if (!isGroupOngoing(g)) return false;
                if (activeFilter === 'all' || activeFilter === 'on-going') return true;
                return (g.accountType || '').toLowerCase() === activeFilter;
            });

            // -----------------------------------------------------------------
            // 1. LEFT COLUMN CHART
            // -----------------------------------------------------------------
            const rawColumnMap = {};
            // In the overview, every account type collapses into one bar (Forex is covered by the NAV bar when available).
            const consolidate = activeFilter === 'all' || activeFilter === 'on-going';
            const CONSOLIDATED_SYMBOL = { saving: 'SAVING', stock: 'STOCK', forex: 'FX' };

            activeItems.forEach(item => {
                const typeLower = (item.accountType || '').toLowerCase();
                const consolidatedSymbol = consolidate ? CONSOLIDATED_SYMBOL[typeLower] : null;
                if (consolidatedSymbol === 'FX' && hasForexNav) return;

                const groupingKey = consolidatedSymbol || item.symbol || 'UNKNOWN';
                const costVal = item.mainRecord ? (item.mainRecord.costValue || 0) : (item.records || []).reduce((acc, r) => acc + (r.costValue || 0), 0);
                const marketVal = item.mainRecord ? (item.mainRecord.marketValue || 0) : (item.records || []).reduce((acc, r) => acc + (r.marketValue || 0), 0);
                const pnlVal = marketVal > 0 ? (marketVal - costVal) : (item.mainRecord ? (item.mainRecord.actualPnl || 0) : (item.records || []).reduce((acc, r) => acc + (r.actualPnl || 0), 0));

                if (!rawColumnMap[groupingKey]) {
                    rawColumnMap[groupingKey] = { symbol: consolidatedSymbol || item.symbol, accountType: item.accountType || '', iconUrls: [], cost: 0, pnl: 0 };
                }
                rawColumnMap[groupingKey].cost += costVal;
                rawColumnMap[groupingKey].pnl += pnlVal;

                const targetIcon = item.iconUrl || iconForAccountType(item.accountType);
                if (targetIcon && targetIcon.trim().startsWith('http') && !rawColumnMap[groupingKey].iconUrls.includes(targetIcon)) {
                    rawColumnMap[groupingKey].iconUrls.push(targetIcon);
                }
            });

            const displayColumnItems = Object.values(rawColumnMap);

            if (hasForexNav) {
                const forexPnl = (window.navCategoryPnls && window.navCategoryPnls.FOREX) ? window.navCategoryPnls.FOREX : 0;
                displayColumnItems.push({
                    symbol: 'FX',
                    accountType: 'Forex',
                    iconUrls: [ACCOUNT_TYPE_ICONS.Forex],
                    cost: window.forexNavBalance,
                    pnl: forexPnl
                });
            }

            let totalActiveInvested = displayColumnItems.reduce((s, i) => s + i.cost, 0);
            let totalActivePnl = displayColumnItems.reduce((s, i) => s + i.pnl, 0);

            const overallPnlPct = totalActiveInvested > 0 ? (totalActivePnl / totalActiveInvested) * 100 : 0;
            const pnlColorStyle = overallPnlPct >= 0 ? '#00bfa5' : '#f472b6';

            let chartParentPanel = barsContainer.closest('.chart-panel-card');
            if (chartParentPanel) {
                chartParentPanel.style.height = 'auto';
                let oldHeader = chartParentPanel.querySelector('.chart-top-header');
                if (oldHeader) oldHeader.remove();
            }

            if (displayColumnItems.length === 0) {
                barsContainer.innerHTML = '<div style="color: #8b949e; font-size: 12px; margin: auto;">No active positions</div>';
            } else {
                let maxGlobalVal = 1;
                displayColumnItems.forEach(item => {
                    if ((item.cost || 0) > maxGlobalVal) maxGlobalVal = item.cost;
                    if (Math.abs(item.pnl || 0) > maxGlobalVal) maxGlobalVal = Math.abs(item.pnl);
                });

                barsContainer.style.cssText = 'display: flex; justify-content: space-around; align-items: flex-end; height: 215px; overflow: visible; padding-top: 28px; width: 100%; box-sizing: border-box; position: relative;';

                displayColumnItems.forEach((item, idx) => {
                    const safeCost = item.cost || 0;
                    const safePnl = item.pnl || 0;
                    const itemPnlPct = safeCost > 0 ? (safePnl / safeCost) * 100 : 0;
                    const isNegativePnl = safePnl < 0;
                    const itemPnlColor = isNegativePnl ? '#f472b6' : '#00bfa5';

                    const toPct = (v) => v > 0 ? Math.max(1.5, (v / maxGlobalVal) * 75) : 0;
                    const costPct = toPct(safeCost);
                    const pnlPct = toPct(Math.abs(safePnl));

                    const tallestBarPct = Math.max(costPct, pnlPct);
                    const labelBottomPct = Math.max(28, tallestBarPct + 20);

                    const barGroup = document.createElement('div');
                    barGroup.style.cssText = `
                        display: flex; 
                        flex-direction: column; 
                        align-items: center; 
                        justify-content: flex-end; 
                        height: 100%; 
                        flex-shrink: 0; 
                        position: relative; 
                        width: 38px;
                        cursor: pointer;
                        transition: transform 0.2s ease, filter 0.2s ease;
                        animation: fadeInUp 0.4s ease forwards;
                        opacity: 0;
                        animation-delay: ${idx * 0.05}s;
                    `;

                    barGroup.onmouseover = () => {
                        barGroup.style.transform = 'translateY(-4px) scale(1.04)';
                        barGroup.style.filter = 'brightness(1.2)';
                    };
                    barGroup.onmouseout = () => {
                        barGroup.style.transform = 'translateY(0) scale(1)';
                        barGroup.style.filter = 'brightness(1)';
                    };

                    // Label hiển thị PnL % và PnL Amount ở ₫ỈNH cột
                    const topLabelWrap = document.createElement('div');
                    topLabelWrap.style.cssText = `position: absolute; bottom: ${labelBottomPct}%; display: flex; flex-direction: column; align-items: center; z-index: 10; text-align: center; width: 64px; left: 50%; transform: translateX(-50%); pointer-events: none;`;
                    topLabelWrap.innerHTML = `
                        <div style="font-size: 13.5px; color: ${itemPnlColor}; font-weight: 800; line-height: 1.1; text-shadow: 0 1px 3px rgba(0,0,0,0.9);">${itemPnlPct >= 0 ? '+' : ''}${itemPnlPct.toFixed(1)}%</div>
                        <div style="font-size: 9px; color: ${itemPnlColor}; font-weight: 700; margin-top: 1px; text-shadow: 0 1px 2px rgba(0,0,0,0.9);">${formatPnlValue(safePnl)}</div>
                    `;

                    // Tăng margin-bottom ₫ể chừa khoảng trống cho Invested Amount hiển thị phía dưới cột
                    const barsRow = document.createElement('div');
                    barsRow.style.cssText = 'position: relative; width: 14px; height: 165px; flex-shrink: 0; margin-bottom: 34px;';

                    const layeredBar = (heightPct, c1, c2, c3, z) => `
                        <div style="position: absolute; bottom: 0; left: 0; width: 14px; height: ${heightPct}%; border-radius: 5px; overflow: hidden; display: flex; flex-direction: column; background: ${c3}; z-index: ${z};">
                            <div style="flex: 1; background: ${c1};"></div>
                            <div style="flex: 1; background: ${c2};"></div>
                            <div style="flex: 1; background: ${c3};"></div>
                        </div>`;

                    const investedLayer = costPct > 0 ? layeredBar(costPct, '#a78bfa', '#8b5cf6', '#6d28d9', costPct >= pnlPct ? 1 : 2) : '';
                    const pnlLayer = pnlPct > 0 ? (isNegativePnl
                        ? layeredBar(pnlPct, '#f472b6', '#ec4899', '#db2777', pnlPct > costPct ? 1 : 2)
                        : layeredBar(pnlPct, '#fde047', '#facc15', '#eab308', pnlPct > costPct ? 1 : 2)) : '';

                    barsRow.innerHTML = investedLayer + pnlLayer;

                    // CHUYỂN INVESTED AMOUNT XUỐNG DƯỚI CỘT, NGAY TRÊN ICON FOOTER
                    const bottomInvestedWrap = document.createElement('div');
                    bottomInvestedWrap.style.cssText = 'position: absolute; bottom: 20px; font-size: 8px; color: #94a3b8; font-weight: 700; text-align: center; width: 64px; left: 50%; transform: translateX(-50%); pointer-events: none; z-index: 10; line-height: 1;';
                    bottomInvestedWrap.textContent = formatCleanShortNumber(safeCost);

                    const iconFooter = document.createElement('div');
                    iconFooter.style.cssText = 'position: absolute; bottom: 0px; width: 22px; height: 18px; display: flex; align-items: center; justify-content: center; z-index: 5;';

                    if (item.iconUrls && item.iconUrls.length > 1) {
                        iconFooter.innerHTML = `
                            <div style="position: relative; width: 22px; height: 16px;">
                                <div style="position: absolute; left: 0; top: 0; width: 14px; height: 14px; border-radius: 50%; background-image: url('${item.iconUrls[0]}'); background-size: cover; background-position: center; border: 1px solid rgb(var(--k-22-27-34));"></div>
                                <div style="position: absolute; right: 0; top: 0; width: 14px; height: 14px; border-radius: 50%; background-image: url('${item.iconUrls[1]}'); background-size: cover; background-position: center; border: 1px solid rgb(var(--k-22-27-34));"></div>
                            </div>
                        `;
                    } else if (item.iconUrls && item.iconUrls.length === 1) {
                        iconFooter.innerHTML = `<div style="width: 16px; height: 16px; border-radius: 50%; background-image: url('${item.iconUrls[0]}'); background-size: cover; background-position: center; background-color: rgb(var(--k-33-38-45));"></div>`;
                    } else {
                        iconFooter.innerHTML = `<div style="width: 16px; height: 16px; border-radius: 50%; background: rgb(var(--k-33-38-45)); color: rgb(var(--k-255-255-255)); font-size: 7px; display: flex; align-items: center; justify-content: center; font-weight: bold;">${(item.symbol || '?').slice(0, 3)}</div>`;
                    }

                    barGroup.appendChild(topLabelWrap);
                    barGroup.appendChild(barsRow);
                    barGroup.appendChild(bottomInvestedWrap);
                    barGroup.appendChild(iconFooter);
                    barsContainer.appendChild(barGroup);
                });
            }

            // -----------------------------------------------------------------
            // 2. RIGHT GROUP CARDS
            // -----------------------------------------------------------------
            const catMap = {};
            const catPnlMap = {};
            const catInvestedMap = {};
            const savingDetailRecords = [];
            
            const catSymbols = {};

            portfolioGroups.forEach(g => {
                const isSaving = (g.accountType || '').toLowerCase() === 'saving';
                const isOngoing = isGroupOngoing(g);
                if (isOngoing) {
                    const cat = g.accountType || 'Saving';
                    const val = g.mainRecord ? g.mainRecord.marketValue : (g.records || []).reduce((acc, r) => acc + (r.marketValue || 0), 0);
                    const cost = g.mainRecord ? g.mainRecord.costValue : (g.records || []).reduce((acc, r) => acc + (r.costValue || 0), 0);
                    const pnl = g.mainRecord ? g.mainRecord.actualPnl : (g.records || []).reduce((acc, r) => acc + (r.actualPnl || 0), 0);
                    
                    catMap[cat] = (catMap[cat] || 0) + val;
                    catInvestedMap[cat] = (catInvestedMap[cat] || 0) + cost;
                    catPnlMap[cat] = (catPnlMap[cat] || 0) + pnl;
                    (catSymbols[cat] = catSymbols[cat] || []).push({
                        symbol: cat.toLowerCase() === 'forex' ? getForexDisplaySymbol(g.symbol) : g.symbol,
                        pnl: pnl || 0,
                        iconUrl: g.iconUrl || ''
                    });

                    // Collect each still-active savings deposit for the detail list
                    if (isSaving) {
                        (g.records || []).forEach(r => {
                            const sDate = parseDate(r.entryDate);
                            const term = parseInt(r.volume, 10);
                            const eDate = getSavingEndDate(r);
                            const today = new Date();
                            if (eDate && eDate.getTime() < today.getTime()) return; // already matured
                            const daysLeft = eDate ? Math.ceil((eDate.getTime() - today.getTime()) / 86400000) : null;
                            const rCost = r.costValue || 0;
                            const rVal = r.marketValue || 0;
                            const rPnl = rVal > 0 ? (rVal - rCost) : (r.actualPnl || 0);
                            savingDetailRecords.push({
                                bank: g.symbol || g.name || 'Saving',
                                iconUrl: g.iconUrl || ACCOUNT_TYPE_ICONS.Saving,
                                startDate: sDate,
                                endDate: eDate,
                                termMonths: term > 0 ? term : null,
                                daysLeft: daysLeft,
                                cost: rCost,
                                value: rVal,
                                pnl: rPnl,
                                // Annualised yield derived from actual interest / principal / term
                                rate: (rCost > 0 && term > 0) ? ((rPnl / rCost) * (12 / term) * 100) : null
                            });
                        });
                    }
                }
            });

            savingDetailRecords.sort((a, b) => {
                if (a.daysLeft === null) return 1;
                if (b.daysLeft === null) return -1;
                return a.daysLeft - b.daysLeft;
            });

            if (!isForexFilteredOut && window.forexNavBalance && window.forexNavBalance > 0) {
                catMap['Forex'] = window.forexNavBalance;
                catInvestedMap['Forex'] = window.forexNavBalance;
                catPnlMap['Forex'] = window.navCategoryPnls && window.navCategoryPnls.FOREX ? window.navCategoryPnls.FOREX : 0;
            }

            const grandTotalVal = Object.keys(catMap).reduce((a, b) => a + catMap[b], 0);

            const activeCategories = Object.keys(catMap)
                .filter(k => {
                    if (activeFilter === 'all' || activeFilter === 'on-going') return true;
                    return k.toLowerCase() === activeFilter;
                })
                .map(k => ({
                    name: k,
                    val: catMap[k],
                    cost: catInvestedMap[k] || 0,
                    pnl: catPnlMap[k] || 0,
                    pct: grandTotalVal > 0 ? Math.round((catMap[k] / grandTotalVal) * 100) : 0
                }))
                .filter(c => c.val > 0 || c.pnl !== 0)
                .sort((a, b) => {
                    const aSaving = a.name.toLowerCase() === 'saving' ? 1 : 0;
                    const bSaving = b.name.toLowerCase() === 'saving' ? 1 : 0;
                    if (aSaving !== bSaving) return aSaving - bSaving;
                    return b.val - a.val;
                });

            const blockColors = { 
                Stock: '#7ee8a8',
                Saving: '#a78bfa',
                Forex: '#38bdf8',
                Crypto: '#facc15'
            };

            const cardGradientMap = {
                Stock: 'linear-gradient(135deg, rgba(126, 232, 168, 0.45), rgba(6, 78, 59, 0.22))',
                Saving: 'linear-gradient(135deg, rgba(167, 139, 250, 0.45), rgba(88, 28, 135, 0.22))',
                Forex: 'linear-gradient(135deg, rgba(56, 189, 248, 0.45), rgba(12, 74, 110, 0.22))',
                Crypto: 'linear-gradient(135deg, rgba(250, 204, 21, 0.45), rgba(113, 63, 18, 0.22))'
            };

            groupContainer.style.cssText = 'background: rgb(var(--k-15-23-42)); border: 1px solid rgba(var(--k-255-255-255),0.08); border-radius: 20px; padding: 10px; display: flex; flex-direction: column; gap: 6px; justify-content: space-between; overflow: hidden; box-sizing: border-box; height: 100%;';

            const totalHeaderHtml = `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 0 4px 4px 4px; border-bottom: 1px solid rgba(var(--k-255-255-255),0.08); flex-shrink: 0;">
                    <span style="font-size: 9px; color: #9ca3af; font-weight: 700; text-transform: uppercase;">Active Total</span>
                    <span style="font-size: 13px; color: rgb(var(--k-255-255-255)); font-weight: 800;">${fmtBalance(totalActiveInvested)}</span>
                </div>
            `;
            groupContainer.innerHTML = totalHeaderHtml;

            if (activeCategories.length === 0) {
                const emptyDiv = document.createElement('div');
                emptyDiv.style.cssText = 'color: #9ca3af; font-size: 12px; text-align: center; padding: 16px;';
                emptyDiv.textContent = 'No active categories';
                groupContainer.appendChild(emptyDiv);
            } else {
                activeCategories.forEach(cat => {
                    const fillColor = blockColors[cat.name] || '#cbd5e1';
                    const cardGradient = cardGradientMap[cat.name] || 'linear-gradient(135deg, rgba(255, 255, 255, 0.1), rgba(255, 255, 255, 0.02))';
                    const iconUrl = ACCOUNT_TYPE_ICONS[cat.name] || '';
                    const pnlColor = cat.pnl >= 0 ? '#2dd4bf' : '#fb7185';
                    const investedProportion = Math.max(18, Math.min(100, cat.pct));

                    const catPnlPct = cat.cost > 0 ? (cat.pnl / cat.cost) * 100 : 0;
                    const formattedCatPnlPct = `${catPnlPct >= 0 ? '+' : ''}${catPnlPct.toFixed(1)}%`;

                    const isCardSelected = activeFilter === cat.name.toLowerCase();

                    // PnL of each active symbol in this category (largest moves first, max 4 shown)
                    const symbols = (catSymbols[cat.name] || []).slice().sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl));
                    const symbolChipsHtml = symbols.length ? `
                        <div style="display: flex; flex-wrap: wrap; gap: 2px 8px; margin-top: 2px;">
                            ${symbols.slice(0, 4).map(c => `<span style="display: inline-flex; align-items: center; gap: 3px; font-size: 9px; font-weight: 700; color: rgb(var(--k-203-213-225));">${(c.iconUrl && /^(https?:|data:)/.test(c.iconUrl.trim())) ? `<span style="width: 13px; height: 13px; border-radius: 50%; flex-shrink: 0; background: url('${c.iconUrl.trim().replace(/'/g, '%27')}') center/cover rgb(var(--k-33-38-45));"></span>` : `<span style="width: 13px; height: 13px; border-radius: 50%; flex-shrink: 0; background: rgb(var(--k-33-38-45)); color: #fff; font-size: 6px; display: inline-flex; align-items: center; justify-content: center;">${String(c.symbol || '').slice(0, 2).toUpperCase()}</span>`}${c.symbol} <span style="color: ${c.pnl >= 0 ? '#2dd4bf' : '#fb7185'};">${c.pnl ? (c.pnl > 0 ? '+' : '') + formatCleanShortNumber(c.pnl) : '-'}</span></span>`).join('')}
                            ${symbols.length > 4 ? `<span style="font-size: 9px; font-weight: 700; color: #94a3b8;">+${symbols.length - 4}</span>` : ''}
                        </div>` : '';

                    const card = document.createElement('div');
                    card.style.cssText = `
                        background: ${cardGradientMap[cat.name] || cardGradient}; 
                        border: ${isCardSelected ? `2px solid ${fillColor}` : `1px solid ${fillColor}66`};
                        border-radius: 14px; 
                        position: relative;
                        overflow: hidden;
                        padding: 8px 12px; 
                        display: flex; 
                        flex-direction: column; 
                        justify-content: space-between; 
                        box-shadow: ${isCardSelected ? `0 0 18px ${fillColor}66, inset 0 0 10px${fillColor}33` : '0 6px 20px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.35)'}; 
                        backdrop-filter: blur(14px);
                        -webkit-backdrop-filter: blur(14px);
                        cursor: pointer; 
                        transition: all 0.2s ease; 
                        flex: 1; 
                        box-sizing: border-box;
                    `;

                    card.onmouseover = () => {
                        card.style.transform = 'translateY(-2px)';
                        card.style.borderColor = fillColor;
                        card.style.boxShadow = `0 6px 20px rgba(0,0,0,0.35), 0 0 12px ${fillColor}33`;
                    };
                    card.onmouseout = () => {
                        card.style.transform = 'translateY(0)';
                        card.style.borderColor = isCardSelected ? fillColor : 'rgba(255, 255, 255, 0.12)';
                        card.style.boxShadow = isCardSelected ? `0 0 18px ${fillColor}66` : '0 4px 15px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.12)';
                    };

                    const isSavingCard = cat.name.toLowerCase() === 'saving';

                    card.onclick = function() {
                        if (isSavingCard && savingDetailRecords.length > 0) {
                            openSavingDetailModal(savingDetailRecords, cat);
                            return;
                        }
                        if (typeof portfolioFilters !== 'undefined') {
                            const isSelected = portfolioFilters.asset === cat.name.toLowerCase();
                            portfolioFilters.asset = isSelected ? 'all' : cat.name.toLowerCase();
                            if (typeof applyPortfolioFiltersAndRender === 'function') {
                                applyPortfolioFiltersAndRender();
                            }
                            var icon = document.getElementById('asset-filter-icon');
                            if (icon) icon.classList.toggle('active-filter', !isSelected);
                        }
                    };

                    const humidityGlow = isCardSelected ? `
                        <div style="position: absolute; inset: 0; background: radial-gradient(circle at 50% 50%, ${fillColor}33 0%, transparent 70%); pointer-events: none; z-index: 1;"></div>
                    ` : '';

                    const waveOverlay = `
                        <div style="position: absolute; bottom: 0; left: 0; right: 0; height: ${investedProportion}%; background: ${fillColor}; opacity: 0.30; border-radius: 0 0 14px 14px; pointer-events: none; z-index: 1; filter: saturate(1.5);">
                            <svg viewBox="0 0 500 150" preserveAspectRatio="none" style="position: absolute; top: -10px; left: 0; width: 100%; height: 12px;">
                                <path d="M0,0 C150,90 350,-40 500,0 L500,150 L0,150 Z" fill="${fillColor}"></path>
                            </svg>
                        </div>
                    `;

                    card.innerHTML = `
                        ${humidityGlow}
                        ${waveOverlay}
                        <div style="position: relative; z-index: 2; color: rgb(var(--k-255-255-255)); height: 100%; display: flex; flex-direction: column; justify-content: space-between;">
                            <div style="display: flex; align-items: center; justify-content: space-between;">
                                <div style="display: flex; align-items: center; gap: 8px;">
                                    <div style="width: 22px; height: 22px; border-radius: 6px; background-image: url('${iconUrl}'); background-size: cover; background-position: center; background-color: rgba(var(--k-255-255-255),0.1); flex-shrink: 0; box-shadow: 0 2px 5px rgba(0,0,0,0.3);"></div>
                                    <div>
                                        <div style="font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.4px; color: rgb(var(--k-255-255-255)); text-shadow: 0 1px 3px rgba(0,0,0,0.8);">${cat.name} <span style="font-weight: 700; color: ${fillColor};">(${cat.pct}%)</span></div>
                                        <div style="font-size: 10.5px; font-weight: 600; color: rgb(var(--k-203-213-225)); margin-top: 1px;">Invested: ${formatPreciseShortNumber(cat.cost)}</div>
                                    </div>
                                </div>
                            </div>

                            <div style="display: flex; flex-direction: column; gap: 2px; border-top: 1px solid rgba(var(--k-255-255-255),0.12); padding-top: 4px; margin-top: 4px;">
                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                    <span style="font-size: 9px; font-weight: 700; color: #94a3b8; text-transform: uppercase;">P/L</span>
                                    <div style="display: flex; align-items: center; gap: 6px;">
                                        <span style="font-size: 10.5px; font-weight: 700; color: ${pnlColor}; text-shadow: 0 1px 2px rgba(0,0,0,0.8);">${formattedCatPnlPct}</span>
                                        <span style="font-size: 13.5px; font-weight: 800; color: ${pnlColor}; text-shadow: 0 1px 3px rgba(0,0,0,0.8);">${formatPnlValue(cat.pnl)}</span>
                                    </div>
                                </div>
                                <div style="display: flex; justify-content: space-between; align-items: center;">
                                    <span style="font-size: 9px; font-weight: 700; color: #94a3b8; text-transform: uppercase;">VAL</span>
                                    <span style="font-size: 13px; font-weight: 800; color: rgb(var(--k-255-255-255)); text-shadow: 0 1px 3px rgba(0,0,0,0.8);">${fmtBalance(cat.val)}</span>
                                </div>
                                ${symbolChipsHtml}
                            </div>
                        </div>
                    `;
                    groupContainer.appendChild(card);
                });
            }

            if (chartParentPanel) {
                let legendFooter = chartParentPanel.querySelector('.chart-bottom-legend');
                if (!legendFooter) {
                    legendFooter = document.createElement('div');
                    legendFooter.className = 'chart-bottom-legend';
                    chartParentPanel.appendChild(legendFooter);
                }
                legendFooter.style.cssText = 'display: flex; justify-content: space-between; align-items: center; padding: 6px 4px 0 4px; flex-shrink: 0;';
                legendFooter.innerHTML = `
                    <div style="display: flex; gap: 12px; font-size: 9px; color: #8b949e; font-weight: 600;">
                        <span style="display: flex; align-items: center; gap: 3px;"><span style="width: 6px; height: 6px; background: #8b5cf6; border-radius: 50%;"></span> Invested</span>
                        <span style="display: flex; align-items: center; gap: 3px;"><span style="width: 6px; height: 6px; background: #facc15; border-radius: 50%;"></span> PnL</span>
                    </div>
                    <div style="font-size: 11px; font-weight: 700; color: ${pnlColorStyle}; background: rgba(var(--k-255-255-255),0.06); padding: 2px 8px; border-radius: 10px;">
                        ${overallPnlPct >= 0 ? '+' : ''}${overallPnlPct.toFixed(1)}%
                    </div>
                `;
            }

            if (leftLoading) leftLoading.style.display = 'none';
            if (rightLoading) rightLoading.style.display = 'none';
        }, 150);
    }
    
    function openSavingDetailModal(records, cat) {
        const backdrop = document.getElementById('modalBackdrop');
        const title = document.getElementById('modalTitle');
        const body = document.getElementById('modalBody');
        if (!backdrop || !title || !body) return;

        const modalContent = backdrop.querySelector('.modal-content') || backdrop.firstElementChild;
        if (modalContent) {
            modalContent.style.width = '560px';
            modalContent.style.maxWidth = '92%';
            modalContent.style.padding = '20px';
            modalContent.style.maxHeight = '80vh';
            modalContent.style.display = 'flex';
            modalContent.style.flexDirection = 'column';
            modalContent.style.boxSizing = 'border-box';
        }

        const ACCENT = '#a78bfa';
        const fmtMoney = v => (typeof formatPreciseShortNumber === 'function') ? formatPreciseShortNumber(v) : String(v);
        const fmtPnl = v => (typeof formatPnlValue === 'function') ? formatPnlValue(v) : String(v);
        const fmtDate = d => d instanceof Date && !isNaN(d)
            ? `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
            : '—';

        const totalCost = records.reduce((s, r) => s + (r.cost || 0), 0);
        const totalVal = records.reduce((s, r) => s + (r.value || 0), 0);
        const totalPnl = records.reduce((s, r) => s + (r.pnl || 0), 0);

        title.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
                <div style="display:flex; align-items:center; gap:10px;">
                    <div style="width:26px; height:26px; border-radius:7px; background-image:url('${A("cat-saving")}'); background-size:cover; background-position:center; background-color:rgba(255,255,255,0.1);"></div>
                    <div>
                        <div style="font-size:15px; font-weight:700; color:rgb(var(--k-248-249-250)); line-height:1.2;">Savings</div>
                        <div style="font-size:11px; color:#94a3b8; font-weight:500;">${records.length} active deposit${records.length > 1 ? "s" : ""}</div>
                    </div>
                </div>
                <button onclick="closeModal()" style="background:none; border:none; color:#94a3b8; cursor:pointer; font-size:18px; padding:0 2px;"><i class="bi bi-x-lg"></i></button>
            </div>
        `;

        const summaryHtml = `
            <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px; flex-shrink:0; margin-bottom:12px;">
                <div style="background:rgb(var(--k-30-34-43)); border-radius:10px; padding:8px 10px;">
                    <div style="font-size:9px; color:#94a3b8; font-weight:700; text-transform:uppercase; margin-bottom:2px;">Principal</div>
                    <div style="font-size:14px; color:rgb(var(--k-248-249-250)); font-weight:800;">${fmtMoney(totalCost)}</div>
                </div>
                <div style="background:rgb(var(--k-30-34-43)); border-radius:10px; padding:8px 10px;">
                    <div style="font-size:9px; color:#94a3b8; font-weight:700; text-transform:uppercase; margin-bottom:2px;">Value</div>
                    <div style="font-size:14px; color:rgb(var(--k-248-249-250)); font-weight:800;">${fmtMoney(totalVal)}</div>
                </div>
                <div style="background:rgb(var(--k-30-34-43)); border-radius:10px; padding:8px 10px;">
                    <div style="font-size:9px; color:#94a3b8; font-weight:700; text-transform:uppercase; margin-bottom:2px;">Interest</div>
                    <div style="font-size:14px; color:${totalPnl >= 0 ? '#2dd4bf' : '#fb7185'}; font-weight:800;">${fmtPnl(totalPnl)}</div>
                </div>
            </div>
        `;

        const rowsHtml = records.map(r => {
            const pnlColor = (r.pnl || 0) >= 0 ? '#2dd4bf' : '#fb7185';
            let badgeText = '';
            const badgeBg = 'rgba(96,165,250,0.16)', badgeColor = '#93c5fd';
            if (r.daysLeft !== null && r.daysLeft !== undefined) {
                badgeText = r.daysLeft <= 0 ? 'Matures today' : `${r.daysLeft} days left`;
            } else {
                badgeText = 'No fixed term';
            }
            const termText = r.termMonths ? `${r.termMonths} months` : 'Flexible';
            const rateBadge = (r.rate !== null && isFinite(r.rate))
                ? `<span style="font-size:11px; font-weight:700; padding:1px 6px; border-radius:6px; background:rgba(251,146,60,0.18); color:#fb923c; white-space:nowrap; flex-shrink:0;">${r.rate.toFixed(1)}%/year</span>`
                : '';

            // Progress bar kỳ hạn, nằm sát mép dưới card
            const sTime = r.startDate instanceof Date && !isNaN(r.startDate) ? r.startDate.getTime() : null;
            const eTime = r.endDate instanceof Date && !isNaN(r.endDate) ? r.endDate.getTime() : null;
            let progressHtml = '';
            if (sTime !== null && eTime !== null && eTime > sTime) {
                const pct = Math.min(100, Math.max(0, ((Date.now() - sTime) / (eTime - sTime)) * 100));
                const barColor = pct >= 90 ? '#fb923c' : '#60a5fa';
                progressHtml = `
                    <div style="position:absolute; left:0; right:0; bottom:0; height:3px; background:rgba(var(--k-255-255-255),0.07);">
                        <div style="height:100%; width:${pct.toFixed(1)}%; background:${barColor}; border-radius:0 2px 2px 0; transition:width 0.4s ease;"></div>
                    </div>`;
            }

            return `
                <div style="position:relative; background:rgb(var(--k-30-34-43)); border:1px solid rgba(167,139,250,0.18); border-radius:12px; padding:10px 12px 13px; overflow:hidden; display:flex; align-items:center; gap:10px;">
                    <div style="width:30px; height:30px; border-radius:8px; background-image:url('${r.iconUrl}'); background-size:cover; background-position:center; background-color:rgba(var(--k-255-255-255),0.08); flex-shrink:0;"></div>
                    <div style="flex:1; min-width:0;">
                        <div style="display:flex; align-items:center; gap:6px; margin-bottom:3px;">
                            <span style="font-size:13px; font-weight:700; color:rgb(var(--k-248-249-250)); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${r.bank}</span>
                            <span style="font-size:11px; font-weight:700; padding:1px 6px; border-radius:6px; background:${badgeBg}; color:${badgeColor}; white-space:nowrap; flex-shrink:0;">${badgeText}</span>
                            ${rateBadge}
                        </div>
                        <div style="font-size:10.5px; color:#94a3b8; font-weight:500;">${termText} · ${fmtDate(r.startDate)} → ${fmtDate(r.endDate)}</div>
                    </div>
                    <div style="text-align:right; flex-shrink:0;">
                        <div style="font-size:13.5px; font-weight:800; color:rgb(var(--k-248-249-250)); line-height:1.2;">${fmtMoney(r.cost)}</div>
                        <div style="font-size:12px; font-weight:700; color:${pnlColor};">${fmtPnl(r.pnl)}</div>
                    </div>
                    ${progressHtml}
                </div>
            `;
        }).join('');

        body.innerHTML = `
            ${summaryHtml}
            <div style="display:flex; flex-direction:column; gap:8px; overflow-y:auto; flex:1; padding-right:2px;">
                ${rowsHtml}
            </div>
            <button id="saving-filter-btn" style="margin-top:12px; flex-shrink:0; width:100%; padding:9px; background:rgba(167,139,250,0.14); border:1px solid ${ACCENT}55; border-radius:10px; color:${ACCENT}; font-weight:700; font-size:12.5px; cursor:pointer; font-family:'DM Sans',sans-serif;">Filter portfolio by Saving</button>
        `;

        const filterBtn = document.getElementById('saving-filter-btn');
        if (filterBtn) {
            filterBtn.onclick = () => {
                if (typeof closeModal === 'function') closeModal(); else backdrop.classList.remove('active');
                if (typeof portfolioFilters !== 'undefined') {
                    const isSelected = portfolioFilters.asset === 'saving';
                    portfolioFilters.asset = isSelected ? 'all' : 'saving';
                    if (typeof applyPortfolioFiltersAndRender === 'function') applyPortfolioFiltersAndRender();
                    const icon = document.getElementById('asset-filter-icon');
                    if (icon) icon.classList.toggle('active-filter', !isSelected);
                }
            };
        }

        backdrop.classList.add('active');
        backdrop.style.pointerEvents = 'auto';
    }

    function orderTypeBadge(orderType){const type=(orderType||"").toLowerCase();let bg="var(--bg-secondary)",color="var(--text-main)";return type.includes("buy")||type.includes("long")?(bg="rgba(0, 150, 136, 0.15)",color="#009688"):type.includes("sell")||type.includes("short")?(bg="rgba(236, 64, 122, 0.12);",color="#ec407a"):type.includes("dca")?(bg="rgba(3, 169, 244, 0.15)",color="#03a9f4"):type.includes("close")&&(bg="rgba(158, 158, 158, 0.15)",color="#9e9e9e"),`<span style="background: ${bg}; color: ${color}; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 600; text-transform: uppercase;">${orderType}</span>`}
    if (typeof window.navFullCategoryValueTotals === "undefined") {window.navFullCategoryValueTotals = {};}if (typeof window.forexNavBalance === "undefined") {window.forexNavBalance = null;}
    
    function fetchAllNavBalances(){var csvUrl="sheet://csv?output=csv&gid=311369594&t="+Date.now();return fetch(csvUrl,{cache:"no-store"}).then(function(response){if(!response.ok)throw new Error("HTTP "+response.status);return response.text()}).then(function(text){if(!text||text.trim().startsWith("<!DOCTYPE html>"))throw new Error("Received HTML instead of CSV.");for(var lines=text.split(/\r?\n/),balances={},pnls={},i=0;i<lines.length;i++){var currentLine=lines[i];if(currentLine&&"string"==typeof currentLine&&currentLine.trim()){var cols=currentLine.split(","),catKey=(cols[1]||"").trim().toUpperCase();if(catKey)if(-1!==["STOCK","CRYPTO","FOREX","GOLD"].indexOf(catKey)||-1!==catKey.indexOf("SAVING")){var bucketKey=-1!==catKey.indexOf("SAVING")?"SAVING":catKey,bal=parseFloat((cols[2]||"").replace(/[^0-9.-]+/g,""))||0;balances[bucketKey]=(balances[bucketKey]||0)+bal}var incomeLabel=(cols[5]||"").trim().toUpperCase();if(incomeLabel){var pnlKey="INTEREST"===incomeLabel?"SAVING":incomeLabel.replace(/\s*PNL$/,"").trim();if(-1!==["STOCK","CRYPTO","FOREX","GOLD","SAVING"].indexOf(pnlKey)){var pnlVal=parseFloat((cols[6]||"").replace(/[^0-9.-]+/g,""))||0;pnls[pnlKey]=(pnls[pnlKey]||0)+pnlVal}}}}return window.navCategoryBalances=balances,window.navCategoryPnls=pnls,window.forexNavBalance=void 0!==balances.FOREX?balances.FOREX:null,"function"==typeof applyPortfolioFiltersAndRender&&applyPortfolioFiltersAndRender(),balances}).catch(function(err){return console.error("NAV balance fetch error:",err),null})}function fetchForexNavBalance(){return fetchAllNavBalances()}
    function renderNavDonut(categoryValueTotals,categoryPnlTotals,categoryIconMap,totalValue,categoryHasActiveMap,categoryCostTotals){var statList=document.getElementById("nav-stat-list"),svg=document.getElementById("nav-donut-svg");if(statList&&svg){statList.innerHTML="",svg.innerHTML="",categoryHasActiveMap=categoryHasActiveMap||{},categoryCostTotals=categoryCostTotals||{};var categoryColorMap={saving:"#a78bfa",savings:"#a78bfa",crypto:"#facc15",forex:"#fff",stock:"#7ee8a8"},palette=["#facc15","#7ee8a8","#f472b6","#a5c8f0","#c084fc","#38bdf8"],categoryKeySet={};Object.keys(categoryValueTotals).forEach(function(cat){categoryKeySet[cat]=!0}),Object.keys(categoryPnlTotals).forEach(function(cat){categoryKeySet[cat]=!0});var categories=Object.keys(categoryKeySet).map(function(cat){return{name:cat,value:categoryValueTotals[cat]||0,pnl:categoryPnlTotals[cat]||0,cost:categoryCostTotals[cat]||0,icon:categoryIconMap[cat]||"",hasActive:!!categoryHasActiveMap[cat]}}).filter(function(c){return c.value>0||0!==c.pnl}).sort(function(a,b){return b.value-a.value});if(0!==categories.length){(categories=function(arr){if(!arr.length)return[];var n=arr.length,result=new Array(n),mid=Math.floor(n/2);result[mid]=arr[0];for(var l=mid-1,r=mid+1,i=1;i<n;i++)r<n&&(l<0||i%2==1)?result[r++]=arr[i]:result[l--]=arr[i];return result}(categories)).forEach(function(c,idx){var catName,index,key;c.color=(catName=c.name,index=idx,key=(catName||"").toString().trim().toLowerCase(),categoryColorMap.hasOwnProperty(key)?categoryColorMap[key]:palette[index%palette.length])});var rInner=45,currentDeg=270,uid="p"+Math.random().toString(36).slice(2,8),defs=document.createElementNS("http://www.w3.org/2000/svg","defs"),maxIdx=0;categories.forEach(function(c,i){c.value>categories[maxIdx].value&&(maxIdx=i)}),categories.forEach(function(cat,idx){var pat=document.createElementNS("http://www.w3.org/2000/svg","pattern");pat.setAttribute("id",uid+idx),pat.setAttribute("patternUnits","userSpaceOnUse"),pat.setAttribute("width","8"),pat.setAttribute("height","8"),pat.setAttribute("patternTransform","rotate(-45 0 0)"),pat.setAttribute("overflow","visible");var bg=document.createElementNS("http://www.w3.org/2000/svg","rect");bg.setAttribute("x","-1"),bg.setAttribute("y","-1"),bg.setAttribute("width","10"),bg.setAttribute("height","10"),bg.setAttribute("fill",cat.color),bg.setAttribute("opacity","0.18"),pat.appendChild(bg);var stripe=document.createElementNS("http://www.w3.org/2000/svg","rect");stripe.setAttribute("x","0"),stripe.setAttribute("y","0"),stripe.setAttribute("width","5"),stripe.setAttribute("height","8"),stripe.setAttribute("fill",cat.color),stripe.setAttribute("opacity","0.75"),pat.appendChild(stripe);var anim=document.createElementNS("http://www.w3.org/2000/svg","animateTransform");anim.setAttribute("attributeName","patternTransform"),anim.setAttribute("type","translate"),anim.setAttribute("from","0 0"),anim.setAttribute("to","8 0"),anim.setAttribute("dur","1s"),anim.setAttribute("repeatCount","indefinite"),pat.appendChild(anim),defs.appendChild(pat)}),svg.appendChild(defs);var arcInfoByName={};categories.forEach(function(cat,i){var pct=totalValue>0&&cat.value>0?cat.value/totalValue:0,sweep=180*pct,d0=currentDeg-0,d1=currentDeg-sweep+0;currentDeg-=sweep;var color=cat.color,hasArc=cat.value>0&&d1<d0;if(hasArc){var isLargest=i===maxIdx,rOut=isLargest?85:90,path=document.createElementNS("http://www.w3.org/2000/svg","path");if(path.setAttribute("d",function(d0,d1,rOut){var o0=pt(rOut=rOut||90,d0),o1=pt(rOut,d1),i1=pt(rInner,d1),i0=pt(rInner,d0),la=d0-d1>180?1:0;return["M",o0.x.toFixed(2),o0.y.toFixed(2),"A",rOut,rOut,0,la,0,o1.x.toFixed(2),o1.y.toFixed(2),"L",i1.x.toFixed(2),i1.y.toFixed(2),"A",rInner,rInner,0,la,1,i0.x.toFixed(2),i0.y.toFixed(2),"Z"].join(" ")}(d0,d1,rOut)),path.setAttribute("fill",isLargest?"url(#"+uid+i+")":color),path.setAttribute("stroke",color),path.setAttribute("stroke-width","1"),path.setAttribute("data-seg",i),svg.appendChild(path),pct>=.05){var lp=pt((90+rInner)/2,(d0+d1)/2),text=document.createElementNS("http://www.w3.org/2000/svg","text");text.setAttribute("x",lp.x.toFixed(1)),text.setAttribute("y",lp.y.toFixed(1)),text.setAttribute("class","nav-donut-label"),text.setAttribute("font-size","13"),text.textContent="("+Math.round(100*pct)+"%)",svg.appendChild(text)}}arcInfoByName[cat.name]={segIdx:i,pct,hasArc,color}}),categories.slice().sort(function(a,b){return a.hasActive!==b.hasActive?a.hasActive?-1:1:b.value-a.value}).forEach(function(cat){var info=arcInfoByName[cat.name],i=info.segIdx,pct=info.pct,hasArc=info.hasArc,color=info.color,pnlPos=cat.pnl>0,pnlColor=0===cat.pnl?"rgba(255,255,255,0.5)":pnlPos?"#14b8a6":"#f472b6",pnlFmt=fmtPnl(cat.pnl),basis="Forex"===cat.name&&window.forexNavBalance?window.forexNavBalance:cat.cost,pnlPctFmt=(pnlPos?"+":"")+(basis>0?cat.pnl/basis*100:0).toFixed(1)+"%",pctLabelHtml=hasArc?`<span class="nav-stat-pct"> (${Math.round(100*pct)}%)</span>`:"",balanceHtml=cat.hasActive?`<div class="nav-stat-value">${window.innerWidth>480&&window.innerWidth<1100?formatCleanShortNumber(cat.value)+"₫":fmtBalance(cat.value)}</div>`:"",item=document.createElement("div");item.className="nav-stat-item";var catName,segIdx,iconHtml=cat.icon?`<div class="nav-stat-icon" style="background-image:url('${cat.icon}');"></div>`:`<div class="nav-stat-icon" style="background:${color};color:#111;font-weight:700;font-size:12px;">${cat.name.charAt(0)}</div>`;item.innerHTML=`${iconHtml}\n              <div class="nav-stat-info">\n                  <div class="nav-stat-label-row">\n                      <div class="nav-stat-label">${cat.name}${pctLabelHtml}</div>\n                      ${balanceHtml}\n                  </div>\n                  <div class="nav-stat-pnl" style="color:${pnlColor};">${pnlFmt} (${pnlPctFmt})</div>\n              </div>`,item.setAttribute("data-seg",i),item.style.cursor="pointer",item.addEventListener("click",(catName=cat.name,segIdx=i,function(){var isSelected=window.navSelectedCatIdx===segIdx;window.navSelectedCatIdx=isSelected?null:segIdx,"undefined"!=typeof portfolioFilters&&(portfolioFilters.asset=isSelected?"all":catName.toLowerCase()),"function"==typeof applyPortfolioFiltersAndRender&&applyPortfolioFiltersAndRender();var icon=document.getElementById("asset-filter-icon");icon&&icon.classList.toggle("active-filter",!isSelected),"function"==typeof navUpdateHighlight&&navUpdateHighlight()})),statList.appendChild(item)})}}function pt(r,deg){var rad=deg*Math.PI/180;return{x:100+r*Math.cos(rad),y:100+r*Math.sin(rad)}}}
    function applyPortfolioFiltersAndRender(){if(void 0!==window.currentPortfolioGroups){var filtered=window.currentPortfolioGroups.filter(function(group){if("all"!==portfolioFilters.asset){var isOngoing=group.status.toLowerCase().includes("on-going");if("on-going"===portfolioFilters.asset&&!isOngoing)return!1;if("close"===portfolioFilters.asset&&isOngoing)return!1;if("on-going"!==portfolioFilters.asset&&"close"!==portfolioFilters.asset&&(group.accountType||"").trim().toLowerCase()!==portfolioFilters.asset.trim().toLowerCase())return!1}if("all"!==portfolioFilters.pnl){var records=group.records||[],mainRec=group.mainRecord,sumPnl=mainRec?mainRec.actualPnl:records.reduce(function(acc,r){return acc+r.actualPnl},0);if("profited"===portfolioFilters.pnl&&sumPnl<=0)return!1;if("lost"===portfolioFilters.pnl&&sumPnl>=0)return!1}if(portfolioFilters.dateFrom||portfolioFilters.dateTo){var refRec=group.mainRecord||group.records&&group.records[0],refDate=refRec?new Date(refRec.entryDate):null;if(!refDate||isNaN(refDate))return!1;if(portfolioFilters.dateFrom&&refDate<new Date(portfolioFilters.dateFrom))return!1;if(portfolioFilters.dateTo){var toDate=new Date(portfolioFilters.dateTo);if(toDate.setHours(23,59,59,999),refDate>toDate)return!1}}return!0});filtered.sort(function(a,b){var catCompare=a.accountType.localeCompare(b.accountType);if(0!==catCompare)return catCompare;var aOngoing=a.status.toLowerCase().includes("on-going"),bOngoing=b.status.toLowerCase().includes("on-going");return aOngoing&&!bOngoing?-1:!aOngoing&&bOngoing?1:latestGroupDate(b)-latestGroupDate(a)}),renderAccordion(filtered)}function latestGroupDate(group){var latest=null;function consider(dateStr){if(dateStr){var d=new Date(dateStr);isNaN(d)||latest&&!(d>latest)||(latest=d)}}return group.mainRecord&&(consider(group.mainRecord.entryDate),consider(group.mainRecord.exitDate)),(group.records||[]).forEach(function(r){consider(r.entryDate),consider(r.exitDate)}),latest||new Date(0)}}

    function processAndRenderData(csvText) {
        const lines = csvText.trim().split(/\r?\n/);if (lines.length < 2) return;
        const rows = lines.slice(1).map(line => parseCSVLine(line));
        const groupsMap = {};

        rows.forEach(row => {
          if (!row || row.length < 4) return;
          const symbol = (row[1] || "").trim().toUpperCase();if (!symbol) return;
          const colCPnlPct=cleanNum(row[2]),actualPnl=cleanNum(row[3]),livePrice=cleanNum(row[4]),execPrice=cleanNum(row[5]),entryPrice=cleanNum(row[6]),volume=cleanNum(row[7]),entryDate=row[8]||"",exitDate=row[9]||"",accountType=(row[10]||"Stock").trim(),status=(row[11]||"On-going").trim(),note=(row[12]||"").trim(),costValue=cleanNum(row[14]),marketValue=cleanNum(row[15]),totalFee=cleanNum(row[17]),iconUrl=row[22]||"";
          const groupKey = symbol + "||" + accountType;
          groupsMap[groupKey]||(groupsMap[groupKey]={symbol,accountType,status,iconUrl,livePrice,records:[],mainRecord:null});
          const recordObj={symbol,colCPnlPct,entryDate,exitDate,volume,costValue,marketValue,actualPnl,execPrice,entryPrice,livePrice,totalFee,status,note,accountType};
          const isSavingRecord = accountType.toLowerCase() === "saving";
          const isOnGoing = status.toLowerCase() === "on-going";

          if (note.toUpperCase() === "MAIN") {
              groupsMap[groupKey].mainRecord = recordObj;
              // MAIN row is authoritative for header display — keep it in sync
              groupsMap[groupKey].status = status;
              groupsMap[groupKey].livePrice = livePrice;
              if (iconUrl) groupsMap[groupKey].iconUrl = iconUrl;
          } else if (isSavingRecord) {
              if (isOnGoing) groupsMap[groupKey].records.push(recordObj);
          } else {
              groupsMap[groupKey].records.push(recordObj);
          }
        });

        // Store raw, unfiltered groups globally so filters always reset from full data
        window.currentPortfolioGroups = Object.values(groupsMap);
        // In processAndRenderData, after window.currentPortfolioGroups is set:
        var fullValues = {}, fullPnls = {}, fullIcons = {};
        window.currentPortfolioGroups.forEach(function(group) {
            var isStock  = group.accountType.toLowerCase() === "stock";
            var isCrypto = group.accountType.toLowerCase() === "crypto";
            var isForex  = group.accountType.toLowerCase() === "forex";
            var mainRec  = ((isStock || isCrypto || isForex) && group.mainRecord) ? group.mainRecord : null;
            var sumPnl   = mainRec ? mainRec.actualPnl
                : ((group.records || []).reduce(function(a, r) { return a + r.actualPnl; }, 0)
                + (group.mainRecord ? group.mainRecord.actualPnl : 0));
            var sumVal   = mainRec ? mainRec.marketValue
                : ((group.records || []).reduce(function(a, r) { return a + r.marketValue; }, 0)
                + (group.mainRecord ? group.mainRecord.marketValue : 0));
            var cat = group.accountType || "Other";
            fullValues[cat] = (fullValues[cat] || 0) + sumVal;
            fullPnls[cat]   = (fullPnls[cat]   || 0) + sumPnl;
            if (!fullIcons[cat]) fullIcons[cat] = ACCOUNT_TYPE_ICONS[cat] || "";
        });
        window.navFullCategoryValueTotals = fullValues;
        window.navFullCategoryPnlTotals   = fullPnls;
        window.navFullCategoryIconMap     = fullIcons;
        window.navFullTotalValue = Object.values(fullValues).reduce(function(s, v) { return s + v; }, 0);
        
        applyPortfolioFiltersAndRender();
        try { var pv = document.getElementById('portfolio-view-perf-mode'); pv && pv.style.display !== 'none' && renderPortfolioPerf(); } catch (e) {}
    }

    function toggleCategoryGroup(categoryKey,headerRowEl){var isCollapsed=headerRowEl.classList.toggle("collapsed");document.querySelectorAll(`tr[data-category-key="${categoryKey}"]:not(.portfolio-group-hdr-row)`).forEach(function(row){isCollapsed?(row.dataset.prevDisplay=row.style.display||"",row.style.display="none"):row.classList.contains("log-row")?row.style.display=row.classList.contains("visible")?"table-row":"none":row.style.display=""})}
    function openPortfolioModal() {
      document.querySelectorAll('[id="portfolio-cal-menu"]').forEach(function(el) { el.remove(); });
      const backdrop = document.getElementById('modalBackdrop');
      const title = document.getElementById('modalTitle');
      const body = document.getElementById('modalBody');

      const defaultIcon = A("cat-stock");

      title.innerHTML = `
      <img id="portfolioModalIcon" src="${defaultIcon}" style="width: 24px; height: 24px; border-radius: 6px; object-fit: cover;">
      <span style="color: rgb(var(--k-248-249-250)); font-weight: 600;" id="portfolioModalTitleText">Add Position</span>
      `;

      const accountTypes = [
          { value: "Stock", icon: A("cat-stock") },
          { value: "Saving", icon: A("cat-saving") },
          { value: "Crypto", icon: A("cat-crypto-btc") },
          { value: "Forex", icon: A("cat-forex") }
      ];
      let accountTypeOptionsHTML = '';
      accountTypes.forEach(function(t) {
          accountTypeOptionsHTML += `
          <div class="custom-option-item" data-value="${t.value}" data-icon="${t.icon}" onclick="handlePortfolioTypeSelect(this)" style="display:flex; align-items:center; gap:10px; padding:10px 12px; cursor:pointer;">
              <img src="${t.icon}" style="width: 20px; height: 20px; border-radius: 4px; object-fit: cover;">
              <span>${t.value}</span>
          </div>
          `;
      });

      let portfolioAccountOptionsHTML = '';
      let portfolioInitialTriggerText = "Select Account";
      let portfolioDefaultAccountValue = '';

      if (typeof accountsData !== 'undefined' && Array.isArray(accountsData)) {
          const usableAccounts = accountsData.filter(acc => acc.account !== "Salary" && acc.account !== "SOCIAL");
          const defaultBankAccount = usableAccounts.find(acc => acc.account && acc.account.toUpperCase().includes("BANK"));

          usableAccounts.forEach(function(acc) {
              const balanceFormatted = '₫' + Math.round(acc.amount).toLocaleString('vi-VN');
              const iconUrl = acc.icon || A("fallback-icon");
              const displayName = acc.account.toUpperCase().startsWith('SAVING') ? 'SAVING' : acc.account;

              const innerContentHTML = `
              <img src="${iconUrl}"
                  style="width: 20px; height: 20px; border-radius: 4px; object-fit: cover;"
                  onerror="this.src=A('fallback-icon')">
              <span>${displayName} (${balanceFormatted})</span>
              `;

              if (defaultBankAccount && acc.account === defaultBankAccount.account) {
                  portfolioInitialTriggerText = innerContentHTML;
                  portfolioDefaultAccountValue = acc.account;
              }

              portfolioAccountOptionsHTML += `
              <div class="custom-option-item" data-value="${acc.account}" onclick="handlePortfolioAccountSelect(this)">
                  ${innerContentHTML}
              </div>
              `;
          });
      }

      body.innerHTML = `
      <!-- Symbol + Account Type row -->
      <div id="portfolioTopRow">
          <div class="modal-field-group" style="margin-bottom: 16px;" id="portfolioSymbolWrapper">
              <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;" id="portfolioSymbolLabel">Symbol:</label>
              <div style="position: relative; width: 100%; z-index: 10;">
                  <input type="text"
                    id="portfolioSymbol" value="MBB" placeholder="MBB"
                    oninput="if(typeof handlePortfolioSymbolInput==='function') handlePortfolioSymbolInput(this); window.syncPortfolioClearBtn('portfolioSymbol', 'portfolioClearSymbolBtn');"
                    onkeyup="window.syncPortfolioClearBtn('portfolioSymbol', 'portfolioClearSymbolBtn');"
                    onfocus="window.syncPortfolioClearBtn('portfolioSymbol', 'portfolioClearSymbolBtn');"
                    onblur="if(typeof handlePortfolioSymbolBlur==='function') handlePortfolioSymbolBlur(this);"
                    style="width: 100%; padding: 14px 40px 14px 16px; background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-family:Lexend; font-size: 14px; font-weight:300!important; box-sizing: border-box; outline: none; text-transform: uppercase; position: relative; z-index: 1;" />
                  <span class="material-icons-round" id="portfolioClearSymbolBtn" 
                        onclick="window.clearPortfolioInputField('portfolioSymbol', 'portfolioClearSymbolBtn')" 
                        style="display: block; position: absolute; right: 10px; top: 50%; transform: translateY(-50%); color: #6c757d; font-size: 20px; cursor: pointer; user-select: none; z-index: 9999!important; background: transparent;">cancel</span>
              </div>
          </div>
          <div class="modal-field-group" style="margin-bottom: 16px;" id="portfolioAccountTypeWrapper">
              <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;">Account Type:</label>
              <div class="premium-select-wrapper" style="position: relative;">
                  <div class="custom-select-trigger" id="portfolioTypeTrigger" onclick="togglePortfolioTypeDropdown(event)" style="font-weight:600; border:none; padding: 14px 16px; background: rgb(var(--k-17-18-22)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-size: 14px; display: flex; align-items: center; gap: 10px; justify-content: flex-start; cursor: pointer;">
                      <img id="portfolioTypeTriggerIcon" src="" style="width: 20px; height: 20px; border-radius: 4px; object-fit: cover; display:none;">
                      <span id="portfolioTypeTriggerText">Select Type</span>
                  </div>
                  <input type="hidden" id="portfolioAccountType" value="" />
                  <div class="custom-select-options" id="portfolioTypeOptions" style="display:none; position:absolute; left:0; top:calc(100% + 4px); background:rgb(var(--k-30-34-43)); border:0px solid rgb(var(--k-45-49-60)); border-radius:12px; width:100%; max-height:200px; overflow-y:auto; z-index:100; box-shadow:0 8px 24px rgba(0,0,0,0.5);">
                      ${accountTypeOptionsHTML}
                  </div>
              </div>
          </div>
      </div>

      <!-- Select Account dropdown -->
      <div class="modal-field-group" style="margin-bottom: 16px; display: none;" id="portfolioSelectAccountWrapper">
          <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;">Select Account:</label>
          <div class="premium-select-wrapper" style="position: relative;">
              <div class="custom-select-trigger" id="portfolioSelectAccountTrigger" onclick="togglePortfolioAccountDropdown(event)" style="font-weight:600; border:none; padding: 14px 16px; background: rgb(var(--k-17-18-22)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-size: 14px; display: flex; align-items: center; gap: 8px; justify-content: flex-start; cursor: pointer;">
                  ${portfolioInitialTriggerText}
              </div>
              <input type="hidden" id="portfolioTargetAccount" value="${portfolioDefaultAccountValue}" />
              <div class="custom-select-options" id="portfolioSelectAccountOptions" style="display:none; position:absolute; left:0; top:calc(100% + 4px); background:rgb(var(--k-30-34-43)); border:0px solid rgb(var(--k-45-49-60)); border-radius:12px; width:100%; max-height:200px; overflow-y:auto; z-index:100; box-shadow:0 8px 24px rgba(0,0,0,0.5);">
                  ${portfolioAccountOptionsHTML}
              </div>
          </div>
      </div>

      <div style="display: flex; gap: 12px; margin-bottom: 16px;">
          <!-- Entry Price Field -->
          <div class="modal-field-group" style="flex: 1;" id="portfolioField1OuterWrapper">
              <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;" id="portfolioField1Label">Entry Price:</label>
              <div style="position: relative; width: 100%; z-index: 10;" id="portfolioField1Container">
                  <input type="text"
                      id="portfolioField1" inputmode="decimal"
                      placeholder="e.g. 35.45"
                      oninput="if(typeof handlePortfolioEntryPriceInput==='function') handlePortfolioEntryPriceInput(this); window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"
                      onkeyup="window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"
                      onfocus="if(typeof handlePortfolioEntryPriceFocus==='function') handlePortfolioEntryPriceFocus(this); window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"
                      onblur="if(typeof handlePortfolioEntryPriceBlur==='function') handlePortfolioEntryPriceBlur(this);"
                      style="width: 100%; padding: 14px 40px 14px 16px; background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-family:DM Sans; font-size: 20px; box-sizing: border-box; outline: none; position: relative; z-index: 1;" />
                  
                  <span class="material-icons-round" id="portfolioClearField1Btn" 
                        onclick="window.clearPortfolioInputField('portfolioField1', 'portfolioClearField1Btn')" 
                        style="display: none; position: absolute; right: 10px; top: 50%; transform: translateY(-50%); color: #6c757d; font-size: 20px; cursor: pointer; user-select: none; z-index: 9999!important; background: transparent;">cancel</span>
              </div>
          </div>

          <!-- Volume Field -->
          <div class="modal-field-group" style="flex: 1;">
              <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;" id="portfolioField2Label">Volume:</label>
              <div style="position: relative; width: 100%; z-index: 10;" id="portfolioField2Container">
                  <input type="text"
                      id="portfolioField2" inputmode="decimal"
                      placeholder="0"
                      oninput="if(typeof handlePortfolioVolumeInput==='function') handlePortfolioVolumeInput(this); window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');"
                      onkeyup="window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');"
                      onfocus="if(typeof handlePortfolioRateFocus==='function') handlePortfolioRateFocus(this); window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');"
                      onblur="if(typeof handlePortfolioRateBlur==='function') handlePortfolioRateBlur(this);"
                      style="width: 100%; padding: 14px 40px 14px 16px; background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-family:DM Sans; font-size: 20px; box-sizing: border-box; outline: none; position: relative; z-index: 1;" />
                  
                  <span class="material-icons-round" id="portfolioClearField2Btn" 
                        onclick="window.clearPortfolioInputField('portfolioField2', 'portfolioClearField2Btn')" 
                        style="display: none; position: absolute; right: 10px; top: 50%; transform: translateY(-50%); color: #6c757d; font-size: 20px; cursor: pointer; user-select: none; z-index: 9999!important; background: transparent;">cancel</span>
              </div>
          </div>
      </div>

      <div id="portfolioDateNoteRow" style="display: flex; gap: 12px; margin-bottom: 16px;">
          <div style="flex: 1;" id="portfolioField3Col">
              <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;" id="portfolioField3Label">Entry Date:</label>
              <div id="portfolioField3Wrapper">
                  <div class="th-filter-wrap" onclick="togglePortfolioDatePicker(event)" style="position: relative; width: 100%;">
                      <div id="portfolioDateTrigger" style="width: 100%; padding: 14px 16px; background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-family:Lexend; font-size: 14px; box-sizing: border-box; cursor: pointer; display:flex; align-items:center; justify-content: space-between;">
                          <span id="portfolioDateTriggerText">Select date</span>
                          <i class="bi bi-calendar" style="color: var(--text-secondary); font-size: 14px!important;"></i>
                      </div>
                      <div class="col-menu col-menu-date-single" id="portfolio-cal-menu">
                          <div class="cal-header">
                              <button type="button" class="cal-nav-btn" onclick="portfolioCalNavigate(event, -1)"><i class="bi bi-chevron-left"></i></button>
                              <div class="cal-month-label" id="portfolio-cal-month-label">—</div>
                              <button type="button" class="cal-nav-btn" onclick="portfolioCalNavigate(event, 1)"><i class="bi bi-chevron-right"></i></button>
                          </div>
                          <div class="cal-weekdays">
                              <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
                          </div>
                          <div class="cal-grid" id="portfolio-cal-grid"></div>
                      </div>
                  </div>
              </div>
          </div>
          <div class="quick-amt-group" id="portfolioAmountChips" style="font-family:DM Sans!important; display: none; gap: 6px; flex-wrap: wrap; margin-bottom: 16px; justify-content: flex-start;"></div>
          <div style="flex: 1;" id="portfolioNoteCol">
              <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;">Note:</label>
              <input type="text"
                  id="portfolioNote"
                  placeholder="Optional note"
                  style="width: 100%; padding: 14px 16px; background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-family:Lexend; font-size: 14px; font-weight:300!important; box-sizing: border-box; outline: none;" />
          </div>
      </div>

      <div id="modalErrorMessage" style="display: none; padding: 12px; margin-bottom: 16px; background: rgba(220, 53, 69, 0.1); border: 0px solid #dc3545; color: #ea868f; border-radius: 8px; font-size: 13px; font-weight: 500;"></div>
      <div id="modalSuccessMessage" style="display: none; padding: 14px; margin-bottom: 16px; background: rgba(40, 167, 69, 0.15); border: 0px solid #28a745; color: #75b798; border-radius: 12px; font-size: 14px; font-weight: 500; text-align: center; align-items: center; justify-content: center; gap: 8px;">
          <span class="material-icons-round" style="color: #28a745; font-size: 18px;">check_circle</span>
          <span id="successText">Position added successfully!</span>
      </div>

      <div style="display: flex; gap: 12px; margin-top: 16px;">
          <button onclick="closeModal()" id="modalCancelBtn" style="flex: 1; font-family:Lexend!important; font-size:14px!important; padding: 13px; background: rgb(var(--k-30-34-43)); border: 0px solid rgb(var(--k-45-49-60)); color: rgb(var(--k-203-213-225)); border-radius: 12px; font-weight: 600; cursor: pointer;">Cancel</button>
          <button onclick="processPortfolioAdd()" class="btn-submit-tx" id="portfolioSubmitBtn" style="flex: 2; font-family:Lexend!important; font-size:13px!important; padding: 14px; background: rgb(var(--k-45-55-72)); border: none; color: rgb(var(--k-255-255-255)); border-radius: 12px; font-weight: 600; cursor: pointer;">Add Position</button>
      </div>
      `;

      backdrop.classList.add('active');
      backdrop.style.pointerEvents = 'auto';

      window.portfolioIsSavingMode = false;

      window.syncPortfolioClearBtn = function(inputId, btnId) {
          const inputEl = document.getElementById(inputId);
          const btn = document.getElementById(btnId);
          if (inputEl && btn) {
              const val = inputEl.value || (inputEl.dataset ? (inputEl.dataset.rawValue || inputEl.dataset.computedValue) : '') || '';
              if (val && val.toString().trim() !== '') {
                  btn.style.setProperty('display', 'inline-block', 'important');
              } else {
                  btn.style.setProperty('display', 'none', 'important');
              }
          }
      };

      window.clearPortfolioInputField = function(inputId, btnId) {
          const inputEl = document.getElementById(inputId);
          if (inputEl) {
              inputEl.value = '';
              delete inputEl.dataset.computedValue;
              delete inputEl.dataset.rawValue;

              if (typeof handlePortfolioSymbolInput === 'function' && inputId === 'portfolioSymbol') {
                  handlePortfolioSymbolInput(inputEl);
              }
              if (typeof handlePortfolioEntryPriceInput === 'function' && inputId === 'portfolioField1') {
                  handlePortfolioEntryPriceInput(inputEl);
              }
              if (typeof handlePortfolioVolumeInput === 'function' && inputId === 'portfolioField2') {
                  handlePortfolioVolumeInput(inputEl);
              }
              
              inputEl.dispatchEvent(new Event('input', { bubbles: true }));
              inputEl.focus();
          }
          window.syncPortfolioClearBtn(inputId, btnId);
      };

      var defaultTypeOption = document.querySelector('#portfolioTypeOptions .custom-option-item[data-value="Stock"]');
      if (defaultTypeOption) {
          handlePortfolioTypeSelect(defaultTypeOption);
      }

      setTimeout(function() {
          ['portfolioSymbol', 'portfolioField1', 'portfolioField2'].forEach(function(id) {
              const btnId = id === 'portfolioSymbol' ? 'portfolioClearSymbolBtn' : (id === 'portfolioField1' ? 'portfolioClearField1Btn' : 'portfolioClearField2Btn');
              window.syncPortfolioClearBtn(id, btnId);
          });

          const symbolInput = document.getElementById('portfolioSymbol');
          if (symbolInput) symbolInput.focus();
      }, 100);
  }

    var portfolioSymbolIconCache = null;
    var portfolioSymbolIconCacheLoading = false;
    function handlePortfolioSymbolInput(el){el.value&&el.value.trim()||resetPortfolioModalIconToAccountType()}
    function resetPortfolioModalIconToAccountType(){var titleIcon=document.getElementById("portfolioModalIcon"),typeIcon=document.getElementById("portfolioTypeTriggerIcon");titleIcon&&typeIcon&&typeIcon.src&&(titleIcon.src=typeIcon.src)}
    function loadPortfolioSymbolIconCache(callback){portfolioSymbolIconCache?callback(portfolioSymbolIconCache):portfolioSymbolIconCacheLoading?setTimeout(function(){loadPortfolioSymbolIconCache(callback)},200):(portfolioSymbolIconCacheLoading=!0,fetch("sheet://csv?output=csv&gid=1012065455",{cache:"no-store"}).then(function(res){if(!res.ok)throw new Error("HTTP "+res.status);return res.text()}).then(function(csvText){for(var lines=csvText.trim().split(/\r?\n/),map={},i=1;i<lines.length;i++){var cols=parseCSVLine(lines[i]);if(cols&&!(cols.length<2)){var sym=(cols[0]||"").trim().toUpperCase(),url=(cols[1]||"").trim();sym&&url&&(map[sym]=url)}}portfolioSymbolIconCache=map,portfolioSymbolIconCacheLoading=!1,callback(map)}).catch(function(err){console.error("Symbol icon cache load error:",err),portfolioSymbolIconCacheLoading=!1,callback({})}))}
    function handlePortfolioSymbolBlur(el){var symbol=(el.value||"").trim().toUpperCase(),titleIcon=document.getElementById("portfolioModalIcon");titleIcon&&(symbol?loadPortfolioSymbolIconCache(function(map){(document.getElementById("portfolioSymbol").value||"").trim().toUpperCase()===symbol&&(map[symbol]?titleIcon.src=map[symbol]:resetPortfolioModalIconToAccountType())}):resetPortfolioModalIconToAccountType())}
    function togglePortfolioAccountDropdown(e){e.stopPropagation();var options=document.getElementById("portfolioSelectAccountOptions"),isOpen="block"===options.style.display;options.style.display=isOpen?"none":"block"}
    function handlePortfolioAccountSelect(el){var selectedValue=el.getAttribute("data-value"),selectedInnerHtml=el.innerHTML;document.getElementById("portfolioTargetAccount").value=selectedValue,document.getElementById("portfolioSelectAccountTrigger").innerHTML=selectedInnerHtml,document.getElementById("portfolioSelectAccountOptions").style.display="none"}
    function togglePortfolioTypeDropdown(e){e.stopPropagation();var options=document.getElementById("portfolioTypeOptions"),isOpen="block"===options.style.display;options.style.display=isOpen?"none":"block"}
    function handlePortfolioTypeSelect(el){var value=el.getAttribute("data-value"),icon=el.getAttribute("data-icon");document.getElementById("portfolioAccountType").value=value;var triggerIcon=document.getElementById("portfolioTypeTriggerIcon");triggerIcon.src=icon,triggerIcon.style.display="inline-block";var titleIcon=document.getElementById("portfolioModalIcon"),symbolVal=(document.getElementById("portfolioSymbol")?document.getElementById("portfolioSymbol").value:"").trim();titleIcon&&!symbolVal&&(titleIcon.src=icon),document.getElementById("portfolioTypeTriggerText").textContent=value,document.getElementById("portfolioTypeOptions").style.display="none";var isSaving="Saving"===value;window.portfolioIsSavingMode=isSaving,applyPortfolioModalMode(isSaving),updatePortfolioActionButtonLabels(value),updatePortfolioPriceFieldHandlers(value)}
    function updatePortfolioActionButtonLabels(accountTypeValue){var buyBtn=document.getElementById("portfolioBuyBtn"),sellBtn=document.getElementById("portfolioSellBtn");if(buyBtn&&sellBtn){var isForex="Forex"===accountTypeValue,buyLabel=isForex?"Long":"Buy",sellLabel=isForex?"Short":"Sell";buyBtn.innerHTML=`<i class="bi bi-plus-circle-fill" style="font-size:16px!important;"></i> ${buyLabel}`,sellBtn.innerHTML=`<i class="bi bi-dash-circle-fill" style="font-size:16px!important;"></i> ${sellLabel}`}}
    function updatePortfolioPriceFieldHandlers(accountTypeValue){if(!window.portfolioIsSavingMode){var field1=document.getElementById("portfolioField1");field1&&("Forex"===accountTypeValue?(field1.setAttribute("oninput","handlePortfolioForexPriceInput(this); window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"),field1.setAttribute("onkeyup","window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"),field1.setAttribute("onblur","handlePortfolioForexPriceBlur(this); window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"),field1.setAttribute("onfocus","handlePortfolioForexPriceFocus(this); window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"),field1.placeholder="0"):(field1.setAttribute("oninput","handlePortfolioEntryPriceInput(this); window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"),field1.setAttribute("onkeyup","window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"),field1.setAttribute("onblur","handlePortfolioEntryPriceBlur(this); window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"),field1.setAttribute("onfocus","handlePortfolioEntryPriceFocus(this); window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"),field1.placeholder="35.45"),field1.value="",delete field1.dataset.rawValue,delete field1.dataset.computedValue,window.syncPortfolioClearBtn("portfolioField1","portfolioClearField1Btn"))}}
    function handlePortfolioForexPriceInput(el){var cleaned=el.value.replace(/,/g,".").replace(/[^\d.]/g,""),parts=cleaned.split(".");parts.length>2&&(cleaned=parts[0]+"."+parts.slice(1).join("")),el.value=cleaned,el.dataset.rawValue=cleaned,"function"==typeof window.syncPortfolioClearBtn&&window.syncPortfolioClearBtn(el.id,"portfolioClearField1Btn")}function handlePortfolioForexPriceBlur(el){var raw=el.dataset.rawValue||el.value,num=parseFloat(raw);""===raw||isNaN(num)?(el.value="",delete el.dataset.computedValue):(el.dataset.computedValue=num,el.value=num.toString()),"function"==typeof window.syncPortfolioClearBtn&&window.syncPortfolioClearBtn(el.id,"portfolioClearField1Btn")}function handlePortfolioForexPriceFocus(el){el.dataset.rawValue&&(el.value=el.dataset.rawValue),"function"==typeof window.syncPortfolioClearBtn&&window.syncPortfolioClearBtn(el.id,"portfolioClearField1Btn")}function handlePortfolioEntryPriceInput(el){var cleaned=el.value.replace(/,/g,".").replace(/[^\d.]/g,""),parts=cleaned.split(".");parts.length>2&&(cleaned=parts[0]+"."+parts.slice(1).join("")),el.value=cleaned,el.dataset.rawValue=cleaned,"function"==typeof window.syncPortfolioClearBtn&&window.syncPortfolioClearBtn(el.id,"portfolioClearField1Btn")}function handlePortfolioEntryPriceBlur(el){var raw=el.dataset.rawValue||el.value,num=parseFloat(raw);if(""===raw||isNaN(num))el.value="",delete el.dataset.computedValue;else{var computed=Math.round(1e3*num);el.dataset.computedValue=computed,el.value=computed.toLocaleString("en-US")}"function"==typeof window.syncPortfolioClearBtn&&window.syncPortfolioClearBtn(el.id,"portfolioClearField1Btn")}function handlePortfolioEntryPriceFocus(el){el.dataset.rawValue&&(el.value=el.dataset.rawValue),"function"==typeof window.syncPortfolioClearBtn&&window.syncPortfolioClearBtn(el.id,"portfolioClearField1Btn")}

    function applyPortfolioModalMode(isSaving) {
      var titleText=document.getElementById("portfolioModalTitleText"),icon=document.getElementById("portfolioModalIcon"),label1=document.getElementById("portfolioField1Label"),label2=document.getElementById("portfolioField2Label"),label3=document.getElementById("portfolioField3Label"),submitBtn=document.getElementById("portfolioSubmitBtn"),field3Wrapper=document.getElementById("portfolioField3Wrapper"),chipsContainer=document.getElementById("portfolioAmountChips"),field2=document.getElementById("portfolioField2"),dateNoteRow=document.getElementById("portfolioDateNoteRow"),field3Col=document.getElementById("portfolioField3Col"),noteCol=document.getElementById("portfolioNoteCol"),topRow=document.getElementById("portfolioTopRow"),symbolWrapper=document.getElementById("portfolioSymbolWrapper"),accountTypeWrapper=document.getElementById("portfolioAccountTypeWrapper"),selectAccountWrapper=document.getElementById("portfolioSelectAccountWrapper"),symbolLabel=document.getElementById("portfolioSymbolLabel");

      if (isSaving) {
        if (titleText) titleText.textContent = "Open Saving Account";
        if (icon) {
          icon.textContent = "savings";
          icon.style.color = "#f59e0b";
        }
        if (label2) label2.textContent = "Rate:";
        if (label3) label3.textContent = "Amount:";
        if (submitBtn) submitBtn.textContent = "Open Saving"; 
        
        if (field2) {
          field2.setAttribute('oninput', "handlePortfolioRateInput(this); window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');");
          field2.setAttribute('onkeyup', "window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');");
          field2.setAttribute('onblur', "handlePortfolioRateBlur(this); window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');");
          field2.setAttribute('onfocus', "handlePortfolioRateFocus(this); window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');"); 
          field2.value = ''; 
          delete field2.dataset.rawValue; 
          window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');
        }
        
        if (selectAccountWrapper) selectAccountWrapper.style.display = "block";
        if (topRow) {
          topRow.style.display = "flex"; 
          topRow.style.gap = "12px";
        }
        if (symbolWrapper) symbolWrapper.style.flex = "1"; 
        if (accountTypeWrapper) accountTypeWrapper.style.flex = "1";
        if (symbolLabel) symbolLabel.textContent = "Bank:"; 
        
        var fieldSavingWrapper = document.getElementById('portfolioSymbol');
        if (fieldSavingWrapper) {
            fieldSavingWrapper.value = "MBB";
        }
        var field1Wrapper = document.getElementById('portfolioField1OuterWrapper');
        if (field1Wrapper) {
          field1Wrapper.style.minWidth = "0"; 
          field1Wrapper.innerHTML = `
            <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px" id="portfolioField1Label"># of Months:</label>
            <div style="display: flex; align-items: center; gap: 6px; background: rgb(var(--k-17-18-22)); border-radius: 12px; padding: 0; box-sizing: border-box; height: 52px; width: 100%; overflow: hidden;">
              <button type="button" onclick="window.adjustPortfolioMonths(-1)" style="width: 36px; height: 100%; flex-shrink: 0; border-radius: 12px 0 0 12px; border: none; background: rgb(var(--k-30-34-43)); color: rgb(var(--k-248-249-250)); font-size: 18px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center;">−</button>
              <input type="text" id="portfolioField1" inputmode="numeric" value="3" oninput="window.handlePortfolioMonthsInput(this)" onblur="window.handlePortfolioMonthsBlur(this)" style="flex: 1; min-width: 0; width: 0; text-align: center; padding: 0; background: transparent; border: none; color: rgb(var(--k-248-249-250)); font-family: DM Sans; font-size: 18px; box-sizing: border-box; outline: none;" />
              <button type="button" onclick="window.adjustPortfolioMonths(1)" style="width: 36px; height: 100%; flex-shrink: 0; border-radius: 0 12px 12px 0; border: none; background: rgb(var(--k-30-34-43)); color: rgb(var(--k-248-249-250)); font-size: 18px; font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center;">+</button>
            </div>
          `; 
        }

        if (field3Wrapper) {
          field3Wrapper.innerHTML = `
            <div style="position: relative; display: flex; align-items: center">
              <input type="text" id="portfolioField3" inputmode="decimal" placeholder="0" oninput="handleAmountInput(this, 'portfolioClearAmountBtn', 'portfolioAmountChips')" style="width: 100%; padding: 14px 32px 14px 16px; background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-family: DM Sans; font-size: 20px; box-sizing: border-box; outline: none;" />
              <span class="material-icons-round" id="portfolioClearAmountBtn" onclick="window.clearAmountField('portfolioField3', 'portfolioClearAmountBtn', 'portfolioAmountChips')" style="display: none; position: absolute; right: 10px; top: 50%; transform: translateY(-50%); color: #6c757d; font-size: 20px; cursor: pointer; user-select: none;">cancel</span>
            </div>
          `; 
        }
        if (chipsContainer) {
          chipsContainer.style.display = "flex"; 
          window.generateDynamicChips("", "portfolioAmountChips", "portfolioField3"); 
        }
        if (dateNoteRow) dateNoteRow.style.display = "block";
        if (field3Col) field3Col.style.width = "100%"; 
        if (noteCol) noteCol.style.display = "none"; 
      } else {
        if (titleText) titleText.textContent = "Add Position"; 
        if (icon) {
          icon.textContent = "add_chart";
          icon.style.color = "#14b8a6";
        }
        if (label2) label2.textContent = "Volume:"; 
        if (label3) label3.textContent = "Entry Date:";
        if (submitBtn) submitBtn.textContent = "Add Position"; 
        
        if (field2) {
          field2.setAttribute('oninput', "if(typeof handlePortfolioVolumeInput==='function') handlePortfolioVolumeInput(this); window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');");
          field2.setAttribute('onkeyup', "window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');");
          field2.setAttribute('onfocus', "window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');");
          field2.removeAttribute('onblur');
          field2.value = '';
          window.syncPortfolioClearBtn('portfolioField2', 'portfolioClearField2Btn');
        }
        if (selectAccountWrapper) selectAccountWrapper.style.display = "none"; 
        if (topRow) {
          topRow.style.display = "flex";
          topRow.style.gap = "12px"; 
        }
        if (symbolWrapper) symbolWrapper.style.flex = "1";
        if (accountTypeWrapper) accountTypeWrapper.style.flex = "1"; 
        if (symbolLabel) symbolLabel.textContent = "Symbol:"; 

        var field1Wrapper = document.getElementById('portfolioField1OuterWrapper');
        if (field1Wrapper) {
          field1Wrapper.innerHTML = `
            <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 8px;" id="portfolioField1Label">Entry Price:</label>
            <div style="position: relative; width: 100%; z-index: 10;" id="portfolioField1Container">
                <input type="text" id="portfolioField1" inputmode="decimal" placeholder="35.45"
                    oninput="if(typeof handlePortfolioEntryPriceInput==='function') handlePortfolioEntryPriceInput(this); window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"
                    onkeyup="window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"
                    onfocus="if(typeof handlePortfolioEntryPriceFocus==='function') handlePortfolioEntryPriceFocus(this); window.syncPortfolioClearBtn('portfolioField1', 'portfolioClearField1Btn');"
                    onblur="if(typeof handlePortfolioEntryPriceBlur==='function') handlePortfolioEntryPriceBlur(this);"
                    style="width: 100%; padding: 14px 40px 14px 16px; background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-family: DM Sans; font-size: 20px; box-sizing: border-box; outline: none; position: relative; z-index: 1;" />
                <span class="material-icons-round" id="portfolioClearField1Btn" 
                      onclick="window.clearPortfolioInputField('portfolioField1', 'portfolioClearField1Btn')" 
                      style="display: none; position: absolute; right: 10px; top: 50%; transform: translateY(-50%); color: #6c757d; font-size: 20px; cursor: pointer; user-select: none; z-index: 9999!important; background: transparent;">cancel</span>
            </div>
          `; 
        }

        if (field3Wrapper) {
          field3Wrapper.innerHTML = `
            <div class="th-filter-wrap" onclick="togglePortfolioDatePicker(event)" style="position: relative; width: 100%">
              <div id="portfolioDateTrigger" style="width: 100%; padding: 14px 16px; background: rgb(var(--k-17-18-22)); border: 0px solid rgb(var(--k-45-49-60)); border-radius: 12px; color: rgb(var(--k-248-249-250)); font-family: Lexend; font-size: 14px; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; justify-content: space-between;">
                <span id="portfolioDateTriggerText">${typeof portfolioCalState !== 'undefined' && portfolioCalState.selectedDate ? formatDateShort(portfolioCalState.selectedDate) : "Select date"}</span>
                <i class="bi bi-calendar" style="color: var(--text-secondary); font-size: 14px !important"></i>
              </div>
              <div class="col-menu col-menu-date-single" id="portfolio-cal-menu">
                <div class="cal-header">
                  <button type="button" class="cal-nav-btn" onclick="portfolioCalNavigate(event, -1)"><i class="bi bi-chevron-left"></i></button>
                  <div class="cal-month-label" id="portfolio-cal-month-label">—</div>
                  <button type="button" class="cal-nav-btn" onclick="portfolioCalNavigate(event, 1)"><i class="bi bi-chevron-right"></i></button>
                </div>
                <div class="cal-weekdays"><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span></div>
                <div class="cal-grid" id="portfolio-cal-grid"></div>
              </div>
            </div>
          `; 
        }
        if (chipsContainer) {
          chipsContainer.style.display = "none"; 
          chipsContainer.innerHTML = ""; 
        }

        if (dateNoteRow) dateNoteRow.style.display = "flex";
        if (field3Col) field3Col.style.width = "auto"; 
        if (noteCol) {
          noteCol.style.display = "block";
          noteCol.style.width = "auto";
          var isForex = (document.getElementById('portfolioAccountType').value === "Forex");
          var buyLabel = isForex ? "Long" : "Buy";
          var sellLabel = isForex ? "Short" : "Sell";
          noteCol.innerHTML = `
            <label style="display: block; color: rgb(var(--k-206-212-218)); font-size: 13px; margin-bottom: 6px;">Action</label>
            <div style="display: flex; background: rgb(var(--k-17-18-22)); border-radius: 10px; padding: 2px; height: 39px; box-sizing: border-box; align-items: center;">
                <button type="button" id="portfolioBuyBtn" onclick="setPortfolioAction('BUY')" style="flex: 1; height: 100%; border: none; border-radius: 10px; background: #14b8a6; color: #ffffff; font-family: Lexend; font-size: 14px; font-weight: 600; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; gap: 4px;">
                    <i class="bi bi-plus-circle-fill" style="font-size:16px!important;"></i> ${buyLabel}
                </button>
                <button type="button" id="portfolioSellBtn" onclick="setPortfolioAction('SELL')" style="flex: 1; height: 100%; border: none; border-radius: 10px; background: transparent; color: #94a3b8; font-family: Lexend; font-size: 14px; font-weight: 600; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; gap: 4px;">
                    <i class="bi bi-dash-circle-fill" style="font-size:16px!important;"></i> ${sellLabel}
                </button>
            </div>
            <input type="hidden" id="portfolioActionType" value="BUY" />
          `;
        }
      }
    }

      window.setPortfolioAction = function(action) {
      const buyBtn=document.getElementById("portfolioBuyBtn"),sellBtn=document.getElementById("portfolioSellBtn"),hiddenInput=document.getElementById("portfolioActionType"),accountType=document.getElementById("portfolioAccountType")?document.getElementById("portfolioAccountType").value:"",isForex="Forex"===accountType,buyLabel=isForex?"Long":"Buy",sellLabel=isForex?"Short":"Sell";
      buyBtn&&sellBtn&&("BUY"===action?(buyBtn.style.background="#14b8a6",buyBtn.style.color="#ffffff",sellBtn.style.background="transparent",sellBtn.style.color="#94a3b8",hiddenInput&&(hiddenInput.value="BUY")):(sellBtn.style.background="#ec4899",sellBtn.style.color="#ffffff",buyBtn.style.background="transparent",buyBtn.style.color="#94a3b8",hiddenInput&&(hiddenInput.value="SELL")),buyBtn.innerHTML=`<i class="bi bi-plus-circle-fill" style="font-size:16px!important;"></i> ${buyLabel}`,sellBtn.innerHTML=`<i class="bi bi-dash-circle-fill" style="font-size:16px!important;"></i> ${sellLabel}`);
    };

    window.setPortfolioAction=function(action){const buyBtn=document.getElementById("portfolioBuyBtn"),sellBtn=document.getElementById("portfolioSellBtn"),hiddenInput=document.getElementById("portfolioActionType");buyBtn&&sellBtn&&("BUY"===action?(buyBtn.style.background="#14b8a6",buyBtn.style.color="#ffffff",sellBtn.style.background="transparent",sellBtn.style.color="#94a3b8",hiddenInput&&(hiddenInput.value="BUY")):(sellBtn.style.background="#ec4899",sellBtn.style.color="#ffffff",buyBtn.style.background="transparent",buyBtn.style.color="#94a3b8",hiddenInput&&(hiddenInput.value="SELL")))};
    function processPortfolioAdd() {
      const symbol = document.getElementById('portfolioSymbol').value.trim().toUpperCase();
      const accountType = document.getElementById('portfolioAccountType').value;

      var field1El = document.getElementById('portfolioField1');
      var field1; // Entry Price (normal mode) or # of Months (Saving mode)

      if (window.portfolioIsSavingMode) {
          field1 = parseFloat(field1El.value.replace(/,/g, '')) || 0;
      } else {
          field1 = field1El.dataset.computedValue
              ? parseFloat(field1El.dataset.computedValue)
              : parseFloat(field1El.value.replace(/,/g, '')) || 0;
      }

      // Field2: Rate (Saving) or Volume (normal) — use rawValue for Rate since it's stored without the % sign
      var field2El = document.getElementById('portfolioField2');
      var field2 = window.portfolioIsSavingMode
        ? parseFloat(field2El.dataset.rawValue || field2El.value.replace('%', '')) || 0
        : parseFloat(field2El.value.replace(/,/g, '')) || 0;

      // Retrieve action value for normal mode from the hidden input, or note for saving mode
      const actionTypeEl = document.getElementById('portfolioActionType');
      const actionValue = actionTypeEl ? actionTypeEl.value : "BUY";
      const note = window.portfolioIsSavingMode 
          ? (document.getElementById('portfolioNote') ? document.getElementById('portfolioNote').value.trim() : "") 
          : actionValue;

      // capture selected bank account when in Saving mode
      const savingTargetAccount = window.portfolioIsSavingMode
          ? document.getElementById('portfolioTargetAccount').value
          : null;

      const errorEl = document.getElementById('modalErrorMessage');
      const successEl = document.getElementById('modalSuccessMessage');
      const submitBtn = document.getElementById('portfolioSubmitBtn');
      const cancelBtn = document.getElementById('modalCancelBtn');

      // Field3: Amount (Saving) or Entry Date (normal)
      var field3Value;
      if (window.portfolioIsSavingMode) {
          field3Value = parseFloat(document.getElementById('portfolioField3').value.replace(/,/g, '')) || 0;
      } else {
          if (portfolioCalState.selectedDate) {
              field3Value = portfolioCalState.selectedDate.toISOString().slice(0, 10);
          } else {
              field3Value = new Date().toISOString().slice(0, 10);
          }
      }

      // Validation
      if (!symbol || !accountType || !field1 || !field2 || !field3Value || (window.portfolioIsSavingMode && !savingTargetAccount)) {
          if (errorEl) {
              errorEl.textContent = "Please fill in all required fields.";
              errorEl.style.display = "block";
          }
          if (successEl) successEl.style.display = "none";
          return;
      }

      if (errorEl) errorEl.style.display = "none";
      if (successEl) successEl.style.display = "none";

      // 1. Build Payload
      var payload = {};
      if (window.portfolioIsSavingMode) {
          payload = {
              action: "portfolio_open_saving",
              bank: symbol,  
              account: savingTargetAccount,
              months: field1,
              rate: field2,
              amount: field3Value,
              note: note
          };
      } else {
          payload = {
              action: (accountType === "Forex") ? "portfolio_add_position_forex" : "portfolio_add_position",
              symbol: symbol,
              accountType: accountType,
              entryPrice: field1,
              volume: field2,
              entryDate: field3Value,
              note: note // Passes BUY or SELL from the hidden input field
          };
      }

      // 2. Perform optimistic local UI state updates instantly
      if (typeof fetchOrderSheetCSV === "function") {
          fetchOrderSheetCSV();
      }

      if (typeof triggerPaperFirework === "function") {
          triggerPaperFirework(null);
      }

      // 3. Close modal immediately
      if (typeof closeModal === "function") {
          closeModal();
      }

      // Reset button state for next modal invocation
      if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.style.opacity = "1";
          submitBtn.textContent = window.portfolioIsSavingMode ? "Open Saving" : "Add Position";
      }
      if (cancelBtn) {
          cancelBtn.disabled = false;
          cancelBtn.style.opacity = "1";
      }

      // 4. Send request asynchronously in background
      fetch(EXPENSE_APPS_SCRIPT_URL, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload)
      })
      .catch(function(err) {
          console.error("Background portfolio add sync error:", err);
      });
    }
    
    window.adjustPortfolioMonths=function(delta){var input=document.getElementById("portfolioField1");if(input){var next=(parseInt(input.value,10)||0)+delta;next<1&&(next=1),next>60&&(next=60),input.value=next}},window.handlePortfolioMonthsInput=function(el){var cleaned=el.value.replace(/[^\d]/g,"");el.value=cleaned},window.handlePortfolioMonthsBlur=function(el){var val=parseInt(el.value,10);isNaN(val)||val<1?el.value=1:el.value=val>60?60:val};
    var portfolioCalState={viewYear:(new Date).getFullYear(),viewMonth:(new Date).getMonth(),selectedDate:null};
    function togglePortfolioDatePicker(e){e.stopPropagation();var menu=document.getElementById("portfolio-cal-menu"),isOpen=menu.classList.contains("open");if(document.querySelectorAll(".col-menu").forEach(function(m){m.classList.remove("open")}),!isOpen){document.querySelectorAll('[id="portfolio-cal-menu"]').forEach(function(el){el!==menu&&el.remove()}),document.body.appendChild(menu);var rect=e.currentTarget.getBoundingClientRect();window.innerWidth<=400?(menu.style.position="fixed",menu.style.top=rect.bottom+6+"px",menu.style.left="50%",menu.style.right="auto",menu.style.transform="translateX(-50%)",menu.style.margin="0"):(menu.style.position="fixed",menu.style.top=rect.bottom+6+"px",menu.style.left=rect.left+"px",menu.style.transform="none"),menu.classList.add("open"),renderPortfolioCalendar()}}function renderPortfolioCalendar(){var label=document.getElementById("portfolio-cal-month-label"),grid=document.getElementById("portfolio-cal-grid");if(label&&grid){label.textContent=MONTH_NAMES[portfolioCalState.viewMonth]+" "+portfolioCalState.viewYear,grid.innerHTML="";for(var startDow=new Date(portfolioCalState.viewYear,portfolioCalState.viewMonth,1).getDay(),daysInMonth=new Date(portfolioCalState.viewYear,portfolioCalState.viewMonth+1,0).getDate(),daysInPrevMonth=new Date(portfolioCalState.viewYear,portfolioCalState.viewMonth,0).getDate(),today=new Date,i=0;i<42;i++){var cellDate,isOtherMonth=!1,dayNum=i-startDow+1;dayNum<1?(cellDate=new Date(portfolioCalState.viewYear,portfolioCalState.viewMonth-1,daysInPrevMonth+dayNum),isOtherMonth=!0):dayNum>daysInMonth?(cellDate=new Date(portfolioCalState.viewYear,portfolioCalState.viewMonth+1,dayNum-daysInMonth),isOtherMonth=!0):cellDate=new Date(portfolioCalState.viewYear,portfolioCalState.viewMonth,dayNum);var cellEl=document.createElement("div");cellEl.className="cal-day"+(isOtherMonth?" other-month":""),isSameDay(cellDate,today)&&cellEl.classList.add("today"),portfolioCalState.selectedDate&&isSameDay(cellDate,portfolioCalState.selectedDate)&&cellEl.classList.add("range-start","range-end"),cellEl.textContent=cellDate.getDate(),function(d){cellEl.addEventListener("click",function(e){e.stopPropagation(),portfolioCalState.selectedDate=d;var triggerText=document.getElementById("portfolioDateTriggerText");triggerText&&(triggerText.textContent=formatDateShort(d)),document.getElementById("portfolio-cal-menu").classList.remove("open")})}(cellDate),grid.appendChild(cellEl)}}}function portfolioCalNavigate(e,dir){e.stopPropagation(),portfolioCalState.viewMonth+=dir,portfolioCalState.viewMonth>11&&(portfolioCalState.viewMonth=0,portfolioCalState.viewYear++),portfolioCalState.viewMonth<0&&(portfolioCalState.viewMonth=11,portfolioCalState.viewYear--),renderPortfolioCalendar()}
    function handlePortfolioRateInput(el){var cleaned=el.value.replace(/,/g,'.').replace(/[^\d.]/g,""),parts=cleaned.split(".");parts.length>2&&(cleaned=parts[0]+"."+parts.slice(1).join("")),el.value=cleaned,el.dataset.rawValue=cleaned}
    function handlePortfolioRateBlur(el){var val=el.dataset.rawValue||el.value.replace("%","").replace(/,/g,'.');""===val||isNaN(parseFloat(val))?el.value="":el.value=val+"%"}
    function handlePortfolioRateFocus(el){el.value=el.dataset.rawValue||el.value.replace("%","")}
    function handlePortfolioVolumeInput(el){var cleaned=el.value.replace(/,/g,".").replace(/[^\d.]/g,""),parts=cleaned.split(".");parts.length>2&&(cleaned=parts[0]+"."+parts.slice(1).join("")),el.value=cleaned,el.dataset.rawValue=cleaned}
    function openPnlCalendarModal() {
        document.querySelectorAll('[id="portfolio-cal-menu"]').forEach(function(el) { el.remove(); });
        const backdrop = document.getElementById('modalBackdrop');
        const title = document.getElementById('modalTitle');
        const body = document.getElementById('modalBody');
        const modalContent = backdrop ? (backdrop.querySelector('.modal-content') || backdrop.firstElementChild) : null;

        modalContent&&(modalContent.style.width="90%",modalContent.style.maxWidth="90%",modalContent.style.margin="0",modalContent.style.padding="20px 18px",modalContent.style.display="flex",modalContent.style.flexDirection="column",modalContent.style.height="auto",modalContent.style.minHeight="630px",modalContent.style.maxHeight="94vh",modalContent.style.overflowY="auto",modalContent.style.boxSizing="border-box"),body&&(body.style.display="flex",body.style.flexDirection="column",body.style.gap="10px",body.style.overflow="visible");

        if (!backdrop || !title || !body) return;

        // 3. Set Modal Header
        title.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; width:100%;">
              <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
                  <button id="pnl-prev-nav" style="padding:0 2px; background:none; border:none; color:#94a3b8; cursor:pointer; font-size:16px;"><i class="bi bi-chevron-left"></i></button>
                  <span id="pnl-nav-title" style="white-space:nowrap; font-weight:600; font-size:15px; color:rgb(var(--k-248-249-250)); cursor:pointer;"></span>
                  <button id="pnl-next-nav" style="padding:0 2px; background:none; border:none; color:#94a3b8; cursor:pointer; font-size:16px;"><i class="bi bi-chevron-right"></i></button>
              </div>
              <div style="display:flex; align-items:center; gap:6px;">
                  <div style="background:rgb(var(--k-30-34-43)); padding:2px; border-radius:8px; display:flex; gap:1px;">
                      <button id="pnl-type-all" title="All types" aria-pressed="true" style="background:#00bfa5; color:#000; border:none; font-weight:600; font-size:12px; padding:4px 6px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; gap:3px; line-height:1.2; white-space:nowrap; font-family:'DM Sans',sans-serif;"><i class="bi bi-check-circle-fill" style="font-size:13px; color:#000;"></i><span>All</span></button>
                      <button id="pnl-type-forex" title="Forex only" aria-pressed="false" style="background:none; color:#94a3b8; border:none; font-weight:600; font-size:12px; padding:4px 6px; border-radius:6px; cursor:pointer; display:inline-flex; align-items:center; gap:3px; line-height:1.2; white-space:nowrap; font-family:'DM Sans',sans-serif;"><img src="${(typeof ACCOUNT_TYPE_ICONS !== 'undefined' && ACCOUNT_TYPE_ICONS.Forex) || A("cat-forex")}" alt="Forex" style="width:15px; height:15px; border-radius:4px; object-fit:cover;" /><span>only</span></button>
                  </div>
                  <div style="background:rgb(var(--k-30-34-43)); padding:2px; border-radius:8px; display:flex; gap:1px;">
                      <button id="pnl-view-daily" title="Daily" style="background:none; border:none; color:#94a3b8; font-weight:600; font-size:13px; padding:4px 8px; min-width:24px; border-radius:6px; cursor:pointer; font-family:'DM Sans',sans-serif;">D</button>
                      <button id="pnl-view-monthly" title="Monthly" style="background:none; border:none; color:#94a3b8; font-weight:600; font-size:13px; padding:4px 8px; min-width:24px; border-radius:6px; cursor:pointer; font-family:'DM Sans',sans-serif;">M</button>
                      <button id="pnl-view-quarterly" title="Quarterly" style="background:#00bfa5; border:none; color:#000; font-weight:600; font-size:13px; padding:4px 8px; min-width:24px; border-radius:6px; cursor:pointer; font-family:'DM Sans',sans-serif;">Q</button>
                      <button id="pnl-view-yearly" title="Yearly" style="background:none; border:none; color:#94a3b8; font-weight:600; font-size:13px; padding:4px 8px; min-width:24px; border-radius:6px; cursor:pointer; font-family:'DM Sans',sans-serif;">Y</button>
                  </div>
                  <button onclick="closeModal()" id="pnl-close-modal" style="padding:0 2px; background:none; border:none; color:#94a3b8; cursor:pointer; font-size:18px;"><i class="bi bi-x-lg"></i></button>
              </div>
          </div>
        `;

        body.innerHTML = `
          <div id="pnl-days-header" style="display:grid; grid-template-columns:repeat(6, 1fr); text-align:center; font-size:12px; color:#64748b; margin-bottom:2px; font-weight:600; flex-shrink:0;">
              <span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>TOTAL</span>
          </div>
          <div id="pnl-calendar-grid" style="display:grid; grid-template-columns:repeat(6, 1fr); gap:6px; flex-shrink:0; width:100%;"></div>

          <!-- Chart Section inside openPnlCalendarModal -->
          <div id="pnl-chart-container" style="position:relative; width:100%; flex-shrink:0; margin-top:8px; padding:4px 12px 14px; border-radius:12px; border:0px solid rgba(var(--k-255-255-255),0.05); box-sizing:border-box;">
              <div id="pnl-chart-summary-header" style="display: flex; justify-content: space-between; align-items: flex-start; padding:4px;">
                <div style="display: flex; flex-direction: column;">
                  <span id="pnl-summary-prev-title" style="font-size: 12px; color: #94a3b8; font-weight: 500; margin-bottom: 2px;">Last Month</span>
                  <div style="display: flex; align-items: baseline; gap: 4px;">
                    <span id="pnl-summary-prev-val" style="font-size: 22px; color: rgb(var(--k-248-249-250)); font-weight: 700; letter-spacing: -0.5px;">+$0.0M</span>
                    <span style="font-size: 11px; color: #64748b; font-weight: 500;"></span>
                  </div>
                </div>
                <div style="display: flex; flex-direction: column; text-align: right;">
                  <span id="pnl-summary-curr-title" style="font-size: 12px; color: #2dd4bf; font-weight: 500; margin-bottom: 2px;">This Month</span>
                  <div style="display: flex; align-items: baseline; justify-content: flex-end; gap: 4px;">
                    <span id="pnl-summary-curr-val" style="font-size: 22px; color: #2dd4bf; font-weight: 700; letter-spacing: -0.5px;">+$0.0M</span>
                    <span style="font-size: 11px; color: #2dd4bf; opacity: 0.8; font-weight: 500;"></span>
                  </div>
                </div>
              </div>
              
              <div style="position:relative; width:100%; height:118px;">
                  <canvas id="pnlPerformanceChart" style="width:100%; height:100%; display:block;"></canvas>
                  <div id="pnl-chart-tooltip" style="position:absolute; display:none; pointer-events:none; background:#1e293b; color:#f8fafc; padding:5px; border-radius:6px; font-size:11px; font-family:'DM Sans', sans-serif; border:1px solid rgba(var(--k-255-255-255),0.1); box-shadow:0 10px 15px -3px rgba(0,0,0,0.5); z-index:10; white-space:nowrap;"></div>
              </div>
          </div>

          <!-- Nested P/L Input Dialog -->
          <div id="pnl-input-dialog" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(var(--k-0-0-0),0.5); align-items:center; justify-content:center; z-index:10000; font-family:'DM Sans',sans-serif;">
              <div style="background:rgb(var(--k-30-34-43)); padding:20px; border-radius:16px; width:380px; color:rgb(var(--k-255-255-255)); box-shadow:0 8px 32px rgba(0,0,0,0.5);">
                  <div style="display:flex; align-items:center; gap:10px; margin-bottom:16px;">
                      <img id="pnl-modal-icon" src="${A("cat-stock")}" style="width:32px; height:32px; border-radius:6px; object-fit:cover;" />
                      <h3 id="pnl-input-date-title" style="margin:0; font-size:16px; color:rgb(var(--k-248-249-250)); font-weight:600;">Add P/L</h3>
                  </div>
                  
                  <div style="display:flex; gap:12px; margin-bottom:12px;">
                      <div style="flex:1; position:relative;">
                          <label style="display:block; color:#94a3b8; font-size:13px; margin-bottom:6px;">Symbol</label>
                          <div style="position:relative; display:flex; align-items:center;">
                              <input type="text" id="pnl-symbol-input" value="XAUUSD" placeholder="XAUUSD" autocomplete="off" style="width:100%; padding:10px 30px 10px 12px; background:rgb(var(--k-20-23-31)); border:none; border-radius:8px; color:rgb(var(--k-255-255-255)); box-sizing:border-box; outline:none; text-transform:uppercase; font-size:17px; font-family:'DM Sans',sans-serif;" />
                              <span id="pnl-clear-symbol-btn" onclick="document.getElementById('pnl-symbol-input').value=''; updateSymbolIcon(''); document.getElementById('pnl-symbol-dropdown').style.display='none'; document.getElementById('pnl-symbol-input').focus();" style="position:absolute; right:10px; cursor:pointer; color:#94a3b8; font-size:18px; user-select:none;">&times;</span>
                          </div>
                          <div id="pnl-symbol-dropdown" style="display:none; position:absolute; top:100%; left:0; width:100%; background:rgb(var(--k-20-23-31)); border-radius:8px; margin-top:4px; max-height:150px; overflow-y:auto; z-index:10001; box-shadow:0 4px 12px rgba(0,0,0,0.3);"></div>
                      </div>
                      <div style="flex:1; position:relative;">
                          <label style="display:block; color:#94a3b8; font-size:13px; margin-bottom:6px;">Volume</label>
                          <div style="position:relative; display:flex; align-items:center;">
                              <input type="text" id="pnl-vol-input" value="0.05" style="width:100%; padding:10px 30px 10px 12px; background:rgb(var(--k-20-23-31)); border:none; border-radius:8px; color:rgb(var(--k-255-255-255)); box-sizing:border-box; outline:none; font-size:18px; font-family:'DM Sans',sans-serif;" />
                              <span id="pnl-clear-vol-btn" onclick="document.getElementById('pnl-vol-input').value='';" style="position:absolute; right:10px; cursor:pointer; color:#94a3b8; font-size:18px; user-select:none;">&times;</span>
                          </div>
                      </div>
                  </div>

                  <div style="display:flex; gap:12px; margin-bottom:12px;">
                      <div style="flex:1;">
                          <label style="display:block; color:#94a3b8; font-size:13px; margin-bottom:6px;">Entry Price</label>
                          <input type="text" id="pnl-entry-price-input" placeholder="0.00" style="width:100%; padding:10px 12px; background:rgb(var(--k-20-23-31)); border:none; border-radius:8px; color:rgb(var(--k-255-255-255)); box-sizing:border-box; outline:none; font-size:18px; font-family:'DM Sans',sans-serif;" />
                      </div>
                      <div style="flex:1;">
                          <label style="display:block; color:#94a3b8; font-size:13px; margin-bottom:6px;">Exit Price</label>
                          <input type="text" id="pnl-exit-price-input" placeholder="0.00" style="width:100%; padding:10px 12px; background:rgb(var(--k-20-23-31)); border:none; border-radius:8px; color:rgb(var(--k-255-255-255)); box-sizing:border-box; outline:none; font-size:18px; font-family:'DM Sans',sans-serif;" />
                      </div>
                  </div>

                  <div style="display:flex; gap:12px; margin-bottom:20px;">
                      <div style="flex:1;">
                          <label style="display:block; color:#94a3b8; font-size:13px; margin-bottom:6px;">P/L Amount (₫):</label>
                          <input type="text" id="pnl-amount-input" placeholder="0" style="width:100%; padding:10px 12px; background:rgb(var(--k-20-23-31)); border:none; border-radius:8px; color:rgb(var(--k-255-255-255)); box-sizing:border-box; outline:none; font-size:18px; font-family:'DM Sans',sans-serif;" />
                      </div>
                      <div style="flex:1;">
                          <label style="display:block; color:#94a3b8; font-size:15px; margin-bottom:6px;">Action</label>
                          <div style="display:flex; background:rgb(var(--k-20-23-31)); border-radius:12px; padding:2px; height:39px; box-sizing:border-box; align-items:center;">
                              <button type="button" id="pnl-action-long" onclick="setPnLAction('LONG')" style="flex:1; height:100%; border:none; border-radius:10px; background:#14b8a6; color:#fff; font-size:14px; font-weight:600; cursor:pointer; font-family:'DM Sans',sans-serif; display:flex; align-items:center; justify-content:center; gap:4px;">
                                  <i class="bi bi-plus-circle-fill" style="font-size:16px!important;"></i> Buy
                              </button>
                              <button type="button" id="pnl-action-short" onclick="setPnLAction('SHORT')" style="flex:1; height:100%; border:none; border-radius:10px; background:transparent; color:#94a3b8; font-size:14px; font-weight:600; cursor:pointer; font-family:'DM Sans',sans-serif; display:flex; align-items:center; justify-content:center; gap:4px;">
                                  <i class="bi bi-dash-circle-fill" style="font-size:16px!important;"></i> Sell
                              </button>
                          </div>
                          <input type="hidden" id="pnl-action-type" value="LONG" />
                      </div>
                  </div>

                  <div id="pnl-error-message" style="display:none; padding:10px 12px; margin-bottom:12px; background:rgba(220,53,69,0.1); color:#ea868f; border-radius:8px; font-size:12px; font-weight:500;"></div>
                  <div style="display:flex; justify-content:flex-end; gap:8px;">
                      <button id="pnl-cancel-input" style="padding:8px 14px; background:none; border:none; color:#94a3b8; cursor:pointer; font-size:14px; font-family:'DM Sans',sans-serif;">Cancel</button>
                      <button id="pnl-save-input" style="padding:8px 16px; background:#00bfa5; border:none; border-radius:10px; color:#000; font-weight:600; cursor:pointer; font-size:14px; font-family:'DM Sans',sans-serif;">Save</button>
                  </div>
              </div>
          </div>
        `;

        backdrop.classList.add('active');
        backdrop.style.pointerEvents = 'auto';

        if (!window._pnlSavedNavDate) {
          window._pnlSavedNavDate = new Date();
        }
        let currentNavDate = new Date(window._pnlSavedNavDate);
        let currentView = 'daily';
        let pnlData = {};
        let selectedDateStr = '';
        let symbolIconMap = {};
        let pnlRows = [];
        let forexOnly = false;
        const isForex = r => (r.type || '').trim().toLowerCase() === 'forex';
        
        const rebuildPnlData = () => {
          pnlData = {};
          pnlRows.forEach(r => {
            if (forexOnly && !isForex(r)) return;
            const e = pnlData[r.dateKey];
            if (e) {
              e.amount += r.amount;
              if (r.symbol) e.symbol = r.symbol;
              if (r.volume) e.volume = r.volume;
              if (r.entryPrice) e.entryPrice = r.entryPrice;
              if (r.exitPrice) e.exitPrice = r.exitPrice;
              if (r.action) e.action = r.action;
            } else {
              pnlData[r.dateKey] = { amount: r.amount, symbol: r.symbol, volume: r.volume, entryPrice: r.entryPrice, exitPrice: r.exitPrice, action: r.action };
            }
          });
        };

        const updateTypeBtn = () => {
          const allB = document.getElementById('pnl-type-all'), fxB = document.getElementById('pnl-type-forex');
          if (!allB || !fxB) return;
          const paint = (btn, active) => {
            btn.style.background = active ? '#00bfa5' : 'none';
            btn.style.color = active ? '#000' : '#94a3b8';
            btn.setAttribute('aria-pressed', active ? 'true' : 'false');
          };
          paint(allB, !forexOnly);
          paint(fxB, forexOnly);
          const chk = allB.querySelector('i'); if (chk) chk.style.color = !forexOnly ? '#000' : '#00bfa5';
        };

        const initTypeFilter = () => {
          const allB = document.getElementById('pnl-type-all'), fxB = document.getElementById('pnl-type-forex');
          if (!allB || !fxB) return;
          const setFilter = v => { 
            if (forexOnly === v) return; 
            forexOnly = v; 
            rebuildPnlData(); 
            updateTypeBtn(); 
            renderView(); 
          };
          allB.onclick = () => setFilter(false);
          fxB.onclick = () => setFilter(true);
          updateTypeBtn();
        };

        const openPnlDialog = dateStr => {
          selectedDateStr = dateStr;
          const entryData = pnlData[dateStr], hasData = entryData !== undefined && entryData.amount !== undefined;
          const dateTitle = document.getElementById("pnl-input-date-title");
          if (dateTitle) dateTitle.innerText = `Add P/L for ${dateStr}`;
          const currentSymbol = hasData && entryData.symbol ? entryData.symbol : "XAUUSD";
          const currentVol = hasData && entryData.volume ? entryData.volume : "0.05";
          const amtInput = document.getElementById("pnl-amount-input"); if (amtInput) amtInput.value = hasData ? formatAmountValue(entryData.amount) : "";
          const symInput = document.getElementById("pnl-symbol-input"); if (symInput) symInput.value = currentSymbol;
          updateSymbolIcon(currentSymbol);
          const volInput = document.getElementById("pnl-vol-input"); if (volInput) volInput.value = currentVol;
          const entryInput = document.getElementById("pnl-entry-price-input"); if (entryInput) entryInput.value = hasData && entryData.entryPrice ? formatAmountValue(entryData.entryPrice) : "";
          const exitInput = document.getElementById("pnl-exit-price-input"); if (exitInput) exitInput.value = hasData && entryData.exitPrice ? formatAmountValue(entryData.exitPrice) : "";
          setPnLAction(hasData && entryData.action ? entryData.action : "BUY");
          const errEl = document.getElementById("pnl-error-message"); if (errEl) errEl.style.display = "none";
          const dropdown = document.getElementById("pnl-symbol-dropdown"); if (dropdown) dropdown.style.display = "none";
          const inputDlg = document.getElementById("pnl-input-dialog"); if (inputDlg) inputDlg.style.display = "flex";
        };

        const defaultSymbols = ["BTCUSD", "XAUUSD", "XAGUSD", "ETHUSD", "USDJPY"];
        const fetchSymbolIcons = async () => {
          try {
            const res = await fetch(`${GOOGLE_SHEET_CSV_URL}1012065455`);
            (await res.text()).split("\n").forEach(row => {
              if(!row.trim()) return;
              const cols = row.split(",").map(col => col.trim().replace(/^["']|["']$/g,""));
              if(cols.length >= 2) { const sym = cols[0].toUpperCase(), url = cols[1]; sym && url && (symbolIconMap[sym] = url); }
            });
          } catch(err) { console.error("Error fetching symbol icons", err); }
        };

        window.updateSymbolIcon = function(symbol) {
          const iconEl = document.getElementById("pnl-modal-icon") || document.getElementById("portfolioModalIcon");
          if(!iconEl) return;
          const cleanSymbol = symbol.trim().toUpperCase();
          symbolIconMap[cleanSymbol] ? iconEl.src = symbolIconMap[cleanSymbol] : iconEl.src = A("cat-stock");
        };

        const symbolInput = document.getElementById('pnl-symbol-input');
        const symbolDropdown = document.getElementById('pnl-symbol-dropdown');
        symbolInput && (symbolInput.oninput = e => {
          const val = e.target.value.trim().toUpperCase();
          updateSymbolIcon(val);
          const filtered = defaultSymbols.filter(s => s.includes(val));
          filtered.length > 0 && val.length > 0 && symbolDropdown ? (
            symbolDropdown.innerHTML = filtered.map(s => `<div class="pnl-sym-option" style="padding:8px 12px;font-size:13px;cursor:pointer;color:rgb(var(--k-248-249-250));" onmouseover="this.style.background='#1e222b'" onmouseout="this.style.background='transparent'">${s}</div>`).join(""),
            symbolDropdown.style.display = "block",
            symbolDropdown.querySelectorAll(".pnl-sym-option").forEach(opt => {
              opt.onclick = () => { symbolInput.value = opt.innerText; updateSymbolIcon(opt.innerText); symbolDropdown.style.display = "none"; }
            })
          ) : symbolDropdown && (symbolDropdown.style.display = "none");
        });

        window.formatAmountValue = function(val) {
          if(null == val || "" === val) return "";
          let parts = String(val).replace(/[^0-9.-]/g,"").split(".");
          return parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,","), parts.join(".");
        };

        const amountInput = document.getElementById("pnl-amount-input");
        amountInput && (amountInput.oninput = e => { e.target.value = formatAmountValue(e.target.value); });

        window.setPnLAction = function(action) {
          const longBtn = document.getElementById("pnl-action-long"), shortBtn = document.getElementById("pnl-action-short"), hiddenInput = document.getElementById("pnl-action-type");
          longBtn && shortBtn && hiddenInput && ("BUY" === action || "LONG" === action ? (
            longBtn.style.background = "#14b8a6", longBtn.style.color = "#fff", shortBtn.style.background = "transparent", shortBtn.style.color = "#94a3b8", hiddenInput.value = "BUY"
          ) : (
            shortBtn.style.background = "#ec4899", shortBtn.style.color = "#fff", longBtn.style.background = "transparent", longBtn.style.color = "#94a3b8", hiddenInput.value = "SELL"
          ));
        };

        const formatVndShort = val => {
          const num = parseFloat(val);
          if (isNaN(num) || 0 === num) return "";
          const absVal = Math.abs(num);
          let formatted = absVal >= 1e9 ? (absVal / 1e9).toFixed(1) + "B" : (absVal / 1e6).toFixed(1) + "M";
          return num >= 0 ? "+" + formatted : "-" + formatted;
        };

        const setView = view => {
          currentView = view;
          ["daily", "monthly", "quarterly", "yearly"].forEach(v => {
            const btn = document.getElementById(`pnl-view-${v}`);
            btn && (v === view ? (btn.style.background = "#00bfa5", btn.style.color = "#000") : (btn.style.background = "none", btn.style.color = "#94a3b8"));
          });
          const daysHeader = document.getElementById("pnl-days-header");
          daysHeader && (daysHeader.style.display = "daily" === view ? "grid" : "none");
          renderView();
        };

        ['daily', 'monthly', 'quarterly', 'yearly'].forEach(v => {
          const btn = document.getElementById(`pnl-view-${v}`);
          if(btn) btn.onclick = () => setView(v);
        });
        
        const fetchPnlData = async () => {
          try {
            const res = await fetch(`${GOOGLE_SHEET_CSV_URL}1158462025`), text = await res.text();
            pnlRows = [];
            text.split("\n").forEach(row => {
              if(!row.trim()) return;
              const cols = row.split(",").map(col => col.trim().replace(/^["']|["']$/g,""));
              if(cols.length >= 2) {
                const dateKey = cols[0].split("T")[0].split(" ")[0], amountVal = parseFloat(cols[1].replace(/,/g,""));
                dateKey && !isNaN(amountVal) && pnlRows.push({ dateKey: dateKey, amount: amountVal, type: (cols[2] || "").trim(), symbol: cols[3] ? cols[3].toUpperCase() : "", volume: cols[4] || "", entryPrice: parseFloat(cols[5]) || "", exitPrice: parseFloat(cols[6]) || "", action: cols[7] ? cols[7].toUpperCase() : "" });
              }
            });
            rebuildPnlData();
            updateTypeBtn();
          } catch(err) { console.error("Error fetching PnL data", err); }
          renderView();
        };

        // ===== Color Helper: Green/Teal/Blue for >0, Pink for <0 =====
        const getPnlBgColor = (val, hasData) => {
          if (!hasData || val === 0) return "#1e222b";
          if (val > 0) {
            const abs = Math.abs(val);
            if (abs >= 10e6) return "#134e4a"; // >=10M - teal đậm nhất
            if (abs >= 5e6)  return "#115e59"; // >=5M
            if (abs >= 2e6)  return "#0f766e"; // >=2M
            if (abs >= 1e6)  return "#0d9488"; // >=1M
            return "#12a594";                   // <1M - teal nhạt nhất
          } else {
            const abs = Math.abs(val);
            if (abs >= 10e6) return "#881337"; // >=10M - đậm nhất
            if (abs >= 5e6)  return "#9f1239"; // >=5M
            if (abs >= 2e6)  return "#be123c"; // >=2M
            if (abs >= 1e6)  return "#e11d48"; // >=1M
            return "#f43f5e";                   // <1M - nhạt nhất
          }
        };

        const getCellTextColors = (val, hasData) => {
          if (!hasData || val === 0) return { title: "#f8f9fa", value: "#64748b" };
          if (val < 0) return { title: "#ffffff", value: "#fbcfe8" }; // Pink text nhạt
          return { title: "#ffffff", value: "#ccfbf1" }; // Teal/Green text nhạt
        };

        // ===== Quarterly view =====
        const Q_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const qRange = { start: 0, end: 0 };
        
        const isoWeekNum = (y, m, d) => {
          const dt = new Date(Date.UTC(y, m, d));
          const day = dt.getUTCDay() || 7;
          dt.setUTCDate(dt.getUTCDate() + 4 - day);
          const yStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
          return Math.ceil(((dt - yStart) / 86400000 + 1) / 7);
        };

        const buildQMonth = mi => {
          const y = Math.floor(mi / 12), m = ((mi % 12) + 12) % 12;
          const totalDays = new Date(y, m + 1, 0).getDate();
          const keyOf = d => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          const CELL_H = "22px";

          let monthSum = 0, monthHas = false;
          for (let d = 1; d <= totalDays; d++) {
            const e = pnlData[keyOf(d)];
            if (e && e.amount !== undefined) { monthSum += e.amount; monthHas = true; }
          }
          const block = document.createElement("div");
          block.className = "pnl-q-month";
          block.dataset.mi = mi;
          block.style.cssText = "margin-bottom:8px;"; 
          
          const mColor = monthHas ? (monthSum < 0 ? "#f43f5e" : "#2dd4bf") : "#64748b";
          const fmtMonth = (typeof formatValue === "function") ? formatValue : formatVndShort;
          const fmtMonth3 = v => { const a = Math.abs(v), sg = v < 0 ? "-" : "+"; const t = a >= 1e9 ? (a/1e9).toFixed(3)+"B" : a >= 1e6 ? (a/1e6).toFixed(3)+"M" : a >= 1e3 ? (a/1e3).toFixed(3)+"K" : a.toFixed(0); return sg + t + " ₫"; };
          const formattedMonthSum = (monthHas && monthSum !== 0) ? fmtMonth3(monthSum) : "";

          block.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:baseline;padding:0 2px 2px;">
              <span style="font-size:12px;font-weight:700;color:rgb(var(--k-248-249-250));">${Q_MONTHS[m]} ${y}</span>
              <span style="font-size:15px;font-weight:700;color:${mColor};letter-spacing:-0.5px;">${formattedMonthSum}</span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(6,1fr);gap:2px;text-align:center;font-size:8px;color:#64748b;font-weight:600;margin-bottom:1px;">
              <span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>WK</span>
            </div>`;

          const g = document.createElement("div");
          g.style.cssText = "display:grid;grid-template-columns:repeat(6,1fr);gap:2px;";
          const now = new Date();
          let weekSum = 0, weekHas = false, inWeek = 0, lastD = 1;

          const addWeek = () => {
            const bg = getPnlBgColor(weekSum, weekHas);
            const valColor = weekHas ? (weekSum < 0 ? "#fbcfe8" : "#ccfbf1") : "#64748b";
            const c = document.createElement("div");
            c.style.cssText = `height:${CELL_H};background:${bg};border-radius:4px;display:flex;align-items:center;justify-content:space-between;padding:0 4px;box-sizing:border-box;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(var(--k-255-255-255),0.08);`;
            c.title = `Week ${isoWeekNum(y, m, lastD)}`;
            c.innerHTML = `<span style="font-size:8px;font-weight:600;color:rgb(var(--k-203-213-225));">W${isoWeekNum(y, m, lastD)}</span>${weekHas ? `<span style="font-size:9px;font-weight:600;color:${valColor};">${formatVndShort(weekSum)}</span>` : ""}`;
            g.appendChild(c);
            weekSum = 0; weekHas = false; inWeek = 0;
          };

          const firstIdx = (new Date(y, m, 1).getDay() + 6) % 7;
          if (firstIdx < 5) for (let i = 0; i < firstIdx; i++) { g.appendChild(document.createElement("div")); inWeek++; }

          for (let d = 1; d <= totalDays; d++) {
            const dow = new Date(y, m, d).getDay();
            if (dow === 0 || dow === 6) continue;
            const dateStr = keyOf(d), e = pnlData[dateStr];
            const has = e !== undefined && e.amount !== undefined, amt = has ? e.amount : 0;
            if (has) { weekSum += amt; weekHas = true; }
            lastD = d;
            const bg = getPnlBgColor(amt, has);
            const isToday = y === now.getFullYear() && m === now.getMonth() && d === now.getDate();
            const valColor = has ? (amt < 0 ? "#fbcfe8" : "#ccfbf1") : "#64748b";
            
            const cell = document.createElement("div");
            cell.style.cssText = `height:${CELL_H};background:${bg};border-radius:4px;display:flex;align-items:center;justify-content:space-between;padding:0 4px;box-sizing:border-box;overflow:hidden;cursor:pointer;transition:background 0.2s;${isToday ? "box-shadow:0 0 0 1.5px #fbbf24;" : ""}`;
            cell.title = `${dateStr}${has ? " · " + formatVndShort(amt) : ""}`;
            cell.onmouseover = () => cell.style.background = "#282e3d";
            cell.onmouseout = () => cell.style.background = bg;
            cell.onclick = () => openPnlDialog(dateStr);

            const dayBadgeBg = has ? (amt < 0 ? "rgba(244, 63, 94, 0.6)" : "rgba(13, 148, 136, 0.6)") : "rgba(255, 255, 255, 0.08)";
            const dayBadgeColor = isToday ? "#fbbf24" : "#f8f9fa";

            cell.innerHTML = `
              <span style="min-width:14px;height:14px;background:${dayBadgeBg};border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:8px;font-weight:${isToday ? 700 : 600};color:${dayBadgeColor};padding:0 2px;">${d}</span>
              <span style="font-size:9px;font-weight:600;color:${valColor};">${has ? formatVndShort(amt) : ""}</span>
            `;
            g.appendChild(cell);
            inWeek++;
            if (dow === 5) addWeek();
          }
          if (inWeek > 0) {
            while (inWeek < 5) { g.appendChild(document.createElement("div")); inWeek++; }
            addWeek();
          }
          block.appendChild(g);
          return block;
        };

        const updateQTitle = wrap => {
          const top = wrap.getBoundingClientRect().top;
          for (let i = 0; i < wrap.children.length; i++) {
            if (wrap.children[i].getBoundingClientRect().bottom > top + 40) {
              const mi = parseInt(wrap.children[i].dataset.mi, 10), y = Math.floor(mi / 12), m = mi % 12;
              const t = document.getElementById("pnl-nav-title");
              if (t) t.innerText = `${Q_MONTHS[m]} ${y}`;
              break;
            }
          }
        };

        const onQScroll = wrap => {
          if (currentView !== "quarterly" || !wrap.isConnected) return;
          const dataMonths = Object.keys(pnlData).map(k => {
            const parts = k.split("-");
            return parseInt(parts[0], 10) * 12 + (parseInt(parts[1], 10) - 1);
          });
          const minDataMi = dataMonths.length ? Math.min(...dataMonths) : (2023 * 12);
          const oldestAllowedMi = Math.max(minDataMi - 2, 2000 * 12);

          if (wrap.scrollTop + wrap.clientHeight >= wrap.scrollHeight - 250 && qRange.end < 2100 * 12) {
            for (let i = 0; i < 3; i++) wrap.appendChild(buildQMonth(++qRange.end));
          }
          if (wrap.scrollTop <= 150 && qRange.start > oldestAllowedMi) {
            const prevH = wrap.scrollHeight, prevTop = wrap.scrollTop;
            const frag = document.createDocumentFragment(), newStart = Math.max(qRange.start - 3, oldestAllowedMi);
            if (newStart < qRange.start) {
              for (let mi = newStart; mi < qRange.start; mi++) frag.appendChild(buildQMonth(mi));
              qRange.start = newStart;
              wrap.insertBefore(frag, wrap.firstChild);
              wrap.scrollTop = prevTop + (wrap.scrollHeight - prevH);
            }
          }
          updateQTitle(wrap);
        };

        const renderQuarterly = grid => {
          const mi0 = currentNavDate.getFullYear() * 12 + currentNavDate.getMonth();
          const wrap = document.createElement("div");
          wrap.id = "pnl-q-wrap";
          wrap.style.cssText = "height:295px;max-height:295px;overflow-y:scroll;overflow-x:hidden;overflow-anchor:none;scrollbar-width:thin;-webkit-overflow-scrolling:touch;";
          grid.appendChild(wrap);
          
          const dataMonths = Object.keys(pnlData).map(k => {
            const parts = k.split("-");
            return parseInt(parts[0], 10) * 12 + (parseInt(parts[1], 10) - 1);
          });
          const minDataMi = dataMonths.length ? Math.min(...dataMonths) : (2023 * 12);
          const oldestAllowedMi = Math.max(minDataMi - 2, 2000 * 12);

          qRange.start = Math.max(mi0 - 11, oldestAllowedMi);
          qRange.end = mi0;

          for (let mi = qRange.start; mi <= qRange.end; mi++) {
            wrap.appendChild(buildQMonth(mi));
          }

          // đảm bảo luôn đủ nội dung để scroll được
          let guard = 0;
          while (wrap.scrollHeight <= wrap.clientHeight + 40 && qRange.start > oldestAllowedMi && guard++ < 60) {
            wrap.insertBefore(buildQMonth(--qRange.start), wrap.firstChild);
          }

          wrap.scrollTop = wrap.scrollHeight;
          setTimeout(() => { wrap.scrollTop = wrap.scrollHeight; updateQTitle(wrap); }, 10);
          updateQTitle(wrap);

          let ticking = false;
          wrap.onscroll = () => { 
            if (ticking) return; 
            ticking = true; 
            setTimeout(() => { ticking = false; onQScroll(wrap); }, 80); 
          };
        };

        const renderView = () => {
          const grid = document.getElementById("pnl-calendar-grid");
          if (!grid) return;
          grid.innerHTML = "";
          grid.style.gap = "4px";
          grid.style.display = "quarterly" === currentView ? "block" : "grid";
          
          const chartContainer = document.getElementById('pnl-chart-container');
          if (chartContainer) {
            chartContainer.style.display = ("yearly" === currentView) ? 'none' : 'block';
          }

          const navVis = "quarterly" === currentView ? "hidden" : "visible";
          const pnBtn = document.getElementById("pnl-prev-nav"), nnBtn = document.getElementById("pnl-next-nav");
          if (pnBtn) pnBtn.style.visibility = navVis;
          if (nnBtn) nnBtn.style.visibility = navVis;
          const year = currentNavDate.getFullYear(), month = currentNavDate.getMonth();
          const navTitle = document.getElementById("pnl-nav-title");

          let cellIndex = 0;

          if ("daily" === currentView) {
            if (navTitle) navTitle.innerText = `${year}-${String(month+1).padStart(2,"0")}`;
            grid.style.gridTemplateColumns = "repeat(6, 1fr)";
            grid.style.maxHeight = "none";
            
            const totalDays = new Date(year, month + 1, 0).getDate();

            let weekSum = 0, weekHasData = false, daysInCurrentWeek = 0;
            const firstDayObj = new Date(year, month, 1);
            let firstDayIndex = (firstDayObj.getDay() + 6) % 7;
            if (firstDayIndex < 5) {
              for (let i = 0; i < firstDayIndex; i++) { grid.appendChild(document.createElement("div")); daysInCurrentWeek++; }
            }

            for (let day = 1; day <= totalDays; day++) {
              const dObj = new Date(year, month, day);
              const dayOfWeek = dObj.getDay();
              if (dayOfWeek === 0 || dayOfWeek === 6) continue;
              const dateStr = `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
              const entryData = pnlData[dateStr];
              const hasData = entryData !== undefined && entryData.amount !== undefined;
              const amount = hasData ? entryData.amount : 0;
              const isNegative = hasData && amount < 0;
              if (hasData) { weekSum += amount; weekHasData = true; }
              const nowRef = new Date();
              const isToday = year === nowRef.getFullYear() && month === nowRef.getMonth() && day === nowRef.getDate();
              
              const cellBg = getPnlBgColor(amount, hasData);
              const valueTextColor = hasData ? (isNegative ? "#fbcfe8" : "#ccfbf1") : "#64748b";
              
              const cell = document.createElement("div");
              cell.style.cssText = `height:42px;background:${cellBg};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;position:relative;transition:background 0.2s;`;
              cell.onmouseover = () => cell.style.background = "#282e3d";
              cell.onmouseout = () => cell.style.background = cellBg;

              const dayBadgeBg = hasData ? (isNegative ? "rgba(244, 63, 94, 0.6)" : "rgba(13, 148, 136, 0.6)") : "rgba(255, 255, 255, 0.08)";
              const dayBadgeColor = isToday ? "#fbbf24" : "#f8f9fa";

              cell.innerHTML = `
                <span style="width:16px;height:16px;background:${dayBadgeBg};border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:9px;line-height:1;font-weight:${isToday ? '700' : '600'};color:${dayBadgeColor};">${day}</span>
                <span style="font-size:12px;line-height:1.1;color:${valueTextColor};margin-top:2px;font-weight:600;">${hasData ? formatVndShort(amount) : ''}</span>
              `;

              cell.onclick = () => openPnlDialog(dateStr);
              cell.classList.add("pnl-animated-cell");
              cell.style.animationDelay = `${Math.min(cellIndex * 0.018, 0.45)}s`;
              cellIndex++;

              grid.appendChild(cell);
              daysInCurrentWeek++;

              if (dayOfWeek === 5) {
                const totalCell = document.createElement("div");
                const isTotNeg = weekHasData && weekSum < 0;
                const totalBg = getPnlBgColor(weekSum, weekHasData);
                const totalValColor = weekHasData ? (isTotNeg ? '#fbcfe8' : '#ccfbf1') : '#64748b';

                totalCell.style.cssText = `height:42px;background:${totalBg};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;`;
                totalCell.innerHTML = `
                  ${weekHasData ? '<span style="font-size:11px;line-height:1.1;color:rgb(var(--k-203-213-225));font-weight:600;">∑</span>' : ""}
                  <span style="font-size:13px;line-height:1.1;color:${totalValColor};margin-top:1px;font-weight:600;">${weekHasData ? formatVndShort(weekSum) : ''}</span>
                `;
                grid.appendChild(totalCell);
                weekSum = 0; weekHasData = false; daysInCurrentWeek = 0;
              }
            }

            if (daysInCurrentWeek > 0) {
              while (daysInCurrentWeek < 5) { grid.appendChild(document.createElement("div")); daysInCurrentWeek++; }
              const totalCell = document.createElement("div");
              const isTotNeg = weekHasData && weekSum < 0;
              const totalBg = getPnlBgColor(weekSum, weekHasData);
              totalCell.style.cssText = `height:42px;background:${totalBg};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;`;
              totalCell.innerHTML = `
                ${weekHasData ? '<span style="font-size:11px;line-height:1.1;color:rgb(var(--k-203-213-225));font-weight:600;">∑</span>' : ""}
                <span style="font-size:13px;line-height:1.1;color:${weekHasData ? (isTotNeg ? '#fbcfe8' : '#ccfbf1') : '#64748b'};margin-top:1px;font-weight:600;">${weekHasData ? formatVndShort(weekSum) : ''}</span>
              `;
              grid.appendChild(totalCell);
            }

            const daysInCurrMonth = new Date(year, month + 1, 0).getDate(), daysInPrevMonth = new Date(year, month, 0).getDate(), maxDays = Math.max(daysInCurrMonth, daysInPrevMonth);
            const currMonthData = [], prevMonthData = [], labels = [], prevDateObj = new Date(year, month - 1, 1), prevYear = prevDateObj.getFullYear(), prevMonth = prevDateObj.getMonth();
            
            for(let d = 1; d <= maxDays; d++) {
              labels.push(`${d}`);
              const currKey = `${year}-${String(month+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
              if(d <= daysInCurrMonth) {
                currMonthData.push(pnlData[currKey] ? pnlData[currKey].amount : 0);
              }
              const prevKey = `${prevYear}-${String(prevMonth+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
              if(d <= daysInPrevMonth) {
                prevMonthData.push(pnlData[prevKey] ? pnlData[prevKey].amount : 0);
              }
            }
            updateChartSummaryHeader(currMonthData, prevMonthData, true, year, month);
            setTimeout(() => drawPnlChart(labels, currMonthData, prevMonthData, 1.3, true), 50);

        } else if ("monthly" === currentView) {
            if (navTitle) navTitle.innerText = `${year}`;
            grid.style.gridTemplateColumns = "repeat(4, 1fr)";
            grid.style.maxHeight = "none";

            const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            const monthlyTotals = monthNames.map((_, mIdx) => {
              let total = 0, count = 0;
              Object.keys(pnlData).forEach(dKey => {
                if (dKey.startsWith(`${year}-${String(mIdx + 1).padStart(2, "0")}`)) { total += pnlData[dKey].amount; count++; }
              });
              return { total, hasData: count > 0 };
            });

            let qSum = 0, qHasData = false;
            monthNames.forEach((mName, mIdx) => {
              const { total: monthlyTotal, hasData } = monthlyTotals[mIdx];
              const defaultBg = getPnlBgColor(monthlyTotal, hasData);
              if (hasData) { qSum += monthlyTotal; qHasData = true; }
              const { title: titleColor, value: valueColor } = getCellTextColors(monthlyTotal, hasData);

              const cell = document.createElement("div");
              cell.style.cssText = `height:60px;background:${defaultBg};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;transition:background 0.2s;`;
              cell.onmouseover = () => cell.style.background = "#282e3d";
              cell.onmouseout = () => cell.style.background = defaultBg;
              
              cell.innerHTML = `
                <span style="font-size: 14px; line-height:1.1; color: ${titleColor}; font-weight: 600;">${mName}</span>
                <span style="font-size: 15px; line-height:1.1; color: ${valueColor}; margin-top: 2px; font-weight: 600;">${hasData ? formatVndShort(monthlyTotal) : ""}</span>
              `;
              cell.onclick = () => { currentNavDate.setMonth(mIdx); window._pnlSavedNavDate = new Date(currentNavDate); setView("daily"); };
              grid.appendChild(cell);

              if ((mIdx + 1) % 3 === 0) {
                const qNum = (mIdx + 1) / 3;
                const qBg = getPnlBgColor(qSum, qHasData);
                const { title: qTitleColor, value: qValueColor } = getCellTextColors(qSum, qHasData);

                const qCell = document.createElement("div");
                qCell.style.cssText = `height:60px;background:${qBg};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;`;
                qCell.innerHTML = `
                  <span style="font-size:15px;line-height:1.1;color:${qTitleColor};font-weight:600;">∑Q${qNum}</span>
                  <span style="font-size:15px;line-height:1.1;color:${qValueColor};margin-top:2px;font-weight:600;">${qHasData ? formatVndShort(qSum) : ""}</span>
                `;
                qCell.style.cursor = "pointer";
                qCell.onclick = () => { currentNavDate.setDate(1); currentNavDate.setMonth(mIdx - 2); window._pnlSavedNavDate = new Date(currentNavDate); setView("quarterly"); };
                grid.appendChild(qCell);
                qSum = 0; qHasData = false;
              }
            });

            const currYearData = [], prevYearData = [];
            monthNames.forEach((m, idx) => {
              const mStr = String(idx + 1).padStart(2, "0");
              let currSum = 0; Object.keys(pnlData).forEach(dKey => { dKey.startsWith(`${year}-${mStr}`) && (currSum += pnlData[dKey].amount || 0); }); currYearData.push(currSum);
              let prevSum = 0; Object.keys(pnlData).forEach(dKey => { dKey.startsWith(`${year-1}-${mStr}`) && (prevSum += pnlData[dKey].amount || 0); }); prevYearData.push(prevSum);
            });
            updateChartSummaryHeader(currYearData, prevYearData, false, year, month);
            setTimeout(() => drawPnlChart(monthNames, currYearData, prevYearData, 1.7, false), 50);

        } else if ("quarterly" === currentView) {
            renderQuarterly(grid);
            {
              const qMonthNames = Q_MONTHS;
              const qCurr = [], qPrev = [];
              qMonthNames.forEach((mn, idx) => {
                const mStr = String(idx + 1).padStart(2, "0");
                let cs = 0, ps = 0;
                Object.keys(pnlData).forEach(dKey => {
                  if (dKey.startsWith(`${year}-${mStr}`)) cs += pnlData[dKey].amount || 0;
                  else if (dKey.startsWith(`${year-1}-${mStr}`)) ps += pnlData[dKey].amount || 0;
                });
                qCurr.push(cs); qPrev.push(ps);
              });
              updateChartSummaryHeader(qCurr, qPrev, false, year, month);
              setTimeout(() => drawPnlChart(qMonthNames, qCurr, qPrev, 1.7, false), 50);
            }

        } else if ("yearly" === currentView) {
            if (navTitle) navTitle.innerText = `${year-4} - ${year+3}`;
            grid.style.gridTemplateColumns = "repeat(2, 1fr)";
            grid.style.maxHeight = "none";

            const startYear = year - 4;
            for (let y = startYear; y <= startYear + 7; y++) {
              let yearlyTotal = 0, count = 0;
              Object.keys(pnlData).forEach(dKey => { if (dKey.startsWith(`${y}`)) { yearlyTotal += pnlData[dKey].amount; count++; } });
              const hasData = count > 0;
              const cellBg = getPnlBgColor(yearlyTotal, hasData);
              const { title: yTitleColor, value: yValColor } = getCellTextColors(yearlyTotal, hasData);

              const cell = document.createElement("div");
              cell.style.cssText = `padding:10px 8px;background:${cellBg};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;transition:background 0.2s;`;
              cell.onmouseover = () => cell.style.background = "#282e3d";
              cell.onmouseout = () => cell.style.background = cellBg;
              cell.innerHTML = `
                <span style="font-size:14px;color:${yTitleColor};font-weight:600;">${y}</span>
                <span style="font-size:16px;color:${yValColor};margin-top:4px;font-weight:600;">${hasData ? formatVndShort(yearlyTotal) : ""}</span>
              `;
              cell.onclick = () => { currentNavDate.setFullYear(y); window._pnlSavedNavDate = new Date(currentNavDate); setView("monthly"); };
              grid.appendChild(cell);
            }
        }
      };

      const prevNavBtn = document.getElementById("pnl-prev-nav");
      if (prevNavBtn) {
          prevNavBtn.onclick = () => {
            "daily" === currentView ? currentNavDate.setMonth(currentNavDate.getMonth() - 1) : "monthly" === currentView ? currentNavDate.setFullYear(currentNavDate.getFullYear() - 1) : "yearly" === currentView && currentNavDate.setFullYear(currentNavDate.getFullYear() - 8);
            window._pnlSavedNavDate = new Date(currentNavDate);
            renderView();
          };
      }
      const nextNavBtn = document.getElementById("pnl-next-nav");
      if (nextNavBtn) {
          nextNavBtn.onclick = () => {
            "daily" === currentView ? currentNavDate.setMonth(currentNavDate.getMonth() + 1) : "monthly" === currentView ? currentNavDate.setFullYear(currentNavDate.getFullYear() + 1) : "yearly" === currentView && currentNavDate.setFullYear(currentNavDate.getFullYear() + 8);
            window._pnlSavedNavDate = new Date(currentNavDate);
            renderView();
          };
      }

      const cancelInputBtn = document.getElementById("pnl-cancel-input");
      if (cancelInputBtn) {
          cancelInputBtn.onclick = () => {
            const inputDlg = document.getElementById("pnl-input-dialog");
            if (inputDlg) inputDlg.style.display = "none";
            const dropdown = document.getElementById("pnl-symbol-dropdown");
            if (dropdown) dropdown.style.display = "none";
          };
      }

      const saveInputBtn = document.getElementById("pnl-save-input");
      saveInputBtn && (saveInputBtn.onclick = () => {
        const cleanAmountVal = (document.getElementById("pnl-amount-input")?.value || "").replace(/,/g,""),
              symbolVal = document.getElementById("pnl-symbol-input")?.value || "",
              volVal = document.getElementById("pnl-vol-input")?.value || "",
              entryPriceVal = (document.getElementById("pnl-entry-price-input")?.value || "").replace(/,/g,""),
              exitPriceVal = (document.getElementById("pnl-exit-price-input")?.value || "").replace(/,/g,""),
              actionVal = document.getElementById("pnl-action-type")?.value || "BUY",
              dropdown = document.getElementById("pnl-symbol-dropdown");
        dropdown && (dropdown.style.display = "none");
        
        const errorEl = document.getElementById("pnl-error-message");
        if ("" === cleanAmountVal || isNaN(parseFloat(cleanAmountVal))) return void(errorEl && (errorEl.textContent = "Please enter a P/L amount.", errorEl.style.display = "block"));
        errorEl && (errorEl.style.display = "none");
        
        const inputDlg = document.getElementById("pnl-input-dialog");
        inputDlg && (inputDlg.style.display = "none");
        "function" == typeof closeModal ? closeModal() : backdrop.classList.remove("active");
        
        const existing = pnlRows.find(r => r.dateKey === selectedDateStr && (!forexOnly || isForex(r)));
        const rowType = existing ? existing.type : (forexOnly ? 'Forex' : '');
        pnlRows = pnlRows.filter(r => !(r.dateKey === selectedDateStr && (!forexOnly || isForex(r))));
        pnlRows.push({ dateKey: selectedDateStr, amount: parseFloat(cleanAmountVal) || 0, type: rowType, symbol: symbolVal.toUpperCase(), volume: volVal, entryPrice: entryPriceVal, exitPrice: exitPriceVal, action: actionVal });
        rebuildPnlData();
        updateTypeBtn();
        
        renderView();
        "function" == typeof triggerPaperFirework && triggerPaperFirework(null);
        
        const payload = { action: "portfolio_calendar_pnl_close_forex", date: selectedDateStr, amount: cleanAmountVal, symbol: symbolVal, volume: volVal, entryPrice: entryPriceVal, exitPrice: exitPriceVal, tradeAction: actionVal };
        fetch(EXPENSE_APPS_SCRIPT_URL, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) }).catch(function(err){ console.error("Failed to sync with Apps Script", err); });
      });

      initTypeFilter();
      fetchSymbolIcons();setView("quarterly");
      fetchPnlData();
  }

    function updateChartSummaryHeader(currData,prevData,isDaily,year,month){const sumArray=arr=>arr.reduce((acc,val)=>acc+(val||0),0),currTotal=sumArray(currData),prevTotal=sumArray(prevData),formatValue=val=>{if(0===val)return"0₫";const absVal=Math.abs(val),sign=val>0?"+":"-";let formatted="";return formatted=absVal>=1e9?`${(absVal/1e9).toFixed(3)}B`:absVal>=1e6?`${(absVal/1e6).toFixed(3)}M`:absVal>=1e3?`${(absVal/1e3).toFixed(3)}K`:`${absVal.toFixed(0)}`,`${sign}${formatted.replace(".000","")}₫`},prevTitleEl=document.getElementById("pnl-summary-prev-title"),prevValEl=document.getElementById("pnl-summary-prev-val"),currTitleEl=document.getElementById("pnl-summary-curr-title"),currValEl=document.getElementById("pnl-summary-curr-val");if(!currValEl)return;const monthNames=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];if(isDaily){const prevMonthIdx=(month-1+12)%12;prevTitleEl&&(prevTitleEl.innerText=`Last Month (${monthNames[prevMonthIdx]})`),prevValEl&&(prevValEl.innerText=formatValue(prevTotal)),prevValEl&&(prevValEl.style.color=prevTotal<0?"#ec4899":"#f8f9fa"),currTitleEl&&(currTitleEl.innerText=`This Month (${monthNames[month]})`),currValEl&&(currValEl.innerText=formatValue(currTotal)),currValEl&&(currValEl.style.color=currTotal<0?"#ec4899":"#2dd4bf")}else prevTitleEl&&(prevTitleEl.innerText=`Last Year (${year-1})`),prevValEl&&(prevValEl.innerText=formatValue(prevTotal)),prevValEl&&(prevValEl.style.color=prevTotal<0?"#ec4899":"#f8f9fa"),currTitleEl&&(currTitleEl.innerText=`This Year (${year})`),currValEl&&(currValEl.innerText=formatValue(currTotal)),currValEl&&(currValEl.style.color=currTotal<0?"#ec4899":"#2dd4bf")}
    let activeHoverIndex = -1;let animFrameId = null;
    function drawPnlChart(labels,currentData,previousData,lineWidth=1,isDaily=!1){const canvas=document.getElementById("pnlPerformanceChart"),tooltip=document.getElementById("pnl-chart-tooltip");if(!canvas)return;const ctx=canvas.getContext("2d");"undefined"!=typeof animFrameId&&animFrameId&&cancelAnimationFrame(animFrameId);const rect=canvas.getBoundingClientRect();canvas.width=2*rect.width,canvas.height=2*rect.height,ctx.scale(2,2);const width=rect.width,height=rect.height,chartWidth=width-10-10,chartHeight=height-38-25;let pulseRadius=0,startTime=null,activeHoverIndex=-1;const getChartCoordinates=()=>{const allValues=[...currentData,...previousData,0];let maxVal=Math.max(...allValues),minVal=Math.min(...allValues);maxVal===minVal&&(maxVal+=1,minVal-=1);const getY=val=>38+chartHeight-(val-minVal)/(maxVal-minVal)*chartHeight,getX=(index,total)=>10+index/(total-1||1)*chartWidth,buildPoints=data=>data.map((val,idx)=>({x:getX(idx,data.length),y:getY(val),val,label:labels[idx]}));return{currPoints:buildPoints(currentData),prevPoints:buildPoints(previousData),getX,getY}};requestAnimationFrame(function renderChart(timestamp){startTime||(startTime=timestamp);const elapsed=timestamp-startTime,progress=Math.min(elapsed/650,1),easeProgress=1-Math.pow(1-progress,3);ctx.clearRect(0,0,width,height);const coords=getChartCoordinates(),currPoints=coords.currPoints,prevPoints=coords.prevPoints,allValues=[...currentData,...previousData,0];let maxVal=Math.max(...allValues),minVal=Math.min(...allValues);maxVal===minVal&&(maxVal+=1,minVal-=1),ctx.strokeStyle="rgba(255, 255, 255, 0.05)",ctx.lineWidth=1,ctx.setLineDash([]);for(let i=0;i<=3;i++){const y=38+chartHeight/3*i;ctx.beginPath(),ctx.moveTo(10,y),ctx.lineTo(width-10,y),ctx.stroke()}let maxCurrIdx=-1;if(currentData.length>0){let maxValFound=-1/0;currentData.forEach((val,idx)=>{val>maxValFound&&val>0&&(maxValFound=val,maxCurrIdx=idx)})}if(currPoints.length>0&&easeProgress>0){const baselineY=height-25,visibleCount=Math.max(1,Math.floor(currPoints.length*easeProgress));ctx.save(),ctx.beginPath(),ctx.moveTo(currPoints[0].x,currPoints[0].y);for(let i=1;i<visibleCount;i++)ctx.lineTo(currPoints[i].x,currPoints[i].y);if(visibleCount<currPoints.length){const p1=currPoints[visibleCount-1],p2=currPoints[visibleCount],subProgress=currPoints.length*easeProgress-visibleCount,currX=p1.x+(p2.x-p1.x)*subProgress,currY=p1.y+(p2.y-p1.y)*subProgress;ctx.lineTo(currX,currY),ctx.lineTo(currX,baselineY)}else ctx.lineTo(currPoints[currPoints.length-1].x,baselineY);ctx.lineTo(currPoints[0].x,baselineY),ctx.closePath();const gradient=ctx.createLinearGradient(0,38,0,baselineY);gradient.addColorStop(0,`rgba(45, 212, 191, ${.35*easeProgress})`),gradient.addColorStop(1,"rgba(45, 212, 191, 0.0)"),ctx.fillStyle=gradient,ctx.fill(),ctx.clip(),ctx.strokeStyle=`rgba(255, 255, 255, ${.15*easeProgress})`,ctx.lineWidth=1,ctx.setLineDash([3,3]),currPoints.slice(0,visibleCount).forEach(pt=>{0!==pt.val&&(ctx.beginPath(),ctx.moveTo(pt.x,pt.y),ctx.lineTo(pt.x,baselineY),ctx.stroke())}),ctx.restore(),ctx.setLineDash([])}function drawSharpLine(points,color,strokeWidth,isCurrentSeries=!1){if(!points||0===points.length)return;const visibleCount=Math.max(1,Math.floor(points.length*easeProgress));ctx.beginPath(),ctx.strokeStyle=color,ctx.lineWidth=strokeWidth,ctx.lineJoin="miter",ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<visibleCount;i++)ctx.lineTo(points[i].x,points[i].y);if(visibleCount<points.length){const p1=points[visibleCount-1],p2=points[visibleCount],subProgress=points.length*easeProgress-visibleCount;ctx.lineTo(p1.x+(p2.x-p1.x)*subProgress,p1.y+(p2.y-p1.y)*subProgress)}ctx.stroke(),points.slice(0,visibleCount).forEach((pt,idx)=>{if(0===pt.val)return;const isHighest=isCurrentSeries&&idx===maxCurrIdx,isHovered=activeHoverIndex===idx;ctx.beginPath();const pointRadius=isHovered||isHighest?4.5:isDaily?3:3.5;ctx.arc(pt.x,pt.y,pointRadius,0,2*Math.PI),ctx.fillStyle=isHighest?"#f59e0b":isHovered?"#ffffff":color,ctx.fill(),ctx.lineWidth=1.2,ctx.strokeStyle="#0f172a",ctx.stroke()})}if(prevPoints.length>0&&drawSharpLine(prevPoints,"#94a3b8",lineWidth,!1),currPoints.length>0&&drawSharpLine(currPoints,"#2dd4bf",lineWidth,!0),progress>.8&&-1!==maxCurrIdx&&currPoints[maxCurrIdx]&&0!==currPoints[maxCurrIdx].val){const peak=currPoints[maxCurrIdx],peakText=(val=>{if(0===val)return"+0.0M₫";const absVal=Math.abs(val);let formatted=absVal>=1e9?(absVal/1e9).toFixed(1)+"B₫":(absVal/1e6).toFixed(1)+"M₫";return val>=0?"+"+formatted:"-"+formatted})(peak.val),peakAlpha=(progress-.8)/.2;ctx.save(),ctx.globalAlpha=peakAlpha,ctx.beginPath(),ctx.arc(peak.x,peak.y,4.5+pulseRadius,0,2*Math.PI),ctx.fillStyle=`rgba(245, 158, 11, ${Math.max(0,.45-pulseRadius/18)})`,ctx.fill(),ctx.font='700 14px "DM Sans", sans-serif';const badgeWidth=ctx.measureText(peakText).width+14,badgeX=Math.min(Math.max(peak.x-badgeWidth/2,10),width-10-badgeWidth),badgeY=peak.y-28;ctx.fillStyle="#f59e0b",ctx.textAlign="center",ctx.fillText(peakText,badgeX+badgeWidth/2,badgeY+14),ctx.restore()}if(-1!==activeHoverIndex&&currPoints[activeHoverIndex]){const hPt=currPoints[activeHoverIndex];ctx.strokeStyle="rgba(255, 255, 255, 0.4)",ctx.lineWidth=1,ctx.setLineDash([2,2]),ctx.beginPath(),ctx.moveTo(hPt.x,38),ctx.lineTo(hPt.x,height-25),ctx.stroke(),ctx.setLineDash([])}ctx.fillStyle="#64748b",ctx.font='12px "DM Sans", sans-serif',ctx.textAlign="center",labels.forEach((lbl,i)=>{if(isDaily){const dayNum=parseInt(lbl,10);[1,5,10,15,20,25,30].includes(dayNum)&&ctx.fillText(lbl,coords.getX(i,labels.length),height-6)}else ctx.fillText(lbl,coords.getX(i,labels.length),height-6)}),pulseRadius=(pulseRadius+.06)%9,animFrameId=requestAnimationFrame(renderChart)}),canvas.onmousemove=function(e){const rect=canvas.getBoundingClientRect(),mouseX=e.clientX-rect.left,currPoints=getChartCoordinates().currPoints;if(!currPoints||0===currPoints.length)return;let closestIdx=0,minDistance=1/0;if(currPoints.forEach((pt,idx)=>{const dist=Math.abs(pt.x-mouseX);dist<minDistance&&(minDistance=dist,closestIdx=idx)}),minDistance<35){activeHoverIndex=closestIdx;const pt=currPoints[closestIdx],prevVal=void 0!==previousData[closestIdx]?previousData[closestIdx]:0;if(tooltip){const formatTooltipVal=v=>{if(0===v)return"+0.0M₫";const absVal=Math.abs(v);let fmt=absVal>=1e9?(absVal/1e9).toFixed(1)+"B₫":(absVal/1e6).toFixed(1)+"M₫";return v>=0?"+"+fmt:"-"+fmt};tooltip.innerHTML=`\n          <div style="font-weight:700; margin-bottom:2px; color:#f8fafc;">${isDaily?"Day ":"Month "}${pt.label}</div>\n          <div style="color:#2dd4bf;">This: ${formatTooltipVal(pt.val)}</div>\n          <div style="color:#94a3b8;">Last: ${formatTooltipVal(prevVal)}</div>\n        `,tooltip.style.display="block";let tipX=pt.x-tooltip.offsetWidth/2;tipX=Math.max(5,Math.min(tipX,rect.width-tooltip.offsetWidth-5)),tooltip.style.left=`${tipX}px`,tooltip.style.top=`${Math.max(5,pt.y-45)}px`}}else activeHoverIndex=-1,tooltip&&(tooltip.style.display="none")},canvas.onmouseleave=function(){activeHoverIndex=-1,tooltip&&(tooltip.style.display="none")}}


    function openExpenseCalendarModal() {
      let modal = document.getElementById('expense-calendar-modal');
      if (!modal) {
          // Inject keyframes for shimmer loading & view transition animations
          if (!document.getElementById('calendar-skeleton-style')) {
              const style = document.createElement('style');
              style.id = 'calendar-skeleton-style';
              style.innerHTML = `
                  @keyframes calendarShimmer {
                      0% { background-position: -200px 0; }
                      100% { background-position: 200px 0; }
                  }
                  .calendar-skeleton-card {
                      height: 100%;
                      min-height: 42px;
                      border-radius: 8px;
                      background: linear-gradient(90deg, #1a1e29 25%, #2a2e39 50%, #1a1e29 75%);
                      background-size: 400px 100%;
                      animation: calendarShimmer 1.4s infinite linear;
                  }
                  @keyframes calendarFadeIn {
                      from {
                          opacity: 0;
                          transform: translateY(6px) scale(0.98);
                      }
                      to {
                          opacity: 1;
                          transform: translateY(0) scale(1);
                      }
                  }
                  .calendar-grid-animate {
                      animation: calendarFadeIn 0.22s cubic-bezier(0.16, 1, 0.3, 1) forwards;
                  }
              `;
              document.head.appendChild(style);
          }

          modal = document.createElement('div');
          modal.id = 'expense-calendar-modal';
          modal.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(var(--k-0-0-0),0.4);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;z-index:9999;font-family:sans-serif;';
          
          modal.innerHTML = `
              <div style="font-family:'DM Sans', sans-serif;background:rgba(var(--k-20-23-31),0.6);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border:0px solid rgba(var(--k-255-255-255),0.08);color:rgb(var(--k-248-249-250));padding:16px;border-radius:16px;width:440px;box-shadow:0 8px 32px rgba(0,0,0,0.5);">
                  <!-- Header Nav & Controls -->
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
                      <div style="display:flex;align-items:center;gap:12px;">
                          <button id="expense-prev-nav" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:16px;"><i class="bi bi-chevron-left"></i></button>
                          <span id="expense-nav-title" style="font-weight:600;font-size:16px;cursor:pointer;"></span>
                          <button id="expense-next-nav" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:16px;"><i class="bi bi-chevron-right"></i></button>
                      </div>
                      <div style="display:flex;align-items:center;gap:10px;">
                          <div style="background:rgb(var(--k-30-34-43));padding:2px;border-radius:8px;display:flex;gap:2px;">
                              <button id="expense-view-daily" style="background:#ec4899;border:none;color:#000;font-weight:600;font-size:13px;padding:4px 8px;border-radius:6px;cursor:pointer;transition:all 0.2s;">Daily</button>
                              <button id="expense-view-monthly" style="background:none;border:none;color:#94a3b8;font-weight:600;font-size:13px;padding:4px 8px;border-radius:6px;cursor:pointer;transition:all 0.2s;">Monthly</button>
                              <button id="expense-view-yearly" style="background:none;border:none;color:#94a3b8;font-weight:600;font-size:13px;padding:4px 8px;border-radius:6px;cursor:pointer;transition:all 0.2s;">Yearly</button>
                          </div>
                          <button id="expense-close-modal" style="background:none;border:none;color:#94a3b8;cursor:pointer;font-size:18px;"><i class="bi bi-x-lg"></i></button>
                      </div>
                  </div>

                  <!-- Calendar Days Header -->
                  <div id="expense-days-header" style="display:grid;grid-template-columns:repeat(7, 1fr);text-align:center;font-size:13px;color:#64748b;margin-bottom:8px;font-weight:600;">
                      <span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span>
                  </div>

                  <!-- Calendar Grid -->
                  <div id="expense-calendar-grid" style="display:grid;grid-template-columns:repeat(7, 1fr);gap:6px;min-height:240px;box-sizing:border-box;"></div>

                  <!-- Expense Dual Chart Section -->
                  <div id="expense-chart-container" style="margin-top:16px;padding-top:12px;border-top:1px solid rgba(var(--k-255-255-255),0.08);position:relative;">
                      <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:8px;">
                          <div>
                              <div id="expense-prev-label" style="font-size:12px;color:#94a3b8;font-weight:600;">Last Month</div>
                              <div id="expense-prev-val" style="font-size:18px;font-weight:800;color:rgb(var(--k-248-249-250));margin-top:2px;">-0.0M₫</div>
                          </div>
                          <div style="text-align:right;">
                              <div id="expense-curr-label" style="font-size:12px;color:#ec4899;font-weight:600;">This Month</div>
                              <div id="expense-curr-val" style="font-size:22px;font-weight:800;color:#ec4899;margin-top:2px;">-0.0M₫</div>
                          </div>
                      </div>

                      <!-- Line Chart Canvas & Hover Tooltip -->
                      <div style="height:140px;position:relative;width:100%;">
                          <canvas id="expense-pnl-canvas" style="width:100%;height:100%;display:block;"></canvas>
                          <div id="expense-chart-tooltip" style="position:absolute;display:none;pointer-events:none;background:#1e293b;color:#f8fafc;padding:6px 10px;border-radius:6px;font-size:11px;font-family:'DM Sans', sans-serif;border:1px solid rgba(var(--k-255-255-255),0.1);box-shadow:0 10px 15px -3px rgba(0,0,0,0.5);z-index:10;white-space:nowrap;"></div>
                      </div>
                  </div>
              </div>
          `;
          document.body.appendChild(modal);

          document.getElementById('expense-close-modal').onclick = () => modal.style.display = 'none';
          modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };
      }

      modal.style.display = 'flex';
      let currentNavDate = new Date();
      let currentView = 'daily';
      let expenseData = {};
      let animFrameId = null;
      let activeHoverIndex = -1;

      const parseNum = val => { if (!val) return 0; const clean = String(val).replace(/,/g, "").trim(); const num = parseFloat(clean); return isNaN(num) ? 0 : num; };
      const parseCsvRow = text => { var result = [], cell = "", insideQuotes = false; for (var i = 0; i < text.length; i++) { var c = text[i]; if (c === '"') { insideQuotes = !insideQuotes; } else if (c === ',' && !insideQuotes) { result.push(cell); cell = ""; } else { cell += c; } } result.push(cell); return result; };
      const formatVndShort=(val,decimals=1)=>{const num=parseFloat(val);if(isNaN(num)||0===num)return"-0M";const absVal=Math.abs(num);let formatted=absVal>=1e9?(absVal/1e9).toFixed(decimals)+"B":absVal>=1e6?(absVal/1e6).toFixed(decimals)+"M":absVal>=1e3?(absVal/1e3).toFixed(decimals)+"K":absVal.toFixed(decimals);return num>=0?"+"+formatted:"-"+formatted};
      const formatFullVnd = val => { const num = Math.abs(parseFloat(val) || 0); return "-" + (num / 1e6).toFixed(3) + "M₫"; };
      const setView=view=>{currentView=view,["daily","monthly","yearly"].forEach(v=>{const btn=document.getElementById(`expense-view-${v}`);btn&&(v===view?(btn.style.background="#ec4899",btn.style.color="#000"):(btn.style.background="none",btn.style.color="#94a3b8"))});const daysHeader=document.getElementById("expense-days-header");daysHeader&&(daysHeader.style.display="daily"===view?"grid":"none");const chartContainer=document.getElementById("expense-chart-container");chartContainer&&(chartContainer.style.display="yearly"===view?"none":"block"),renderView()};

      document.getElementById('expense-view-daily').onclick = () => setView('daily');
      document.getElementById('expense-view-monthly').onclick = () => setView('monthly');
      document.getElementById('expense-view-yearly').onclick = () => setView('yearly');

      const renderSkeletonCards=(count=35)=>{const grid=document.getElementById("expense-calendar-grid");if(grid){grid.innerHTML="",grid.style.gridTemplateColumns="daily"===currentView?"repeat(7, 1fr)":"monthly"===currentView?"repeat(3, 1fr)":"repeat(2, 1fr)";for(let i=0;i<count;i++){const skeletonCard=document.createElement("div");skeletonCard.className="calendar-skeleton-card",grid.appendChild(skeletonCard)}}};
      const fetchExpenseData=()=>{if("undefined"!=typeof cachedTxData&&cachedTxData&&cachedTxData.length>0)return void processExpenseData(cachedTxData);const skeletonCount="daily"===currentView?35:"monthly"===currentView?12:8;renderSkeletonCards(skeletonCount);const targetUrl="undefined"!=typeof DETAIL_SHEET_URL?DETAIL_SHEET_URL:`${GOOGLE_SHEET_CSV_URL}1492221762`;fetch(targetUrl).then(res=>res.text()).then(text=>{for(var lines=text.split(/\r?\n/),txs=[],i=1;i<lines.length;i++)if(lines[i].trim()){var cols=parseCsvRow(lines[i]);cols.length>=6&&txs.push({date:cols[2],amount:parseNum(cols[5]),category:cols[4]||""})}"undefined"!=typeof cachedTxData&&(cachedTxData=txs),processExpenseData(txs)}).catch(err=>{const grid=document.getElementById("expense-calendar-grid");grid&&(grid.innerHTML="<div style='grid-column: span 7; text-align: center; color: #ec4899; padding: 20px;'>Error loading data</div>"),console.error("Fetch error details:",err)})};
      const processExpenseData=txs=>{expenseData={},txs.forEach(t=>{const cat=(t.category||"").trim();if(!cat||"Savings"===cat||"Bank Transfer"===cat||"Bank Debts"===cat||"e-Wallet"===cat)return;let dateKey="";if(t.date){const parts=t.date.split(" ")[0].split("/");if(3===parts.length){const[m,d,y]=parts;dateKey=`${y}-${String(m).padStart(2,"0")}-${String(d).padStart(2,"0")}`}else dateKey=t.date.split("T")[0].split(" ")[0]}if(dateKey&&!isNaN(t.amount)){const expenseVal=t.amount>0?-t.amount:t.amount;expenseData[dateKey]=(expenseData[dateKey]||0)+expenseVal}}),renderView()};
      const drawExpenseCanvasChart=(labels,currentPoints,previousPoints,isDailyView)=>{const canvas=document.getElementById("expense-pnl-canvas"),tooltip=document.getElementById("expense-chart-tooltip");if(!canvas)return;const ctx=canvas.getContext("2d");animFrameId&&cancelAnimationFrame(animFrameId);const rect=canvas.getBoundingClientRect();canvas.width=2*rect.width,canvas.height=2*rect.height,ctx.scale(2,2);const width=rect.width,height=rect.height,padding_top=25,padding_right=10,padding_bottom=20,padding_left=10,chartWidth=width-padding_left-padding_right,chartHeight=height-padding_top-padding_bottom;let sortedPoints=[...currentPoints].map((val,idx)=>({val,idx})).sort((a,b)=>b.val-a.val),maxVal=sortedPoints[0]?sortedPoints[0].val:0,maxIdx=sortedPoints[0]?sortedPoints[0].idx:-1,secondMaxVal=sortedPoints[1]?sortedPoints[1].val:0,secondMaxIdx=sortedPoints[1]?sortedPoints[1].idx:-1,isOutlierPresent=secondMaxVal>0&&maxVal/secondMaxVal>2,sortedPrevPoints=[...previousPoints].map((val,idx)=>({val,idx})).sort((a,b)=>b.val-a.val),maxPrevVal=sortedPrevPoints[0]?sortedPrevPoints[0].val:0,maxPrevIdx=sortedPrevPoints[0]?sortedPrevPoints[0].idx:-1,chartYMax=Math.max(maxVal,maxPrevVal);isOutlierPresent?chartYMax=1.3*secondMaxVal:chartYMax>0&&(chartYMax*=1.15),0===chartYMax&&(chartYMax=1);const getY=val=>padding_top+chartHeight-val/chartYMax*chartHeight,getX=(index,total)=>padding_left+index/(total-1||1)*chartWidth;let pulseRadius=0,startTime=null;requestAnimationFrame(function renderChart(timestamp){startTime||(startTime=timestamp);const elapsed=timestamp-startTime,progress=Math.min(elapsed/600,1),easeProgress=1-Math.pow(1-progress,3);ctx.clearRect(0,0,width,height),ctx.strokeStyle="rgba(255, 255, 255, 0.05)",ctx.lineWidth=1,ctx.setLineDash([]);for(let i=0;i<=3;i++){const y=padding_top+chartHeight/3*i;ctx.beginPath(),ctx.moveTo(padding_left,y),ctx.lineTo(width-padding_right,y),ctx.stroke()}const buildPoints=data=>data.map((val,idx)=>({x:getX(idx,data.length),y:getY(val),val,label:labels[idx]})),currPts=buildPoints(currentPoints),prevPts=buildPoints(previousPoints);if(easeProgress>0&&(ctx.strokeStyle="rgba(236, 72, 153, 0.12)",ctx.lineWidth=1,ctx.setLineDash([2,3]),currPts.forEach(pt=>{pt.val>0&&(ctx.beginPath(),ctx.moveTo(pt.x,pt.y),ctx.lineTo(pt.x,height-padding_bottom),ctx.stroke())}),ctx.setLineDash([])),currPts.length>0&&easeProgress>0){const baselineY=height-padding_bottom,visibleCount=Math.max(1,Math.floor(currPts.length*easeProgress));ctx.save(),ctx.beginPath(),ctx.moveTo(currPts[0].x,currPts[0].y);for(let i=1;i<visibleCount;i++)ctx.lineTo(currPts[i].x,currPts[i].y);if(visibleCount<currPts.length){const p1=currPts[visibleCount-1],p2=currPts[visibleCount],subProgress=currPts.length*easeProgress-visibleCount;ctx.lineTo(p1.x+(p2.x-p1.x)*subProgress,p1.y+(p2.y-p1.y)*subProgress),ctx.lineTo(p1.x+(p2.x-p1.x)*subProgress,baselineY)}else ctx.lineTo(currPts[currPts.length-1].x,baselineY);ctx.lineTo(currPts[0].x,baselineY),ctx.closePath();const gradient=ctx.createLinearGradient(0,padding_top,0,baselineY);gradient.addColorStop(0,`rgba(236, 72, 153, ${.35*easeProgress})`),gradient.addColorStop(1,"rgba(236, 72, 153, 0.0)"),ctx.fillStyle=gradient,ctx.fill(),ctx.restore()}const drawLine=(points,color,isDashed=!1)=>{if(!points||0===points.length)return;const visibleCount=Math.max(1,Math.floor(points.length*easeProgress));ctx.beginPath(),ctx.strokeStyle=color,ctx.lineWidth=isDashed?1.5:2,isDashed?ctx.setLineDash([4,4]):ctx.setLineDash([]),ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<visibleCount;i++)ctx.lineTo(points[i].x,points[i].y);if(visibleCount<points.length){const p1=points[visibleCount-1],p2=points[visibleCount],subProgress=points.length*easeProgress-visibleCount;ctx.lineTo(p1.x+(p2.x-p1.x)*subProgress,p1.y+(p2.y-p1.y)*subProgress)}if(ctx.stroke(),ctx.setLineDash([]),isDailyView){if(-1!==activeHoverIndex&&points[activeHoverIndex]&&points[activeHoverIndex].val>0){const hPt=points[activeHoverIndex];ctx.beginPath(),ctx.arc(hPt.x,hPt.y,4.5,0,2*Math.PI),ctx.fillStyle="#ffffff",ctx.fill()}}else points.slice(0,visibleCount).forEach((pt,idx)=>{if(0===pt.val)return;const isHovered=activeHoverIndex===idx;ctx.beginPath(),ctx.arc(pt.x,pt.y,isHovered?4.5:3.5,0,2*Math.PI),ctx.fillStyle=isHovered?"#ffffff":color,ctx.fill()})};if(prevPts.length>0&&drawLine(prevPts,"#64748b",!0),currPts.length>0&&drawLine(currPts,"#ec4899",!1),progress>.8){if(-1!==maxIdx&&currPts[maxIdx]&&currPts[maxIdx].val>0){const peak=currPts[maxIdx];ctx.save(),ctx.beginPath(),ctx.arc(peak.x,peak.y,4+pulseRadius,0,2*Math.PI),ctx.fillStyle=`rgba(236, 72, 153, ${Math.max(0,.45-pulseRadius/18)})`,ctx.fill(),ctx.font='600 11px "DM Sans", sans-serif',ctx.fillStyle="#ec4899",ctx.textAlign="center",ctx.fillText(formatVndShort(-peak.val),peak.x,peak.y-8),ctx.restore()}if(-1!==secondMaxIdx&&currPts[secondMaxIdx]&&currPts[secondMaxIdx].val>0){const peak2=currPts[secondMaxIdx];ctx.save(),ctx.beginPath(),ctx.arc(peak2.x,peak2.y,3.5,0,2*Math.PI),ctx.fillStyle="#ec4899",ctx.fill(),ctx.font='600 10px "DM Sans", sans-serif',ctx.fillStyle="#f472b6",ctx.textAlign="center",ctx.fillText(formatVndShort(-peak2.val),peak2.x,peak2.y-8),ctx.restore()}if(-1!==maxPrevIdx&&prevPts[maxPrevIdx]&&prevPts[maxPrevIdx].val>0){const peakPrev=prevPts[maxPrevIdx];ctx.save(),ctx.font='600 11px "DM Sans", sans-serif',ctx.fillStyle="#94a3b8",ctx.textAlign="center",ctx.fillText(formatVndShort(-peakPrev.val),peakPrev.x,peakPrev.y-8),ctx.restore()}}if(-1!==activeHoverIndex&&currPts[activeHoverIndex]){const hPt=currPts[activeHoverIndex];ctx.strokeStyle="rgba(255, 255, 255, 0.4)",ctx.lineWidth=1,ctx.setLineDash([2,2]),ctx.beginPath(),ctx.moveTo(hPt.x,padding_top),ctx.lineTo(hPt.x,height-padding_bottom),ctx.stroke(),ctx.setLineDash([])}ctx.fillStyle="#64748b",ctx.font='10px "DM Sans", sans-serif',ctx.textAlign="center",labels.forEach((lbl,i)=>{isDailyView?[1,5,10,15,20,25,30].includes(Number(lbl))&&ctx.fillText(lbl,getX(i,labels.length),height-2):ctx.fillText(lbl,getX(i,labels.length),height-2)}),pulseRadius=(pulseRadius+.05)%8,animFrameId=requestAnimationFrame(renderChart)}),canvas.onmousemove=function(e){const bbox=canvas.getBoundingClientRect(),mouseX=e.clientX-bbox.left;let closestIdx=-1,minDistance=1/0;if(currentPoints.forEach((_,idx)=>{const ptX=getX(idx,currentPoints.length),dist=Math.abs(mouseX-ptX);dist<minDistance&&(minDistance=dist,closestIdx=idx)}),activeHoverIndex=closestIdx,-1!==closestIdx&&tooltip){const currVal=currentPoints[closestIdx]||0,prevVal=previousPoints[closestIdx]||0,lbl=labels[closestIdx];tooltip.style.display="block",tooltip.style.left=`${Math.min(Math.max(mouseX-40,10),rect.width-120)}px`,tooltip.style.top="10px",tooltip.innerHTML=`\n                      <div style="font-weight:700;margin-bottom:2px;color:#f8fafc;">Day/Period: ${lbl}</div>\n                      <div style="color:#ec4899;font-weight:600;">Current: ${formatVndShort(-currVal)}</div>\n                      <div style="color:#94a3b8;font-weight:600;">Previous: ${formatVndShort(-prevVal)}</div>\n                  `}},canvas.onmouseleave=function(){activeHoverIndex=-1,tooltip&&(tooltip.style.display="none")}};
      const triggerGridAnimation=()=>{const grid=document.getElementById("expense-calendar-grid");grid&&(grid.classList.remove("calendar-grid-animate"),grid.offsetWidth,grid.classList.add("calendar-grid-animate"))};

      const renderView = () => {
          const grid = document.getElementById("expense-calendar-grid");
          if (!grid) return;
          grid.innerHTML = "";
          triggerGridAnimation();
          
          const year = currentNavDate.getFullYear(), month = currentNavDate.getMonth();
          
          const getStyleConfig = (amt) => {
              const absVal = Math.abs(amt);
              if (absVal >= 1000000) {
                  return { bg: "#2d1622", text: "#ec4899", subText: "#ec4899" };
              } else if (absVal >= 500000) {
                  return { bg: "#2d2218", text: "#f59e0b", subText: "#f59e0b" };
              } else if (absVal >= 200000) {
                  return { bg: "#1e222b", text: "#38bdf8", subText: "#38bdf8" };
              } else {
                  return { bg: "#1e222b", text: "#e2e8f0", subText: "#94a3b8" };
              }
          };

          if ("daily" === currentView) {
              document.getElementById("expense-nav-title").innerText = `${year}-${String(month + 1).padStart(2, "0")}`;
              grid.style.gridTemplateColumns = "repeat(7, 1fr)";
              grid.style.gridTemplateRows = "repeat(5, 1fr)";
              
              const firstDayIndex = new Date(year, month, 1).getDay();
              const totalDays = new Date(year, month + 1, 0).getDate();

              for (let i = 0; i < firstDayIndex; i++) grid.appendChild(document.createElement("div"));

              let chartLabels = [];
              let currMonthPoints = [];
              let prevMonthPoints = [];
              let currentMonthTotal = 0;

              const prevMonthDate = new Date(year, month - 1, 1);
              const prevY = prevMonthDate.getFullYear();
              const prevM = String(prevMonthDate.getMonth() + 1).padStart(2, "0");
              const prevMonthName = prevMonthDate.toLocaleString('default', { month: 'short' });
              const currMonthName = currentNavDate.toLocaleString('default', { month: 'short' });

              for (let day = 1; day <= totalDays; day++) {
                  const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                  const amount = expenseData[dateStr];
                  const hasData = void 0 !== amount;

                  if (hasData) currentMonthTotal += amount;

                  const prevDateStr = `${prevY}-${prevM}-${String(day).padStart(2, "0")}`;
                  const prevAmount = expenseData[prevDateStr];

                  chartLabels.push(day);
                  currMonthPoints.push(hasData ? Math.abs(amount) : 0);
                  prevMonthPoints.push(void 0 !== prevAmount ? Math.abs(prevAmount) : 0);

                  const styleConf = hasData ? getStyleConfig(amount) : { bg: "#1a1e29", text: "#94a3b8", subText: "#475569" };
                  const cell = document.createElement("div");
                  cell.style.cssText = `height:100%;background:${styleConf.bg};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;transition:background 0.2s, transform 0.15s;`;
                  
                  cell.onmouseover = () => { cell.style.background = "#2a2e39"; cell.style.transform = "scale(1.03)"; };
                  cell.onmouseout = () => { cell.style.background = styleConf.bg; cell.style.transform = "scale(1)"; };
                  
                  cell.innerHTML = `
                      <span style="font-size:13px;color:${styleConf.text};font-weight:600;">${day}</span>
                      <span style="font-size:13px;color:${styleConf.subText};margin-top:2px;font-weight:600;">${hasData ? formatVndShort(amount, 0) : "-0M"}</span>
                  `;
                  grid.appendChild(cell);
              }

              let prevMonthTotal = 0;
              Object.keys(expenseData).forEach(dKey => {
                  if (dKey.startsWith(`${prevY}-${prevM}`)) {
                      prevMonthTotal += expenseData[dKey];
                  }
              });

              document.getElementById("expense-prev-label").innerText = `Last Month (${prevMonthName})`;
              document.getElementById("expense-prev-val").innerText = formatFullVnd(prevMonthTotal);
              document.getElementById("expense-curr-label").innerText = `This Month (${currMonthName})`;
              document.getElementById("expense-curr-val").innerText = formatFullVnd(currentMonthTotal);

              setTimeout(() => drawExpenseCanvasChart(chartLabels, currMonthPoints, prevMonthPoints, true), 50);

          } else if ("monthly" === currentView) {
              document.getElementById("expense-nav-title").innerText = `${year}`;
              grid.style.gridTemplateColumns = "repeat(3, 1fr)";
              grid.style.gridTemplateRows = "repeat(4, 1fr)";

              const getMonthlyStyleConfig = (monthlyTotal, avg) => {
                  const absVal = Math.abs(monthlyTotal);
                  if (absVal > avg * 1.15) {
                      return { bg: "#2d1622", text: "#ec4899", subText: "#ec4899" };
                  } else if (absVal > avg) {
                      return { bg: "#2d2218", text: "#f59e0b", subText: "#f59e0b" };
                  } else {
                      return { bg: "#143242", text: "#38bdf8", subText: "#38bdf8" };
                  }
              };

              const mNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
              let currYearPoints = [];
              let prevYearPoints = [];
              let currentYearTotal = 0;

              mNames.forEach((mName, mIdx) => {
                  const mPad = String(mIdx + 1).padStart(2, "0");
                  let monthlyTotal = 0, count = 0;
                  let prevMonthlyTotal = 0;

                  Object.keys(expenseData).forEach(dKey => { 
                      if (dKey.startsWith(`${year}-${mPad}`)) {
                          monthlyTotal += expenseData[dKey];
                          count++;
                      }
                      if (dKey.startsWith(`${year - 1}-${mPad}`)) {
                          prevMonthlyTotal += expenseData[dKey];
                      }
                  });
                  
                  currentYearTotal += monthlyTotal;
                  currYearPoints.push(Math.abs(monthlyTotal));
                  prevYearPoints.push(Math.abs(prevMonthlyTotal));

                  const hasData = count > 0;
                  const avg = typeof averageExpense !== 'undefined' ? averageExpense : 0;
                  const styleConf = hasData ? getMonthlyStyleConfig(monthlyTotal, avg) : { bg: "#1a1e29", text: "#f8f9fa", subText: "#475569" };
                  
                  const cell = document.createElement("div");
                  cell.style.cssText = `height:100%;background:${styleConf.bg};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;transition:background 0.2s, transform 0.15s;box-sizing:border-box;`;
                  
                  cell.onmouseover = () => { cell.style.background = "#2a2e39"; cell.style.transform = "scale(1.03)"; };
                  cell.onmouseout = () => { cell.style.background = styleConf.bg; cell.style.transform = "scale(1)"; };
                  
                  cell.innerHTML = `
                      <span style="font-size:15px;color:rgb(var(--k-248-249-250));font-weight:600;">${mName}</span>
                      <span style="font-size:17px;color:${styleConf.text};margin-top:2px;font-weight:600;">${hasData ? formatVndShort(monthlyTotal) : "-0.00M"}</span>
                  `;
                  cell.onclick = () => { currentNavDate.setMonth(mIdx); setView("daily"); };
                  grid.appendChild(cell);
              });

              let prevYearTotal = 0;
              Object.keys(expenseData).forEach(dKey => {
                  if (dKey.startsWith(`${year - 1}`)) {
                      prevYearTotal += expenseData[dKey];
                  }
              });

              document.getElementById("expense-prev-label").innerText = `Last Year (${year - 1})`;
              document.getElementById("expense-prev-val").innerText = formatFullVnd(prevYearTotal);
              document.getElementById("expense-curr-label").innerText = `This Year (${year})`;
              document.getElementById("expense-curr-val").innerText = formatFullVnd(currentYearTotal);

              setTimeout(() => drawExpenseCanvasChart(mNames, currYearPoints, prevYearPoints, false), 50);

          } else if ("yearly" === currentView) {
              document.getElementById("expense-nav-title").innerText = `${year - 4} - ${year + 3}`;
              grid.style.gridTemplateColumns = "repeat(2, 1fr)";
              grid.style.gridTemplateRows = "repeat(4, 1fr)";
              const startYear = year - 4;

              for (let y = startYear; y <= startYear + 7; y++) {
                  let yearlyTotal = 0, count = 0;

                  Object.keys(expenseData).forEach(dKey => { 
                      if (dKey.startsWith(`${y}`)) {
                          yearlyTotal += expenseData[dKey];
                          count++;
                      }
                  });

                  const hasData = count > 0;
                  const styleConf = hasData ? getStyleConfig(yearlyTotal) : { bg: "#1a1e29", text: "#f8f9fa", subText: "#475569" };
                  
                  const cell = document.createElement("div");
                  cell.style.cssText = `height:100%;background:${styleConf.bg};border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;transition:background 0.2s, transform 0.15s;box-sizing:border-box;`;
                  
                  cell.onmouseover = () => { cell.style.background = "#2a2e39"; cell.style.transform = "scale(1.03)"; };
                  cell.onmouseout = () => { cell.style.background = styleConf.bg; cell.style.transform = "scale(1)"; };
                  
                  cell.innerHTML = `
                      <span style="font-size:16px;color:rgb(var(--k-248-249-250));font-weight:600;">${y}</span>
                      <span style="font-size:18px;color:${styleConf.text};margin-top:2px;font-weight:600;">${hasData ? formatVndShort(yearlyTotal) : "-0.00M"}</span>
                  `;
                  cell.onclick = () => { currentNavDate.setFullYear(y); setView("monthly"); };
                  grid.appendChild(cell);
              }
          }
      };

      document.getElementById("expense-prev-nav").onclick = () => { 
          if (currentView === "daily") currentNavDate.setMonth(currentNavDate.getMonth() - 1);
          else if (currentView === "monthly") currentNavDate.setFullYear(currentNavDate.getFullYear() - 1);
          else if (currentView === "yearly") currentNavDate.setFullYear(currentNavDate.getFullYear() - 8);
          renderView();
      };

      document.getElementById("expense-next-nav").onclick = () => { 
          if (currentView === "daily") currentNavDate.setMonth(currentNavDate.getMonth() + 1);
          else if (currentView === "monthly") currentNavDate.setFullYear(currentNavDate.getFullYear() + 1);
          else if (currentView === "yearly") currentNavDate.setFullYear(currentNavDate.getFullYear() + 8);
          renderView();
      };

      setView('daily');
      fetchExpenseData();
    }
    
    function renderActivePositionsStat(count,icons){const statEl=document.getElementById("stat-cycles");if(!statEl)return;const shownIcons=icons.slice(0,4),remaining=icons.length-shownIcons.length;let stackHTML='<div class="stat-icon-stack">';shownIcons.forEach(function(ic){ic.iconUrl?stackHTML+=`<div class="stat-stack-icon" style="background-image:url('${ic.iconUrl}');"></div>`:stackHTML+=`<div class="stat-stack-icon stat-stack-icon-text">${ic.symbol.slice(0,2)}</div>`}),remaining>0&&(stackHTML+=`<div class="stat-stack-icon stat-stack-icon-more">+${remaining}</div>`),stackHTML+="</div>",statEl.innerHTML=`\n        <div class="stat-cycles-row">\n            <span class="stat-cycles-num">${count}</span>\n            ${stackHTML}\n        </div>`}
    function toggleGroup(groupId,mainRowEl){const logRows=document.querySelectorAll(`.${groupId}`);if(0===logRows.length)return;if(!!mainRowEl.classList.contains("expanded"))return mainRowEl.classList.remove("expanded"),void logRows.forEach(row=>{if(row.classList.remove("visible"),row.style.display="none",row.classList.contains("summary-sub-row")){const nodeId=row.getAttribute("data-node-id");nodeId&&window.forexHierarchyStore&&window.forexHierarchyStore[nodeId]&&(window.forexHierarchyStore[nodeId].isExpanded=!1);row.classList.contains("week-summary-row")&&row.classList.contains("expanded")||(row.classList.remove("expanded"),nodeId&&window.forexLazyStore&&window.forexLazyStore[nodeId]&&(window.forexLazyStore[nodeId].isExpanded=!1))}});mainRowEl.classList.add("expanded"),logRows.forEach(row=>{if(row.id&&row.id.startsWith("sentinel-"))return row.classList.remove("visible"),void(row.style.display="none");if(row.classList.contains("forex-detail-row")){const detailClass=Array.from(row.classList).find(c=>c.endsWith("-details")),leafId=detailClass?detailClass.replace("-details",""):null,lStore=leafId&&window.forexLazyStore&&window.forexLazyStore[leafId],shouldShow=!(!lStore||!lStore.isExpanded);return row.classList.toggle("visible",shouldShow),void(row.style.display=shouldShow?"table-row":"none")}Array.from(row.classList).some(c=>c.endsWith("-child")&&c!==groupId)?(row.classList.remove("visible"),row.style.display="none"):(row.classList.add("visible"),row.style.display="table-row")})}
    function closeModal(){const backdrop=document.getElementById("modalBackdrop");try{const mc=backdrop.querySelector(".modal-content")||backdrop.firstElementChild;mc&&(mc.style.minHeight="",mc.style.maxHeight="")}catch(e){}backdrop.style.pointerEvents="none",backdrop.classList.remove("active"),document.querySelectorAll('[id="portfolio-cal-menu"]').forEach(function(el){el.remove()})}
    function createChipElement(container,totalAmount,sign="+",targetInputId="transactionAmount"){let displayLabel="";if(totalAmount>=1e6){const clearMillions=totalAmount/1e6;displayLabel=`${sign}${clearMillions%1==0?clearMillions:clearMillions.toFixed(1)}M`}else if(totalAmount>=1e3){const clearThousands=totalAmount/1e3;displayLabel=`${sign}${clearThousands%1==0?clearThousands:clearThousands.toFixed(0)}K`}else displayLabel=`${sign}${totalAmount}`;const chip=document.createElement("div");chip.className="quick-amt-chip",chip.innerText=displayLabel,chip.onclick=()=>{const inputField=document.getElementById(targetInputId),clearBtnId="portfolioField3"===targetInputId?"portfolioClearAmountBtn":"clearAmountBtn",clearBtn=document.getElementById(clearBtnId);inputField&&(inputField.value=parseInt(totalAmount,10).toLocaleString("en-US"),clearBtn&&(clearBtn.style.display="block"),window.generateDynamicChips(totalAmount,container.id,targetInputId))},container.appendChild(chip)}
    function updateDropdownOptions(uniqueTypesMap){const dropdown=document.getElementById("transactionFilterOptions");if(!dropdown)return;var depositIcon=uniqueTypesMap.get("Deposit")||uniqueTypesMap.get("deposit")||uniqueTypesMap.get("Deposits")||uniqueTypesMap.get("deposits"),withdrawIcon=uniqueTypesMap.get("Withdrawal")||uniqueTypesMap.get("withdrawal")||uniqueTypesMap.get("Withdrawals")||uniqueTypesMap.get("withdrawals")||uniqueTypesMap.get("Withdraw")||uniqueTypesMap.get("withdraw");function getVisualIcon(iconUrl,defaultMaterialIcon,iconColor){return iconUrl&&"n/a"!==iconUrl.toLowerCase()?`\n          <img src="${iconUrl}" style="width: 18px; height: 18px; object-fit: contain; border-radius: 4px;" alt="" \n              onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">\n          <span class="material-icons-round" style="display: none; font-size: 15px; color: ${iconColor}; width: 18px; height: 18px; align-items: center; justify-content: center;">${defaultMaterialIcon}</span>\n        `:`<span class="material-icons-round" style="font-size: 15px; color: ${iconColor}; display: flex; align-items: center; justify-content: center; width: 18px; height: 18px;">${defaultMaterialIcon}</span>`}let optionsHtml=`\n      <div class="filter-opt-item" onclick="window.selectTransactionFilter('all', 'All')" \n          style="padding: 8px 12px; color: rgb(var(--k-248-249-250)); font-size: 12px; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: background 0.15s;"\n          onmouseover="this.style.background='#22252d'" onmouseout="this.style.background='transparent'">\n        <span class="material-icons-round" style="font-size: 15px; color: #6c757d; display: flex; align-items: center; justify-content: center; width: 18px; height: 18px;">filter_list</span>\n        All\n      </div>\n      \n      <div class="filter-opt-item" onclick="window.selectTransactionFilter('deposit', 'Deposits')" \n          style="padding: 8px 12px; color: rgb(var(--k-248-249-250)); font-size: 12px; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: background 0.15s;"\n          onmouseover="this.style.background='#22252d'" onmouseout="this.style.background='transparent'">\n        <div style="display: flex; align-items: center; justify-content: center; width: 18px; height: 18px; flex-shrink: 0;">\n          ${getVisualIcon(depositIcon,"arrow_downward","#14b8a6")}\n        </div>\n        Deposits\n      </div>\n      \n      <div class="filter-opt-item" onclick="window.selectTransactionFilter('withdrawal', 'Withdrawals')" \n          style="padding: 8px 12px; color: rgb(var(--k-248-249-250)); font-size: 12px; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: background 0.15s;"\n          onmouseover="this.style.background='#22252d'" onmouseout="this.style.background='transparent'">\n        <div style="display: flex; align-items: center; justify-content: center; width: 18px; height: 18px; flex-shrink: 0;">\n          ${getVisualIcon(withdrawIcon,"arrow_upward","rgb(255, 105, 180)")}\n        </div>\n        Withdrawals\n      </div>\n    `;uniqueTypesMap.forEach(function(iconUrl,type){var lowerT=(type||"").toLowerCase().trim();if(lowerT.startsWith("withdraw")||lowerT.startsWith("deposit"))return;let visualIconHtml="";iconUrl&&"n/a"!==iconUrl.toLowerCase()&&(visualIconHtml=`<img src="${iconUrl}" style="width: 18px; height: 18px; object-fit: contain; border-radius: 4px;" alt="" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">`),visualIconHtml+=`\n        <div style="display: ${iconUrl?"none":"flex"}; width: 18px; height: 18px; background: rgba(255,255,255,0.1); border-radius: 4px; align-items: center; justify-content: center; font-size: 10px; font-weight: bold; color: #3b82f6;">\n          ${(type||"?").charAt(0).toUpperCase()}\n        </div>\n      `,optionsHtml+=`\n        <div class="filter-opt-item" onclick="window.selectTransactionFilter('${type}', '${type}')" \n            style="padding: 8px 12px; color: rgb(var(--k-248-249-250)); font-size: 12px; cursor: pointer; display: flex; align-items: center; gap: 8px; transition: background 0.15s;"\n            onmouseover="this.style.background='#22252d'" onmouseout="this.style.background='transparent'">\n          <div style="display: flex; align-items: center; justify-content: center; width: 18px; height: 18px; flex-shrink: 0;">\n            ${visualIconHtml}\n          </div>\n          ${type}\n        </div>\n      `}),dropdown.innerHTML=optionsHtml}
    
    window.generateDynamicChips=function(rawValue,containerId,targetInputId){containerId=containerId||"dynamicChipsContainer",targetInputId=targetInputId||"transactionAmount";const container=document.getElementById(containerId);if(!container)return;container.innerHTML="";const sign="Withdraw"===window.currentTransactionType?"-":"+",trimmed=rawValue.toString().trim().replace(/\D/g,"");if(""===trimmed)return void[5e5,1e6,2e6,5e6,1e7,2e7].forEach(amount=>{createChipElement(container,amount,sign,targetInputId)});const num=parseInt(trimmed,10);if(isNaN(num)||num<=0)return;const chipSet=new Set;[1,10,100,1e3,1e4,1e5,1e6].forEach(mult=>{const projected=num*mult;projected>=5e5&&projected<=1e9&&chipSet.add(projected)}),num>=5e5&&[num,2*num,5*num].forEach(amt=>{amt<=1e9&&chipSet.add(amt)}),Array.from(chipSet).sort((a,b)=>a-b).forEach(amount=>{createChipElement(container,amount,sign,targetInputId)})};

    document.addEventListener("DOMContentLoaded", initFullyAutomatedTimeline);
    document.getElementById('days-until-display').innerText = data.until + " days";
    document.addEventListener("DOMContentLoaded",()=>{const historyBtn=document.getElementById("btn-square-history"),historyPanel=document.getElementById("walletHistorySection"),donutSection=document.getElementById("ca-section-expense"),colRight=document.getElementById("ca-col-right"),colLeft=document.getElementById("ca-col-left"),caWrap=document.getElementById("ca-wrap");let isHistoryActive=window.innerWidth>400&&window.innerWidth<=480;function positionHistoryPanelUnderButton(){colLeft&&historyPanel&&historyPanel.previousElementSibling!==colLeft&&colLeft.insertAdjacentElement("afterend",historyPanel)}historyPanel&&(positionHistoryPanelUnderButton(),historyBtn&&historyBtn.classList.toggle("is-active",isHistoryActive),historyPanel.classList.toggle("is-hidden-ipad",!isHistoryActive)),historyBtn&&historyPanel&&donutSection&&(historyBtn.addEventListener("click",function(e){if(e.stopPropagation(),window.innerWidth<481){const isOpen=historyPanel.classList.toggle("is-expanded");this.classList.toggle("is-active",isOpen),isHistoryActive=isOpen,isOpen?(colLeft&&colLeft.insertAdjacentElement("afterend",historyPanel),historyPanel.appendChild(donutSection),historyPanel.offsetHeight,setTimeout(()=>{historyPanel.scrollIntoView({behavior:"smooth",block:"nearest"})},300)):(historyPanel.classList.remove("is-expanded"),setTimeout(()=>{colRight&&colRight.appendChild(donutSection),caWrap&&caWrap.appendChild(historyPanel)},350))}else isHistoryActive=!isHistoryActive,this.classList.toggle("is-active",isHistoryActive),positionHistoryPanelUnderButton(),historyPanel.classList.toggle("is-hidden-ipad",!isHistoryActive)}),window.addEventListener("resize",()=>{window.innerWidth<401||(colRight&&!colRight.contains(donutSection)&&colRight.appendChild(donutSection),positionHistoryPanelUnderButton(),historyBtn.classList.toggle("is-active",isHistoryActive),historyPanel.classList.toggle("is-hidden-ipad",!isHistoryActive))}))});
    document.addEventListener("click",function(e){const labelBtn=document.getElementById("currentFilterLabel");labelBtn&&labelBtn.contains(e.target)||window.closeAllFilterDropdowns()});

    const riskDisplay = document.getElementById('risk-status-display');riskDisplay.innerText = riskStatus;riskDisplay.style.color = riskColor;
    window.addEventListener("load",function(){//positionTabLine();
    applyLayout();caApplyLayout();initCashModal();});
    window.addEventListener("resize",applyLayout);
    window.toggleCustomDropdown=function(event){event&&event.stopPropagation();const menu=document.getElementById("customSelectOptions");menu&&menu.classList.toggle("show")};
    window.handleCustomSelect=function(element){const selectedValue=element.getAttribute("data-value"),selectedInnerHtml=element.innerHTML,hiddenInput=document.getElementById("targetAccount"),triggerBtn=document.getElementById("customSelectTrigger");hiddenInput&&(hiddenInput.value=selectedValue),triggerBtn&&(triggerBtn.innerHTML=selectedInnerHtml);const menu=document.getElementById("customSelectOptions");menu&&menu.classList.remove("show")};
    window.addEventListener("click",function(event){const triggerBtn=document.getElementById("customSelectTrigger"),menu=document.getElementById("customSelectOptions");menu&&menu.classList.contains("show")&&triggerBtn&&!triggerBtn.contains(event.target)&&menu.classList.remove("show")});
    window.handleAmountInput=function(inputElement,clearBtnId,chipsContainerId){clearBtnId=clearBtnId||"clearAmountBtn",chipsContainerId=chipsContainerId||"dynamicChipsContainer";const clearBtn=document.getElementById(clearBtnId),selectionStart=inputElement.selectionStart,selectionEnd=inputElement.selectionEnd,originalLength=inputElement.value.length;let rawDigits=inputElement.value.replace(/\D/g,"");if(""===rawDigits)return inputElement.value="",clearBtn&&(clearBtn.style.display="none"),void window.generateDynamicChips("",chipsContainerId,inputElement.id);clearBtn&&(clearBtn.style.display="block");let numericValue=parseInt(rawDigits,10);if(!isNaN(numericValue)){inputElement.value=numericValue.toLocaleString("en-US");const lengthDifference=inputElement.value.length-originalLength;inputElement.setSelectionRange(selectionStart+lengthDifference,selectionEnd+lengthDifference),window.generateDynamicChips(rawDigits,chipsContainerId,inputElement.id)}},window.clearAmountField=function(targetInputId,clearBtnId,chipsContainerId){targetInputId=targetInputId||"transactionAmount",clearBtnId=clearBtnId||"clearAmountBtn",chipsContainerId=chipsContainerId||"dynamicChipsContainer";const inputField=document.getElementById(targetInputId),clearBtn=document.getElementById(clearBtnId);inputField&&(inputField.value="",inputField.focus()),clearBtn&&(clearBtn.style.display="none"),window.generateDynamicChips("",chipsContainerId,targetInputId)},window.generateDynamicChips=function(rawValue,containerId,targetInputId){containerId=containerId||"dynamicChipsContainer",targetInputId=targetInputId||"transactionAmount";const container=document.getElementById(containerId);if(!container)return;container.innerHTML="";const sign="Withdraw"===window.currentTransactionType?"-":"+",trimmed=rawValue.toString().trim().replace(/\D/g,"");if(""===trimmed)return void[5e5,1e6,2e6,5e6,1e7,2e7].forEach(amount=>{createChipElement(container,amount,sign,targetInputId)});const num=parseInt(trimmed,10);if(isNaN(num)||num<=0)return;const chipSet=new Set;[1,10,100,1e3,1e4,1e5,1e6].forEach(mult=>{const projected=num*mult;projected>=5e5&&projected<=1e9&&chipSet.add(projected)}),num>=5e5&&[num,2*num,5*num].forEach(amt=>{amt<=1e9&&chipSet.add(amt)}),Array.from(chipSet).sort((a,b)=>a-b).forEach(amount=>{createChipElement(container,amount,sign,targetInputId)})};
    
    const ptrIndicator = document.getElementById('ptr-indicator');
    const ptrSpinner = document.getElementById('ptr-spinner');

    // Pull-to-refresh (iOS/browser-like): touch only, resistance, release past threshold, cooldown
    const THRESHOLD = 70;        // indicator travel (px) needed to arm
    const RESISTANCE = 0.4;      // finger distance -> indicator distance
    const MAX_PULL = THRESHOLD + 20;
    const COOLDOWN_MS = 5000;
    let startX = 0, startY = 0, pullDist = 0, tracking = false, pulling = false, refreshing = false, armed = false;

    const inScrollable = el => {
      for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.tagName === 'CANVAS') return true;
        const cs = getComputedStyle(el);
        if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight && el.scrollTop > 0) return true;
        if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth) return true;
        if (cs.position === 'fixed' && el.id !== 'ptr-indicator') return true; // modals/overlays
      }
      return false;
    };
    const recentlyRefreshed = () => { try { return Date.now() - Number(sessionStorage.getItem('ptr-last') || 0) < COOLDOWN_MS; } catch (e) { return false; } };
    const reset = animate => {
      ptrIndicator.style.transition = animate ? 'transform .25s ease-out, opacity .25s ease-out' : 'none';
      ptrIndicator.style.transform = 'translate(-50%, 0px)';
      ptrIndicator.style.opacity = '0';
      ptrSpinner.style.transform = 'rotate(0deg)';
      ptrIndicator.classList.remove('ptr-loading', 'ptr-armed');
    };
    const onStart = e => {
      tracking = pulling = armed = false; pullDist = 0;
      if (refreshing || e.touches.length !== 1) return;
      if (window.scrollY > 0 || document.documentElement.scrollTop > 0) return;
      if (document.body.classList.contains('modal-open') || inScrollable(e.target)) return;
      startX = e.touches[0].clientX; startY = e.touches[0].clientY; tracking = true;
    };
    const onMove = e => {
      if (!tracking || refreshing) return;
      const dy = e.touches[0].clientY - startY, dx = e.touches[0].clientX - startX;
      if (!pulling) {
        if (Math.abs(dy) < 12 && Math.abs(dx) < 12) return;           // dead zone
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || window.scrollY > 0) { tracking = false; return; } // upward / horizontal / scrolled
        pulling = true; ptrIndicator.style.transition = 'none';
      }
      if (window.scrollY > 0) { tracking = pulling = false; reset(true); return; }
      if (dy <= 0) { pullDist = 0; reset(false); return; }
      e.cancelable && e.preventDefault();
      pullDist = Math.min((dy - 12) * RESISTANCE, MAX_PULL);
      const wasArmed = armed; armed = pullDist >= THRESHOLD;
      ptrIndicator.classList.toggle('ptr-armed', armed);
      if (armed && !wasArmed && navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} }
      ptrIndicator.style.transform = `translate(-50%, ${pullDist}px)`;
      ptrIndicator.style.opacity = Math.min(pullDist / (THRESHOLD * 0.6), 1);
      ptrSpinner.style.transform = `rotate(${pullDist / THRESHOLD * 300}deg)`;
    };
    const onEnd = () => {
      if (!pulling) { tracking = false; return; }
      tracking = pulling = false;
      if (armed && !refreshing && !recentlyRefreshed()) {
        refreshing = true;
        try { sessionStorage.setItem('ptr-last', String(Date.now())); } catch (e) {}
        ptrIndicator.style.transition = 'transform .2s ease-out';
        ptrIndicator.style.transform = `translate(-50%, ${THRESHOLD}px)`;
        ptrIndicator.style.opacity = '1';
        ptrSpinner.style.transform = 'rotate(0deg)';
        ptrIndicator.classList.add('ptr-loading', 'ptr-armed');
        setTimeout(() => window.location.reload(), 400);
      } else reset(true);
      armed = false; pullDist = 0;
    };
    const onCancel = () => { tracking = pulling = armed = false; if (!refreshing) reset(true); };

    /* ══ FINANCIAL BREAKDOWN MODULE WITH SINGLE UNIFIED DONUT CHART ══ */
    (function() {
      var FB_BASE_URL = "sheet://csv?output=csv";
      var GIDS = { income: "311369594", expense: "1608160084", debt: "271989628" };
      var rawData = { income: [], expense: [], debt: [] };

      var icons = {
          income: {
              salary: A("fb-ces"),
              comp: A("fb-cash"),
              invest: A("cat-stock")
          },
          expense: {},
          debt: {}
      };

      var RANGES = ["-6m", "-3m", "-1m", "current", "+1m", "current-year", "+3m", "+6m"];
      var currentRangeIndex = 3; // "current"
      var RANGE_LABELS={"-6m":"Past 6 Months","-3m":"Past 3 Months","-1m":"Previous Month",current:"Current Month","+1m":"Next Month","current-year":"Current Year","+3m":"+3 Months","+6m":"+6 Months"};

      function fmtShortDec(v){var a=Math.abs(v),sign=v<0?"-":"";return a>=1e9?sign+(a/1e9).toFixed(3)+"B":a>=1e6?sign+(a/1e6).toFixed(3)+"M":a>=1e3?sign+(a/1e3).toFixed(3)+"K":sign+Math.round(a)}function injectFBAnimationStyles(){if(!document.getElementById("fb-custom-anim-styles")){var styleEl=document.createElement("style");styleEl.id="fb-custom-anim-styles",styleEl.innerHTML="\n                @keyframes fbScaleIn {\n                    0% { transform: scaleX(0); opacity: 0; }\n                    100% { transform: scaleX(1); opacity: 0.95; }\n                }\n                .fb-semicircle-anim {\n                    animation: fbScaleIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;\n                    transform-origin: left center;\n                    transition: all 0.3s ease;\n                }\n                .fb-item-dimmed {\n                    opacity: 0.3 !important;\n                    transition: opacity 0.3s ease;\n                }\n                .fb-item-active {\n                    opacity: 1 !important;\n                    transition: opacity 0.3s ease;\n                }\n                .fb-inline-chips {\n                    display: flex;\n                    flex-direction: column;\n                    gap: 4px;\n                }\n                .fb-chips-row {\n                    display: flex;\n                    gap: 4px;\n                }\n                .fb-debt-chips-inline {\n                    display: flex;\n                    flex-direction: row;\n                    flex-wrap: wrap;\n                    gap: 4px;\n                }\n                .fb-chip {\n                    display: inline-flex;\n                    align-items: center;\n                    gap: 3px;\n                    background: rgba(255,255,255,0.08);\n                    border-radius: 14px;\n                    padding: 3px 6px;\n                    font-size: 13px;\n                    white-space: nowrap;\n                }\n                .fb-chip-icon {\n                    width: 14px;\n                    height: 14px;\n                    object-fit: contain;\n                }\n                .fb-chip-val {\n                    font-weight: 600;\n                }\n            ",document.head.appendChild(styleEl)}}function initFinancialBreakdown(){injectFBAnimationStyles();var now=Date.now();Promise.all([fetch(FB_BASE_URL+"&gid="+GIDS.income+"&t="+now).then(r=>r.text()),fetch(FB_BASE_URL+"&gid="+GIDS.expense+"&t="+now).then(r=>r.text()),fetch(FB_BASE_URL+"&gid="+GIDS.debt+"&t="+now).then(r=>r.text())]).then(function(results){parseIncomeCSV(results[0]),parseExpenseCSV(results[1]),parseDebtCSV(results[2]),renderFBBreakdown(RANGES[currentRangeIndex])}).catch(function(err){console.error("FB Stack Chart load error:",err)})}function parseIncomeCSV(csvText){var lines=csvText.trim().split(/\r?\n/);if(!(lines.length<2)){rawData.income=[];for(var i=1;i<lines.length;i++){var cols=parseCSVLine(lines[i]),qStr=(cols[16]||"").trim();if(qStr){var d=parseMonthYear?parseMonthYear(qStr):null;if(d){var salary=Math.abs(parseAmtTopChart(cols[19]||"0")),invest=Math.abs(parseAmtTopChart(cols[20]||"0")),comp=Math.abs(parseAmtTopChart(cols[21]||"0"));rawData.income.push({date:d,salary,invest,comp,total:salary+invest+comp})}}}}}function parseExpenseCSV(csvText){var lines=csvText.trim().split(/\r?\n/);if(!(lines.length<3)){var iconRow=parseCSVLine(lines[0]);icons.expense={rental:iconRow[3]||"",bills:iconRow[6]||"",livingCost:iconRow[7]||iconRow[8]||"",family:iconRow[9]||""},rawData.expense=[];for(var i=2;i<lines.length;i++){var cols=parseCSVLine(lines[i]),parts=(cols[0]||"").split("/");if(parts.length>=2){var d=new Date(2e3+parseInt(parts[1],10),parseInt(parts[0],10)-1,1),rental=Math.abs(parseAmtTopChart(cols[3]||"0")),bills=Math.abs(parseAmtTopChart(cols[6]||"0")),living=Math.abs(parseAmtTopChart(cols[7]||"0"))+Math.abs(parseAmtTopChart(cols[8]||"0")),family=Math.abs(parseAmtTopChart(cols[9]||"0"));rawData.expense.push({date:d,rental,bills,livingCost:living,family,total:rental+bills+living+family})}}}}function parseDebtCSV(csvText){var lines=csvText.trim().split(/\r?\n/);if(!(lines.length<2)){var iconRow=parseCSVLine(lines[0]);icons.debt={shinhan:iconRow[3]||"",sc:iconRow[4]||""},rawData.debt=[];for(var i=1;i<lines.length;i++){var cols=parseCSVLine(lines[i]),dateStr=(cols[0]||"").trim();if(dateStr){var m=dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(m){var d=new Date(parseInt(m[3],10),parseInt(m[1],10)-1,parseInt(m[2],10)),shinhan=Math.abs(parseAmtTopChart(cols[3]||"0")),sc=Math.abs(parseAmtTopChart(cols[4]||"0"));rawData.debt.push({date:d,shinhan,sc,total:shinhan+sc})}}}}}function getDateRange(rangeKey){var now=new Date,curYear=now.getFullYear(),curMonth=now.getMonth();if("current-year"===rangeKey)return{start:new Date(curYear,0,1),end:new Date(curYear,11,31),monthsCount:12,isCurrent:!1,isYearly:!0};var start,end,mCount,offsetMap={"-6m":-6,"-3m":-3,"-1m":-1,current:0,"+1m":1,"+3m":3,"+6m":6},months=void 0!==offsetMap[rangeKey]?offsetMap[rangeKey]:0;return-1===months?(mCount=1,start=new Date(curYear,curMonth-1,1),end=new Date(curYear,curMonth,0)):months<0?(mCount=Math.abs(months),start=new Date(curYear,curMonth-mCount+1,1),end=new Date(curYear,curMonth+1,0)):months>0?(mCount=months,start=new Date(curYear,curMonth+1,1),end=new Date(curYear,curMonth+mCount+1,0)):(mCount=1,start=new Date(curYear,curMonth,1),end=new Date(curYear,curMonth+1,0)),{start,end,monthsCount:mCount,isCurrent:"current"===rangeKey,isSingleMonth:1===mCount,isFuture:rangeKey.startsWith("+")}}
      function renderFBBreakdown(rangeKey) {
          var expTotals,range=getDateRange(rangeKey),now=new Date,incFiltered=rawData.income.filter(r=>r.date>=range.start&&r.date<=range.end),activeIncomeRows=incFiltered.filter(r=>r.total>0),activeDates=new Set(activeIncomeRows.map(r=>r.date.getTime())),incActiveMonths=activeIncomeRows.length,incDivisor=range.isSingleMonth?1:incActiveMonths||range.monthsCount||1,incSums=incFiltered.reduce((acc,r)=>(acc.salary+=r.salary,acc.invest+=r.invest,acc.comp+=r.comp,acc.total+=r.total,acc),{salary:0,invest:0,comp:0,total:0}),incTotals={sum:incSums,avg:{salary:incSums.salary/incDivisor,invest:incSums.invest/incDivisor,comp:incSums.comp/incDivisor,total:incSums.total/incDivisor}},expFiltered=rawData.expense.filter(r=>r.date>=range.start&&r.date<=range.end),expActiveFiltered=range.isSingleMonth?expFiltered:expFiltered.filter(r=>activeDates.has(r.date.getTime())),expDivisor=range.isSingleMonth?1:incDivisor;if(range.isFuture){var currentYearExp=rawData.expense.filter(r=>r.date.getFullYear()===now.getFullYear()),divYear=currentYearExp.length||1,sumsYear=currentYearExp.reduce((acc,r)=>(acc.rental+=r.rental,acc.bills+=r.bills,acc.livingCost+=r.livingCost,acc.family+=r.family,acc.total+=r.total,acc),{rental:0,bills:0,livingCost:0,family:0,total:0}),avgYearMonthly={rental:sumsYear.rental/divYear,bills:sumsYear.bills/divYear,livingCost:sumsYear.livingCost/divYear,family:sumsYear.family/divYear,total:sumsYear.total/divYear},mCount=range.monthsCount||1;expTotals={avg:avgYearMonthly,sum:{rental:avgYearMonthly.rental*mCount,bills:avgYearMonthly.bills*mCount,livingCost:avgYearMonthly.livingCost*mCount,family:avgYearMonthly.family*mCount,total:avgYearMonthly.total*mCount}}}else{var expSums=expActiveFiltered.reduce((acc,r)=>(acc.rental+=r.rental,acc.bills+=r.bills,acc.livingCost+=r.livingCost,acc.family+=r.family,acc.total+=r.total,acc),{rental:0,bills:0,livingCost:0,family:0,total:0});expTotals={sum:expSums,avg:{rental:expSums.rental/expDivisor,bills:expSums.bills/expDivisor,livingCost:expSums.livingCost/expDivisor,family:expSums.family/expDivisor,total:expSums.total/expDivisor}}}
          var debtFiltered=rawData.debt.filter(r=>r.date>=range.start&&r.date<=range.end),debtActiveFiltered=range.isSingleMonth?debtFiltered:debtFiltered.filter(r=>activeDates.has(r.date.getTime())),debtDivisor=range.isSingleMonth?1:incDivisor,debtSums=debtActiveFiltered.reduce((acc,r)=>(acc.shinhan+=r.shinhan,acc.sc+=r.sc,acc.total+=r.total,acc),{shinhan:0,sc:0,total:0}),debtTotals={sum:debtSums,avg:{shinhan:debtSums.shinhan/debtDivisor,sc:debtSums.sc/debtDivisor,total:debtSums.total/debtDivisor}},cashflowSum=incTotals.sum.total-expTotals.sum.total-debtTotals.sum.total,cashflowAvg=cashflowSum/(range.isSingleMonth?1:range.isYearly?incActiveMonths:incActiveMonths||range.monthsCount||1),totalIncomeBasis=range.isSingleMonth?incTotals.avg.total:incTotals.sum.total,totalDenom=totalIncomeBasis>0?totalIncomeBasis:1;function fmtHeader(title,sumVal,avgVal){return range.isSingleMonth||range.isYearly?title+" (₫"+fmtShortDec(avgVal)+")":title+"<br>∑₫"+fmtShortDec(sumVal)+" | ₫"+fmtShortDec(avgVal)}var expBasis=range.isSingleMonth?expTotals.avg.total:expTotals.sum.total,debtBasis=range.isSingleMonth?debtTotals.avg.total:debtTotals.sum.total,cashflowBasis=range.isSingleMonth?cashflowAvg:cashflowSum,cashflowItem={id:"cashflow",title:"Cashflow",headerLabel:fmtHeader("Cashflow",cashflowSum,cashflowAvg),total:Math.abs(cashflowBasis),pct:(cashflowBasis/totalDenom*100).toFixed(1),color:"#14b8a6",children:[{name:"Salary",sumVal:incTotals.sum.salary,avgVal:incTotals.avg.salary,icon:icons.income.salary},{name:"Invest",sumVal:incTotals.sum.invest,avgVal:incTotals.avg.invest,icon:icons.income.invest},{name:"Comp.",sumVal:incTotals.sum.comp,avgVal:incTotals.avg.comp,icon:icons.income.comp}]},expenseItem={id:"expense",title:"Expenses",headerLabel:fmtHeader("Expenses",expTotals.sum.total,expTotals.avg.total),total:Math.abs(expBasis),pct:(expBasis/totalDenom*100).toFixed(1),color:"#ec4899",isExpense:!0,children:[{name:"Rental",sumVal:expTotals.sum.rental,avgVal:expTotals.avg.rental,icon:icons.expense.rental},{name:"Bills & Ins.",sumVal:expTotals.sum.bills,avgVal:expTotals.avg.bills,icon:icons.expense.bills},{name:"Living Cost",sumVal:expTotals.sum.livingCost,avgVal:expTotals.avg.livingCost,icon:icons.expense.livingCost},{name:"Family",sumVal:expTotals.sum.family,avgVal:expTotals.avg.family,icon:icons.expense.family}]},debtItem={id:"debts",title:"Debts",headerLabel:fmtHeader("Debts",debtTotals.sum.total,debtTotals.avg.total),total:Math.abs(debtBasis),pct:(debtBasis/totalDenom*100).toFixed(1),color:"#a855f7",isDebt:!0,children:[{name:"Shinhan",sumVal:debtTotals.sum.shinhan,avgVal:debtTotals.avg.shinhan,icon:icons.debt.shinhan},{name:"SC",sumVal:debtTotals.sum.sc,avgVal:debtTotals.avg.sc,icon:icons.debt.sc}]},allItems=[cashflowItem,expenseItem,debtItem];allItems.sort((a,b)=>a.total-b.total),allItems.forEach((item,index)=>item.segmentIndex=index);var bigItem=cashflowItem,subItems=[expenseItem,debtItem];
          function buildInlineChipsHtml(item){if(item.isDebt){var dHtml='<div class="fb-inline-chips fb-debt-chips-inline">';return item.children.forEach(function(c){var avgV;c.sumVal&&!isNaN(c.sumVal)&&0!==Math.round(c.sumVal)&&(dHtml+='<span class="fb-chip">',c.icon&&(dHtml+='<img class="fb-chip-icon" src="'+c.icon+'" alt="'+c.name+'" onerror="this.style.display=\'none\'" />'),avgV=c.avgVal,dHtml+='<span class="fb-chip-val">₫'+fmtShortDec(avgV)+"</span></span>")}),dHtml+="</div>"}var childrenToRender=item.children?item.children.slice():[];if(item.isExpense){var expenseOrder={"Bills & Ins.":1,"Living Cost":2,Rental:3,Family:3};childrenToRender.sort(function(a,b){return(expenseOrder[a.name]||99)-(expenseOrder[b.name]||99)})}var html='<div class="fb-inline-chips">',chipList=[],isBigCashflow="undefined"!=typeof bigItem&&bigItem&&"cashflow"===item.id&&"cashflow"===bigItem.id,hideTextLabel="current-year"===rangeKey||"string"==typeof rangeKey&&rangeKey.startsWith("+")&&"+1m"!==rangeKey;if(childrenToRender.forEach(function(c){if(c.sumVal&&!isNaN(c.sumVal)&&0!==Math.round(c.sumVal)){var sumV=c.sumVal,avgV=c.avgVal,cHtml='<span class="fb-chip">';c.icon&&(cHtml+='<img class="fb-chip-icon" src="'+c.icon+'" alt="'+c.name+'" onerror="this.style.display=\'none\'" />'),cHtml+=(isBigCashflow&&!hideTextLabel?c.name+": ":"")+'<span class="fb-chip-val">'+(item.isExpense||range.isSingleMonth?"₫"+fmtShortDec(avgV):"∑₫"+fmtShortDec(sumV)+" | ₫"+fmtShortDec(avgV))+"</span></span>",chipList.push(cHtml)}}),isBigCashflow)chipList.forEach(function(chipHtml){html+='<div class="fb-chips-row">'+chipHtml+"</div>"});else if(item.isExpense)for(var i=0;i<chipList.length;i+=2)html+='<div class="fb-chips-row">'+chipList.slice(i,i+2).join("")+"</div>";else html+='<div class="fb-chips-row">'+chipList.join("")+"</div>";return html+="</div>"}
          function renderSteppedSemicirclesWithText(itemsList){var maxVal=Math.max(itemsList[2].total,1),bgImages={0:A("bg-semicircle-01"),1:A("bg-semicircle-02"),2:A("bg-semicircle-03")},svg='<svg class="fb-semicircles-svg" viewBox="0 0 160 140" style="width:100%; height:140px; background:transparent; overflow:visible;">';svg+="  <defs>",itemsList.forEach(function(item,idx){svg+='    <pattern id="fbTextureBg_'+idx+'" patternUnits="userSpaceOnUse" width="160" height="140">',svg+='      <image href="'+(bgImages[idx]||bgImages[2])+'" x="0" y="0" width="160" height="140" preserveAspectRatio="xMidYMid slice" />',svg+="    </pattern>"}),svg+="  </defs>";var xOffsets=[0,30,75];return itemsList.forEach(function(item,idx){var r=Math.max(20,Math.round(item.total/maxVal*60)),startX=xOffsets[idx],animDelay=.15*idx+"s",pathD=["M",startX,70-r,"A",r,r,0,0,1,startX,70+r,"Z"].join(" ");svg+='<g class="fb-semicircle-anim" style="animation-delay:'+animDelay+'; cursor:pointer;" data-segment-index="'+item.segmentIndex+'">',svg+='  <path d="'+pathD+'" fill="url(#fbTextureBg_'+idx+')" opacity="0.95" />',svg+='  <path d="'+pathD+'" fill="'+item.color+'" style="mix-blend-mode: multiply;" opacity="0.85" />',svg+="</g>"}),svg+="</svg>"}

          var html = "";
          html += '<div class="fb-nav-bar">';
          html += '  <button class="fb-nav-btn" id="fb-prev-btn" aria-label="Previous filter"><i class="bi bi-chevron-left"></i></button>';
          html += '  <span class="fb-nav-label">' + RANGE_LABELS[rangeKey] + '</span>';
          html += '  <button class="fb-nav-btn" id="fb-next-btn" aria-label="Next filter"><i class="bi bi-chevron-right"></i></button>';
          html += '</div>';

          html += '<div class="fb-chart-layout-grid" id="fb-chart-layout-canvas" style="display:grid; grid-template-columns: 180px 1fr; gap: 0px; align-items: top; padding: 5px;">';
          
          // Left Column
          html += '  <div class="fb-stack-column" style="display:contents;">';
          html += '    <div class="fb-semicircle-wrapper" style="width:180px; height:140px; grid-column:1; grid-row:1;">';
          html +=        renderSteppedSemicirclesWithText(allItems);
          html += '    </div>';
          
          html += '    <div class="fb-sub-items-bottom" style="display:contents;">';
          subItems.forEach(function(item, si) {
              /* fixed layout: Expenses bottom-left, Debts bottom-right (Cashflow sits right of the chart) */
              html += '  <div class="fb-metric-block' + (si === 1 ? ' fb-pos-br' : '') + '" data-index="' + item.segmentIndex + '" style="cursor:pointer; grid-row:2; grid-column:' + (si + 1) + '; margin-top:20px; min-width:0;' + (si === 1 ? ' justify-self:end; text-align:right;' : '') + '">';
              html += '    <div class="fb-metric-header" style="font-size:13px; font-weight:600;">' + item.headerLabel + '</div>';
              html += '    <div class="fb-sec-pct" style="color:' + item.color + '; font-size: 28px; font-weight: bold;">' + item.pct + '%</div>';
              html +=      buildInlineChipsHtml(item);
              html += '  </div>';
          });
          html += '    </div>';
          html += '  </div>';

          // Right Column
          html += '  <div class="fb-big-item-column" style="grid-column:2; grid-row:1; display:flex; flex-direction:column; justify-content:flex-start; min-width:0; overflow:hidden;">';
          html += '    <div class="fb-metric-block" data-index="' + bigItem.segmentIndex + '" style="cursor:pointer; margin-top:5px;">';
          html += '      <div class="fb-metric-header" style="font-size:13.5px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + bigItem.headerLabel + '</div>';
          html += '      <div class="fb-main-pct" style="color:' + bigItem.color + '; font-size: 38px; font-weight: bold;">' + bigItem.pct + '%</div>';
          html +=        buildInlineChipsHtml(bigItem);
          html += '    </div>';
          html += '  </div>';
          html += '</div>';

          document.getElementById("fb-content").innerHTML = html;

          var canvasEl = document.getElementById("fb-chart-layout-canvas");
          canvasEl&&canvasEl.addEventListener("click",function(e){var targetMetric=e.target.closest(".fb-metric-block"),targetSeg=e.target.closest("[data-segment-index]");if(targetMetric){var idx=parseInt(targetMetric.getAttribute("data-index"),10);fbHighlight(idx)}else if(targetSeg){var pIdx=parseInt(targetSeg.getAttribute("data-segment-index"),10);fbHighlight(pIdx)}else fbHighlight(null)}),document.getElementById("fb-prev-btn").addEventListener("click",function(){currentRangeIndex>0&&(currentRangeIndex--,renderFBBreakdown(RANGES[currentRangeIndex]))}),document.getElementById("fb-next-btn").addEventListener("click",function(){currentRangeIndex<RANGES.length-1&&(currentRangeIndex++,renderFBBreakdown(RANGES[currentRangeIndex]))});
      }
      window.initFinancialBreakdown = initFinancialBreakdown;
    })();

    var caActiveIdx = null;
    function fbHighlight(idx){caActiveIdx=caActiveIdx===idx?null:idx;var layoutEl=document.getElementById("fb-chart-layout-canvas");layoutEl&&(null===caActiveIdx?layoutEl.classList.remove("has-selection"):layoutEl.classList.add("has-selection"),layoutEl.querySelectorAll(".fb-metric-block").forEach(function(el){var elIdx=parseInt(el.getAttribute("data-index"),10);null===caActiveIdx||elIdx===caActiveIdx?(el.classList.add("fb-item-active"),el.classList.remove("fb-item-dimmed")):(el.classList.remove("fb-item-active"),el.classList.add("fb-item-dimmed"))}),layoutEl.querySelectorAll(".fb-semicircles-svg [data-segment-index]").forEach(function(el){var pIdx=parseInt(el.getAttribute("data-segment-index"),10);null===caActiveIdx||pIdx===caActiveIdx?(el.style.opacity="1",el.style.transform="scaleX(1.05)",el.style.transformOrigin="left center"):(el.style.opacity="0.3",el.style.transform="scaleX(1)")}))}
        
    const SHEET_URL = "sheet://csv?format=csv&gid=841568857";

    let rawPayrollRows=[],selectMode="month",availableMonths=[],availableYears=[],selectedMonthKey="",selectedYear=(new Date).getFullYear(),historySelectedYear="DEFAULT_12M",trendChartInstance=null;const shortMonthNames=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],monthNames=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
    
    function parseNum(val){if(!val)return 0;const cleaned=String(val).replace(/[^0-9.-]+/g,""),parsed=parseFloat(cleaned);return isNaN(parsed)?0:parsed}function formatLegendAmount(num){return Math.abs(num)>=1e6?(num/1e6).toFixed(1)+"M":Math.abs(num)>=1e3?(num/1e3).toFixed(0)+"K":`${Math.round(num)}`}function formatKPIAmount(num){if(Math.abs(num)>=1e6){const parts=(num/1e6).toFixed(3).split(".");return`${parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,".")}.${parts[1]||"000"}M`}if(Math.abs(num)>=1e3){return`${(num/1e3).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g,".")}K`}return`${Math.round(num)}`}function formatHistoryVND(num){return Math.abs(num)>=1e9?(num/1e9).toFixed(3)+"B":Math.abs(num)>=1e6?(num/1e6).toFixed(3)+"M":new Intl.NumberFormat("vi-VN").format(Math.round(num))}function formatMonthYearMMM(monthKey){if(!monthKey||!monthKey.includes("/"))return monthKey;const parts=monthKey.split("/"),m=parseInt(parts[0],10),y=parts[1];return`${shortMonthNames[m-1]} ${y}`}function getPreviousMonthKey(monthKey){if(!monthKey||!monthKey.includes("/"))return monthKey;const parts=monthKey.split("/");let m=parseInt(parts[0],10),y=parseInt(parts[1],10);return m--,m<1&&(m=12,y--),`${m.toString().padStart(2,"0")}/${y}`}
    function loadData(){const loadingState=document.getElementById("loading-state"),errorState=document.getElementById("error-state"),mainContent=document.getElementById("main-content");loadingState&&(loadingState.style.display="flex"),errorState&&(errorState.style.display="none"),mainContent&&(mainContent.style.display="none");const csvUrl=SHEET_URL+(SHEET_URL.includes("?")?"&":"?")+"t="+Date.now();fetch(csvUrl,{cache:"no-store"}).then(function(response){if(!response.ok)throw new Error("HTTP "+response.status);return response.text()}).then(function(csvText){if(!csvText||csvText.trim().startsWith("<!DOCTYPE html>"))throw new Error("Received HTML instead of CSV. Check sheet permissions or URL.");const rows=[];csvText.split(/\r?\n/).forEach(function(line){if(!line||"string"!=typeof line||!line.trim())return;const row=[];let insideQuote=!1,currentVal="";for(let i=0;i<line.length;i++){const char=line[i];'"'===char?insideQuote=!insideQuote:","!==char||insideQuote?currentVal+=char:(row.push(currentVal.trim()),currentVal="")}row.push(currentVal.trim()),rows.push(row)}),processParsedData(rows),loadingState&&(loadingState.style.display="none"),mainContent&&(mainContent.style.display="block")}).catch(function(err){console.error("Widget load error:",err),loadingState&&(loadingState.style.display="none"),errorState&&(errorState.style.display="block");var msgEl=document.getElementById("det-msg");msgEl&&(msgEl.style.display="block",msgEl.textContent="CSV Fetch Error: "+err.message)})}
    function processParsedData(rows){rawPayrollRows=[];const monthSet=new Set,yearSet=new Set;if(rows.forEach(row=>{if(!row||0===row.length)return;let m,y,col0=String(row[0]||"").trim();if(col0&&!col0.startsWith("Σ")&&!col0.toLowerCase().includes("earnings")){if(col0.includes("-")&&!col0.includes("/")){const dateObj=new Date(col0);isNaN(dateObj.getTime())||(m=dateObj.getMonth()+1,y=dateObj.getFullYear())}else{const parts=col0.split("/");parts.length>=2&&(m=parseInt(parts[0],10),y=parseInt(parts[1],10),y<100&&(y+=2e3))}if(m&&y&&!isNaN(m)&&!isNaN(y)){const formattedMonth=`${m.toString().padStart(2,"0")}/${y}`;monthSet.add(formattedMonth),yearSet.add(y),rawPayrollRows.push({rawDate:col0,monthKey:formattedMonth,month:m,year:y,salary:parseNum(row[1]),insurance:parseNum(row[2]),bonus:parseNum(row[3]),bhxh:parseNum(row[4]),bhyt:parseNum(row[5]),bhtn:parseNum(row[6]),pit:parseNum(row[7]),taxable:parseNum(row[8]),net:parseNum(row[9])})}}}),0===rawPayrollRows.length)return document.getElementById("loading-state").style.display="none",void(document.getElementById("error-state").style.display="block");if(availableMonths=Array.from(monthSet).sort((a,b)=>{const[ma,ya]=a.split("/").map(Number),[mb,yb]=b.split("/").map(Number);return ya!==yb?ya-yb:ma-mb}),availableYears=Array.from(yearSet).sort((a,b)=>a-b),availableMonths.length>0){const now=new Date;let nextM=now.getMonth()+2,nextY=now.getFullYear();nextM>12&&(nextM-=12,nextY+=1);const targetKey=`${String(nextM).padStart(2,"0")}/${nextY}`;if(availableMonths.includes(targetKey))selectedMonthKey=targetKey;else{const validOrEarlier=availableMonths.filter(mk=>{const[mm,yy]=mk.split("/").map(Number);return yy<nextY||yy===nextY&&mm<=nextM});selectedMonthKey=validOrEarlier.length>0?validOrEarlier[validOrEarlier.length-1]:targetKey}const parts=selectedMonthKey.split("/");selectedYear=parseInt(parts[1],10),historySelectedYear=String(selectedYear)}document.getElementById("loading-state").style.display="none",document.getElementById("main-content").style.display="block",renderControlInputs(),renderOverview(),renderSalaryTrendChart(),renderHistorySelectOptions(),renderHistoryTable()}
    function setSelectMode(mode){selectMode=mode,document.querySelectorAll(".tab-btn-salary").forEach(btn=>btn.classList.remove("active")),document.getElementById(`mode-${mode}`).classList.add("active"),renderControlInputs(),renderOverview(),renderSalaryTrendChart(),renderHistoryTable()}function renderControlInputs(){const container=document.getElementById("date-inputs-container");if(container.innerHTML="","month"===selectMode){const prevBtn=document.createElement("button");prevBtn.className="nav-arrow-btn",prevBtn.innerHTML='<i class="bi bi-chevron-left"></i>',prevBtn.onclick=e=>{e.stopPropagation(),navigateMonth(-1)};const displayBtn=document.createElement("button");displayBtn.className="date-display-btn",displayBtn.innerHTML=`<span>${formatMonthYearMMM(selectedMonthKey)}</span>`,displayBtn.onclick=e=>{e.stopPropagation(),toggleCalendarPopup()};const nextBtn=document.createElement("button");nextBtn.className="nav-arrow-btn",nextBtn.innerHTML='<i class="bi bi-chevron-right"></i>',nextBtn.onclick=e=>{e.stopPropagation(),navigateMonth(1)};const popup=document.createElement("div");popup.className="calendar-popup",popup.id="calendar-popup-box",popup.innerHTML=buildCalendarHTML(),container.appendChild(prevBtn),container.appendChild(displayBtn),container.appendChild(nextBtn),container.appendChild(popup)}else if("year"===selectMode){const prevBtn=document.createElement("button");prevBtn.className="nav-arrow-btn",prevBtn.innerHTML='<i class="bi bi-chevron-left"></i>',prevBtn.onclick=()=>navigateYear(-1);const displayBtn=document.createElement("button");displayBtn.className="date-display-btn",displayBtn.innerHTML=`<span>Year ${selectedYear}</span>`,displayBtn.style.cursor="default";const nextBtn=document.createElement("button");nextBtn.className="nav-arrow-btn",nextBtn.innerHTML='<i class="bi bi-chevron-right"></i>',nextBtn.onclick=()=>navigateYear(1),container.appendChild(prevBtn),container.appendChild(displayBtn),container.appendChild(nextBtn)}}function toggleCalendarPopup(){const popup=document.getElementById("calendar-popup-box");popup&&popup.classList.toggle("open")}function closeCalendarPopup(event){const popup=document.getElementById("calendar-popup-box");popup&&popup.classList.contains("open")&&(event.target.closest(".right-control-container")||popup.classList.remove("open"))}function buildCalendarHTML(){const parts=selectedMonthKey.split("/");let calYear=parseInt(parts[1],10),html=`\n        <div class="cal-header">\n          <button onclick="event.stopPropagation(); changeCalendarYear(-1)" class="nav-arrow-btn" style="width:20px; height:20px; font-size:11px;"><i class="bi bi-chevron-left"></i></button>\n          <span>${calYear}</span>\n          <button onclick="event.stopPropagation(); changeCalendarYear(1)" class="nav-arrow-btn" style="width:20px; height:20px; font-size:11px;"><i class="bi bi-chevron-right"></i></button>\n        </div>\n        <div class="cal-grid">\n      `;for(let m=1;m<=12;m++){const mKey=`${m.toString().padStart(2,"0")}/${calYear}`,isAvailable=availableMonths.includes(mKey);let cellClass="cal-cell";mKey===selectedMonthKey&&(cellClass+=" selected"),isAvailable||(cellClass+=" disabled"),html+=`<div class="${cellClass}" ${isAvailable?`onclick="event.stopPropagation(); selectMonthFromCalendar('${mKey}')"`:""}>${shortMonthNames[m-1]}</div>`}return html+="</div>",html}function changeCalendarYear(dir){const parts=selectedMonthKey.split("/");let calYear=parseInt(parts[1],10)+dir;const mStr=parts[0];selectedMonthKey=`${mStr}/${calYear}`,selectedYear=calYear;const popup=document.getElementById("calendar-popup-box");popup&&(popup.innerHTML=buildCalendarHTML()),renderControlInputs(),document.getElementById("calendar-popup-box").classList.add("open")}function selectMonthFromCalendar(mKey){selectedMonthKey=mKey;const parts=mKey.split("/");selectedYear=parseInt(parts[1],10),historySelectedYear=String(selectedYear);const selectEl=document.getElementById("history-filter-select");selectEl&&(selectEl.value=historySelectedYear);const popup=document.getElementById("calendar-popup-box");popup&&popup.classList.remove("open"),renderControlInputs(),renderOverview(),renderSalaryTrendChart(),renderHistorySelectOptions(),renderHistoryTable()}function navigateMonth(direction){const idx=availableMonths.indexOf(selectedMonthKey);if(-1===idx)return;const newIdx=idx+direction;if(newIdx>=0&&newIdx<availableMonths.length){selectedMonthKey=availableMonths[newIdx];const parts=selectedMonthKey.split("/");selectedYear=parseInt(parts[1],10),historySelectedYear=String(selectedYear);const selectEl=document.getElementById("history-filter-select");selectEl&&(selectEl.value=historySelectedYear),renderControlInputs(),renderOverview(),renderSalaryTrendChart(),renderHistorySelectOptions(),renderHistoryTable()}}function navigateYear(direction){const idx=availableYears.indexOf(selectedYear);if(-1===idx)return;const newIdx=idx+direction;if(newIdx>=0&&newIdx<availableYears.length){selectedYear=availableYears[newIdx],historySelectedYear=String(selectedYear);const selectEl=document.getElementById("history-filter-select");selectEl&&(selectEl.value=historySelectedYear),renderControlInputs(),renderOverview(),renderSalaryTrendChart(),renderHistorySelectOptions(),renderHistoryTable()}}
    function renderHistorySelectOptions(){const selectEl=document.getElementById("history-filter-select");if(!selectEl)return;let html=`<option value="DEFAULT_12M" ${"DEFAULT_12M"===historySelectedYear?"selected":""}>Last 12 Months</option>`;availableYears.forEach(y=>{html+=`<option value="${y}" ${historySelectedYear===String(y)?"selected":""}>Year ${y}</option>`}),selectEl.innerHTML=html}function onHistoryFilterChange(val){historySelectedYear=val,renderHistoryTable()}
    function getFilteredRows(){if("month"===selectMode){const targetDataMonthKey=getPreviousMonthKey(selectedMonthKey);return rawPayrollRows.filter(r=>r.monthKey===targetDataMonthKey)}return"year"===selectMode?rawPayrollRows.filter(r=>r.year===selectedYear):[]}
    function renderOverview(){const totals=getFilteredRows().reduce((acc,r)=>(acc.salary+=r.salary,acc.bonus+=r.bonus,acc.bhxh+=r.bhxh,acc.bhyt+=r.bhyt,acc.bhtn+=r.bhtn,acc.pit+=r.pit,acc.net+=r.net,acc),{salary:0,bonus:0,bhxh:0,bhyt:0,bhtn:0,pit:0,net:0}),gross=totals.salary+totals.bonus;document.getElementById("kpi-gross").innerText=formatKPIAmount(gross);const netRatio=gross>0?(totals.net/gross*100).toFixed(1):0,ratioBadgeEl=document.getElementById("kpi-ratio-badge");if(ratioBadgeEl){const innerSpan=ratioBadgeEl.querySelector("span")||ratioBadgeEl.querySelector(".badge-text");innerSpan?innerSpan.innerText=`${window.innerWidth>480&&window.innerWidth<1100?"TAKE HOME":"NET TAKE-HOME"} (${netRatio}%)`:ratioBadgeEl.innerText=`${window.innerWidth>480&&window.innerWidth<1100?"TAKE HOME":"NET TAKE-HOME"} (${netRatio}%)`}const kpiNetEl=document.getElementById("kpi-net");kpiNetEl&&(kpiNetEl.innerText=formatKPIAmount(totals.net),kpiNetEl.style.setProperty("background","linear-gradient(135deg, #2bbba0 0%, #a3e635 100%)","important"),kpiNetEl.style.setProperty("-webkit-background-clip","text","important"),kpiNetEl.style.setProperty("-webkit-text-fill-color","transparent","important"),kpiNetEl.style.setProperty("background-clip","text","important"));const overviewLegendContainer=document.getElementById("overview-legend-container");overviewLegendContainer.innerHTML="",overviewLegendContainer.style.setProperty("display","flex","important"),overviewLegendContainer.style.setProperty("flex-wrap","nowrap","important"),overviewLegendContainer.style.setProperty("overflow-x","auto","important"),overviewLegendContainer.style.setProperty("overflow-y","hidden","important"),overviewLegendContainer.style.setProperty("height","32px","important"),overviewLegendContainer.style.setProperty("align-items","center","important"),overviewLegendContainer.style.setProperty("gap","12px","important");const totalInsuranceVal=totals.bhxh+totals.bhyt+totals.bhtn,insurancePct=gross>0?totalInsuranceVal/gross*100:0,trackEl=document.querySelector(".overview-bar-track");trackEl&&(trackEl.style.setProperty("border-radius","9999px","important"),trackEl.style.setProperty("overflow","hidden","important"),trackEl.style.setProperty("display","flex","important"),trackEl.style.setProperty("position","relative","important"),trackEl.style.setProperty("background","rgba(255, 255, 255, 0.05)","important"),trackEl.style.setProperty("padding","2px","important"));const colorMap={bhxh:"#ff5722",bhyt:"#ffb300",bhtn:"#3b82f6",net:"#a3e635",bonus:"#ff7043"};setTimeout(()=>{const insuranceGroupEl=document.getElementById("insurance-group");insuranceGroupEl&&(insuranceGroupEl.style.setProperty("transition","width 1s cubic-bezier(0.16, 1, 0.3, 1)","important"),insuranceGroupEl.style.setProperty("display",insurancePct>0?"flex":"none","important"),insuranceGroupEl.style.setProperty("flex-direction","row","important"),insuranceGroupEl.style.setProperty("align-items","stretch","important"),insuranceGroupEl.style.setProperty("overflow","hidden","important"),insuranceGroupEl.style.setProperty("border-radius","9999px","important"),insuranceGroupEl.style.width="0%",setTimeout(()=>{insuranceGroupEl.style.width=insurancePct+"%"},30)),["bhxh","bhyt","bhtn"].forEach(key=>{const el=document.getElementById(`bar-${key}`);if(el){const subVal=totals[key],subPctOfGroup=totalInsuranceVal>0?subVal/totalInsuranceVal*100:0;el.style.setProperty("background-color",colorMap[key],"important"),el.style.setProperty("background-image","none","important"),el.style.setProperty("border-radius","9999px","important"),el.style.setProperty("display",subVal>0?"block":"none","important"),el.style.setProperty("height","100%","important"),el.style.width=subPctOfGroup+"%"}}),[{id:"bar-net",key:"net",value:totals.net,isPill:!0},{id:"bar-pit",key:"pit",value:totals.pit,isPill:!1},{id:"bar-bonus",key:"bonus",value:totals.bonus,isPill:!0}].forEach(item=>{const barEl=document.getElementById(item.id);if(barEl){const pctVal=gross>0?item.value/gross*100:0;barEl.style.setProperty("transition","width 1s cubic-bezier(0.16, 1, 0.3, 1)","important"),item.isPill&&(barEl.style.setProperty("background-color",colorMap[item.key],"important"),barEl.style.setProperty("background-image","none","important"),barEl.style.setProperty("border-radius","9999px","important")),barEl.style.setProperty("height","100%","important"),barEl.style.width="0%",barEl.style.display=pctVal>0?"block":"none",setTimeout(()=>{barEl.style.width=pctVal+"%"},30)}})},50),[{shortName:"BHXH",key:"bhxh",value:totals.bhxh},{shortName:"BHYT",key:"bhyt",value:totals.bhyt},{shortName:"BHTN",key:"bhtn",value:totals.bhtn},{shortName:"PIT",key:"pit",value:totals.pit},{shortName:"Bonus",key:"bonus",value:totals.bonus}].forEach(item=>{if(item.value>0){const itemColor=colorMap[item.key]||"#ab47bc",legendItem=document.createElement("div");legendItem.className="legend-item",legendItem.style.cssText="white-space: nowrap; flex-shrink: 0;",legendItem.innerHTML=`\n                <span class="legend-dot" style="background-color: ${itemColor}; border-radius: 50%; box-shadow: 0 0 8px ${itemColor}88;"></span>\n                <span>${item.shortName}: ${formatLegendAmount(item.value)}</span>\n            `,overviewLegendContainer.appendChild(legendItem)}})}
    const activeMarkerPlugin={id:"activeMarker",afterDraw(chart){const activeIndex=chart.config.options.plugins.activeMarkerIndex;if(void 0===activeIndex||activeIndex<0)return;const meta=chart.getDatasetMeta(1);if(!meta.data[activeIndex])return;const point=meta.data[activeIndex],x=point.x,y=point.y,topY=chart.chartArea.top,bottomY=chart.chartArea.bottom,ctx=chart.ctx;ctx.save(),ctx.beginPath(),ctx.setLineDash([4,4]),ctx.strokeStyle="#00897b",ctx.lineWidth=2,ctx.moveTo(x,topY),ctx.lineTo(x,bottomY),ctx.stroke(),ctx.beginPath(),ctx.arc(x,y,7,0,2*Math.PI),ctx.fillStyle="rgba(0, 245, 212, 0.3)",ctx.fill(),ctx.beginPath(),ctx.arc(x,y,4,0,2*Math.PI),ctx.fillStyle="#00f5d4",ctx.fill(),ctx.restore()}};

    if (typeof window.chartHoverIndex === 'undefined') {
      window.chartHoverIndex = null;
    }

    window.currentCustomMetric = "net";
    function getAvailableMetrics(){return"month"===selectMode?[{val:"net",label:"Net Salary"},{val:"gross",label:"Gross Salary"}]:[{val:"net",label:"Net Salary"},{val:"gross",label:"Gross Salary"},{val:"average",label:"Avg inc. Bonus"}]}function updateStepperDisplay(){const metrics=getAvailableMetrics();metrics.some(m=>m.val===window.currentCustomMetric)||(window.currentCustomMetric="net");const currentObj=metrics.find(m=>m.val===window.currentCustomMetric)||metrics[0],labelEl=document.getElementById("metricLabel");labelEl&&(labelEl.innerText=currentObj.label)}
    function renderSalaryTrendChart(){let labels=[],grossValues=[],netValues=[],badgeValues=[],defaultActiveIndex=-1,currentValForPct=0,priorValForPct=0;updateStepperDisplay();const currentMetric=window.currentCustomMetric;if("month"===selectMode){const targetDataMonthKey=getPreviousMonthKey(selectedMonthKey),[targetM,targetY]=targetDataMonthKey.split("/").map(Number),yearRows=rawPayrollRows.filter(r=>r.year===targetY);labels=yearRows.map(r=>monthNames[r.month-1]),grossValues=yearRows.map(r=>(r.salary+r.bonus)/1e6),netValues=yearRows.map(r=>r.net/1e6),badgeValues=yearRows.map(r=>"gross"===currentMetric?(r.salary+r.bonus)/1e6:r.net/1e6),defaultActiveIndex=yearRows.findIndex(r=>r.monthKey===targetDataMonthKey),-1===defaultActiveIndex&&yearRows.length>0&&(defaultActiveIndex=yearRows.length-1);const activeIdx=null!==window.chartHoverIndex&&void 0!==window.chartHoverIndex?window.chartHoverIndex:defaultActiveIndex;currentValForPct=badgeValues[activeIdx]||0;const activeRow=yearRows[activeIdx];if(activeRow){const priorRow=rawPayrollRows.find(r=>r.year===targetY-1&&r.month===activeRow.month);priorRow&&(priorValForPct="gross"===currentMetric?(priorRow.salary+priorRow.bonus)/1e6:priorRow.net/1e6)}}else{labels=availableYears.map(y=>`'${String(y).slice(-2)}'`),grossValues=availableYears.map(y=>rawPayrollRows.filter(r=>r.year===y).reduce((acc,r)=>acc+(r.salary+r.bonus),0)/1e6),netValues=availableYears.map(y=>rawPayrollRows.filter(r=>r.year===y).reduce((acc,r)=>acc+r.net,0)/1/1e6),badgeValues=availableYears.map(y=>{const yearRows=rawPayrollRows.filter(r=>r.year===y);if(0===yearRows.length)return 0;if("gross"===currentMetric){const frequencyMap={};let maxFreq=0,mostFrequentVal=yearRows[0].salary;return yearRows.forEach(r=>{const val=r.salary;frequencyMap[val]=(frequencyMap[val]||0)+1,frequencyMap[val]>maxFreq&&(maxFreq=frequencyMap[val],mostFrequentVal=val)}),mostFrequentVal/1/1e6}if("average"===currentMetric){return yearRows.reduce((acc,r)=>acc+r.net,0)/yearRows.length/1e6}{const frequencyMap={};let maxFreq=0,mostFrequentVal=yearRows[0].net;return yearRows.forEach(r=>{const val=r.net;frequencyMap[val]=(frequencyMap[val]||0)+1,frequencyMap[val]>maxFreq&&(maxFreq=frequencyMap[val],mostFrequentVal=val)}),mostFrequentVal/1e6}}),defaultActiveIndex=availableYears.indexOf(Number(selectedYear)),-1===defaultActiveIndex&&(defaultActiveIndex=0);const activeIdx=null!==window.chartHoverIndex&&void 0!==window.chartHoverIndex?window.chartHoverIndex:defaultActiveIndex;currentValForPct=badgeValues[activeIdx]||0,priorValForPct=activeIdx>0&&badgeValues[activeIdx-1]||0}let yoyPct=0;priorValForPct>0&&(yoyPct=(currentValForPct-priorValForPct)/priorValForPct*100);const pctString=(yoyPct>=0?"+":"")+yoyPct.toFixed(1)+"%",pctBadgeEl=document.getElementById("chart-pct-badge");pctBadgeEl&&(pctBadgeEl.innerText=pctString);const pctNoteEl=document.getElementById("chart-pct-note");pctNoteEl&&(pctNoteEl.innerText=yoyPct>=0?"higher than last year":"lower than last year");const diffVal=currentValForPct-priorValForPct,diffString=(diffVal>=0?"+":"")+diffVal.toFixed(3)+"M",diffBadgeEl=document.getElementById("chart-diff-badge");diffBadgeEl&&(diffBadgeEl.innerText=diffString);const activeIndex=null!==window.chartHoverIndex&&void 0!==window.chartHoverIndex?window.chartHoverIndex:defaultActiveIndex,canvas=document.getElementById("salaryTrendChart");if(!canvas)return;const ctx=canvas.getContext("2d");animFrameId&&cancelAnimationFrame(animFrameId);const rect=canvas.getBoundingClientRect(),width=rect.width>0?rect.width:300,height=rect.height>0?rect.height:250;canvas.width=2*width,canvas.height=2*height,ctx.scale(2,2);const chartWidth=width-25-25,chartHeight=height-55-35;if(!canvas.dataset.interactiveInitialized){canvas.dataset.interactiveInitialized="true";const handleMove=clientX=>{const cr=canvas.getBoundingClientRect(),xPos=clientX-cr.left,totalPts=labels.length;if(0===totalPts)return;const cWidth=cr.width-25-25;let closestIdx=0,minDst=1/0;for(let i=0;i<totalPts;i++){const ptX=25+i/(totalPts-1||1)*cWidth,dst=Math.abs(xPos-ptX);dst<minDst&&(minDst=dst,closestIdx=i)}window.chartHoverIndex=closestIdx};canvas.addEventListener("mousemove",e=>handleMove(e.clientX),{passive:!0}),canvas.addEventListener("touchmove",e=>{e.touches&&e.touches[0]&&handleMove(e.touches[0].clientX)},{passive:!0}),canvas.addEventListener("touchstart",e=>{e.touches&&e.touches[0]&&handleMove(e.touches[0].clientX)},{passive:!0}),canvas.addEventListener("mouseleave",()=>{window.chartHoverIndex=null}),canvas.addEventListener("touchend",()=>{window.chartHoverIndex=null})}let startTime=null;requestAnimationFrame(function renderChart(timestamp){startTime||(startTime=timestamp);const elapsed=timestamp-startTime,progress=Math.min(elapsed/600,1),easeProgress=1-Math.pow(1-progress,3);ctx.clearRect(0,0,width,height);let maxVal=Math.max(...grossValues,0);0===maxVal&&(maxVal+=1),maxVal*=1.12;const getY=val=>55+chartHeight-(val-0)/(maxVal-0)*chartHeight,getX=(index,total)=>25+index/(total-1||1)*chartWidth,baselineY=55+chartHeight,points=grossValues.map((grossVal,idx)=>{const netVal=netValues[idx];return{x:getX(idx,grossValues.length),grossY:getY(grossVal),netY:getY(netVal),grossVal,netVal,badgeVal:badgeValues[idx],label:labels[idx],index:idx}});points.forEach(pt=>{if(pt.index!==activeIndex)return;const circleBottomY=baselineY+23,totalPillarHeight=circleBottomY-55,grad=ctx.createLinearGradient(pt.x,55,pt.x,circleBottomY);grad.addColorStop(1,"rgba(255, 221, 0, 0.35)"),grad.addColorStop(0,"rgba(255, 221, 0, 0.0)"),ctx.fillStyle=grad,ctx.beginPath(),ctx.roundRect(pt.x-14,55,28,totalPillarHeight,14),ctx.fill()});const pulseFactor=1+.3*Math.sin(timestamp/500);points.forEach(pt=>{const targetH=(baselineY-pt.grossY)*easeProgress,currentGrossY=baselineY-targetH,isActive=pt.index===activeIndex,isNextYear="year"===selectMode&&pt.index===activeIndex+1;let lineColor="rgba(255, 255, 255, 0.2)",dotColor="rgba(255, 255, 255, 0.4)";isActive?(lineColor="#ffdd00",dotColor="#ffdd00"):isNextYear&&(lineColor="#00f5d4",dotColor="#00f5d4"),ctx.strokeStyle=lineColor,ctx.lineWidth=isActive||isNextYear?2:1.5,ctx.beginPath(),ctx.moveTo(pt.x,baselineY),ctx.lineTo(pt.x,currentGrossY),ctx.stroke(),isActive&&(ctx.fillStyle="rgba(255, 221, 0, 0.25)",ctx.beginPath(),ctx.arc(pt.x,currentGrossY,7*pulseFactor,0,2*Math.PI),ctx.fill()),ctx.fillStyle=dotColor,ctx.beginPath(),ctx.arc(pt.x,currentGrossY,isActive||isNextYear?4:2,0,2*Math.PI),ctx.fill()});let activeBadges=[];"month"===selectMode?activeBadges=[...points].sort((a,b)=>b.badgeVal-a.badgeVal).slice(0,2).map(pt=>{const isActive=pt.index===activeIndex;return{...pt,badgeColor:isActive?"#ffdd00":"#3a3a3c",textColor:isActive?"#121212":"#ffffff"}}):(activeIndex>=0&&activeIndex<points.length&&activeBadges.push({...points[activeIndex],badgeColor:"#ffdd00",textColor:"#121212",side:"left"}),activeIndex+1>=0&&activeIndex+1<points.length&&activeBadges.push({...points[activeIndex+1],badgeColor:"#00f5d4",textColor:"#121212",side:"right"})),drawResolvedBadges(ctx,activeBadges,selectMode),labels.forEach((lbl,i)=>{const ptX=getX(i,labels.length),isNextCircle="year"===selectMode&&i===activeIndex+1,circleY=baselineY+12;let circleBg="rgba(255, 255, 255, 0.07)",textCol="#9e9e9e";i===activeIndex?(circleBg="#ffdd00",textCol="#121212"):isNextCircle&&(circleBg="#00f5d4",textCol="#121212"),ctx.fillStyle=circleBg,ctx.beginPath(),ctx.arc(ptX,circleY,11,0,2*Math.PI),ctx.fill(),ctx.fillStyle=textCol,ctx.font="bold 9px -apple-system, BlinkMacSystemFont, sans-serif",ctx.textAlign="center",ctx.textBaseline="middle",ctx.fillText(lbl,ptX,circleY),ctx.textBaseline="alphabetic"}),animFrameId=requestAnimationFrame(renderChart)})}function drawResolvedBadges(ctx,pointsList,mode){ctx.font="bold 13px DM Sans";let boxes=pointsList.map(pt=>{const textVal=`${pt.badgeVal.toFixed(1)}M`,boxW=ctx.measureText(textVal).width+14;let boxX=pt.x-boxW/2;return"year"===mode&&("left"===pt.side?boxX=pt.x-boxW+8:"right"===pt.side&&(boxX=pt.x-8)),{pt,textVal,boxW,boxH:20,x:boxX,y:Math.max(4,pt.grossY-36),bgColor:pt.badgeColor||"#ffdd00",textColor:pt.textColor||"#121212"}});if("month"===mode){boxes.sort((a,b)=>a.x-b.x);for(let i=1;i<boxes.length;i++){const prev=boxes[i-1],curr=boxes[i],minGap=4;curr.x<prev.x+prev.boxW+minGap&&(curr.x=prev.x+prev.boxW+minGap)}}boxes.forEach(box=>{ctx.fillStyle=box.bgColor,ctx.beginPath(),ctx.roundRect(box.x,box.y,box.boxW,box.boxH,10),ctx.fill(),ctx.fillStyle=box.textColor,ctx.textAlign="center",ctx.textBaseline="middle",ctx.fillText(box.textVal,box.x+box.boxW/2,box.y+box.boxH/2),ctx.textBaseline="alphabetic"})}document.addEventListener("DOMContentLoaded",()=>{const prevBtn=document.getElementById("metricPrevBtn"),nextBtn=document.getElementById("metricNextBtn");if(!prevBtn||!nextBtn)return;const handleStep=direction=>{const metrics=getAvailableMetrics();let newIndex=metrics.findIndex(m=>m.val===window.currentCustomMetric)+direction;newIndex>=metrics.length&&(newIndex=0),newIndex<0&&(newIndex=metrics.length-1),window.currentCustomMetric=metrics[newIndex].val,updateStepperDisplay(),window.chartHoverIndex=null,renderSalaryTrendChart()};prevBtn.addEventListener("click",()=>handleStep(-1)),nextBtn.addEventListener("click",()=>handleStep(1))});
    function drawResolvedBadges(ctx,pointsList,mode){ctx.font="bold 13px DM Sans";let boxes=pointsList.map(pt=>{const textVal=`${pt.badgeVal.toFixed(1)}M`,boxW=ctx.measureText(textVal).width+14;let boxX=pt.x-boxW/2;return"year"===mode&&("left"===pt.side?boxX=pt.x-boxW+8:"right"===pt.side&&(boxX=pt.x-8)),{pt,textVal,boxW,boxH:20,x:boxX,y:Math.max(4,pt.grossY-36),bgColor:pt.badgeColor||"#ffdd00",textColor:pt.textColor||"#121212"}});if("month"===mode){boxes.sort((a,b)=>a.x-b.x);for(let i=1;i<boxes.length;i++){const prev=boxes[i-1],curr=boxes[i],minGap=4;curr.x<prev.x+prev.boxW+minGap&&(curr.x=prev.x+prev.boxW+minGap)}}boxes.forEach(box=>{ctx.fillStyle=box.bgColor,ctx.beginPath(),ctx.roundRect(box.x,box.y,box.boxW,box.boxH,10),ctx.fill(),ctx.fillStyle=box.textColor,ctx.textAlign="center",ctx.textBaseline="middle",ctx.fillText(box.textVal,box.x+box.boxW/2,box.y+box.boxH/2),ctx.textBaseline="alphabetic"})}
    const now = new Date();
    const currentRealMonthKey = `${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;

    function renderHistoryTable(){const tbody=document.getElementById("historyTableBody");tbody.innerHTML="";let displayRows=[];if("DEFAULT_12M"===historySelectedYear)displayRows=rawPayrollRows.slice(-12);else{const targetY=parseInt(historySelectedYear,10);displayRows=rawPayrollRows.filter(r=>r.year===targetY)}const monthNames=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];[...displayRows].reverse().forEach(row=>{const gross=row.salary+row.bonus,totalInsurance=row.bhxh+row.bhyt+row.bhtn,isActive=row.monthKey===getPreviousMonthKey(selectedMonthKey),tr=document.createElement("tr");tr.className="history-row-clickable "+(isActive?"active-selected":""),tr.onclick=()=>{setSelectMode("month");let m=row.month+1,y=row.year;m>12&&(m=1,y++),selectedMonthKey=`${m.toString().padStart(2,"0")}/${y}`,selectedYear=y,renderControlInputs(),renderOverview(),renderSalaryTrendChart(),renderHistoryTable(),window.scrollTo({top:0,behavior:"smooth"})};let formattedMonth=row.monthKey;if(row.monthKey&&row.monthKey.includes("/")){const parts=row.monthKey.split("/"),mIdx=parseInt(parts[0],10)-1,yr=parts[1];monthNames[mIdx]&&(formattedMonth=`${monthNames[mIdx]} ${yr}`)}tr.innerHTML=`\n                <td style="width: 22%; padding: 5px 4px;">${formattedMonth}</td>\n                <td style="width: 20%; padding: 7px 4px; text-align: right; font-weight: 600; color: var(--text-muted);">${formatHistoryVND(gross)}</td>\n                <td style="width: 17%; padding: 7px 4px; text-align: right; font-weight: 600; background: linear-gradient(135deg, #ff5722 0%, #ff5722 60%, #ffb300 85%, #3b82f6 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">${formatHistoryVND(totalInsurance)}</td>\n                <td style="width: 22%; padding: 7px 4px; text-align: right; color: var(--accent-pink);">${formatHistoryVND(row.pit)}</td>\n                <td style="width: 19%; padding: 7px 4px; text-align: right; font-weight: 600; background: linear-gradient(135deg, #a3e635 0%, #2bbba0 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;">${formatHistoryVND(row.net)}</td>\n            `,tbody.appendChild(tr)})}
    window.addEventListener("DOMContentLoaded",()=>{requestAnimationFrame(()=>{"function"==typeof renderSalaryTrendChart&&renderSalaryTrendChart()})});const chartCanvas=document.getElementById("salaryTrendChart");if(chartCanvas&&window.ResizeObserver){new ResizeObserver(entries=>{for(let entry of entries)entry.contentRect.width>0&&"function"==typeof renderSalaryTrendChart&&renderSalaryTrendChart()}).observe(chartCanvas.parentElement)}


    const TRAVEL_CSV_URL = "sheet://csv?format=csv&gid=567554335";
    const TRAVEL_PROXY_URL = TRAVEL_CSV_URL;

    const PALETTE = ['#f2a341','#5b9cf2','#b184f2','#4fd8b0','#ff8fa3','#e2c14d','#7dd3fc','#f2789e','#9ae6b4','#c4b5fd'];
 
    let trips=[],dayObserver=null,stickyCleanup=null,LOCATION_MAP={},monthBackgroundMap={},monthStayMap={},monthTypeMap={};function parseCSV(text){const rows=[];let row=[],field="",inQuotes=!1;for(let i=0;i<text.length;i++){const c=text[i];inQuotes?'"'===c?'"'===text[i+1]?(field+='"',i++):inQuotes=!1:field+=c:'"'===c?inQuotes=!0:","===c?(row.push(field),field=""):"\n"===c?(row.push(field),rows.push(row),row=[],field=""):"\r"===c||(field+=c)}return(field.length||row.length)&&(row.push(field),rows.push(row)),monthBackgroundMap={},monthStayMap={},monthTypeMap={},rows.forEach(r=>{if(r[13]){const timeKey=r[13].trim().replace(/\s+/g," ");timeKey&&(r[14]&&r[14].trim()&&(monthStayMap[timeKey]=r[14].trim()),r[15]&&/^https?:\/\//i.test(r[15].trim())&&(monthBackgroundMap[timeKey]=r[15].trim()),r[16]&&r[16].trim()&&(monthTypeMap[timeKey]=r[16].trim()))}}),rows}function parseAmount(s){if(!s)return 0;if(!(s=s.trim()))return 0;const cleaned=s.replace(/,/g,""),n=parseFloat(cleaned);return isNaN(n)?0:n}function parseDate(s){if(!s)return null;const d=new Date(s.trim());return isNaN(d.getTime())?null:d}
    let EXCLUDE_CODES = new Set();
    const DEFAULT_ICON_URL = A("travel-default-icon");
    const DEFAULT_COVER_URL = A("travel-default-cover");
    const CAT_ICON = {
      '✈️️ Air Ticket':A("travel-cat-air-ticket"), '🚖 Transport':A("travel-cat-transport"), '🛌 Hotel':A("travel-cat-hotel"), '🍽️ F&B':A("travel-cat-f-b"),
      '🥤Drink':'🥤', '🥤 Drink':'🥤', '🛍 Shopping':'🛍️', '💆 Services':'💆','🏂 Shop & Fun':A("travel-cat-shop-fun"),
      '🏂 Experience':'🏂', '🍓 Fruit & Plant 🪴':'🍓', '🪴Plant':'🪴','🚖 Transport':A("travel-cat-transport")
    };
 
    function iconFor(cat){if(!cat)return"📍";const t=cat.trim();return CAT_ICON[t]||(t.match(/\p{Emoji}/u)?t.match(/\p{Emoji}/u)[0]:"📍")}function iconHTML(a){return`<img src="${a.icon&&/^https?:\/\//i.test(a.icon)?a.icon:iconFor(a.category)}" alt="" loading="lazy" onerror="this.src='${DEFAULT_ICON_URL}';">`}function catIconHTML(cat,acts){const hit=acts.find(a=>(a.category?a.category.trim():"Other")===cat&&a.icon&&/^https?:\/\//i.test(a.icon));return`<img src="${hit?hit.icon:iconFor(cat)}" alt="" onerror="this.src='${DEFAULT_ICON_URL}';">`}function isAirportCode(code){return/^[A-Z]{2,4}$/.test(code)}function getMonthYearKey(date){return`${date.toLocaleString("en-US",{month:"short"})} ${date.getFullYear()}`}function buildTripCover(acts,startDate){const myKey=getMonthYearKey(startDate);if(monthBackgroundMap[myKey]&&/^https?:\/\//i.test(monthBackgroundMap[myKey]))return monthBackgroundMap[myKey];const hotel=acts.find(a=>a.category&&/hotel|accommodation/i.test(a.category)&&a.coverUrl&&/^https?:\/\//i.test(a.coverUrl));return hotel?hotel.coverUrl:null}function buildTripHotel(acts,startDate){const myKey=getMonthYearKey(startDate);if(monthStayMap[myKey]){const hotel=acts.find(a=>a.category&&/hotel|accommodation/i.test(a.category));return{name:monthStayMap[myKey],icon:hotel?hotel.icon&&/^https?:\/\//i.test(hotel.icon)?hotel.icon:hotel.coverUrl&&/^https?:\/\//i.test(hotel.coverUrl)?hotel.coverUrl:null:null}}const hotel=acts.find(a=>a.category&&/hotel|accommodation/i.test(a.category));return hotel?{name:hotel.activity,icon:hotel.icon&&/^https?:\/\//i.test(hotel.icon)?hotel.icon:hotel.coverUrl&&/^https?:\/\//i.test(hotel.coverUrl)?hotel.coverUrl:null}:null}function fmtVND(n){return 0===n?"—":Math.round(n).toLocaleString("en-US")}function fmtShort(n){if(!n)return"0";const sign=n<0?"-":"",abs=Math.abs(n);return abs>=1e9?sign+(abs/1e9).toFixed(0)+"B":abs>=1e6?sign+(abs/1e6).toFixed(0)+"M":abs>=1e3?sign+(abs/1e3).toFixed(0)+"K":sign+Math.round(abs).toString()}function buildTripName(acts,startDate){const codeChain=[];for(const a of acts){if(!a.category||!a.category.includes("Air Ticket")&&!a.category.includes("Transport"))continue;const m=a.activity.match(/^([A-Z]{2,4})[\s\-]+([A-Z]{2,4})\b/);if(!m)continue;const[_,c1,c2]=m;isAirportCode(c1)&&isAirportCode(c2)&&(codeChain[codeChain.length-1]!==c1&&codeChain.push(c1),codeChain.push(c2))}let validChain=codeChain.filter((c,i)=>c!==codeChain[i-1]).filter(c=>!EXCLUDE_CODES.has(c));validChain.length>=3&&validChain[0]===validChain[validChain.length-1]&&(validChain=validChain.slice(1,validChain.length-1));let baseName="";if(validChain.length>=1){const names=validChain.map(c=>"IUH"===c?"Quy Nhơn":LOCATION_MAP[c]||c),deduped=[];names.forEach(n=>{0!==deduped.length&&deduped[deduped.length-1]===n||deduped.push(n)}),baseName=deduped.join(" – ")}else baseName=acts[0].activity.slice(0,30);const myKey=getMonthYearKey(startDate);return(monthTypeMap[myKey]||"").toLowerCase().includes("company")&&!baseName.includes("💼")&&(baseName+=" 💼"),baseName}
    function buildTrips(records){const dated=records.filter(r=>r.date).sort((a,b)=>a.date-b.date),clusters=[];let cur=[];for(const r of dated){if(0===cur.length){cur.push(r);continue}const prev=cur[cur.length-1].date;r.date-prev>3456e5?(clusters.push(cur),cur=[r]):cur.push(r)}return cur.length&&clusters.push(cur),clusters.map((acts,idx)=>{const start=acts[0].date,end=acts[acts.length-1].date,myKey=getMonthYearKey(start),isCompany=(monthTypeMap[myKey]||"").toLowerCase().includes("company"),total=acts.reduce((s,a)=>s+a.expense,0);return{id:"trip-"+idx,name:buildTripName(acts,start),cover:buildTripCover(acts,start),hotel:buildTripHotel(acts,start),activities:acts,start,end,total,nights:Math.max(1,Math.round((end-start)/864e5)),year:start.getFullYear(),isCompany}}).sort((a,b)=>b.start-a.start)}
    function dowShort(d){return d.toLocaleDateString("en-US",{weekday:"short"})}function fmtDateShort(d){return d.toLocaleDateString("en-US",{month:"short",day:"numeric"})}function fmtDateFull(d){return d.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"})}function fmtRange(a,b){return a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()?`${a.toLocaleDateString("en-US",{month:"short"})} ${a.getDate()}–${b.getDate()}, ${a.getFullYear()}`:a.getFullYear()===b.getFullYear()?`${fmtDateShort(a)} – ${fmtDateShort(b)}, ${a.getFullYear()}`:`${fmtDateShort(a)} ${a.getFullYear()} – ${fmtDateShort(b)} ${b.getFullYear()}`}
    function renderYearChart(yearsAsc,currentYear){const totals=yearsAsc.map(y=>trips.filter(t=>t.year===y&&!t.isCompany).reduce((s,t)=>s+t.total,0)),max=Math.max(...totals,1),grand=totals.reduce((a,b)=>a+b,0),cols=yearsAsc.map((y,i)=>{const h=Math.max(6,Math.round(totals[i]/max*76)),isCurrent=y===currentYear,fillStyle=isCurrent?`height:${h}px; background: rgba(255, 255, 255, 0.88); border: 1px solid rgba(255, 255, 255, 0.95); box-shadow: 0 0 12px rgba(255, 255, 255, 0.35);`:`height:${h}px; background: rgba(255, 255, 255, 0.45); border: 1px solid rgba(255, 255, 255, 0.25);`;return`<div class="year-bar-col ${isCurrent?"current":""}">\n                  <div class="year-bar-amt figure" style="color: rgba(var(--k-255-255-255),0.95);">${fmtShort(totals[i])}</div>\n                  <div class="year-bar-track" style="background: rgba(var(--k-255-255-255),0.1); border-radius: 4px; overflow: hidden;"><div class="year-bar-fill" style="${fillStyle}"></div></div>\n                  <div class="year-bar-label" style="color: rgba(var(--k-255-255-255),0.85);">${y}</div>\n              </div>`}).join("");return`<div id="yearChartContainer" style="display: none;">\n        <div class="year-chart" style="background: linear-gradient(rgba(15, 23, 42, 0.84), rgba(15, 23, 42, 0.84)), url('${A("travel-default-cover")}'); background-size: cover; background-position: center; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 12px; padding: 16px;">\n            <div class="year-chart-head"><span class="yc-title" style="color: #f8fafc; font-weight: 600;">Spend by year</span><span class="yc-total figure" style="color: #f8fafc; font-weight: 600;">${fmtVND(grand)}₫</span></div>\n            <div class="year-bar-row">${cols}</div>\n        </div>\n    </div>`}
    function renderDashboard(){const el=document.getElementById("dashContent");if(!trips.length)return void(el.innerHTML='<div class="empty">No trips found.</div>');const years=[...new Set(trips.map(t=>t.year))].sort((a,b)=>b-a),yearsAsc=[...years].sort((a,b)=>a-b);let html=renderYearChart(yearsAsc);for(const y of years){const yTrips=trips.filter(t=>t.year===y),yTotal=yTrips.filter(t=>!t.isCompany).reduce((s,t)=>s+t.total,0);html+=`<div class="year-head">\n            <h2>${y}</h2>\n            <span class="chip-trips">${yTrips.length} trip${yTrips.length>1?"s":""}</span>\n            <span class="chip-total figure">${fmtVND(yTotal)}₫</span>\n        </div>`,html+='<div class="trip-grid">',yTrips.forEach((t,ci)=>{const coverStyle=` style="background-image:url('${t.cover&&/^https?:\/\//i.test(t.cover)?t.cover:DEFAULT_COVER_URL}')"`;html+=`<div class="trip-card" data-id="${t.id}" style="animation-delay:${40*Math.min(ci,10)}ms">\n                <div class="trip-cover"${coverStyle}></div>\n                <div class="trip-body">\n                  <h3>${t.name}</h3>\n                  ${t.hotel?`<div class="trip-hotel">${t.hotel.icon?`<img src="${t.hotel.icon}" style="width:14px; height:14px; object-fit:cover; vertical-align:middle; margin-right:4px; border-radius:3px;">`:""} ${t.hotel.name}</div>`:""}\n                  <div class="trip-dates">${fmtRange(t.start,t.end)}</div>\n                  <div class="trip-meta"><span class="nights-chip">${t.nights} night${t.nights>1?"s":""}</span><span class="spend figure">${t.total?fmtVND(t.total)+"₫":"—"}</span></div>\n                </div>\n            </div>`}),html+="</div>"}el.innerHTML=html,el.querySelectorAll(".trip-card").forEach(c=>c.addEventListener("click",()=>openTrip(c.dataset.id)));const overviewBtn=document.getElementById("overviewBtn"),reloadBtn=document.getElementById("reloadBtn");if(overviewBtn&&reloadBtn){const parent=overviewBtn.parentNode;let actionWrapper=document.getElementById("headerActionsWrapper");actionWrapper||(actionWrapper=document.createElement("div"),actionWrapper.id="headerActionsWrapper",actionWrapper.style.cssText="display: flex; gap: 8px; justify-content: flex-end; align-items: center; margin-left: auto;",parent.insertBefore(overviewBtn,reloadBtn),parent.insertBefore(actionWrapper,overviewBtn),actionWrapper.appendChild(overviewBtn),actionWrapper.appendChild(reloadBtn))}overviewBtn&&(overviewBtn.style.transition="all 0.2s ease-in-out",overviewBtn.onclick=()=>{const chartContainer=document.getElementById("yearChartContainer");if(chartContainer){const isHidden="none"===chartContainer.style.display;chartContainer.style.display=isHidden?"block":"none",isHidden?(overviewBtn.style.background="#1e293b",overviewBtn.style.color="#f8fafc",overviewBtn.style.borderColor="#475569",overviewBtn.style.boxShadow="0 2px 8px rgba(15, 23, 42, 0.15), 0 0 0 2px rgba(71, 85, 105, 0.2)",overviewBtn.style.transform="translateY(-1px)"):(overviewBtn.style.background="",overviewBtn.style.color="",overviewBtn.style.borderColor="",overviewBtn.style.boxShadow="",overviewBtn.style.transform="")}}),reloadBtn&&(reloadBtn.onclick=()=>{if(el){let skeletonHtml="\n                    <style>\n                        @keyframes cardPulse {\n                            0% { opacity: 0.4; }\n                            50% { opacity: 0.8; }\n                            100% { opacity: 0.4; }\n                        }\n                    </style>\n                ";for(const y of years){const yTrips=trips.filter(t=>t.year===y);skeletonHtml+=`<div class="year-head">\n                        <h2>${y}</h2>\n                        <span class="chip-trips">${yTrips.length} trip${yTrips.length>1?"s":""}</span>\n                    </div>`,skeletonHtml+='<div class="trip-grid" style="animation: cardPulse 1.2s infinite ease-in-out;">',yTrips.forEach(()=>{skeletonHtml+='\n                            <div class="trip-card" style="pointer-events: none;">\n                                <div class="trip-cover" style="background: rgb(var(--k-51-65-85)); opacity: 0.5;"></div>\n                                <div class="trip-body">\n                                    <div style="height: 18px; background: rgb(var(--k-51-65-85)); border-radius: 4px; margin-bottom: 10px; width: 75%;"></div>\n                                    <div style="height: 14px; background: rgb(var(--k-51-65-85)); border-radius: 4px; margin-bottom: 8px; width: 50%;"></div>\n                                    <div style="height: 14px; background: rgb(var(--k-51-65-85)); border-radius: 4px; width: 35%;"></div>\n                                </div>\n                            </div>\n                        '}),skeletonHtml+="</div>"}el.innerHTML=skeletonHtml}setTimeout(()=>{"function"==typeof loadTrips?loadTrips():renderDashboard()},600)})}
    function groupByDay(t){const byDay={};for(const a of t.activities){const key=a.date.toDateString();byDay[key]||(byDay[key]={date:a.date,items:[]}),byDay[key].items.push(a)}return Object.values(byDay).sort((a,b)=>a.date-b.date)}
    function splitPeriods(items){if(!items||!items.length)return[];const bands=[{key:"morning",label:"Morning",items:[]},{key:"afternoon",label:"Afternoon",items:[]},{key:"evening",label:"Evening",items:[]}];return items.forEach(a=>{const h=a.date instanceof Date&&!isNaN(a.date)?a.date.getHours():0;h<12?bands[0].items.push(a):h<18?bands[1].items.push(a):bands[2].items.push(a)}),bands.forEach(b=>b.items.sort((x,y)=>x.date-y.date)),bands.filter(b=>b.items.length)}
    function annotateLocations(days){let current=null;for(const day of days){for(const a of day.items){if(!a.category||!a.category.includes("Air Ticket")&&!a.category.includes("Transport"))continue;const m=a.activity.match(/^([A-Z]{2,4})[\s\-]+([A-Z]{2,4})\b/);if(!m)continue;const[_,c1,c2]=m;isAirportCode(c1)&&isAirportCode(c2)&&(null===current&&(current=c1),current=c2)}day.locationName=current?LOCATION_MAP[current]||current:null}}function renderCatStack(catEntries,totalSpend,acts){if(!catEntries.length)return"";let segs="",legend="";return catEntries.forEach(([cat,amt],i)=>{const pct=totalSpend?amt/totalSpend*100:0,color=PALETTE[i%PALETTE.length],label=cat.replace(/^[^\wÀ-ỹ]+/,"").trim()||"Other",rawIcon=iconFor(cat),isImgUrl=/^https?:\/\//i.test(rawIcon),segText=pct>12?`${isImgUrl?`<img src="${rawIcon}" style="width:12px; height:12px; object-fit:cover; border-radius:2px; vertical-align:middle; margin-right:3px;">`:`<span style="margin-right:3px;">${rawIcon}</span>`}${fmtShort(amt)}`:"";segs+=`<div class="stack-seg" style="width:calc(${pct}% + 12px); background:${color}" title="${label}: ${fmtVND(amt)}">${segText}</div>`,legend+=`<div class="stack-legend-item"><span class="dot" style="background:${color}"></span>${catIconHTML(cat,acts)} ${label} <b>${fmtShort(amt)}</b></div>`}),`<div class="stack-wrap"><div class="stack-bar" style="overflow:hidden; border-radius:14px;margin-top:10px;">${segs}</div><div class="stack-legend">${legend}</div></div>`}
    // Biến toàn cục lưu vị trí gốc của nút Add trên topbar
    let addBtnOriginalParent=null,addBtnNextSibling=null;document.addEventListener("DOMContentLoaded",()=>{const addBtn=document.getElementById("addTravelBtn");addBtn&&addBtn.parentNode&&(addBtnOriginalParent=addBtn.parentNode,addBtnNextSibling=addBtn.nextSibling)});
 
    const REVIEW_ICONS=[{cls:'bi-star-fill',color:'#fbbf24'},{cls:'bi-hand-thumbs-up-fill',color:'#3b82f6'},{cls:'bi-heart-fill',color:'#ef4444'},{cls:'bi-fire',color:'#f97316'},{cls:'bi-check-circle-fill',color:'#00bfa5'},{cls:'',color:'#64748b'}];
    let CATEGORY_ICON_MAP={};

    const $id=id=>document.getElementById(id),pad2=n=>String(n).padStart(2,'0');
    const cleanCat=s=>s?s.replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD00-\uDDFF])/g,'').trim():'';
    const getReviewColor=cls=>(REVIEW_ICONS.find(i=>i.cls===cls)||{}).color||'#f8fafc';
    const toSheetDate=d=>(d instanceof Date&&!isNaN(d))?`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`:'';
    const setStatus=(s,t)=>{$id("statusDot").className="status-dot "+s;$id("statusText").textContent=t;};
    window.getReviewColor=getReviewColor;window.REVIEW_ICONS=REVIEW_ICONS;

    function iconFor(cat){
      if(!cat)return typeof DEFAULT_ICON_URL!=='undefined'?DEFAULT_ICON_URL:'';
      const k=cat.trim(),kl=k.toLowerCase();
      if(CATEGORY_ICON_MAP[k])return CATEGORY_ICON_MAP[k];
      for(const key in CATEGORY_ICON_MAP)if(key.toLowerCase()===kl)return CATEGORY_ICON_MAP[key];
      const def={flight:'3125/3125852',transport:'3097/3097144',bus:'3097/3097144',train:'2991/2991148',hotel:'3009/3009489',stay:'3009/3009489',food:'3174/3174880',dining:'3174/3174880',cafe:'3174/3174880',entertainment:'3163/3163478',activity:'3163/3163478',shopping:'3081/3081559'};
      for(const key in def)if(kl.includes(key))return`https://cdn-icons-png.flaticon.com/512/${def[key]}.png`;
      return typeof DEFAULT_ICON_URL!=='undefined'?DEFAULT_ICON_URL:A("travel-fallback-icon");
    }

    function buildTripName(acts){
      const chain=[];
      for(const a of acts){
        if(!a.category||(!a.category.includes("Air Ticket")&&!a.category.includes("Transport")))continue;
        const m=a.activity.match(/^([A-Z]{2,4})[\s\-]+([A-Z]{2,4})\b/);
        if(m&&isAirportCode(m[1])&&isAirportCode(m[2])){if(chain[chain.length-1]!==m[1])chain.push(m[1]);chain.push(m[2]);}
      }
      const valid=chain.filter((c,i)=>c!==chain[i-1]&&!EXCLUDE_CODES.has(c));
      if(valid.length){
        const names=valid.map(c=>c==="IUH"?"Quy Nhơn":(LOCATION_MAP[c]||c)).filter((n,i,arr)=>n!==arr[i-1]);
        if(names.length)return names.join(" – ");
      }
      return acts[0].activity.slice(0,30);
    }
    $id("reloadBtn").addEventListener("click",loadTravelData);


/* Stay/accommodation items: show their photos (links at the end of notes) under the item, like the detail banner */
const STAY_CAT_RE = /hotel|accommodation|accomodation|stay|homestay|resort|villa|hostel|airbnb|lodg|lưu trú|khách sạn/i;
function stayPhotosHTML(a) {
  if (!a || !STAY_CAT_RE.test(String(a.category || ''))) return '';
  const urls = extractImageUrlsFromNotes(a.notes || '');
  if (!urls.length) return '';
  const esc = u => String(u).replace(/"/g, '&quot;');
  const imgs = urls.map((u, i) => `<img class="stay-photo" src="${esc(u)}" alt="" loading="lazy" decoding="async" data-i="${i}" onerror="this.remove()">`).join('');
  return `<div class="stay-photos${urls.length > 1 ? ' multi' : ''}" data-item-id="${a.id}">${imgs}${urls.length > 1 ? `<span class="stay-count">${urls.length} photos</span>` : ''}</div>`;
}
function openStayLightbox(urls, idx) {
  const old = document.getElementById('stay-lightbox'); old && old.remove();
  let i = idx;
  const box = document.createElement('div');
  box.id = 'stay-lightbox';
  box.innerHTML = '<img alt=""><button type="button" class="sl-close">&times;</button>' + (urls.length > 1 ? '<button type="button" class="sl-nav sl-prev">&#8249;</button><button type="button" class="sl-nav sl-next">&#8250;</button><span class="sl-count"></span>' : '');
  const img = box.querySelector('img'), cnt = box.querySelector('.sl-count');
  const show = () => { img.src = urls[i]; cnt && (cnt.textContent = (i + 1) + ' / ' + urls.length); };
  box.onclick = e => { if (e.target === box || e.target.classList.contains('sl-close')) box.remove(); };
  box.querySelector('.sl-prev') && (box.querySelector('.sl-prev').onclick = () => { i = (i - 1 + urls.length) % urls.length; show(); });
  box.querySelector('.sl-next') && (box.querySelector('.sl-next').onclick = () => { i = (i + 1) % urls.length; show(); });
  show();
  document.body.appendChild(box);
}
    function openTrip(id, opts = {}) {
  const { scrollToTop = true } = opts;
  const t = trips.find(x => x.id === id);
  if (!t) return;
  window.travelPanelSide&&window.travelPanelSide(true);
  const el = $id("detailContent"), days = groupByDay(t), catTotals = {};
  annotateLocations(days);
  for (const a of t.activities) {
    if (!a.expense) continue;
    const rc = (a.category || "other").trim().toLowerCase();
    let key = a.category ? a.category.trim() : "Other";
    /hotel|accommodation/i.test(rc) ? key = "🛌 Hotel" : /transport/i.test(rc) ? key = "🚖 Transport" : /snack|food|fruit|kem bo|banh truyen thong|banh mi|drink/i.test(rc) ? key = "🍽️ F&B" : /experience|museum|shop|plant/i.test(rc) && (key = "🏂 Shop & Fun");
    catTotals[key] = (catTotals[key] || 0) + a.expense;
  }
  const cover = t.cover && /^https?:\/\//i.test(t.cover) ? t.cover : DEFAULT_COVER_URL;
  let html = `<div class="det-sticky-container" style="background-image:url('${cover}');"><div class="det-topbar"><button class="back-btn" id="backBtn"><span style="margin-top:-1px;font-size:20px">‹</span></button><div class="det-title"><h2>${t.name}</h2></div><div class="det-total"><div class="amt figure">${t.total ? fmtVND(t.total) + "₫" : "—"}</div><div class="lbl">TOTAL SPEND</div></div></div><div class="day-strip-wrap"><div class="day-strip">` +
    days.map((d, i) => `<div class="day-pill ${!i ? "active" : ""}" data-day="${i}" data-target="day-${i}"><div class="dow">${dowShort(d.date)}</div><div class="dnum">${d.date.getDate()}</div></div>`).join("") +
    `</div></div></div>${renderCatStack(Object.entries(catTotals).sort((a, b) => b[1] - a[1]), t.total, t.activities)}<div id="daysScroll">`;

  days.forEach((day, i) => {
    const dTotal = day.items.reduce((s, a) => s + a.expense, 0);
    html += `<div class="day-section" id="day-${i}" data-day="${i}"><div class="day-banner"><div class="full">${fmtDateFull(day.date)}</div><div class="sub-row"><span class="sub">Day ${i + 1} of ${days.length}</span>${day.locationName ? `<span class="loc-badge"><img src="${A("travel-location-badge")}" alt=""> ${day.locationName}</span>` : ""}${dTotal ? `<span class="spent-chip figure">${fmtVND(dTotal)}₫ spent</span>` : ""}</div></div>`;
    for (const band of splitPeriods(day.items)) {
      html += `<div class="period"><div class="period-head"><span class="period-dot ${band.key}"></span><span class="period-label">${band.label}</span></div><div class="period-items">` +
        band.items.map((a, ai) => {
  const displayNote = stripImageUrlFromNotes(a.notes || '');
  return `<div class="act-card ${displayNote || a.code ? "" : "centered"}" data-item-id="${a.id}" style="animation-delay:${30 * Math.min(ai, 8)}ms;cursor:pointer;" title="Click to edit item">
    <div class="act-ic">${iconHTML(a)}</div>
    <div class="act-body">
      <div class="act-name">${a.activity}${a.review ? `<span class="rev" style="margin-left:6px;display:inline-flex;vertical-align:middle;">${a.review.startsWith('bi-') ? `<i class="bi ${a.review}" style="font-size:1.1rem;color:${getReviewColor(a.review)};"></i>` : a.review}</span>` : ""}</div>
      ${displayNote ? `<div class="act-note">${displayNote}</div>` : ""}
    </div>
    <div class="act-side">${a.code ? `<span class="code-chip">${a.code}</span>` : ""}<div class="act-amt ${a.expense ? "" : "zero"}">${a.expense ? fmtVND(a.expense) + "₫" : ""}</div></div>
  </div>` + stayPhotosHTML(a);
}).join("") + "</div></div>";
    }
    html += "</div>";
  });
  el.innerHTML = html + "</div>";

  el.querySelectorAll(".stay-photos").forEach(box => {
    const it = t.activities.find(x => x.id === box.dataset.itemId);
    const urls = it ? extractImageUrlsFromNotes(it.notes || '') : [];
    box.querySelectorAll('.stay-photo').forEach(im => im.onclick = e => { e.stopPropagation(); openStayLightbox(urls, parseInt(im.dataset.i, 10) || 0); });
  });
  el.querySelectorAll(".act-card").forEach(c => c.onclick = () => {
  const it = t.activities.find(x => x.id === c.dataset.itemId);
  if (it) openEditModal(it, t.id, c);
});
  stickyCleanup && (stickyCleanup(), stickyCleanup = null);

  $id("backBtn").onclick = () => {
    dayObserver && (dayObserver.disconnect(), dayObserver = null);
    stickyCleanup && (stickyCleanup(), stickyCleanup = null);
    document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
    $id("panel-dashboard").classList.add("active");
    window.travelPanelSide&&window.travelPanelSide(false);
    $id("recent-sub-menu")?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const btn = $id('addTravelBtn');
    if (btn) {
      btn.classList.remove('fab-mode');
      if (addBtnOriginalParent) addBtnNextSibling ? addBtnOriginalParent.insertBefore(btn, addBtnNextSibling) : addBtnOriginalParent.appendChild(btn);
    }
  };

  const pills = el.querySelectorAll(".day-pill");
  let suppressUntil = 0;
  const scrollRoot = (n => {
    for (let p = n?.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if ((cs.overflowY === "auto" || cs.overflowY === "scroll") && p.scrollHeight > p.clientHeight + 1) return p;
    }
    return document.scrollingElement || document.documentElement;
  })(el);
  const usesWin = scrollRoot === document.documentElement || scrollRoot === document.body;

  (() => {
    const sticky = el.querySelector(".det-sticky-container");
    if (!sticky) return;
    const getTop = () => usesWin ? window.pageYOffset || document.documentElement.scrollTop : scrollRoot.scrollTop, tgt = usesWin ? window : scrollRoot;
    let natTop = sticky.getBoundingClientRect().top - scrollRoot.getBoundingClientRect().top + getTop();
    const upd = () => {
      const sh = Math.max(0, getTop() - natTop);
      sticky.style.transform = sh > 0 ? `translateY(${sh}px)` : "";
      sticky.classList.toggle("js-pinned", sh > 0);
    };
    const rec = () => {
      sticky.style.transform = "";
      natTop = sticky.getBoundingClientRect().top - scrollRoot.getBoundingClientRect().top + getTop();
      upd();
    };
    tgt.addEventListener("scroll", upd, { passive: true });
    window.addEventListener("resize", rec);
    const ro = "ResizeObserver" in window ? new ResizeObserver(rec) : null;
    ro && ro.observe(sticky);
    upd();
    stickyCleanup = () => {
      tgt.removeEventListener("scroll", upd);
      window.removeEventListener("resize", rec);
      ro && ro.disconnect();
    };
  })();

  const centerPill = p => {
    const s = p.closest(".day-strip");
    if (s) s.scrollTo({ left: Math.max(0, Math.min(p.offsetLeft - (s.clientWidth - p.offsetWidth) / 2, s.scrollWidth - s.clientWidth)), behavior: "smooth" });
  };
  pills.forEach(p => p.onclick = () => {
    const tgt = $id(p.dataset.target);
    if (!tgt) return;
    pills.forEach(pp => pp.classList.toggle("active", pp === p));
    centerPill(p);
    suppressUntil = Date.now() + 900;
    const sh = el.querySelector(".det-sticky-container")?.getBoundingClientRect().height || 110;
    usesWin ? window.scrollTo({ top: tgt.getBoundingClientRect().top + window.pageYOffset - sh - 12, behavior: "smooth" }) : scrollRoot.scrollTo({ top: scrollRoot.scrollTop + (tgt.getBoundingClientRect().top - scrollRoot.getBoundingClientRect().top) - sh - 12, behavior: "smooth" });
  });

  dayObserver && dayObserver.disconnect();
  dayObserver = new IntersectionObserver(es => {
    if (Date.now() >= suppressUntil) es.forEach(e => {
      if (e.isIntersecting) {
        const idx = e.target.dataset.day;
        pills.forEach(p => {
          const act = p.dataset.day === idx;
          p.classList.toggle("active", act);
          if (act) centerPill(p);
        });
      }
    });
  }, { root: usesWin ? null : scrollRoot, rootMargin: "-70px 0px -70% 0px", threshold: 0 });
  el.querySelectorAll(".day-section").forEach(s => dayObserver.observe(s));

  document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
  $id("panel-detail").classList.add("active");
  if(window.innerWidth>480&&window.innerWidth<1100&&document.getElementById("exp-split-right")&&document.getElementById("exp-split-right").classList.contains("tv-detail-open"))$id("panel-dashboard").classList.add("active");

  // Chỉ scroll về đầu khi mở trip mới hoặc được yêu cầu scrollToTop (không scroll khi save giữ nguyên màn hình)
  if (scrollToTop) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const btn = $id('addTravelBtn');
  if (btn) {
    if (!addBtnOriginalParent && btn.parentNode) { addBtnOriginalParent = btn.parentNode; addBtnNextSibling = btn.nextSibling; }
    document.body.appendChild(btn);
    btn.classList.add('fab-mode');
  }
}

    async function loadTravelData(){
      setStatus('loading','Loading trips…');$id('dashContent').innerHTML='<div class="loading-msg"></div>';
      let text=null,usedProxy=false;
      try{const r=await fetch(TRAVEL_CSV_URL);if(!r.ok)throw 0;text=await r.text();if(text.trim().startsWith('<'))throw 0;}
      catch{try{const r2=await fetch(TRAVEL_PROXY_URL);if(!r2.ok)throw 0;text=await r2.text();usedProxy=true;}catch{setStatus('err','Could not load trips');$id('dashContent').innerHTML='<div class="err-box">Could not fetch the Google Sheet (direct fetch and proxy fallback both failed). The sheet may not be shared as "Anyone with the link can view". Try Refresh, or check sharing settings.</div>';return;}}

      const rows=parseCSV(text).filter(r=>r.length>1&&r.some(c=>c&&c.trim()));
      if(!rows.length)return setStatus('err','Empty sheet');
      const h=rows[0].map(x=>x.trim().toLowerCase()),fi=(fn,def)=>{const x=h.findIndex(fn);return x>=0?x:def;};
      const idx={activity:fi(x=>x.startsWith('activity'),0),category:fi(x=>x.startsWith('category'),1),code:fi(x=>x.startsWith('code'),2),date:fi(x=>x.startsWith('date'),3),expense:fi(x=>x.startsWith('expense'),4),notes:fi(x=>x.startsWith('notes'),5),review:fi(x=>x.startsWith('review'),6),icon:fi(x=>x.startsWith('icon'),7),coverUrl:fi((x,i)=>(x.startsWith('cover')||x.startsWith('image')||x.startsWith('photo')||x.startsWith('url'))&&i===8,8),locName:fi((x,i)=>x.startsWith('location')&&i>3,9),locCode:fi((x,i)=>x.startsWith('code')&&i>3,10),locExclude:11};

      LOCATION_MAP={};EXCLUDE_CODES=new Set();CATEGORY_ICON_MAP={};
      const records=[];
      for(let i=1;i<rows.length;i++){
        const r=rows[i],ln=(r[idx.locName]||'').trim(),lc=(r[idx.locCode]||'').trim().toUpperCase(),ex=(r[idx.locExclude]||'').trim().toUpperCase();
        const cat=(r[idx.category]||'').trim(),ico=(r[idx.icon]||'').trim(),act=(r[idx.activity]||'').trim(),dt=parseDate(r[idx.date]||'');
        if(ln&&lc)LOCATION_MAP[lc]=ln;
        if(ex)EXCLUDE_CODES.add(ex);
        if(cat&&ico&&/^https?:\/\//i.test(ico))CATEGORY_ICON_MAP[cat]=ico;
        if(act&&dt)records.push({id:'item-'+i+'-'+Math.random().toString(36).slice(2,11),rowIndex:i+1,activity:act,category:cat,code:(r[idx.code]||'').trim(),date:dt,expense:parseAmount(r[idx.expense]||''),notes:(r[idx.notes]||'').trim(),review:(r[idx.review]||'').trim(),icon:ico,coverUrl:(r[idx.coverUrl]||'').trim()});
      }
      trips=buildTrips(records);
      const cities=new Set();trips.forEach(t=>{const d=groupByDay(t);annotateLocations(d);d.forEach(x=>x.locationName&&cities.add(x.locationName));});
      setStatus('ok',`✈️ ${trips.length} trips 📍 ${cities.size} cities${usedProxy?' (via proxy)':''}`);
      renderDashboard();
    }

function ensureTicketStyles() {
  if ($id('jpTicketModalStyle')) return;
  const s = document.createElement('style');
  s.id = 'jpTicketModalStyle';
  s.textContent = `
    .ticket-modal{font-family:'DM Sans',sans-serif;color:#f8f9fa;width:100%;max-width:520px;padding:0 20px 22px;position:relative;overflow:hidden;border-radius:20px;background:rgba(30,34,43,.95);border:1px solid rgba(255,255,255,.1);box-shadow:0 24px 60px rgba(0,0,0,.65);box-sizing:border-box;z-index:2147483648}
    .ticket-hero-banner{position:relative;width:calc(100% + 40px);margin:0 -20px 18px;height:150px;background-size:cover;background-position:center;background-color:#141822;overflow:hidden}
    .ticket-hero-banner::after{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,23,42,.25) 0%,rgba(15,23,42,.58) 55%,rgba(30,34,43,.96) 100%);pointer-events:none}
    .ticket-hero-content{position:relative;z-index:2;height:100%;padding:16px 20px;display:flex;align-items:flex-end;gap:12px;box-sizing:border-box}
    .ticket-hero-slide-layer{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.ticket-hero-slide-pane{position:absolute;inset:0;background-size:cover;background-position:center;will-change:transform}
.ticket-hero-nav{position:absolute;top:50%;transform:translateY(-50%);z-index:3;width:28px;height:28px;border-radius:50%;border:1px solid rgba(255,255,255,.22);background:rgba(15,23,42,.58);color:#fff;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:1rem;line-height:1;backdrop-filter:blur(6px)}
.ticket-hero-nav.prev{left:10px}
.ticket-hero-nav.next{right:10px}
.ticket-hero-counter{position:absolute;top:10px;right:12px;z-index:3;padding:2px 8px;border-radius:999px;background:rgba(15,23,42,.65);border:1px solid rgba(255,255,255,.16);color:#e2e8f0;font-size:.7rem;font-weight:700;letter-spacing:.03em;pointer-events:none}
.ticket-hero-dots{position:absolute;top:13px;left:50%;transform:translateX(-50%);z-index:3;display:flex;gap:5px;align-items:center}
.ticket-hero-dot{width:6px;height:6px;border-radius:999px;border:none;padding:0;cursor:pointer;background:rgba(255,255,255,.38);transition:all .2s}
.ticket-hero-dot.active{width:16px;background:#00bfa5}
    .ticket-header-normal{display:flex;align-items:center;gap:14px;padding-top:22px;margin-bottom:18px}
    .ticket-input-wrapper{position:relative;display:flex;align-items:center}
    .ticket-input{width:100%;background:rgba(15,23,42,.45);border:none;color:#fff;padding:10px 32px 10px 12px;border-radius:8px;font-size:.95rem;font-family:inherit;outline:none;box-sizing:border-box;transition:background .2s}
    .ticket-input::placeholder{color:#64748b}
    .ticket-input:focus{background:rgba(15,23,42,.75)}
    .ticket-input-wrapper .clear-btn{opacity:0;pointer-events:none;transition:opacity .2s}
    .ticket-input-wrapper:hover .clear-btn,.ticket-input-wrapper:focus-within .clear-btn{opacity:1;pointer-events:auto}
    .ticket-label{font-size:.7rem;color:#94a3b8;display:block;margin-bottom:5px;font-weight:600;text-transform:uppercase;letter-spacing:.04em}
    .clear-btn{position:absolute;right:10px;background:transparent;border:none;color:#94a3b8;font-size:.95rem;cursor:pointer;padding:4px;z-index:2;line-height:1}
    .clear-btn:hover{color:#f43f5e}
    .custom-dt-popup{display:none;position:fixed;min-width:330px;max-width:360px;background:rgba(20,23,31,.94);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);border:none;border-radius:14px;padding:14px;z-index:30;box-shadow:0 12px 32px rgba(0,0,0,.6)}
    .dt-picker-container{display:flex;gap:10px}.calendar-left{flex:2.2;background:rgba(255,255,255,.04);border-radius:10px;padding:10px}.cal-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-weight:600;font-size:.95rem;color:#f8f9fa}.cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;font-size:.85rem}.cal-day-name{color:#64748b;font-weight:600;padding-bottom:4px;font-size:.72rem}.cal-cell{padding:5px 0;border-radius:6px;cursor:pointer;color:#f8f9fa;transition:background .2s}.cal-cell:hover{background:rgba(255,255,255,.14)}.cal-cell.selected{background:#00bfa5;color:#000;font-weight:700}.cal-cell.muted{color:#475569}.time-scroll-right{flex:.8;display:flex;flex-direction:column;background:rgba(255,255,255,.04);border-radius:10px;padding:10px 6px}.time-scroll-box{display:flex;justify-content:center;gap:2px;height:160px}.time-column{display:flex;flex-direction:column;gap:2px;overflow-y:auto;max-height:155px;padding-right:2px;scrollbar-width:thin}.time-column::-webkit-scrollbar{width:2px}.time-column::-webkit-scrollbar-thumb{background:rgba(255,255,255,.2);border-radius:2px}.time-item{padding:4px;text-align:center;border-radius:5px;cursor:pointer;font-size:.75rem;color:#94a3b8;transition:all .2s}.time-item:hover{background:rgba(255,255,255,.14);color:#fff}.time-item.selected{background:#00bfa5;color:#000;font-weight:700}.review-dropdown-btn{background:rgba(15,23,42,.45);border:none;border-radius:8px;padding:7px 10px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;font-size:1rem;color:#fff;transition:background .2s}.review-dropdown-btn:hover{background:rgba(255,255,255,.14)}.ticket-modal button[type="submit"]{background:#00bfa5;border:none;color:#000;transition:filter .2s,transform .1s}.ticket-modal button[type="submit"]:hover{filter:brightness(1.1);transform:translateY(-1px)}.ticket-modal button[type="button"]:not(.clear-btn):not(.review-dropdown-btn):not(#triggerDeleteBtn):hover{background:rgba(255,255,255,.12)!important;color:#fff!important}
  `;
  document.head.appendChild(s);
}
    function getModalOverlay(id){
      ensureTicketStyles();
      let ov=$id(id);
      if(!ov){
        ov=document.createElement('div');ov.id=id;
        ov.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;background:rgba(var(--k-15-23-42),0.55);backdrop-filter:blur(26px) saturate(1.3);-webkit-backdrop-filter:blur(26px) saturate(1.3);display:flex;align-items:flex-start;justify-content:center;z-index:2147483647;padding:24px 12px;overflow-y:auto;';
        ov.onclick=e=>{if(e.target===ov)ov.style.display='none';};
        document.body.appendChild(ov);
      }
      document.querySelectorAll('body > #newCustomDtPopup, body > #customDtPopup').forEach(e=>e.remove());
      return ov;
    }

    function bindTicketWidgets(ov,cfg){
      const q=s=>ov.querySelector(s),catIn=q(cfg.catIn),catRaw=q(cfg.catRaw),catDd=q(cfg.catDd),hdrIcon=q(cfg.hdrIcon);
      catIn.addEventListener('keydown',()=>{if(catRaw)catRaw.value='';});
      catIn.addEventListener('focus',()=>{catDd.querySelectorAll('.cat-option').forEach(o=>o.style.display='flex');catDd.style.display='block';});
      catIn.addEventListener('input',()=>{
        hdrIcon.src=iconFor(catIn.value);
        const v=catIn.value.toLowerCase();let vis=false;
        catDd.querySelectorAll('.cat-option').forEach(o=>{const ok=o.textContent.toLowerCase().includes(v);o.style.display=ok?'flex':'none';if(ok)vis=true;});
        catDd.style.display=vis?'block':'none';
      });
      catDd.querySelectorAll('.cat-option').forEach(o=>{
        o.onmouseenter=()=>o.style.background='rgba(255,255,255,.15)';
        o.onmouseleave=()=>o.style.background='transparent';
        o.onclick=()=>{const v=o.dataset.value;catIn.value=cleanCat(v)||v;if(catRaw)catRaw.value=v;hdrIcon.src=iconFor(v);catDd.style.display='none';};
      });
      document.addEventListener('click',e=>{if(!q(cfg.catBox)?.contains(e.target))catDd.style.display='none';});

      const dtWrap=q(cfg.dtWrap),dtPop=q(cfg.dtPop),months=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      let {y,m,d,h,min}=cfg.dt;
      dtPop.onclick=e=>e.stopPropagation();
      const renderCal=()=>{
        dtPop.querySelector(cfg.calTitle).textContent=`${months[m]} ${y}`;
        const g=dtPop.querySelector(cfg.calGrid);g.innerHTML='';
        const first=(new Date(y,m,1).getDay()+6)%7,tot=new Date(y,m+1,0).getDate(),prev=new Date(y,m,0).getDate();
        for(let i=first;i>0;i--)g.insertAdjacentHTML('beforeend',`<div class="cal-cell muted">${prev-i+1}</div>`);
        for(let day=1;day<=tot;day++){const c=document.createElement('div');c.className=`cal-cell ${day===d?'selected':''}`;c.textContent=day;c.onclick=()=>{d=day;renderCal();};g.appendChild(c);}
      };
      dtPop.querySelector(cfg.prevBtn).onclick=()=>{if(--m<0){m=11;y--;}d=Math.min(d,new Date(y,m+1,0).getDate());renderCal();};
      dtPop.querySelector(cfg.nextBtn).onclick=()=>{if(++m>11){m=0;y++;}d=Math.min(d,new Date(y,m+1,0).getDate());renderCal();};
      const fillCol=(sel,max,step,cur,set)=>{const col=dtPop.querySelector(sel);for(let i=0;i<max;i+=step){const v=pad2(i),el=document.createElement('div');el.className=`time-item ${v===cur?'selected':''}`;el.textContent=v;el.onclick=()=>{col.querySelectorAll('.time-item').forEach(x=>x.classList.remove('selected'));el.classList.add('selected');set(v);};col.appendChild(el);}};
      fillCol(cfg.hCol,24,1,h,v=>h=v);fillCol(cfg.mCol,60,5,min,v=>min=v);
      dtWrap.onclick=e=>{e.stopPropagation();if(dtPop.style.display==='block')return dtPop.style.display='none';renderCal();placeDtPopup(dtWrap,dtPop);};
      if(!window.__travelDtOutsideBound){window.__travelDtOutsideBound=true;document.addEventListener('click',e=>document.querySelectorAll('#newCustomDtPopup,#customDtPopup').forEach(p=>{if(!p.contains(e.target)&&!p.__dtWrapper?.contains(e.target))p.style.display='none';}));}
      dtPop.querySelector(cfg.dtCancel).onclick=()=>dtPop.style.display='none';
      dtPop.querySelector(cfg.dtOk).onclick=()=>{q(cfg.dtText).value=`${pad2(d)}/${pad2(m+1)}/${y}, ${h}:${min}`;q(cfg.dtVal).value=`${y}-${pad2(m+1)}-${pad2(d)}T${h}:${min}`;dtPop.style.display='none';};

      const fmtIn=q(cfg.fmtAmt),rawIn=q(cfg.rawAmt);
      fmtIn.oninput=e=>{const n=parseFloat(e.target.value.replace(/[^0-9]/g,''))||0;rawIn.value=n;e.target.value=n?n.toLocaleString('en-US'):'';};
      cfg.clears.forEach(([b,i,extra])=>q(b).onclick=()=>{const el=q(i);el.value='';extra&&extra();el.focus();});
    }

    function catOptionsHTML(cats){return cats.map(c=>`<div class="cat-option" style="padding:9px 14px;border-radius:8px;cursor:pointer;color:#f8fafc;font-size:.95rem;display:flex;align-items:center;gap:10px;transition:background .2s;white-space:nowrap;" data-value="${c}"><img src="${iconFor(c)}" style="width:22px;height:22px;object-fit:contain;border-radius:50%;flex-shrink:0;" onerror="this.src='${DEFAULT_ICON_URL}';"><span>${cleanCat(c)||c}</span></div>`).join('');}
    
    function openAddModal() {
  const ov = getModalOverlay('addItemModalOverlay'), now = new Date(), cats = [...new Set(trips.flatMap(t => t.activities.map(a => a.category).filter(Boolean)))], initCat = cats[0] || 'General';
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate(), h = pad2(now.getHours()), min = pad2(now.getMinutes());
  ov.innerHTML = `<div class="ticket-modal">
    <div id="addHeroBanner" class="ticket-hero-banner" style="display:none;">
      <div class="ticket-hero-content">
        <img id="addHeroIcon" src="${iconFor(initCat)}" style="width:36px;height:36px;object-fit:contain;flex-shrink:0;" onerror="this.src='${DEFAULT_ICON_URL}';">
        <div id="addHeroTitleSlot" style="flex:1;min-width:0;"></div>
      </div>
    </div>
    <div id="addNormalHeader" class="ticket-header-normal">
      <img id="addModalHeaderIcon" src="${iconFor(initCat)}" style="width:42px;height:42px;object-fit:contain;flex-shrink:0;" onerror="this.src='${DEFAULT_ICON_URL}';">
      <div id="addNormalTitleSlot" style="flex:1;min-width:0;">
        <div id="addTitleWrapper" class="ticket-input-wrapper" style="flex:1;">
          <input id="newActivityInput" name="activity" required placeholder="Enter activity..." class="ticket-input" style="border-bottom:1px solid rgba(var(--k-255-255-255),0.15);border-radius:0;background:transparent;padding:6px 32px 6px 4px;font-size:1.25rem;font-weight:700;">
          <button type="button" id="clearNewActivityBtn" class="clear-btn" style="right:4px;">✕</button>
        </div>
      </div>
    </div>
    <div style="border-top:1px solid rgba(var(--k-255-255-255),0.08);margin:0 -20px 18px;"></div>
    <form id="addItemForm" style="display:flex;flex-direction:column;gap:16px;">
      <div style="display:flex;gap:12px;">
        <div style="position:relative;flex:1;" id="addCategoryContainer"><label class="ticket-label">Category</label><div class="ticket-input-wrapper"><input id="newCategoryInput" name="category" autocomplete="off" value="${cleanCat(initCat)}" placeholder="Select or type category..." class="ticket-input"><input type="hidden" id="newCategoryRawVal" value="${initCat}"><button type="button" id="clearNewCategoryBtn" class="clear-btn">✕</button></div><div id="addCategoryDropdown" style="display:none;position:absolute;top:calc(100% + 6px);left:0;min-width:240px;width:max-content;max-width:320px;background:rgba(var(--k-15-23-42),0.96);backdrop-filter:blur(20px);border-radius:14px;max-height:200px;overflow-y:auto;z-index:50;box-shadow:0 20px 40px rgba(0,0,0,.8);padding:6px;">${catOptionsHTML(cats)}</div></div>
        <div style="flex:1;"><label class="ticket-label">Code</label><div class="ticket-input-wrapper"><input id="newCodeInput" name="code" placeholder="Optional" class="ticket-input"><button type="button" id="clearNewCodeBtn" class="clear-btn">✕</button></div></div>
      </div>
      <div style="display:flex;gap:12px;align-items:flex-start;">
        <div style="position:relative;flex:1.15;"><label class="ticket-label">Date & Time</label><div class="ticket-input-wrapper" id="newDtDisplayWrapper" style="cursor:pointer;"><input id="newDtDisplayText" readonly value="${pad2(d)}/${pad2(m + 1)}/${y}, ${h}:${min}" class="ticket-input" style="cursor:pointer;padding-right:40px;"><span style="position:absolute;right:14px;color:#94a3b8;pointer-events:none;"><i class="bi bi-calendar3"></i></span></div>
          <div id="newCustomDtPopup" class="custom-dt-popup"><div class="dt-picker-container"><div class="calendar-left"><div class="cal-header"><button type="button" id="newPrevMonthBtn" style="background:none;border:none;color:rgb(var(--k-255-255-255));cursor:pointer;font-weight:bold;font-size:1.1rem;">‹</button><span id="newCalMonthYearTitle"></span><button type="button" id="newNextMonthBtn" style="background:none;border:none;color:rgb(var(--k-255-255-255));cursor:pointer;font-weight:bold;font-size:1.1rem;">›</button></div><div class="cal-grid"><div class="cal-day-name">M</div><div class="cal-day-name">T</div><div class="cal-day-name">W</div><div class="cal-day-name">T</div><div class="cal-day-name">F</div><div class="cal-day-name">S</div><div class="cal-day-name">S</div></div><div id="newCalDaysGrid" class="cal-grid" style="margin-top:4px;"></div></div><div class="time-scroll-right"><div style="font-size:.65rem;color:#94a3b8;font-weight:700;text-align:center;margin-bottom:4px;">TIME</div><div class="time-scroll-box"><div id="newHoursColumn" class="time-column"></div><span style="color:#94a3b8;font-weight:bold;align-self:center;font-size:.8rem;">:</span><div id="newMinutesColumn" class="time-column"></div></div></div></div><div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;border-top:1px solid rgba(var(--k-255-255-255),0.08);padding-top:10px;"><button type="button" id="newDtCancelBtn" style="background:rgba(var(--k-255-255-255),0.06);border:none;color:#94a3b8;padding:6px 14px;border-radius:8px;font-size:.85rem;cursor:pointer;">Cancel</button><button type="button" id="newDtConfirmBtn" style="background:#00bfa5;border:none;color:#000;padding:6px 16px;border-radius:8px;font-weight:700;cursor:pointer;font-size:.85rem;">Apply</button></div></div>
          <input type="hidden" id="newFinalDateVal" value="${y}-${pad2(m + 1)}-${pad2(d)}T${h}:${min}">
        </div>
        <div style="flex:1;"><label class="ticket-label">Amount (VND)</label><div class="ticket-input-wrapper"><input id="newFormattedAmountInput" placeholder="0" class="ticket-input" style="font-size:1.1rem;font-weight:700;"><button type="button" id="clearNewAmountBtn" class="clear-btn">✕</button></div><input type="hidden" name="expense" id="newRawAmountInput" value="0"></div>
      </div>
      <div>
        <label class="ticket-label">Note / Address</label>
        <div class="ticket-input-wrapper" style="align-items:flex-start;"><textarea id="newNotesInput" name="notes" rows="2" placeholder="Add optional notes or address (image URL at end)..." class="ticket-input" style="resize:vertical;"></textarea><button type="button" id="clearNewNotesBtn" class="clear-btn" style="top:8px;">✕</button></div>
        <div id="addDetectedMapBox" style="display:none;margin-top:8px;border-radius:10px;overflow:hidden;background:rgba(var(--k-15-23-42),0.55);border:1px solid rgba(var(--k-255-255-255),0.1);">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 10px;font-size:.78rem;color:rgb(var(--k-203-213-225));gap:8px;">
            <span id="addDetectedMapLabel" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
            <a id="addOpenGoogleMapsLink" href="#" style="color:#5eead4;text-decoration:none;font-weight:600;white-space:nowrap;flex-shrink:0;">
              Google Maps <i class="bi bi-box-arrow-up-right"></i>
            </a>
          </div>
          <iframe id="addDetectedMapFrame" loading="lazy" referrerpolicy="no-referrer-when-downgrade" style="display:block;width:100%;height:150px;border:0;"></iframe>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:10px;border-top:1px solid rgba(var(--k-255-255-255),0.08);padding-top:14px;"><button type="button" id="cancelAddBtn" style="background:rgba(var(--k-255-255-255),0.06);border:none;color:#94a3b8;padding:9px 18px;border-radius:10px;cursor:pointer;font-size:.95rem;font-family:inherit;">Cancel</button><button type="submit" style="padding:9px 22px;border-radius:10px;cursor:pointer;font-weight:700;font-size:.95rem;font-family:inherit;box-shadow:0 2px 6px rgba(0,0,0,.2);">Add Item</button></div>
    </form></div>`;

  ov.style.display = 'flex';
  bindTicketWidgets(ov, { catIn: '#newCategoryInput', catRaw: '#newCategoryRawVal', catDd: '#addCategoryDropdown', hdrIcon: '#addModalHeaderIcon', catBox: '#addCategoryContainer', dtWrap: '#newDtDisplayWrapper', dtPop: '#newCustomDtPopup', calTitle: '#newCalMonthYearTitle', calGrid: '#newCalDaysGrid', prevBtn: '#newPrevMonthBtn', nextBtn: '#newNextMonthBtn', hCol: '#newHoursColumn', mCol: '#newMinutesColumn', dtCancel: '#newDtCancelBtn', dtOk: '#newDtConfirmBtn', dtText: '#newDtDisplayText', dtVal: '#newFinalDateVal', fmtAmt: '#newFormattedAmountInput', rawAmt: '#newRawAmountInput', dt: { y, m, d, h, min }, clears: [['#clearNewCategoryBtn', '#newCategoryInput', () => ov.querySelector('#newCategoryRawVal').value = ''], ['#clearNewActivityBtn', '#newActivityInput'], ['#clearNewCodeBtn', '#newCodeInput'], ['#clearNewAmountBtn', '#newFormattedAmountInput', () => ov.querySelector('#newRawAmountInput').value = '0'], ['#clearNewNotesBtn', '#newNotesInput']] });

  // Đồng bộ icon giữa header thường và hero banner khi đổi category
  const catInEl = ov.querySelector('#newCategoryInput');
  const syncAddIcons = () => {
    const src = ov.querySelector('#addModalHeaderIcon')?.src;
    const hIco = ov.querySelector('#addHeroIcon');
    if (src && hIco) hIco.src = src;
  };
  catInEl?.addEventListener('input', () => setTimeout(syncAddIcons, 0));
  ov.querySelectorAll('#addCategoryDropdown .cat-option').forEach(o => o.addEventListener('click', () => setTimeout(syncAddIcons, 0)));

  bindNotesHeroAndMap({
    notesEl: ov.querySelector('#newNotesInput'),
    clearBtn: ov.querySelector('#clearNewNotesBtn'),
    activityEl: ov.querySelector('#newActivityInput'),
    banner: ov.querySelector('#addHeroBanner'),
    normalHeader: ov.querySelector('#addNormalHeader'),
    heroTitleSlot: ov.querySelector('#addHeroTitleSlot'),
    normalTitleSlot: ov.querySelector('#addNormalTitleSlot'),
    titleWrapper: ov.querySelector('#addTitleWrapper'),
    titleInput: ov.querySelector('#newActivityInput'),
    headerIcon: ov.querySelector('#addHeroIcon'),
    mapBox: ov.querySelector('#addDetectedMapBox'),
    mapLabel: ov.querySelector('#addDetectedMapLabel'),
    mapLink: ov.querySelector('#addOpenGoogleMapsLink'),
    mapFrame: ov.querySelector('#addDetectedMapFrame'),
  });

  ov.querySelector('#cancelAddBtn').onclick = () => ov.style.display = 'none';
  ov.querySelector('#addItemForm').onsubmit = async e => {
    e.preventDefault();
    const act = (ov.querySelector('#newActivityInput')?.value || '').trim(); if (!act) return ov.querySelector('#newActivityInput').focus();
    ov.style.display = 'none';
    await addActivity({ id: 'item_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), category: (ov.querySelector('#newCategoryRawVal')?.value || '').trim() || (ov.querySelector('#newCategoryInput')?.value || '').trim() || 'General', activity: act, date: new Date(ov.querySelector('#newFinalDateVal').value), code: (ov.querySelector('#newCodeInput')?.value || '').trim(), expense: parseFloat(ov.querySelector('#newRawAmountInput')?.value) || 0, notes: (ov.querySelector('#newNotesInput')?.value || '').trim(), review: '' }, null);
  };
  
}

function openEditModal(item, tripId, sourceEl = null) {
  const ov = getModalOverlay('editItemModalOverlay'), dt = (item.date instanceof Date && !isNaN(item.date)) ? item.date : new Date(), cats = [...new Set(trips.flatMap(t => t.activities.map(a => a.category).filter(Boolean)))];
  const y = dt.getFullYear(), m = dt.getMonth(), d = dt.getDate(), h = pad2(dt.getHours()), min = pad2(dt.getMinutes()), rawAmt = item.expense || 0, rawCat = item.category || '';
  const icoSrc = item.icon && /^https?:\/\//i.test(item.icon) ? item.icon : iconFor(rawCat);
  const revHtml = v => v ? `<i class="bi ${v}" style="font-size:1rem!important;color:${getReviewColor(v)};"></i>` : '<i class="bi bi-star" style="font-size:1rem!important;color:#64748b;"></i>';

  let isDuplicateMode = false;

  ov.innerHTML = `<div class="ticket-modal">
    <div id="editHeroBanner" class="ticket-hero-banner" style="display:none;">
      <div class="ticket-hero-content">
        <img id="editHeroIcon" src="${icoSrc}" style="width:36px;height:36px;object-fit:contain;flex-shrink:0;" onerror="this.src='${DEFAULT_ICON_URL}';">
        <div id="editHeroTitleSlot" style="flex:1;min-width:0;"></div>
      </div>
    </div>
    <div id="dupModeBanner" style="display:none;align-items:center;justify-content:space-between;background:rgba(0,191,165,.14);border:1px solid rgba(0,191,165,.35);color:#5eead4;border-radius:8px;padding:6px 10px;font-size:.78rem;font-weight:600;margin-bottom:12px;">
      <span><i class="bi bi-copy" style="margin-right:6px;"></i>Duplicating item — edit fields & save as new</span>
      <button type="button" id="resetDupModeBtn" style="background:transparent;border:none;color:#94a3b8;font-size:.75rem;cursor:pointer;text-decoration:underline;">Revert to Edit</button>
    </div>
    <div id="editNormalHeader" class="ticket-header-normal">
      <img id="editModalHeaderIcon" src="${icoSrc}" style="width:42px;height:42px;object-fit:contain;flex-shrink:0;" onerror="this.src='${DEFAULT_ICON_URL}';">
      <div id="editNormalTitleSlot" style="flex:1;min-width:0;">
        <div id="editTitleWrapper" class="ticket-input-wrapper" style="flex:1;">
          <input id="activityInput" name="activity" value="${item.activity || ''}" required placeholder="Enter description..." class="ticket-input" style="border-bottom:1px solid rgba(var(--k-255-255-255),0.15);border-radius:0;background:transparent;padding:6px 32px 6px 4px;font-size:1.25rem;font-weight:700;">
          <button type="button" id="clearActivityBtn" class="clear-btn" style="right:4px;">✕</button>
        </div>
      </div>
    </div>
    <div style="border-top:1px solid rgba(var(--k-255-255-255),0.08);margin:0 -20px 18px;"></div>
    <form id="editItemForm" style="display:flex;flex-direction:column;gap:16px;">
      <div style="display:flex;gap:12px;">
        <div style="position:relative;flex:1;" id="editCategoryContainer"><label class="ticket-label">Category</label><div class="ticket-input-wrapper"><input id="categoryInput" name="category" autocomplete="off" value="${cleanCat(rawCat)}" placeholder="Select or type category..." class="ticket-input"><input type="hidden" id="categoryRawVal" value="${rawCat}"><button type="button" id="clearCategoryBtn" class="clear-btn">✕</button></div><div id="editCategoryDropdown" style="display:none;position:absolute;top:calc(100% + 6px);left:0;min-width:240px;width:max-content;max-width:320px;background:rgba(var(--k-15-23-42),0.96);backdrop-filter:blur(20px);border:1px solid rgba(var(--k-255-255-255),0.25);border-radius:14px;max-height:200px;overflow-y:auto;z-index:50;box-shadow:0 20px 40px rgba(0,0,0,.8);padding:6px;">${catOptionsHTML(cats)}</div></div>
        <div style="flex:1;"><label class="ticket-label">Code</label><div class="ticket-input-wrapper"><input id="codeInput" name="code" value="${item.code || ''}" class="ticket-input"><button type="button" id="clearCodeBtn" class="clear-btn">✕</button></div></div>
      </div>
      <div style="display:flex;gap:12px;align-items:flex-start;">
        <div style="position:relative;flex:1.15;"><label class="ticket-label">Date & Time</label><div class="ticket-input-wrapper" id="dtDisplayWrapper" style="cursor:pointer;"><input id="dtDisplayText" readonly value="${pad2(d)}/${pad2(m + 1)}/${y}, ${h}:${min}" class="ticket-input" style="cursor:pointer;padding-right:40px;"><span style="position:absolute;right:14px;color:#94a3b8;pointer-events:none;"><i class="bi bi-calendar3"></i></span></div>
          <div id="customDtPopup" class="custom-dt-popup"><div class="dt-picker-container"><div class="calendar-left"><div class="cal-header"><button type="button" id="prevMonthBtn" style="background:none;border:none;color:rgb(var(--k-255-255-255));cursor:pointer;font-weight:bold;font-size:1.1rem;">‹</button><span id="calMonthYearTitle"></span><button type="button" id="nextMonthBtn" style="background:none;border:none;color:rgb(var(--k-255-255-255));cursor:pointer;font-weight:bold;font-size:1.1rem;">›</button></div><div class="cal-grid"><div class="cal-day-name">M</div><div class="cal-day-name">T</div><div class="cal-day-name">W</div><div class="cal-day-name">T</div><div class="cal-day-name">F</div><div class="cal-day-name">S</div><div class="cal-day-name">S</div></div><div id="calDaysGrid" class="cal-grid" style="margin-top:4px;"></div></div><div class="time-scroll-right"><div style="font-size:.65rem;color:#94a3b8;font-weight:700;text-align:center;margin-bottom:4px;">TIME</div><div class="time-scroll-box"><div id="hoursColumn" class="time-column"></div><span style="color:#94a3b8;font-weight:bold;align-self:center;font-size:.8rem;">:</span><div id="minutesColumn" class="time-column"></div></div></div></div><div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;border-top:1px solid rgba(var(--k-255-255-255),0.2);padding-top:10px;"><button type="button" id="dtCancelBtn" style="background:transparent;border:1px solid rgba(var(--k-255-255-255),0.25);color:#94a3b8;padding:6px 14px;border-radius:8px;font-size:.85rem;cursor:pointer;">Cancel</button><button type="button" id="dtConfirmBtn" style="background:#00bfa5;border:none;color:#000;padding:6px 16px;border-radius:8px;font-weight:700;cursor:pointer;font-size:.85rem;">Apply</button></div></div>
          <input type="hidden" id="finalDateVal" value="${y}-${pad2(m + 1)}-${pad2(d)}T${h}:${min}">
        </div>
        <div style="flex:1;"><label class="ticket-label">Amount (VND)</label><div class="ticket-input-wrapper"><input id="formattedAmountInput" value="${rawAmt ? Math.round(rawAmt).toLocaleString('en-US') : ''}" placeholder="0" class="ticket-input" style="font-size:1.1rem;font-weight:700;"><button type="button" id="clearAmountBtn" class="clear-btn">✕</button></div><input type="hidden" name="expense" id="rawAmountInput" value="${rawAmt}"></div>
      </div>
      <div>
        <label class="ticket-label">Note / Address</label>
        <div class="ticket-input-wrapper" style="align-items:flex-start;"><textarea id="notesInput" name="notes" rows="2" placeholder="Add optional notes or address (image URL at end)..." class="ticket-input" style="resize:vertical;"></textarea><button type="button" id="clearNotesBtn" class="clear-btn" style="top:8px;">✕</button></div>
        <div id="detectedMapBox" style="display:none;margin-top:8px;border-radius:10px;overflow:hidden;background:rgba(var(--k-15-23-42),0.55);border:1px solid rgba(var(--k-255-255-255),0.1);">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 10px;font-size:.78rem;color:rgb(var(--k-203-213-225));gap:8px;">
            <span id="detectedMapLabel" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
            <a id="openGoogleMapsLink" href="#" style="color:#5eead4;text-decoration:none;font-weight:600;white-space:nowrap;flex-shrink:0;">
              Google Maps <i class="bi bi-box-arrow-up-right"></i>
            </a>
          </div>
          <iframe id="detectedMapFrame" loading="lazy" referrerpolicy="no-referrer-when-downgrade" style="display:block;width:100%;height:150px;border:0;"></iframe>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:10px;border-top:1px solid rgba(var(--k-255-255-255),0.08);padding-top:14px;">
        <button type="button" id="cancelEditBtn" style="background:transparent;border:1px solid rgba(var(--k-255-255-255),0.25);color:#94a3b8;padding:7px 14px;border-radius:8px;cursor:pointer;font-size:.85rem;font-family:inherit;">Cancel</button>
        <button type="submit" id="saveEditSubmitBtn" style="padding:7px 18px;border-radius:8px;cursor:pointer;font-weight:700;font-size:.85rem;font-family:inherit;box-shadow:0 2px 6px rgba(0,0,0,.2);">Save</button>
        <button type="button" id="duplicateItemBtn" title="Duplicate item" aria-label="Duplicate item" style="background:rgba(var(--k-255-255-255),0.08);border:1px solid rgba(var(--k-255-255-255),0.18);color:rgb(var(--k-226-232-240));padding:7px 10px;height:34px;border-radius:8px;cursor:pointer;font-size:.9rem;display:inline-flex;align-items:center;justify-content:center;"><i class="bi bi-copy" style="font-size:15px!important;"></i></button>
        <div style="position:relative;" id="reviewDropdownContainer"><button type="button" id="reviewBtn" class="review-dropdown-btn" style="padding:6px 12px;height:38px;"><span id="selectedReviewIcon">${revHtml(item.review || '')}</span></button><input type="hidden" name="review" id="reviewInputVal" value="${item.review || ''}">
          <div id="reviewDropdownMenu" style="display:none;position:absolute;bottom:calc(100% + 8px);right:0;background:rgba(var(--k-15-23-42),0.96);backdrop-filter:blur(20px);border:1px solid rgba(var(--k-255-255-255),0.25);border-radius:14px;padding:10px;z-index:50;box-shadow:0 20px 40px rgba(0,0,0,.8);grid-template-columns:repeat(3,1fr);gap:8px;width:175px;">${REVIEW_ICONS.map(it => `<div class="review-opt" style="padding:10px 6px;border-radius:10px;cursor:pointer;display:flex;align-items:center;justify-content:center;" data-icon="${it.cls}"><i class="bi ${it.cls || 'bi-star'}" style="font-size:1rem!important;color:${it.color};"></i></div>`).join('')}</div>
        </div>
        <button type="button" id="triggerDeleteBtn" style="background:rgba(239,68,68,.15);border:1px solid rgba(239,68,68,.3);color:#ef4444;padding:7px 10px;border-radius:8px;cursor:pointer;font-size:.9rem;display:flex;align-items:center;"><i style="font-size:15px!important" class="bi bi-trash"></i></button>
      </div>
    </form></div>`;

  ov.style.display = 'flex';
  $id('notesInput').value = item.notes || '';
  bindTicketWidgets(ov, { catIn: '#categoryInput', catRaw: '#categoryRawVal', catDd: '#editCategoryDropdown', hdrIcon: '#editModalHeaderIcon', catBox: '#editCategoryContainer', dtWrap: '#dtDisplayWrapper', dtPop: '#customDtPopup', calTitle: '#calMonthYearTitle', calGrid: '#calDaysGrid', prevBtn: '#prevMonthBtn', nextBtn: '#nextMonthBtn', hCol: '#hoursColumn', mCol: '#minutesColumn', dtCancel: '#dtCancelBtn', dtOk: '#dtConfirmBtn', dtText: '#dtDisplayText', dtVal: '#finalDateVal', fmtAmt: '#formattedAmountInput', rawAmt: '#rawAmountInput', dt: { y, m, d, h, min }, clears: [['#clearCategoryBtn', '#categoryInput', () => $id('categoryRawVal').value = ''], ['#clearActivityBtn', '#activityInput'], ['#clearCodeBtn', '#codeInput'], ['#clearAmountBtn', '#formattedAmountInput', () => $id('rawAmountInput').value = '0'], ['#clearNotesBtn', '#notesInput']] });

  const catInEl = ov.querySelector('#categoryInput');
  const syncEditIcons = () => {
    const src = ov.querySelector('#editModalHeaderIcon')?.src;
    const hIco = ov.querySelector('#editHeroIcon');
    if (src && hIco) hIco.src = src;
  };
  catInEl?.addEventListener('input', () => setTimeout(syncEditIcons, 0));
  ov.querySelectorAll('#editCategoryDropdown .cat-option').forEach(o => o.addEventListener('click', () => setTimeout(syncEditIcons, 0)));

  bindNotesHeroAndMap({
    notesEl: $id('notesInput'),
    clearBtn: ov.querySelector('#clearNotesBtn'),
    activityEl: ov.querySelector('#activityInput'),
    sourceEl,
    banner: ov.querySelector('#editHeroBanner'),
    normalHeader: ov.querySelector('#editNormalHeader'),
    heroTitleSlot: ov.querySelector('#editHeroTitleSlot'),
    normalTitleSlot: ov.querySelector('#editNormalTitleSlot'),
    titleWrapper: ov.querySelector('#editTitleWrapper'),
    titleInput: ov.querySelector('#activityInput'),
    headerIcon: ov.querySelector('#editHeroIcon'),
    mapBox: $id('detectedMapBox'),
    mapLabel: $id('detectedMapLabel'),
    mapLink: $id('openGoogleMapsLink'),
    mapFrame: $id('detectedMapFrame'),
  });

  const setDuplicateMode = active => {
    isDuplicateMode = active;
    const banner = $id('dupModeBanner');
    const submitBtn = $id('saveEditSubmitBtn');
    const dupBtn = $id('duplicateItemBtn');
    if (banner) banner.style.display = active ? 'flex' : 'none';
    if (submitBtn) submitBtn.textContent = active ? 'Save Copy' : 'Save';
    if (dupBtn) {
      dupBtn.style.background = active ? 'rgba(0,191,165,.22)' : 'rgba(255,255,255,.08)';
      dupBtn.style.borderColor = active ? 'rgba(0,191,165,.55)' : 'rgba(255,255,255,.18)';
      dupBtn.style.color = active ? '#5eead4' : '#e2e8f0';
    }
  };

  $id('duplicateItemBtn').onclick = () => {
    setDuplicateMode(true);
    const actInput = ov.querySelector('#activityInput');
    if (actInput) {
      actInput.focus();
      actInput.select();
    }
  };
  $id('resetDupModeBtn').onclick = () => setDuplicateMode(false);

  const revBtn = $id('reviewBtn'), revMenu = $id('reviewDropdownMenu');
  revBtn.onclick = e => { e.stopPropagation(); revMenu.style.display = revMenu.style.display === 'grid' ? 'none' : 'grid'; };
  revMenu.querySelectorAll('.review-opt').forEach(o => {
    o.onmouseover = () => o.style.background = 'rgba(255,255,255,.15)'; o.onmouseout = () => o.style.background = 'transparent';
    o.onclick = e => { e.stopPropagation(); const c = o.dataset.icon; $id('selectedReviewIcon').innerHTML = revHtml(c); $id('reviewInputVal').value = c; revMenu.style.display = 'none'; };
  });
  document.addEventListener('click', e => { if (!$id('reviewDropdownContainer')?.contains(e.target)) revMenu.style.display = 'none'; });

  $id('triggerDeleteBtn').onclick = () => {
    let cOv = $id('customConfirmOverlay');
    if (!cOv) {
      cOv = document.createElement('div'); cOv.id = 'customConfirmOverlay';
      cOv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;background:rgba(var(--k-15-23-42),0.7);backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:center;z-index:2147483649;padding:12px;';
      cOv.innerHTML = '<div style="background:rgba(30,41,59,.92);backdrop-filter:blur(24px);border:1px solid rgba(var(--k-255-255-255),0.2);border-radius:20px;padding:24px;width:100%;max-width:340px;color:#f8fafc;text-align:center;box-shadow:0 25px 50px rgba(0,0,0,.8);font-family:\'DM Sans\',sans-serif;"><div style="font-size:2rem;margin-bottom:8px;">⚠️</div><div style="font-size:1.1rem;font-weight:700;margin-bottom:8px;">Confirm Deletion</div><div style="font-size:.9rem;color:#94a3b8;margin-bottom:20px;">Are you sure you want to delete this item from your itinerary?</div><div style="display:flex;gap:10px;justify-content:center;"><button type="button" id="confirmNoBtn" style="background:transparent;border:1px solid rgba(var(--k-255-255-255),0.25);color:#94a3b8;padding:8px 16px;border-radius:8px;cursor:pointer;font-size:.9rem;">Cancel</button><button type="button" id="confirmYesBtn" style="background:#ef4444;border:none;color:#fff;padding:8px 20px;border-radius:8px;font-weight:700;cursor:pointer;font-size:.9rem;">Delete</button></div></div>';
      document.body.appendChild(cOv);
    } else cOv.style.display = 'flex';
    $id('confirmNoBtn').onclick = () => cOv.style.display = 'none';
    $id('confirmYesBtn').onclick = () => { cOv.style.display = 'none'; deleteActivity(item.id, tripId); };
  };

  $id('cancelEditBtn').onclick = () => ov.style.display = 'none';
  $id('editItemForm').onsubmit = async e => {
    e.preventDefault();
    const nextCategory = ($id('categoryRawVal')?.value || '').trim() || ($id('categoryInput')?.value || '').trim();
    const nextActivity = (ov.querySelector('#activityInput')?.value || '').trim();
    if (!nextActivity) return ov.querySelector('#activityInput')?.focus();
    const nextReview = $id('reviewInputVal').value ?? (item.review || '');
    const fdt = ov.querySelector('#finalDateVal').value;
    const nextDate = fdt ? new Date(fdt) : new Date(item.date);
    const nextCode = (ov.querySelector('#codeInput')?.value || '').trim();
    const nextExpense = parseFloat(ov.querySelector('#rawAmountInput')?.value) || 0;
    const nextNotes = (ov.querySelector('#notesInput')?.value || '').trim();

    if (isDuplicateMode) {
      ov.style.display = 'none';
      await addActivity({
        id: 'item_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        category: nextCategory || 'General',
        activity: nextActivity,
        date: nextDate,
        code: nextCode,
        expense: nextExpense,
        notes: nextNotes,
        review: nextReview
      }, tripId, { scrollToTop: false });
      return;
    }

    item.category = nextCategory;
    item.activity = nextActivity;
    item.review = nextReview;
    item.date = nextDate;
    item.code = nextCode;
    item.expense = nextExpense;
    item.notes = nextNotes;
    postTravel({
      action: 'edit-travel',
      rowIndex: item.rowIndex,
      activity: item.activity,
      category: item.category,
      code: item.code,
      date: toSheetDate(item.date),
      expense: item.expense,
      notes: item.notes,
      review: item.review || ''
    });
    triggerPaperFirework(null);
    trips = buildTrips(trips.flatMap(t => t.activities));
    ov.style.display = 'none';
    openTrip(tripId, { scrollToTop: false });
  };
}
    function getContextLocation(sourceEl) {
  // Ưu tiên tìm .loc-badge trong cùng .day-section của item đang mở
  const daySection = sourceEl?.closest?.('.day-section');
  const localBadge = daySection?.querySelector?.('.loc-badge');
  const fallbackBadge = localBadge || document.querySelector('#detailContent .loc-badge') || document.querySelector('.loc-badge');
  return (fallbackBadge?.textContent || '').replace(/\s+/g, ' ').trim();
}

function extractAddressQuery(notesText = '', activityText = '', sourceEl = null) {
  const raw = String(notesText || '').trim();
  if (!raw) return '';

  const cleaned = raw
    .replace(/\b[x×]\s*\d+\s*(nights?|days?|đêm|ngày)\b/gi, '')
    .replace(/\b\d+\s*(nights?|days?|đêm|ngày)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[,;\-\s]+|[,;\-\s]+$/g, '')
    .trim();

  const looksLikeAddress =
    /^\d+[a-zA-Z0-9/-]*\s+\S+/.test(cleaned) ||
    /\b(đường|street|st\.?|ave\.?|avenue|ward|phường|p\.|quận|q\.|huyện|tp\.?|city|đà lạt|da lat|hà nội|hcm|saigon|hotel|resort|airport|sân bay|ga)\b/i.test(cleaned);

  if (!looksLikeAddress || cleaned.length < 4) return '';

  const act = String(activityText || '').trim();
  let query = cleaned;
  if (
    act &&
    !query.toLowerCase().includes(act.toLowerCase()) &&
    /hotel|resort|cafe|coffee|restaurant|museum|market|station|airport|park/i.test(act)
  ) {
    query = `${act}, ${query}`;
  }

  // Nối location từ .loc-badge vào cuối nếu chưa có trong query
  const locBadgeText = getContextLocation(sourceEl);
  if (locBadgeText && !query.toLowerCase().includes(locBadgeText.toLowerCase())) {
    query = `${query}, ${locBadgeText}`;
  }

  return query;
}


function isImageUrlCandidate(url) {
  const v = String(url || '').trim();
  if (!/^(https?:\/\/|data:image\/)/i.test(v)) return false;
  return (
    /^(data:image\/(png|jpe?g|webp|gif|svg\+xml))/i.test(v) ||
    /\.(png|jpe?g|webp|gif|avif|svg)(\?.*)?$/i.test(v) ||
    /images\.unsplash\.com|images\.pexels\.com|lh3\.googleusercontent\.com|bstatic\.com|booking\.com|agoda\.|traveloka\.|cdn\.|img\.|photo/i.test(v)
  );
}

// Trả về danh sách mọi link ảnh nằm ở cụm cuối của notesText (nếu có nhiều link liên tiếp ở cuối)
function extractImageUrlsFromNotes(notesText = '') {
  const raw = String(notesText || '').trim();
  if (!raw) return [];

  const tokens = raw.split(/\s+/);
  const found = [];

  for (let i = tokens.length - 1; i >= 0; i--) {
    const cleanToken = tokens[i].replace(/^[,;(|[\]]+|[,;)\]|]+$/g, '');
    if (isImageUrlCandidate(cleanToken)) {
      found.unshift(cleanToken);
    } else {
      break;
    }
  }

  return found;
}

// Giữ tương thích nếu nơi khác gọi hàm số ít
function extractImageUrlFromNotes(notesText = '') {
  const list = extractImageUrlsFromNotes(notesText);
  return list[0] || '';
}

function stripImageUrlFromNotes(notesText = '') {
  const raw = String(notesText || '').trim();
  const urls = extractImageUrlsFromNotes(raw);
  if (!urls.length) return raw;

  let cleaned = raw;
  for (const url of urls) {
    const idx = cleaned.lastIndexOf(url);
    if (idx !== -1) {
      cleaned = cleaned.slice(0, idx) + cleaned.slice(idx + url.length);
    }
  }

  return cleaned
    .replace(/\s{2,}/g, ' ')
    .replace(/[\s,;|\-]+$/g, '')
    .trim();
}
function bindNotesHeroAndMap({
  notesEl,
  clearBtn,
  activityEl,
  sourceEl = null,
  banner,
  normalHeader,
  heroTitleSlot,
  normalTitleSlot,
  titleWrapper,
  titleInput,
  headerIcon,
  mapBox,
  mapLabel,
  mapLink,
  mapFrame,
}) {
  let images = [];
  let slideIdx = 0;
  let autoTimer = null;
  let isPaused = false;

  const stopAutoSlide = () => {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
  };

  const startAutoSlide = () => {
    stopAutoSlide();
    if (isPaused || images.length <= 1 || !banner || banner.style.display === 'none') return;
    autoTimer = setInterval(() => {
      slideIdx += 1;
      renderSlide();
    }, 3000);
  };

  const restartAutoSlide = () => {
    startAutoSlide();
  };

  // Tạo 2 lớp slide nằm ngang để tạo hiệu ứng trượt sang phải
  let slideWrap = banner?.querySelector('.ticket-hero-slide-layer');
  let paneA = null;
  let paneB = null;
  if (banner && !slideWrap) {
    slideWrap = document.createElement('div');
    slideWrap.className = 'ticket-hero-slide-layer';
    paneA = document.createElement('div');
    paneA.className = 'ticket-hero-slide-pane';
    paneB = document.createElement('div');
    paneB.className = 'ticket-hero-slide-pane';
    slideWrap.appendChild(paneA);
    slideWrap.appendChild(paneB);
    banner.insertBefore(slideWrap, banner.firstChild);
  } else if (slideWrap) {
    [paneA, paneB] = slideWrap.querySelectorAll('.ticket-hero-slide-pane');
  }

  let activePane = paneA;
  let hasRenderedOnce = false;

  let prevBtn = banner?.querySelector('.ticket-hero-nav.prev');
  let nextBtn = banner?.querySelector('.ticket-hero-nav.next');
  let counterEl = banner?.querySelector('.ticket-hero-counter');
  let dotsEl = banner?.querySelector('.ticket-hero-dots');

  if (banner && !prevBtn) {
    prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'ticket-hero-nav prev';
    prevBtn.setAttribute('aria-label', 'Previous image');
    prevBtn.innerHTML = '‹';
    banner.appendChild(prevBtn);
  }
  if (banner && !nextBtn) {
    nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'ticket-hero-nav next';
    nextBtn.setAttribute('aria-label', 'Next image');
    nextBtn.innerHTML = '›';
    banner.appendChild(nextBtn);
  }
  if (banner && !counterEl) {
    counterEl = document.createElement('div');
    counterEl.className = 'ticket-hero-counter';
    banner.appendChild(counterEl);
  }
  if (banner && !dotsEl) {
    dotsEl = document.createElement('div');
    dotsEl.className = 'ticket-hero-dots';
    banner.appendChild(dotsEl);
  }

  const renderSlide = ({ animateRight = true } = {}) => {
    if (!images.length) return;
    slideIdx = ((slideIdx % images.length) + images.length) % images.length;
    const curUrl = images[slideIdx];
    const cssUrl = `url("${curUrl.replace(/"/g, '%22')}")`;

    const multi = images.length > 1;
    if (prevBtn) prevBtn.style.display = multi ? 'inline-flex' : 'none';
    if (nextBtn) nextBtn.style.display = multi ? 'inline-flex' : 'none';
    if (counterEl) {
      counterEl.style.display = multi ? 'block' : 'none';
      counterEl.textContent = `${slideIdx + 1} / ${images.length}`;
    }
    if (dotsEl) {
      dotsEl.style.display = multi ? 'flex' : 'none';
      if (multi) {
        dotsEl.innerHTML = images
          .map((_, i) => `<button type="button" class="ticket-hero-dot ${i === slideIdx ? 'active' : ''}" data-slide="${i}" aria-label="Slide ${i + 1}"></button>`)
          .join('');
        dotsEl.querySelectorAll('.ticket-hero-dot').forEach(dot => {
          dot.onclick = e => {
            e.preventDefault();
            e.stopPropagation();
            slideIdx = Number(dot.dataset.slide) || 0;
            renderSlide({ animateRight: true });
            restartAutoSlide();
          };
        });
      } else {
        dotsEl.innerHTML = '';
      }
    }

    if (!paneA || !paneB) return;

    // Lần đầu hiện ảnh hoặc chỉ có 1 ảnh thì đặt thẳng vào vị trí trung tâm, không trượt
    if (!hasRenderedOnce || !multi || !animateRight) {
      hasRenderedOnce = true;
      activePane = paneA;
      paneA.style.transition = 'none';
      paneA.style.backgroundImage = cssUrl;
      paneA.style.transform = 'translateX(0%)';
      paneA.style.zIndex = '2';

      paneB.style.transition = 'none';
      paneB.style.backgroundImage = '';
      paneB.style.transform = 'translateX(-100%)';
      paneB.style.zIndex = '1';
      return;
    }

    const incomingPane = activePane === paneA ? paneB : paneA;
    const outgoingPane = activePane;

    // Đặt ảnh mới ở bên trái (-100%) không transition
    incomingPane.style.transition = 'none';
    incomingPane.style.backgroundImage = cssUrl;
    incomingPane.style.transform = 'translateX(-100%)';
    incomingPane.style.zIndex = '2';

    outgoingPane.style.transition = 'none';
    outgoingPane.style.zIndex = '1';

    void incomingPane.offsetWidth;
const ease = 'transform .8s cubic-bezier(.22, 1, .36, 1)';
incomingPane.style.transition = ease;
outgoingPane.style.transition = ease;
incomingPane.style.transform = 'translateX(0%)';
outgoingPane.style.transform = 'translateX(100%)';

    activePane = incomingPane;
  };

  if (prevBtn) {
    prevBtn.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      slideIdx -= 1;
      renderSlide();
      restartAutoSlide();
    };
  }
  if (nextBtn) {
    nextBtn.onclick = e => {
      e.preventDefault();
      e.stopPropagation();
      slideIdx += 1;
      renderSlide();
      restartAutoSlide();
    };
  }

  banner?.addEventListener('mouseenter', () => {
    isPaused = true;
    stopAutoSlide();
  });
  banner?.addEventListener('mouseleave', () => {
    isPaused = false;
    startAutoSlide();
  });

  const syncHero = ({ resetIndex = false } = {}) => {
    const nextImages = extractImageUrlsFromNotes(notesEl?.value || '');
    const sameList =
      nextImages.length === images.length &&
      nextImages.every((u, i) => u === images[i]);

    images = nextImages;
    if (resetIndex || !sameList) {
      slideIdx = 0;
    }

    const hasImg = images.length > 0;

    if (hasImg) {
      if (banner) banner.style.display = 'block';
      if (normalHeader) normalHeader.style.display = 'none';
      if (heroTitleSlot && titleWrapper && !heroTitleSlot.contains(titleWrapper)) {
        heroTitleSlot.appendChild(titleWrapper);
      }
      if (titleInput) {
        titleInput.style.background = 'rgba(15,23,42,.45)';
        titleInput.style.borderBottom = '1px solid rgba(255,255,255,.28)';
        titleInput.style.borderRadius = '8px';
        titleInput.style.padding = '6px 32px 6px 10px';
      }
      if (headerIcon) {
        headerIcon.style.background = 'rgba(15,23,42,.65)';
        headerIcon.style.borderRadius = '10px';
        headerIcon.style.padding = '5px';
      }
      renderSlide();
      startAutoSlide();
    } else {
      stopAutoSlide();
      hasRenderedOnce = false;
      if (banner) banner.style.display = 'none';
      if (paneA) {
        paneA.style.transition = 'none';
        paneA.style.backgroundImage = '';
        paneA.style.transform = 'translateX(-100%)';
      }
      if (paneB) {
        paneB.style.transition = 'none';
        paneB.style.backgroundImage = '';
        paneB.style.transform = 'translateX(-100%)';
      }
      if (normalHeader) normalHeader.style.display = 'flex';
      if (normalTitleSlot && titleWrapper && !normalTitleSlot.contains(titleWrapper)) {
        normalTitleSlot.appendChild(titleWrapper);
      }
      if (titleInput) {
        titleInput.style.background = 'transparent';
        titleInput.style.borderBottom = '1px solid rgba(255,255,255,.15)';
        titleInput.style.borderRadius = '0';
        titleInput.style.padding = '6px 32px 6px 4px';
      }
      if (headerIcon) {
        headerIcon.style.background = 'transparent';
        headerIcon.style.borderRadius = '0';
        headerIcon.style.padding = '0';
      }
    }
  };

  const syncMap = () => {
    if (!mapBox) return;
    const cleanNotes = stripImageUrlFromNotes(notesEl?.value || '');
    const q = typeof extractAddressQuery === 'function'
      ? extractAddressQuery(cleanNotes, activityEl?.value || '', sourceEl)
      : '';

    if (!q) {
      mapBox.style.display = 'none';
      if (mapFrame) mapFrame.src = '';
      return;
    }

    const encoded = encodeURIComponent(q);
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encoded}`;
    if (mapLabel) {
      mapLabel.innerHTML = `<i class="bi bi-geo-alt-fill" style="color:#00bfa5;margin-right:5px;"></i>${q}`;
    }
    if (mapLink) {
      mapLink.href = mapsUrl;
      mapLink.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        try {
          window.open(mapsUrl, '_blank', 'noopener,noreferrer');
        } catch {}
      };
    }
    if (mapFrame) {
      mapFrame.src = `https://maps.google.com/maps?q=${encoded}&output=embed`;
    }
    mapBox.style.display = 'block';
  };

  const onChange = () => {
    syncHero({ resetIndex: false });
    syncMap();
  };

  notesEl?.addEventListener('input', onChange);
  notesEl?.addEventListener('change', onChange);
  notesEl?.addEventListener('paste', () => setTimeout(onChange, 0));
  activityEl?.addEventListener('input', syncMap);
  clearBtn?.addEventListener('click', () => setTimeout(onChange, 0));

  syncHero({ resetIndex: true });
  syncMap();
}

    async function addActivity(item, tripId, opts = {}) {
  const { scrollToTop = true } = opts;
  if (!await postTravel({
    action: 'add-travel',
    activity: item.activity || '',
    category: item.category || '',
    code: item.code || '',
    date: toSheetDate(item.date),
    expense: item.expense || 0,
    notes: item.notes || '',
    review: item.review || ''
  })) return false;
  if (typeof triggerPaperFirework === 'function') triggerPaperFirework(null);
  await loadTravelData();
  if (tripId && typeof openTrip === 'function') openTrip(tripId, { scrollToTop });
  return true;
}

    function postTravel(payload){
      return new Promise(resolve=>{
        if(!APPS_SCRIPT_URL)return resolve(false);
        const cb='travelCb_'+Date.now()+'_'+Math.floor(Math.random()*1e6),sc=document.createElement('script');
        const clean=()=>{clearTimeout(tm);delete window[cb];sc.remove();},tm=setTimeout(()=>{clean();resolve(false);},15000);
        window[cb]=res=>{clean();res?.status==='error'?(showTravelError(res.message),resolve(false)):resolve(res);};
        sc.src=APPS_SCRIPT_URL+'?'+new URLSearchParams({callback:cb,payload:JSON.stringify(payload),token:window.sheetToken?window.sheetToken():""});
        sc.onerror=()=>{clean();resolve(false);};
        triggerPaperFirework(null);document.body.appendChild(sc);
      });
    }


    async function deleteActivity(itemId,tripId){
      const tgt=trips.flatMap(t=>t.activities).find(a=>a.id===itemId);if(!tgt)return false;
      if(tgt.rowIndex&&!await postTravel({action:'delete-travel',rowIndex:tgt.rowIndex}))return false;
      const ov=$id('editItemModalOverlay');if(ov)ov.style.display='none';
      await loadTravelData();triggerPaperFirework(null);if(tripId&&typeof openTrip==='function')openTrip(tripId);return true;
    }
    window.addActivity=addActivity;window.deleteActivity=deleteActivity;

    function placeDtPopup(wrap,pop){
      if(!wrap||!pop)return;
      if(pop.parentElement!==document.body)document.body.appendChild(pop);
      pop.__dtWrapper=wrap;pop.style.zIndex='2147483650';pop.style.visibility='hidden';pop.style.display='block';
      const r=wrap.getBoundingClientRect(),ph=pop.offsetHeight,pw=pop.offsetWidth,gap=6;
      let top=r.bottom+gap;if(top+ph>window.innerHeight-8)top=Math.max(8,r.top-gap-ph);
      pop.style.top=top+'px';pop.style.left=Math.max(8,Math.min(r.left,window.innerWidth-pw-8))+'px';pop.style.visibility='';
    }
 
    document.getElementById('addTravelBtn').addEventListener('click', () => {
      openAddModal();
    });

    // Đưa ra global để file render (renderTrip / act-card click) gọi được
    window.openEditModal = openEditModal;
    window.deleteActivity = deleteActivity;
    if (typeof openAddModal === 'function') window.openAddModal = openAddModal;

    // Touch events only
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onCancel);
    document.addEventListener("DOMContentLoaded", function() {var yearBtn = document.querySelector('.segment-btn[data-range="Year"]') || document.querySelector('.segment-btn:nth-child(2)');updateView('Year', yearBtn);});
    window.flipTransferDirection=function(){if(!window.swapState)return;const tempAccount=window.swapState.fromAccount,tempIcon=window.swapState.fromIcon,tempBalance=window.swapState.fromBalance;window.swapState.fromAccount=window.swapState.toAccount,window.swapState.fromIcon=window.swapState.toIcon,window.swapState.fromBalance=window.swapState.toBalance||0,window.swapState.toAccount=tempAccount,window.swapState.toIcon=tempIcon,window.swapState.toBalance=tempBalance;const cleanFromStr=(window.swapState.fromAccount.toUpperCase().startsWith("SAVING")?"SAVING":window.swapState.fromAccount).replace(/[︾▼]/g,"").trim(),cleanToStr=(window.swapState.toAccount.toUpperCase().startsWith("SAVING")?"SAVING":window.swapState.toAccount).replace(/[︾▼]/g,"").trim(),fromBalText=` (₫${Math.round(window.swapState.fromBalance).toLocaleString("vi-VN")})`,toBalText=window.swapState.toBalance?` (₫${Math.round(window.swapState.toBalance).toLocaleString("vi-VN")})`:"";document.getElementById("fromAccountLabel").textContent=`${cleanFromStr}${fromBalText}`,document.getElementById("transferFromIcon").src=window.swapState.fromIcon,document.getElementById("toAccountLabel").textContent=`${cleanToStr}${toBalText}`,document.getElementById("transferToIcon").src=window.swapState.toIcon,"function"==typeof window.reloadDropdownMenus&&window.reloadDropdownMenus()};
    window.openTransferAccountPicker=function(side,event){event.stopPropagation();const existingPicker=document.getElementById("transferAccountPickerMenu");if(existingPicker&&existingPicker.remove(),"undefined"==typeof accountsData||!Array.isArray(accountsData))return;const usableAccounts=accountsData.filter(acc=>"Salary"!==acc.account&&"SOCIAL"!==acc.account),menu=document.createElement("div");menu.id="transferAccountPickerMenu",menu.style.cssText="\n        position: absolute;\n        top: calc(100% + 6px);\n        right: 0;\n        background: rgb(var(--k-30-34-43));\n        border: 1px solid rgb(var(--k-45-49-60));\n        border-radius: 12px;\n        min-width: 220px;\n        max-height: 200px;\n        overflow-y: auto;\n        z-index: 9999;\n        box-shadow: 0 8px 24px rgba(0,0,0,0.5);\n        padding: 4px;\n    ",usableAccounts.forEach(acc=>{if("from"===side&&acc.account===window.swapState.toAccount)return;if("to"===side&&acc.account===window.swapState.fromAccount)return;const balanceFormatted="₫"+Math.round(acc.amount).toLocaleString("vi-VN"),iconUrl=acc.icon||A("fallback-icon"),item=document.createElement("div");item.style.cssText="\n            display: flex;\n            align-items: center;\n            gap: 10px;\n            padding: 10px 12px;\n            color: rgb(var(--k-203-213-225));\n            font-size: 13px;\n            cursor: pointer;\n            border-radius: 8px;\n            transition: background 0.15s;\n        ",item.innerHTML=`\n          <img src="${iconUrl}" style="width: 18px; height: 18px; border-radius: 4px; object-fit: cover;">\n          <span style="flex-grow:1; text-align:left;">${acc.account.toUpperCase().startsWith("SAVING")?"SAVING":acc.account}</span>\n          <span style="color: #6c757d; font-size:11px;">${balanceFormatted}</span>\n        `,item.onmouseenter=()=>item.style.background="#2d313c",item.onmouseleave=()=>item.style.background="transparent",item.onclick=e=>{e.stopPropagation(),window.selectTransferAccount(side,acc.account,Math.round(acc.amount)),menu.remove()},menu.appendChild(item)});event.currentTarget.appendChild(menu);const closePicker=()=>{menu.remove(),document.removeEventListener("click",closePicker)};document.addEventListener("click",closePicker)};
    window.selectTransferAccount=function(side,accountName,accountBalance){if(!window.swapState)return;if("from"===side){window.swapState.fromAccount=accountName,window.swapState.fromBalance=accountBalance;const balanceDisplay=document.getElementById("fromAccountBalance");balanceDisplay&&(balanceDisplay.textContent=accountBalance.toLocaleString("en-US"));const fromLabel=document.getElementById("fromAccountLabel");fromLabel&&(fromLabel.textContent=accountName)}else{window.swapState.toAccount=accountName;const toLabel=document.getElementById("toAccountLabel");toLabel&&(toLabel.textContent=accountName)}const amountInput=document.getElementById("transactionAmount");amountInput&&"function"==typeof window.handleAmountInput&&window.handleAmountInput(amountInput)};
    window.handleTransferAmountInput=function(inputElement){let valueStr=inputElement.value.replace(/[^0-9]/g,""),numericVal=parseInt(valueStr,10)||0;inputElement.value=0===numericVal?"":numericVal.toLocaleString("vi-VN");const clearBtn=document.getElementById("clearAmountBtn");clearBtn&&(clearBtn.style.display=numericVal>0?"block":"none"),"function"==typeof window.generateDynamicChips&&window.generateDynamicChips(numericVal>0?numericVal:"")};
    window.initTransferDropdownListeners=function(){document.addEventListener("click",function(){const fromMenu=document.getElementById("transferFromOptions"),toMenu=document.getElementById("transferToOptions");fromMenu&&(fromMenu.style.display="none"),toMenu&&(toMenu.style.display="none")},{once:!1}),document.querySelectorAll("#transferFromOptions .custom-option-item").forEach(item=>{item.onclick=function(e){e.stopPropagation();const accIdx=this.getAttribute("data-index"),match=accIdx!==null&&accIdx!==""?accountsData[parseInt(accIdx,10)]:accountsData.find(a=>a.account===this.getAttribute("data-value"));if(match){window.swapState.fromAccount=match.account,window.swapState.fromIcon=match.icon||A("fallback-icon"),window.swapState.fromBalance=Math.round(match.amount);const formattedBalance=window.swapState.fromBalance.toLocaleString("en-US"),labelEl=document.getElementById("fromAccountLabel"),iconEl=document.getElementById("transferFromIcon"),balEl=document.getElementById("fromAccountBalance");labelEl&&(labelEl.textContent=`${match.account.toUpperCase().startsWith("SAVING")?"SAVING":match.account} ($${formattedBalance})`),iconEl&&(iconEl.src=window.swapState.fromIcon),balEl&&(balEl.textContent=formattedBalance)}const fromMenu=document.getElementById("transferFromOptions");fromMenu&&(fromMenu.style.display="none");const currentInput=document.getElementById("transactionAmount");currentInput&&"function"==typeof window.handleTransferAmountInput&&window.handleTransferAmountInput(currentInput)}}),document.querySelectorAll("#transferToOptions .custom-option-item").forEach(item=>{item.onclick=function(e){e.stopPropagation();const accIdx=this.getAttribute("data-index"),match=accIdx!==null&&accIdx!==""?accountsData[parseInt(accIdx,10)]:accountsData.find(a=>a.account===this.getAttribute("data-value"));if(match){window.swapState.toAccount=match.account,window.swapState.toIcon=match.icon||A("fallback-icon"),window.swapState.toBalance=Math.round(match.amount);const targetToBalance=Math.round(match.amount).toLocaleString("en-US"),toLabelEl=document.getElementById("toAccountLabel"),toIconEl=document.getElementById("transferToIcon");toLabelEl&&(toLabelEl.textContent=`${match.account.toUpperCase().startsWith("SAVING")?"SAVING":match.account} ($${targetToBalance})`),toIconEl&&(toIconEl.src=window.swapState.toIcon)}const toMenu=document.getElementById("transferToOptions");toMenu&&(toMenu.style.display="none")}})};
    window.toggleTransferDropdown=function(side,event){event.stopPropagation();const fromMenu=document.getElementById("transferFromOptions"),toMenu=document.getElementById("transferToOptions");fromMenu&&toMenu&&("from"===side?(toMenu.style.display="none",fromMenu.style.display="block"===fromMenu.style.display?"none":"block"):(fromMenu.style.display="none",toMenu.style.display="block"===toMenu.style.display?"none":"block"))};
    window.applyMaxBalance=function(){if(!window.swapState||void 0===window.swapState.fromBalance)return;const amountInput=document.getElementById("transactionAmount");if(!amountInput)return;const maxAmt=window.swapState.fromBalance;amountInput.value=maxAmt<=0?"":maxAmt.toLocaleString("vi-VN"),"function"==typeof window.handleTransferAmountInput?window.handleTransferAmountInput(amountInput):"function"==typeof window.handleAmountInput&&window.handleAmountInput(amountInput)},window.innerWidth<401||document.addEventListener("readystatechange",()=>{const historyBtn=document.getElementById("btn-square-history");historyBtn&&historyBtn.classList.add("is-active")});
    window.toggleFilterDropdown=function(event){event.stopPropagation();const optionsPanel=document.getElementById("transactionFilterOptions"),arrowIcon=document.getElementById("filterDropdownArrow");if(!optionsPanel)return;const isCurrentlyOpen="block"===optionsPanel.style.display;if(window.closeAllFilterDropdowns(),!isCurrentlyOpen){optionsPanel.style.display="block",arrowIcon&&(arrowIcon.style.transform="rotate(180deg)");const optItems=optionsPanel.getElementsByClassName("filter-opt-item");for(let item of optItems)item.style.setProperty("display","flex","important")}};
    window.selectTransactionFilter=function(filterVal,displayLabel,iconUrlOrName){const labelElement=document.getElementById("currentFilterLabel");if(labelElement){const visualIconHtml=iconUrlOrName&&(iconUrlOrName.includes("/")||iconUrlOrName.includes("."))?`<img src="${iconUrlOrName}" style="width: 15px; height: 15px; object-fit: contain; border-radius: 2px;" alt="">`:`<span class="material-icons-round" style="font-size: 15px;">${iconUrlOrName||"filter_list"}</span>`;labelElement.innerHTML=`${visualIconHtml} ${displayLabel}`}const container=document.getElementById("historyListContainer");if(!container)return;const rows=container.querySelectorAll("#historyListContainer > .sub-swipe-container"),query=filterVal.toLowerCase();for(let row of rows){const typeAttr=(row.getAttribute("data-tx-type")||"").toLowerCase(),amtSpan=row.querySelector(".ca-history-amt"),isNegativeRow=!!amtSpan&&-1!==amtSpan.innerText.indexOf("-");let isMatch=!1;isMatch="all"===query||("deposit"===query?!isNegativeRow&&-1!==typeAttr.indexOf("deposit"):"withdrawal"===query||"expense"===query?isNegativeRow&&(-1!==typeAttr.indexOf("withdrawal")||-1!==typeAttr.indexOf("expense")||typeAttr===query):-1!==typeAttr.indexOf(query)),row.style.setProperty("display",isMatch?"block":"none","important")}const headers=container.getElementsByClassName("tx-group-hdr");for(let hdr of headers){let next=hdr.nextElementSibling,hasVisibleRows=!1;for(;next&&!next.classList.contains("tx-group-hdr");){if(next.classList.contains("sub-swipe-container")&&"none"!==next.style.display){hasVisibleRows=!0;break}next=next.nextElementSibling}hdr.style.display=hasVisibleRows?"block":"none"}window.closeAllFilterDropdowns()};
    window.closeAllFilterDropdowns=function(){const optionsPanel=document.getElementById("transactionFilterOptions"),arrowIcon=document.getElementById("filterDropdownArrow");optionsPanel&&(optionsPanel.style.display="none"),arrowIcon&&(arrowIcon.style.transform="rotate(0deg)")};
    window.handleRefreshCards=function(event){event&&event.stopPropagation();const refreshBtn=document.getElementById("refreshCardsBtn");refreshBtn&&(refreshBtn.style.transition="transform 0.5s cubic-bezier(0.4, 0, 0.2, 1)",refreshBtn.style.transform="rotate(360deg)",setTimeout(()=>{refreshBtn.style.transform="rotate(0deg)"},500)),"function"==typeof renderCards?renderCards():"function"==typeof window.renderCards&&window.renderCards(),"function"==typeof caLoadAccounts&&caLoadAccounts(),"function"==typeof loadTransactionHistory&&loadTransactionHistory()};
    window.addEventListener('resize', () => {fetchOrderSheetCSV();});
    document.getElementById("vnindex-reload-btn").addEventListener("click", function() {fetchVnIndexData(true);});
    window.addEventListener("resize", function() {if (typeof buildColHdr === "function") buildColHdr(); if (typeof applyLayout === "function") applyLayout();});
    window.addEventListener("DOMContentLoaded",async()=>{const loader=document.getElementById("loader-overlay");if(loader)loader.style.backgroundColor="#000000";const minDisplay=new Promise(resolve=>setTimeout(resolve,1e3));try{await Promise.all([loadBalanceHistoryTC(),loadRecent(),loadTransactionHistory(),fetchOrderSheetCSV(),initFinancialBreakdown(),loadData(),loadTravelData()])}catch(error){console.error("",error)}finally{await minDisplay,loader&&loader.classList.add("fade-out")}});
    
    function toggleThemeMenu(e) {
      e.stopPropagation();
      document.getElementById('theme-menu').classList.toggle('open');
    }
    document.addEventListener('click', () => {
      document.getElementById('theme-menu')?.classList.remove('open');
    });

    function setTheme(mode) {
      document.documentElement.classList.toggle('light-mode', mode === 'light');
      localStorage.setItem('theme', mode);
      updateThemeMenuActive(mode);
      document.getElementById('theme-menu').classList.remove('open');
    }

    function updateThemeMenuActive(mode) {
      document.querySelectorAll('.theme-menu-item').forEach(el => {
        el.classList.toggle('active', el.textContent.trim().toLowerCase() === mode);
      });
    }

    // Restore saved theme on load
    (function() {
      const saved = localStorage.getItem('theme') || 'dark';
      if (saved === 'light') document.documentElement.classList.add('light-mode');
      updateThemeMenuActive(saved);
    })();
    document.getElementById('watchlist-modal').addEventListener('click', function(event) {if (event.target === this) {closeWatchlistModal();}});
    document.addEventListener("DOMContentLoaded", function(){ if (typeof fetchForexNavBalance === "function") fetchForexNavBalance(); });
    window.addEventListener("DOMContentLoaded", () => {
        const ringsWrap = document.getElementById("rings-wrap");
        if (!ringsWrap) return;
        const bgData = [
            {url: A("bg-expense-rings-01"),position: "60% 60%"},//coffee
            {url: A("bg-expense-rings-02"),position: "65% 65%"},//green guy
            {url: A("bg-expense-rings-03"),position: "65% 45%"},//table cafe
            {url: A("bg-expense-rings-04"),position: "65% 50%"},//bread
            {url: A("bg-expense-rings-05"),position: "65% 55%"},//bar
            {url: A("bg-expense-rings-06"),position: "65% 50%"},//street
            {url: A("bg-expense-rings-07"),position: "65% 50%"},//supermarket
            {url: A("bg-expense-rings-08"),position: "65% 70%"}//japanese restaurant
        ];
        ringsWrap.style.transition = "background-image 1s ease-in-out, background-position 1s ease-in-out";
        ringsWrap.style.backgroundSize = "cover";

        const changeBackground = () => {
            const randomItem = bgData[Math.floor(Math.random() * bgData.length)];
            ringsWrap.style.backgroundImage = `linear-gradient(135deg, rgba(15,23,42,.45) 0, rgba(15,23,42,.4) 100%), url(${randomItem.url})`;
            ringsWrap.style.backgroundPosition = randomItem.position;
        };
        changeBackground();
        setInterval(changeBackground, 5000);
    });

    window.addEventListener("DOMContentLoaded", () => {
        const ringsWrap = document.getElementById("hero-bg-wrap");
        if (!ringsWrap) return;
        const bgData = [
            {url: A("bg-overview-hero-01"),position: "60% 65%"},
            {url: A("bg-overview-hero-02"),position: "65% 65%"},
            {url: A("bg-overview-hero-03"),position: "65% 65%"},
            {url: A("bg-overview-hero-04"),position: "65% 50%"},
            {url: A("bg-overview-hero-05"),position: "65% 50%"},
            {url: A("bg-overview-hero-06"),position: "65% 55%"},//guy wwith birds
            {url: A("bg-overview-hero-07"),position: "65% 50%"},
            {url: A("bg-overview-hero-08"),position: "65% 70%"}
        ];
        ringsWrap.style.transition = "background-image 1s ease-in-out, background-position 1s ease-in-out";
        ringsWrap.style.backgroundSize = "cover";

        const changeBackground = () => {
            const randomItem = bgData[Math.floor(Math.random() * bgData.length)];
            ringsWrap.style.backgroundImage = `linear-gradient(135deg, rgba(15,23,42,.45) 0, rgba(15,23,42,.4) 100%), url(${randomItem.url})`;
            ringsWrap.style.backgroundPosition = randomItem.position;
        };
        changeBackground();
        setInterval(changeBackground, 5000);
    });

    window.addEventListener("DOMContentLoaded", () => {
        const ringsWrap = document.getElementById("wallet-pocket");
        if (!ringsWrap) return;
        const bgData = [
            {url: A("bg-overview-wallet-01"),position: "60% 45%"},
            {url: A("bg-overview-wallet-01"),position: "65% 50%"},//d flower
            {url: A("bg-overview-wallet-02"),position: "65% 50%"},//green cross
            {url: A("bg-overview-wallet-03"),position: "65% 40%"},//flower
            {url: A("bg-overview-wallet-04"),position: "65% 60%"},//vans
            {url: A("bg-overview-wallet-05"),position: "65% 50%"},//bh
            {url: A("bg-overview-wallet-06"),position: "65% 70%"}//LV
        ];
        ringsWrap.style.transition = "opacity 1s ease-in-out, background-image 1s ease-in-out, background-position 1s ease-in-out";
        ringsWrap.style.backgroundSize = "cover";

        const changeBackground = () => {
            const randomItem = bgData[Math.floor(Math.random() * bgData.length)];
            ringsWrap.style.backgroundImage = `linear-gradient(135deg, rgba(15,23,42,.75) 0, rgba(15,23,42,.4) 100%), url(${randomItem.url})`;
            ringsWrap.style.backgroundPosition = randomItem.position;
        };
        changeBackground();
        setInterval(changeBackground, 10000);
    });

    window.addEventListener("DOMContentLoaded", () => {
        const ringsWrap = document.getElementById("metric-card-nav-card");
        if (!ringsWrap) return;
        const bgData = [
            {url: A("bg-portfolio-nav-01"),position: "60% 45%"},//sun rise
            {url: A("bg-portfolio-nav-02"),position: "65% 50%"},//red green
            {url: A("bg-portfolio-nav-03"),position: "65% 50%"},//purple
            {url: A("bg-portfolio-nav-04"),position: "65% 40%"},//desk
            {url: A("bg-portfolio-nav-05"),position: "65% 60%"},//the man
            {url: A("bg-portfolio-nav-06"),position: "65% 50%"},//sunset
            {url: A("bg-portfolio-nav-07"),position: "65% 70%"}//the hand
        ];
        ringsWrap.style.transition = "opacity 1s ease-in-out, background-image 1s ease-in-out, background-position 1s ease-in-out";
        ringsWrap.style.backgroundSize = "cover";

        const changeBackground = () => {
            const randomItem = bgData[Math.floor(Math.random() * bgData.length)];
            ringsWrap.style.backgroundImage = `linear-gradient(135deg, rgba(15,23,42,.75) 0, rgba(15,23,42,.4) 100%), url(${randomItem.url})`;
            ringsWrap.style.backgroundPosition = randomItem.position;
        };
        changeBackground();
        setInterval(changeBackground, 10000);
    });



    (function () {
    const HOLIDAY_CSV_BASE = "sheet://csv?output=csv&gid=236507518&t=";

    const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
    const M_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const M_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const PALETTE = [{ bg: "#e86f52", fg: "#141414" }, { bg: "#d9d4c7", fg: "#141414" }, { bg: "#2e78a6", fg: "#f8fafc" }, { bg: "#2f855a", fg: "#f8fafc" }, { bg: "#d9a441", fg: "#141414" }, { bg: "#c85a7c", fg: "#f8fafc" }];

    const ICON_MAP = {
        vietnam: A("event-vietnam"),
        usa: A("event-usa"),
        birthday: A("event-birthday"),
        holiday: A("event-holiday"),
        publicholiday: A("event-publicholiday"),
        pto: A("event-pto"),
        event: A("event-event"),
        economic: A("event-economic")
    };

    const TYPE_ICON_MAP = { dividend: ICON_MAP.economic, interest: ICON_MAP.economic, maturity: ICON_MAP.economic, pto: ICON_MAP.pto, birthday: ICON_MAP.birthday, economic: ICON_MAP.economic, event: ICON_MAP.event, holiday: ICON_MAP.holiday, "public holiday": ICON_MAP.publicholiday };

    const TODAY_JP_GRADIENTS = {
        economic: {
            bg: "linear-gradient(135deg, rgba(251, 113, 133, .52) 0%, rgba(225, 29, 72, .26) 100%)",
            border: "rgba(253, 164, 175, .72)",
            color: "#fff1f2"
        },
        holiday: {
            bg: "linear-gradient(135deg, rgba(45, 212, 191, .52) 0%, rgba(13, 148, 136, .26) 100%)",
            border: "rgba(153, 246, 228, .72)",
            color: "#f0fdfa"
        },
        event: {
            bg: "linear-gradient(135deg, rgba(253, 224, 71, .50) 0%, rgba(217, 119, 6, .26) 100%)",
            border: "rgba(254, 240, 138, .75)",
            color: "#fefce8"
        }
    };

    const DEFAULT_TODAY_JP_GRADIENT = {
        bg: "linear-gradient(135deg, rgba(255, 255, 255, .14) 0%, rgba(255, 255, 255, .04) 100%)",
        border: "",
        color: ""
    };

    const now = new Date();
    const NOW_Y = now.getFullYear(), NOW_M = now.getMonth(), NOW_D = now.getDate(), NOW_ABS = NOW_Y * 12 + NOW_M;
    let holidayEffectCol = 8, rawHolidayRows = [], holidaysByDate = {}, holidaysLoaded = false, availableYears = [NOW_Y], currentAbsMonth = NOW_ABS, loadedAbsMonths = [], modalEl = null, crudModalEl = null, userHoveredDetail = false;

    const INT = Math.floor;
    const pad2 = n => String(n).padStart(2, "0");
    const splitM = a => ({ y: INT(a / 12), m: ((a % 12) + 12) % 12 });
    const fmtMY = a => { const { y, m } = splitM(a); return `${M_SHORT[m]} ${y}`; };
    const fmtFullMY = a => { const { y, m } = splitM(a); return `${M_FULL[m]} ${y}`; };
    const dKey = (y, m, d) => `${y}-${m + 1}-${d}`;
    const fmtDMY = (y, m, d) => `${pad2(d)}/${pad2(m + 1)}/${y}`;
    const fmtMMMDDYYYY = (y, m, d) => `${M_SHORT[m]} ${pad2(d)}, ${y}`;
    const escAttr = s => String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const allMonths = () => { const s = availableYears[0] ?? NOW_Y, e = availableYears.at(-1) ?? s, out = []; for (let y = s; y <= e; y++) for (let m = 0; m < 12; m++) out.push(y * 12 + m); return out; };
    const getTop = (el, c) => el.getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop;
    const fireWork = () => typeof triggerPaperFirework === "function" && triggerPaperFirework(null);
    const isTodayDate = (y, m, d) => y === NOW_Y && m === NOW_M && d === NOW_D;
    const isVnLoc = loc => /^(vietnam|vn)$/i.test(String(loc || "").trim()) || String(loc || "").toLowerCase().includes("việt nam");
    const isUsLoc = loc => /^(usa|us)$/i.test(String(loc || "").trim()) || String(loc || "").toLowerCase().includes("united states");

    function resolveTodayJpGradient(typeRaw) {
        const t = String(typeRaw || "").trim().toLowerCase();
        if (TODAY_JP_GRADIENTS[t]) return TODAY_JP_GRADIENTS[t];
        if (t === "public holiday") return TODAY_JP_GRADIENTS.holiday;
        if (t === "pto" || t === "birthday") return TODAY_JP_GRADIENTS.event;
        return null;
    }

    function syncTodayJpStyle() {
        const el = document.getElementById("today-jp");
        if (!el) return;
        const todayList = holidaysByDate[dKey(NOW_Y, NOW_M, NOW_D)] || [];
        window.HolidayFX && window.HolidayFX.set(todayList);
        let matched = null;
        for (const it of todayList) {
            matched = resolveTodayJpGradient(it?.type);
            if (matched) break;
        }
        const theme = matched || DEFAULT_TODAY_JP_GRADIENT;
        if (theme.bg) el.style.setProperty("background", theme.bg, "important");
        else el.style.removeProperty("background");

        if (theme.border) el.style.setProperty("border-color", theme.border, "important");
        else el.style.removeProperty("border-color");

        if (theme.color) el.style.setProperty("color", theme.color, "important");
        else el.style.removeProperty("color");
    }

    function getLocationIconUrl(loc) {
        if (!String(loc || "").trim()) return "";
        return isVnLoc(loc) ? ICON_MAP.vietnam : isUsLoc(loc) ? ICON_MAP.usa : "";
    }

    function getTypeVisual(type) {
        const t = String(type || "").trim().toLowerCase();
        return { isPto: false, iconUrl: t ? (TYPE_ICON_MAP[t] || ICON_MAP.event) : "" };
    }

    function jdFromDate(dd, mm, yy) {
        const a = INT((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
        let jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
        return jd < 2299161 ? dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083 : jd;
    }

    function newMoonDay(k) {
        const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = Math.PI / 180;
        const pt = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
        const M = (359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3) * dr;
        const Mpr = (306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3) * dr;
        const F = (21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3) * dr;
        const C1 = (0.1734 - 0.000393 * T) * Math.sin(M) + 0.0021 * Math.sin(2 * M);
        const C2 = -0.4068 * Math.sin(Mpr) + 0.0161 * Math.sin(2 * Mpr) - 0.0004 * Math.sin(3 * Mpr) + 0.0104 * Math.sin(2 * F) - 0.0051 * Math.sin(M + Mpr) - 0.0074 * Math.sin(M - Mpr) + 0.0004 * Math.sin(2 * F + M) - 0.0004 * Math.sin(2 * F - M) - 0.0006 * Math.sin(2 * F + Mpr) + 0.001 * Math.sin(2 * F - Mpr) + 0.0005 * Math.sin(M + 2 * Mpr);
        const deltat = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
        return INT(pt + C1 + C2 + deltat + 7 / 24 + 0.5);
    }

    function sunLongitude(jdn) {
        const T = (jdn - 2451545.5 - 7 / 24) / 36525, T2 = T * T, dr = Math.PI / 180;
        const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
        const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
        const DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M) + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
        return ((INT(((L0 + DL) * dr) / (Math.PI / 6)) % 12) + 12) % 12;
    }

    function lunarMonth11(yy) {
        const off = jdFromDate(31, 12, yy) - 2415021;
        let nm = newMoonDay(INT(off / 29.530588853));
        return sunLongitude(nm) >= 9 ? newMoonDay(INT(off / 29.530588853) - 1) : nm;
    }

    function leapMonthOffset(a11) {
        const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
        let last = 0, i = 1, arc = sunLongitude(newMoonDay(k + i));
        do { last = arc; i++; arc = sunLongitude(newMoonDay(k + i)); } while (arc !== last && i < 14);
        return i - 1;
    }

    function getLunarInfo(y, m, d) {
        const dayNum = jdFromDate(d, m + 1, y), k = INT((dayNum - 2415021.076998695) / 29.530588853);
        let monthStart = newMoonDay(k + 1);
        if (monthStart > dayNum) monthStart = newMoonDay(k);
        let a11 = lunarMonth11(y), b11 = a11;
        if (a11 >= monthStart) a11 = lunarMonth11(y - 1);
        else b11 = lunarMonth11(y + 1);
        const lunarDay = dayNum - monthStart + 1, diff = INT((monthStart - a11) / 29);
        let leap = 0, lunarMonth = diff + 11;
        if (b11 - a11 > 365) {
            const leapOff = leapMonthOffset(a11);
            if (diff >= leapOff) { lunarMonth = diff + 10; if (diff === leapOff) leap = 1; }
        }
        if (lunarMonth > 12) lunarMonth -= 12;
        const dmLabel = `${pad2(lunarDay)}/${pad2(lunarMonth)}${leap ? "+" : ""}`;
        return { lunarDay, lunarMonth, leap, isNewMoon: lunarDay === 1, shortLabel: lunarDay === 1 ? `1/${lunarMonth}${leap ? "+" : ""}` : `${lunarDay}`, modalLunarLabel: `🌙 ${dmLabel}` };
    }

    function injectStyles() {
        if (document.getElementById("jp-holiday-popup-style")) return;
        const st = document.createElement("style");
        st.id = "jp-holiday-popup-style";
        st.textContent = `
            #jp-holiday-backdrop { position: fixed; inset: 0; z-index: 9999; display: none; align-items: center; justify-content: center; padding: 16px; background: rgba(6, 10, 18, 0.28); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
            #jp-holiday-backdrop.open { display: flex; }
            .jp-cal-card { width: min(580px, 96vw); max-height: 92vh; background: rgba(243, 239, 230, 0.34); backdrop-filter: blur(18px) saturate(140%); -webkit-backdrop-filter: blur(18px) saturate(140%); color: #161616; border: 1px solid rgba(255, 255, 255, 0.28); border-radius: 24px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35), 4px 4px 0px rgba(22, 22, 22, 0.28); font-family: 'Libre Baskerville'; display: flex; flex-direction: column; overflow: visible; position: relative; }
            .jp-cal-topbar { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: #191919; color: #f3efe6; border-bottom: 1px solid rgba(255, 255, 255, 0.14); border-radius: 13px 13px 0 0; gap: 10px; flex-shrink: 0; position: relative; z-index: 20; }
            .jp-topbar-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
            .jp-month-dd { position: relative; }
            .jp-month-dd-btn { display: inline-flex; align-items: center; gap: 7px; font-family: 'Libre Baskerville'; padding: 6px 11px; border-radius: 10px; border: 1px solid rgba(255, 255, 255, 0.2); background: transparent; color: #f8fafc; font-size: 16px; font-weight: 700; letter-spacing: 0.02em; cursor: pointer; outline: none; transition: all 0.18s ease; }
            .jp-month-dd-btn .bi-calendar3 { color: #c4b5fd; font-size: 13px; }
            .jp-month-dd-btn .bi-chevron-down { font-size: 11px; color: rgba(226, 232, 240, 0.8); transition: transform 0.2s ease; }
            .jp-month-dd.open .jp-month-dd-btn .bi-chevron-down { transform: rotate(180deg); color: #c4b5fd; }
            .jp-topbar-summary { display: inline-flex; align-items: center; gap: 6px; font-family: Lexend, sans-serif; }
            .jp-top-pill { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 999px; background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.14); color: #f8fafc; font-size: 11px; font-weight: 700; line-height: 1; white-space: nowrap; }
            .jp-top-pill img { width: 13px; height: 13px; object-fit: contain; border-radius: 50%; flex-shrink: 0; }
            .jp-top-pto-dot { width: 9px; height: 9px; border-radius: 50%; background: #facc15; border: 1px solid rgba(254, 240, 138, 0.95); box-shadow: 0 0 5px rgba(250, 204, 21, 0.75); display: inline-block; flex-shrink: 0; }
            .jp-month-dd-menu { position: absolute; top: calc(100% + 8px); left: 0; width: 374px; max-height: 300px; overflow-y: auto; padding: 10px; border-radius: 16px; background: rgba(15, 20, 30, 0.92); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); border: 1px solid rgba(255, 255, 255, 0.14); box-shadow: 0 20px 44px rgba(0, 0, 0, 0.58); display: none; grid-template-columns: repeat(3, 1fr); gap: 8px; z-index: 60; }
            .jp-month-dd.open .jp-month-dd-menu { display: grid; }
            .jp-month-dd-menu::-webkit-scrollbar { width: 5px; }
            .jp-month-dd-menu::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.2); border-radius: 999px; }
            .jp-month-dd-item { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; min-height: 60px; font-family: Lexend; padding: 8px 6px; border: 1px solid rgba(148, 163, 184, 0.24); border-radius: 12px; background: rgba(71, 85, 105, 0.42); color: #e2e8f0; text-align: center; cursor: pointer; transition: transform 0.15s ease, background 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease; }
            .jp-month-dd-item:hover { transform: translateY(-1px); background: rgba(100, 116, 139, 0.56); border-color: rgba(203, 213, 225, 0.45); }
            .jp-month-dd-item.has-holiday { background: rgba(82, 96, 117, 0.52); border-color: rgba(148, 163, 184, 0.36); color: #f8fafc; }
            .jp-month-dd-item.is-active { background: rgba(100, 116, 139, 0.68); border-color: rgba(226, 232, 240, 0.72); box-shadow: 0 0 0 1px rgba(226, 232, 240, 0.28); color: #ffffff; }
            .jp-month-dd-name { font-size: 12px; font-weight: 800; letter-spacing: 0.02em; line-height: 1.15; }
            .jp-month-dd-badges { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px; max-width: 100%; }
            .jp-dd-stat { display: inline-flex; align-items: center; gap: 3px; padding: 2px 5px; border-radius: 999px; background: rgba(15, 23, 42, 0.62); border: 1px solid rgba(255, 255, 255, 0.16); color: #f8fafc; font-size: 9.5px; font-weight: 800; line-height: 1; white-space: nowrap; }
            .jp-dd-stack-icons { display: inline-flex; align-items: center; }
            .jp-dd-stat-icon { width: 11px; height: 11px; object-fit: contain; border-radius: 50%; flex-shrink: 0; background: #0f172a; }
            .jp-dd-stack-icons .jp-dd-stat-icon + .jp-dd-stat-icon, .jp-dd-stack-icons .jp-dd-stat-icon + .jp-dd-pto-dot, .jp-dd-stack-icons .jp-dd-pto-dot + .jp-dd-stat-icon, .jp-dd-stack-icons .jp-dd-pto-dot + .jp-dd-pto-dot { margin-left: -4px; box-shadow: 0 0 0 1.5px rgba(15, 23, 42, 0.9); }
            .jp-dd-pto-dot { width: 9px; height: 9px; border-radius: 50%; background: #facc15; border: 1px solid rgba(254, 240, 138, 0.95); box-shadow: 0 0 5px rgba(250, 204, 21, 0.75); display: inline-block; flex-shrink: 0; }
            .jp-dd-stat-num { font-size: 9.5px; font-weight: 800; line-height: 1; }
            .jp-cal-nav-group { display: flex; align-items: center; gap: 6px; margin-left: auto; }
            .jp-cal-btn { width: 30px; height: 30px; border-radius: 9px; border: 1px solid rgba(255, 255, 255, 0.18); background: rgba(255, 255, 255, 0.08); color: #f8fafc; font-size: 13px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: background 0.16s ease, border-color 0.16s ease, transform 0.14s ease; }
            .jp-cal-btn:hover { background: rgba(167, 139, 250, 0.25); border-color: rgba(196, 181, 253, 0.55); transform: translateY(-1px); }
            .jp-cal-close-btn { width: 30px; height: 30px; border-radius: 9px; border: 1px solid rgba(251, 113, 133, 0.35); background: rgba(251, 113, 133, 0.14); color: #fda4af; font-size: 12px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.14s ease; }
            .jp-cal-close-btn:hover { background: rgba(251, 113, 133, 0.28); border-color: rgba(251, 113, 133, 0.65); color: #fff1f2; transform: translateY(-1px); }
            .jp-cal-scroll-area { height: 560px; max-height: 68vh; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 12px; display: flex; flex-direction: column; gap: 16px; background: rgba(236, 230, 216, 0.16); }
            .jp-cal-scroll-area::-webkit-scrollbar { width: 6px; }
            .jp-cal-scroll-area::-webkit-scrollbar-thumb { background: rgba(22, 22, 22, 0.28); border-radius: 999px; }
            .jp-month-block { border-radius: 6px; overflow: hidden; background: rgba(243, 239, 230, 0.32); border: 1px solid rgba(22, 22, 22, 0.35); flex-shrink: 0; }
            .jp-month-banner { padding: 6px 10px; font-family: 'Libre Baskerville'; background: rgba(226, 219, 208, 0.42); border-bottom: 1px solid rgba(22, 22, 22, 0.3); font-size: 12px; font-weight: 900; letter-spacing: 0.05em; text-transform: uppercase; }
            .jp-cal-weekdays { display: grid; grid-template-columns: repeat(7, 1fr); background: rgba(230, 224, 210, 0.36); border-bottom: 1px solid rgba(22, 22, 22, 0.3); }
            .jp-cal-wd { padding: 5px 4px; font-family: 'Libre Baskerville'; text-align: center; font-size: 10.5px; font-weight: 800; letter-spacing: 0.05em; border-right: 1px solid rgba(22, 22, 22, 0.25); }
            .jp-cal-wd:last-child { border-right: none; }
            .jp-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); user-select: none; }
            .jp-cal-cell { min-height: 68px; padding: 5px 6px; border-right: 1px solid rgba(22, 22, 22, 0.35); border-bottom: 1px solid rgba(22, 22, 22, 0.35); display: flex; flex-direction: column; justify-content: space-between; position: relative; overflow: hidden; background-size: cover; background-position: center; background-repeat: no-repeat; cursor: pointer; transition: filter 0.15s ease; }
            .jp-cal-cell:nth-child(7n) { border-right: none; }
            .jp-cal-cell.is-muted { opacity: 0.36; background-color: rgba(232, 227, 215, 0.25); }
            .jp-cal-cell.is-holiday { font-weight: 800; }
            .jp-cal-cell.has-bg-img::before { content: ""; position: absolute; inset: 0; background: rgba(15, 23, 42, 0.45); z-index: 0; }
            .jp-cal-cell.has-bg-img > * { position: relative; z-index: 1; color: #ffffff; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85); }
            .jp-cal-cell:hover { filter: brightness(1.06); }
            .jp-cal-cell-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 4px; width: 100%; }
            .jp-cal-daynum { font-size: 23px; font-weight: 900; line-height: 1; letter-spacing: -0.03em; }
            .jp-cal-lunar { font-family: Lexend, sans-serif; font-size: 9px; font-weight: 600; line-height: 1.1; opacity: 0.72; letter-spacing: 0.01em; white-space: nowrap; }
            .jp-cal-lunar.is-new-moon { font-weight: 800; opacity: 0.95; }
            .jp-cal-cell.is-today .jp-cal-lunar { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 4px; border-radius: 999px; background: #facc15; color: #161616; border: 1px solid rgba(254, 240, 138, 0.95); box-shadow: 0 0 8px rgba(250, 204, 21, 0.8); font-weight: 800; opacity: 1; text-shadow: none; }
            .jp-cal-tag { font-size: 9.5px; line-height: 1.15; font-weight: 800; margin-top: 4px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
            .jp-cal-detail { padding: 10px 14px; background: #191919; color: #f8fafc; font-size: 12px; line-height: 1.45; border-top: 1px solid rgba(255, 255, 255, 0.14); border-radius: 0 0 13px 13px; min-height: 54px; flex-shrink: 0; }
            .jp-cal-detail-title { font-weight: 800; color: #fbbf24; margin-bottom: 2px; }
            .jp-cal-detail-meta { color: #cbd5e1; font-size: 11px; }

            #jp-crud-backdrop { position: fixed; inset: 0; z-index: 10005; display: none; align-items: center; justify-content: center; padding: 18px; background: rgba(6, 10, 18, 0.62); backdrop-filter: blur(12px); font-family: Lexend, sans-serif; }
            #jp-crud-backdrop.open { display: flex; }
            .jp-crud-modal { width: min(540px, 96vw); max-height: 90vh; overflow-y: auto; background: #171a21; color: #f8fafc; border: 1px solid rgba(255,255,255,0.16); border-radius: 20px; padding: 22px; box-shadow: 0 28px 70px rgba(0,0,0,0.72); font-size: 14.5px; }
            .jp-crud-head { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 16px; padding-bottom: 14px; border-bottom: 1px solid rgba(255,255,255,0.12); }
            .jp-crud-stamp-wrap { width: 90px; height: 130px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; background: #f8fafc; padding: 4px; -webkit-mask: radial-gradient(circle at 0 50%, transparent 4px, #000 4.5px) 0 0 / 100% 9.6px repeat-y, radial-gradient(circle at 100% 50%, transparent 4px, #000 4.5px) 0 0 / 100% 9.6px repeat-y, radial-gradient(circle at 50% 0, transparent 4px, #000 4.5px) 0 0 / 9.6px 100% repeat-x, radial-gradient(circle at 50% 100%, transparent 4px, #000 4.5px) 0 0 / 9.6px 100% repeat-x; -webkit-mask-composite: source-in; mask: radial-gradient(circle at 0 50%, transparent 4px, #000 4.5px) 0 0 / 100% 9.6px repeat-y, radial-gradient(circle at 100% 50%, transparent 4px, #000 4.5px) 0 0 / 100% 9.6px repeat-y, radial-gradient(circle at 50% 0, transparent 4px, #000 4.5px) 0 0 / 9.6px 100% repeat-x, radial-gradient(circle at 50% 100%, transparent 4px, #000 4.5px) 0 0 / 9.6px 100% repeat-x; mask-composite: intersect; box-shadow: 0 6px 16px rgba(0,0,0,0.45); }
            .jp-crud-stamp-img { width: 100%; height: 100%; object-fit: cover; display: block; }
            .jp-crud-title-col { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
            .jp-crud-title-input { width: 100%; box-sizing: border-box; background: rgba(15,23,42,0.85); border: 1px solid rgba(251,191,36,0.35); color: #fbbf24; border-radius: 10px; padding: 9px 34px 9px 12px; font-size: 16.5px; font-weight: 800; font-family: inherit; outline: none; transition: border-color 0.15s ease; }
            .jp-crud-title-input:focus { border-color: #00bfa5; color: #ffffff; }
            .jp-crud-meta-line {font-family: 'Libre Baskerville'; font-size: 12px; color: #94a3b8; padding-left: 6px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
            .jp-single-date-btn { background: rgba(0, 191, 165, 0.16); border: 1px solid rgba(0, 191, 165, 0.55); color: #5eead4; border-radius: 7px; padding: 3px 9px; font-size: 11.5px; font-weight: 700; font-family: inherit; cursor: pointer; transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease; }
            .jp-single-date-btn:hover { border-color: #00bfa5; background: #00bfa5; color: #061412; }
            .jp-inline-dd-row { display: flex; align-items: center; gap: 0px; }
            .jp-inline-icon-slot { margin-left: 20px; width: 20px; height: 20px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
            .jp-badge-icon { width: 17px; height: 17px; object-fit: cover; border: 1px solid rgba(255,255,255,0.22); background: #0f172a; }
            .jp-badge-pto-dot { width: 11px; height: 11px; border-radius: 50%; background: #facc15; border: 1px solid rgba(254, 240, 138, 0.95); box-shadow: 0 0 5px rgba(250, 204, 21, 0.75); display: inline-block; }
            .jp-crud-form { display: flex; flex-direction: column; gap: 13px; }
            .jp-crud-field { position: relative; }
            .jp-crud-label-row { display: flex; align-items: center; gap: 6px; margin-bottom: 5px; }
            .jp-crud-label-row label { font-size: 11.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #94a3b8; margin: 0; }
            .jp-input-wrap { position: relative; display: flex; align-items: center; flex: 1; min-width: 0; }
            .jp-crud-field input, .jp-crud-field textarea, .jp-inline-dd-row input { width: 100%; box-sizing: border-box; background: rgba(15,23,42,0.82); border: 1px solid rgba(255,255,255,0.16); color: #f8fafc; border-radius: 10px; padding: 8px 32px 8px 11px; font-size: 13.5px; font-family: inherit; outline: none; transition: border-color 0.15s ease; }
            .jp-crud-field textarea { resize: vertical; min-height: 64px; padding: 10px 34px 10px 12px; font-size: 14.5px; }
            .jp-crud-field input:focus, .jp-crud-field textarea:focus, .jp-inline-dd-row input:focus { border-color: #00bfa5; }
            .jp-clear-btn { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); width: 20px; height: 20px; border-radius: 50%; border: none; background: rgba(255,255,255,0.12); color: #cbd5e1; font-size: 11px; line-height: 1; display: none; align-items: center; justify-content: center; cursor: pointer; padding: 0; transition: background 0.15s ease, color 0.15s ease; }
            .jp-clear-btn.is-ta { top: 16px; transform: none; }
            .jp-clear-btn:hover { background: rgba(251, 113, 133, 0.3); color: #fff; }
            .jp-clear-btn.is-visible { display: inline-flex; }
            .jp-dp-popover { position: fixed; z-index: 10020; width: 300px; padding: 12px; border-radius: 14px; background: #0f172a; border: 1px solid rgba(255,255,255,0.18); box-shadow: 0 18px 44px rgba(0,0,0,0.68); display: none; }
            .jp-dp-popover.open { display: block; }
            .jp-dp-nav { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
            .jp-dp-month-lbl { font-size: 13.5px; font-weight: 800; color: #f8fafc; }
            .jp-dp-nav-btn { width: 28px; height: 28px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.14); background: rgba(255,255,255,0.06); color: #f8fafc; font-size: 13px; cursor: pointer; }
            .jp-dp-nav-btn:hover { background: rgba(0, 191, 165, 0.22); border-color: #00bfa5; }
            .jp-dp-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; text-align: center; }
            .jp-dp-wd { font-size: 10.5px; font-weight: 700; color: #64748b; padding: 4px 0; }
            .jp-dp-day { padding: 7px 0; border-radius: 8px; border: 1px solid transparent; background: transparent; color: #e2e8f0; font-size: 12.5px; font-weight: 600; cursor: pointer; font-family: inherit; }
            .jp-dp-day:hover { background: rgba(255,255,255,0.1); }
            .jp-dp-day.is-muted { color: #475569; }
            .jp-dp-day.in-range { background: rgba(0, 191, 165, 0.2); color: #5eead4; }
            .jp-dp-day.is-edge { background: #00bfa5; color: #061412; font-weight: 800; }
            .jp-dp-hint { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.08); font-size: 11.5px; color: #94a3b8; }
            .jp-crud-actions { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 8px; flex-wrap: nowrap; }
            .jp-crud-btn { border: none; border-radius: 9px; padding: 7px 11px; font-size: 11.5px; font-weight: 700; cursor: pointer; font-family: inherit; white-space: nowrap; transition: filter 0.15s ease; display: inline-flex; align-items: center; justify-content: center; }
            .jp-crud-btn:hover { filter: brightness(1.08); }
            .jp-crud-btn-primary { background: #00bfa5; color: #071312; }
            .jp-crud-btn-ghost { background: rgba(255,255,255,0.09); color: #e2e8f0; }
            .jp-crud-btn-danger { background: rgba(239,68,68,0.18); color: #f87171; border: 1px solid rgba(239,68,68,0.35); }
        `;
        document.head.appendChild(st);
    }

    const isVnPublicHoliday = it => String(it?.type || "").trim().toLowerCase() === "public holiday" && isVnLoc(it?.location);
    const isPtoItem = it => String(it?.type || "").trim().toLowerCase() === "pto" || it?.badgeCategory === "pto";

    function countYearSummary(year) {
        let vnPublicHoliday = 0, pto = 0;
        for (let m = 0; m < 12; m++) {
            const days = new Date(year, m + 1, 0).getDate();
            for (let d = 1; d <= days; d++) {
                const dow = new Date(year, m, d).getDay();
                if (dow === 0 || dow === 6) continue;
                const list = holidaysByDate[dKey(year, m, d)] || [];
                if (list.some(isVnPublicHoliday)) vnPublicHoliday++;
                if (list.some(isPtoItem)) pto++;
            }
        }
        return { vnPublicHoliday, pto };
    }

    function renderTopSummary(absM) {
        const el = document.getElementById("jp-topbar-summary");
        if (!el) return;
        const { y } = splitM(absM), c = holidaysLoaded ? countYearSummary(y) : { vnPublicHoliday: 0, pto: 0 };
        el.innerHTML = `<span class="jp-top-pill" title="Public Holiday - Vietnam (${y})"><img src="${ICON_MAP.vietnam}" alt="VN" onerror="this.style.display='none'"><span>${c.vnPublicHoliday}</span></span><span class="jp-top-pill" title="PTO (${y})"><span class="jp-top-pto-dot"></span><span>${c.pto}</span></span>`;
    }

    function countBadges(absM) {
        const { y, m } = splitM(absM), days = new Date(y, m + 1, 0).getDate(), c = { yellow: 0, pto: 0, green: 0, blue: 0, pink: 0, economic: 0, black: 0 };
        for (let d = 1; d <= days; d++) (holidaysByDate[dKey(y, m, d)] || []).filter(it => !it.virtual).forEach(it => { c[it.badgeCategory || "black"] = (c[it.badgeCategory || "black"] || 0) + 1; });
        return c;
    }

    function renderStackedBadges(counts) {
        const mapIcon = { yellow: ICON_MAP.vietnam, blue: ICON_MAP.usa, pink: ICON_MAP.birthday, green: ICON_MAP.holiday, economic: ICON_MAP.economic, black: ICON_MAP.event }, groups = new Map();
        ["yellow", "pto", "blue", "pink", "green", "economic", "black"].forEach(cat => { const n = counts[cat] || 0; if (n > 0) (groups.get(n) || groups.set(n, []).get(n)).push(cat); });
        return Array.from(groups.entries()).map(([count, cats]) => {
            const iconsHtml = cats.map(cat => cat === "pto" ? '<span class="jp-dd-pto-dot" title="PTO"></span>' : mapIcon[cat] ? `<img class="jp-dd-stat-icon" src="${mapIcon[cat]}" alt="${cat}" loading="lazy" onerror="this.style.display='none'">` : "").join("");
            return `<span class="jp-dd-stat" title="${cats.join(", ")} (${count})"><span class="jp-dd-stack-icons">${iconsHtml}</span><span class="jp-dd-stat-num">${count}</span></span>`;
        }).join("");
    }

    function renderMonthDropdownItems() {
        const menuEl = document.getElementById("jp-month-dd-menu");
        if (!menuEl) return;
        menuEl.innerHTML = allMonths().map(absM => {
            const c = holidaysLoaded ? countBadges(absM) : { yellow: 0, pto: 0, green: 0, blue: 0, pink: 0, economic: 0, black: 0 };
            const total = Object.values(c).reduce((s, n) => s + n, 0), badgesHtml = renderStackedBadges(c);
            return `<button type="button" class="jp-month-dd-item${absM === currentAbsMonth ? " is-active" : ""}${total > 0 ? " has-holiday" : ""}" data-abs-month="${absM}" title="${fmtMY(absM)}" role="menuitem"><span class="jp-month-dd-name">${fmtMY(absM)}</span>${badgesHtml ? `<span class="jp-month-dd-badges">${badgesHtml}</span>` : ""}</button>`;
        }).join("");
        const ddWrap = document.getElementById("jp-month-dd"), ddToggle = document.getElementById("jp-month-dd-toggle");
        menuEl.querySelectorAll(".jp-month-dd-item").forEach(btn => btn.addEventListener("click", e => {
            e.stopPropagation();
            ddWrap?.classList.remove("open");
            ddToggle?.setAttribute("aria-expanded", "false");
            goToAbsMonth(parseInt(btn.dataset.absMonth, 10));
        }));
    }

    function setActiveMonthUI(absM) {
        currentAbsMonth = absM;
        const lbl = document.getElementById("jp-month-dd-label");
        if (lbl) lbl.textContent = fmtFullMY(currentAbsMonth);
        renderTopSummary(currentAbsMonth);
        renderMonthDropdownItems();
    }

    function ensurePopup() {
        if (modalEl) return modalEl;
        if (!document.getElementById("jp-bootstrap-icons") && !Array.from(document.styleSheets).some(s => { try { return s.href && s.href.includes("bootstrap-icons"); } catch { return false; } })) {
            const l = document.createElement("link"); l.id = "jp-bootstrap-icons"; l.rel = "stylesheet"; l.href = "https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css"; document.head.appendChild(l);
        }
        injectStyles();

        modalEl = document.createElement("div");
        modalEl.id = "jp-holiday-backdrop";
        modalEl.innerHTML = `
            <div class="jp-cal-card" role="dialog" aria-modal="true" aria-label="Holiday Calendar">
                <div class="jp-cal-topbar">
                    <div class="jp-topbar-left">
                        <div class="jp-month-dd" id="jp-month-dd">
                            <button type="button" class="jp-month-dd-btn" id="jp-month-dd-toggle" aria-expanded="false" aria-label="Select month">
                                <i class="bi bi-calendar3" aria-hidden="true"></i><span id="jp-month-dd-label">${fmtFullMY(currentAbsMonth)}</span><i class="bi bi-chevron-down" aria-hidden="true"></i>
                            </button>
                            <div class="jp-month-dd-menu" id="jp-month-dd-menu" role="menu"></div>
                        </div>
                        <div class="jp-topbar-summary" id="jp-topbar-summary"></div>
                    </div>
                    <div class="jp-cal-nav-group">
                        <button type="button" class="jp-cal-btn" id="jp-prev-month" title="Previous month" aria-label="Previous month"><i class="bi bi-chevron-left" aria-hidden="true"></i></button>
                        <button type="button" class="jp-cal-btn" id="jp-next-month" title="Next month" aria-label="Next month"><i class="bi bi-chevron-right" aria-hidden="true"></i></button>
                        <button type="button" class="jp-cal-close-btn" id="jp-close-cal" title="Close" style="display:none" aria-label="Close"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
                    </div>
                </div>
                <div class="jp-cal-notice" id="jp-cal-notice" style="display:none"></div>
                <div class="jp-cal-scroll-area" id="jp-cal-scroll-area"></div>
                <div class="jp-cal-detail" id="jp-cal-detail"><div class="jp-cal-detail-meta">Loading holidays...</div></div>
            </div>`;
        document.body.appendChild(modalEl);
        setActiveMonthUI(currentAbsMonth);

        const ddWrap = document.getElementById("jp-month-dd"), ddToggle = document.getElementById("jp-month-dd-toggle"), scrollArea = document.getElementById("jp-cal-scroll-area");
        const closeDD = () => { ddWrap.classList.remove("open"); ddToggle.setAttribute("aria-expanded", "false"); };

        modalEl.addEventListener("click", e => { if (e.target === modalEl) closePopup(); });
        ddToggle.addEventListener("click", e => { e.stopPropagation(); ddToggle.setAttribute("aria-expanded", String(ddWrap.classList.toggle("open"))); });
        modalEl.querySelector(".jp-cal-card").addEventListener("click", e => { if (!e.target.closest("#jp-month-dd")) closeDD(); });
        document.getElementById("jp-close-cal").addEventListener("click", closePopup);
        document.getElementById("jp-prev-month").addEventListener("click", () => goToAbsMonth(Math.max(allMonths()[0] ?? currentAbsMonth, currentAbsMonth - 1)));
        document.getElementById("jp-next-month").addEventListener("click", () => { const m = allMonths(); goToAbsMonth(Math.min(m.at(-1) ?? currentAbsMonth, currentAbsMonth + 1)); });
        scrollArea.addEventListener("scroll", () => {
            userHoveredDetail = false;
            if (scrollArea.scrollTop + scrollArea.clientHeight >= scrollArea.scrollHeight - 90) appendNextAbsMonth();
            syncPickerAndDetailWithScroll();
        }, { passive: true });
        document.addEventListener("keydown", e => {
            if (e.key === "Escape") {
                if (crudModalEl?.classList.contains("open")) return closeCrudModal();
                if (modalEl.classList.contains("open")) ddWrap.classList.contains("open") ? closeDD() : closePopup();
            }
        });
        return modalEl;
    }

    function parseDateRange(str) {
        const parseDMY = s => { const m = String(s || "").trim().match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; };
        const p = String(str || "").replace(/[–—−]/g, "-").trim().split("-").map(s => s.trim()).filter(Boolean);
        if (p.length === 1) { const d = parseDMY(p[0]); return d ? [d, d] : null; }
        if (p.length >= 2) { const a = parseDMY(p[0]), b = parseDMY(p[1]); return a && b ? [a, b] : null; }
        return null;
    }


    /* ===== Subscription renewals + finance reminders (dividend / interest / maturity) shown in the calendar ===== */
    const FIN_TYPES = ["dividend", "interest", "maturity"];
    function subMoney(v) { return v ? Number(v).toLocaleString("en-US") + "\u20ab" : ""; }
    function injectSubRenewals() {
        Object.keys(holidaysByDate).forEach(k => { const l = holidaysByDate[k].filter(x => !x.virtual); if (l.length) holidaysByDate[k] = l; else delete holidaysByDate[k]; });
        const subs = (typeof globalSubItems !== "undefined" && globalSubItems) || [];
        subs.forEach((it, i) => {
            const ex = it && it.expiry ? new Date(it.expiry) : null;
            if (!ex || isNaN(ex.getTime())) return;
            const y = ex.getFullYear(), m = ex.getMonth(), d = ex.getDate(), k = dKey(y, m, d);
            (holidaysByDate[k] = holidaysByDate[k] || []).push({ id: "sub_" + (it.id ?? i), rowIndex: null, virtual: true, name: it.name || "Subscription", icon: "arrow-repeat", dateRangeText: fmtDMY(y, m, d), daysCount: "", note: "Subscription renewal" + (it.price ? " \u00b7 " + subMoney(it.price) : ""), imageUrl: "", type: "Renewal", location: "", effect: "", badgeCategory: "economic", theme: { bg: "#000000", fg: "#f8fafc" } });
        });
    }
    function upcomingReminders(daysAhead, daysBack) {
        const t0 = new Date(NOW_Y, NOW_M, NOW_D), out = [];
        for (let i = -(daysBack || 0); i <= daysAhead; i++) {
            const d = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + i);
            (holidaysByDate[dKey(d.getFullYear(), d.getMonth(), d.getDate())] || []).forEach(it => {
                const t = String(it.type || "").trim().toLowerCase();
                if (it.virtual || FIN_TYPES.includes(t)) out.push({ it, diff: i, y: d.getFullYear(), m: d.getMonth(), d: d.getDate() });
            });
        }
        return out;
    }
    function whenText(diff) { return diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff > 0 ? "in " + diff + " days" : diff === -1 ? "Yesterday" : -diff + " days ago"; }
    function refreshReminderUI() {
        const list = upcomingReminders(14, 3), soon = list.filter(x => x.diff >= 0 && x.diff <= 3).length;
        const trig = document.getElementById("today-jp");
        if (trig) {
            trig.style.position = trig.style.position || "relative";
            let b = trig.querySelector(".jp-rem-badge");
            if (!soon) b && b.remove();
            else { if (!b) { b = document.createElement("span"); b.className = "jp-rem-badge"; trig.appendChild(b); } b.textContent = soon > 9 ? "9+" : soon; }
        }
        const host = document.getElementById("jp-cal-notice");
        if (!host) return;
        if (!list.length) { host.style.display = "none"; host.innerHTML = ""; return; }
        host.style.display = "";
        host.innerHTML = `<div class="jp-notice-h"><i class="bi bi-bell-fill"></i> Upcoming <b>${list.length}</b></div><div class="jp-notice-list">` + list.map((x, i) => {
            const t = String(x.it.type || "").toLowerCase(), cls = x.diff < 0 ? " late" : x.diff <= 1 ? " soon" : "";
            const label = x.it.virtual ? "Renewal" : (x.it.type || "");
            const note = x.it.virtual ? (x.it.note.split(" \u00b7 ")[1] || "") : "";
            return `<button type="button" class="jp-notice-item${cls}" data-i="${i}"><span class="jp-ni-t"><i class="bi bi-${x.it.virtual ? "arrow-repeat" : t === "dividend" ? "cash-coin" : t === "interest" ? "percent" : "hourglass-split"}"></i> ${escAttr(x.it.name)}<small>${escAttr(label)}${!x.it.virtual && x.it.note ? " \u00b7 " + escAttr(x.it.note) : ""}</small></span><span class="jp-ni-w">${whenText(x.diff)}${note ? "<b>" + escAttr(note) + "</b>" : ""}</span></button>`;
        }).join("") + "</div>";
        host.querySelectorAll(".jp-notice-item").forEach(btn => btn.addEventListener("click", () => {
            const x = list[+btn.dataset.i]; if (!x) return;
            userHoveredDetail = true; goToAbsMonth(x.y * 12 + x.m); renderDetailBox([x.it], x.y * 12 + x.m);
        }));
    }
    window.__jpSubsChanged = function () { injectSubRenewals(); if (holidaysLoaded) refreshRenderedMonths(); refreshReminderUI(); };
    setInterval(refreshReminderUI, 600000);

    function resolveBadgeCategory(type, location) {
        const t = String(type || "").trim().toLowerCase();
        if (["dividend", "interest", "maturity"].includes(t)) return "economic";
        if (["pto", "economic", "holiday", "birthday"].includes(t)) return t === "holiday" ? "green" : t === "birthday" ? "pink" : t;
        if (t === "public holiday") return isVnLoc(location) ? "yellow" : isUsLoc(location) ? "blue" : "black";
        return "black";
    }

    function indexHolidayRows(rows) {
        holidaysByDate = {};
        const years = new Set([NOW_Y]);
        let pIdx = 0;
        rows.forEach((row, idx) => {
            const id = row._id || `rec_${idx}_${Math.random().toString(36).slice(2, 7)}`;
            row._id = id;
            const [, name = "", dateRangeText = "", daysCount = "", note = "", rawImg = "", type = "", location = ""] = row;
            const imageUrl = /^https?:\/\//i.test(String(rawImg).trim()) ? String(rawImg).trim() : "";
            const effect = String(row[holidayEffectCol] || "").trim();
            const bounds = (name || dateRangeText) && parseDateRange(dateRangeText);
            if (!bounds) return;
            const theme = PALETTE[pIdx++ % PALETTE.length], badgeCategory = resolveBadgeCategory(type, location);
            const cur = new Date(bounds[0].getFullYear(), bounds[0].getMonth(), bounds[0].getDate());
            const end = new Date(bounds[1].getFullYear(), bounds[1].getMonth(), bounds[1].getDate());
            for (; cur <= end; cur.setDate(cur.getDate() + 1)) {
                const y = cur.getFullYear(), k = dKey(y, cur.getMonth(), cur.getDate());
                years.add(y);
                (holidaysByDate[k] = holidaysByDate[k] || []).push({ id, rowIndex: row._rowIndex ?? (idx + 2), name, dateRangeText, daysCount, note, imageUrl, type, location, effect, badgeCategory, theme });
            }
        });
        injectSubRenewals();
        availableYears = Array.from(years).sort((a, b) => a - b);
        const minA = 12 * availableYears[0], maxA = 12 * availableYears.at(-1) + 11;
        if (currentAbsMonth < minA || currentAbsMonth > maxA) currentAbsMonth = NOW_ABS;
        syncTodayJpStyle();
    }

    function fetchHolidayCSV() {
        const detailEl = document.getElementById("jp-cal-detail");
        fetch(HOLIDAY_CSV_BASE + Date.now(), { cache: "no-store" })
            .then(r => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
            .then(txt => {
                const lines = txt.trim().split(/\r?\n/);
                holidayEffectCol = Math.max(8, lines[0].split(",").findIndex(h => /^"?effect/i.test(h.trim())));
                if (holidayEffectCol < 0) holidayEffectCol = 8;
                if (lines.length >= 2) {
                    rawHolidayRows = lines.slice(1).map((line, i) => {
                        const vals = []; let cur = "", q = false;
                        for (let j = 0; j < line.length; j++) {
                            const ch = line.charAt(j);
                            if (ch === '"' && line.charAt(j + 1) === '"') { cur += '"'; j++; }
                            else if (ch === '"') q = !q;
                            else if (ch === "," && !q) { vals.push(cur.trim()); cur = ""; }
                            else cur += ch;
                        }
                        vals.push(cur.trim());
                        vals._rowIndex = i + 2;
                        vals._id = "sheet_row_" + (i + 2);
                        return vals;
                    });
                    indexHolidayRows(rawHolidayRows);
                } else {
                    syncTodayJpStyle();
                }
                holidaysLoaded = true;
                setActiveMonthUI(currentAbsMonth);
                refreshRenderedMonths();
                refreshReminderUI();
            })
            .catch(err => {
                console.error("Holiday calendar load error:", err);
                syncTodayJpStyle();
                if (detailEl) detailEl.innerHTML = `<div class="jp-cal-detail-meta">Holiday load error: ${err.message}</div>`;
            });
    }

    function syncHolidaySheet(payload) {
        if (!APPS_SCRIPT_URL) return Promise.resolve(true);
        return new Promise(resolve => {
            const cb = `holCb_${Date.now()}_${Math.floor(Math.random() * 1e6)}`, sc = document.createElement("script");
            const clean = () => { clearTimeout(tm); delete window[cb]; sc.remove(); };
            const tm = setTimeout(() => { clean(); resolve(false); }, 15000);
            window[cb] = res => { clean(); resolve(!res || res.status !== "error"); };
            sc.src = APPS_SCRIPT_URL + (APPS_SCRIPT_URL.includes("?") ? "&" : "?") + new URLSearchParams({ callback: cb, payload: JSON.stringify(payload), token: window.sheetToken ? window.sheetToken() : "" });
            sc.onerror = () => { clean(); resolve(false); };
            document.body.appendChild(sc);
        });
    }

    const calcRangeDays = dateRangeText => {
        const b = parseDateRange(dateRangeText);
        if (!b) return "1 day";
        const n = Math.max(1, Math.round((new Date(b[1].getFullYear(), b[1].getMonth(), b[1].getDate()) - new Date(b[0].getFullYear(), b[0].getMonth(), b[0].getDate())) / 86400000) + 1);
        return `${n} ${n === 1 ? "day" : "days"}`;
    };

    const commitHolidayState = () => {
        holidaysLoaded = true;
        indexHolidayRows(rawHolidayRows);
        setActiveMonthUI(currentAbsMonth);
        refreshRenderedMonths();
        fireWork();
    };

    async function addHolidayRecord(rec) {
        const daysCount = rec.daysCount || calcRangeDays(rec.dateRangeText);
        const newRow = ["", rec.name, rec.dateRangeText, daysCount, rec.note || "", rec.imageUrl || "", rec.type || "Holiday", rec.location || "Vietnam"];
        newRow._id = `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        newRow._rowIndex = rawHolidayRows.length + 2;
        rawHolidayRows.push(newRow);
        commitHolidayState();
        await syncHolidaySheet({ action: "add-holiday", name: rec.name, dateRangeText: rec.dateRangeText, daysCount, note: rec.note || "", imageUrl: rec.imageUrl || "", type: rec.type || "Holiday", location: rec.location || "Vietnam" });
    }

    async function updateHolidayRecord(recId, rec) {
        const targetRow = rawHolidayRows.find(r => r._id === recId);
        if (!targetRow) return;
        const daysCount = rec.daysCount || calcRangeDays(rec.dateRangeText);
        Object.assign(targetRow, { 1: rec.name, 2: rec.dateRangeText, 3: daysCount, 4: rec.note || "", 5: rec.imageUrl || "", 6: rec.type || "Holiday", 7: rec.location || "Vietnam" });
        commitHolidayState();
        await syncHolidaySheet({ action: "edit-holiday", rowIndex: targetRow._rowIndex, name: rec.name, dateRangeText: rec.dateRangeText, daysCount, note: rec.note || "", imageUrl: rec.imageUrl || "", type: rec.type || "Holiday", location: rec.location || "Vietnam" });
    }

    async function deleteHolidayRecord(recId) {
        const idx = rawHolidayRows.findIndex(r => r._id === recId);
        if (idx < 0) return;
        const [removed] = rawHolidayRows.splice(idx, 1);
        commitHolidayState();
        await syncHolidaySheet({ action: "delete-holiday", rowIndex: removed._rowIndex });
    }

    function ensureCrudModal() {
        if (crudModalEl) return crudModalEl;
        crudModalEl = document.createElement("div");
        crudModalEl.id = "jp-crud-backdrop";
        crudModalEl.innerHTML = `<div class="jp-crud-modal" role="dialog" aria-modal="true" id="jp-crud-box"></div>`;
        crudModalEl.addEventListener("click", e => { if (e.target === crudModalEl) closeCrudModal(); });
        document.body.appendChild(crudModalEl);
        return crudModalEl;
    }

    function closeCrudModal() {
        if (!crudModalEl) return;
        crudModalEl.querySelectorAll(".jp-dp-popover.open").forEach(p => p.classList.remove("open"));
        crudModalEl.classList.remove("open");
    }

    function openCellCrudModal(y, m, d) {
        const box = ensureCrudModal().querySelector("#jp-crud-box");
        const dateStr = fmtDMY(y, m, d), dayItems = (holidaysByDate[dKey(y, m, d)] || []).filter(x => !x.virtual);
        let editingId = dayItems[0]?.id || null;

        const getInitialFormData = () => {
            const found = dayItems.find(x => x.id === editingId);
            return found
                ? { name: found.name, dateRangeText: found.dateRangeText || dateStr, type: found.type || "Holiday", location: found.location || "Vietnam", note: found.note || "", imageUrl: found.imageUrl || "" }
                : { name: "", dateRangeText: dateStr, type: "Public Holiday", location: "Vietnam", note: "", imageUrl: "" };
        };

        const render = () => {
            const fd = getInitialFormData(), parsedRange = parseDateRange(fd.dateRangeText);
            let dpStart = parsedRange ? new Date(parsedRange[0].getFullYear(), parsedRange[0].getMonth(), parsedRange[0].getDate()) : new Date(y, m, d);
            let dpEnd = parsedRange ? new Date(parsedRange[1].getFullYear(), parsedRange[1].getMonth(), parsedRange[1].getDate()) : new Date(y, m, d);
            let currentDateRangeText = fd.dateRangeText || dateStr, dpYear = dpStart.getFullYear(), dpMonth = dpStart.getMonth(), selectingEnd = false;

            const hasValidImg = /^https?:\/\//i.test(String(fd.imageUrl || "").trim());
            const locIconUrl = getLocationIconUrl(fd.location), typeVis = getTypeVisual(fd.type);
            const curLunar = getLunarInfo(dpStart.getFullYear(), dpStart.getMonth(), dpStart.getDate());
            const formatHeaderDateLabel = () => {
                if (!dpStart) return "Pick date";
                const sLbl = fmtMMMDDYYYY(dpStart.getFullYear(), dpStart.getMonth(), dpStart.getDate());
                return (!dpEnd || dpEnd.getTime() === dpStart.getTime()) ? sLbl : `${sLbl} - ${fmtMMMDDYYYY(dpEnd.getFullYear(), dpEnd.getMonth(), dpEnd.getDate())}`;
            };

            box.innerHTML = `
                <div class="jp-crud-head">
                    <div class="jp-crud-stamp-wrap" id="jp-crud-stamp-wrap" style="display:${hasValidImg ? "flex" : "none"}">
                        <img id="jp-crud-title-avatar" class="jp-crud-stamp-img" src="${hasValidImg ? escAttr(fd.imageUrl.trim()) : ""}" alt="" onerror="this.closest('.jp-crud-stamp-wrap').style.display='none'">
                    </div>
                    <div class="jp-crud-title-col">
                        <div class="jp-input-wrap">
                            <input type="text" class="jp-crud-title-input" name="name" form="jp-crud-form" value="${escAttr(fd.name)}" placeholder="${escAttr(fmtMMMDDYYYY(y, m, d))} — Type title..." required>
                            <button type="button" class="jp-clear-btn" data-clear="name" title="Clear title">✕</button>
                        </div>
                        <div class="jp-crud-meta-line">
                            <button type="button" class="jp-single-date-btn" id="jp-single-date-btn" title="Pick single date or range">${escAttr(formatHeaderDateLabel())}</button>
                            <span id="jp-modal-lunar-txt">${escAttr(curLunar.modalLunarLabel)}</span>
                        </div>
                        <div class="jp-inline-dd-row">
                            <span class="jp-inline-icon-slot">
                                <span id="jp-type-pto-dot" class="jp-badge-pto-dot" style="display:${typeVis.isPto ? "inline-block" : "none"}"></span>
                                <img id="jp-type-icon" class="jp-badge-icon" src="${escAttr(typeVis.iconUrl)}" alt="" style="display:${typeVis.iconUrl ? "inline-block" : "none"}" onerror="this.style.display='none'">
                            </span>
                            <div class="jp-input-wrap">
                                <input type="text" name="type" form="jp-crud-form" autocomplete="off" value="${escAttr(fd.type)}" placeholder="Type...">
                                <button type="button" class="jp-dd-chev" data-dd="type" tabindex="-1" aria-label="Show types"><i class="bi bi-chevron-down"></i></button>
                                <div class="jp-dd-menu" data-menu="type"></div>
                                <button type="button" class="jp-clear-btn" data-clear="type" title="Clear">✕</button>
                            </div>
                        </div>
                        <div class="jp-inline-dd-row">
                            <span class="jp-inline-icon-slot">
                                <img id="jp-loc-icon" class="jp-badge-icon" src="${escAttr(locIconUrl)}" alt="" style="display:${locIconUrl ? "inline-block" : "none"}" onerror="this.style.display='none'">
                            </span>
                            <div class="jp-input-wrap">
                                <input type="text" name="location" form="jp-crud-form" autocomplete="off" value="${escAttr(fd.location)}" placeholder="Location...">
                                <button type="button" class="jp-dd-chev" data-dd="location" tabindex="-1" aria-label="Show locations"><i class="bi bi-chevron-down"></i></button>
                                <div class="jp-dd-menu" data-menu="location"></div>
                                <button type="button" class="jp-clear-btn" data-clear="location" title="Clear">✕</button>
                            </div>
                        </div>
                    </div>
                </div>
                <form class="jp-crud-form" id="jp-crud-form">
                    <div class="jp-crud-field">
                        <div class="jp-crud-label-row"><label>Note & Details</label></div>
                        <div class="jp-input-wrap">
                            <textarea name="note" rows="2" placeholder="Optional details or notes...">${escAttr(fd.note)}</textarea>
                            <button type="button" class="jp-clear-btn is-ta" data-clear="note" title="Clear">✕</button>
                        </div>
                    </div>
                    <div class="jp-crud-field">
                        <div class="jp-crud-label-row"><label>Image URL (Optional)</label></div>
                        <div class="jp-input-wrap">
                            <input type="text" name="imageUrl" value="${escAttr(fd.imageUrl)}" placeholder="https://...">
                            <button type="button" class="jp-clear-btn" data-clear="imageUrl" title="Clear">✕</button>
                        </div>
                    </div>
                    <div class="jp-crud-actions">
                        <div style="display:flex;gap:6px">
                            ${editingId ? `<button type="button" class="jp-crud-btn jp-crud-btn-danger" id="jp-crud-delete" title="Delete" aria-label="Delete"><i class="bi bi-trash" aria-hidden="true"></i></button>` : ""}
                            ${editingId ? `<button type="button" class="jp-crud-btn jp-crud-btn-ghost" id="jp-crud-new" title="New Record" aria-label="New Record"><i class="bi bi-plus-lg" aria-hidden="true"></i></button>` : ""}
                        </div>
                        <div style="display:flex;gap:6px">
                            <button type="button" class="jp-crud-btn jp-crud-btn-ghost" id="jp-crud-cancel">Cancel</button>
                            <button type="submit" class="jp-crud-btn jp-crud-btn-primary">${editingId ? "Save Changes" : "Add Record"}</button>
                        </div>
                    </div>
                </form>
                <div class="jp-dp-popover" id="jp-dp-popover"></div>`;

            const formEl = box.querySelector("#jp-crud-form"), nameInput = box.querySelector('input[name="name"]'), typeInput = box.querySelector('input[name="type"]'), locInput = box.querySelector('input[name="location"]');
            const imgInput = formEl.elements.imageUrl, singleDateBtn = box.querySelector("#jp-single-date-btn"), modalLunarTxt = box.querySelector("#jp-modal-lunar-txt");
            const stampWrap = box.querySelector("#jp-crud-stamp-wrap"), avatarEl = box.querySelector("#jp-crud-title-avatar"), typeIconEl = box.querySelector("#jp-type-icon"), typePtoDotEl = box.querySelector("#jp-type-pto-dot"), locIconEl = box.querySelector("#jp-loc-icon"), dpPop = box.querySelector("#jp-dp-popover");

            const syncClearButtons = () => {
                box.querySelectorAll(".jp-clear-btn").forEach(btn => {
                    const field = box.querySelector(`[name="${btn.dataset.clear}"]`);
                    const show = Boolean(field && document.activeElement === field && String(field.value || "").trim());
                    btn.classList.toggle("is-visible", show);
                });
            };

            const syncAvatarPreview = () => {
                const url = String(imgInput.value || "").trim();
                if (/^https?:\/\//i.test(url)) { avatarEl.src = url; stampWrap.style.display = "flex"; }
                else stampWrap.style.display = "none";
            };

            const syncBadges = () => {
                const lUrl = getLocationIconUrl(locInput.value), tVis = getTypeVisual(typeInput.value);
                locIconEl.src = lUrl; locIconEl.style.display = lUrl ? "inline-block" : "none";
                typePtoDotEl.style.display = tVis.isPto ? "inline-block" : "none";
                typeIconEl.src = tVis.iconUrl; typeIconEl.style.display = tVis.iconUrl ? "inline-block" : "none";
            };

            const applyEconomicDefaultLocation = () => {
                if (editingId) return;
                const isEconomic = String(typeInput.value || "").trim().toLowerCase() === "economic";
                if (!isEconomic) return;
                if (String(locInput.value || "").trim().toLowerCase() !== "usa") {
                    locInput.value = "USA";
                    syncBadges();
                    syncClearButtons();
                }
            };

            const DD_ITEMS = { type: ["Public Holiday", "PTO", "Holiday", "Birthday", "Event", "Dividend", "Interest", "Maturity", "Economic"], location: ["Vietnam", "USA"] };
            const ddIcon = (kind, v) => kind === "type" ? (TYPE_ICON_MAP[String(v).toLowerCase()] || ICON_MAP.event) : getLocationIconUrl(v);
            const closeDD = () => box.querySelectorAll(".jp-dd-menu.open").forEach(m => m.classList.remove("open"));
            const openDD = kind => {
                const menu = box.querySelector(`.jp-dd-menu[data-menu="${kind}"]`), input = kind === "type" ? typeInput : locInput;
                if (!menu) return;
                const was = menu.classList.contains("open"); closeDD(); if (was) return;
                const cur = String(input.value || "").trim().toLowerCase();
                menu.innerHTML = DD_ITEMS[kind].map(v => { const ic = ddIcon(kind, v); return `<button type="button" class="jp-dd-item${v.toLowerCase() === cur ? " is-active" : ""}" data-v="${escAttr(v)}">${ic ? `<img src="${escAttr(ic)}" alt="" onerror="this.style.display='none'">` : '<span class="jp-dd-noic"></span>'}<span>${escAttr(v)}</span></button>`; }).join("");
                const r = input.getBoundingClientRect(), top = r.bottom + 4, room = window.innerHeight - top - 12;
                menu.style.position = "fixed"; menu.style.left = r.left + "px"; menu.style.width = r.width + "px"; menu.style.right = "auto";
                menu.style.top = top + "px"; menu.style.maxHeight = Math.max(120, Math.min(340, room)) + "px";
                menu.classList.add("open");
            };
            box.querySelectorAll(".jp-dd-chev").forEach(btn => btn.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); openDD(btn.dataset.dd); }));
            [[typeInput, "type"], [locInput, "location"]].forEach(([inp, kind]) => inp.addEventListener("click", () => openDD(kind)));
            box.querySelectorAll(".jp-dd-menu").forEach(menu => menu.addEventListener("click", e => {
                const it = e.target.closest(".jp-dd-item"); if (!it) return;
                e.stopPropagation();
                const inp = menu.dataset.menu === "type" ? typeInput : locInput;
                inp.value = it.dataset.v; inp.dispatchEvent(new Event("input", { bubbles: true })); closeDD();
            }));
            box.addEventListener("click", e => { if (!e.target.closest(".jp-dd-menu, .jp-dd-chev, input[name=type], input[name=location]")) closeDD(); });

            const syncDateRangeState = () => {
                const ref = dpStart || new Date(y, m, d);
                const sStr = fmtDMY(ref.getFullYear(), ref.getMonth(), ref.getDate());
                const eStr = dpEnd ? fmtDMY(dpEnd.getFullYear(), dpEnd.getMonth(), dpEnd.getDate()) : sStr;
                currentDateRangeText = dpStart ? (sStr === eStr ? sStr : `${sStr} - ${eStr}`) : dateStr;
                singleDateBtn.textContent = formatHeaderDateLabel();
                modalLunarTxt.textContent = getLunarInfo(ref.getFullYear(), ref.getMonth(), ref.getDate()).modalLunarLabel;
            };

            const renderCustomDatePicker = () => {
                const firstDow = (new Date(dpYear, dpMonth, 1).getDay() + 6) % 7, daysInMonth = new Date(dpYear, dpMonth + 1, 0).getDate(), prevMonthDays = new Date(dpYear, dpMonth, 0).getDate(), dpCells = [];
                for (let i = firstDow - 1; i >= 0; i--) { const pm = dpMonth === 0 ? 11 : dpMonth - 1, py = dpMonth === 0 ? dpYear - 1 : dpYear; dpCells.push({ y: py, m: pm, d: prevMonthDays - i, muted: true }); }
                for (let day = 1; day <= daysInMonth; day++) dpCells.push({ y: dpYear, m: dpMonth, d: day, muted: false });
                for (let t = 1; dpCells.length % 7 !== 0; t++) { const nm = dpMonth === 11 ? 0 : dpMonth + 1, ny = dpMonth === 11 ? dpYear + 1 : dpYear; dpCells.push({ y: ny, m: nm, d: t, muted: true }); }

                const sTime = dpStart ? new Date(dpStart.getFullYear(), dpStart.getMonth(), dpStart.getDate()).getTime() : null;
                const eTime = dpEnd ? new Date(dpEnd.getFullYear(), dpEnd.getMonth(), dpEnd.getDate()).getTime() : sTime;

                dpPop.innerHTML = `
                    <div class="jp-dp-nav"><button type="button" class="jp-dp-nav-btn" id="jp-dp-prev">‹</button><div class="jp-dp-month-lbl">${M_FULL[dpMonth]} ${dpYear}</div><button type="button" class="jp-dp-nav-btn" id="jp-dp-next">›</button></div>
                    <div class="jp-dp-grid">${WEEKDAYS.map(w => `<div class="jp-dp-wd">${w}</div>`).join("")}${dpCells.map(c => {
                        const t = new Date(c.y, c.m, c.d).getTime(), isEdge = sTime !== null && (t === sTime || t === eTime), inRange = sTime !== null && eTime !== null && t > sTime && t < eTime;
                        return `<button type="button" class="jp-dp-day${c.muted ? " is-muted" : ""}${inRange ? " in-range" : ""}${isEdge ? " is-edge" : ""}" data-y="${c.y}" data-m="${c.m}" data-d="${c.d}">${c.d}</button>`;
                    }).join("")}</div>
                    <div class="jp-dp-hint"><span>${selectingEnd ? "Select end date" : "Select start date"}</span><button type="button" class="jp-crud-btn jp-crud-btn-ghost" id="jp-dp-done" style="padding:4px 10px;font-size:11.5px">Done</button></div>`;

                const shiftMonth = delta => { dpMonth += delta; if (dpMonth < 0) { dpMonth = 11; dpYear--; } else if (dpMonth > 11) { dpMonth = 0; dpYear++; } renderCustomDatePicker(); };
                dpPop.querySelector("#jp-dp-prev").onclick = e => { e.stopPropagation(); shiftMonth(-1); };
                dpPop.querySelector("#jp-dp-next").onclick = e => { e.stopPropagation(); shiftMonth(1); };
                dpPop.querySelector("#jp-dp-done").onclick = e => { e.stopPropagation(); dpPop.classList.remove("open"); };
                dpPop.querySelectorAll(".jp-dp-day").forEach(btn => {
                    btn.onclick = e => {
                        e.stopPropagation();
                        const picked = new Date(+btn.dataset.y, +btn.dataset.m, +btn.dataset.d);
                        dpYear = picked.getFullYear(); dpMonth = picked.getMonth();
                        if (!selectingEnd || !dpStart) { dpStart = dpEnd = picked; selectingEnd = true; }
                        else { if (picked < dpStart) { dpEnd = dpStart; dpStart = picked; } else dpEnd = picked; selectingEnd = false; }
                        syncDateRangeState(); renderCustomDatePicker();
                    };
                });
            };

            singleDateBtn.addEventListener("click", e => {
                e.stopPropagation();
                const ref = dpStart || new Date(y, m, d);
                dpYear = ref.getFullYear(); dpMonth = ref.getMonth();
                const willOpen = dpPop.classList.toggle("open");
                if (willOpen) {
                    const rect = singleDateBtn.getBoundingClientRect(), popW = 300, popH = 290;
                    dpPop.style.left = `${Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left))}px`;
                    dpPop.style.top = `${rect.bottom + 6 + popH < window.innerHeight ? rect.bottom + 6 : Math.max(12, rect.top - popH - 6)}px`;
                    renderCustomDatePicker();
                }
            });

            box.addEventListener("click", e => { if (!e.target.closest("#jp-dp-popover") && !e.target.closest("#jp-single-date-btn")) dpPop.classList.remove("open"); });
            nameInput.addEventListener("input", () => { if (nameInput.value.trim().toLowerCase() === "pto") { typeInput.value = "PTO"; syncBadges(); } });
            typeInput.addEventListener("input", () => { applyEconomicDefaultLocation(); syncBadges(); });
            typeInput.addEventListener("change", () => { applyEconomicDefaultLocation(); syncBadges(); });
            locInput.addEventListener("input", syncBadges);
            imgInput.addEventListener("input", syncAvatarPreview);

            box.querySelectorAll("input, textarea").forEach(el => {
                el.addEventListener("focus", syncClearButtons);
                el.addEventListener("blur", () => setTimeout(syncClearButtons, 0));
                el.addEventListener("input", syncClearButtons);
            });

            box.querySelectorAll(".jp-clear-btn").forEach(btn => {
                btn.addEventListener("mousedown", e => e.preventDefault());
                btn.onclick = e => {
                    e.stopPropagation();
                    const target = box.querySelector(`[name="${btn.dataset.clear}"]`);
                    if (!target) return;
                    target.value = "";
                    if (btn.dataset.clear === "imageUrl") syncAvatarPreview();
                    if (btn.dataset.clear === "type" || btn.dataset.clear === "location") syncBadges();
                    target.focus();
                    syncClearButtons();
                };
            });

            box.querySelector("#jp-crud-cancel").onclick = closeCrudModal;
            box.querySelector("#jp-crud-new")?.addEventListener("click", () => { editingId = null; render(); });
            box.querySelector("#jp-crud-delete")?.addEventListener("click", async () => { if (editingId) { await deleteHolidayRecord(editingId); closeCrudModal(); } });
            formEl.onsubmit = async e => {
                e.preventDefault();
                const data = Object.fromEntries(new FormData(e.target).entries());
                data.name = String(nameInput.value || data.name || "").trim();
                data.type = String(typeInput.value || data.type || "").trim();
                if (!editingId && data.type.toLowerCase() === "economic") {
                    locInput.value = "USA";
                }
                data.location = String(locInput.value || data.location || "").trim();
                data.dateRangeText = String(currentDateRangeText || dateStr).trim();
                if (data.name.toLowerCase() === "pto") data.type = "PTO";
                if (!data.name || !data.dateRangeText) return;
                if (editingId) await updateHolidayRecord(editingId, data); else await addHolidayRecord(data);
                closeCrudModal();
            };
            syncClearButtons();
        };

        render();
        crudModalEl.classList.add("open");
    }

    function renderDetailBox(holidays, absMFallback) {
        const detailEl = document.getElementById("jp-cal-detail");
        if (!detailEl) return;
        const list = Array.isArray(holidays) ? holidays : holidays ? [holidays] : [];
        if (list.length > 0) {
            detailEl.innerHTML = list.map((h, i) => `<div style="margin-bottom:${i < list.length - 1 ? "6px" : "0"}"><div class="jp-cal-detail-title">${h.icon ? `<i class="bi bi-${h.icon}"></i> ` : ""}${h.name} (${h.dateRangeText}${h.daysCount ? " • " + h.daysCount : ""})</div><div class="jp-cal-detail-meta">${h.note || ""}</div></div>`).join("");
            return;
        }
        const mAbs = typeof absMFallback === "number" ? absMFallback : currentAbsMonth;
        detailEl.innerHTML = `<div class="jp-cal-detail-title">${fmtMY(mAbs)}</div><div class="jp-cal-detail-meta">No holiday scheduled in this visible view. Click any date cell to add/edit.</div>`;
    }

    function buildMonthCard(absM) {
        const { y, m } = splitM(absM), block = document.createElement("div");
        block.className = "jp-month-block"; block.dataset.absMonth = String(absM); block.id = "jp-cal-m-" + absM;
        block.innerHTML = `<div class="jp-month-banner">${fmtFullMY(absM)}</div><div class="jp-cal-weekdays">${WEEKDAYS.map(w => `<div class="jp-cal-wd">${w}</div>`).join("")}</div>`;

        const gridEl = document.createElement("div"); gridEl.className = "jp-cal-grid";
        const leading = (new Date(y, m, 1).getDay() + 6) % 7, daysInM = new Date(y, m + 1, 0).getDate(), prevDays = new Date(y, m, 0).getDate(), cells = [];
        for (let i = leading - 1; i >= 0; i--) { const d = prevDays - i, pm = m === 0 ? 11 : m - 1, py = m === 0 ? y - 1 : y; cells.push({ y: py, m: pm, day: d, lunar: getLunarInfo(py, pm, d), muted: true, holidays: [] }); }
        for (let d = 1; d <= daysInM; d++) cells.push({ y, m, day: d, lunar: getLunarInfo(y, m, d), muted: false, holidays: holidaysByDate[dKey(y, m, d)] || [] });
        for (let t = 1; cells.length % 7 !== 0; t++) { const nm = m === 11 ? 0 : m + 1, ny = m === 11 ? y + 1 : y; cells.push({ y: ny, m: nm, day: t, lunar: getLunarInfo(ny, nm, t), muted: true, holidays: [] }); }

        cells.forEach(c => {
            const cell = document.createElement("div");
            const isToday = !c.muted && isTodayDate(c.y, c.m, c.day);
            cell.className = "jp-cal-cell" + (c.muted ? " is-muted" : "") + (isToday ? " is-today" : "");
            cell.innerHTML = `<div class="jp-cal-cell-top"><div class="jp-cal-daynum">${c.day}</div><div class="jp-cal-lunar${c.lunar.isNewMoon ? " is-new-moon" : ""}">${escAttr(c.lunar.shortLabel)}</div></div>`;
            if (!c.muted && c.holidays.length > 0) {
                const pH = c.holidays[0], bgImg = (c.holidays.find(it => it.imageUrl) || {}).imageUrl || "";
                cell.classList.add("is-holiday");
                cell.style.backgroundColor = pH.theme.bg; cell.style.color = pH.theme.fg;
                if (bgImg) { cell.classList.add("has-bg-img"); cell.style.backgroundImage = `url("${bgImg}")`; }
                const tag = document.createElement("div"); tag.className = "jp-cal-tag"; tag.innerHTML = c.holidays.map(it => (it.icon ? `<i class="bi bi-${it.icon}"></i> ` : "") + escAttr(it.name)).join(" • ");
                cell.appendChild(tag);
                cell.addEventListener("mouseenter", () => { userHoveredDetail = true; renderDetailBox(c.holidays, absM); });
            }
            cell.addEventListener("click", e => {
                e.stopPropagation();
                userHoveredDetail = true;
                if (c.holidays.length) renderDetailBox(c.holidays, absM);
                openCellCrudModal(c.y, c.m, c.day);
            });
            gridEl.appendChild(cell);
        });
        block.appendChild(gridEl);
        return block;
    }

    function appendAbsMonth(absM) { const sa = document.getElementById("jp-cal-scroll-area"); if (sa && !loadedAbsMonths.includes(absM)) { loadedAbsMonths.push(absM); sa.appendChild(buildMonthCard(absM)); } }
    function appendNextAbsMonth() { const maxA = allMonths().at(-1), last = loadedAbsMonths.at(-1); if (!loadedAbsMonths.length) { appendAbsMonth(currentAbsMonth); if (maxA === undefined || currentAbsMonth < maxA) appendAbsMonth(currentAbsMonth + 1); } else if (maxA === undefined || last < maxA) appendAbsMonth(last + 1); }
    function findHolidayInAbsMonth(absM) { const { y, m } = splitM(absM), days = new Date(y, m + 1, 0).getDate(); for (let d = 1; d <= days; d++) { const l = holidaysByDate[dKey(y, m, d)]; if (l?.length) return l; } return null; }
    function refreshRenderedMonths() { const sa = document.getElementById("jp-cal-scroll-area"); if (!sa) return; const prevScroll = sa.scrollTop, toRender = loadedAbsMonths.length ? loadedAbsMonths.slice() : [currentAbsMonth, currentAbsMonth + 1]; loadedAbsMonths = []; sa.innerHTML = ""; toRender.forEach(appendAbsMonth); sa.scrollTop = prevScroll; if (holidaysLoaded && !userHoveredDetail) syncPickerAndDetailWithScroll(); }
    function goToAbsMonth(targetAbsM) { const all = allMonths(), minA = all[0] ?? targetAbsM, maxA = all.at(-1) ?? targetAbsM, target = Math.max(minA, Math.min(maxA, targetAbsM)), sa = document.getElementById("jp-cal-scroll-area"); setActiveMonthUI(target); if (loadedAbsMonths.includes(target)) { if (target === loadedAbsMonths.at(-1) && target < maxA) appendAbsMonth(target + 1); } else { loadedAbsMonths = []; for (let m = target; m <= Math.min(maxA, target + 1); m++) appendAbsMonth(m); } const el = document.getElementById("jp-cal-m-" + target); if (el && sa) sa.scrollTop = getTop(el, sa); if (holidaysLoaded) { userHoveredDetail = false; renderDetailBox(findHolidayInAbsMonth(target), target); } }
    function syncPickerAndDetailWithScroll() { const sa = document.getElementById("jp-cal-scroll-area"); if (!sa) return; const blocks = Array.from(sa.querySelectorAll(".jp-month-block")); if (!blocks.length) return; const viewTop = sa.scrollTop, viewBottom = viewTop + sa.clientHeight; let activeBlock = blocks[0]; for (const b of blocks) if (getTop(b, sa) <= viewTop + Math.min(80, 0.25 * sa.clientHeight)) activeBlock = b; const absM = parseInt(activeBlock.dataset.absMonth, 10); setActiveMonthUI(absM); if (holidaysLoaded && !userHoveredDetail) { let visibleHoliday = null; for (const cell of sa.querySelectorAll(".jp-cal-cell.is-holiday")) { const cardEl = cell.closest(".jp-month-block"), cTop = (cardEl ? getTop(cardEl, sa) : 0) + cell.offsetTop; if (cTop + cell.offsetHeight >= viewTop + 8 && cTop <= viewBottom - 8) { const cellAbsM = cardEl ? parseInt(cardEl.dataset.absMonth, 10) : absM, { y, m } = splitM(cellAbsM), dayNum = parseInt(cell.querySelector(".jp-cal-daynum")?.textContent || "0", 10), list = holidaysByDate[dKey(y, m, dayNum)]; if (list?.length) { visibleHoliday = { holidays: list, absM: cellAbsM }; break; } } } renderDetailBox(visibleHoliday ? visibleHoliday.holidays : findHolidayInAbsMonth(absM), visibleHoliday ? visibleHoliday.absM : absM); } }
    function openPopup() { ensurePopup().classList.add("open"); refreshReminderUI(); syncTodayJpStyle(); if (!loadedAbsMonths.length) loadedAbsMonths = [currentAbsMonth, currentAbsMonth + 1]; setActiveMonthUI(loadedAbsMonths[0]); refreshRenderedMonths(); if (!holidaysLoaded) fetchHolidayCSV(); }
    function closePopup() { if (modalEl) modalEl.classList.remove("open"); }

    function initTodayJpWidget() {
        ensurePopup();
        syncTodayJpStyle();
        const trigger = document.getElementById("today-jp");
        if (trigger) {
            trigger.style.cursor = "pointer";
            trigger.addEventListener("click", e => {
                e.stopPropagation();
                openPopup();
            });
        }
        if (!holidaysLoaded) {
            fetchHolidayCSV();
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initTodayJpWidget, { once: true });
    } else {
        initTodayJpWidget();
    }
})();

    function renderWorldMarketWidget(){const host=document.getElementById("watchlist-view-world-mode");if(host){if(!document.getElementById("tv-world-market-summary-mod")){const script=document.createElement("script");script.id="tv-world-market-summary-mod",script.type="module",script.src="https://widgets.tradingview-widget.com/w/en/tv-world-market-summary.js",document.head.appendChild(script)}host.dataset.worldMounted||(host.dataset.worldMounted="1",host.innerHTML='<tv-world-market-summary theme="dark" hide-legend style="display: block; width: 100%; height: 360px;"></tv-world-market-summary>'),requestAnimationFrame(()=>window.dispatchEvent(new Event("resize")))}}
    window.switchWatchlistView=function(mode){const views={heatmap:{el:document.getElementById("watchlist-view-heatmap-mode"),display:"grid"},world:{el:document.getElementById("watchlist-view-world-mode"),display:"block"},table:{el:document.getElementById("watchlist-view-table-mode"),display:"block"}},buttons={heatmap:document.getElementById("btn-watchlist-heatmap"),world:document.getElementById("btn-watchlist-world"),table:document.getElementById("btn-watchlist-table")};const both=window.innerWidth>=481&&("heatmap"===mode||"world"===mode);Object.entries(views).forEach(([key,cfg])=>{cfg.el&&(cfg.el.style.display=key===mode||both&&("heatmap"===key||"world"===key)?cfg.display:"none")}),Object.entries(buttons).forEach(([key,btn])=>{if(!btn)return;const active=key===mode||both&&("heatmap"===key||"world"===key);btn.style.background=active?"#374151":"transparent",btn.style.color=active?"#ffffff":"#94a3b8"}),("world"===mode||both)&&renderWorldMarketWidget()};


    
    !function(){function applyAllSplitLayouts(){(function(){var bigWrap=document.querySelector(".big-wrap"),rightSlot=document.getElementById("exp-split-right"),ringsWrap=document.getElementById("rings-wrap"),spendingView=document.getElementById("budget-view-subcategory"),budgetCard=document.querySelector(".budget-card"),slideZero=document.getElementById("slide-0");if(bigWrap&&rightSlot&&spendingView&&slideZero){var tabBtn,shouldSplit=(tabBtn=document.getElementById("tab-btn-0"),window.innerWidth>480&&window.innerWidth<1100&&!!tabBtn&&tabBtn.classList.contains("active")),isSplit=bigWrap.classList.contains("expense-split");if(shouldSplit&&!isSplit){bigWrap.classList.add("expense-split"),ringsWrap&&rightSlot.appendChild(ringsWrap),rightSlot.appendChild(spendingView);var recentBtn=budgetCard&&budgetCard.querySelector(".budget-subtabs .budget-subtab:first-child");if(recentBtn&&recentBtn.classList.contains("active")){var detailBtn=budgetCard.querySelector(".budget-subtabs .budget-subtab:nth-child(1)");detailBtn&&detailBtn.click()}}else!shouldSplit&&isSplit&&(bigWrap.classList.remove("expense-split"),slideZero&&ringsWrap&&slideZero.insertBefore(ringsWrap,slideZero.firstChild),spendingView&&budgetCard&&budgetCard.appendChild(spendingView))}})(),function(){var bigWrap=document.querySelector(".big-wrap"),rightSlot=document.getElementById("ovw-split-right"),walletView=document.getElementById("budget-view-wallet"),budgetCard=document.querySelector("#ca-wrap .budget-card");if(bigWrap&&rightSlot&&walletView&&budgetCard){var tabBtn,shouldSplit=(tabBtn=document.getElementById("tab-btn-1"),window.innerWidth>480&&window.innerWidth<1100&&!!tabBtn&&tabBtn.classList.contains("active")),isSplit=bigWrap.classList.contains("wallet-split");if(shouldSplit&&!isSplit){bigWrap.classList.add("wallet-split"),rightSlot.appendChild(walletView);var walletBtn=budgetCard.querySelector('[data-tabgroup="wallet-fire"] .budget-subtab-v2:first-child');if(walletBtn&&walletBtn.classList.contains("active")){var fireBtn=budgetCard.querySelector('[data-tabgroup="wallet-fire"] .budget-subtab-v2:last-child');fireBtn&&fireBtn.click()}}else if(!shouldSplit&&isSplit){bigWrap.classList.remove("wallet-split"),budgetCard.insertBefore(walletView,budgetCard.querySelector("#budget-view-fire")||null);var fireBtnBack=budgetCard.querySelector('[data-tabgroup="wallet-fire"] .budget-subtab-v2:last-child');if(fireBtnBack&&fireBtnBack.classList.contains("active")){var walletBtnBack=budgetCard.querySelector('[data-tabgroup="wallet-fire"] .budget-subtab-v2:first-child');walletBtnBack&&walletBtnBack.click()}}}}(),function(){var bigWrap=document.querySelector(".big-wrap"),rightSlot=document.getElementById("port-split-right"),portfolioView=document.getElementById("budget-view-portfolio"),budgetCard=document.querySelector("#slide-2 .budget-card");if(bigWrap&&rightSlot&&portfolioView&&budgetCard){var tabBtn,shouldSplit=(tabBtn=document.getElementById("tab-btn-2"),window.innerWidth>480&&window.innerWidth<1100&&!!tabBtn&&tabBtn.classList.contains("active")),isSplit=bigWrap.classList.contains("portfolio-split");if(shouldSplit&&!isSplit){bigWrap.classList.add("portfolio-split"),rightSlot.appendChild(portfolioView);var portfolioBtn=budgetCard.querySelector('[data-tabgroup="portfolio-btc"] .budget-subtab-v2:first-child');if(portfolioBtn&&portfolioBtn.classList.contains("active")){var btcBtn=budgetCard.querySelector('[data-tabgroup="portfolio-btc"] .budget-subtab-v2:last-child');btcBtn&&btcBtn.click()}}else if(!shouldSplit&&isSplit){bigWrap.classList.remove("portfolio-split");var btcView=document.getElementById("budget-view-btc");btcView&&btcView.parentNode===budgetCard?budgetCard.insertBefore(portfolioView,btcView):budgetCard.appendChild(portfolioView);var btcBtnBack=budgetCard.querySelector('[data-tabgroup="portfolio-btc"] .budget-subtab-v2:last-child');if(btcBtnBack&&btcBtnBack.classList.contains("active")){var portfolioBtnBack=budgetCard.querySelector('[data-tabgroup="portfolio-btc"] .budget-subtab-v2:first-child');portfolioBtnBack&&portfolioBtnBack.click()}}}}()}var applyTimer,resizeTimer,tabBarObserverTarget=document.getElementById("tab-bar")||document.getElementById("tab-btn-group")||document.body;new MutationObserver(function(){clearTimeout(applyTimer),applyTimer=setTimeout(applyAllSplitLayouts,0)}).observe(tabBarObserverTarget,{attributes:!0,attributeFilter:["class"],subtree:!0}),window.addEventListener("resize",function(){clearTimeout(resizeTimer),resizeTimer=setTimeout(applyAllSplitLayouts,100)}),document.addEventListener("DOMContentLoaded",applyAllSplitLayouts),applyAllSplitLayouts()}();
    function switchBudgetTab(e,t){var a=e.closest(".budget-card")||e.closest(".slide")||document,group=e.closest("[data-tabgroup]"),groupKey=group?group.getAttribute("data-tabgroup"):null;a.querySelectorAll(".budget-subtab, .budget-subtab-v2, .tab-btn:not(#tab-btn-x)").forEach(function(el){el.classList.remove("active")}),e.classList.add("active"),a.querySelectorAll(".budget-tab-content").forEach(function(el){el.style.display="none"});var c=a.querySelector("#portfolio-view-"+t)||a.querySelector("#budget-view-"+t);c&&(c.style.display="block"),groupKey?localStorage.setItem("active_budget_subtab_"+groupKey,t):localStorage.setItem("active_budget_subtab",t),e.id&&localStorage.setItem("active_regular_tab_id",e.id);var card=document.getElementById("card"),chartBtn=document.getElementById("tab-btn-x");card&&chartBtn&&("none"!==card.style.display&&"none"!==getComputedStyle(card).display&&"0px"!==card.style.maxHeight?chartBtn.classList.add("active"):chartBtn.classList.remove("active")),window.travelPanelSide&&window.travelPanelSide("travel"===t&&!!document.getElementById("panel-detail")&&document.getElementById("panel-detail").classList.contains("active")),"subcategory"===t&&"function"==typeof renderSubcategoryBreakdown?renderSubcategoryBreakdown():"watchlist"===t&&"function"==typeof fetchWatchlistData?fetchWatchlistData():"portfolio"===t&&restoreBudgetSubtab("portfolio-group","watchlist")}function restoreBudgetSubtab(groupKey,defaultTab){var groupEl=document.querySelector('[data-tabgroup="'+groupKey+'"]');if(groupEl){var storageKey="active_budget_subtab_"+groupKey,savedSubtab=localStorage.getItem(storageKey)||defaultTab,targetBtn=groupEl.querySelector(`.budget-subtab[onclick*="'${savedSubtab}'"], .budget-subtab-v2[onclick*="'${savedSubtab}'"]`);targetBtn&&switchBudgetTab(targetBtn,savedSubtab)}}document.addEventListener("DOMContentLoaded",function(){var savedSubtabV1=localStorage.getItem("active_budget_subtab")||"spending",targetBtnV1=document.querySelector(`.budget-subtab[onclick*="'${savedSubtabV1}'"], .budget-subtab-v2[onclick*="'${savedSubtabV1}'"]`);if(targetBtnV1)switchBudgetTab(targetBtnV1,savedSubtabV1);else{var defaultBtn=document.querySelector(".budget-subtab, .budget-subtab-v2");defaultBtn&&switchBudgetTab(defaultBtn,"spending")}restoreBudgetSubtab("wallet-fire","wallet"),restoreBudgetSubtab("portfolio-btc","portfolio"),restoreBudgetSubtab("portfolio-group","watchlist");var chartBtn=document.getElementById("tab-btn-x"),card=document.getElementById("card");chartBtn&&card&&(card.style.overflow="hidden",card.style.transition="max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.3s ease-in-out, transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)","shown"===(localStorage.getItem("tab-btn-x-card-state")||"shown")?(chartBtn.classList.add("active"),card.style.display="block",card.style.maxHeight="1000px",card.style.opacity="1",card.style.transform="translateY(0)"):(chartBtn.classList.remove("active"),card.style.display="none",card.style.maxHeight="0px",card.style.opacity="0",card.style.transform="translateY(-12px)"),chartBtn.addEventListener("click",function(e){e.stopPropagation(),"none"===card.style.display||"none"===getComputedStyle(card).display||"0px"===card.style.maxHeight?(card.style.display="block",card.style.maxHeight="0px",card.style.opacity="0",card.style.transform="translateY(-12px)",card.offsetHeight,card.style.maxHeight="1000px",card.style.opacity="1",card.style.transform="translateY(0)",this.classList.add("active"),localStorage.setItem("tab-btn-x-card-state","shown")):(card.style.maxHeight="0px",card.style.opacity="0",card.style.transform="translateY(-12px)",this.classList.remove("active"),setTimeout(function(){"0px"===card.style.maxHeight&&(card.style.display="none")},400),localStorage.setItem("tab-btn-x-card-state","hidden"));var savedId=localStorage.getItem("active_regular_tab_id"),activeBtn=(savedId?document.getElementById(savedId):null)||targetBtnV1||document.querySelector(".budget-subtab, .budget-subtab-v2, .tab-btn:not(#tab-btn-x)");activeBtn&&(window.innerWidth<=480||null==activeBtn.getAttribute("data-idx")||String(activeBtn.getAttribute("data-idx"))===String(currentTab))&&activeBtn.classList.add("active"),"block"===card.style.display&&"function"==typeof loadBalanceHistoryTC&&loadBalanceHistoryTC()})),document.querySelectorAll(".tab-btn").forEach(function(btn){btn.addEventListener("click",function(){"tab-btn-x"!==this.id&&(document.querySelectorAll(".tab-btn:not(#tab-btn-x)").forEach(function(otherBtn){otherBtn.classList.remove("active")}),this.classList.add("active"),this.id&&localStorage.setItem("active_regular_tab_id",this.id),card&&chartBtn&&("none"!==card.style.display&&"none"!==getComputedStyle(card).display&&"0px"!==card.style.maxHeight?chartBtn.classList.add("active"):chartBtn.classList.remove("active")))})})}),
    function(){var tabOrdersByGroup={"wallet-fire":["wallet","fire", "pit"],"portfolio-btc":["portfolio","btc"],"portfolio-group":["watchlist","tradingview","portfolio"]},startX=0,startY=0,isSwiping=!1,mouseDown=!1,activeCard=null,activeGroup=null;function goToTab(card,tabName){var btn=card.querySelector(`.budget-subtab[onclick*="'${tabName}'"], .budget-subtab-v2[onclick*="'${tabName}'"]`);btn&&switchBudgetTab(btn,tabName)}function handleSwipeEnd(card,groupEl,dx){var groupKey=groupEl.getAttribute("data-tabgroup"),tabOrder=tabOrdersByGroup[groupKey];var bwSplit=document.querySelector(".big-wrap");if(tabOrder&&bwSplit&&window.innerWidth>480){if("wallet-fire"===groupKey&&bwSplit.classList.contains("wallet-split"))tabOrder=tabOrder.filter(function(x){return"wallet"!==x});else if("portfolio-btc"===groupKey&&bwSplit.classList.contains("portfolio-split"))tabOrder=tabOrder.filter(function(x){return"portfolio"!==x})}if(tabOrder){var currentTab=function(card){var activeBtn=card.querySelector(".budget-subtab.active, .budget-subtab-v2.active");if(!activeBtn)return null;var match=activeBtn.getAttribute("onclick").match(/'([^']+)'/);return match?match[1]:null}(groupEl)||tabOrder[0],currentIndex=tabOrder.indexOf(currentTab),len=tabOrder.length;currentIndex>=0&&(dx<-50?goToTab(card,tabOrder[(currentIndex+1)%len]):dx>50&&goToTab(card,tabOrder[(currentIndex-1+len)%len]))}}function findTabGroupEl(card){return card.querySelector("[data-tabgroup]")}document.addEventListener("touchstart",function(e){var card=e.target.closest(".budget-card");if(card){var groupEl=findTabGroupEl(card);groupEl&&(activeCard=card,activeGroup=groupEl,startX=e.touches[0].clientX,startY=e.touches[0].clientY,isSwiping=!0)}},{passive:!0}),document.addEventListener("touchmove",function(e){if(isSwiping&&activeCard){var dx=e.touches[0].clientX-startX,dy=e.touches[0].clientY-startY;Math.abs(dy)>Math.abs(dx)&&(isSwiping=!1)}},{passive:!0}),document.addEventListener("touchend",function(e){if(isSwiping&&activeCard&&activeGroup){var dx=e.changedTouches[0].clientX-startX;handleSwipeEnd(activeCard,activeGroup,dx),isSwiping=!1,activeCard=null,activeGroup=null}}),document.addEventListener("mousedown",function(e){var card=e.target.closest(".budget-card");if(card){var groupEl=findTabGroupEl(card);groupEl&&(activeCard=card,activeGroup=groupEl,startX=e.clientX,startY=e.clientY,mouseDown=!0,isSwiping=!0)}}),document.addEventListener("mousemove",function(e){if(mouseDown&&isSwiping&&activeCard){var dx=e.clientX-startX,dy=e.clientY-startY;Math.abs(dy)>Math.abs(dx)&&(isSwiping=!1)}}),document.addEventListener("mouseup",function(e){if(mouseDown){if(isSwiping&&activeCard&&activeGroup){var dx=e.clientX-startX;handleSwipeEnd(activeCard,activeGroup,dx)}mouseDown=!1,isSwiping=!1,activeCard=null,activeGroup=null}})}();

    updateMarketStatusDot();fetchForexNavBalance();initFinancialBreakdown();
    loadBalanceHistoryTC();restoreBudgetSubtab();updateBalanceVisibility();
    fetchOrderSheetCSV();loadTransactionHistory();loadSubscriptions();loadData();loadTravelData();

    loadRecent();fetchSheetCSV();
    loadCycles();initFullyAutomatedTimeline();loadFIRE();
    setInterval(loadRecent,60000);
    setInterval(loadTransactionHistory,60000);
    setInterval(loadBalanceHistoryTC,60000);
    setInterval(fetchOrderSheetCSV,60000);
    setInterval(updateMarketStatusDot, 60000);
