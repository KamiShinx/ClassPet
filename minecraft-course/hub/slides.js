/* Interactive slides for the teacher page: Minecraft in 3D, things you click and drag, live votes, a countdown and the
   class board. Loaded by teacher.html after content.js. Every picture is a real Minecraft texture, hub/mc_<name>.png,
   copied out of the installed game by setup/update-hub.ps1 (never in the repo); our own drawings only show when one
   is missing.

   How the state works: one ctx object per deck (votes, flips, rotations, timers...) and one board object for the class
   world and the class item. STAGE.apply(root, ctx, board) paints that state onto any copy of a slide (the console
   preview, the projector window, the full-screen view). STAGE.bind(root, ctx, board, changed) makes a copy clickable;
   changed() tells the teacher page to save and repaint the other copies. */
(function(){
"use strict";
const H = window.HUB, esc = H.esc;

/* ---------- textures ---------- */
const T = n => `mc_${n}.png`;
const NOMC = `onerror="this.closest('[data-mcw]')&&this.closest('[data-mcw]').classList.add('nomc')"`;
const img = (n, cls) => `<img src="${T(n)}" alt="" class="${cls||""}" ${NOMC}>`;
// A missing texture leaves its 3D face blank; this probe marks the whole widget so a flat fallback can show instead.
const probe = n => `<img class="probe" src="${T(n)}" alt="" ${NOMC}>`;

/* ---------- 3D: a block ---------- */
const CUBES = {
  grass:{ top:"block_grass_block_top", side:"block_grass_block_side", bottom:"block_dirt", tint:"#79C05A", name:"Grass Block", drop:"block_dirt" },
  stone:{ all:"block_stone", name:"Stone", drop:"block_cobblestone" },
  log:{ top:"block_oak_log_top", side:"block_oak_log", bottom:"block_oak_log_top", name:"Oak Log" },
  sand:{ all:"block_sand", name:"Sand" },
  diamond:{ all:"block_diamond_ore", name:"Diamond Ore", dropItem:"item_diamond" },
  tnt:{ top:"block_tnt_top", side:"block_tnt_side", bottom:"block_tnt_bottom", name:"TNT" },
  table:{ top:"block_crafting_table_top", side:"block_crafting_table_side", front:"block_crafting_table_front", bottom:"block_oak_planks", name:"Crafting Table" },
  planks:{ all:"block_oak_planks", name:"Oak Planks" },
  obsidian:{ all:"block_obsidian", name:"Obsidian" }
};
function cube(id, k, opts){
  const c = CUBES[k], o = opts || {};
  const f = side => c.all || (side === "top" ? c.top : side === "bottom" ? c.bottom : (side === "front" && c.front) || c.side);
  const face = (cls, side) => `<i class="f ${cls}" style="background-image:url(${T(f(side))})${side==="top"&&c.tint?`;--tint:${c.tint}`:""}"></i>`;
  return `<figure class="cb ${o.mine?"mine":""}" data-c="rot" data-id="${id}" ${o.mine?`data-mine="${id}"`:""} data-mcw>
    <div class="cube3"><div class="rig">${face("ft","front")}${face("bk","side")}${face("rt","side")}${face("lf","side")}${face("tp"+(c.tint?" tint":""),"top")}${face("bt","bottom")}</div>
    ${o.mine ? `<div class="drop">${c.dropItem ? img(c.dropItem) : `<div class="rig mini">${face("ft","front")}${face("rt","side")}${face("tp"+(c.tint?" tint":""),"top")}</div>`}</div>` : ""}</div>
    ${probe(f("side"))}${o.label===false?"":`<figcaption>${c.name}</figcaption>`}</figure>`;
}

/* ---------- 3D: a mob, built from its skin texture like the game does ---------- */
// box: [u, v, w, h, d, x, y, z, pivot?]  (texels; y grows downwards from the top of the head)
const MOBS3 = {
  steve:{ tex:"entity_player_wide_steve", tw:64, th:64, name:"Steve", parts:[
    [0,0,8,8,8, 0,4,0], [16,16,8,12,4, 0,14,0], [40,16,4,12,4, -6,14,0,"arm"], [32,48,4,12,4, 6,14,0,"arm2"], [0,16,4,12,4, -2,26,0,"leg"], [16,48,4,12,4, 2,26,0,"leg2"] ] },
  zombie:{ tex:"entity_zombie_zombie", tw:64, th:64, name:"Zombie", parts:[
    [0,0,8,8,8, 0,4,0], [16,16,8,12,4, 0,14,0], [40,16,4,12,4, -6,14,0,"zarm"], [40,16,4,12,4, 6,14,0,"zarm"], [0,16,4,12,4, -2,26,0,"leg"], [0,16,4,12,4, 2,26,0,"leg2"] ] },
  creeper:{ tex:"entity_creeper_creeper", tw:64, th:32, name:"Creeper", parts:[
    [0,0,8,8,8, 0,10,0], [16,16,8,12,4, 0,20,0], [0,16,4,6,4, -2,29,-4,"leg"], [0,16,4,6,4, 2,29,-4,"leg2"], [0,16,4,6,4, -2,29,4,"leg2"], [0,16,4,6,4, 2,29,4,"leg"] ] },
  skeleton:{ tex:"entity_skeleton_skeleton", tw:64, th:32, name:"Skeleton", parts:[
    [0,0,8,8,8, 0,4,0], [16,16,8,12,4, 0,14,0], [40,16,2,12,2, -5,14,0,"zarm"], [40,16,2,12,2, 5,14,0,"zarm"], [0,16,2,12,2, -2,26,0,"leg"], [0,16,2,12,2, 2,26,0,"leg2"] ] },
  enderman:{ tex:"entity_enderman_enderman", eyes:"entity_enderman_enderman_eyes", tw:64, th:32, name:"Enderman", parts:[
    [0,0,8,8,8, 0,-10,0], [32,16,8,12,4, 0,0,0], [56,0,2,30,2, -5,9,0,"arm"], [56,0,2,30,2, 5,9,0,"arm2"], [56,0,2,30,2, -2,21,0,"leg"], [56,0,2,30,2, 2,21,0,"leg2"] ] }
};
function box3(tex, tw, th, b, eyes){
  const [u,v,w,h,d] = b;
  const face = (cls, fu, fv, fw, fh) => `<i class="f ${cls}" style="--w:${fw};--h:${fh};background-image:${eyes?`url(${T(eyes)}),`:""}url(${T(tex)});background-size:calc(${tw}*var(--p)) calc(${th}*var(--p));background-position:calc(${-fu}*var(--p)) calc(${-fv}*var(--p))"></i>`;
  return `<div class="bx" style="--bw:${w};--bh:${h};--bd:${d}">`
    + face("ft", u+d, v+d, w, h) + face("bk", u+d+w+d, v+d, w, h)
    + face("rt", u, v+d, d, h) + face("lf", u+d+w, v+d, d, h)
    + face("tp", u+d, v, w, d) + face("bt", u+d+w, v, w, d) + `</div>`;
}
function mob(id, k, opts){
  const m = MOBS3[k], o = opts || {};
  // Each part hangs from its top (shoulder, hip, neck), so arms and legs swing from there.
  const parts = m.parts.map(p => `<div class="pt" style="--x:${p[5]};--y:${p[6]};--z:${p[7]};--ph:${p[3]}"><div class="sw ${p[8]||""}">${box3(m.tex, m.tw, m.th, p, k==="enderman"&&p===m.parts[0]?m.eyes:null)}</div></div>`).join("");
  return `<figure class="mb mb-${k}" data-c="rot" data-id="${id}" data-mcw><div class="mob3"><div class="rig">${parts}</div></div>${probe(m.tex)}
    <span class="flat">${H.mobFace ? "" : ""}</span>${o.label===false?"":`<figcaption>${m.name}</figcaption>`}</figure>`;
}

/* ---------- day and night ---------- */
function dayNight(id){
  const ground = Array.from({length:12}, () => `<i style="background-image:url(${T("block_grass_block_side")})"></i>`).join("");
  const stars = Array.from({length:22}, (_, i) => `<b style="left:${(i*37)%97}%;top:${(i*53)%55}%"></b>`).join("");
  return `<div class="dn" data-c="dn" data-id="${id}">
    <div class="sky"><div class="stars">${stars}</div>
      <div class="orb sun">${img("environment_celestial_sun")}</div><div class="orb moon">${img("environment_celestial_moon_full_moon")}</div></div>
    <div class="walkers">${mob(id+"z1","zombie",{label:false})}${mob(id+"z2","skeleton",{label:false})}${mob(id+"z3","zombie",{label:false})}${mob(id+"z4","creeper",{label:false})}</div>
    <div class="ground">${ground}</div><div class="shade"></div>
    <input type="range" min="0" max="100" value="0" aria-label="יום ולילה" class="dn-r">
  </div>`;
}

/* ---------- the portal: Overworld, Nether, End ---------- */
const WORLDS = [ { k:"plains", name:"Overworld" }, { k:"nether", name:"Nether" }, { k:"end", name:"End" } ];
function portal(id){
  const frame = Array.from({length:4*5}, (_, i) => { const x = i % 4, y = Math.floor(i / 4); const edge = x === 0 || x === 3 || y === 0 || y === 4;
    return edge ? `<i style="background-image:url(${T("block_obsidian")})"></i>` : `<i class="pp"></i>`; }).join("");
  return `<div class="ptl" data-c="pt" data-id="${id}">
    <button class="frame" aria-label="לעבור עולם">${frame}</button>
    <div class="worlds">${WORLDS.map((w, i) => `<figure data-w="${i}">${H.sceneSVG(w.k)}<figcaption>${w.name}</figcaption></figure>`).join("")}</div>
    <div class="flash"></div></div>`;
}

/* ---------- hotbar and Minecraft tooltips ---------- */
const RAR = { common:"#FFFFFF", uncommon:"#FFFF55", rare:"#55FFFF", epic:"#FF55FF" };
function tooltip(name, lines, rarity){
  return `<div class="tip"><b style="color:${RAR[rarity||"common"]}">${name}</b>${(lines||[]).map(l => `<span>${l}</span>`).join("")}</div>`;
}
function hotbar(id, items){
  return `<div class="hb" data-c="hb" data-id="${id}">
    <div class="tips">${items.map((it, i) => `<div class="tw" data-i="${i}">${tooltip(it.name, it.lines, it.r)}</div>`).join("")}</div>
    <div class="bar">${items.map((it, i) => `<button class="sl" data-i="${i}" aria-label="${esc(it.name)}">${it.tex ? img(it.tex) : it.html}</button>`).join("")}</div></div>`;
}

/* ---------- click to reveal, flip cards, votes, timer ---------- */
const flip = (id, front, back, cls) => `<button class="fl ${cls||""}" data-c="rv" data-id="${id}"><span class="fa">${front}</span><span class="fb">${back}</span></button>`;
function vote(id, opts){
  return `<div class="vt" data-c="vt" data-id="${id}">${opts.map((o, i) => `<button class="vo" data-i="${i}"><span class="l">${o.l}</span><span class="t">${o.t}</span><span class="bar"><i></i></span><span class="n">0</span></button>`).join(`<span class="or">או</span>`)}</div>`;
}
const timer = (id, sec) => `<button class="tm" data-c="tm" data-id="${id}" data-sec="${sec}"><span class="d">${fmt(sec*1000)}</span></button>`;
function fmt(ms){ const t = Math.max(0, Math.ceil(ms/1000)); return String(Math.floor(t/60)).padStart(2,"0") + ":" + String(t%60).padStart(2,"0"); }

/* ---------- sorting game ---------- */
function sortGame(id, buckets, items){
  return `<div class="so" data-c="so" data-id="${id}">
    <div class="pool">${items.map((it, i) => `<button class="it" data-i="${i}" aria-label="${esc(it.name)}">${img(it.tex)}</button>`).join("")}</div>
    <div class="bks">${buckets.map((b, j) => `<div class="bk"><b>${b}</b><div class="in">${items.map((it, i) => it.b === j ? `<span class="got" data-i="${i}">${img(it.tex)}<small>${it.name}</small></span>` : "").join("")}</div></div>`).join("")}</div></div>`;
}

/* ---------- zoom from hotbar size to 16x16 ---------- */
const zoom = (id, tex) => `<div class="zm" data-c="zm" data-id="${id}"><div class="win"><div class="pic">${img(tex)}<i class="grid"></i></div></div><input type="range" min="0" max="100" value="0" aria-label="זום" class="zm-r"></div>`;

/* ---------- the class board (lives across slides, saved on the teacher's laptop) ---------- */
const field = (key, ph, cls) => `<span class="fld ${cls||""}" data-f="${key}" data-ph="${esc(ph)}"></span>`;
const DYES = ["#F9FFFE","#9D9D97","#474F52","#1D1D21","#835432","#B02E26","#F9801D","#FED83D","#80C71F","#5E7C16","#169C9C","#3AB3DA","#3C44AA","#8932B8","#C74EBD","#F38BAA"];
const colors3 = () => `<div class="c3s" data-c="colors"><div class="pick">${[0,1,2].map(i => `<button class="sw3" data-k="${i}"></button>`).join("")}</div>
  <div class="dyes">${DYES.map(c => `<button class="dy" data-col="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div></div>`;
const chips = (key, opts) => `<div class="chs" data-c="chips" data-f="${key}">${opts.map(o => `<button data-v="${esc(o)}">${o}</button>`).join("")}</div>`;
function paint16(){
  return `<div class="p16" data-c="p16"><div class="grid16">${"<i></i>".repeat(256)}</div>
    <div class="dyes">${DYES.map(c => `<button class="dy" data-col="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}<button class="dy er" data-col="" aria-label="מחק">×</button></div></div>`;
}
// The class item as it looks in the game: its picture in a slot, and its tooltip.
const classItem = () => `<div class="ci" data-c="ci"><div class="tip"><b class="ci-n"></b><span class="ci-l"></span></div><div class="sl big"><canvas width="16" height="16"></canvas></div></div>`;
const worldCard = () => `<div class="wc2" data-c="wc">
  <div class="r"><small>העולם שלנו</small>${field("idea","...")}</div>
  <div class="r"><small>הצבעים</small><span class="cols"><i></i><i></i><i></i></span></div>
  <div class="r"><small>רואים רק שם</small>${field("only","...")}</div>
  <div class="r"><small>זה כמו</small><span>${field("like","...")} <em>חוץ מזה ש</em>${field("except","...")}</span></div>
  <div class="r"><small>החוק</small>${field("rule","...")}</div>
  <div class="r"><small>ולכן</small>${field("conseq","...")}</div>
  <div class="r"><small>התעלומה</small>${field("mystery","...")}</div></div>`;

/* ======================================================================================
   STATE: paint and bind
   ====================================================================================== */
function getV(o, k, d){ return o && o[k] !== undefined ? o[k] : d; }
function apply(root, ctx, board){
  if (!root) return;
  ctx.rot = ctx.rot || {}; ctx.rv = ctx.rv || {}; ctx.vt = ctx.vt || {}; ctx.tm = ctx.tm || {}; ctx.dn = ctx.dn || {};
  ctx.pt = ctx.pt || {}; ctx.hb = ctx.hb || {}; ctx.so = ctx.so || {}; ctx.zm = ctx.zm || {}; ctx.mine = ctx.mine || {};
  root.querySelectorAll('[data-c="rot"]').forEach(el => applyRot(el, ctx));
  root.querySelectorAll("[data-mine]").forEach(el => el.classList.toggle("mined", !!ctx.mine[el.dataset.mine]));
  root.querySelectorAll('[data-c="rv"]').forEach(el => el.classList.toggle("on", !!ctx.rv[el.dataset.id]));
  root.querySelectorAll('[data-c="vt"]').forEach(el => {
    const n = ctx.vt[el.dataset.id] || [], max = Math.max(1, ...n.map(x => x || 0));
    el.querySelectorAll(".vo").forEach(b => { const c = n[+b.dataset.i] || 0; b.querySelector(".n").textContent = c; b.querySelector(".bar i").style.width = (c / max * 100) + "%"; b.classList.toggle("lead", c > 0 && c === max); });
  });
  root.querySelectorAll('[data-c="dn"]').forEach(el => applyDN(el, getV(ctx.dn, el.dataset.id, 0)));
  root.querySelectorAll('[data-c="pt"]').forEach(el => { const i = getV(ctx.pt, el.dataset.id, 0); el.querySelectorAll("[data-w]").forEach(w => w.classList.toggle("on", +w.dataset.w === i)); });
  root.querySelectorAll('[data-c="hb"]').forEach(el => { const i = getV(ctx.hb, el.dataset.id, -1);
    el.querySelectorAll(".sl").forEach(s => s.classList.toggle("on", +s.dataset.i === i)); el.querySelectorAll(".tw").forEach(s => s.classList.toggle("on", +s.dataset.i === i)); });
  root.querySelectorAll('[data-c="so"]').forEach(el => { const s = ctx.so[el.dataset.id] || {};
    el.querySelectorAll(".it").forEach(b => b.classList.toggle("gone", !!s[b.dataset.i])); el.querySelectorAll(".got").forEach(g => g.classList.toggle("on", !!s[g.dataset.i])); });
  root.querySelectorAll('[data-c="zm"]').forEach(el => applyZoom(el, getV(ctx.zm, el.dataset.id, 0)));
  tick(root, ctx);
  applyBoard(root, board);
}
function applyRot(el, ctx){
  const r = ctx.rot[el.dataset.id];
  el.classList.toggle("held", !!r);
  if (r){ el.style.setProperty("--ry", r.y + "deg"); el.style.setProperty("--rx", r.x + "deg"); }
}
function applyDN(el, v){
  const t = v / 100;
  el.style.setProperty("--t", t);
  const mix = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k));
  const day = [120,167,255], dusk = [242,140,91], night = [11,16,48];
  const c = t < .5 ? mix(day, dusk, t*2) : mix(dusk, night, (t-.5)*2);
  el.style.setProperty("--sky", `rgb(${c.join(",")})`);
  const r = el.querySelector(".dn-r"); if (r && document.activeElement !== r && r.ownerDocument.activeElement !== r) r.value = v;
}
function applyZoom(el, v){
  const t = v / 100; el.style.setProperty("--z", t);
  el.classList.toggle("gridon", t > .55);
  const r = el.querySelector(".zm-r"); if (r && r.ownerDocument.activeElement !== r) r.value = v;
}
function tick(root, ctx){
  if (!root) return;
  root.querySelectorAll('[data-c="tm"]').forEach(el => {
    const s = ctx.tm && ctx.tm[el.dataset.id], sec = +el.dataset.sec;
    const left = !s ? sec*1000 : s.end ? s.end - Date.now() : s.left;
    el.querySelector(".d").textContent = fmt(left);
    el.classList.toggle("run", !!(s && s.end && left > 0));
    el.classList.toggle("done", left <= 0);
  });
}
function applyBoard(root, board){
  root.querySelectorAll("[data-f].fld").forEach(el => {
    if (el.ownerDocument.activeElement === el) return;
    const v = board[el.dataset.f] || "";
    el.textContent = v || el.dataset.ph; el.classList.toggle("empty", !v);
  });
  root.querySelectorAll('[data-c="colors"]').forEach(el => { const c = board.colors || [];
    el.querySelectorAll(".sw3").forEach(s => { const x = c[+s.dataset.k]; s.style.background = x || ""; s.classList.toggle("empty", !x); }); });
  root.querySelectorAll('[data-c="wc"] .cols i').forEach((s, i) => { const x = (board.colors || [])[i % 3]; s.style.background = x || ""; s.classList.toggle("empty", !x); });
  root.querySelectorAll('[data-c="chips"]').forEach(el => el.querySelectorAll("button").forEach(b => b.classList.toggle("on", board[el.dataset.f] === b.dataset.v)));
  root.querySelectorAll('[data-c="p16"]').forEach(el => { const px = board.px || [];
    el.querySelectorAll(".grid16 i").forEach((c, i) => { c.style.background = px[i] || ""; });
    el.querySelectorAll(".dy").forEach(d => d.classList.toggle("on", (board.brush === undefined ? "#1D1D21" : board.brush) === d.dataset.col)); });
  root.querySelectorAll('[data-c="ci"]').forEach(el => {
    el.querySelector(".ci-n").textContent = board.iname || "?";
    el.querySelector(".ci-l").textContent = board.ilore || "";
    drawPx(el.querySelector("canvas"), board.px);
  });
  root.querySelectorAll('[data-c="rcp"]').forEach(el => { const g = board.rcp || [];
    el.querySelectorAll(".cg .cs[data-s]").forEach(s => { const t = g[+s.dataset.s] || "";
      if (s.dataset.t !== t){ s.dataset.t = t; s.classList.remove("nomc"); if (t) s.setAttribute("data-mcw", ""); else s.removeAttribute("data-mcw"); s.innerHTML = t ? `${img(t)}<small class="nm">${nm(t)}</small>` : ""; } });
    el.querySelectorAll(".pi").forEach(p => p.classList.toggle("on", rbrush(board) === p.dataset.t));
    const n = board.rn || "1"; el.querySelector(".rn").textContent = +n > 1 ? n : "";
    drawPx(el.querySelector(".co canvas"), board.px);
    const cnt = {}; g.forEach(t => { if (t) cnt[t] = (cnt[t] || 0) + 1; });
    const ks = Object.keys(cnt);
    el.querySelector(".need").innerHTML = ks.length ? "מה צריך: " + ks.map(t => `<span dir="ltr">${cnt[t]} × ${nm(t)}</span>`).join("") : "בוחרים חומר, ולוחצים על משבצת.";
  });
  root.querySelectorAll("canvas.pxc").forEach(c => drawPx(c, board.px));
}
function drawPx(cv, px){
  if (!cv) return; const g = cv.getContext("2d"); g.clearRect(0, 0, 16, 16);
  (px || []).forEach((c, i) => { if (c){ g.fillStyle = c; g.fillRect(i % 16, Math.floor(i / 16), 1, 1); } });
}

