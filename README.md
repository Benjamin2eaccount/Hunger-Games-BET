# Capitol Viewer Console

A single-page browser app for a school hackathon. The Games run by themselves (AI tributes);
**you** are a Capitol viewer who gambles fake "Capitol coins" on what happens. Vanilla HTML / CSS /
JavaScript, no build step. An optional tiny Node relay lets friends on the same wifi gamble along.
No film assets: own names, procedural characters and maps, synthesized sound, bundled OFL fonts.

## Run it

Single player (no install needed): open `index.html`, or serve the folder with any static server.

Multiplayer / expo laptop:

```
npm install
npm start
```

Then open http://localhost:8000 on the laptop (this browser becomes the **host** and runs the
simulation). Settings → "Invite gamblers" shows a QR code with the laptop's LAN address and a room
code; phones on the same wifi scan it, enter a name and get the same arena read-only with their
**own** 1,000 coins, bets and cameras. A shared leaderboard shows on every screen. If the relay is
unavailable the app silently runs single-player.

Press **K** for kiosk mode. The setup screen auto-starts after 90 s idle; victory auto-restarts after 30 s.

## What you can do

* **Setup** – cast (names, hair/face/colour, STR/STL/SRV/CHM), five arenas with signature hazards,
  modifiers, 1–9 tributes to follow, opening bets, your name. Saved in localStorage.
* **Arena** – pixel map with layered decorations, river, paths and water shimmer; characters walk to
  destinations, idle, rest, duel and celebrate. Stat tiles, the Head Gamemaker's event queue,
  the three hottest bets, broadcast viewer count, your followed tributes.
* **Cameras** – any number of live viewports (1 = full, 2 side by side, 3–4 = 2×2, 5–6 = 3×2, 7–9 = 3×3),
  auto-zoom on duels, SIGNAL LOST on elimination.
* **Duels** – 3–5 rounds with dodge, block, miss, hit, crit, flee and ally jump-ins; ten weapon types
  with range, damage, accuracy and a cartoon attack; terrain matters. Eliminations are never guaranteed.
* **Replays** – the last 60 s of the world is buffered; eliminations, betrayals, lightning hits and feasts
  become 8-second clips with scrub and slow-motion, plus an instant replay in the arena corner.
* **Betting** – Wins the Games, Top 3, Survives the day, Next elimination, Next elimination with weapon X,
  Alliance holds until night, First to reach the feast, District rivalry, Hazard survivor, live duel props
  (5-second window, boosted odds), 2–3 leg parlays, All-in, a daily stipend so nobody goes bust, a live odds
  board and a profit graph.

## Files

| File | What it does |
|------|--------------|
| `server.js` · `package.json` | Static server + WebSocket relay (`ws`), LAN IP injected into `/config.json` |
| `index.html` · `style.css` | Shell, screens, setup, modals; monospace pixel-flavoured look |
| `js/config.js` | **Every tunable number**: arenas, biomes, weapons, duel rules, bets, director, replay, movement |
| `js/state.js` · `js/main.js` | The single `gameState`, game loop, phases flow, synthesized sound |
| `js/map.js` | Geometry, camera (+ extra viewports), procedural texture layers, renderer, effects, input |
| `js/cast.js` · `js/sprites.js` | Avatar generator + cast data; procedural character sprites and animations |
| `js/npc.js` | Tributes: needs, destination movement with steering, duels, elimination, drawing |
| `js/events.js` · `js/traps.js` · `js/gifts.js` · `js/alliances.js` · `js/phases.js` | Hazards, traps, sponsor parachutes, alliances, phases |
| `js/director.js` | AI Head Gamemaker: event queue, feasts, finale, viewers |
| `js/betting.js` | Wallet, odds, bet types, parlays, resolution hooks, leaderboard |
| `js/room.js` · `js/share.js` | Multiplayer host/guest client; snapshots and the same-browser spectator view |
| `js/replay.js` · `js/cameras.js` · `js/feed.js` · `js/recap.js` | Clips, camera windows, live feed cards, victory recap + share PNG |
| `js/qr.js` · `js/ui.js` · `js/setup.js` | Inline QR encoder, screens and widgets, setup screen |
| `fonts/` | JetBrains Mono (UI) and Silkscreen (titles), SIL Open Font License |

Asset URLs carry a `?v=N` cache tag in `index.html`; bump it after editing JS or CSS.
