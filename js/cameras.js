/* ============================================================
   cameras.js — the multi-POV screen: one camera window per
   followed tribute (1–9), each a small canvas rendering the
   arena around that tribute through Camera.withView (no
   duplicated draw code). Grid adapts to the count; click a
   window to make it big; add / remove / swap per window;
   "SIGNAL LOST" static when the followed tribute is out.
   ============================================================ */
const Cameras = (() => {
  const views = [];
  let focus = -1, swapSlot = -1, addMode = false, overlayAccum = 0, builtFor = '';
  const $ = id => document.getElementById(id);
  const esc = Util.escapeHtml;

  function init() {
    $('cam-all').addEventListener('click', () => { setFocus(-1); Sound.click(); });
    $('cam-add').addEventListener('click', () => { openChooser(-1); Sound.click(); });
    $('cam-swap-close').addEventListener('click', () => { closeChooser(); Sound.click(); });
    $('cam-swap-list').addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (!b) return; if (addMode) add(b.dataset.key); else swap(swapSlot, b.dataset.key); closeChooser(); Sound.click(); });
    $('cam-grid').addEventListener('click', e => {
      const b = e.target.closest('[data-cam-action]');
      if (b) {
        e.stopPropagation();
        const i = Number(b.dataset.slot);
        if (b.dataset.camAction === 'swap') openChooser(i);
        else if (b.dataset.camAction === 'remove') remove(i);
        else if (b.dataset.camAction === 'tribute') { const t = tributeFor(i); if (t) { gameState.selectedTributeId = t.id; UI.setScreen('tributes'); } }
        Sound.click();
        return;
      }
      const cam = e.target.closest('.cam');
      if (cam) { const i = Number(cam.dataset.cam); setFocus(focus === i ? -1 : i); Sound.click(); }
    });
    rebuild();
  }

  /* one .cam element per followed slot */
  function rebuild() {
    const key = gameState.followed.join(',');
    if (key === builtFor) return;
    builtFor = key;
    const grid = $('cam-grid');
    grid.innerHTML = gameState.followed.map((k, i) => `<div class="cam" data-cam="${i}"><canvas id="cam-${i}"></canvas><div class="cam-overlay" id="cam-ov-${i}"></div></div>`).join('') || '<div class="empty cam-empty">No cameras. Add one to follow a tribute.</div>';
    views.length = 0;
    gameState.followed.forEach((k, i) => { const canvas = $('cam-' + i); views[i] = { canvas, ctx: canvas.getContext('2d'), w: 0, h: 0, dpr: 1, cam: { x: 0, y: 0, zoom: CONFIG.CAMERA_ZOOM } }; });
    if (focus >= gameState.followed.length) focus = -1;
    layout();
    renderOverlays();
  }
  function tributeFor(i) { const key = gameState.followed[i]; return key ? gameState.tributes.find(t => t.slotKey === key) || null : null; }
  function setFocus(i) { focus = i; layout(); }
  function layout() {
    const grid = $('cam-grid'), n = gameState.followed.length;
    const mobile = window.innerWidth < 1024;
    const f = focus >= 0 ? focus : (mobile && n > 1 ? 0 : -1);
    grid.className = 'cam-grid count-' + Math.min(9, Math.max(1, n)) + (f >= 0 ? ' focused' : '');
    grid.style.setProperty('--rows', Math.max(3, n - 1));
    grid.querySelectorAll('.cam').forEach((el, i) => el.classList.toggle('big', i === f));
    $('cam-all').classList.toggle('hidden', focus < 0 || mobile);
    $('cam-add').disabled = n >= CONFIG.MAX_FOLLOW;
    $('cam-count').textContent = n + ' / ' + CONFIG.MAX_FOLLOW;
    views.forEach(v => { v.w = 0; });
  }

  /* ---- add / remove / swap ---- */
  function openChooser(i) {
    swapSlot = i; addMode = i < 0;
    const current = i >= 0 ? gameState.followed[i] : null;
    $('cam-swap-title').textContent = addMode ? 'Add a camera — follow someone' : 'Camera ' + (i + 1) + ' — follow someone else';
    $('cam-swap-list').innerHTML = aliveTributes().filter(t => !gameState.followed.includes(t.slotKey) || t.slotKey === current).map(t => UI.chipHtml(t, { attr: 'data-key="' + t.slotKey + '"', cls: t.slotKey === current ? 'current' : '' })).join('') || '<div class="note">Nobody left to follow.</div>';
    $('cam-swap').classList.remove('hidden');
  }
  function closeChooser() { $('cam-swap').classList.add('hidden'); swapSlot = -1; addMode = false; }
  function allowed() { if (Room.banned('cameras')) { UI.toast('The host switched camera changes off for you', 'bad'); Sound.deny(); return false; } return true; }
  function persist() { Cast.data.followed = gameState.followed.slice(); UI.markDirty('tributes'); rebuild(); Room.onLocalChange(); }
  function add(key) {
    if (!allowed()) return;
    if (gameState.followed.length >= CONFIG.MAX_FOLLOW) { UI.toast(`You can follow ${CONFIG.MAX_FOLLOW} tributes at most`, 'bad'); return; }
    if (gameState.followed.includes(key)) return;
    gameState.followed.push(key); persist();
    const t = gameState.tributes.find(x => x.slotKey === key); if (t) UI.toast(`Camera ${gameState.followed.length} now follows ${t.name}`, 'info');
  }
  function remove(i) {
    if (!allowed()) return;
    if (gameState.followed.length <= 1) { UI.toast('Keep at least one camera', 'bad'); return; }
    gameState.followed.splice(i, 1); if (focus === i) focus = -1; persist();
  }
  function swap(i, key) {
    if (i < 0 || !allowed()) return;
    gameState.followed[i] = key; persist();
    const t = gameState.tributes.find(x => x.slotKey === key);
    if (t) { UI.toast(`Camera ${i + 1} now follows ${t.name}`, 'info'); logEvent(`Camera ${i + 1} switched to ${t.name}`, 'system'); }
  }
  function toggleFollow(key) { const i = gameState.followed.indexOf(key); if (i >= 0) remove(i); else add(key); }

  function resize(v) {
    const r = v.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    v.dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (Math.abs(r.width - v.w) > 1 || Math.abs(r.height - v.h) > 1) { v.w = r.width; v.h = r.height; v.canvas.width = Math.round(r.width * v.dpr); v.canvas.height = Math.round(r.height * v.dpr); }
    return true;
  }

  /* called every frame while the Cameras screen is visible */
  function render(nowS, real) {
    if (!UI.isScreen('cameras')) return;
    rebuild();
    for (let i = 0; i < views.length; i++) {
      const v = views[i]; if (!v || !resize(v)) continue;
      const t = tributeFor(i);
      if (!t || t.status !== 'alive') { drawStatic(v, nowS, t); continue; }
      v.cam.x += (t.dx - v.cam.x) * Math.min(1, real * 6); v.cam.y += (t.dy - v.cam.y) * Math.min(1, real * 6);
      const big = v.canvas.parentElement.classList.contains('big') || gameState.followed.length === 1;
      const want = CONFIG.CAMERA_ZOOM * (big ? 1 : 0.85) * (t.action === 'fighting' ? CONFIG.DUEL.cameraZoom : 1);
      v.cam.zoom += (want - v.cam.zoom) * Math.min(1, real * 3);
      Camera.withView(v, () => MapRenderer.render(nowS));
    }
    overlayAccum += real;
    if (overlayAccum > 0.3) { overlayAccum = 0; renderOverlays(); }
  }

  function drawStatic(v, nowS, t) {
    const ctx = v.ctx, w = v.w, h = v.h;
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.fillStyle = '#111'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { const g = Math.floor(Math.random() * 90) + 20; ctx.fillStyle = `rgb(${g},${g},${g})`; ctx.fillRect(Math.random() * w, Math.random() * h, 6, 3); }
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, h / 2 - 22, w, 44);
    ctx.font = 'bold 14px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = Math.sin(nowS * 6) > 0 ? '#c0392b' : '#f3edd8';
    ctx.fillText(t ? 'SIGNAL LOST' : 'NO SIGNAL', w / 2, h / 2);
  }

  function renderOverlays() {
    for (let i = 0; i < gameState.followed.length; i++) {
      const el = $('cam-ov-' + i), t = tributeFor(i);
      if (!el) continue;
      if (!t) { el.innerHTML = `<div class="cam-top"><span class="cam-tag">CAM ${i + 1}</span><span class="cam-tag off">no tribute</span></div><div class="cam-bottom"><div class="cam-actions"><button class="btn small" data-cam-action="swap" data-slot="${i}">Pick a tribute</button><button class="btn small" data-cam-action="remove" data-slot="${i}">×</button></div></div>`; continue; }
      const st = NPC.status(t), alive = t.status === 'alive';
      el.parentElement.style.borderColor = alive ? NPC.colorOf(t.district) : '';
      el.innerHTML = `
        <div class="cam-top"><span class="cam-tag">CAM ${i + 1} · <b>REC</b></span><span class="cam-tag ${alive ? '' : 'off'}">${esc(st)}</span></div>
        <div class="cam-bottom">
          <div class="cam-id" style="border-left:6px solid ${NPC.colorOf(t.district)}"><span class="sq" style="background:${NPC.colorOf(t.district)};color:${NPC.inkOn(t.district)}">${t.district}</span><div><div class="cam-name">${esc(t.name)}</div><div class="cam-sub">District ${t.district} · ${alive ? esc(NPC.actionLabel(t)) : esc(Feed.hazardName(t.cause))} · ${t.eliminations} elim${t.eliminations === 1 ? '' : 's'}</div></div></div>
          ${alive ? `<div class="cam-bars"><i title="health"><b style="width:${t.health}%;background:#c0392b"></b></i><i title="energy"><b style="width:${t.energy}%;background:#e6b03e"></b></i><i title="food"><b style="width:${100 - t.hunger}%;background:#3f8f4f"></b></i><i title="water"><b style="width:${100 - t.thirst}%;background:#3b6ea5"></b></i></div>` : ''}
          <div class="cam-actions"><button class="btn small" data-cam-action="swap" data-slot="${i}">${alive ? 'Swap' : 'Replace'}</button><button class="btn small" data-cam-action="tribute" data-slot="${i}">File</button><button class="btn small" data-cam-action="remove" data-slot="${i}" title="Remove camera">×</button></div>
        </div>`;
    }
  }

  return { init, render, layout, rebuild, setFocus, tributeFor, swap, add, remove, toggleFollow, openChooser };
})();
