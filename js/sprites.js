/* ============================================================
   sprites.js — procedural cartoon characters for the map and
   the camera windows. Everything is drawn with canvas primitives:
   head + hair + face from the avatar generator, a district-
   coloured body, a 2-frame walk cycle, idle bob, facing, resting
   zzz, fighting lunge, hurt flash, victory celebration, and a
   weapon in hand. No image files.
   ============================================================ */
const Sprite = {
  /* character height in px for the current zoom */
  size(zoom) { return Util.clamp(24 * Math.sqrt(zoom), 22, 52); },

  /* anim: 'walk' | 'idle' | 'rest' | 'fight' | 'celebrate' | 'tangled' */
  draw(ctx, t, sx, sy, h, nowS, o) {
    o = o || {};
    const f = Avatar.features(t);
    const skin = Avatar.SKIN[f.skin % Avatar.SKIN.length], hair = Avatar.HAIR[f.hair % Avatar.HAIR.length];
    const u = h / 24;                                   // 1 unit = 1 px at the base size
    const body = o.bodyColor || NPC.colorOf(t.district);
    const anim = o.anim || 'idle', facing = o.facing || 1;
    const walkFrame = Math.floor(nowS * 7) % 2;
    let bob = 0, lunge = 0, jump = 0;
    if (anim === 'idle') bob = Math.sin(nowS * 2.2 + (t.bob || 0)) * 0.6 * u;
    if (anim === 'walk') bob = walkFrame ? -1 * u : 0;
    if (anim === 'fight') lunge = Math.max(0, Math.sin(nowS * 9 + (t.bob || 0))) * 4 * u;
    if (anim === 'celebrate') jump = Math.abs(Math.sin(nowS * 6)) * 6 * u;
    ctx.save();
    ctx.translate(Math.round(sx), Math.round(sy));
    // shadow on the ground
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(0, 0, 7 * u, 2.5 * u, 0, 0, TAU); ctx.fill();
    ctx.translate(lunge * facing, -jump + bob);
    if (facing < 0) ctx.scale(-1, 1);
    const resting = anim === 'rest';
    if (resting) { ctx.rotate(-Math.PI / 2 * 0.9); ctx.translate(-4 * u, 4 * u); }
    // legs (2-frame walk)
    const legA = anim === 'walk' ? (walkFrame ? 2 : -2) * u : 0;
    ctx.fillStyle = '#1d2330';
    ctx.fillRect(-4.5 * u, -7 * u, 3.5 * u, 7 * u + legA * 0.5);
    ctx.fillRect(1 * u, -7 * u, 3.5 * u, 7 * u - legA * 0.5);
    // body: district colour, outfit variant, district number on the shirt, tiny F/M marker on the shoulder
    const ink = NPC.inkOn(t.district), variant = (f.outfit || 0) % CONFIG.OUTFIT_VARIANTS;
    ctx.fillStyle = '#1d2330'; ctx.fillRect(-6.5 * u, -16.5 * u, 13 * u, 10.5 * u);
    ctx.fillStyle = body; ctx.fillRect(-5.5 * u, -15.5 * u, 11 * u, 8.5 * u);
    if (variant === 1) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(-5.5 * u, -11.5 * u, 11 * u, 1.6 * u); }
    else if (variant === 2) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-5.5 * u, -15.5 * u, 11 * u, 1.8 * u); }
    if (h >= 20) {
      ctx.save(); if (facing < 0) ctx.scale(-1, 1);
      ctx.fillStyle = ink; ctx.font = 'bold ' + Math.max(7, Math.round(6.2 * u)) + 'px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(t.district), 0, -10.6 * u);
      ctx.restore();
      ctx.fillStyle = '#1d2330'; ctx.fillRect(2.2 * u, -15.5 * u, 3.3 * u, 3.3 * u);
      ctx.fillStyle = t.gender === 'F' ? '#f3edd8' : '#e6b03e'; ctx.fillRect(2.7 * u, -15 * u, 2.3 * u, 2.3 * u);
    }
    // alliance scarf
    if (o.allianceColor) { ctx.fillStyle = o.allianceColor; ctx.fillRect(-5.5 * u, -7.6 * u, 11 * u, 1.4 * u); }
    // arms
    ctx.fillStyle = skin;
    const armUp = anim === 'celebrate' ? -8 * u : anim === 'fight' ? -3 * u : 0;
    ctx.fillRect(-8.5 * u, -15 * u + armUp, 3 * u, 6 * u);
    ctx.fillRect(5.5 * u, -15 * u + (anim === 'celebrate' ? armUp : 0), 3 * u, 6 * u);
    // weapon in the right hand
    if (o.weapon) Sprite.weapon(ctx, o.weapon, u, anim === 'fight');
    if (o.shield) { ctx.fillStyle = '#8e94a8'; ctx.fillRect(-11 * u, -15 * u, 4 * u, 7 * u); ctx.fillStyle = '#1d2330'; ctx.fillRect(-10 * u, -13 * u, 2 * u, 3 * u); }
    // head
    ctx.fillStyle = '#1d2330'; ctx.beginPath(); ctx.arc(0, -23 * u, 8 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, -23 * u, 7 * u, 0, TAU); ctx.fill();
    // hair
    ctx.fillStyle = hair;
    const hy = -23 * u, r = 7 * u;
    if (f.hairStyle === 0) { ctx.beginPath(); ctx.arc(0, hy - 0.5 * u, r, Math.PI, 0); ctx.closePath(); ctx.fill(); }
    else if (f.hairStyle === 1) { for (let i = 0; i < 4; i++) { const a = Math.PI + (i + 0.5) / 4 * Math.PI; ctx.beginPath(); ctx.moveTo(Math.cos(a - 0.3) * r, hy + Math.sin(a - 0.3) * r); ctx.lineTo(Math.cos(a) * r * 1.5, hy + Math.sin(a) * r * 1.5); ctx.lineTo(Math.cos(a + 0.3) * r, hy + Math.sin(a + 0.3) * r); ctx.closePath(); ctx.fill(); } ctx.beginPath(); ctx.arc(0, hy - 0.5 * u, r, Math.PI, 0); ctx.closePath(); ctx.fill(); }
    else if (f.hairStyle === 2) { ctx.beginPath(); ctx.arc(0, hy - 0.5 * u, r, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.fillRect(-r, hy - 1 * u, 2.5 * u, 8 * u); ctx.fillRect(r - 2.5 * u, hy - 1 * u, 2.5 * u, 8 * u); }
    else if (f.hairStyle === 3) { ctx.beginPath(); ctx.arc(0, hy - 0.5 * u, r, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(0, hy - r - 1.5 * u, 2.5 * u, 0, TAU); ctx.fill(); }
    else if (f.hairStyle === 4) { ctx.beginPath(); ctx.arc(0, hy - 0.5 * u, r, Math.PI, Math.PI * 1.7); ctx.closePath(); ctx.fill(); }
    // eyes + mouth (tiny)
    ctx.fillStyle = '#1d2330';
    if (resting || anim === 'rest') { ctx.fillRect(1 * u, hy - 1 * u, 3 * u, 1 * u); }
    else { ctx.fillRect(1.5 * u, hy - 1.5 * u, 2 * u, 2 * u); ctx.fillRect(4.5 * u, hy - 1.5 * u, 1.5 * u, 2 * u); }
    if (anim === 'celebrate') { ctx.fillRect(1 * u, hy + 2 * u, 4 * u, 1.5 * u); }
    else if (anim === 'fight' || anim === 'tangled') { ctx.fillRect(1.5 * u, hy + 2.5 * u, 3 * u, 1 * u); }
    // hurt flash
    if (o.hurt) { ctx.fillStyle = 'rgba(192,57,43,0.55)'; ctx.fillRect(-9 * u, -31 * u, 18 * u, 31 * u); }
    ctx.restore();
  },

  weapon(ctx, kind, u, swinging) {
    ctx.save();
    ctx.translate(7 * u, -12 * u);
    if (swinging) ctx.rotate(Math.sin(performance.now() / 70) * 0.6);
    ctx.strokeStyle = '#1d2330'; ctx.lineWidth = Math.max(1.5, 1.6 * u); ctx.lineCap = 'round';
    switch (kind) {
      case 'bow': ctx.strokeStyle = '#8a5a0e'; ctx.beginPath(); ctx.arc(0, -3 * u, 6 * u, Math.PI * 0.6, Math.PI * 1.4, true); ctx.stroke(); ctx.strokeStyle = '#f3edd8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-1 * u, -8.5 * u); ctx.lineTo(-1 * u, 2.5 * u); ctx.stroke(); break;
      case 'spear': ctx.strokeStyle = '#8a5a0e'; ctx.beginPath(); ctx.moveTo(0, 6 * u); ctx.lineTo(0, -12 * u); ctx.stroke(); ctx.fillStyle = '#b9b9c2'; ctx.beginPath(); ctx.moveTo(-2 * u, -12 * u); ctx.lineTo(0, -16 * u); ctx.lineTo(2 * u, -12 * u); ctx.closePath(); ctx.fill(); break;
      case 'trident': ctx.strokeStyle = '#8a5a0e'; ctx.beginPath(); ctx.moveTo(0, 6 * u); ctx.lineTo(0, -11 * u); ctx.stroke(); ctx.strokeStyle = '#b9b9c2'; ctx.beginPath(); for (let i = -1; i <= 1; i++) { ctx.moveTo(i * 2.5 * u, -10 * u); ctx.lineTo(i * 2.5 * u, -15 * u); } ctx.moveTo(-2.5 * u, -10 * u); ctx.lineTo(2.5 * u, -10 * u); ctx.stroke(); break;
      case 'sword': ctx.strokeStyle = '#b9b9c2'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -12 * u); ctx.stroke(); ctx.strokeStyle = '#8a5a0e'; ctx.beginPath(); ctx.moveTo(-3 * u, 0); ctx.lineTo(3 * u, 0); ctx.stroke(); break;
      case 'axe': ctx.strokeStyle = '#8a5a0e'; ctx.beginPath(); ctx.moveTo(0, 4 * u); ctx.lineTo(0, -10 * u); ctx.stroke(); ctx.fillStyle = '#b9b9c2'; ctx.fillRect(0, -11 * u, 5 * u, 5 * u); break;
      case 'knife': case 'knives': ctx.strokeStyle = '#b9b9c2'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -6 * u); ctx.stroke(); break;
      case 'slingshot': ctx.strokeStyle = '#8a5a0e'; ctx.beginPath(); ctx.moveTo(0, 2 * u); ctx.lineTo(0, -4 * u); ctx.moveTo(-3 * u, -8 * u); ctx.lineTo(0, -4 * u); ctx.lineTo(3 * u, -8 * u); ctx.stroke(); break;
      case 'net': ctx.strokeStyle = '#d9c7a0'; ctx.lineWidth = 1; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(i * 2 * u, -2 * u); ctx.lineTo(i * 2 * u, 4 * u); ctx.moveTo(0, i * 2 * u - 2 * u); ctx.lineTo(4 * u, i * 2 * u - 2 * u); ctx.stroke(); } break;
      case 'trapkit': ctx.fillStyle = '#6b4a2b'; ctx.fillRect(-2 * u, -2 * u, 5 * u, 4 * u); break;
      default: break;
    }
    ctx.restore();
  },

  /* floating zzz for resting tributes */
  zzz(ctx, sx, sy, u, nowS) {
    ctx.save(); ctx.fillStyle = '#f3edd8'; ctx.strokeStyle = '#1d2330'; ctx.lineWidth = 2; ctx.font = 'bold ' + Math.round(9 * u) + 'px "JetBrains Mono", monospace'; ctx.textAlign = 'center';
    for (let i = 0; i < 2; i++) { const p = (nowS * 0.8 + i * 0.5) % 1; ctx.globalAlpha = 1 - p; ctx.strokeText('z', sx + 8 * u + p * 8 * u, sy - 28 * u - p * 14 * u); ctx.fillText('z', sx + 8 * u + p * 8 * u, sy - 28 * u - p * 14 * u); }
    ctx.restore();
  },

  /* grey star marker for eliminated tributes */
  star(ctx, sx, sy, s, district) {
    ctx.save(); ctx.translate(Math.round(sx), Math.round(sy));
    for (const [rad, col] of [[1.15, '#1d2330'], [0.95, '#8e94a8']]) {
      ctx.fillStyle = col; ctx.beginPath();
      for (let i = 0; i < 10; i++) { const rr = i % 2 ? s * rad * 0.42 : s * rad, a = -Math.PI / 2 + i / 10 * TAU; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#1d2330'; ctx.font = 'bold ' + Math.round(s * 0.75) + 'px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(district), 0, 1);
    ctx.restore();
  },
};
