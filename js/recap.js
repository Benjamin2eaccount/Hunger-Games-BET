/* ============================================================
   recap.js — victory screen content, confetti, leaderboard and
   the shareable 1080×1080 PNG (canvas.toDataURL, no backend).
   ============================================================ */
const Recap = (() => {
  const $ = id => document.getElementById(id);
  const esc = Util.escapeHtml;
  let winnerRef = null;

  function placements() {
    return [...gameState.tributes].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'alive' ? -1 : 1;
      if (a.status === 'alive') return a.health - b.health;
      return (b.eliminatedAt.elapsed || 0) - (a.eliminatedAt.elapsed || 0);
    });
  }
  function summary() {
    const kills = gameState.tributes.filter(t => t.eliminations > 0).sort((a, b) => b.eliminations - a.eliminations);
    const sponsored = [...gameState.tributes].sort((a, b) => (b.giftsReceived || 0) - (a.giftsReceived || 0))[0];
    const place = placements();
    return { placements: place, kills, topKiller: kills[0] || null, survivor: place[1] || null, sponsored: sponsored && sponsored.giftsReceived ? sponsored : null, alliance: Alliances.longest(), stats: gameState.stats, bets: Betting.summary() };
  }

  /* ---- victory modal ---- */
  function show(winner) {
    winnerRef = winner;
    const s = summary();
    const av = $('victory-avatar'), ctx = av.getContext('2d');
    ctx.clearRect(0, 0, av.width, av.height);
    if (winner) Avatar.draw(ctx, 70, 70, 50, winner, NPC.colorOf(winner.district));
    $('victory-name').textContent = winner ? winner.name : 'No victor';
    $('victory-sub').textContent = winner ? `District ${winner.district} · last tribute standing after ${gameState.time.day} day${gameState.time.day > 1 ? 's' : ''}` : 'The arena has fallen silent';
    $('v-elims').textContent = s.topKiller ? `${s.topKiller.name} · ${s.topKiller.eliminations}` : 'The arena did it all';
    $('v-survivor').textContent = s.survivor ? `${s.survivor.name} · 2nd place` : '—';
    $('v-alliance').textContent = s.alliance ? `The ${s.alliance.name} · ${Events.fmt(s.alliance.dur)}` : 'Everyone went solo';
    $('v-sponsored').textContent = s.sponsored ? `${s.sponsored.name} · ${s.sponsored.giftsReceived} parachute${s.sponsored.giftsReceived > 1 ? 's' : ''}` : 'No parachutes';
    const b = s.bets;
    $('v-bets').innerHTML = `<div class="big-net ${b.net >= 0 ? 'pos' : 'neg'}">${b.net >= 0 ? '+' : ''}${b.net} ◆</div><div>${b.won} won · ${b.lost} lost · final balance ${b.balance} ◆</div><div>${b.best ? 'Best bet: ' + esc(b.best.label) + ' paid ' + b.best.payout + ' ◆' : 'No winning bets this time'}</div><div class="eyebrow mt">YOUR RANK: #${Betting.myRank()}</div>`;
    const rs = Room.status();
    if (rs.relay && rs.role !== 'solo' && rs.board && rs.board.length) { const me = (gameState.playerName || '').trim().toLowerCase(); $('v-board').innerHTML = rs.board.slice(0, 10).map(e => `<li class="${e.name.toLowerCase() === me ? 'me' : ''}"><span>${esc(e.name)}</span><span class="b-net">${e.net >= 0 ? '+' : ''}${e.net} ◆</span></li>`).join(''); }
    else renderBoard($('v-board'));
    $('modal-victory').classList.remove('hidden');
    startConfetti();
  }
  function renderBoard(ol) {
    const list = Betting.board(), me = (gameState.playerName || '').trim().toLowerCase();
    ol.innerHTML = list.length ? list.map(e => `<li class="${me && e.name.toLowerCase() === me ? 'me' : ''}"><span>${esc(e.name)}</span><span class="b-net">${e.net >= 0 ? '+' : ''}${e.net} ◆</span></li>`).join('') : '<li class="empty">No results yet — be the first.</li>';
  }
  function hide() { $('modal-victory').classList.add('hidden'); gameState.confetti = []; }

  /* ---- confetti (screen-space particles drawn on the arena canvas) ---- */
  function startConfetti() { gameState.confetti = []; for (let i = 0; i < 140; i++) gameState.confetti.push(newPiece(true)); }
  function newPiece(anywhere) {
    return { x: Math.random() * Camera.w, y: anywhere ? Math.random() * Camera.h : -10, vx: Util.rand(-20, 20), vy: Util.rand(40, 110), rot: Math.random() * TAU, vr: Util.rand(-4, 4), w: Util.rand(5, 9), h: Util.rand(8, 14), color: Util.pick(['#e6b03e', '#c0392b', '#3f8f4f', '#3b6ea5', '#f3edd8', '#8e44ad']) };
  }
  function updateConfetti(real) {
    const list = gameState.confetti;
    if (!list.length) return;
    for (let i = 0; i < list.length; i++) { const p = list[i]; p.x += (p.vx + Math.sin(p.rot * 2) * 30) * real; p.y += p.vy * real; p.rot += p.vr * real; if (p.y > Camera.h + 10) list[i] = newPiece(false); }
  }
  function drawConfetti(ctx) { for (const p of gameState.confetti) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); } }

  /* ---- share image ---- */
  function buildImage() {
    const S = 1080, c = document.createElement('canvas'); c.width = c.height = S;
    const ctx = c.getContext('2d'), s = summary(), w = winnerRef, b = s.bets;
    ctx.fillStyle = '#1d2330'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#f3edd8'; ctx.fillRect(40, 40, S - 80, S - 80);
    ctx.fillStyle = '#1d2330'; ctx.fillRect(40, 40, S - 80, 8); ctx.fillRect(40, S - 48, S - 80, 8); ctx.fillRect(40, 40, 8, S - 80); ctx.fillRect(S - 48, 40, 8, S - 80);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4a5163'; ctx.font = '18px Silkscreen, monospace'; ctx.fillText(CONFIG.GAMES_TITLE.toUpperCase() + ' · CAPITOL VIEWER RECAP', S / 2, 90);
    ctx.fillStyle = '#1d2330'; ctx.font = 'bold 44px Silkscreen, monospace'; ctx.fillText(w ? 'WE HAVE A VICTOR' : 'NO VICTOR', S / 2, 150);
    if (w) Avatar.draw(ctx, S / 2, 310, 110, w, NPC.colorOf(w.district));
    ctx.fillStyle = '#1d2330'; ctx.font = 'bold 48px "JetBrains Mono", monospace'; ctx.fillText(w ? w.name : 'The arena fell silent', S / 2, 470);
    ctx.fillStyle = '#4a5163'; ctx.font = '26px "JetBrains Mono", monospace'; ctx.fillText(w ? `District ${w.district} · ${gameState.time.day} day${gameState.time.day > 1 ? 's' : ''} · ${arenaDef().label} arena` : '', S / 2, 512);
    const tile = (x, y, label, text) => { ctx.fillStyle = '#1d2330'; ctx.fillRect(x + 6, y + 6, 440, 110); ctx.fillStyle = '#fbf7ea'; ctx.fillRect(x, y, 440, 110); ctx.strokeStyle = '#1d2330'; ctx.lineWidth = 4; ctx.strokeRect(x, y, 440, 110); ctx.textAlign = 'left'; ctx.fillStyle = '#4a5163'; ctx.font = '14px Silkscreen, monospace'; ctx.fillText(label, x + 18, y + 30); ctx.fillStyle = '#1d2330'; ctx.font = 'bold 26px "JetBrains Mono", monospace'; ctx.fillText(text, x + 18, y + 72); };
    tile(80, 570, 'MOST ELIMINATIONS', s.topKiller ? `${s.topKiller.name} · ${s.topKiller.eliminations}` : 'The arena did it all');
    tile(560, 570, 'LONGEST SURVIVOR', s.survivor ? `${s.survivor.name} · 2nd` : '—');
    tile(80, 710, 'BEST ALLIANCE', s.alliance ? `${s.alliance.name} · ${Events.fmt(s.alliance.dur)}` : 'Everyone went solo');
    tile(560, 710, 'MOST SPONSORED', s.sponsored ? `${s.sponsored.name} · ${s.sponsored.giftsReceived} parachutes` : 'No parachutes');
    ctx.fillStyle = '#e6b03e'; ctx.fillRect(80, 850, 920, 120); ctx.strokeStyle = '#1d2330'; ctx.lineWidth = 4; ctx.strokeRect(80, 850, 920, 120);
    ctx.textAlign = 'left'; ctx.fillStyle = '#1d2330'; ctx.font = '14px Silkscreen, monospace'; ctx.fillText('VIEWER ' + ((gameState.playerName || 'ANONYMOUS').toUpperCase()), 100, 880);
    ctx.font = 'bold 40px Silkscreen, monospace'; ctx.fillText(`${b.net >= 0 ? '+' : ''}${b.net} COINS`, 100, 930);
    ctx.font = '20px "JetBrains Mono", monospace'; ctx.textAlign = 'right'; ctx.fillText(`${b.won} bets won · ${b.lost} lost · rank #${Betting.myRank()}`, 980, 930);
    ctx.textAlign = 'center'; ctx.fillStyle = '#4a5163'; ctx.font = '16px "JetBrains Mono", monospace'; ctx.fillText(`${gameState.cannons} cannons · ${s.stats.eventsTriggered} arena events · ${s.stats.giftsApproved} parachutes sent by you`, S / 2, 1010);
    return c.toDataURL('image/png');
  }
  function download() {
    try {
      const url = buildImage(), a = document.createElement('a');
      a.href = url; a.download = `games-recap-day${gameState.time.day}.png`; document.body.appendChild(a); a.click(); a.remove();
      UI.toast('Recap image saved (1080×1080 PNG)', 'good');
    } catch (e) { UI.toast('Could not build the image: ' + e.message, 'bad'); }
  }

  return { show, hide, summary, placements, startConfetti, updateConfetti, drawConfetti, buildImage, download, renderBoard };
})();