function bind(root, ctx, board, changed){
  const doc = root.ownerDocument;
  // drag to turn a block or a mob
  root.querySelectorAll('[data-c="rot"]').forEach(el => {
    let sx = 0, sy = 0, base = null, moved = false;
    el.addEventListener("pointerdown", e => { if (e.button) return; sx = e.clientX; sy = e.clientY; moved = false;
      const r = ctx.rot[el.dataset.id] || { x:-18, y:spinNow(el) }; base = { x:r.x, y:r.y }; el.setPointerCapture(e.pointerId); });
    el.addEventListener("pointermove", e => { if (!base) return; const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true; if (!moved) return;
      ctx.rot[el.dataset.id] = { y: base.y + dx * .6, x: Math.max(-80, Math.min(80, base.x - dy * .6)) }; changed("rot", el.dataset.id); });
    el.addEventListener("pointerup", () => { const was = moved; base = null;
      if (!was && el.dataset.mine){ ctx.mine[el.dataset.mine] = !ctx.mine[el.dataset.mine]; changed("mine"); }
      else if (!was && ctx.rot[el.dataset.id]){ delete ctx.rot[el.dataset.id]; changed("rot", el.dataset.id); } });
  });
  root.querySelectorAll('[data-c="rv"]').forEach(el => el.addEventListener("click", () => { ctx.rv[el.dataset.id] = !ctx.rv[el.dataset.id]; changed("rv"); }));
  root.querySelectorAll('[data-c="vt"]').forEach(el => el.querySelectorAll(".vo").forEach(b => {
    const bump = d => { const n = ctx.vt[el.dataset.id] = ctx.vt[el.dataset.id] || []; n[+b.dataset.i] = Math.max(0, (n[+b.dataset.i] || 0) + d); changed("vt"); };
    b.addEventListener("click", e => bump(e.shiftKey ? -1 : 1));
    b.addEventListener("contextmenu", e => { e.preventDefault(); bump(-1); });
  }));
  root.querySelectorAll('[data-c="tm"]').forEach(el => el.addEventListener("click", () => {
    const id = el.dataset.id, sec = +el.dataset.sec, s = ctx.tm[id];
    if (!s) ctx.tm[id] = { end: Date.now() + sec*1000 };
    else if (s.end){ const left = s.end - Date.now(); ctx.tm[id] = left > 0 ? { left } : null; if (!ctx.tm[id]) delete ctx.tm[id]; }
    else ctx.tm[id] = { end: Date.now() + s.left };
    changed("tm");
  }));
  root.querySelectorAll('[data-c="dn"] .dn-r').forEach(r => r.addEventListener("input", () => { ctx.dn[r.closest('[data-c="dn"]').dataset.id] = +r.value; changed("dn"); }));
  root.querySelectorAll('[data-c="zm"] .zm-r').forEach(r => r.addEventListener("input", () => { ctx.zm[r.closest('[data-c="zm"]').dataset.id] = +r.value; changed("zm"); }));
  root.querySelectorAll('[data-c="pt"]').forEach(el => el.querySelector(".frame").addEventListener("click", () => {
    const id = el.dataset.id; ctx.pt[id] = (getV(ctx.pt, id, 0) + 1) % WORLDS.length;
    el.classList.remove("go"); void el.offsetWidth; el.classList.add("go"); changed("pt");
  }));
  root.querySelectorAll('[data-c="hb"] .sl').forEach(s => s.addEventListener("click", () => { const id = s.closest('[data-c="hb"]').dataset.id;
    ctx.hb[id] = getV(ctx.hb, id, -1) === +s.dataset.i ? -1 : +s.dataset.i; changed("hb"); }));
  root.querySelectorAll('[data-c="so"] .it').forEach(b => b.addEventListener("click", () => { const id = b.closest('[data-c="so"]').dataset.id;
    const s = ctx.so[id] = ctx.so[id] || {}; s[b.dataset.i] = true; changed("so"); }));
  root.querySelectorAll('[data-c="so"] .got').forEach(b => b.addEventListener("click", () => { const id = b.closest('[data-c="so"]').dataset.id;
    const s = ctx.so[id] = ctx.so[id] || {}; delete s[b.dataset.i]; changed("so"); }));
  // the class board: type straight onto the slide
  root.querySelectorAll("[data-f].fld").forEach(el => {
    el.contentEditable = "plaintext-only"; if (el.contentEditable !== "plaintext-only") el.contentEditable = "true";
    el.spellcheck = false;
    el.addEventListener("focus", () => { if (el.classList.contains("empty")){ el.textContent = ""; el.classList.remove("empty"); } });
    el.addEventListener("input", () => { board[el.dataset.f] = el.textContent.trim(); changed("board"); });
    el.addEventListener("blur", () => applyBoard(root, board));
    el.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter" || e.key === "Escape"){ e.preventDefault(); el.blur(); } });
  });
  root.querySelectorAll('[data-c="colors"]').forEach(el => {
    el.querySelectorAll(".dy").forEach(d => d.addEventListener("click", () => { const c = (board.colors || []).filter(Boolean); if (c.length >= 3) c.shift(); c.push(d.dataset.col); board.colors = c; changed("board"); }));
    el.querySelectorAll(".sw3").forEach(s => s.addEventListener("click", () => { const c = (board.colors || []).slice(); c.splice(+s.dataset.k, 1); board.colors = c; changed("board"); }));
  });
  root.querySelectorAll('[data-c="chips"]').forEach(el => el.querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
    board[el.dataset.f] = board[el.dataset.f] === b.dataset.v ? "" : b.dataset.v; changed("board"); })));
  root.querySelectorAll('[data-c="p16"]').forEach(el => {
    el.querySelectorAll(".dy").forEach(d => d.addEventListener("click", () => { board.brush = d.dataset.col; changed("board"); }));
    const cells = [...el.querySelectorAll(".grid16 i")];
    let down = false, erase = false;
    const paintAt = e => { const t = doc.elementFromPoint(e.clientX, e.clientY); const i = cells.indexOf(t); if (i < 0) return;
      const px = board.px = board.px || Array(256).fill(""); const col = erase ? "" : (board.brush === undefined ? "#1D1D21" : board.brush);
      if (px[i] !== col){ px[i] = col; changed("board"); } };
    const g = el.querySelector(".grid16");
    g.addEventListener("pointerdown", e => { down = true; erase = e.button === 2; g.setPointerCapture(e.pointerId); paintAt(e); e.preventDefault(); });
    g.addEventListener("pointermove", e => { if (down) paintAt(e); });
    g.addEventListener("pointerup", () => { down = false; });
    g.addEventListener("contextmenu", e => e.preventDefault());
  });
  root.querySelectorAll('[data-c="rcp"]').forEach(el => {
    el.querySelectorAll(".pi").forEach(p => p.addEventListener("click", () => { board.rbrush = p.dataset.t; changed("board"); }));
    el.querySelectorAll(".cg .cs[data-s]").forEach(s => {
      const set = t => { const g = (board.rcp || Array(9).fill("")).slice(); g[+s.dataset.s] = t; board.rcp = g; changed("board"); };
      s.addEventListener("click", () => { const t = rbrush(board), cur = (board.rcp || [])[+s.dataset.s] || ""; set(cur === t ? "" : t); });
      s.addEventListener("contextmenu", e => { e.preventDefault(); set(""); });
    });
  });
}
// Where an auto-spinning block is right now, so grabbing it doesn't make it jump.
function spinNow(el){
  const rig = el.querySelector(".rig"); if (!rig) return 30;
  const m = getComputedStyle(rig).transform; if (!m || m === "none") return 30;
  const v = m.match(/matrix3d\(([^)]+)\)/); if (!v) return 30;
  const a = v[1].split(",").map(Number); return Math.round(Math.atan2(a[8], a[0]) * 180 / Math.PI) * -1;
}

/* ======================================================================================
   STYLES
   ====================================================================================== */
