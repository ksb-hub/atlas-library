#!/usr/bin/env node
// build-atlas-html.mjs — Library(책장)를 자기완결형 HTML 한 장으로 컴파일.
// 레이아웃: 좌측 목록 바(최근+섹터→책) / 우측 = 선택한 책 내용만. + 마인드맵 뷰.
// 산출물: atlas-library.html (+ publish/index.html). 의존성 없음, 오프라인.
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ATLAS_DIR = dirname(fileURLToPath(import.meta.url));
const LIB_DIR = join(ATLAS_DIR, "Library");
const OUT = join(ATLAS_DIR, "atlas-library.html");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function parseFront(md) {
  const fm = {}; let body = md;
  if (md.startsWith("---")) {
    const end = md.indexOf("\n---", 3);
    if (end !== -1) {
      const block = md.slice(3, end);
      body = md.slice(md.indexOf("\n", end + 1) + 1);
      for (const line of block.split(/\r?\n/)) { const m = line.match(/^\s*([A-Za-z_]+)\s*:\s*(.*)$/); if (m) fm[m[1]] = m[2].trim(); }
    }
  }
  return { fm, body };
}
function inline(t) {
  t = esc(t);
  t = t.replace(/`([^`]+)`/g, (_, c) => "<code>" + c + "</code>");
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  t = t.replace(/\[\[([^\]]+)\]\]/g, (_, c) => '<span class="wl">' + c.split("|").pop() + "</span>");
  t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  return t;
}
function mdToHtml(md) {
  const lines = md.split(/\r?\n/); const out = []; let i = 0; const F = "``" + "`";
  while (i < lines.length) {
    let line = lines[i];
    if (line.trim().startsWith(F)) { const buf = []; i++; while (i < lines.length && !lines[i].trim().startsWith(F)) buf.push(lines[i++]); i++; out.push("<pre><code>" + esc(buf.join("\n")) + "</code></pre>"); continue; }
    if (line.includes("|") && lines[i + 1] && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1])) {
      const rows = []; while (i < lines.length && lines[i].includes("|")) rows.push(lines[i++]);
      const cells = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const head = cells(rows[0]); const body = rows.slice(2).map(cells);
      let t = "<table><thead><tr>" + head.map((h) => "<th>" + inline(h) + "</th>").join("") + "</tr></thead><tbody>";
      for (const r of body) t += "<tr>" + r.map((c) => "<td>" + inline(c) + "</td>").join("") + "</tr>";
      out.push(t + "</tbody></table>"); continue;
    }
    let m = line.match(/^(#{1,6})\s+(.*)$/);
    if (m) { out.push("<h" + m[1].length + ">" + inline(m[2]) + "</h" + m[1].length + ">"); i++; continue; }
    if (/^\s*---+\s*$/.test(line)) { out.push("<hr>"); i++; continue; }
    if (/^\s*>/.test(line)) { const buf = []; while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, "")); out.push("<blockquote>" + inline(buf.join(" ")) + "</blockquote>"); continue; }
    if (/^\s*[-*]\s+/.test(line)) { const buf = []; while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) buf.push(lines[i++].replace(/^\s*[-*]\s+/, "")); out.push("<ul>" + buf.map((b) => "<li>" + inline(b) + "</li>").join("") + "</ul>"); continue; }
    if (/^\s*\d+\.\s+/.test(line)) { const buf = []; while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) buf.push(lines[i++].replace(/^\s*\d+\.\s+/, "")); out.push("<ol>" + buf.map((b) => "<li>" + inline(b) + "</li>").join("") + "</ol>"); continue; }
    if (line.trim() === "") { i++; continue; }
    const buf = [line]; i++;
    while (i < lines.length && lines[i].trim() !== "" && !/^\s*(#{1,6}\s|[-*]\s|\d+\.\s|>|---)/.test(lines[i]) && !lines[i].trim().startsWith(F) && !lines[i].includes("|")) buf.push(lines[i++]);
    out.push("<p>" + inline(buf.join(" ")) + "</p>");
  }
  return out.join("\n");
}
const readMd = (p) => { try { return readFileSync(p, "utf8"); } catch { return ""; } };
const STATUSES = ["champion", "live", "dead", "provisional", "guide"];
const stClass = (s) => "st-" + (STATUSES.includes(String(s || "").toLowerCase()) ? String(s).toLowerCase() : "guide");

