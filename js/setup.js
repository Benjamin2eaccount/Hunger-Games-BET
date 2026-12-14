/* ============================================================
   setup.js — the preparation screen: arena choice, modifiers,
   the four tributes to follow, pre-game training, opening bets
   and the viewer's name. Persists through Cast.data.
   ============================================================ */
const Setup = (() => {
  const $ = id => document.getElementById(id);
  const esc = Util.escapeHtml;

  function init() {
    ['setup-start', 'setup-start-2'].forEach(id => $(id).addEventListener('click', () => { Sound.unlock(); Game.startGames(); }));
    $('setup-name').addEventListener('input', () => { Cast.data.playerName = $('setup-name').value.slice(0, 20); gameState.playerName = Cast.data.playerName; Cast.saveSoon(); UI.markDirty('profile'); });
    $('arena-pick').addEventListener('click', e => { const b = e.target.closest('[data-arena]'); if (!b) return; Cast.data.arena = b.dataset.arena; gameState.arena = b.dataset.arena; Cast.save(); renderArena(); Sound.click(); });
    $('mod-list').addEventListener('click', e => { const b = e.target.closest('[data-mod]'); if (!b) return; const k = b.dataset.mod; Cast.data.modifiers[k] = !Cast.data.modifiers[k]; gameState.modifiers = { ...Cast.data.modifiers }; Cast.save(); renderMods(); Sound.click(); });
    $('follow-pick').addEventListener('click', e => { const b = e.target.closest('[data-key]'); if (!b) return; toggleFollow(b.dataset.key); Sound.click(); });
    $('sbet-tribute').addEventListener('change', renderBetOdds);
    $('sbet-stake').addEventListener('input', renderBetOdds);
    $('sbet-place').addEventListener('click', () => {
      const key = $('sbet-tribute').value, slot = Cast.slotByKey(key);
      if (!slot) return;
      const o = Betting.odds('win', Betting.slotAsTribute(slot), Betting.setupPool());
      if (Betting.place('win', key, $('sbet-stake').value, o, `${slot.name} wins the Games`)) renderBets();
    });
  }

  function show() {
    document.body.classList.add('in-setup');
    $('screen-setup').classList.remove('hidden');
    $('setup-name').value = Cast.data.playerName || '';
    Cast.renderGrid(); renderArena(); renderMods(); renderFollow(); renderBets();
    Cast.idleTimer = 0;
  }
  function hide() { $('screen-setup').classList.add('hidden'); document.body.classList.remove('in-setup'); }
  function isOpen() { return !$('screen-setup').classList.contains('hidden'); }
  function applyToState() {
    gameState.arena = Cast.data.arena;
    gameState.modifiers = { ...Cast.data.modifiers };
    gameState.followed = Cast.data.followed.slice(0, CONFIG.MAX_FOLLOW);
    gameState.playerName = Cast.data.playerName || '';
    Cast.applySettings();
  }
  function onCastChanged() { renderFollow(); renderBets(); }

  /* ---- arena ---- */
  function renderArena() {
    $('arena-pick').innerHTML = Object.entries(CONFIG.ARENAS).map(([k, a]) => {
      const swatches = [...new Set(Object.values(a.biomes))].slice(0, 6).map(b => `<i style="background:${(CONFIG.BIOME_STYLES[b] || {}).base || '#999'}"></i>`).join('');
      return `<button class="arena-card ${Cast.data.arena === k ? 'active' : ''}" data-arena="${k}"><div class="a-name">${a.icon} ${esc(a.label)}</div><div class="swatches">${swatches}</div><div class="a-desc">${esc(a.desc)}</div><div class="a-sig">SIGNATURE: ${esc(a.signature.label.toUpperCase())}</div></button>`;
    }).join('');
  }
  /* ---- modifiers ---- */
  function renderMods() {
    $('mod-list').innerHTML = Object.entries(CONFIG.MODIFIERS).map(([k, m]) => `<div class="mod ${Cast.data.modifiers[k] ? 'on' : ''}" data-mod="${k}" role="checkbox" aria-checked="${!!Cast.data.modifiers[k]}"><div class="m-box">${Cast.data.modifiers[k] ? '✓' : ''}</div><div><div class="m-name">${esc(m.label)}</div><div class="m-desc">${esc(m.desc)}</div></div></div>`).join('');
  }
  /* ---- follow ---- */
  function toggleFollow(key) {
    const f = Cast.data.followed, i = f.indexOf(key);
    if (i >= 0) f.splice(i, 1);
    else if (f.length >= CONFIG.MAX_FOLLOW) { UI.toast(`You can follow ${CONFIG.MAX_FOLLOW} tributes at most`, 'bad'); return; }
    else f.push(key);
    gameState.followed = f.slice(); Cast.save();
    renderFollow();
  }
  function renderFollow() {
    const f = Cast.data.followed;
    $('follow-count').textContent = f.length + ' / ' + CONFIG.MAX_FOLLOW;
    $('follow-pick').innerHTML = Cast.data.slots.map(s => { const key = Cast.slotKey(s), on = f.includes(key); return `<button class="tchip ${on ? 'current' : ''}" data-key="${key}"><span class="sq">${s.district}</span><div><div class="t-name">${esc(s.name)}</div><div class="t-sub">District ${s.district} · ${CONFIG.STATS.map(k => CONFIG.STAT_LABELS[k] + ' ' + s.stats[k]).join(' · ')}</div></div><span class="t-right">${on ? '📷' : '＋'}</span></button>`; }).join('');
  }
  /* ---- opening bets ---- */
  function renderBets() {
    const sel = $('sbet-tribute'), prev = sel.value;
    sel.innerHTML = Cast.data.slots.map(s => `<option value="${Cast.slotKey(s)}">D${s.district} · ${esc(s.name)}</option>`).join('');
    if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
    renderBetOdds();
    const bets = gameState.bets;
    $('sbet-list').innerHTML = bets.length ? bets.map(b => `<li class="bet"><div><div class="b-label">${esc(b.label)}</div><div class="b-sub">×${b.odds} · pays ${Math.round(b.stake * b.odds)}</div></div><div class="b-amt">${b.stake} ◆</div></li>`).join('') : '<li class="empty">No bets yet. Opening odds move as you train tributes.</li>';
    document.querySelectorAll('.wallet-inline').forEach(el => { el.textContent = gameState.wallet.toLocaleString('en-US'); });
  }
  function renderBetOdds() {
    const slot = Cast.slotByKey($('sbet-tribute').value);
    if (!slot) return;
    const o = Betting.odds('win', Betting.slotAsTribute(slot), Betting.setupPool()), stake = Number($('sbet-stake').value) || 0;
    $('sbet-odds').textContent = '×' + o;
    $('sbet-pays').textContent = stake ? Math.round(stake * o) + ' ◆' : '—';
  }

  return { init, show, hide, isOpen, applyToState, onCastChanged, renderBets };
})();