const CSS = `
.slide .lay6{display:grid;gap:.45em;text-align:start;font-size:clamp(.95rem,1.9cqw,1.4rem)}
.slide .lay6 div{display:flex;gap:.6em;align-items:center}
.slide .lay6 img{width:2.2em;height:2.2em;image-rendering:pixelated;border:2px solid #373737}
.slide .lay6 b{min-width:6.5em;direction:ltr;text-align:start}
.slide .ru-sub{margin:0;max-width:62em;padding:.35em .9em;border-radius:8px;background:rgba(0,0,0,.72);color:#fff;font-family:Arial,sans-serif;font-size:clamp(.8rem,1.55cqw,1.15rem);line-height:1.35;direction:ltr;unicode-bidi:isolate}
.slide .ru-sub.big{max-width:none;width:100%;padding:.45em .9em;font-size:clamp(1rem,2.3cqw,1.75rem);line-height:1.3;background:#123a5c;border-inline-start:6px solid #6fb4ff}
.slide .pt6{display:inline-grid;grid-template-columns:repeat(var(--c),var(--cell));grid-auto-rows:var(--cell);vertical-align:middle}
.slide .pt6 i{display:block}
.slide .pt6 img{width:100%;height:100%;display:block;image-rendering:pixelated}
.slide .pt6.bld .cn{opacity:.3}
.slide .pt6.bld .in{background:rgba(140,60,220,.5);outline:1px dashed rgba(255,255,255,.55);outline-offset:-1px;display:grid;place-items:center;font-style:normal;font-size:calc(var(--cell) * .6)}
.slide .fls.g3{grid-template-columns:repeat(3,minmax(0,1fr))}
.slide .ch6{display:flex;gap:clamp(8px,1.6cqw,20px);align-items:center;justify-content:center;font-family:var(--display);font-size:clamp(1.2rem,2.6cqw,2.2rem);direction:ltr}
.slide .ch6 img{width:clamp(44px,7cqw,90px);height:auto;image-rendering:pixelated}
.slide .ch6 span{padding:.3em .7em;border-radius:10px;background:#0b0b14;color:#e9e3a8;border:2px solid #555}
.slide .sm6{zoom:.78}
.slide .nw7{display:grid;grid-template-columns:repeat(5,1fr);gap:clamp(8px,1.4cqw,18px);width:100%;max-width:1100px}
.slide .nw7>div{display:grid;justify-items:center;gap:.35em;padding:clamp(10px,1.6cqw,20px) 8px;border-radius:12px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.12);text-align:center}
.slide .nw7 img,.slide .nw7 .chest7{width:clamp(44px,6.5cqw,84px);height:clamp(44px,6.5cqw,84px);image-rendering:pixelated}
.slide .nw7 b{font-size:clamp(1rem,2.1cqw,1.6rem)}
.slide .nw7 small{font-size:clamp(.8rem,1.4cqw,1.1rem);opacity:.8}
.slide .chest7{display:block;border-radius:4px;background:linear-gradient(#a0662a 0 42%,#3b2410 42% 48%,#8a5524 48%);border:3px solid #3b2410;position:relative}
.slide .chest7::after{content:"";position:absolute;left:41%;top:34%;width:18%;height:24%;background:#d9d9d9;border:2px solid #444}
.slide .air7{display:block;background:radial-gradient(circle at 20% 30%,#ffe94a 0 6%,transparent 7%),radial-gradient(circle at 70% 20%,#ffe94a 0 5%,transparent 6%),radial-gradient(circle at 50% 70%,#fff 0 5%,transparent 6%),radial-gradient(circle at 85% 65%,#ffe94a 0 4%,transparent 5%),#1b1030;border-radius:10px}
.slide .tz7{display:grid;place-items:center;gap:.2em}
.slide .tz7 b{font-family:var(--display);font-size:clamp(6rem,18cqw,14rem);line-height:1;color:#0b0812;text-shadow:0 0 28px #b48cff,0 0 3px #b48cff}
.slide .ar6{font-size:clamp(2rem,5cqw,4rem);align-self:center}
.slide .q6{display:grid;place-items:center;width:1.6em;height:1.6em;margin:0 auto;font-size:2.2em;font-weight:800;border:3px dashed currentColor;border-radius:10px}
.slide .sh5s{display:flex;gap:clamp(10px,2cqw,26px);justify-content:center;flex-wrap:wrap}
.slide .sh5{margin:0;display:grid;justify-items:center;gap:8px;font-family:var(--display);font-size:clamp(.95rem,1.7cqw,1.3rem)}
.slide .sh5 svg{width:clamp(90px,15cqw,180px);height:auto;fill:#5d8c3a;background:#bcdcff;border-radius:8px;border:3px solid #373737}
.slide [data-mcw]{position:relative}
.slide .probe{display:none!important}
.slide .row3{display:flex;gap:clamp(14px,3cqw,44px);justify-content:center;align-items:flex-end;flex-wrap:wrap;width:100%}
.slide .lead2{font-size:clamp(1.1rem,2.3cqw,1.7rem);color:var(--muted);max-width:32em}
.slide .duo{display:grid;grid-template-columns:1fr 1fr;gap:clamp(14px,3cqw,40px);align-items:center;width:100%}
.slide .duo>*{min-width:0}
/* 3D blocks */
.cb{margin:0;display:grid;justify-items:center;gap:10px;cursor:grab;touch-action:none;user-select:none;--s:clamp(70px,13cqw,170px)}
.cb.big{--s:clamp(120px,24cqw,300px)}
.cb figcaption,.mb figcaption{font-family:var(--display);font-size:clamp(.95rem,1.7cqw,1.3rem)}
.cube3{width:calc(var(--s)*1.6);height:calc(var(--s)*1.6);display:grid;place-items:center;perspective:calc(var(--s)*6);position:relative}
.cube3 .rig{position:relative;width:var(--s);height:var(--s);transform-style:preserve-3d;transform:rotateX(-22deg) rotateY(30deg);animation:spin 14s linear infinite}
.cb.held .rig,.mb.held .rig{animation:none;transform:rotateX(var(--rx)) rotateY(var(--ry))}
@keyframes spin{from{transform:rotateX(-22deg) rotateY(0)}to{transform:rotateX(-22deg) rotateY(-360deg)}}
.cube3 .f{position:absolute;inset:0;background-size:100% 100%;image-rendering:pixelated;backface-visibility:hidden}
.cube3 .ft{transform:translateZ(calc(var(--s)/2))}
.cube3 .bk{transform:rotateY(180deg) translateZ(calc(var(--s)/2))}
.cube3 .rt{transform:rotateY(90deg) translateZ(calc(var(--s)/2));filter:brightness(.8)}
.cube3 .lf{transform:rotateY(-90deg) translateZ(calc(var(--s)/2));filter:brightness(.8)}
.cube3 .tp{transform:rotateX(90deg) translateZ(calc(var(--s)/2));filter:brightness(1.08)}
.cube3 .bt{transform:rotateX(-90deg) translateZ(calc(var(--s)/2));filter:brightness(.6)}
.cube3 .tint{background-color:var(--tint);background-blend-mode:multiply}
.cb .drop{position:absolute;inset:0;display:none;place-items:center}
.cb .drop>img{width:calc(var(--s)*.42);image-rendering:pixelated;animation:bob 1.6s ease-in-out infinite}
.cb .drop .rig.mini{width:calc(var(--s)*.3);height:calc(var(--s)*.3);animation:spin 3s linear infinite,bob 1.6s ease-in-out infinite;--s:calc(var(--s)*.3)}
.cb .drop .rig.mini .f{transform-origin:center}
.cb.mined>.cube3>.rig{transform:scale(0)!important;transition:transform .25s ease-in;animation:none}
.cb.mined .drop{display:grid}
@keyframes bob{0%,100%{translate:0 0}50%{translate:0 -12%}}
/* 3D mobs */
.mb{margin:0;display:grid;justify-items:center;gap:8px;cursor:grab;touch-action:none;user-select:none;--p:clamp(3.4px,.62cqw,8.4px)}
.mb.small{--p:clamp(1.6px,.3cqw,4px)}
.mob3{width:calc(var(--p)*30);height:calc(var(--p)*38);display:grid;place-items:center;perspective:calc(var(--p)*200)}
.mb-enderman .mob3{height:calc(var(--p)*48)}
.mob3 .rig{position:relative;width:0;height:0;transform-style:preserve-3d;transform:rotateX(-10deg) rotateY(25deg);animation:mspin 18s linear infinite;translate:0 calc(var(--p)*-16)}
.mb-creeper .mob3 .rig{translate:0 calc(var(--p)*-19)}
.mb-enderman .mob3 .rig{translate:0 calc(var(--p)*-8)}
@keyframes mspin{from{transform:rotateX(-10deg) rotateY(0)}to{transform:rotateX(-10deg) rotateY(-360deg)}}
.mob3 .pt{position:absolute;transform-style:preserve-3d;transform:translate3d(calc(var(--x)*var(--p)),calc((var(--y) - var(--ph)/2)*var(--p)),calc(var(--z)*var(--p)))}
.mob3 .sw{position:absolute;transform-style:preserve-3d}
.mob3 .bx{position:absolute;transform-style:preserve-3d}
.mob3 .f{position:absolute;width:calc(var(--w)*var(--p));height:calc(var(--h)*var(--p));left:calc(var(--w)*var(--p)/-2);top:calc(var(--h)*var(--p)/-2);image-rendering:pixelated;background-repeat:no-repeat;backface-visibility:hidden}
.mob3 .ft{transform:translateZ(calc(var(--bd)*var(--p)/2))}
.mob3 .bk{transform:rotateY(180deg) translateZ(calc(var(--bd)*var(--p)/2))}
.mob3 .rt{transform:rotateY(-90deg) translateZ(calc(var(--bw)*var(--p)/2));filter:brightness(.82)}
.mob3 .lf{transform:rotateY(90deg) translateZ(calc(var(--bw)*var(--p)/2));filter:brightness(.82)}
.mob3 .tp{transform:rotateX(90deg) translateZ(calc(var(--bh)*var(--p)/2))}
.mob3 .bt{transform:rotateX(-90deg) translateZ(calc(var(--bh)*var(--p)/2));filter:brightness(.6)}
/* arms and legs swing from the top */
.mob3 .sw>.bx{transform:translateY(calc(var(--ph)*var(--p)/2))}
.mob3 .zarm{rotate:x 90deg}
/* Opposite limbs are half a step apart (a negative delay): "reverse" does nothing on a swing that is the same both ways. */
.mob3 .leg,.mob3 .arm2{animation:walk 1.2s ease-in-out infinite}
.mob3 .leg2,.mob3 .arm{animation:walk 1.2s ease-in-out -.6s infinite}
@keyframes walk{0%,100%{rotate:x 22deg}50%{rotate:x -22deg}}
.mb-enderman .mob3 .sw{animation-name:walkslow;animation-duration:1.8s}
.mb-enderman .mob3 .leg2,.mb-enderman .mob3 .arm{animation-delay:-.9s}
@keyframes walkslow{0%,100%{rotate:x 12deg}50%{rotate:x -12deg}}
.mb .flat{display:none}
/* day and night */
.dn{position:relative;width:min(980px,100%);aspect-ratio:16/8;border:3px solid var(--ink);border-radius:8px;overflow:hidden;background:var(--sky,rgb(120,167,255));transition:background .3s}
.dn .sky{position:absolute;inset:0}
.dn .stars b{position:absolute;width:3px;height:3px;background:#fff;opacity:calc((var(--t,0) - .55)*2.4)}
.dn .orb{position:absolute;width:13%;left:43.5%;top:6%;transform-origin:50% 420%;image-rendering:pixelated;mix-blend-mode:screen}
.dn .orb img{width:100%;image-rendering:pixelated;display:block;mix-blend-mode:screen}
.dn .sun{rotate:calc(var(--t,0)*180deg)}
.dn .moon{rotate:calc(var(--t,0)*180deg - 180deg);width:16%;left:42%}
.dn .sun img{rotate:calc(var(--t,0)*-180deg)}
.dn .moon img{rotate:calc(180deg - var(--t,0)*180deg)}
.dn .ground{position:absolute;left:0;right:0;bottom:0;height:16%;display:grid;grid-template-columns:repeat(12,1fr)}
.dn .ground i{background-size:100% 100%;image-rendering:pixelated;aspect-ratio:1}
.dn .shade{position:absolute;inset:0;background:#06081C;opacity:calc(var(--t,0)*.45);pointer-events:none}
.dn .walkers{position:absolute;left:0;right:0;bottom:15%;display:flex;justify-content:space-around;align-items:flex-end;opacity:calc((var(--t,0) - .55)*3);z-index:1;pointer-events:none}
.dn .walkers .mb{--p:clamp(1.8px,.36cqw,4.6px)}
.dn .walkers .mob3{height:calc(var(--p)*34)}
.dn .dn-r{position:absolute;bottom:3%;left:50%;translate:-50% 0;width:40%;z-index:3;accent-color:#FED83D}
body.aud .dn .dn-r{display:none}
/* portal */
.ptl{position:relative;display:grid;grid-template-columns:auto 1fr;gap:clamp(14px,3cqw,40px);align-items:center;width:min(1000px,100%)}
.ptl .frame{display:grid;grid-template-columns:repeat(4,1fr);width:clamp(110px,18cqw,220px);padding:0;border:0;background:none;cursor:pointer}
.ptl .frame i{aspect-ratio:1;background-size:100% 100%;image-rendering:pixelated}
.ptl .frame .pp{background-image:url(mc_block_nether_portal.png);background-size:100% 3200%;animation:portal 1.6s steps(32) infinite;opacity:.9}
@keyframes portal{from{background-position:0 0}to{background-position:0 100%}}
.ptl .worlds{position:relative;aspect-ratio:16/10}
.ptl .worlds figure{position:absolute;inset:0;margin:0;display:grid;gap:8px;opacity:0;transition:opacity .4s}
.ptl .worlds figure.on{opacity:1}
.ptl .worlds .mc{width:100%;border:3px solid var(--ink);border-radius:6px;overflow:hidden}
.ptl .worlds figcaption{font-family:var(--display);font-size:clamp(1.3rem,3cqw,2.4rem)}
.ptl .flash{position:absolute;inset:0;background:radial-gradient(#B455E0,#4B1C7A);opacity:0;pointer-events:none;border-radius:8px}
.ptl.go .flash{animation:flash .7s ease-out}
@keyframes flash{0%{opacity:.85}100%{opacity:0}}
/* hotbar */
.hb{display:grid;gap:10px;justify-items:center;width:100%}
.hb .tips{min-height:clamp(64px,10cqw,120px);display:grid;place-items:end center;width:100%}
.hb .tw{display:none}.hb .tw.on{display:block}
.tip{background:rgba(16,0,16,.94);border:3px solid;border-image:linear-gradient(#5000FF,#28007F) 1;padding:.45em .8em;display:grid;gap:.15em;text-align:right;font-size:clamp(1rem,2.2cqw,1.7rem);box-shadow:0 0 0 2px #100010;max-width:min(640px,90cqw)}
.tip b{font-family:var(--display);font-weight:400}
.tip span{color:#AAAAAA}
.tip span.pu{color:#A85CF0;font-style:italic}
.hb .bar{display:flex;background:#555;border:3px solid #222;padding:3px;gap:0}
.hb .sl,.ci .sl{width:clamp(50px,8.4cqw,96px);aspect-ratio:1;background:#8B8B8B;border:3px solid;border-color:#373737 #fff #fff #373737;padding:clamp(4px,.9cqw,10px);display:grid;place-items:center;cursor:pointer}
.hb .sl img,.ci .sl canvas{width:100%;height:100%;image-rendering:pixelated;object-fit:contain}
.hb .sl.on{outline:4px solid #fff;outline-offset:-1px;position:relative;z-index:1;transform:scale(1.08)}
/* flip cards */
.fl{border:0;background:none;padding:0;perspective:900px;display:grid;cursor:pointer;font:inherit;color:inherit;min-width:0}
.fl>span{grid-area:1/1;backface-visibility:hidden;transition:transform .5s;border:3px solid var(--ink);border-radius:8px;box-shadow:0 4px 0 var(--ink);padding:clamp(10px,1.6cqw,20px);display:grid;gap:6px;place-content:center;font-size:clamp(1rem,2cqw,1.5rem);min-height:clamp(70px,10cqw,130px);background:var(--surface)}
.fl .fa{font-weight:700}
.fl .fb{transform:rotateY(180deg);background:var(--grass-soft);font-weight:700}
.fl.on .fa{transform:rotateY(-180deg)}.fl.on .fb{transform:rotateY(0)}
.fl .q{font-family:var(--display);font-size:2em;color:var(--muted);line-height:1}
.fl small{font-weight:400;color:var(--muted);font-size:.8em}
.fls{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:clamp(10px,2cqw,20px);width:100%}
/* votes */
.vt{display:grid;grid-template-columns:1fr auto 1fr;gap:16px;width:100%;align-items:stretch}
.vt .or{align-self:center;font-family:var(--display);color:var(--muted);font-size:clamp(1rem,2cqw,1.6rem)}
.vo{border:3px solid var(--ink);border-radius:8px;background:var(--surface);box-shadow:0 5px 0 var(--ink);padding:1em;display:grid;gap:.4em;text-align:right;font:inherit;color:inherit;cursor:pointer;font-size:clamp(1.05rem,2.3cqw,1.8rem);font-weight:700}
.vo .l{font-family:var(--display);font-weight:400;color:var(--grass);font-size:1.6em;line-height:1}
.vo .bar{height:12px;background:var(--sunk);border-radius:6px;overflow:hidden}
.vo .bar i{display:block;height:100%;width:0;background:var(--grass);transition:width .3s}
.vo .n{font-family:var(--display);font-weight:400;font-size:1.3em}
.vo.lead{border-color:var(--grass);box-shadow:0 5px 0 var(--grass)}
/* timer */
.tm{border:3px solid var(--ink);border-radius:10px;background:var(--console);color:var(--console-ink);font-family:var(--mono);font-size:clamp(2rem,7cqw,5rem);padding:.1em .6em;cursor:pointer;line-height:1.2}
.tm.run{color:#9BE36D}.tm.done{color:#FF6B57;animation:blink 1s steps(2) infinite}
@keyframes blink{50%{opacity:.35}}
/* sorting */
.so{display:grid;gap:clamp(12px,2.4cqw,26px);width:100%}
.so .pool{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;min-height:clamp(56px,8cqw,96px)}
.so .it{width:clamp(52px,8cqw,92px);aspect-ratio:1;background:#8B8B8B;border:3px solid;border-color:#373737 #fff #fff #373737;padding:6px;cursor:pointer}
.so .it img,.so .got img{width:100%;image-rendering:pixelated}
.so .it.gone{visibility:hidden}
.so .bks{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.so .bk{border:3px solid var(--ink);border-radius:8px;background:var(--surface);padding:10px;display:grid;gap:8px;align-content:start;min-height:clamp(110px,16cqw,200px)}
.so .bk b{font-family:var(--display);font-weight:400;font-size:clamp(1.1rem,2.4cqw,1.8rem)}
.so .in{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
.so .got{display:none;width:clamp(46px,6.6cqw,76px);text-align:center;cursor:pointer}
.so .got.on{display:grid;animation:pop .35s}
.so .got small{font-size:clamp(.6rem,1cqw,.85rem);line-height:1.1}
@keyframes pop{from{transform:scale(.3)}to{transform:none}}
/* zoom */
.zm{display:grid;gap:12px;justify-items:center}
.zm .win{width:clamp(200px,34cqw,400px);aspect-ratio:1;display:grid;place-items:center;background:var(--slot-in);border:3px solid var(--ink);border-radius:6px;overflow:hidden}
.zm .pic{position:relative;width:calc(8% + var(--z,0)*92%);aspect-ratio:1}
.zm .pic img{width:100%;height:100%;image-rendering:pixelated;display:block}
.zm .grid{position:absolute;inset:0;background-image:linear-gradient(rgba(0,0,0,.35) 1px,transparent 1px),linear-gradient(90deg,rgba(0,0,0,.35) 1px,transparent 1px);background-size:6.25% 6.25%;opacity:0;transition:opacity .3s}
.zm.gridon .grid{opacity:1}
.zm .zm-r{width:clamp(200px,34cqw,400px);accent-color:var(--grass)}
body.aud .zm .zm-r{visibility:hidden}
.zm .n256{font-family:var(--display);font-size:clamp(2rem,6cqw,4.5rem);color:var(--grass);opacity:var(--z,0)}
/* class board */
.fld{display:inline-block;min-width:4ch;border-bottom:3px solid var(--grass);color:var(--ink);font-weight:800;padding:0 .2em;outline:none;cursor:text}
.fld.empty{color:var(--muted);font-weight:400}
.fld:focus{background:var(--grass-soft)}
body.aud .fld{cursor:default}
.board{display:grid;gap:clamp(8px,1.6cqw,16px);width:min(900px,100%);text-align:right;font-size:clamp(1.15rem,2.6cqw,2rem);background:var(--surface);border:3px solid var(--grass);border-radius:10px;padding:clamp(12px,2cqw,24px);box-shadow:0 5px 0 var(--grass)}
.board .tag{font-size:.6em;color:var(--grass);font-weight:800;letter-spacing:.03em}
.c3s{display:grid;gap:12px;justify-items:center}
.c3s .pick{display:flex;gap:14px}
.sw3{width:clamp(56px,9cqw,110px);aspect-ratio:1;border:4px solid var(--ink);border-radius:8px;cursor:pointer}
.sw3.empty{background:repeating-linear-gradient(45deg,var(--sunk) 0 8px,var(--surface) 8px 16px)!important}
.dyes{display:flex;gap:6px;flex-wrap:wrap;justify-content:center;max-width:min(560px,92cqw)}
.dy{width:clamp(26px,3.6cqw,42px);aspect-ratio:1;border:3px solid var(--ink);border-radius:4px;cursor:pointer;padding:0;font-weight:800}
.dy.on{outline:3px solid var(--grass);outline-offset:2px}
.dy.er{background:var(--surface)}
body.aud .dyes{visibility:hidden}
.chs{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.chs button{border:3px solid var(--ink);border-radius:999px;background:var(--surface);font:inherit;font-weight:800;padding:.2em .9em;cursor:pointer;font-size:clamp(.95rem,1.9cqw,1.4rem)}
.chs button.on{background:var(--grass);color:var(--grass-ink);border-color:var(--grass)}
.p16{display:grid;gap:10px;justify-items:center}
.grid16{display:grid;grid-template-columns:repeat(16,1fr);width:clamp(200px,30cqw,360px);aspect-ratio:1;border:3px solid var(--ink);background:repeating-conic-gradient(var(--slot-in) 0 25%,var(--surface) 0 50%) 0 0/12.5% 12.5%;direction:ltr;touch-action:none;cursor:crosshair}
.grid16 i{border:1px solid rgba(0,0,0,.12)}
.ci{display:grid;gap:10px;justify-items:center}
.ci .sl.big{width:clamp(80px,13cqw,150px)}
.ci .ci-n{color:#FFFF55}
.ci .sl img{width:100%;height:100%;image-rendering:pixelated;object-fit:contain}
.fl .ico{width:clamp(40px,6cqw,72px);image-rendering:pixelated;justify-self:center}
.wc2{display:grid;gap:clamp(6px,1.2cqw,12px);width:min(900px,100%);text-align:right;font-size:clamp(1.05rem,2.3cqw,1.75rem);background:#F6EFD9;color:#2A1F12;border:4px solid #5A3E1B;border-radius:6px;padding:clamp(14px,2.4cqw,28px);box-shadow:0 6px 0 #5A3E1B}
.wc2 .r{display:grid;grid-template-columns:clamp(90px,15cqw,170px) 1fr;gap:12px;align-items:baseline;border-bottom:2px dotted #B59B6A;padding-bottom:6px}
.wc2 small{color:#7A5A2A;font-weight:800;font-size:.7em}
.wc2 .fld{color:#2A1F12;border-color:#B59B6A}
.wc2 .cols{display:flex;gap:10px}
.wc2 .cols i{width:1.6em;aspect-ratio:1;border:3px solid #2A1F12;border-radius:4px}
.wc2 .cols i.empty{background:repeating-linear-gradient(45deg,#E9DFC2 0 6px,#F6EFD9 6px 12px)}
.wc2 em{font-style:normal;color:#7A5A2A}
/* scenes made of real blocks */
.scene{display:grid;grid-template-columns:repeat(var(--cols),1fr);width:min(760px,100%);border:3px solid var(--ink);border-radius:6px;overflow:hidden;background:var(--air,#7EC0EE);position:relative}
.scene>i{aspect-ratio:1;background-size:100% 100%;image-rendering:pixelated;position:relative}
.scene>i.tint{background-color:#59A43A;background-blend-mode:multiply}
.scene .hot{position:absolute;z-index:2}
.pin{width:clamp(34px,5cqw,58px);aspect-ratio:1;border-radius:50%;border:3px solid #fff;background:var(--grass);color:#fff;font-family:var(--display);font-size:clamp(1rem,2.2cqw,1.6rem);display:grid;place-items:center;cursor:pointer;box-shadow:0 3px 8px rgba(0,0,0,.4)}
.pin .lbl{position:absolute;top:110%;white-space:nowrap;background:rgba(16,0,16,.92);color:#fff;font-family:var(--body);font-weight:700;padding:.15em .6em;border-radius:4px;font-size:clamp(.85rem,1.7cqw,1.25rem);opacity:0;transition:opacity .3s;pointer-events:none}
.pin.on .lbl{opacity:1}
.pin.on{background:#5000FF}
.scene .skel{left:70%;bottom:21%;display:flex;align-items:flex-end;pointer-events:none}
.scene .skel .mb{--p:clamp(1.6px,.34cqw,4.4px)}
.scene .skel .mob3 .rig{animation:none;transform:rotateX(-8deg) rotateY(-35deg) rotateZ(78deg);translate:0 0}
.scene .skel .swd{width:clamp(22px,4cqw,50px);image-rendering:pixelated;rotate:-40deg;margin-inline-start:-8px}
.hide{visibility:hidden}
.reveal-line{opacity:0;transition:opacity .4s}
.reveal-line.on{opacity:1}
.stk2{display:flex;gap:clamp(18px,4cqw,56px);justify-content:center;align-items:flex-end;flex-wrap:wrap;width:100%}
.stk2 figure{margin:0;display:grid;gap:8px;justify-items:center}
.stk2 .g{display:grid;gap:2px}
.stk2 .g img{width:100%;image-rendering:pixelated;display:block}
.stk2 figcaption{font-family:var(--display);font-size:clamp(1.4rem,3.2cqw,2.6rem);line-height:1}
.stk2 figcaption small{display:block;font-family:var(--body);font-size:.45em;color:var(--muted)}
.steps{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;width:100%;counter-reset:s}
.steps>div{border:3px solid var(--ink);border-radius:8px;background:var(--surface);padding:12px 10px;display:grid;gap:6px;justify-items:center;text-align:center;font-size:clamp(.9rem,1.7cqw,1.25rem);box-shadow:0 4px 0 var(--ink)}
.steps>div::before{counter-increment:s;content:counter(s);font-family:var(--display);color:var(--grass);font-size:1.8em;line-height:1}
.steps b{font-family:var(--display);font-weight:400;font-size:1.15em}
.steps .ico{width:clamp(40px,6cqw,72px);image-rendering:pixelated}
.steps .ico.k{font-family:var(--body);font-weight:800;font-size:clamp(.85rem,1.6cqw,1.2rem);border:2px solid var(--ink);border-radius:6px;padding:.2em .5em;width:auto;background:var(--grass-soft)}
.vid iframe{width:min(1100px,100%);aspect-ratio:16/9;border:0;border-radius:8px}
/* teacher area */
.tch .next{margin-top:18px;background:var(--surface);border:3px solid var(--grass);border-radius:10px;padding:18px;display:grid;gap:16px;box-shadow:0 5px 0 var(--grass)}
.tch .nh{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap}
.tch .nh small{color:var(--grass);font-weight:800}
.tch .nh h2{font-size:clamp(1.4rem,3vw,2rem)}
.tch .btn.big{font-size:1.25rem;padding:.6em 1.4em}
.tch .tl{display:flex;gap:4px;width:100%;overflow-x:auto}
.tch .tl>div{min-width:92px;border-top:8px solid var(--c);background:var(--bg);border-radius:4px;padding:8px;display:grid;gap:2px;align-content:start}
.tch .tl b{font-size:.95rem;line-height:1.25}
.tch .tl small{color:var(--muted);font-variant-numeric:tabular-nums;font-size:.8rem}
.tch .tl span{font-size:.8rem;color:var(--muted);line-height:1.3}
.tch .chk{display:grid;gap:10px}
.tch .ck{display:grid;grid-template-columns:auto 1fr;gap:12px;align-items:start}
.tch .ck>i{width:22px;height:22px;border-radius:50%;border:3px solid var(--line);margin-top:3px;display:grid;place-items:center}
.tch .ck.ok>i{background:var(--grass);border-color:var(--grass)}
.tch .ck.ok>i::after{content:"✓";color:#fff;font-style:normal;font-size:13px;font-weight:800}
.tch .ck.bad>i{background:var(--red);border-color:var(--red)}
.tch .ck.bad>i::after{content:"!";color:#fff;font-style:normal;font-size:13px;font-weight:800}
.tch .ck.man>i{border-style:dashed}
.tch .ck small{color:var(--muted);display:block}
.tch .lessons{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.tch .ls{border:1px solid var(--line);border-radius:8px;padding:12px;display:grid;gap:4px;background:var(--bg)}
.tch .ls.cur{border:2px solid var(--grass)}
.tch .ls small{color:var(--muted)}
.tch .ls span{color:var(--muted);font-size:.9rem}
.tch .ls .btn{justify-self:start;margin-top:6px}
.tch .bview{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px}
.tch .bview div{background:var(--bg);border-radius:6px;padding:8px 10px;display:grid}
.tch .bview small{color:var(--muted);font-size:.8rem}
.tch details>summary{cursor:pointer;list-style:none}
.tch details>summary::-webkit-details-marker{display:none}
.tch details>summary h2{display:inline}
.tch details>summary::before{content:"+ ";font-weight:800;color:var(--grass)}
.tch details[open]>summary::before{content:"− "}
/* full-screen view on the teacher's laptop (projector mirrors the laptop) */
.fsv{position:fixed;inset:0;z-index:50;background:var(--bg);display:grid;grid-template-rows:1fr auto}
.fsv .stage{min-height:0;overflow:auto}
.fsv .fsbar{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 14px;background:var(--surface);border-top:1px solid var(--line);font-size:.85rem;color:var(--muted)}
/* lesson 3: the Crafting Table grid, and the class recipe */
.cr{display:inline-flex;align-items:center;gap:clamp(6px,1.2cqw,14px);background:#C6C6C6;border:3px solid;border-color:#fff #555 #555 #fff;border-radius:4px;padding:clamp(6px,1.2cqw,14px);--c:clamp(34px,5.4cqw,64px)}
.cr .cg{display:grid;grid-template-columns:repeat(3,var(--c));gap:3px}
.cr .cs{width:var(--c);height:var(--c);box-sizing:border-box;background:#8B8B8B;border:3px solid;border-color:#373737 #fff #fff #373737;padding:clamp(3px,.6cqw,7px);position:relative;display:grid;place-items:center;font:inherit;color:inherit}
.cr .cs img{width:100%;height:100%;image-rendering:pixelated;display:block}
.cr .co{width:calc(var(--c)*1.25);height:calc(var(--c)*1.25)}
.cr .co b{position:absolute;bottom:0;right:4px;color:#fff;font-family:var(--display);font-weight:400;font-size:clamp(1rem,2cqw,1.6rem);text-shadow:2px 2px 0 #3f3f3f}
.cr .co.q{font-family:var(--display);font-size:clamp(1.4rem,3cqw,2.4rem);color:#3f3f3f}
.cr .ca{font-size:clamp(1.2rem,2.6cqw,2.2rem);color:#8B8B8B}
.cr .nm,.rcb .nm{display:none;font-size:clamp(.55rem,.95cqw,.75rem);line-height:1.05;color:#1d1d1d;text-align:center;font-weight:700;word-break:break-word}
.cr .nomc img,.rcb .nomc img{display:none}
.cr .nomc .nm,.rcb .nomc .nm{display:block}
.cr .co canvas{width:100%;height:100%;image-rendering:pixelated}
.slide figure.crf{margin:0;display:grid;gap:8px;justify-items:center}
.slide figure.crf.sm .cr{--c:clamp(20px,2.5cqw,36px)}
.slide figure.crf figcaption{font-weight:700;font-size:clamp(1rem,2cqw,1.5rem);text-align:center}
.slide figure.crf figcaption small{display:block;font-weight:400;color:var(--muted)}
.fls.g4{grid-template-columns:repeat(4,minmax(0,1fr))}
.code4{display:grid;gap:6px;justify-items:start;padding:clamp(12px,2cqw,22px);border-radius:12px;background:#1d2420;border:2px solid #3B8735;font-weight:700;font-size:clamp(14px,1.8cqw,22px);text-align:start}
.code4 > div{margin-inline-start:calc(var(--d) * 1.6em);padding:4px 10px;border-radius:8px;background:#2B6A99;color:#fff}
.code4 > div:first-child{background:#A0722F}
.sl4{margin:0;display:grid;gap:6px;justify-items:center}
.sl4 .scene{width:clamp(130px,20cqw,240px)}
.sl4 figcaption{font-weight:700}
.ar4{font-size:clamp(2rem,5cqw,4rem);align-self:center}
.sky4{display:flex;gap:8px;justify-content:center}
.slide img.big4{width:clamp(64px,11cqw,130px);height:auto;aspect-ratio:1;object-fit:cover;object-position:top;image-rendering:pixelated}
.sky4 i{display:block;width:clamp(48px,8cqw,100px);aspect-ratio:1;border-radius:8px;border:2px solid #fff3}
.fl .fa .cr{--c:clamp(18px,2.5cqw,40px);padding:clamp(4px,.7cqw,9px);gap:clamp(3px,.6cqw,8px)}
.fl .fa .cr .ca{font-size:clamp(.9rem,1.6cqw,1.4rem)}
.fl .fb .ico{width:clamp(56px,9cqw,110px);height:auto;image-rendering:pixelated;justify-self:center}
.rcb{display:grid;gap:clamp(8px,1.4cqw,16px);justify-items:center}
.rcb .cs{cursor:pointer}
.rcb .pal{display:grid;grid-template-columns:repeat(9,auto);gap:4px;justify-content:center}
.rcb .pi{width:clamp(28px,3.6cqw,48px);aspect-ratio:1;box-sizing:border-box;background:#8B8B8B;border:3px solid;border-color:#373737 #fff #fff #373737;padding:4px;cursor:pointer;display:grid;place-items:center;font:inherit}
.rcb .pi img{width:100%;height:100%;image-rendering:pixelated}
.rcb .pi.on{outline:4px solid var(--gold,#F2C200);outline-offset:1px}
.rcb .pi.er{font-size:1.4rem;color:#fff;font-weight:700}
.rcb .need{font-weight:700;font-size:clamp(.95rem,1.8cqw,1.35rem);text-align:center}
.rcb .need span{display:inline-block;margin:0 .35em}
@media (prefers-reduced-motion:reduce){.cube3 .rig,.mob3 .rig{animation:none}}
`;

/* ---------- a scene for "what happened here?" made of real blocks ---------- */
const SB = { " ":"", g:"block_grass_block_top", G:"block_grass_block_side", d:"block_dirt", c:"block_cobblestone", m:"block_mossy_cobblestone",
  b:"block_stone_bricks", k:"block_cracked_stone_bricks", o:"block_obsidian", y:"block_crying_obsidian", r:"block_reinforced_deepslate_side", S:"block_sculk", D:"block_deepslate", n:"block_netherrack", s:"block_stone", l:"block_oak_leaves" };
function blockScene(rows, air, pins){
  const cols = rows[0].length;
  const cells = rows.join("").split("").map(ch => SB[ch] ? `<i ${ch==="l"?'class="tint"':""} style="background-image:url(${T(SB[ch])})"></i>` : `<i></i>`).join("");
  return `<div class="scene" style="--cols:${cols};--air:${air}">${cells}${pins||""}</div>`;
}
const pin = (id, n, label, x, y) => `<button class="pin hot" data-c="rv" data-id="${id}" style="left:${x}%;top:${y}%">${n}<span class="lbl">${label}</span></button>`;