// ---- 스캔 ----
const sectors = [];
if (existsSync(LIB_DIR)) {
  const dirs = readdirSync(LIB_DIR).filter((d) => { try { return statSync(join(LIB_DIR, d)).isDirectory(); } catch { return false; } }).sort();
  for (const dname of dirs) {
    const sdir = join(LIB_DIR, dname);
    const files = readdirSync(sdir).filter((f) => f.endsWith(".md") && !f.startsWith("_") && !f.endsWith(".log.md")).sort();
    const books = [];
    for (const f of files) {
      const { fm, body } = parseFront(readMd(join(sdir, f)));
      const _lm = body.match(/^##\s+진행 (?:일기|로그)/m); const _li = _lm ? _lm.index : -1;
      const mainBody = _li >= 0 ? body.slice(0, _li) : body;
      const logRaw = _li >= 0 ? body.slice(_li) : "";
      const logEntries = [...logRaw.matchAll(/^\s*-\s+\*\*(\d{4}-\d{2}-\d{2})\*\*\s*(.*)$/gm)].map((m) => ({ date: m[1], text: m[2].trim() }));
      const dates = logEntries.map((e) => e.date).sort();
      const links = [...body.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1].split("|")[0].trim());
      books.push({
        id: "bk-" + sectors.length + "-" + books.length,
        title: fm.title || f.replace(/\.md$/, "").replace(/^\d+\s*-\s*/, ""),
        status: fm.status || "", summary: fm.summary || "",
        updated: dates.length ? dates[dates.length - 1] : "", links, logCount: logEntries.length, logEntries, html: mdToHtml(mainBody),
      });
    }
    if (books.length) sectors.push({ name: dname.replace(/^\d+\s*-\s*/, ""), books });
  }
}
if (sectors.length === 0) sectors.push({ name: "비어 있음", books: [{ id: "empty", title: "아직 책이 없습니다", status: "", summary: "", updated: "", links: [], logCount: 0, html: "<p>summit-search / refine-loop 을 한 번 돌리면 첫 책이 꽂힙니다.</p>" }] });

const allBooks = sectors.flatMap((s) => s.books.map((b) => ({ ...b, sector: s.name })));
const idByTitle = {}; allBooks.forEach((b) => (idByTitle[b.title] = b.id));
const recent = [...allBooks].filter((b) => b.updated).sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 6);
const defaultId = (recent[0] || allBooks[0] || { id: "" }).id;

// ---- 그래프 ----
const SECPAL = ["#6c5ce7", "#1f9d55", "#b9822a", "#3d7edb", "#c0392b", "#0f9d9d"];
const nodes = [], edges = [];
sectors.forEach((s, si) => {
  const secId = "sec-" + si, col = SECPAL[si % SECPAL.length];
  nodes.push({ id: secId, label: s.name, type: "sector", color: col, r: 11 });
  s.books.forEach((b) => {
    nodes.push({ id: b.id, label: b.title, type: "book", color: col, r: 5 + Math.min(b.logCount, 8) });
    edges.push({ a: secId, b: b.id, kind: "sector" });
  });
});
allBooks.forEach((b) => b.links.forEach((t) => {
  let tid = idByTitle[t];
  if (!tid) for (const [ti, id] of Object.entries(idByTitle)) { if (ti.includes(t) || t.includes(ti)) { tid = id; break; } }
  if (tid && tid !== b.id) edges.push({ a: b.id, b: tid, kind: "link" });
}));

