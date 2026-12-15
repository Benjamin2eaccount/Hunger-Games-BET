/* ============================================================
   notify.js — per-user notifications. Every feed card is
   offered here; the ones that pass the user's filter become a
   single quiet toast (one at a time, 4 s). The rest go silently
   into the feed. Settings persist in the profile (Cast.data).
   Scope: everyone | mine (followed + favourite + bets) |
   followed | bets. Per tribute: mute. Per category: on/off.
   ============================================================ */
const Notify = (() => {
  const $ = id => document.getElementById(id);
  const esc = Util.escapeHtml;
  const KIND_CAT = {};
  for (const [cat, kinds] of Object.entries(CONFIG.NOTIFY_CATS)) for (const k of kinds) KIND_CAT[k] = cat;

  function settings() {
    const d = CONFIG.NOTIFY;
    if (!Cast.data.notify) Cast.data.notify = { cats: { ...d.cats }, scope: d.scope, allEliminations: d.allEliminations, ticker: d.ticker, muted: {} };
    const n = Cast.data.notify;
    n.cats = { ...d.cats, ...(n.cats || {}) }; n.muted = n.muted || {}; if (!['everyone', 'mine', 'followed', 'bets'].includes(n.scope)) n.scope = d.scope;
    if (n.allEliminations == null) n.allEliminations = d.allEliminations; if (n.ticker == null) n.ticker = d.ticker;
    return n;
  }
  function save() { Cast.saveSoon(); UI.markDirty('notify'); }
  function categoryOf(kind) { return KIND_CAT[kind] || 'sponsor'; }
  function betSlots() { const s = new Set(); for (const b of gameState.bets) if (b.slotKey && b.status === 'open') s.add(b.slotKey); return s; }
  function mineSlots() { const s = betSlots(); for (const k of gameState.followed) s.add(k); if (gameState.favourite) s.add(gameState.favourite); return s; }
  function isMuted(t) { return !!(t && settings().muted[t.slotKey]); }

  /* does this card deserve a toast for THIS user? */
  function passes(card) {
    const n = settings(), cat = categoryOf(card.kind);
    const actors = (card.actors || []).map(tributeById).filter(Boolean);
    if (actors.some(isMuted)) return false;
    if (cat === 'eliminations' && n.allEliminations) return true;
    if (!n.cats[cat]) return false;
    if (n.scope === 'everyone') return true;
    if (!actors.length) return cat === 'hazards' && n.scope === 'mine';   // arena-wide news (feast, night) only in the default scope
    const want = n.scope === 'followed' ? new Set(gameState.followed) : n.scope === 'bets' ? betSlots() : mineSlots();
    return actors.some(t => want.has(t.slotKey));
  }
  function consider(card) {
    if (!card || !Phases.running() && gameState.stage !== 'victory') return;
    if (!passes(card)) return;
    UI.notify(card.text, categoryOf(card.kind));
  }

  /* ---- the panel (Feed screen) ---- */
  const CAT_LABELS = { eliminations: 'Eliminations', duels: 'Duels', alliances: 'Alliances', hazards: 'Arena hazards', items: 'Items & supplies', sponsor: 'Sponsors & broadcast' };
  const SCOPES = [['mine', 'My tributes & bets'], ['everyone', 'Everyone'], ['followed', 'Only my followed tributes'], ['bets', 'Only tributes I have bets on']];
  function bind() {
    $('notify-cats').addEventListener('change', e => { const cb = e.target.closest('input[data-cat]'); if (!cb) return; settings().cats[cb.dataset.cat] = cb.checked; save(); });
    $('notify-scope').addEventListener('click', e => { const b = e.target.closest('[data-scope]'); if (!b) return; settings().scope = b.dataset.scope; save(); render(); Sound.click(); });
    $('notify-allelims').addEventListener('change', () => { settings().allEliminations = $('notify-allelims').checked; save(); });
    $('notify-ticker').addEventListener('change', () => { settings().ticker = $('notify-ticker').checked; save(); applyTicker(); });
    $('notify-tributes').addEventListener('change', e => { const cb = e.target.closest('input[data-mute]'); if (!cb) return; const m = settings().muted; if (cb.checked) m[cb.dataset.mute] = true; else delete m[cb.dataset.mute]; save(); });
    $('notify-unmute').addEventListener('click', () => { settings().muted = {}; save(); render(); Sound.click(); });
    $('notify-toggle').addEventListener('click', () => { $('notify-body').classList.toggle('hidden'); $('notify-toggle').textContent = $('notify-body').classList.contains('hidden') ? 'Show' : 'Hide'; Sound.click(); });
    applyTicker();
  }
  function applyTicker() { const p = $('broadcast-panel'); if (p) p.classList.toggle('hidden', !settings().ticker); }
  function render() {
    const n = settings();
    $('notify-cats').innerHTML = Object.entries(CAT_LABELS).map(([k, l]) => `<label class="toggle"><input type="checkbox" data-cat="${k}" ${n.cats[k] ? 'checked' : ''}> ${l}</label>`).join('');
    $('notify-scope').innerHTML = SCOPES.map(([k, l]) => `<button class="${n.scope === k ? 'active' : ''}" data-scope="${k}">${l}</button>`).join('');
    $('notify-allelims').checked = !!n.allEliminations; $('notify-ticker').checked = !!n.ticker;
    const mine = mineSlots();
    $('notify-tributes').innerHTML = [...gameState.tributes].sort((a, b) => a.district - b.district || a.gender.localeCompare(b.gender)).map(t => `<label class="mini tchip-mini ${t.status !== 'alive' ? 'out' : ''}"><input type="checkbox" data-mute="${t.slotKey}" ${n.muted[t.slotKey] ? 'checked' : ''}><span class="sq small" style="background:${NPC.colorOf(t.district)};color:#1d2330">${t.district}</span><span>${esc(t.name)}</span><small>${gameState.followed.includes(t.slotKey) ? '📷' : ''}${mine.has(t.slotKey) ? ' ♥' : ''}${n.muted[t.slotKey] ? ' muted' : ''}</small></label>`).join('');
    applyTicker();
  }

  return { settings, passes, consider, categoryOf, bind, render, applyTicker, isMuted };
})();