/* ---------- items used in the deck ---------- */
const IT = {
  sword:{ tex:"item_diamond_sword", name:"Diamond Sword", lines:["+7 נזק"], r:"common" },
  bow:{ tex:"item_bow", name:"Bow", lines:["יורה חצים מרחוק"], r:"common" },
  pearl:{ tex:"item_ender_pearl", name:"Ender Pearl", lines:["זורקים, ועוברים לשם"], r:"common" },
  apple:{ tex:"item_golden_apple", name:"Golden Apple", lines:["מרפא, ונותן לבבות זהב"], r:"rare" },
  totem:{ tex:"item_totem_of_undying", name:"Totem of Undying", lines:["מציל ממוות, פעם אחת"], r:"uncommon" },
  elytra:{ tex:"item_elytra", name:"Elytra", lines:["כנפיים לרחף איתן"], r:"epic" },
  bread:{ tex:"item_bread", name:"Bread", lines:["אוכל פשוט"], r:"common" },
  compass:{ tex:"item_compass_00", name:"Compass", lines:["מצביע הביתה"], r:"common" },
  potato:{ tex:"item_poisonous_potato", name:"Poisonous Potato", lines:["...?"], r:"common" },
  pick:{ tex:"item_iron_pickaxe", name:"Iron Pickaxe" }, diamond:{ tex:"item_diamond", name:"Diamond" },
  rod:{ tex:"item_fishing_rod", name:"Fishing Rod" }, trident:{ tex:"item_trident", name:"Trident" }, beef:{ tex:"item_cooked_beef", name:"Steak" },
  emerald:{ tex:"item_emerald", name:"Emerald" }, mace:{ tex:"item_mace", name:"Mace" }
};
const hbItems = keys => keys.map(k => IT[k]);
const stackOf = (tex, n, cols, w) => `<div class="g" style="grid-template-columns:repeat(${cols},1fr);width:${w}">${img(tex).repeat(n)}</div>`;

/* ---------- lesson 3: Crafting Table recipes ---------- */
// The English name under a missing picture: "item_gold_ingot" -> "Gold Ingot".
const nm = t => t.replace(/^(item|block)_/, "").replace(/_00$/, "").replace(/_front$/, "").split("_").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
const cslot = t => t ? `<span class="cs" data-mcw>${img(t)}<small class="nm">${nm(t)}</small></span>` : `<span class="cs"></span>`;
// One recipe: the 3x3 grid, an arrow, and what comes out ("?" hides it).
function craft3(g, out, n){
  const res = out === "?" ? `<span class="cs co q">?</span>`
    : `<span class="cs co" data-mcw>${img(out)}<small class="nm">${nm(out)}</small>${n > 1 ? `<b>${n}</b>` : ""}</span>`;
  return `<div class="cr" dir="ltr"><div class="cg">${g.map(cslot).join("")}</div><span class="ca">➜</span>${res}</div>`;
}
const R3 = {
  torch:["","item_coal","","","item_stick","","","",""],
  sword:["","item_diamond","","","item_diamond","","","item_stick",""],
  apple:["item_gold_ingot","item_gold_ingot","item_gold_ingot","item_gold_ingot","item_apple","item_gold_ingot","item_gold_ingot","item_gold_ingot","item_gold_ingot"],
  bread:["","","","item_wheat","item_wheat","item_wheat","","",""],
  bow:["","item_stick","item_string","item_stick","","item_string","","item_stick","item_string"],
  pick:["item_iron_ingot","item_iron_ingot","item_iron_ingot","","item_stick","","","item_stick",""],
  compass:["","item_iron_ingot","","item_iron_ingot","item_redstone","item_iron_ingot","","item_iron_ingot",""],
  tnt:["item_gunpowder","block_sand","item_gunpowder","block_sand","item_gunpowder","block_sand","item_gunpowder","block_sand","item_gunpowder"],
  stick:["","item_copper_ingot","","item_copper_ingot","item_stick","item_copper_ingot","","item_stick",""],
  dirt:["","","","","block_dirt","","","",""]
};
const guess3 = (id, g, out, name) => flip(id, craft3(g, "?"), `${img(out, "ico")}<b>${name}</b>`);
// The class recipe: pick a material, click a slot. It lives on the class board, next to the class item.
const RCP_PAL = ["item_stick","block_oak_planks","block_cobblestone","item_string","item_bone","item_coal","item_copper_ingot","item_iron_ingot","item_gold_ingot",
  "item_redstone","item_diamond","item_emerald","item_slime_ball","item_glowstone_dust","item_blaze_rod","item_ender_pearl","item_nether_star"];
// The class item's name and line, without its picture: the recipe's result slot shows the picture.
const classTip = () => `<div class="ci" data-c="ci"><div class="tip"><b class="ci-n"></b><span class="ci-l"></span></div></div>`;
const rbrush = board => board.rbrush === undefined ? RCP_PAL[0] : board.rbrush;
const rcpBoard = () => `<div class="rcb" data-c="rcp"><div class="cr" dir="ltr"><div class="cg">${[0,1,2,3,4,5,6,7,8].map(i => `<button class="cs" data-s="${i}" aria-label="משבצת ${i + 1}"></button>`).join("")}</div><span class="ca">➜</span><span class="cs co"><canvas width="16" height="16"></canvas><b class="rn"></b></span></div>
  <div class="pal">${RCP_PAL.map(t => `<button class="pi" data-t="${t}" data-mcw title="${nm(t)}">${img(t)}<small class="nm">${nm(t)}</small></button>`).join("")}<button class="pi er" data-t="" title="מחיקה">×</button></div>
  <div class="need"></div></div>`;

/* ======================================================================================
   LESSON 2 DECK: Minecraft in 3D, worlds, items, page 2, into the game
   ====================================================================================== */
const DECK2 = [
  { label:"פתיחה", html:`<div class="eye">שיעור 2 · מודים למיינקראפט</div><div class="row3">${cube("o1","grass",{label:false})}${mob("o2","creeper",{label:false})}</div><h1>עולמות וחפצים</h1><p class="sub">היום החפץ שלכם נכנס למשחק.</p>`,
    notes:"0–1 דק׳. בשבוע שעבר: הסרטון ודף 1. היום: קודם מה זה בכלל העולם של מיינקראפט, אחר כך איך בונים עולם, איך ממציאים חפץ, ובסוף כל אחד מכניס חפץ משלו למשחק. גוררים את הקובייה או את ה־Creeper כדי לסובב אותם." },

  { label:"קוביות", html:`<h2>הכול כאן קוביות</h2><div class="row3">${["grass","stone","log","sand","diamond","tnt"].map((k, i) => cube("b"+i, k, {mine:true})).join("")}</div>`,
    notes:"1–2 דק׳. בשביל מי שלא שיחק: כל העולם בנוי מקוביות של מטר על מטר. שוברים כל קובייה, והיא הופכת לחפץ קטן שאוספים ובונים איתו במקום אחר. לוחצים על קובייה: היא נשברת וקופץ ממנה חפץ, בדיוק כמו במשחק. לחיצה נוספת מחזירה. שואלים: מה הייתם בונים מהן? מה יוצא מ־Diamond Ore?" },

  { label:"יצורים", html:`<h2>מי גר כאן?</h2><div class="row3">${mob("m1","steve")}${mob("m2","zombie")}${mob("m3","creeper")}${mob("m4","enderman")}</div>`,
    notes:"2–3 דק׳. Steve: זה אתם, השחקן. Zombie: תוקף, ויוצא רק בלילה. Creeper: מתגנב בשקט, ומתפוצץ. Enderman: שקט, עד שמסתכלים לו בעיניים. גוררים כל אחד כדי לסובב אותו. שואלים את מי ששיחק: ממי הכי מפחדים, ולמה? (שימו לב שכל אחד מזוהה מיד לפי הצורה והצבע.)" },

  { label:"יום ולילה", html:`<h2>יום ולילה</h2>${dayNight("dn1")}`,
    notes:"3–4 דק׳. מזיזים את המחוון שבתחתית התמונה לאט, מיום ללילה. בלילה יוצאים Zombies, Skeletons ו־Creepers. שואלים: מה עושים ביום? (בונים, אוספים.) ובלילה? (מסתתרים, או נלחמים.) זה חוק של העולם: הוא משנה מה השחקן עושה. נחזור לזה עוד מעט." },

  { label:"שלושה עולמות", html:`<h2>שלושה עולמות במשחק אחד</h2>${portal("p1")}`,
    notes:"4–5 דק׳. לוחצים על השער: עוברים מה־Overworld ל־Nether, ומשם ל־End. לכל עולם צבעים, יצורים וחוקים משלו. ב־Nether אין מים ואין לילה. ב־End יש דרקון. המשפט לסיום: עד סוף הקורס יהיה במשחק עוד עולם: שלכם." },

  { label:"מה קרה כאן?", html:`<h2>מה קרה כאן?</h2>${blockScene([
      "              ",
      "      yo      ",
      "     o  y     ",
      " b   o        ",
      " bk  y   o    ",
      " kb  oyoyo  m ",
      "GGGGGGGGGGGGGG",
      "dddddddddddddd"], "#9FC5E8",
      pin("w1",1,"חומה שבורה",8,32) + pin("w2",2,"שער לעולם אחר, הרוס",38,8) + pin("w3",3,"אבנים בוכות",62,50) + pin("w4",4,"מישהו השאיר כאן חרב",74,40)
      + `<div class="hot skel">${mob("wsk","skeleton",{label:false})}${img("item_iron_sword","swd")}</div>`)}
    <p class="sub reveal-line" data-c="rv" data-id="w5">אף אחד לא כתב כאן מילה. המקום סיפר את הסיפור.</p>`,
    notes:"5–8 דק׳. בלשים. שואלים: מה קרה כאן? לוחצים על המספרים אחד אחד, וכל פעם שואלים מה זה אומר. נותנים לשניים או שלושה לספר סיפור שלם: מי היה כאן, ולמה הכול הרוס? כל סיפור שונה, וכולם נכונים. בסוף לוחצים על השורה התחתונה (היא מופיעה). במשחק זה נקרא Ruined Portal: Mojang אף פעם לא הסבירו מי בנה אותו. בדיוק כמו ב־Diagon Alley: אף אחד לא הסביר, והבנו לבד." },

  { label:"משפט אחד", html:`<p class="quote">״ברברים על כלבי מלחמה, כולם בפרוות״</p><div class="fls">${flip("s1",'<span class="q">?</span>מה לובשים שם?',"פרוות. כולם.")}${flip("s2",'<span class="q">?</span>איזה חיות יש?',"כלבים, זאבים, דובים")}${flip("s3",'<span class="q">?</span>חם שם, או קר?',"קר. מאוד.")}</div>
    <div class="board"><span class="tag">העולם של הכיתה</span><span>${field("idea","העולם שלנו בכמה מילים")}</span></div>`,
    notes:"8–11 דק׳. קוראים את המשפט ושואלים את שלוש השאלות. הופכים כל כרטיס אחרי שענו. אף אחד לא סיפר להם, ובכל זאת הם יודעים: משפט אחד טוב עונה על המון שאלות. עכשיו בונים יחד עולם של הכיתה, שילווה אותנו עד סוף השיעור: לוחצים על השורה הירוקה ומקלידים את הרעיון שהכיתה בחרה. כמה הצעות, הצבעה מהירה, וכותבים. Enter מסיים." },

  { label:"שלושה צבעים", html:`<h2>שלושה צבעים. איזה עולם?</h2><div class="fls">${["nether","end","deep"].map((k, i) => flip("c"+i, `<span class="q">${"אבג"[i]}</span>${H.swatches(k)}`, `${H.sceneSVG(k)}<span>${H.SCENES[k].name}</span>`, "tall")).join("")}</div>`,
    notes:"11–13 דק׳. משחק ניחושים. רק מהצבעים. רמזים למי שצריך: א׳, תקרה במקום שמיים וחזירים שאוהבים זהב. ב׳, שמיים שחורים ויצורים גבוהים וסגולים. ג׳, מישהו ששומע כל צעד. לוחצים על כרטיס כדי להפוך אותו. המסקנה: זיהיתם עולם שלם משלושה ריבועים של צבע." },

  { label:"הצבעים שלנו", html:`<div class="duo"><div class="c3w"><h2>הצבעים של העולם שלנו</h2>${colors3()}</div><div class="board"><span class="tag">ומה רואים רק אצלנו?</span><span>${field("only","יצור, קובייה, צמח, בניין")}</span></div></div>`,
    notes:"13–14 דק׳. בוחרים יחד שלושה צבעים לעולם של הכיתה: לוחצים על צבע בפלטה (צבע רביעי מחליף את הראשון, לחיצה על ריבוע גדול מוחקת אותו). ודבר אחד שרואים רק בעולם שלנו. שואלים: אם מישהו נכנס לעולם שלנו, מה הדבר הראשון שהוא רואה?" },

  { label:"כמו... חוץ מ...", html:`<h2>ה־Nether: מיינקראפט, עם כמה דברים הפוכים</h2><div class="fls">${[["מים","זורמים","מתאדים מיד"],["מיטה","ישנים בה","מתפוצצת"],["למעלה","שמיים","תקרה של אבן"],["לילה","יש","אין"]].map((r, i) => flip("n"+i, `<b>${r[0]}</b><small>במיינקראפט הרגיל: ${r[1]}</small>`, `<b>${r[0]}</b>ב־Nether: ${r[2]}`)).join("")}</div>
    <div class="board"><span class="tag">העולם שלנו</span><span>זה כמו ${field("like","מקום מוכר")}, חוץ מזה ש${field("except","דבר אחד גדול שונה")}</span></div>`,
    notes:"14–16 דק׳. שואלים כרטיס אחרי כרטיס: מה קורה למים ב־Nether? ולמי שהולך לישון שם? הופכים אחרי שענו. ה־Nether לא הומצא מאפס: זה מיינקראפט, עם כמה דברים הפוכים. עכשיו העולם של הכיתה: כמו מה הוא, ומה הדבר הגדול ששונה בו? כותבים בשתי השורות." },

  { label:"חוקים", html:`<h2>חוקים משלו</h2><div class="fls">${flip("r1",`<span class="who">${H.mobFace("enderman")}</span><b>Enderman</b>`, `לא מסתכלים לו בעיניים.<small>אז הולכים עם הראש למטה.</small>`)}${flip("r2",`<span class="who">${H.mobFace("warden")}</span><b>Warden</b>`, `לא עושים רעש.<small>אז מתגנבים.</small>`)}${flip("r3",`<span class="who">${H.mobFace("piglin")}</span><b>Piglin</b>`, `מי שלובש זהב, הם לא תוקפים.<small>אז מחפשים זהב לפני שנכנסים.</small>`)}</div>`,
    notes:"16–17 דק׳. על כל אחד: מה החוק שלו? (הופכים.) ומה אתם עושים בגללו? בגלל החוק משחקים אחרת, וככה מזהים חוק טוב. ועוד: איך יודעים שהחוק קיים? ה־Enderman רועד וצועק, את ה־Warden שומעים מתקרב. לחוק טוב יש סימן שרואים או שומעים." },

  { label:"איזה חוק?", html:`<h2>איזה חוק יותר טוב?</h2>${vote("v1",[{l:"א",t:"בעולם שלי יורד שלג."},{l:"ב",t:"בעולם שלי, מי שעומד במקום קופא."}])}
    <div class="board"><span class="tag">החוק של העולם שלנו</span><span>${field("rule","מה אסור לעשות אצלנו? מה קורה רק אצלנו?")}</span></div>`,
    notes:"17–19 דק׳. הצבעה בהרמת יד: לוחצים על כל תשובה פעם אחת לכל יד (לחיצה ימנית מורידה). אחר כך: למה? א׳ הוא קישוט: השחקן עושה בדיוק מה שעשה קודם. ב׳ משנה את המשחק: אסור לעצור, אז איך בונים? איך נלחמים? עכשיו החוק של העולם שלנו: חוק שמשנה מה עושים בו. כותבים." },

  { label:"ולכן...", html:`<h2>ואם זה נכון, מה עוד משתנה?</h2><div class="fls">${flip("q1","<b>יש שם דרקונים</b>","אז אף אחד לא בונה בית מעץ.")}${flip("q2","<b>תמיד לילה</b>","אז לפיד שווה יותר מזהב.")}${flip("q3","<b>אין מים</b>","אז בקבוק מים הוא אוצר.")}</div>
    <div class="board"><span class="tag">בעולם שלנו, בגלל החוק</span><span>${field("conseq","מה עוד משתנה?")}</span></div>`,
    notes:"19–20 דק׳. יש דרקונים בעולם. מה האנשים שם עושים אחרת? נותנים להם להמציא, ורק אחר כך הופכים. לכל רעיון מגניב יש תוצאה, והתוצאה הופכת אותו לעולם. עכשיו: בגלל החוק שלנו, מה עוד משתנה? כותבים." },

  { label:"תעלומה", html:`<div class="duo"><div>${blockScene(["        ","DrrrrrrD","Dr    rD","Dr    rD","Dr    rD","DrrrrrrD","SSSSSSSS"], "#070B0E")}</div><div><h2>משאירים תעלומה אחת</h2><p class="lead2">ב־Ancient City יש מסגרת ענקית, שאף אחד לא יודע לפתוח. Mojang אף פעם לא הסבירו.</p><div class="board"><span class="tag">התעלומה של העולם שלנו</span><span>${field("mystery","דבר אחד שאף אחד לא מסביר")}</span></div></div></div>`,
    notes:"20–21 דק׳. שואלים: מה יש מאחורי המסגרת? כל אחד יגיד משהו אחר, וזה בדיוק העניין: אף אחד לא ענה, וכולם עדיין מדברים על זה. דבר אחד בלי הסבר שווה יותר מעשרה דפים של סיפור. מה התעלומה של העולם שלנו? דלת נעולה, מגדל שאי אפשר להגיע אליו, סימן על קיר. ועוד דבר, בקצרה: עולם קטן ומלא עדיף על עולם ענק וריק." },

  { label:"העולם של הכיתה", html:`<h2>העולם שבנינו</h2>${worldCard()}`,
    notes:"21–22 דק׳. קוראים בקול את כל הכרטיס. בנינו עולם שלם בחמש־עשרה דקות, שאלה אחרי שאלה. אלה בדיוק השאלות בדף 1 שלכם. (אפשר לתקן כאן כל שורה.) עכשיו: מה שמים בעולם הזה? חפצים." },

  { label:"חפצים", html:`<h2>מה יש לכם ביד?</h2>${hotbar("h1", hbItems(["sword","bow","pearl","apple","totem","elytra","bread","compass","potato"]))}`,
    notes:"22–24 דק׳. לוחצים על חפץ בשורה, ומעליו מופיע מה שרואים במשחק כשמצביעים עליו: השם, וצבע השם לפי כמה הוא נדיר. שואלים על כל אחד: מה עושים איתו? ואיזה חפץ הייתם לוקחים איתכם תמיד? על Poisonous Potato הם ייתקעו (בשביל מה הוא?), וזה בדיוק העניין: חפץ טוב עונה במשפט אחד." },

  { label:"סרטון: Mojang", html:`<div class="vid" data-yt="UlVZgIdoR_A" data-start="192" data-end="362"></div>`,
    notes:"24–27 דק׳. שלוש דקות מתוך ״How We Make Minecraft״, הסדרה הרשמית של Mojang. באנגלית, עם הרבה בדיחות ותמונות: איך מעצבים במיינקראפט, ולמה 16 על 16. הקטע מתחיל ב־3:12 ונגמר ב־6:02. אחרי הסרטון שואלים מה הבינו: 256 משבצות זה כל הציור. מה שפשוט נראה טוב. וגם במיינקראפט הסקיצה הראשונה לא דומה לסופית, ומותר לשנות. אם יוטיוב חסום: מדלגים, השקופית הבאה אומרת את אותו דבר." },

  { label:"16 על 16", html:`<div class="duo"><div>${zoom("z1","item_diamond_sword")}</div><div><h2>256 משבצות</h2><p class="lead2">זה כל הציור. קו מתאר כהה, ושניים עד ארבעה צבעים.</p></div></div>`,
    notes:"27–28 דק׳. מזיזים את המחוון לאט: מהגודל שרואים במשחק, עד שרואים כל משבצת. שואלים: איך יודעים שזו חרב, גם כשהיא קטנטנה? (להב ארוך, ידית, ומשהו לרוחב.) סופרים יחד כמה צבעים יש בה. בדף 2 שלהם יש רשת בדיוק כזאת." },

  { label:"תפקידים", html:`<h2>בשביל מה הוא?</h2>${sortGame("so1",["כלי","נשק","אוכל","אוצר"],[
      {tex:"item_iron_pickaxe",name:"Pickaxe",b:0},{tex:"item_diamond_sword",name:"Sword",b:1},{tex:"item_bread",name:"Bread",b:2},{tex:"item_diamond",name:"Diamond",b:3},
      {tex:"item_fishing_rod",name:"Fishing Rod",b:0},{tex:"item_bow",name:"Bow",b:1},{tex:"item_golden_apple",name:"Golden Apple",b:2},{tex:"item_emerald",name:"Emerald",b:3},
      {tex:"item_compass_00",name:"Compass",b:0},{tex:"item_trident",name:"Trident",b:1},{tex:"item_cooked_beef",name:"Steak",b:2}])}`,
    notes:"28–30 דק׳. משחק מיון. מצביעים על חפץ ושואלים: לאיזו קופסה? לוחצים עליו והוא עף לקופסה הנכונה (לחיצה עליו בקופסה מחזירה). על Golden Apple אפשר להתווכח: אוכל, או אוצר? ויכוח טוב. המסקנה: לכל חפץ יש תפקיד אחד ברור. בכרטיס זו השורה ״בשביל מה הוא?״" },

  { label:"המחיר", html:`<h2>מה מקבלים, ומה משלמים</h2><div class="fls">${[["pearl","מגיעים רחוק, ברגע","נפצעים בנחיתה"],["elytra","עפים","אין שריון על החזה"],["apple","מרפא חזק","עולה 8 מטילי זהב"],["totem","חוזרים מהמוות","נעלם אחרי פעם אחת"]].map((r, i) => flip("pr"+i, `${img(IT[r[0]].tex,"ico")}<b>${IT[r[0]].name}</b><span>מקבלים: ${r[1]}</span>`, `<b>משלמים:</b>${r[2]}`)).join("")}</div>`,
    notes:"30–32 דק׳. על כל חפץ: מה הוא נותן? ומה המחיר שלו? הם יודעים, רק אף פעם לא קראו לזה מחיר. הופכים אחרי שענו. לכל חפץ חזק במיינקראפט יש מחיר, ומישהו תכנן את זה בכוונה." },

  { label:"תקנו את החפץ", html:`<div class="duo"><div class="ci">${tooltip("חרב הכול",["הורגת כל דבר במכה אחת.","לא נשברת אף פעם."],"epic")}<div class="sl big" style="width:clamp(80px,13cqw,150px)">${img("item_netherite_sword")}</div></div><div><h2>עם החרב הזאת יהיה כיף אחרי שעה?</h2>${vote("v2",[{l:"כן",t:"ברור!"},{l:"לא",t:"משעמם"}])}</div></div>
    <div class="board"><span class="tag">המחיר שהכיתה קובעת לה</span><span>${field("fix","מה החרב הזאת עולה?")}</span></div>`,
    notes:"32–34 דק׳. הצבעה. רובם יגידו כן. שואלים: ומה קורה אחרי חמש דקות? אין סכנה, אז אין משחק. מה שחפץ לא יכול לעשות מעניין יותר ממה שהוא יכול. עכשיו מתקנים: איזה מחיר קובעים לחרב? (נשברת אחרי עשר מכות? מאטה אתכם? עובדת רק בלילה?) כותבים את המחיר שהכיתה בחרה." },

  { label:"נדירות", html:`<h2>כמה נכנסים בערימה?</h2><div class="stk2"><figure>${stackOf("block_dirt",64,8,"clamp(120px,18cqw,220px)")}<figcaption>64<small>Dirt · בכל מקום</small></figcaption></figure><figure>${stackOf("item_ender_pearl",16,4,"clamp(70px,10cqw,124px)")}<figcaption>16<small>Ender Pearl · צריך לחפש</small></figcaption></figure><figure>${stackOf("item_totem_of_undying",1,1,"clamp(36px,5cqw,62px)")}<figcaption>1<small>Totem of Undying · נדיר</small></figcaption></figure></div>`,
    notes:"34–35 דק׳. שואלים: למה מ־Ender Pearl נכנסות רק 16? (אחרת הייתם מתעופפים בכל המפה בלי לחשוב.) ולמה Totem רק אחד? מה שקשה להשיג, שומרים לרגע הנכון. המספר הזה נכנס למשחק כבר היום, אז כל אחד יבחר: 1, 16 או 64." },

  { label:"החפץ של הכיתה", html:`<div class="duo"><div class="p16w">${paint16()}</div><div style="display:grid;gap:14px;justify-items:center">${classItem()}
    <div class="board"><span>שם: ${field("iname","שם שמספר מה הוא עושה")}</span><span>מתחת לשם: ${field("ilore","משפט קצר")}</span><span>בשביל מה: ${field("ijob","תפקיד")}</span><span>המחיר: ${field("iprice","מה משלמים?")}</span>${chips("istack",["1","16","64"])}</div></div></div>`,
    notes:"35–40 דק׳. החפץ של העולם שלנו, יחד. קודם השם (שם שמספר מה הוא עושה), המשפט, התפקיד, המחיר וכמה בערימה. אחר כך הציור: בוחרים צבע ומציירים במשבצות (לחיצה ימנית מוחקת). אפשר להזמין ילד אחד לצייר. בצד מופיע החפץ כמו שייראה במשחק. את החפץ הזה נכניס עוד מעט למשחק, בהדגמה." },

  { label:"אז מה חפץ צריך?", html:`<h2>אז מה חפץ צריך?</h2><div class="rules"><div><span class="n">1</span><b>תפקיד</b>בשביל מה הוא?</div><div><span class="n">2</span><b>מחיר</b>מה משלמים עליו?</div><div><span class="n">3</span><b>נדירות</b>איפה משיגים, וכמה בערימה?</div><div><span class="n">4</span><b>שם וצורה</b>מבינים מה הוא עושה לפני שקוראים.</div></div><p class="sub">אלה השורות בדף 2.</p>`,
    notes:"חצי דקה, ועוברים לדף." },

  { label:"דף 2", html:`<h2>כרטיס החפץ</h2><div class="duo"><div class="wcard">
      <div class="ln">שם החפץ, והמשפט שמתחתיו</div><div class="ln">בשביל מה הוא?</div><div class="ln">המחיר שלו</div><div class="ln">איפה משיגים אותו, וכמה בערימה</div><div class="ln">ציור של 16 על 16</div></div><div>${timer("t1",12*60)}</div></div>`,
    notes:"40–52 דק׳. מחלקים את דף 2 וטושים. לוחצים על השעון כדי להפעיל (לחיצה נוספת עוצרת). קודם הכרטיס, אחר כך הציור. מסתובבים, ולכל ילד שאלה אחת: ״ומה המחיר?״ מי שסיים מוקדם: חפץ שני, בצד השני של הדף." },

  { label:"הדגמה", html:`<h2>מהדף למשחק</h2><div class="steps">
      <div><span class="ico k">Minecraft</span><b>פותחים את הדף</b>מתפריט Start, והקוד</div>
      <div><span class="ico k">מקל ברקים</span><b>חפץ מוכן</b>הציור, השם והבלוקים</div>
      <div><span class="ico k">▶</span><b>לפתוח את מיינקראפט</b>ומכים Zombie</div>
      <div><span class="ico k">החפץ שלי</span><b>שם, ציור, כוח</b>שלב אחרי שלב</div>
      <div>${img("block_grass_block_side","ico")}<b>במשחק</b>E, והלשונית של העולם שלכם</div></div><div class="row3">${classItem()}</div>`,
    notes:"52–60 דק׳. מדגימים על המקרן, בדף של הילדים, שלב אחרי שלב. 1. Minecraft בתפריט Start, מקלידים את הקוד, ״להתחיל״ בשיעור 2. 2. שלב 3, ״מקל ברקים״: מראים את הכרטיס ואת הבלוקים שלו, וקוראים אותם יחד: מתי, מה קורה, ומה המחיר. 3. הכפתור הירוק ״לפתוח את מיינקראפט״. בזמן שהמחשב בונה (דקה או שתיים): ״הבא״, ומראים שבשלבים 5 עד 7 עושים את אותו דבר לחפץ שלהם: שם, ציור, וכוח מדוגמה. 4. במשחק: Creative, E, הלשונית, ומכים Zombie במקל. 5. השינוי: לוחצים על 3 וכותבים 10, ומזכירים שהשינוי נכנס כשסוגרים ופותחים שוב." },

  { label:"עכשיו אתם", html:`<h2>עכשיו אתם</h2><div class="duo"><ol class="big"><li>שיעור 2 בדף: ״להתחיל״</li><li>מקל ברקים: מנסים ומשנים</li><li>החפץ שלכם: שם, ציור, כוח</li><li>בודקים במשחק</li><li>שומרים בדרייב</li></ol><div>${timer("t2",25*60)}</div></div>`,
    notes:"60–85 דק׳. מפעילים את השעון. מסתובבים בכיתה. כל ילד עובר את השלבים בדף לפי הסדר, והכפתור הירוק נמצא בשלבים שצריכים אותו. מי שתקוע: קודם ״נתקעתי״ בתחתית השלב, אחר כך מי שיושב לידו. מיינקראפט לא נפתח, או כתוב שהוא כבר פתוח? ״תפריט״ ← ״לסגור את מיינקראפט״, ושוב הכפתור הירוק." },

  { label:"משהו לא עבד?", html:`<h2>משהו לא עבד?</h2><div class="rules">
      <div><b>לא יודעים מה לעשות</b>״נתקעתי״, בתחתית השלב.</div>
      <div><b>ריבוע סגול ושחור</b>עוד אין ציור. מציירים, וסוגרים ופותחים את המשחק.</div>
      <div><b>שיניתי, ולא רואים</b>שינוי נכנס כשהמשחק נפתח מחדש.</div>
      <div><b>המשחק לא נפתח</b>תפריט ← ״לסגור את מיינקראפט״, ושוב הכפתור הירוק.</div></div>`,
    notes:"להשאיר על המסך בזמן העבודה, אם לא צריך את השעון." },

  { label:"סיום", html:`<div class="ci">${tooltip("החפץ שלכם",["רק בלילה?"],"epic")}</div><h1>ומתי הוא עובד?</h1><p class="sub">בשבוע הבא: ״אם״.</p>`,
    notes:"85–90 דק׳. שניים או שלושה מראים את החפץ שלהם על המקרן. אחר כך כולם: דרייב ← שומרים את העולם, וסוגרים את מיינקראפט. המשפט לסיום: היום החפץ שלכם נכנס למשחק, ומקל הברקים עבד בכל מכה. בשבוע הבא מחליטים מתי הכוח עובד: רק בלילה, רק בסיכוי, רק עם Shift." }
];

