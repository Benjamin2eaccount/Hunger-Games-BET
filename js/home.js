/* ============================================================
   home.js — the index page: logo + HOST GAME · JOIN GAME ·
   SETTINGS. Join panel (room code + name), settings panel
   (name, sound, font size, local leaderboard reset).
   ============================================================ */
const Home = (() => {
  const $ = id => document.getElementById(id);
  let panel = null;

  function init() {
    $('home-host').addEventListener('click', () => { Sound.unlock(); Sound.click(); saveName($('home-name').value || Cast.data.playerName); Room.host(gameState.playerName || 'Host'); });
    $('home-join').addEventListener('click', () => { Sound.unlock(); Sound.click(); showJoin(Room.wanted()); });
    $('home-settings').addEventListener('click', () => { Sound.click(); showPanel('settings'); });
    $('join-back').addEventListener('click', () => { Sound.click(); showPanel(null); });
    $('settings-back').addEventListener('click', () => { Sound.click(); saveName($('home-name').value); showPanel(null); });
    $('join-go').addEventListener('click', () => { Sound.unlock(); tryJoin(); });
    $('join-code').addEventListener('input', () => { $('join-code').value = $('join-code').value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); });
    ['join-code', 'join-name'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') tryJoin(); }));
    $('home-name').addEventListener('input', () => saveName($('home-name').value));
    $('home-sound').addEventListener('change', () => { gameState.sound = Cast.data.sound = $('home-sound').checked; Cast.save(); Sound.unlock(); Sound.click(); });
    $('home-font').addEventListener('click', e => { const b = e.target.closest('[data-font]'); if (!b) return; Cast.data.fontSize = b.dataset.font; Cast.save(); applyFont(); renderSettings(); Sound.click(); });
    $('home-clearboard').addEventListener('click', () => { Betting.clearBoard(); UI.toast('Local leaderboard cleared', 'info'); Sound.click(); });
    applyFont();
  }
  function saveName(v) { const n = String(v || '').trim().slice(0, CONFIG.LOBBY.nameMax); gameState.playerName = n; Cast.data.playerName = n; Cast.saveSoon(); }
  function tryJoin() {
    const code = $('join-code').value.trim().toUpperCase(), name = $('join-name').value.trim().slice(0, CONFIG.LOBBY.nameMax);
    if (code.length !== 4) { joinError('Type the 4-letter room code'); return; }
    if (!name) { joinError('Type your name'); return; }
    saveName(name);
    $('join-error').classList.add('hidden'); $('join-go').disabled = true; setTimeout(() => { $('join-go').disabled = false; }, 1500);
    Room.join(code, name);
  }
  function joinError(msg) { showPanel('join'); const e = $('join-error'); e.textContent = msg; e.classList.remove('hidden'); $('join-go').disabled = false; }
  function isJoinOpen() { return panel === 'join' && !$('screen-home').classList.contains('hidden'); }

  function show() {
    $('screen-home').classList.remove('hidden'); document.body.classList.add('in-home');
    renderSettings(); renderRelay();
    if (!panel) showPanel(null);
  }
  function hide() { $('screen-home').classList.add('hidden'); document.body.classList.remove('in-home'); }
  function showJoin(code) { showPanel('join'); if (code) $('join-code').value = code; $('join-name').value = Cast.data.playerName || ''; setTimeout(() => $(code ? 'join-name' : 'join-code').focus(), 30); }
  function showPanel(which) {
    panel = which;
    $('home-buttons').classList.toggle('hidden', !!which);
    $('home-join-panel').classList.toggle('hidden', which !== 'join');
    $('home-settings-panel').classList.toggle('hidden', which !== 'settings');
    if (which !== 'join') $('join-error').classList.add('hidden');
  }
  function renderSettings() {
    if (document.activeElement !== $('home-name')) $('home-name').value = Cast.data.playerName || '';
    $('home-sound').checked = Cast.data.sound !== false;
    $('home-font').querySelectorAll('[data-font]').forEach(b => b.classList.toggle('active', b.dataset.font === Cast.data.fontSize));
  }
  function renderRelay() { $('home-relay').textContent = Room.hasRelay() ? 'Relay online — host a room and friends on the same wifi can join.' : 'No relay server: HOST GAME runs single player. Start with "npm start" to play together.'; }
  function applyFont() { const px = CONFIG.FONT_SIZES[Cast.data.fontSize] || 16; document.documentElement.style.setProperty('--fs', px + 'px'); document.body.classList.toggle('font-large', Cast.data.fontSize === 'large'); document.body.classList.toggle('font-small', Cast.data.fontSize === 'small'); }

  return { init, show, hide, showJoin, joinError, isJoinOpen, renderRelay, applyFont };
})();