const built = new Date().toISOString().slice(0, 16).replace("T", " ");
const stClassName = (s) => stClass(s);
const dot = (s) => '<span class="dot ' + stClassName(s) + '"></span>';
const badge = (s) => s ? '<span class="badge ' + stClassName(s) + '">' + esc(s) + "</span>" : "";
const dataT = (b) => esc(b.title + " " + b.summary + " " + b.sector);
function timelineHtml(entries){
  if(!entries||!entries.length) return "";
  const sorted=[...entries].sort((a,b)=>b.date.localeCompare(a.date));
  const ds=entries.map((e)=>e.date).sort();
  const range=ds.length>1?ds[0]+" \u2192 "+ds[ds.length-1]:ds[0];
  let items="";
  sorted.forEach((e,i)=>{ const safe=/\uc138\ubd80 \ube44\uacf5\uac1c/.test(e.text); items+='<li class="tl-item'+(i>=8?" tl-more":"")+(safe?" tl-safe":"")+'"><span class="tl-dot"></span><time class="tl-date">'+esc(e.date)+'</time><div class="tl-txt">'+inline(e.text)+'</div></li>'; });
  const more=sorted.length>8?'<button class="tl-toggle" data-tl>\uc774\uc804 \uae30\ub85d '+(sorted.length-8)+'\uac1c \ub354\ubcf4\uae30</button>':"";
  return '<section class="timeline"><div class="tl-head"><span class="tl-h">\uc9c4\ud589 \uc77c\uae30</span><span class="tl-meta">'+entries.length+'\uac1c \uae30\ub85d \u00b7 '+esc(range)+'</span></div><ol class="tl">'+items+'</ol>'+more+'</section>';
}

// 좌측: 최근 + 섹터→책
let recentHtml = "";
for (const b of recent) recentHtml += '<a class="row" data-book="' + b.id + '" data-t="' + dataT(b) + '">' + dot(b.status) + '<span class="rl">' + esc(b.title) + '</span><span class="rd">' + esc(b.updated) + '</span></a>';
let navHtml = "";
for (const s of sectors) {
  navHtml += '<div class="navsec"><div class="navsec-t">' + esc(s.name) + "</div>";
  for (const b of s.books) navHtml += '<a class="row" data-book="' + b.id + '" data-t="' + dataT(b) + '">' + dot(b.status) + '<span class="rl">' + esc(b.title) + '</span>' + (b.updated ? '<span class="rd">' + esc(b.updated) + '</span>' : "") + '</a>';
  navHtml += "</div>";
}

// 우측: 책 본문(하나만 표시) + 마인드맵
let reader = "";
for (const s of sectors) for (const b of s.books) {
  reader += '<article class="book" id="' + b.id + '"><div class="book-meta"><span class="sec-tag">' + esc(s.name) + "</span>" + badge(b.status) + (b.updated ? '<span class="upd">최근 ' + esc(b.updated) + "</span>" : "") + "</div>" +
    '<h1 class="book-h">' + esc(b.title) + "</h1>" + (b.summary ? '<p class="book-sum">' + esc(b.summary) + "</p>" : "") + b.html + timelineHtml(b.logEntries) + "</article>";
}

const ATLAS_DATA = JSON.stringify({ nodes, edges }).replace(/</g, "\\u003c");

const ICON_LIB = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 19a2 2 0 0 1 2 -2h6a2 2 0 0 1 2 2M3 19v-13a2 2 0 0 1 2 -2h6a2 2 0 0 1 2 2v13M13 19a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2M13 19v-13a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v13"/></svg>';
const ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.5 -4.5"/></svg>';
const ICON_MAP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="2.4"/><circle cx="18" cy="7" r="2.4"/><circle cx="12" cy="17" r="2.4"/><path d="M8 7l8 0.5M7.5 8l4 7M16.5 9l-4 6.5"/></svg>';