H.DECKS[2] = DECK2;

/* ======================================================================================
   LESSON 3 DECK: the Crafting Table, what a recipe tells, the class recipe, into the game
   ====================================================================================== */
const DECK3 = [
  { label:"פתיחה", html:`<div class="eye">שיעור 3 · מודים למיינקראפט</div><div class="row3">${cube("o1","table",{label:false})}</div><h1>איך מכינים את החפץ?</h1><p class="sub">היום לכל חפץ יש מתכון.</p>`,
    notes:"0–2 דק׳. בשבוע שעבר כל אחד המציא חפץ, והחפץ נכנס למשחק. אבל איך משיגים אותו במשחק? היום: ממה מכינים אותו. אחד מכם ביקש את זה בשבוע שעבר. גוררים את ה־Crafting Table כדי לסובב אותו." },

  { label:"Crafting Table", html:`<h2>שולחן אחד, תשע משבצות</h2><div class="duo"><div class="row3">${cube("t1","table")}</div><div class="row3">${craft3(R3.torch, "block_torch", 4)}</div></div>
    <p class="sub reveal-line" data-c="rv" data-id="t2">מסדרים חומרים במשבצות, ובריבוע מימין יוצא חפץ חדש.</p>`,
    notes:"2–4 דק׳. בשביל מי שלא שיחק: ב־Crafting Table יש שלוש שורות של שלוש משבצות. שמים בהן חומרים, ובריבוע מימין מופיע חפץ חדש. כאן: Coal מעל Stick, ויוצאים 4 Torch. לוחצים על השורה למטה כדי שתופיע. שואלים: מי כבר הכין משהו ב־Crafting Table? מה?" },

  { label:"מה יוצא?", html:`<h2>מה יוצא מהמתכון?</h2><div class="fls g4">${guess3("g1", R3.bread, "item_bread", "Bread")}${guess3("g2", R3.bow, "item_bow", "Bow")}${guess3("g3", R3.pick, "item_iron_pickaxe", "Iron Pickaxe")}${guess3("g4", R3.compass, "item_compass_00", "Compass")}</div>`,
    notes:"4–9 דק׳. משחק ניחושים. מצביעים על מתכון ושואלים: מה יוצא? רק אחרי שענו, לוחצים והכרטיס מתהפך. רמזים למי שצריך: שלוש Wheat בשורה (לחם). Stick ו־String (קשת). Iron Ingot למעלה ו־Stick בעמודה האמצעית (מכוש). Iron Ingot מסביב ל־Redstone (מצפן). אחרי כל כרטיס שואלים: איך ידעתם? מהחומרים, ומהצורה." },

  { label:"הצורה", html:`<h2>לפעמים המתכון נראה כמו החפץ</h2><div class="row3"><figure class="crf">${craft3(R3.sword, "item_diamond_sword", 1)}<figcaption>Diamond Sword</figcaption></figure><figure class="crf">${craft3(R3.pick, "item_iron_pickaxe", 1)}<figcaption>Iron Pickaxe</figcaption></figure></div>
    <p class="sub reveal-line" data-c="rv" data-id="s1">להב ארוך עם ידית. ראש רחב עם ידית.</p>`,
    notes:"9–11 דק׳. החרב: שני Diamond אחד מעל השני, ו־Stick למטה. זה נראה כמו חרב. המכוש: שלושה Iron Ingot למעלה, ושני Stick מתחתיהם בעמודה האמצעית. שואלים: למה Mojang סידרו את זה ככה? (ככה קל לזכור.) לוחצים על השורה למטה. גם במתכון שלכם אפשר לסדר את החומרים בצורה של החפץ." },

  { label:"זול ויקר", html:`<h2>מה שומרים לרגע חשוב?</h2><div class="row3"><figure class="crf sm">${craft3(R3.torch, "block_torch", 4)}<figcaption>Torch<small>Coal ו־Stick. מתכון אחד נותן 4.</small></figcaption></figure><figure class="crf sm">${craft3(R3.apple, "item_golden_apple", 1)}<figcaption>Golden Apple<small>8 Gold Ingot בשביל תפוח אחד.</small></figcaption></figure></div>
    ${vote("v1",[{l:"א",t:"Torch"},{l:"ב",t:"Golden Apple"}])}`,
    notes:"11–14 דק׳. Torch: Coal ו־Stick, יש מהם בכל מקום, ומתכון אחד נותן 4. Golden Apple: 8 Gold Ingot בשביל תפוח אחד. הצבעה בהרמת יד (לוחצים פעם אחת על כל יד שמורמת, ולחיצה ימנית מורידה). אחר כך: למה? מה שקשה להכין, לא מבזבזים. בשבוע שעבר דיברנו על המחיר של חפץ. גם המתכון הוא מחיר: כמה צריך לעבוד כדי להשיג אותו. חפץ חזק, מתכון יקר. חפץ שמשתמשים בו כל הזמן, מתכון זול, ואולי יוצאים כמה בבת אחת." },

  { label:"הסדר", html:`<h2>מתי הסדר לא משנה?</h2><div class="fls">${flip("o1","<b>חרב</b><small>הסדר משנה?</small>","כן.<small>אחרת זאת לא חרב.</small>")}${flip("o2","<b>אבקה, או שיקוי</b><small>הסדר משנה?</small>","לא.<small>מערבבים, וזהו.</small>")}${flip("o3","<b>TNT</b><small>הסדר משנה?</small>","כן.<small>Gunpowder בצורת X, ו־Sand ביניהם.</small>")}</div>
    <p class="sub reveal-line" data-c="rv" data-id="o4">בסטודיו אפשר לסמן ״הסדר לא משנה״.</p>`,
    notes:"14–16 דק׳. יש מתכונים שבהם הצורה חשובה, ויש מתכונים שבהם רק החומרים חשובים, ושמים אותם איפה שרוצים. שואלים על כל כרטיס, ורק אז הופכים. לוחצים על השורה למטה: בסטודיו מסמנים ״הסדר לא משנה״ כשהחפץ הוא תערובת, ולא כלי." },

  { label:"המתכון של הכיתה", html:`<div class="duo"><div style="display:grid;gap:12px;justify-items:center">${classTip()}${rcpBoard()}</div>
    <div class="board"><span class="tag">המתכון של החפץ שלנו</span><span>כמה יוצאים: ${chips("rn",["1","2","4","8"])}</span><span>למה דווקא החומרים האלה? ${field("rwhy","מה הם מספרים על החפץ?")}</span></div></div>`,
    notes:"16–24 דק׳. החפץ של הכיתה מהשבוע שעבר (השם והציור שמורים בלוח). עכשיו הכיתה בונה לו מתכון: בוחרים חומר בשורה למטה, ולוחצים על משבצת. לחיצה נוספת על אותה משבצת, או לחיצה ימנית, מוחקת. שואלים: ממה הוא עשוי בעולם שלנו? אם הוא חזק, כמה הוא צריך לעלות? המתכון יכול להיראות כמו החפץ? בסוף: כמה יוצאים, ולמה דווקא החומרים האלה. כותבים בשורה הירוקה." },

  { label:"תקנו את המתכון", html:`<div class="duo"><div style="display:grid;gap:14px;justify-items:center">${tooltip("חרב הכול",["הורגת כל דבר במכה אחת."],"epic")}${craft3(R3.dirt, "item_netherite_sword", 1)}</div><div><h2>מתכון הוגן?</h2>${vote("v2",[{l:"כן",t:"מעולה, זה זול!"},{l:"לא",t:"זה הורס את המשחק"}])}</div></div>
    <div class="board"><span class="tag">המתכון החדש של החרב</span><span>${field("rfix","ממה צריך להכין אותה?")}</span></div>`,
    notes:"24–27 דק׳. חרב הכול, מקובייה אחת של Dirt. הצבעה. למי שאמר כן: ומה קורה אחרי חמש דקות? לכולם יש אחת, ואף אחד לא שומר אותה לרגע חשוב. חפץ חזק צריך מתכון יקר. מתקנים יחד: ממה צריך להכין אותה? (Nether Star? Diamond, ועוד משהו נדיר?) כותבים בשורה הירוקה." },

  { label:"הדגמה", html:`<h2>מהדף ל־Crafting Table</h2><div class="steps">
      <div><span class="ico k">Minecraft</span><b>פותחים את הדף</b>Minecraft בתפריט Start, ובוחרים שיעור 3</div>
      <div><span class="ico k">▶</span><b>לפתוח את מיינקראפט</b>ונכנסים לעולם שלכם</div>
      <div>${img("block_crafting_table_front","ico")}<b>לוחצים E וכותבים crafting</b>ושמים את השולחן על הרצפה</div>
      <div><span class="ico k">E</span><b>מוצאים את החומרים של המתכון</b>בחיפוש, באנגלית</div>
      <div><span class="ico k">החפץ שלי</span><b>המתכון שלכם</b>בסטודיו, ואז סוגרים ופותחים את המשחק</div></div>
      <div class="row3"><figure class="crf sm">${craft3(R3.stick, "?")}<figcaption>מקל ברקים</figcaption></figure></div>`,
    notes:"27–35 דק׳. מדגימים על המקרן, בדף של הילדים. 1. פותחים Minecraft מתפריט Start, מקלידים את הקוד, ולוחצים ״להתחיל״ בשיעור 3. 2. שלב 3, ״מקל ברקים״: מראים את המתכון שלו. 3. ״לפתוח את מיינקראפט״, ונכנסים לעולם. 4. לוחצים E, כותבים crafting בחיפוש, ומניחים Crafting Table על הרצפה. באותו חיפוש לוקחים 3 Copper Ingot ו־2 Stick. 5. לחיצה ימנית על השולחן, מסדרים כמו במתכון, ולוקחים את מקל הברקים. 6. בחזרה לדף, שלב 4: מראים איך בוחרים חומר ולוחצים על משבצת, ואיך בוחרים כמה יוצאים. חשוב להגיד: מתכון חדש נכנס למשחק רק אחרי שסוגרים את מיינקראפט ופותחים שוב." },

  { label:"עכשיו אתם", html:`<h2>עכשיו אתם</h2><div class="duo"><ol class="big"><li>שיעור 3 בדף: ״להתחיל״</li><li>מכינים את מקל הברקים</li><li>מתכון לחפץ שלכם</li><li>מכינים אותו במשחק</li><li>שומרים בדרייב</li></ol><div>${timer("t1",40*60)}</div></div>`,
    notes:"35–75 דק׳. מפעילים את השעון ומסתובבים בכיתה. לכל ילד שאלה אחת: ״למה דווקא החומרים האלה?״ מי שתקוע: קודם ״נתקעתי״ בתחתית השלב, אחר כך מי שיושב לידו. מי שסיים מוקדם: האתגרים בשלב האחרון בדף. מתכון שמספר על החפץ, חפץ שהוא חומר במתכון של חפץ אחר שלהם, ומתכון שהסדר בו לא משנה." },

  { label:"משהו לא עבד?", html:`<h2>משהו לא עבד?</h2><div class="rules">
      <div><b>החפץ לא יוצא</b>מסדרים בדיוק כמו במתכון. ומתכון חדש נכנס רק כשהמשחק נפתח מחדש.</div>
      <div><b>יש משהו כתוב באדום מתחת למתכון</b>קוראים מה כתוב שם. חסר חומר? מוסיפים. לעוד חפץ יש אותו מתכון? משנים אחד מהם.</div>
      <div><b>לא מוצאים חומר</b>לוחצים E, וכותבים את השם באנגלית בחיפוש.</div>
      <div><b>המשחק לא נפתח</b>תפריט ← ״לסגור את מיינקראפט״, ושוב ״לפתוח את מיינקראפט״.</div></div>`,
    notes:"משאירים את השקופית הזאת על המסך בזמן העבודה, אם לא צריך את השעון." },

  { label:"סיום", html:`<div class="row3">${craft3(R3.stick, "?")}</div><h1>רק מהמתכון</h1><p class="sub">מראים למי שיושב לידכם רק את המתכון, והוא מנחש מה החפץ עושה.</p>`,
    notes:"75–90 דק׳. משחק: כל אחד מראה למי שיושב לידו רק את המתכון, בלי השם, והוא מנחש מה החפץ עושה. שניים או שלושה מראים על המקרן, והכיתה מנחשת. אחר כך כולם שומרים את העולם בדרייב, וסוגרים את מיינקראפט." }
];

H.DECKS[3] = DECK3;

/* ===== lesson 4: new powers. The kids asked for projectiles, other dimensions and world effects (3 Nov). ===== */
const code4 = (lines) => `<div class="code4">${lines.map(([d, t]) => `<div style="--d:${d}">${t}</div>`).join("")}</div>`;
const SNOW4 = code4([[0,"כשלוחצים לחיצה ימנית עם החפץ"],[1,"לירות כדור שלג במהירות 3, וכשזה פוגע:"],[2,"חלקיקים: פתיתי שלג בנקודה"],[2,"לשים Snow בנקודה"],[2,"להקפיא את היצור ל־3 שניות"],[1,"החפץ נח 2 שניות"]]);
// A slice of a dimension, top to bottom: the sky, the layers, what's deepest.
const SL4 = { G:"block_grass_block_side", d:"block_dirt", s:"block_stone", D:"block_deepslate", O:"block_diamond_ore", B:"block_bedrock",
  n:"block_netherrack", g:"block_glowstone", L:"block_lava_still", A:"block_ancient_debris_side", e:"block_end_stone" };
