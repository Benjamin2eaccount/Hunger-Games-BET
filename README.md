# Capitol Viewer Console

A single-page browser app for a school hackathon. The Games run by themselves (AI tributes);
**you** are a Capitol viewer who gambles fake "Capitol coins" on what happens, sponsors your own
favourite tribute and runs your own cameras. Vanilla HTML / CSS / JavaScript, no build step. A tiny
Node relay lets friends on the same wifi play along in a lobby. No film assets: own names, procedural
characters and maps, synthesized sound, bundled OFL fonts.

## Run it

```
npm install
npm start
```

Open http://localhost:8000 on the laptop. The start page has three buttons:

* **HOST GAME** – creates a room (4-letter code + QR) and opens the **lobby**. The host is the Game
  Master: picks the arena and modifiers (or paints an arena), locks the room, allows solo play, turns
  betting / gifts on or off, kicks players, restricts a player (no betting, no gifts, no camera changes,
  muted in the feed) and reassigns favourites. "Start the Games" needs at least one other player unless
  solo play is allowed.
* **JOIN GAME** – type the room code (or scan the host's QR, which pre-fills it) and your name. Joining
  only works while the lobby is open; once the Games start the room locks ("Games in progress, invite
  only"). A player who drops out can rejoin with the same name (reload the tab, or type the same name
  again) and gets their coins and bets back.
* **SETTINGS** – your name, sound, font size and a reset of the local leaderboard.

In the lobby **every player picks one favourite tribute** (first come, first served) and customises its
name, look (hair, face, tone, dye, outfit variant) and stats. Every tribute, picked or random, has the
same stat budget. Everyone sees the lobby update live.

If the relay is not running (the page is served by any other static server) HOST GAME still works
single player with random tributes.

Press **K** for kiosk mode. Solo lobbies auto-start after 90 s idle; in solo / kiosk the victory screen
auto-restarts after 30 s.

## What you can do during the Games

* **Arena** – pixel map with layered decorations, river, paths and water shimmer; characters walk to
  destinations, idle, rest, duel and celebrate. Crowds spread out on a ring with one shared name tag
  ("Lucan + 2"), followed tributes draw on top with a gold outline. Stat tiles, the Head Gamemaker's
  event queue, the three hottest bets, the sponsor panel for your favourite, the optional broadcast
  ticker and your followed tributes.
* **Sponsor gifts** – spend coins on medicine, bread, water, a knife, burn cream or rope for your OWN
  favourite only. A silver parachute drops on everyone's screen. Prices in `config.js`.
* **Cameras** – any number of live viewports (1 = full, 2 side by side, 3–4 = 2×2, 5–6 = 3×2, 7–9 = 3×3),
  auto-zoom on duels, SIGNAL LOST on elimination. Camera borders use the district colour.
* **Duels** – 3–5 rounds with dodge, block, miss, hit, crit, flee and ally jump-ins; ten weapon types with
  range, damage, accuracy and a cartoon attack; terrain and cover matter. Eliminations are never guaranteed.
* **Replays** – the last 60 s of the world is buffered; eliminations, betrayals, lightning hits and feasts
  become 8-second clips with scrub and slow-motion, plus an instant replay in the arena corner.
* **Betting** – Wins the Games, Top 3, Survives the day, Next elimination, Next elimination with weapon X,
  Alliance holds until night, First to reach the feast, District rivalry, Hazard survivor, live duel props
  (5-second window, boosted odds), 2–3 leg parlays, All-in, a daily stipend so nobody goes bust, a live odds
  board, a profit graph and a shared leaderboard with a "favourite still alive" badge.
* **Feed & notifications** – everything lands in the feed; what pops up as a toast is yours to choose:
  scope (everyone / my tributes & bets / followed only / bets only), categories (eliminations, duels,
  alliances, hazards, items, sponsors & broadcast) and a mute per tribute. Default is calm: eliminations
  plus anything about your tributes and bets. One toast at a time, 4 s, no stacking.

## Tributes

Both tributes of a district wear the district colour (12 colour-blind-friendly colours) with the district
number on the shirt and a tiny F/M shoulder marker; the same colour marks their cards, camera borders and
bet rows. Eleven stats on a 1–10 scale, grouped **Combat** (STR melee, AIM ranged, SPD movement and
fleeing), **Survival** (SRV needs and hazards, SWM water and floods, CLB mountains and escaping mutts,
CRF traps and shelters) and **Mind** (STL encounters and dodging, CHM sponsors and alliances, LCK finds and
crits, MRL resilience). Live morale drops when an ally falls and scales fighting and rest. All of it feeds
the odds.

## Map creator

"Create your own arena" in the lobby: a 48×48 grid-paint editor with eight biome brushes (forest, lake,
mountain, meadow, swamp, snow, desert, ruins), brush size, eraser, random fill and undo. Drop the Cornucopia
and up to 8 hazard spawn points (which hazards can occur where). Name it, save it (localStorage), and it
shows up in the arena picker next to the five built-in arenas; export / import as JSON. The simulation
reads biomes from the painted grid (movement cost, cover, water, hazard eligibility); the 12 sectors
remain only as the labelling layer. Guests receive the painted arena when the Games start.

## Files

| File | What it does |
|------|--------------|
| `server.js` · `package.json` | Static server + WebSocket relay (`ws`): rooms, lobby state, favourites, bans, locks, rejoin tokens |
| `index.html` · `style.css` | Start page, lobby, map creator, console screens, modals; monospace pixel-flavoured look |
| `js/config.js` | **Every tunable number**: arenas, biomes, weapons, duel rules, stats, bets, director, notifications, map creator |
| `js/state.js` · `js/main.js` | The single `gameState`, game loop, home → lobby → Games flow, synthesized sound |
| `js/home.js` · `js/lobby.js` · `js/room.js` | Start page, lobby UI, the multiplayer client (host / guest / solo) |
| `js/sync.js` | Host → guest snapshots |
| `js/arenas.js` · `js/mapmaker.js` | Arena registry with biome grids, the map creator |
| `js/map.js` | Geometry, camera (+ extra viewports), procedural textures, renderer, effects, input |
| `js/cast.js` · `js/sprites.js` | Avatar generator, profile and cast building (fair stat budget), procedural character sprites |
| `js/npc.js` | Tributes: needs, morale, movement over terrain, duels, elimination, crowd layout and drawing |
| `js/events.js` · `js/traps.js` · `js/gifts.js` · `js/alliances.js` · `js/phases.js` | Hazards (with painted spawn points), traps, sponsor parachutes, alliances, phases |
| `js/director.js` | AI Head Gamemaker: event queue, feasts, finale, viewers |
| `js/betting.js` | Wallet, odds, bet types, parlays, resolution hooks, leaderboard |
| `js/feed.js` · `js/notify.js` | Live feed cards, per-user notification filter |
| `js/replay.js` · `js/cameras.js` · `js/recap.js` | Clips, camera windows, victory recap + share PNG |
| `js/qr.js` · `js/ui.js` | Inline QR encoder, screens and widgets |
| `tools/stress.js` | Stress harness: paste into the host console, `Stress.run(20, 3)` |
| `fonts/` | JetBrains Mono (UI) and Silkscreen (titles), SIL Open Font License |

Asset URLs carry a `?v=N` cache tag in `index.html`; bump it after editing JS or CSS.

## Stress test

In the host tab's console:

```
eval(await (await fetch('/tools/stress.js')).text()); await Stress.run(20, 3)
```

Runs 20 Games of up to 3 in-game days at 8× with random bets and camera changes, rendering every screen,
and reports console errors (expected: 0). Connect two guest tabs first to exercise the relay.