const CSS = `
:root{
  --surface-0:#f7f5f0;--surface-1:#ffffff;--surface-2:#ffffff;
  --text-primary:#201c16;--text-secondary:#6b645b;--text-muted:#9a9389;
  --border:rgba(30,24,14,.09);--border-strong:rgba(30,24,14,.17);
  --accent:#5b4fd6;--accent-text:#4b40b3;--accent-bg:rgba(91,79,214,.10);
  --code-bg:#f1eef9;--pre-bg:#1e1b2e;--pre-ink:#e7e2ff;--radius:10px;
  --st-champion:#1f9d55;--st-live:#6c5ce7;--st-dead:#c0392b;--st-provisional:#b9822a;--st-guide:#7d766c;
}
@media (prefers-color-scheme:dark){:root{
  --surface-0:#16140f;--surface-1:#211d16;--surface-2:#26221a;
  --text-primary:#f2ede4;--text-secondary:#b4ada1;--text-muted:#847d70;
  --border:rgba(255,255,255,.10);--border-strong:rgba(255,255,255,.20);
  --accent:#a99cff;--accent-text:#bcb2ff;--accent-bg:rgba(169,156,255,.14);
  --code-bg:#2b2640;--pre-bg:#121019;--pre-ink:#e7e2ff;
  --st-champion:#4ccf8a;--st-live:#a99cff;--st-dead:#f0837a;--st-provisional:#e0b667;--st-guide:#a8a196;
}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;background:var(--surface-0);color:var(--text-primary);line-height:1.7;-webkit-font-smoothing:antialiased}
.app{display:grid;grid-template-columns:300px 1fr;min-height:100vh}
aside{position:sticky;top:0;height:100vh;overflow:auto;border-right:1px solid var(--border);padding:18px 14px;background:var(--surface-1)}
.brand{display:flex;align-items:center;gap:9px;margin:0 0 14px}
.brand svg{width:21px;height:21px;color:var(--accent)}.brand h1{font-size:15px;font-weight:500;margin:0}
.search{position:relative;margin-bottom:12px}
.search svg{position:absolute;left:11px;top:50%;transform:translateY(-50%);width:15px;height:15px;color:var(--text-muted)}
#q{width:100%;padding:9px 12px 9px 34px;border:1px solid var(--border);border-radius:var(--radius);font-size:16px;background:var(--surface-2);color:var(--text-primary)}
#q:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-bg)}
.viewbtn{display:flex;align-items:center;gap:8px;width:100%;padding:9px 11px;margin-bottom:14px;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface-2);color:var(--text-primary);text-decoration:none;font-size:13.5px;cursor:pointer;transition:.12s}
.viewbtn svg{width:17px;height:17px;color:var(--accent)}
.viewbtn:hover,.viewbtn.active{background:var(--accent-bg);color:var(--accent-text);border-color:var(--accent)}
.navsec-t{font-size:11px;text-transform:uppercase;letter-spacing:.6px;color:var(--text-muted);margin:14px 6px 6px}
.recent{border-bottom:1px solid var(--border);padding-bottom:8px}
.row{display:flex;align-items:center;gap:8px;padding:7px 9px;border-radius:7px;color:var(--text-secondary);text-decoration:none;font-size:13px;cursor:pointer;transition:.1s}
.row:hover{background:var(--accent-bg)}
.row.active{background:var(--accent-bg);color:var(--accent-text);font-weight:500}
.row.hide{display:none}
.rl{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rd{font-size:10.5px;color:var(--text-muted);flex:none}
.dot{width:7px;height:7px;border-radius:50%;flex:none;background:var(--sc,var(--st-guide))}
.st-champion{--sc:var(--st-champion)}.st-live{--sc:var(--st-live)}.st-dead{--sc:var(--st-dead)}.st-provisional{--sc:var(--st-provisional)}.st-guide{--sc:var(--st-guide)}
main{position:relative;min-width:0}
#reader{padding:34px 46px;max-width:840px}
.book{display:none}.book.active{display:block;animation:fade .18s ease}
@keyframes fade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.book-meta{display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap}
.sec-tag{font-size:11px;color:var(--accent-text);background:var(--accent-bg);padding:2px 10px;border-radius:999px}
.upd{font-size:11px;color:var(--text-muted)}
.badge{display:inline-block;font-size:10.5px;font-weight:500;padding:2px 9px;border-radius:999px;text-transform:uppercase;letter-spacing:.4px;color:color-mix(in srgb,var(--sc) 66%,var(--text-primary));background:color-mix(in srgb,var(--sc) 16%,transparent);border:1px solid color-mix(in srgb,var(--sc) 30%,transparent)}
.book-h{font-size:25px;font-weight:500;margin:4px 0 8px}.book-sum{color:var(--text-secondary);margin:0 0 16px;font-size:15px}
h2,h3{font-weight:500}h2{font-size:18px;margin-top:26px}h3{font-size:16px;margin-top:22px}p{margin:12px 0}
code{background:var(--code-bg);padding:1.5px 6px;border-radius:5px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.87em}
pre{background:var(--pre-bg);color:var(--pre-ink);padding:15px 17px;border-radius:12px;overflow:auto}pre code{background:none;color:inherit;padding:0}
table{border-collapse:collapse;width:100%;font-size:13px;margin:12px 0}
th,td{border:1px solid var(--border);padding:7px 10px;text-align:left;vertical-align:top}th{background:var(--accent-bg);font-weight:500}
blockquote{border-left:3px solid var(--accent);margin:14px 0;padding:6px 16px;color:var(--text-secondary)}
.wl{color:var(--accent-text);border-bottom:1px dotted var(--accent)}a{color:var(--accent-text)}
#mapview{position:absolute;inset:0;display:flex;flex-direction:column}
#mapview[hidden]{display:none}
.maphint{padding:12px 16px;font-size:12.5px;color:var(--text-muted);border-bottom:1px solid var(--border)}
#mapcanvas{flex:1;width:100%;display:block;touch-action:none}
.timeline{margin-top:36px;border-top:1px solid var(--border);padding-top:20px}
.tl-head{display:flex;align-items:baseline;gap:10px;margin-bottom:16px}
.tl-h{font-size:16px;font-weight:500}.tl-meta{font-size:12px;color:var(--text-muted)}
.tl{list-style:none;margin:0;padding:0 0 0 20px;position:relative}
.tl::before{content:"";position:absolute;left:4px;top:6px;bottom:6px;width:2px;background:var(--border)}
.tl-item{position:relative;padding:0 0 15px 16px}
.tl-item.tl-more{display:none}.timeline.expanded .tl-item.tl-more{display:block}
.tl-dot{position:absolute;left:-19px;top:5px;width:9px;height:9px;border-radius:50%;background:var(--accent);border:2px solid var(--surface-0)}
.tl-safe .tl-dot{background:var(--text-muted)}
.tl-date{display:block;font-size:11.5px;color:var(--text-muted);font-variant-numeric:tabular-nums}
.tl-txt{font-size:14px;margin-top:2px;line-height:1.55}.tl-safe .tl-txt{color:var(--text-secondary)}
.tl-toggle{margin:4px 0 0 20px;background:none;border:1px solid var(--border);color:var(--text-secondary);padding:6px 12px;border-radius:var(--radius);font-size:12.5px;cursor:pointer}
.tl-toggle:hover{border-color:var(--accent);color:var(--accent-text)}
@media(max-width:760px){
  .app{grid-template-columns:1fr}
  aside{position:sticky;top:0;z-index:20;height:auto;overflow:visible;border-right:none;border-bottom:1px solid var(--border)}
  #reader{padding:20px 16px;max-width:100%}
  .book-h{font-size:21px}
  #mapview{position:relative;height:78vh}
  table{display:block;overflow-x:auto;white-space:nowrap}
}`;