const slice4 = (rows, air, name) => `<figure class="sl4"><div class="scene" style="--cols:${rows[0].length};--air:${air}">${rows.join("").split("").map(ch => SL4[ch] ? `<i style="background-image:url(${T(SL4[ch])})"></i>` : `<i></i>`).join("")}</div><figcaption>${name}</figcaption></figure>`;
const OW4 = slice4(["      ","      ","GGGGGG","dddddd","ssssss","ssOsss","DDDDDD","BBBBBB"], "#7EC0EE", "Overworld");
const NE4 = slice4(["BBBBBB","nnnnnn","  g   ","      ","nn  nn","LLLLLL","nnAnnn","BBBBBB"], "#3A0E0E", "Nether");
const EN4 = slice4(["      ","      ","  ee  "," eeee ","  ee  ","      ","      ","      "], "#0B0B14", "End");
const sky4 = (a, b) => `<span class="sky4"><i style="background:${a}"></i><i style="background:${b}"></i></span>`;
const DECK4 = [
  { label:"פתיחה", html:`<div class="eye">שיעור 4 · מודים למיינקראפט</div><div class="row3">${NE4}</div><h1>ממד משלכם</h1><p class="sub">איך בונים עולם שלם, מהקוביות ועד השמיים?</p>`,
    notes:"0–2 דק׳. ה־Nether וה־End הם ממדים: עולמות אחרים בתוך מיינקראפט, עם קוביות, שמיים וחוקים משלהם. היום כל אחד ממציא ממד משלו. קודם מדברים על איך Mojang בנו את הממדים שלהם, אחר כך כל אחד ממלא דף, ובסוף בונים במשחק חפץ שמביא קצת מהממד." },

  { label:"זוכרים?", html:`<h2>זוכרים? מה עולם צריך</h2><div class="rules"><div><span class="n">1</span><b>רעיון אחד חזק</b>כמה מילים.</div><div><span class="n">2</span><b>מזהים אותו בשנייה</b>צבעים, ודבר שרואים רק שם.</div><div><span class="n">3</span><b>משהו שונה</b>כמו... חוץ מזה ש...</div><div><span class="n">4</span><b>חוק משלו</b>שמשנה מה עושים שם.</div></div><p class="sub reveal-line" data-c="rv" data-id="r1">היום יורדים עוד שכבה: איך בונים מקום שלם.</p>`,
    notes:"2–3 דק׳. לפני שמראים, שואלים: מה למדנו בשיעור הראשון על מה שכל עולם צריך? נותנים להם לענות, ואז מראים את הארבעה. לוחצים על השורה. היום כל רעיון מגיע מאנשים שמתפרנסים מבניית עולמות: סופרים, מעצבי משחקים, והאנשים של Mojang." },

  { label:"בלי אף אחד", html:`<h2>מה היה שם, גם אם אף אחד לא גר שם?</h2><div class="fls g4">${flip("w1","<b>האדמה</b>","קוביות ושכבות<small>ומה נדיר בעומק</small>")}${flip("w2","<b>השמיים</b>","צבע, ערפל<small>יום או לילה</small>")}${flip("w3","<b>מה צומח</b>","עצים, צמחים<small>פטריות</small>")}${flip("w4","<b>החוקים</b>","כוח משיכה<small>מה אי אפשר לעשות</small>")}</div><p class="sub reveal-line" data-c="rv" data-id="w5">היום בונים רק את המקום עצמו. אנשים, ערים וסיפורים יבואו אחר כך.</p>`,
    notes:"3–4 דק׳. הסופר ברנדון סנדרסון מחלק כל עולם לשלושה: המקום עצמו, כל מה שהיה שם גם בלי אנשים (סלעים, מזג אוויר, צמחים, חיות); מה שאנשים בנו (ערים, חוקים, מנהגים); והקסם. היום רק החלק הראשון: המקום עצמו. שואלים: מה יש בכל ממד גם אם אף אחד לא גר בו? הופכים כרטיס אחרי כל תשובה. לוחצים על השורה." },

  { label:"שכבות", html:`<h2>מה יש מתחת לרגליים?</h2><div class="row3">${OW4}${NE4}${EN4}</div><p class="sub reveal-line" data-c="rv" data-id="l1">לכל שכבה יש סיבה. גם אם היא דמיונית.</p>`,
    notes:"4–6 דק׳. שואלים על כל ממד: מה תמצאו אם תחפרו ישר למטה? ב־Overworld: דשא, אדמה, אבן, ובעומק Deepslate ויהלומים. ב־Nether: תקרה של Bedrock, Netherrack, וים של לבה. ב־End: אי אחד באוויר, ומתחתיו כלום. ואז: למה הלבה ב־Nether למטה? למה ב־End אין כלום מתחת? בונים עולמות טובים כשלכל דבר יש סיבה, גם אם הסיבה דמיונית (Large Lads קוראים לזה ׳הרמה הראשונה׳: מפה שבה הנהרות זורמים למטה). לוחצים על השורה. בדף: מציירים את השכבות, ושואלים למה כל שכבה שם." },

  { label:"מה נדיר?", html:`<h2>למה Netherite הכי חזק?</h2><div class="row3"><figure class="crf">${img("block_ancient_debris_side","big4")}<figcaption>Ancient Debris</figcaption></figure><span class="ar4">➜</span><figure class="crf">${img("item_netherite_ingot","big4")}<figcaption>Netherite Ingot</figcaption></figure></div>
    <div class="fls">${flip("d1","<b>איפה הוא?</b>","עמוק ב־Nether<small>מתחת לים הלבה</small>")}${flip("d2","<b>כמה יש ממנו?</b>","מעט מאוד<small>צריך לחפש הרבה</small>")}${flip("d3","<b>אז מה הוא שווה?</b>","הכי הרבה<small>החפצים הכי חזקים במשחק</small>")}</div>`,
    notes:"6–7 דק׳. סיכון וגמול (מסהירו סאקוראי, היוצר של Kirby ו־Smash): ככל שקשה ומסוכן יותר להשיג משהו, הוא שווה יותר. Ancient Debris נמצא רק ב־Nether, עמוק, מתחת לים הלבה, ויש ממנו מעט מאוד. ממנו מכינים Netherite, והחפצים מ־Netherite הם הכי חזקים במשחק. שואלים על כל כרטיס, ורק אז הופכים. בדף: מה הכי נדיר בממד שלכם, ואיפה הוא מתחבא?" },

  { label:"תחושה אחת", html:`<h2>איזה ממד מפחיד יותר?</h2>${vote("v1",[{l:"א",t:sky4("#3A0E0E","#FF7A1A")},{l:"ב",t:sky4("#9FD8FF","#FFFFFF")}])}<p class="sub reveal-line" data-c="rv" data-id="c1">בוחרים תחושה אחת, ואז כל צבע וכל קובייה עובדים בשבילה.</p>`,
    notes:"7–8 דק׳. הצבעה בהרמת יד. מעצבי משחקים מתחילים מתחושה, לא מקוביות: ב־BioWare מחליטים לכל אזור איזו תחושה הוא צריך לתת, ורק אז בוחרים מה שמים בו. במשחק Journey לכל אזור יש צבע אחד, וכל צבע הוא תחושה אחרת. ה־Nether אדום וחשוך: חם ומסוכן. ה־End שחור: לבד. בדף, במשפט האחד: מה מרגישים כשנכנסים לממד שלכם? ואז הצבעים של השמיים והערפל צריכים להתאים לזה." },

  { label:"העולם מזהיר", html:`<h2>איך יודעים שמסוכן, בלי שאף אחד יגיד לנו?</h2><div class="row3"><figure class="crf">${img("block_sculk","big4")}<figcaption>Sculk</figcaption></figure></div><div class="fls">${flip("z1","<b>Sculk על הרצפה</b>","שקט!<small>ה־Warden שומע אתכם</small>")}${flip("z2","<b>ים של לבה מתחת</b>","זהירות בקצוות<small>נפילה אחת, והכול נשרף</small>")}${flip("z3","<b>שום דבר מתחת לאי</b>","לא מתקרבים לקצה<small>ב־End נופלים לריק</small>")}</div>`,
    notes:"8–9 דק׳. מקום טוב מזהיר בלי מילים. אלכס רנרד, מעצב משחקים: שחקן צריך לקרוא את הסכנה מהמקום עצמו. אזור יפה אומר ׳תירגעו׳, אזור מאיים אומר ׳זהירות׳. ב־Deep Dark אף אחד לא מסביר על ה־Warden, אבל ה־Sculk מסביב והשקט אומרים: לא לעשות רעש. שואלים על כל כרטיס: מה השחקן מבין כשהוא רואה את זה? רק אחרי שענו, הופכים. בדף: מה בממד שלכם אומר לשחקן ׳זהירות׳?" },

  { label:"מה אי אפשר", html:`<h2>מה הממד לוקח מכם?</h2><div class="fls">${flip("x1","<b>מים ב־Nether</b>","מתאדים מיד<small>אי אפשר לשפוך אותם</small>")}${flip("x2","<b>מיטה ב־Nether</b>","מתפוצצת<small>אי אפשר לישון</small>")}${flip("x3","<b>לצאת מה־End</b>","רק אחרי הדרקון<small>אין דרך חזרה לפני שהוא מת</small>")}</div><p class="sub reveal-line" data-c="rv" data-id="x4">מה שאי אפשר לעשות במקום מעניין יותר ממה שאפשר.</p>`,
    notes:"9–11 דק׳. החוק השני של סנדרסון: מגבלות מעניינות יותר מכוחות. ואדם מילארד: משחקים מלמדים על העולם הכי טוב כשהם מפריעים לשחקן, לא כשהם מסבירים. אף אחד לא אומר ׳ה־Nether חם מאוד׳: פשוט שופכים מים, והם נעלמים. שואלים על כל כרטיס, ורק אז הופכים. ואז: איך זה משפיע על השחקן? (צריך לתכנן איך להתמודד עם אש, איפה לישון, ומה לקחת לפני שנכנסים ל־End.) לוחצים על השורה. בדף, בקופסת החוקים: כוח המשיכה, ודבר אחד שאי אפשר לעשות בממד שלכם." },

  { label:"מעט ועמוק", html:`<h2>איזה ממד יותר מעניין?</h2>${vote("v2",[{l:"א",t:"30 סוגים של קוביות"},{l:"ב",t:"3 קוביות, ולכל אחת יש משהו מיוחד"}])}<p class="sub reveal-line" data-c="rv" data-id="m1">קודם מעמיקים במה שיש. רק אז מוסיפים עוד.</p>`,
    notes:"11–12 דק׳. הצבעה. החוק השלישי של סנדרסון: להעמיק במה שיש לפני שמוסיפים משהו חדש. Daggerfall, משחק ישן, הציע אלפי מבוכים שנראו אותו דבר: ׳רחב כמו ים, רדוד כמו שלולית׳. No Man's Sky הציע אינסוף כוכבים, ובהתחלה הכוכבים נראו דומים. ב־Nether לכל קובייה יש משהו משלה: Soul Sand מאט אתכם, Magma שורף כשדורכים עליו, Glowstone מאיר את התקרה. בדף: שלוש קוביות בלבד, ולכל אחת משהו מיוחד: מה יוצא ממנה כשכורים אותה." },

  { label:"מבנה", html:`<h2>מקום ששווה להגיע אליו</h2><div class="fls">${flip("s1",`${img("block_nether_bricks","ico")}<b>Nether Fortress</b>`,"Blaze Rod<small>אבל יש שם Blazes</small>")}${flip("s2",`${img("block_gilded_blackstone","ico")}<b>Bastion Remnant</b>`,"הרבה זהב<small>אבל יש שם Piglins</small>")}${flip("s3",`${img("block_purpur_block","ico")}<b>End City</b>`,"Elytra<small>אבל מי בנה אותה?</small>")}</div><p class="sub reveal-line" data-c="rv" data-id="s4">אוצר, סכנה, ושאלה אחת שאין לה תשובה.</p>`,
    notes:"12–14 דק׳. שואלים על כל מבנה: מה האוצר? מה השומר? רק אחרי שענו, הופכים. ואז: Remnant פירושו ׳שארית׳. פעם זאת הייתה עיר שלמה של Piglins, ומה שנשאר זה חורבה. מבנה הרוס מספר שקרה משהו, בלי אף מילה (Curious Archive: כל חורבה היא סיפור, וגם שאלה שהמשחק לא חייב לענות עליה). ואת ה־End Cities, מי בנה? אף אחד לא יודע, וזה מה שהופך אותן למעניינות. לוחצים על השורה. בדף: מבנה אחד בממד שלכם. מה האוצר, מה הסכנה, ומה קרה לאלה שבנו אותו?" },

  { label:"הדלת", html:`<h2>איך נכנסים?</h2><div class="row3"><figure class="crf">${img("block_obsidian","big4")}<figcaption>Nether<small>שער מ־Obsidian. צריך מכוש יהלום.</small></figcaption></figure><figure class="crf">${img("item_ender_eye","big4")}<figcaption>End<small>עד 12 Eyes of Ender. צריך Blazes ו־Endermen.</small></figcaption></figure></div><p class="sub reveal-line" data-c="rv" data-id="d4">הכניסה עולה משהו, והיא רומזת על מה שמחכה בפנים.</p>`,
    notes:"14–15 דק׳. ל־Nether נכנסים דרך שער מ־Obsidian, ובשביל לכרות Obsidian צריך מכוש יהלום. ל־End צריך עד 12 Eyes of Ender, ובשבילם צריך להילחם ב־Blazes וב־Endermen. השער כבר רומז: שער שחור וסגול אומר שמחכה משהו אפל. שואלים: מה היה קורה אם היה אפשר להיכנס בלי כלום? (זה לא היה מרגיש מיוחד.) בדף: איך נכנסים לממד שלכם, ומה זה עולה?" },

  { label:"אז ממד צריך", html:`<h2>אז ממד צריך</h2><div class="rules"><div><span class="n">1</span><b>תחושה אחת</b>וכל צבע עובד בשבילה</div><div><span class="n">2</span><b>שכבות עם סיבה</b>ומשהו נדיר בעומק</div><div><span class="n">3</span><b>מזהיר בלי מילים</b></div><div><span class="n">4</span><b>לוקח משהו</b>דבר שאי אפשר לעשות שם</div><div><span class="n">5</span><b>מעט ועמוק</b>3 קוביות, לכל אחת משהו</div><div><span class="n">6</span><b>מבנה</b>אוצר, סכנה, ושאלה</div><div><span class="n">7</span><b>דלת</b>שעולה משהו</div></div><p class="sub">את כל אלה ממלאים בדף.</p>`,
    notes:"15–16 דק׳. עוברים עליהם בקצרה. את כל אלה ממלאים בדף ״הממד שלי״." },

  { label:"הדף: הממד שלי", html:`<h2>הדף: הממד שלי</h2><div class="duo"><ol class="big"><li>שם, ומשפט אחד</li><li>מציירים את השכבות</li><li>שלוש קוביות, ומינרל נדיר</li><li>שמיים, כוח משיכה, צמחים</li><li>מבנה אחד, ואיך נכנסים</li></ol><div>${timer("t0",13*60)}</div></div><p class="sub">לא חייבים למלא הכול. עדיף מעט ומעניין.</p>`,
    notes:"16–30 דק׳. מחלקים את הדף ״הממד שלי״ וטושים, ומפעילים את השעון. מסתובבים ושואלים כל אחד שאלה אחת: ״מה הכי נדיר אצלך, ולמה?״ או ״איך נכנסים, ומה זה עולה?״ מי שסיים מוקדם: מציירים את המבנה. בסוף: הדף נשאר אצלם, נשתמש בו שוב." },

  { label:"מה חדש", html:`<h2>מה יש עכשיו בסטודיו?</h2><div class="fls g4">${flip("n1","<b>קליעים</b>","חץ, כדור שלג, כדור אש<small>ומה קורה כשהוא פוגע</small>")}${flip("n2","<b>העולם</b>","קוביות, מזג אוויר<small>והשעה ביום</small>")}${flip("n3","<b>ממדים</b>","Nether ו־End<small>ובחזרה הביתה</small>")}${flip("n4","<b>הרגשה</b>","קפיצה, ריחוף<small>ונפילה איטית</small>")}</div>`,
    notes:"30–33 דק׳. בשבוע שעבר ביקשתם עוד בלוקים. עכשיו יש בסטודיו עשרות בלוקים חדשים. על כל כרטיס שואלים: מה מהדף שלכם אפשר לבנות עם זה? רק אחרי שענו, הופכים." },

  { label:"קליע", html:`<h2>מה קורה כשהקליע פוגע?</h2><div class="duo">${SNOW4}<div><p class="sub">שרביט שלג</p><p class="sub reveal-line" data-c="rv" data-id="k1">מה שבתוך ״לירות״ קורה רק כשהכדור פוגע, ובמקום שבו הוא פוגע.</p></div></div>`,
    notes:"33–36 דק׳. זה שרביט השלג, החפץ המוכן של היום. קוראים יחד מלמעלה למטה. שואלים: מה קורה מיד כשלוחצים? (יורים, והשרביט נח.) ומה קורה אחר כך? (כשהכדור פוגע: שלג, ויצור קופא.) לוחצים על השורה." },

  { label:"הדגמה", html:`<h2>מהדף לבקבוק</h2><div class="steps">
      <div><span class="ico k">Minecraft</span><b>פותחים את הדף</b>Minecraft בתפריט Start, ובוחרים שיעור 4</div>
      <div><span class="ico k">❄</span><b>שרביט שלג</b>שלב 4: לוקחים אותו מ־E, ויורים</div>
      <div><span class="ico k">+</span><b>בקבוק הממד</b>שם, משפט וציור</div>
      <div><span class="ico k">▶</span><b>הכוח</b>רצפה, שמיים, חלקיקים, כוח משיכה</div>
      <div><span class="ico k">E</span><b>בודקים במשחק</b>סוגרים ופותחים את המשחק</div></div>`,
    notes:"36–44 דק׳. מדגימים על המקרן, בדף של הילדים. 1. פותחים Minecraft מתפריט Start, מקלידים את הקוד, ולוחצים ״להתחיל״ בשיעור 4. 2. שלב 4: ״לפתוח את מיינקראפט״, לוקחים את שרביט השלג מ־E, ויורים. 3. בחזרה לדף, שלבים 5 ו־6: נותנים שם לבקבוק, ומראים את הדוגמה ״בקבוק הממד״: רצפה של End Stone, חלקיקים של פורטל, חצות, קפיצה גבוהה ונפילה איטית. שואלים: איך הייתם משנים אותה כדי שתתאים לדף שלכם? חשוב להגיד: חפץ חדש נכנס למשחק רק אחרי שסוגרים את מיינקראפט ופותחים שוב." },

  { label:"עכשיו אתם", html:`<h2>עכשיו אתם</h2><div class="duo"><ol class="big"><li>שיעור 4 בדף: ״להתחיל״</li><li>יורים בשרביט השלג</li><li>בקבוק הממד: שם וציור</li><li>הכוח: הממד מהדף</li><li>בודקים במשחק, ושומרים בדרייב</li></ol><div>${timer("t1",38*60)}</div></div>`,
    notes:"44–82 דק׳. מפעילים את השעון ומסתובבים בכיתה. לכל ילד שאלה אחת: ״מה בבקבוק מגיע מהדף שלך?״ מי שתקוע: קודם ״נתקעתי״ בתחתית השלב, אחר כך מי שיושב לידו. מי שסיים מוקדם: האתגרים בשלב האחרון בדף. הלוך וחזור לממד אחר, ו״לחזור״ עם ״לחכות״." },

  { label:"משהו לא עבד?", html:`<h2>משהו לא עבד?</h2><div class="rules">
      <div><b>שום דבר לא קורה</b>הבלוקים צריכים להיות בתוך בלוק של ״מתי״. ושינוי בחפץ נכנס למשחק רק כשפותחים את המשחק מחדש.</div>
      <div><b>בלוק של ״היצור״ לא עושה כלום</b>יש יצור רק כשמכים אותו, לוחצים עליו, הורגים אותו, כשהוא פוגע בכם, או בתוך ״לירות״.</div>
      <div><b>תקועים ב־Nether</b>מוסיפים לחפץ ״אם אני בממד Nether״, ובתוכו ״לעבור לממד Overworld״.</div>
      <div><b>המשחק לא נפתח</b>תפריט ← ״לסגור את מיינקראפט״, ושוב ״לפתוח את מיינקראפט״.</div></div>`,
    notes:"משאירים את השקופית הזאת על המסך בזמן העבודה, אם לא צריך את השעון." },

  { label:"סיום", html:`<h1>איזה ממד זה?</h1><p class="sub">משתמשים בבקבוק על המקרן. הכיתה מנחשת מה כתוב בדף.</p>`,
    notes:"82–90 דק׳. שניים או שלושה משתמשים בבקבוק שלהם על המקרן, והכיתה מנחשת: איך הממד נראה? מה נדיר שם? איך נכנסים? אחר כך מראים את הדף, ובודקים מי צדק. כולם שומרים את הדף ואת העולם בדרייב, וסוגרים את מיינקראפט." }
];
H.DECKS[4] = DECK4;
/* ===== lesson 5: into your dimension. The page from lesson 4 becomes a real dimension: the kids' own blocks, the
   ground's shape and layers, the sky and the rules, and a door that takes you there. Every slide has a Russian line
   (ru), shown under it as a subtitle (Ben, 16 Nov). ===== */
const SHAPE5 = [["שטוח","M0 26h64v14H0z"],["גבעות וים","M0 30q8-10 16-4t16-2 16-8 16 4v20H0z"],["הרים ענקיים","M0 38l10-24 8 14 12-26 10 20 8-10 16 26z"],
  ["איים באוויר","M4 18h18l-4 8h-10zM34 10h24l-6 9h-12zM24 32h16l-3 6h-10z"],["מערה ענקית","M0 0h64v10q-10 6-20 2t-24 4-20-4zM0 40h64v-10q-12-6-24-2t-22 0-18 4z"]];
