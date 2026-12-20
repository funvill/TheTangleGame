# Hide & Rail: handoff (prototype 1)

Status as of 2026-12-20. Everything below is on branch `claude/project-thread-71w6un`, [PR #1](https://github.com/funvill/TheTangleGame/pull/1) into `main`.

## Where things are

- **Playable now:** `npm install && npm run dev` → http://localhost:5173. Put a Google key in `.env.local` (see `.env.example`) or paste it into Settings for photo questions.
- **Browser-only copy:** a private Claude artifact build (`npx vite build --base ./`) was shared for quick testing. It can't reach outside sites, so it has no base map and no Street View photos.
- **Design source:** the research and decisions doc in the project (Claude Doc "GeoGuessr + Jet Lag research for the hide and seek browser game").

## What works

| Area | State |
| --- | --- |
| Rail network | 2,011 Kanto stations, 182 lines, Shinkansen to Utsunomiya / Takasaki / Mishima, English + Japanese names |
| Hiding round | 1 h from the chosen start; hider stays put unless it plays Move |
| Clock | Simulated; rides jump by estimated time; 12 h limit; score = time + hider's bonuses |
| Questions | 24: matching 8, measuring 5, radar 6, thermometer 3, photo 4 |
| Hider AI | Easy and Hard (look-alike station choice, smart vetoes, curse timing, Move) |
| Cards | Time bonuses, 7 powerups, 8 curses incl. 4 minigames |
| Map aids | Grey-out of ruled-out stations, radar circles, thermometer cut, hover previews, station search, own "ruled out" marks |
| Google guard | Per-API day + month caps in `src/google/quota.ts` (Street View Static 300/day, 9,000/month) |
| Tests | 14 Vitest tests: routing, questions, game flow, time limit, hider never wrongly ruled out, quota caps |

## Known gaps and risks

1. **Photo answers are untested with a real key.** CORS was checked (Google sends `Access-Control-Allow-Origin: *` for metadata and images), but no image has been loaded end to end. First thing to try.
2. **Balance.** A perfect-play bot wins Easy in ~1.5–5 h and Hard in ~3–8 h using only map questions; photos are never needed. Ideas: fewer or coarser matching questions, assist off by default on Hard, bigger zone, more vetoes.
3. **Map area.** Mini Tokyo 3D only covers Kanto. All of Japan needs another source (OSM via Overpass, or MLIT N02), which the build sandbox couldn't reach.
4. **Coastline** is Natural Earth 1:10m, so coast distances are off by 1–2 km. Consistent for both sides of a question, but a player reading the real coast could disagree near the line.
5. **Travel times** are modelled, not timetabled (Tokyo–Yokohama comes out ~39 min vs ~25 real).
6. **Station name in photos.** Photos aren't blurred or aimed away from signs, so a photo could show the station name.
7. **Quota counter is per browser.** Set the Google Cloud console quota too (README has the steps).

## Next steps (suggested order)

1. Play-test with a key; fix photo issues.
2. Tune balance from real games (the bot is a quick way to check changes; see "Balance check" below).
3. Prototype 2: in-zone exact-spot endgame (plan in the design doc).
4. Online human hider with room codes, then Cloudflare hosting.

## Code tour

- `src/engine/network.ts` — station graph and Dijkstra routing (platform node per line + hub node per station; transfer 6 min, first wait 4 min).
- `src/engine/questions.ts` — question list, time costs, card draws, answer evaluation. Add a question by adding an entry with `evaluate`.
- `src/engine/game.ts` — all game state and rules; UI calls `ask`, `travel`, `search`, `resolveMinigame`.
- `src/engine/hider.ts` — hider AI and the look-alike score.
- `src/engine/cards.ts` — deck contents and curse definitions.
- `src/google/` — Street View fetch, photo scoring, quota guard.
- `src/ui/` — React screens; `MapView.tsx` owns all MapLibre layers; `minigames/` has the four curse games.
- `scripts/build-data.mjs` — rebuilds `src/data/network.json` (speeds, Shinkansen times and grouping rules live here).

Dev tip: in `npm run dev`, `window.__game` is the live game and `window.__bump()` re-renders after poking it.

## Balance check

The engine runs headless in Vitest, so a quick bot is a few lines: create `new Game(getNetwork(), {...})`, then loop asking the question that splits `game.candidates()` most evenly, travel toward candidates when no question helps, and `search()` when few remain. Compare `game.score` across seeds and difficulties after a change.