const SCRIPT = `
(function(){
  var reader=document.getElementById('reader'), mapview=document.getElementById('mapview'), mapbtn=document.getElementById('mapbtn');
  var rows=[].slice.call(document.querySelectorAll('.row')), books=[].slice.call(document.querySelectorAll('.book'));
  function openBook(id){
    mapview.hidden=true; reader.style.display=''; mapbtn.classList.remove('active');
    books.forEach(function(b){ b.classList.toggle('active', b.id===id); });
    rows.forEach(function(r){ r.classList.toggle('active', r.getAttribute('data-book')===id); });
    if(window.innerWidth<=760){ reader.scrollIntoView({behavior:'smooth'}); } else { window.scrollTo(0,0); }
  }
  rows.forEach(function(r){ r.addEventListener('click', function(e){ e.preventDefault(); openBook(r.getAttribute('data-book')); }); });
  var q=document.getElementById('q');
  q.addEventListener('input', function(){ var t=q.value.trim().toLowerCase();
    rows.forEach(function(r){ var hit=!t || (r.getAttribute('data-t')||'').toLowerCase().indexOf(t)>=0; r.classList.toggle('hide', !hit); });
  });
  var mapInit=false;
  mapbtn.addEventListener('click', function(e){ e.preventDefault(); reader.style.display='none'; mapview.hidden=false; mapbtn.classList.add('active'); rows.forEach(function(r){r.classList.remove('active');}); if(!mapInit){ mapInit=true; initMap(openBook); } else { window.__atlasResize && window.__atlasResize(); } });
  document.querySelectorAll('[data-tl]').forEach(function(btn){ btn.addEventListener('click', function(){ var sec=btn.closest('.timeline'); sec.classList.toggle('expanded'); btn.textContent = sec.classList.contains('expanded')?'\uc811\uae30':'\uc774\uc804 \uae30\ub85d \ub354\ubcf4\uae30'; }); });
  openBook(${JSON.stringify(defaultId)});

  function initMap(open){
    var cv=document.getElementById('mapcanvas'), ctx=cv.getContext('2d');
    var N=ATLAS_DATA.nodes.map(function(n){return Object.assign({},n);}), E=ATLAS_DATA.edges;
    var byId={}; N.forEach(function(n){byId[n.id]=n;});
    var W=1,H=1,DPR=Math.min(window.devicePixelRatio||1,2);
    function size(){ var r=cv.getBoundingClientRect(); W=r.width; H=r.height; cv.width=W*DPR; cv.height=H*DPR; ctx.setTransform(DPR,0,0,DPR,0,0); }
    window.__atlasResize=size; size(); window.addEventListener('resize',size);
    N.forEach(function(n){ n.x=W/2+(Math.random()-.5)*W*.5; n.y=H/2+(Math.random()-.5)*H*.5; n.vx=0; n.vy=0; });
    var drag=null, hover=null, down=null, moved=false;
    function tick(){
      for(var i=0;i<N.length;i++)for(var j=i+1;j<N.length;j++){ var a=N[i],b=N[j],dx=a.x-b.x,dy=a.y-b.y,d2=dx*dx+dy*dy||1,d=Math.sqrt(d2),f=2600/d2,fx=dx/d*f,fy=dy/d*f; a.vx+=fx;a.vy+=fy;b.vx-=fx;b.vy-=fy; }
      for(var k=0;k<E.length;k++){ var e=E[k],a2=byId[e.a],b2=byId[e.b]; if(!a2||!b2)continue; var dx2=b2.x-a2.x,dy2=b2.y-a2.y,dd=Math.sqrt(dx2*dx2+dy2*dy2)||1,L=e.kind==='link'?150:95,ff=(dd-L)*.02,fx2=dx2/dd*ff,fy2=dy2/dd*ff; a2.vx+=fx2;a2.vy+=fy2;b2.vx-=fx2;b2.vy-=fy2; }
      for(var m=0;m<N.length;m++){ var n=N[m]; n.vx+=(W/2-n.x)*.0012; n.vy+=(H/2-n.y)*.0012; n.vx*=.86; n.vy*=.86; if(n!==drag){ n.x+=n.vx; n.y+=n.vy; } n.x=Math.max(n.r+6,Math.min(W-n.r-6,n.x)); n.y=Math.max(n.r+6,Math.min(H-n.r-6,n.y)); }
      draw(); requestAnimationFrame(tick);
    }
    function css(v){ return getComputedStyle(document.body).getPropertyValue(v); }
    function draw(){
      ctx.clearRect(0,0,W,H);
      var txt=css('--text-primary')||'#333', mut=css('--text-muted')||'#999';
      for(var k=0;k<E.length;k++){ var e=E[k],a=byId[e.a],b=byId[e.b]; if(!a||!b)continue; var hot=hover&&(e.a===hover.id||e.b===hover.id); ctx.strokeStyle=hot?(a.color):'rgba(140,140,140,.28)'; ctx.lineWidth=hot?1.8:(e.kind==='link'?1.2:0.8); ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); }
      for(var i=0;i<N.length;i++){ var n=N[i]; ctx.beginPath(); ctx.arc(n.x,n.y,n.r,0,7); ctx.fillStyle=n.color; ctx.globalAlpha=n.type==='sector'?1:.9; ctx.fill(); ctx.globalAlpha=1; if(n.type==='sector'){ ctx.lineWidth=2; ctx.strokeStyle=n.color; ctx.stroke(); }
        var show=n.type==='sector'||n.r>=9||(hover&&n===hover); ctx.font=(n.type==='sector'?'600 12px':'12px')+" -apple-system,sans-serif"; ctx.fillStyle=n.type==='sector'?n.color:mut.trim(); ctx.textAlign='center'; if(show||hover===null&&n.type==='sector'){ ctx.fillStyle=n.type==='sector'?n.color:txt.trim(); ctx.fillText(n.label.length>18?n.label.slice(0,17)+'…':n.label, n.x, n.y+n.r+13); } }
    }
    function at(x,y){ for(var i=N.length-1;i>=0;i--){ var n=N[i]; if((x-n.x)*(x-n.x)+(y-n.y)*(y-n.y)<=(n.r+5)*(n.r+5)) return n; } return null; }
    function pos(ev){ var r=cv.getBoundingClientRect(),t=ev.touches?ev.touches[0]:ev; return {x:t.clientX-r.left,y:t.clientY-r.top}; }
    function dn(ev){ var p=pos(ev); down=at(p.x,p.y); drag=down; moved=false; }
    function mv(ev){ var p=pos(ev); if(drag){ drag.x=p.x; drag.y=p.y; drag.vx=0; drag.vy=0; moved=true; ev.preventDefault&&ev.preventDefault(); } else { hover=at(p.x,p.y); cv.style.cursor=hover?'pointer':'default'; } }
    function up(ev){ if(down&&!moved&&down.type==='book'){ open(down.id); } drag=null; down=null; }
    cv.addEventListener('mousedown',dn); window.addEventListener('mousemove',mv); window.addEventListener('mouseup',up);
    cv.addEventListener('touchstart',dn,{passive:true}); cv.addEventListener('touchmove',mv,{passive:false}); cv.addEventListener('touchend',up);
    tick();
  }
})();`;