const shapes5 = SHAPE5.map(([t, p]) => `<figure class="sh5"><svg viewBox="0 0 64 40"><path d="${p}"/></svg><figcaption>${t}</figcaption></figure>`).join("");
const DOOR5 = code4([[0,"כשלוחצים לחיצה ימנית עם החפץ"],[1,"אם אני בממד שלי"],[2,"לעבור לממד Overworld"],[1,"אחרת"],[2,"לעבור לממד שלי"],[1,"החפץ נח 5 שניות"]]);
const DECK5 = [
  { label:"פתיחה", html:`<div class="eye">שיעור 5 · מודים למיינקראפט</div><div class="row3">${OW4}${NE4}</div><h1>נכנסים לממד</h1><p class="sub">הדף מהשבוע שעבר הופך לעולם שאפשר ללכת בו.</p>`,
    ru:"Урок 5. Входим в измерение: лист с прошлой недели становится миром, по которому можно ходить.",
    notes:"0–3 דק׳. מחזירים לכל אחד את הדף ״הממד שלי״ מהשבוע שעבר. בשבוע שעבר הבקבוק רק שינה את המקום סביבכם. היום כל אחד בונה ממד אמיתי: עולם שלם, עם הקוביות, השמיים והחוקים שלו, ונכנסים אליו." },

  { label:"איך בונים אדמה", html:`<h2>איך מיינקראפט בונה אדמה?</h2><div class="rules"><div><span class="n">1</span><b>צורה</b>איפה יש אדמה, ואיפה אוויר</div><div><span class="n">2</span><b>שכבות</b>מה למעלה, מה מתחת, ומה הכי עמוק</div><div><span class="n">3</span><b>קישוטים</b>מינרלים, עצים וצמחים</div></div><p class="sub reveal-line" data-c="rv" data-id="g1">המשחק לא בונה את העולם מראש. הוא בונה כל חתיכה כשמגיעים אליה, לפי מתכון.</p>`,
    ru:"Minecraft строит землю в три шага: форма, слои, украшения. Каждый кусок мира строится, когда ты туда приходишь.",
    notes:"3–6 דק׳. שואלים: מיינקראפט יודע מה יש במקום שאף אחד עוד לא היה בו? (לא. הוא בונה אותו ברגע שמגיעים, לפי מתכון.) המתכון הוא שלושה דברים: הצורה, השכבות והקישוטים. היום כל אחד כותב מתכון כזה לממד שלו, בסטודיו. לוחצים על השורה." },

  { label:"שכבות אמיתיות", html:`<h2>מה יש מתחת ל־Overworld?</h2><div class="duo">${OW4}<div class="lay6">${[["block_grass_block_side","Grass Block","רק למעלה"],["block_dirt","Dirt","שכבה דקה מתחת"],["block_stone","Stone","הרבה, עמוק"],["block_deepslate","Deepslate","עוד יותר עמוק"],["block_bedrock","Bedrock","הרצפה. אי אפשר לשבור"]].map(([t, n, d]) => `<div>${img(t)}<b>${n}</b><span>${d}</span></div>`).join("")}</div></div><p class="sub reveal-line" data-c="rv" data-id="y1">יהלומים מתחבאים עמוק, ליד ה־Deepslate. מה שנדיר נמצא עמוק.</p>`,
    ru:"Сверху Grass Block, глубже Dirt, Stone и Deepslate. Внизу Bedrock: его не сломать. Алмазы прячутся глубоко, рядом с Deepslate.",
    notes:"6–9 דק׳. אותו מתכון בונה כל עולם במיינקראפט. שואלים: איפה מוצאים יהלומים? (עמוק, ליד Deepslate.) למה שם? (מה שנדיר צריך להיות קשה להשיג.) בדף, כל אחד מחליט איפה המינרל הנדיר שלו מתחבא. לוחצים על השורה." },
  { label:"חמש צורות", html:`<h2>איזו צורה מתאימה לממד שלכם?</h2><div class="sh5s">${shapes5}</div><p class="sub reveal-line" data-c="rv" data-id="f1">הצורה היא הדבר הראשון שמרגישים כשנכנסים.</p>`,
    ru:"Какая форма подходит твоему измерению? Форму чувствуешь первой, как только входишь.",
    notes:"9–12 דק׳. עוברים על הצורות. שואלים: איזו צורה מתאימה לממד מפחיד? (מערה ענקית: יש תקרה, ואין שמיים.) ואיזו לממד שקט? (שטוח, או גבעות.) כל אחד מסתכל בדף שלו ובוחר צורה בראש. לוחצים על השורה." },

  { label:"הקוביות שלכם", html:`<h2>שלוש קוביות מהדף</h2><div class="rules"><div><span class="n">1</span><b>ציור</b>16 על 16, ורואים אותו מכל הצדדים</div><div><span class="n">2</span><b>שם</b>כמו בדף</div><div><span class="n">3</span><b>מה יוצא ממנה</b>כששוברים אותה</div></div><p class="sub reveal-line" data-c="rv" data-id="b1">אחר כך הן נכנסות לשכבות של הממד.</p>`,
    ru:"Три блока с листа. У каждого: рисунок 16×16, название и что из него выпадает. Потом они станут слоями измерения.",
    notes:"12–15 דק׳. חדש בסטודיו: לשונית ״קוביות״. כמו ציור של חפץ, אבל רואים אותו מכל הצדדים, והרבה קוביות כאלה עומדות צמודות. קובייה יכולה גם להאיר. שואלים: מה יוצא מהקובייה הכי מיוחדת בדף שלכם? לוחצים על השורה." },

  { label:"שמיים ותחושה", html:`<h2>באיזה ממד הייתם רוצים לגור?</h2>${vote("v5",[{l:"א",t:sky4("#9FD8FF","#FFFFFF")},{l:"ב",t:sky4("#2A0B3D","#8A4DFF")}])}<p class="sub reveal-line" data-c="rv" data-id="k5">אותה אדמה, שמיים אחרים, ותחושה אחרת לגמרי.</p>`,
    ru:"В каком измерении ты хотел(а) бы жить? Та же земля, другое небо, а ощущение совсем другое.",
    notes:"15–17 דק׳. מצביעים. שואלים: מה השתנה? (רק השמיים והערפל.) הצבע הוא הדבר הראשון שמרגישים. כל אחד בודק בדף ״הממד שלי״ מהשבוע שעבר: הצבעים של השמיים מתאימים לתחושה שהוא כתב שם? לוחצים על השורה." },
  { label:"החוקים", html:`<h2>מה הממד עושה לכם?</h2><div class="fls g4">${flip("r1","<b>כוח משיכה</b>","חלש או חזק<small>קופצים גבוה, או בקושי</small>")}${flip("r2","<b>מים</b>","מתאדים<small>כמו ב־Nether</small>")}${flip("r3","<b>מיטה</b>","מתפוצצת<small>אי אפשר לישון</small>")}${flip("r4","<b>הזמן</b>","תמיד יום<small>או תמיד לילה</small>")}</div>`,
    ru:"Правила измерения: гравитация (слабая или сильная), вода испаряется, кровать взрывается, всегда день или всегда ночь.",
    notes:"17–19 דק׳. אלה החוקים שאפשר לבחור בסטודיו. על כל כרטיס שואלים: מה זה יעשה לממד שלכם? רק אחרי שענו, הופכים. מקום נהיה מעניין בגלל מה שאי אפשר לעשות בו." },

  { label:"מה צומח איפה", html:`<h2>לכל צמח יש אדמה משלו</h2><div class="fls g4">${flip("p1","<b>עצים ופרחים</b>","רק על Grass Block<small>או על Dirt</small>")}${flip("p2","<b>פטריות</b>","רק בחושך<small>על כל קובייה</small>")}${flip("p3","<b>Chorus</b>","רק על End Stone<small>כמו ב־End</small>")}${flip("p4","<b>קקטוס</b>","רק על Sand<small>כמו במדבר</small>")}</div><p class="sub reveal-line" data-c="rv" data-id="p5">צמח בלי האדמה שלו לא יצמח. בוחרים צמחים שמתאימים לשכבה העליונה.</p>`,
    ru:"У каждого растения своя земля. Выбирай растения, которые подходят для верхнего слоя.",
    notes:"19–21 דק׳. על כל כרטיס שואלים: איפה זה צומח? רק אחרי שענו, הופכים. אם בשכבה העליונה של ילד יש קובייה שהוא צייר, עצים לא יצמחו עליה. זה בסדר, אבל צריך לדעת את זה מראש." },
  { label:"הדלת", html:`<h2>הדלת לממד</h2><div class="duo">${DOOR5}<div><p class="sub">חפץ מוכן: הדלת לממד</p><p class="sub reveal-line" data-c="rv" data-id="d1">בממד, אותה לחיצה מחזירה הביתה. ואת מחיר הכניסה אתם בוחרים.</p></div></div>`,
    ru:"Нажми правую кнопку мыши, и ты в своём измерении. Там та же кнопка возвращает домой. Цену за вход выбираешь ты.",
    notes:"21–24 דק׳. קוראים יחד מלמעלה למטה. שואלים: מה קורה כשלוחצים בבית? (עוברים לממד.) ומה קורה כשלוחצים בממד? (חוזרים הביתה.) בדף כתבתם איך נכנסים: זה המחיר. לוחצים על השורה." },

  { label:"הדף: המתכון", html:`<h2>הדף: המתכון של הממד שלי</h2><div class="duo"><ol class="big"><li>שלוש קוביות: ציור, אור, ומה יוצא</li><li>שם וצורה</li><li>שכבות, ים, ומינרל נדיר</li><li>שמיים, זמן, חוקים</li><li>צמחים, והדלת עם המחיר</li></ol><div>${timer("t0",14*60)}</div></div><p class="sub">מעתיקים מהדף ״הממד שלי״. בחצי השני בונים בדיוק את זה.</p>`,
    ru:"Заполни рецепт: перепиши всё с листа «Моё измерение». Во второй половине урока ты построишь именно это.",
    notes:"24–38 דק׳. מחלקים את הדף ״המתכון של הממד שלי״, ולידו את הדף ״הממד שלי״ מהשבוע שעבר. מפעילים את השעון. הדף בנוי בדיוק לפי הסדר של הסטודיו, אז בחצי השני רק מעתיקים. מסתובבים ושואלים: ״איפה המינרל שלך מתחבא, ולמה?״ ״הצמחים שבחרת יצמחו על השכבה העליונה שלך?״ מי שסיים: מצייר עוד קובייה. לילדים שקוראים רוסית יש את אותו הדף ברוסית." },
  { label:"הדגמה", html:`<h2>מהדף לממד</h2><div class="steps">
      <div><span class="ico k">▦</span><b>קובייה</b>מציירים, נותנים שם, ובוחרים מה יוצא ממנה</div>
      <div><span class="ico k">⛰</span><b>הממד</b>צורה, שכבות, שמיים, חוקים</div>
      <div><span class="ico k">🚪</span><b>הדלת</b>חפץ מוכן</div>
      <div><span class="ico k">▶</span><b>נכנסים</b>סוגרים ופותחים את המשחק</div></div>`,
    ru:"Смотри: блок → измерение → дверь → вход в игру.",
    notes:"38–43 דק׳. הדגמה קצרה על המקרן, בדף של שיעור 5 בהאב. 1. שיעור 5, שלב 3: מציירים קובייה אחת. 2. שלב 4: צורה, והקובייה בשכבה העליונה. 3. שלבים 5–6: סוגרים ופותחים את המשחק. בפעם הראשונה מופיע מסך באנגלית על Experimental Settings: לוחצים I Know What I'm Doing! 4. E, הדלת, לחיצה ימנית, והשם של הממד מופיע." },

  { label:"מדריך הבנייה", html:`<h2>מדריך הבנייה</h2><div class="rules"><div><span class="n">1</span><b>הקוביות</b>שלב 3</div><div><span class="n">2</span><b>הממד</b>שלב 4, לפי המתכון</div><div><span class="n">3</span><b>הדלת</b>שלבים 5–6, ונכנסים</div><div><span class="n">4</span><b>בודקים</b>מול המתכון</div><div><span class="n">5</span><b>מחיר</b>שלב 7</div></div><p class="sub reveal-line" data-c="rv" data-id="g5">כל שינוי: סוגרים את מיינקראפט ופותחים מחדש. שינוי באדמה בונה את הממד מחדש.</p>`,
    ru:"Как строить: блоки, измерение, дверь, проверка, цена. После каждого изменения закрой Minecraft и открой заново.",
    notes:"43–45 דק׳. מחלקים את ״מדריך הבנייה״ ומניחים אותו ליד המתכון. עוברים על התיבה ״לא לשכוח״, ובעיקר: שינוי באדמה או בים מוחק את מה שבנו בממד, אז בונים בממד רק בסוף. לוחצים על השורה." },
  { label:"עכשיו אתם", html:`<h2>עכשיו אתם</h2><div class="duo"><ol class="big"><li>שיעור 5 בדף: ״להתחיל״</li><li>הקוביות מהמתכון</li><li>הממד, לפי המתכון</li><li>הדלת, ונכנסים</li><li>בודקים מול המתכון, ומחיר לכניסה</li></ol><div>${timer("t1",40*60)}</div></div>`,
    ru:"Теперь твоя очередь: урок 5 → «Начать». Блоки, измерение, дверь, проверка, цена за вход.",
    notes:"45–85 דק׳. מפעילים את השעון. כל אחד בונה לפי המתכון ומדריך הבנייה, ומסמן שלבים בדף. מסתובבים בכיתה. לכל ילד שאלה אחת: ״מה בממד מגיע מהדף שלך?״ מי שתקוע: קודם ״נתקעתי״ בתחתית השלב, אחר כך מי שיושב לידו. מי שסיים: האתגרים בתחתית מדריך הבנייה." },

  { label:"משהו לא עבד?", html:`<h2>משהו לא עבד?</h2><div class="rules">
      <div><b>מסך באנגלית: Experimental Settings</b>לוחצים I Know What I'm Doing! הוא מופיע פעם אחת בכל עולם.</div>
      <div><b>הדלת לא עושה כלום</b>המשחק נפתח לפני שבנו את הממד. סוגרים ופותחים את המשחק.</div>
      <div><b>מה שבניתי בממד נעלם</b>שינוי בצורה, בשכבות, במינרל או בצמחים בונה את הממד מחדש.</div>
      <div><b>חשוך מאוד</b>״תמיד יום״, או קובייה שמאירה.</div></div>`,
    ru:"Экран Experimental Settings: нажми I Know What I'm Doing! Дверь не работает: закрой и открой игру. Темно: выбери «Всегда день».",
    notes:"משאירים את השקופית הזאת על המסך בזמן העבודה, אם לא צריך את השעון." },

  { label:"סיום", html:`<h1>אורחים</h1><p class="sub">נכנסים לממד של מי שיושב לידכם. איזו תחושה יש שם?</p>`,
    ru:"Гости: зайди в измерение того, кто сидит рядом. Что ты там чувствуешь?",
    notes:"85–90 דק׳. כל אחד נכנס לממד של השכן, ואומר במשפט אחד מה הרגיש שם. השכן בודק בדף: זאת התחושה שהוא כתב? כולם שומרים את העולם בדרייב, וסוגרים את מיינקראפט." }
];
H.DECKS[5] = DECK5;
/* ===== lesson 6: a portal to your dimension. Half the class reads Russian first (Ben, 23 Nov): the Russian line is
   as big as the Hebrew (teacher.html, deck 6 on), every idea has a picture, and the demo comes before the talk. ===== */
// A portal as the game shows it: a frame of one block, and the inside (a texture, or a colour).
const portal6 = (frame, inside, w, h, cell) => {
  const cols = w + 2, rows = h + 2, cs = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++){
    const edge = x === 0 || y === 0 || x === cols - 1 || y === rows - 1;
    cs.push(edge ? `<i>${img(frame)}</i>` : /^#/.test(inside) ? `<i style="background:${inside}"></i>` : `<i>${img(inside)}</i>`);
  }
  return `<span class="pt6" data-mcw style="--c:${cols};--cell:${cell || "clamp(22px,3.6cqw,46px)"}">${cs.join("")}</span>`;
};
const flat6 = (frame, inside) => `<span class="pt6 flat" data-mcw style="--c:5;--cell:clamp(20px,3cqw,38px)">${[...Array(25)].map((_, i) => { const x = i % 5, y = Math.floor(i / 5), edge = x === 0 || y === 0 || x === 4 || y === 4, corner = (x === 0 || x === 4) && (y === 0 || y === 4);
  return corner ? `<i></i>` : edge ? `<i>${img(frame)}</i>` : `<i style="background:${inside}"></i>`; }).join("")}</span>`;
// The frame the kids build: a 2 by 3 inside, faded corners (optional), and a hand where the key clicks.
const build6 = () => `<span class="pt6 bld" data-mcw style="--c:4;--cell:clamp(30px,5cqw,62px)">${[...Array(20)].map((_, i) => { const x = i % 4, y = Math.floor(i / 4), edge = x === 0 || y === 0 || x === 3 || y === 4, corner = (x === 0 || x === 3) && (y === 0 || y === 4);
  return edge ? `<i class="${corner ? "cn" : ""}">${img("block_crying_obsidian")}</i>` : `<i class="in">${x === 1 && y === 3 ? "👆" : ""}</i>`; }).join("")}</span>`;
const G6 = { O:"block_obsidian", C:"block_crying_obsidian", n:"block_netherrack", m:"block_magma", g:"block_grass_block_side", d:"block_dirt", s:"block_stone", P:"block_nether_portal", L:"block_glowstone" };
const grid6 = (rows, sky, cell) => `<span class="pt6" data-mcw style="--c:${rows[0].length};--cell:${cell || "clamp(20px,3.2cqw,40px)"};background:${sky || "transparent"}">${rows.join("").split("").map(ch => G6[ch] ? `<i>${img(G6[ch])}</i>` : `<i></i>`).join("")}</span>`;
// A ruined portal, the way the Overworld shows the Nether before you ever go there.
const RUIN6 = grid6(["  OC    ", "  O  C  ", "     O  ", "  C  O  ", "ggnOCOng", "ddnmnnnd", "sssnssss"], "#8fc3ef");
const chain6 = `<div class="ch6">${img("item_ender_pearl", "ico")}<b>+</b>${img("item_blaze_powder", "ico")}<b>=</b>${img("item_ender_eye", "ico")}<b>× 12</b><b>➜</b><span>End</span></div>`;
const DECK6 = [
  { label:"פתיחה", html:`<div class="eye">שיעור 6 · מודים למיינקראפט</div><div class="row3">${portal6("block_obsidian", "block_nether_portal", 2, 3)}</div><h1>פורטל לממד</h1><p class="sub">בונים מסגרת, מדליקים אותה, ונכנסים.</p>`,
    ru:"Урок 6. Портал в измерение: строим рамку, зажигаем её и входим.",
    notes:"0–4 דק׳. קודם מראים, אחר כך מדברים: חצי מהכיתה קוראים רוסית, והדגמה מובנת בכל שפה. במחשב שלך, על המקרן: בונים מסגרת קטנה, מדליקים, ונכנסים לממד. לא מסבירים כלום. רק אז שואלים: ״מי רוצה פורטל משלו?״ ומחזירים לכל אחד את הדף ״המתכון של הממד שלי״ מהשבוע שעבר." },

  { label:"שני פורטלים", html:`<h2>שני פורטלים במיינקראפט</h2><div class="fls">${flip("n6", `${portal6("block_obsidian", "block_nether_portal", 2, 3, "clamp(16px,2.4cqw,30px)")}<b>Nether</b>`, `<b>עומד</b>מסגרת של Obsidian<small>מדליקים ב־Flint and Steel</small>`)}${flip("e6", `${flat6("block_end_stone", "#0B0B14")}<b>End</b>`, `<b>שוכב על הרצפה</b>מסגרת עמוק מתחת לאדמה<small>מדליקים ב־Eye of Ender, אחת בכל קובייה</small>`)}</div>`,
    ru:"Два портала в Minecraft. В Nether: стоит, рамка из Obsidian, зажигают Flint and Steel. В End: лежит на полу, зажигают Eye of Ender.",
    notes:"4–7 דק׳. על כל כרטיס שואלים: איך מדליקים אותו? אחרי שעונים, הופכים את הכרטיס. אחר כך: ״איזה מהם קשה יותר להשיג?״ (End: צריך למצוא את המסגרת עמוק מתחת לאדמה, וכמה Eye of Ender.) כמה שקשה יותר להיכנס, ככה הממד מרגיש מיוחד יותר." },

  { label:"פורטל הוא רגע", html:`<h2>מה קורה כשנכנסים לפורטל?</h2><div class="fls g3">${flip("m1", `<b>👀 רואים</b>`, `<b>המסך רועד</b>הכול נהיה סגול<small>יודעים שמשהו קורה</small>`)}${flip("m2", `<b>👂 שומעים</b>`, `<b>זמזום</b>שמתחזק<small>כשעומדים בפורטל</small>`)}${flip("m3", `<b>⏳ מחכים</b>`, `<b>4 שניות</b>ב־Survival<small>ואז, פתאום, עולם אחר</small>`)}</div><p class="sub reveal-line" data-c="rv" data-id="m6">המעבר הוא חלק מהמסע. ככה מרגישים שהגענו רחוק.</p>`,
    ru:"Что происходит, когда входишь в портал? Экран дрожит и становится фиолетовым, слышен гул, в Survival ждёшь 4 секунды, и вдруг ты в другом мире. Переход — часть путешествия.",
    notes:"7–10 דק׳. שואלים: מי נכנס פעם לפורטל ל־Nether? מה קרה? (המסך רועד, זמזום, מחכים.) הופכים כרטיס אחרי כל תשובה. ואז: למה מיינקראפט לא מעביר אתכם מיד? (כנראה כדי שלא תיפלו פנימה בטעות, וגם כדי שזה ירגיש כמו מסע. מה שלוקח זמן מרגיש רחוק.) בפורטל שלכם: הציור בפנים, צליל, ושתי שניות ב־Survival (בפורטל של ה־Nether זה 4). לוחצים על השורה." },

  { label:"סיפור בלי מילים", html:`<h2>מה קרה כאן?</h2><div class="duo"><div class="row3">${RUIN6}</div><div><p class="sub">ב־Overworld יש פורטלים הרוסים, עם Netherrack ו־Magma מסביב.</p><p class="sub reveal-line" data-c="rv" data-id="r6">העולם מספר סיפור בלי מילים: מישהו היה כאן, ומשהו מעבר לפורטל דלף החוצה.</p></div></div>`,
    ru:"Что здесь случилось? В Overworld есть разрушенные порталы, вокруг них Netherrack и Magma. Мир рассказывает историю без слов: кто-то здесь был, и что-то из-за портала просочилось наружу.",
    notes:"10–13 דק׳. לא מסבירים. שואלים: ״מה קרה כאן?״ ושומעים שלוש תשובות. (פורטל נשבר, מישהו ברח, ה־Nether דלף החוצה.) אלה Ruined Portals: מיינקראפט מספר לכם שיש Nether, עוד לפני שהייתם שם. בעולם, מה שמסביב לדבר מספר את הסיפור שלו. בסוף השיעור כל אחד בונה מקום כזה סביב הפורטל שלו. לוחצים על השורה." },

  { label:"מה הפורטל מבטיח", html:`<h2>מאחורי איזה פורטל יש ממד מפחיד?</h2>${vote("v6",[{l:"א",t:portal6("block_oak_log", "#BDF0A0", 2, 3, "clamp(14px,2.3cqw,28px)")},{l:"ב",t:portal6("block_sculk_catalyst_side", "#123447", 2, 3, "clamp(14px,2.3cqw,28px)")}])}<p class="sub reveal-line" data-c="rv" data-id="p6">המסגרת והציור בפנים מספרים מה יש בממד, עוד לפני שנכנסים.</p>`,
    ru:"За каким порталом страшное измерение? Рамка и рисунок внутри рассказывают об измерении ещё до того, как ты войдёшь.",
    notes:"13–16 דק׳. מצביעים: יד למעלה לא׳, יד למעלה לב׳. כמעט כולם יבחרו בב׳. שואלים: ״איך ידעתם? עוד לא נכנסתם.״ (הצבעים, הקובייה של המסגרת.) כל אחד בודק בדף ״המתכון של הממד שלי״: מאיזו קובייה תהיה המסגרת שלו, ובאיזה צבע הפנים. לוחצים על השורה." },

  { label:"קודם מרוויחים", html:`<h2>למה אי אפשר ללכת ל־End ביום הראשון?</h2>${chain6}<p class="sub reveal-line" data-c="rv" data-id="c6">כדי להגיע ל־End צריך קודם לעבור את ה־Nether. כל עולם הוא שלב בדרך.</p>`,
    ru:"Почему нельзя пойти в End в первый же день? Для Eye of Ender нужны Ender Pearl и Blaze Powder (его делают из Blaze Rod из Nether), а таких глаз нужно до 12. Сначала Nether, потом End: каждый мир — ступень на пути.",
    notes:"16–19 דק׳. מראים את השרשרת: Ender Pearl מ־Enderman, ו־Blaze Powder, שמכינים מ־Blaze Rod מה־Nether. ביחד: Eye of Ender, וצריך עד 12. שואלים: מה זה אומר על ה־End? (שהוא הסוף. מגיעים אליו רק אחרי כל השאר.) ככה משחק בונה דרך: כל מקום פותח את הבא. שואלים: מה מישהו צריך לעשות לפני שהוא נכנס לממד שלכם? לוחצים על השורה." },

  { label:"המפתח", html:`<h2>במה מדליקים?</h2><div class="fls">${flip("k1", `${img("item_flint_and_steel", "ico")}<b>Flint and Steel</b>`, `<b>כולם נכנסים</b>קל להשיג<small>מתאים לממד שמזמין אורחים</small>`)}${flip("k2", `${img("item_diamond", "ico")}<b>Diamond</b>`, `<b>רק מי שחפר עמוק</b>נדיר<small>הכניסה היא פרס</small>`)}${flip("k3", `<span class="q6">?</span><b>החפץ שלכם</b>`, `<b>רק מי שהכין אותו</b>לפי המתכון שלכם<small>משיעור 3</small>`)}</div><p class="sub reveal-line" data-c="rv" data-id="k6">המפתח הוא המחיר של הכניסה.</p>`,
    ru:"Чем зажигать? Flint and Steel: легко достать, войдут все. Diamond: редкий, войдёт только тот, кто копал глубоко. Твой предмет: войдёт только тот, кто сделал его по твоему рецепту. Ключ — это цена входа.",
    notes:"19–22 דק׳. על כל כרטיס שואלים: מי יוכל להיכנס לממד? אחר כך הופכים. מזכירים: בשבוע שעבר לדלת היה מחיר. בפורטל המחיר הוא המפתח. מי שבוחר חפץ משלו צריך מתכון לחפץ (שיעור 3), אחרת אף אחד לא יוכל להכין אותו במצב Survival. לוחצים על השורה." },

  { label:"ניגוד", html:`<h2>הצעד הראשון בצד השני</h2><div class="row3 sm6" dir="ltr">${OW4}<span class="ar6">➜</span>${NE4}</div><p class="sub reveal-line" data-c="rv" data-id="n6">ברגע שיוצאים מהפורטל, הכול צריך להרגיש אחרת: השמיים, האדמה, האור, והקפיצה.</p>`,
    ru:"Первый шаг на той стороне: как только выходишь из портала, всё должно ощущаться по-другому: небо, земля, свет и прыжок.",
    notes:"22–25 דק׳. שואלים: מה הדבר הראשון ששמים לב אליו כשמגיעים ל־Nether? (האדום, החום, אין שמיים.) ניגוד חזק עושה את המעבר שווה. שואלים כמה ילדים: מה הדבר הראשון שירגישו בממד שלכם? אם התשובה היא ״אותו דבר כמו בבית״, הממד צריך עוד משהו: צבע שמיים, כוח משיכה, או אדמה אחרת. לוחצים על השורה." },

  { label:"דרך הביתה", html:`<h2>תמיד יש דרך הביתה</h2><div class="row3">${portal6("block_obsidian", "block_nether_portal", 2, 3, "clamp(18px,2.8cqw,34px)")}<span class="ar6">⇄</span>${portal6("block_crying_obsidian", "block_nether_portal", 2, 3, "clamp(18px,2.8cqw,34px)")}</div><p class="sub reveal-line" data-c="rv" data-id="h6">שחקן שנתקע בלי דרך חזרה מפסיק לשחק. לכן ליד כל מי שמגיע לממד שלכם נבנה פורטל הביתה.</p>`,
    ru:"Всегда есть дорога домой. Игрок, который застрял без пути назад, бросает игру. Поэтому рядом с каждым, кто приходит в твоё измерение, появляется портал домой.",
    notes:"25–27 דק׳. שואלים: מה קורה ב־Nether כשעוברים בפורטל? (אם אין שם פורטל, מיינקראפט בונה אחד בצד השני.) למה? (כדי שתמיד יהיה אפשר לחזור.) משחק יכול להיות קשה, אבל הוגן: מפחיד להיכנס, אבל לא נתקעים. לוחצים על השורה." },

  { label:"איך מוצאים אותו", html:`<h2>איך חבר ימצא את הפורטל שלכם?</h2><div class="fls g3">${flip("w1", `${img("block_obsidian", "ico")}<b>גבוה</b>`, `<b>רואים מרחוק</b>מעל העצים<small>כמו מגדל</small>`)}${flip("w2", `${img("block_glowstone", "ico")}<b>מאיר</b>`, `<b>רואים בלילה</b>אור בחושך<small>קובייה שמאירה ליד הפורטל</small>`)}${flip("w3", `${img("block_crying_obsidian", "ico")}<b>שונה</b>`, `<b>לא מתאים לסביבה</b>סגול בין עצים ירוקים<small>הוא תופס את העין</small>`)}</div><p class="sub reveal-line" data-c="rv" data-id="l6">ציון דרך: משהו שרואים מרחוק, ויודעים ללכת אליו.</p>`,
    ru:"Как друг найдёт твой портал? Высокий: виден издалека. Светится: виден ночью. Другой: не похож на всё вокруг. Это ориентир: его видно издалека, и сразу понятно, куда идти.",
    notes:"27–30 דק׳. שואלים: בעולם ענק, איך יודעים לאן ללכת? (רואים משהו מרחוק.) הופכים כרטיס אחרי כל תשובה. זה ציון דרך. במשחקים טובים תמיד רואים את המטרה הבאה מרחוק. מי שרוצה: מסגרת גבוהה, אור ליד, או צבע שלא מתאים לסביבה. לוחצים על השורה." },

  { label:"צורה וגודל", html:`<h2>עומד או שוכב? קטן או ענק?</h2><div class="row3">${portal6("block_crying_obsidian", "block_nether_portal", 1, 2, "clamp(18px,2.8cqw,34px)")}${portal6("block_crying_obsidian", "block_nether_portal", 2, 3, "clamp(18px,2.8cqw,34px)")}${portal6("block_crying_obsidian", "block_nether_portal", 4, 5, "clamp(18px,2.8cqw,34px)")}${flat6("block_crying_obsidian", "#6A2FB0")}</div><p class="sub">בסטודיו בוחרים את הגודל של הפנים. במשחק, רק מסגרת בגודל הזה תידלק.</p>`,
    ru:"Стоит или лежит? Маленький или огромный? Размер внутри выбираешь в студии. В игре загорится только рамка такого размера.",
    notes:"30–32 דק׳. שואלים: באיזה פורטל צריך להתכופף? (הקטן.) איזה פורטל נראה כמו שער של ארמון? (הגדול.) פורטל ששוכב על הרצפה: נופלים לתוכו. ״כל גודל״ בסטודיו: כל מסגרת סגורה נדלקת." },

  { label:"הדף: הפורטל שלי", html:`<h2>הדף: הפורטל שלי</h2><div class="duo"><ol class="big"><li>המסגרת: מאיזו קובייה</li><li>המפתח: במה מדליקים</li><li>עומד או שוכב, ואיזה גודל</li><li>הציור בפנים: 16 על 16</li><li>איפה הוא עומד, ומה יש סביבו</li></ol><div>${timer("t0",10*60)}</div></div>`,
    ru:"Лист «Мой портал»: рамка, ключ, форма и размер, рисунок внутри (16×16) и место вокруг портала.",
    notes:"32–42 דק׳. מחלקים את הדף ״הפורטל שלי״: בעברית, או ברוסית למי שקורא רוסית. מפעילים את השעון. הדף בנוי לפי הסדר של הסטודיו. מסתובבים ושואלים כל אחד שאלה אחת: ״מה מישהו יבין מהפורטל שלך, לפני שהוא נכנס?״ ברוסית: ״Что поймут по твоему порталу?״ (שְׁטוֹ פַּיְמוּט פַּ טְבַאִימוּ פַּרְטָאלוּ?)" },

  { label:"הדגמה", html:`<h2>מהדף לפורטל</h2><div class="steps">
      <div><span class="ico k">▦</span><b>הסטודיו</b>מסגרת, מפתח, צורה, ציור</div>
      <div><span class="ico k">▶</span><b>המשחק</b>סוגרים ופותחים</div>
      <div><span class="ico k">🧱</span><b>בונים</b>את המסגרת</div>
      <div><span class="ico k">🔥</span><b>מדליקים</b>מבפנים</div>
      <div><span class="ico k">🌀</span><b>נכנסים</b>ויש פורטל הביתה</div></div>`,
    ru:"Смотри: студия → закрой и открой игру → построй рамку → зажги изнутри → входи. Рядом появится портал домой.",
    notes:"42–47 דק׳. הדגמה על המקרן, בדף של שיעור 6 בהאב. 1. שלב 3: בוחרים מסגרת ומפתח, ומציירים כמה משבצות. 2. סוגרים את מיינקראפט ולוחצים על הכפתור הירוק. 3. E, הלשונית של העולם, לוקחים קוביות, ובונים מסגרת. 4. מחזיקים את המפתח ולוחצים על המסגרת מבפנים. 5. נכנסים, ומראים את הפורטל שעומד ליד, בדרך הביתה. לא מדברים הרבה: מראים לאט, וחוזרים על כל צעד פעמיים." },

  { label:"המסגרת", html:`<h2>איך בונים את המסגרת?</h2><div class="duo"><div class="row3">${build6()}</div><div class="rules"><div><span class="n">1</span><b>סופרים</b>את המשבצות בפנים: כמו בסטודיו</div><div><span class="n">2</span><b>פינות</b>לא חובה</div><div><span class="n">3</span><b>👆 מבפנים</b>לוחצים עם המפתח</div></div></div>`,
    ru:"Как строить рамку: 1. посчитай клетки внутри, как в студии; 2. углы не обязательны; 3. нажми ключом изнутри.",
    notes:"47–49 דק׳. מצביעים על הציור. הטעות הכי נפוצה: הפנים בגודל אחר מזה שבחרו בסטודיו. השנייה: לוחצים על המסגרת מבחוץ. אותו ציור יש בדף של הילדים, בשלבים 4 ו־5." },

  { label:"עכשיו אתם", html:`<h2>עכשיו אתם</h2><div class="duo"><ol class="big"><li>שיעור 6 בדף: ״להתחיל״</li><li>הפורטל בסטודיו, לפי הדף</li><li>בונים את המסגרת במשחק</li><li>מדליקים ונכנסים</li><li>מקום קטן סביב הפורטל</li><li>מי שסיים: עץ משלכם, בממד</li></ol><div>${timer("t1",33*60)}</div></div>`,
    ru:"Теперь ты: урок 6 → «Начать». Портал в студии по листу, рамка в игре, зажигаешь и входишь, потом маленькое место вокруг портала. Кто закончил: своё дерево в измерении.",
    notes:"49–82 דק׳. מפעילים את השעון. מסתובבים. מי שתקוע: קודם ״נתקעתי״ בתחתית השלב (גם ברוסית), אחר כך השקופית הבאה. הילד שמדבר עברית ורוסית יכול לעזור אם הוא רוצה, אבל הוא לא המתורגמן של הכיתה: הוא בונה את הפורטל שלו כמו כולם. מי שסיים: עץ משלו בממד (שקופית ״עץ משלכם״), והאתגרים בתחתית הדף." },

  { label:"משהו לא עבד?", html:`<h2>משהו לא עבד?</h2><div class="rules">
      <div><b dir="ltr">Light the portal with: ...</b>זה לא המפתח. כתוב שם במה מדליקים.</div>
      <div><b dir="ltr">The portal didn't light</b>המסגרת פתוחה, או שהגודל לא כמו בסטודיו.</div>
      <div><b dir="ltr">There's no dimension yet</b>בונים ממד בסטודיו, וסוגרים ופותחים את המשחק.</div>
      <div><b>שום דבר לא כתוב</b>סוגרים ופותחים את המשחק. המסגרת מהקובייה הנכונה?</div></div>`,
    ru:"Light the portal with: это не ключ. The portal didn't light: рамка не закрыта или размер не тот. There's no dimension yet: построй измерение в студии, потом закрой и открой игру. Ничего не написано: закрой и открой игру. Рамка из нужного блока?",
    notes:"משאירים את השקופית הזאת על המסך בזמן העבודה, אם לא צריך את השעון. ההודעות במשחק באנגלית: הן אותו דבר לכל הילדים, ומכאן אפשר להצביע עליהן." },

  { label:"מקום לפורטל", html:`<h2>מקום לפורטל</h2><div class="duo"><div class="row3">${portal6("block_sculk", "#0E2A3A", 2, 3, "clamp(18px,3cqw,36px)")}</div><ol class="big"><li>קטן ומלא, לא גדול וריק</li><li>קוביות מהממד, מסביב</li><li>מי שעובר שם מבין לאן זה מוביל</li></ol></div>`,
    ru:"Место для портала: маленькое и полное лучше большого и пустого. Возьми блоки из измерения, чтобы каждый понял, куда ведёт портал.",
    notes:"מראים את השקופית למי שסיים, בסביבות דקה 70. שואלים: ״מה מישהו שעובר ליד הפורטל שלך יבין?״ בונים בעולם הרגיל, ליד הפורטל." },

  { label:"עץ משלכם", html:`<h2>עץ שאין בשום מקום אחר</h2><div class="row3" dir="ltr">${grid6([" LLL ", "LLLLL", "LLLLL", "  O  ", "  O  ", "ggggg"], "#1b1030")}${grid6(["mmmmm", " mmm ", "  n  ", " nn  ", "  n  ", "ggggg"], "#2a0b0b")}</div><p class="sub">בסטודיו, ב״הממד שלי״: גזע ועלים מהקוביות שלכם, בצורה שאתם בוחרים.</p><p class="sub reveal-line" data-c="rv" data-id="t6">גם עץ מספר סיפור: איזה עץ מתאים לממד שלכם?</p>`,
    ru:"Дерево, которого нет больше нигде. В студии, в «Моё измерение»: ствол и листья из твоих блоков и форма. Дерево тоже рассказывает историю: какое дерево подходит твоему измерению?",
    notes:"למי שסיים את הפורטל, בסביבות דקה 70. שלב 7 בדף. שואלים: עץ זוהר או עץ של אש, איזה ממד מתאים לו? חשוב: כשמוסיפים עץ, הממד נבנה מחדש, ומה שבנו בתוך הממד נמחק. הפורטל בעולם הרגיל נשאר." },

  { label:"סיום", html:`<h1>מה יש מעבר?</h1><p class="sub">מסתכלים על הפורטל של מי שיושב לידכם, מנחשים, ורק אז נכנסים.</p>`,
    ru:"Что за порталом? Посмотри на портал соседа, угадай, какое там измерение, и только потом входи.",
    notes:"82–90 דק׳. כל אחד מסתכל על הפורטל של השכן, ואומר במשפט אחד מה יש מעבר לו. אחר כך נכנס ובודק. כולם סוגרים את מיינקראפט, ואז שומרים את העולם בדרייב." }
];
H.DECKS[6] = DECK6;
/* Lesson 7 (Ben, 1 Dec): five minutes from Ben, then the kids work alone with the page. */
const DECK7 = [
  { label:"פתיחה", html:`<div class="eye">שיעור 7 · מודים למיינקראפט</div><div class="row3">${img("block_sandstone", "ico")}${img("block_gold_ore", "ico")}${img("block_pumpkin_side", "ico")}${img("block_glowstone", "ico")}</div><h1>מעבדת הממד</h1><p class="sub">היום מנסים חמישה דברים חדשים בממד שלכם.</p>`,
    ru:"Урок 7. Лаборатория измерения: сегодня пробуем пять новых вещей в твоём измерении.",
    notes:"0–1 דק׳. היום הם עובדים לבד עם הדף. אומרים: ״הוספתי לכם דברים חדשים לממד. היום אתם חופשיים לנסות אותם.״" },

  { label:"מה חדש", html:`<h2>חמישה דברים חדשים, ב״הממד שלי״</h2><div class="nw7">
      <div>${img("block_sandstone")}<b>עוד שכבות</b><small>עד 4, בעובי שבוחרים</small></div>
      <div>${img("block_gold_ore")}<b>עוד מינרלים</b><small>מתחת לאדמה</small></div>
      <div>${img("block_pumpkin_side")}<b>על האדמה</b><small>קוביות פה ושם</small></div>
      <div><span class="chest7"></span><b>תיבות אוצר</b><small>עם חפצים שבוחרים</small></div>
      <div><span class="chest7 air7"></span><b>באוויר</b><small>אפר, ניצוצות, גחליליות</small></div></div>`,
    ru:"Пять новых вещей в «Моё измерение»: ещё слои земли, ещё руда, блоки на земле, сундуки с сокровищами и то, что летает в воздухе.",
    notes:"1–3 דק׳. אם אפשר: פותחים את הסטודיו על המקרן ומראים איפה כל אחד. כל אחד הוא שלב בדף: שלבים 2 עד 5." },

  { label:"איך עובדים", html:`<h2>איך עובדים היום</h2><ol class="big"><li>משנים כמה דברים ביחד, בסטודיו.</li><li>לוחצים <b>לנסות במשחק</b>, ומחכים דקה.</li><li>נכנסים לממד, ובודקים מה יצא.</li></ol><p class="sub">משנים שכבות, מינרלים, דברים על האדמה או תיבות? הממד נבנה מחדש, ומה שבניתם בתוכו נמחק.</p>`,
    ru:"Как работаем: меняешь сразу несколько вещей в студии, нажимаешь «Попробовать в игре» и ждёшь минуту, заходишь в измерение и смотришь. Если меняешь слои, руду, вещи на земле или сундуки, измерение строится заново, и всё, что ты построил(а) внутри, пропадёт.",
    notes:"3–4 דק׳. העיקר: לא לחכות לבנייה אחרי כל שינוי קטן. ומי שבנה משהו בממד ורוצה לשמור אותו: לא נוגע בשכבות, במינרלים, בדברים שעל האדמה ובתיבות. ״מה מרחף באוויר״ לא בונה את הממד מחדש." },

  { label:"בשבוע הבא", html:`<div class="tz7"><b>?</b><h2>בשבוע הבא: היצור הראשון שלכם</h2><p class="sub">יצור שחי בממד שלכם. כבר היום, על דף: איך הוא נראה, ומה הוא עושה כשהוא רואה אתכם?</p></div>`,
    ru:"На следующей неделе: твоё первое существо, которое будет жить в твоём измерении. Уже сегодня нарисуй на листе, как оно выглядит и что делает, когда видит тебя.",
    notes:"4–5 דק׳. רק מסקרנים. מי שמסיים מוקדם מצייר את היצור על דף. זה גם שלב 7 בדף." },

  { label:"סיום", html:`<h1>ציד אוצר</h1><p class="sub">חבר נכנס לממד שלכם ומחפש תיבה. אחר כך: סוגרים את מיינקראפט, ושומרים בדרייב.</p>`,
    ru:"Охота за сокровищами: друг заходит в твоё измерение и ищет сундук. Потом закрой Minecraft и сохрани мир в Drive.",
    notes:"סוף השיעור. מי שמחליף אותך יכול להציג את השקופית הזאת: חבר מחפש תיבה בממד של השכן, ואז כולם שומרים בדרייב." }
];
H.DECKS[7] = DECK7;
window.STAGE = { apply, bind, tick, CSS, fmt };
const baseInject = H.injectStyle;
H.injectStyle = doc => { baseInject(doc); const st = doc.createElement("style"); st.textContent = CSS; (doc.head || doc.documentElement).appendChild(st); };
})();