const nav = '<nav id="nav">' + navHtml + "</nav>";
const html =
'<!DOCTYPE html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">\n' +
'<title>My Library — Frontier Atlas</title>\n<style>\n' + CSS + '\n</style></head>\n<body><div class="app">\n' +
'<aside>\n<div class="brand">' + ICON_LIB + '<h1>My Library</h1></div>\n' +
'<div class="search">' + ICON_SEARCH + '<input id="q" placeholder="책 검색…" autocomplete="off"></div>\n' +
'<a id="mapbtn" class="viewbtn">' + ICON_MAP + '마인드맵 — 연결 보기</a>\n' +
'<div class="recent"><div class="navsec-t">최근 업데이트</div>' + recentHtml + '</div>\n' +
nav + '\n</aside>\n' +
'<main>\n<div id="reader">' + reader + '</div>\n' +
'<div id="mapview" hidden><div class="maphint">노드를 끌어 배치하고, 책 노드를 클릭하면 그 책이 열립니다. 큰 원 = 섹터, 원 크기 = 진행 기록 수.</div><canvas id="mapcanvas"></canvas></div>\n' +
'</main>\n</div>\n' +
'<script>const ATLAS_DATA = ' + ATLAS_DATA + ';</script>\n<script>\n' + SCRIPT + '\n</script>\n</body></html>';

writeFileSync(OUT, html, "utf8");
const PUB = join(ATLAS_DIR, "publish");
if (!existsSync(PUB)) mkdirSync(PUB, { recursive: true });
writeFileSync(join(PUB, "index.html"), html, "utf8");
writeFileSync(join(PUB, ".nojekyll"), "", "utf8");
const n = sectors.reduce((a, s) => a + s.books.length, 0);
console.log("생성됨: atlas-library.html + publish/index.html  (" + sectors.length + " 섹터, " + n + " 권, " + nodes.length + " 노드)");
