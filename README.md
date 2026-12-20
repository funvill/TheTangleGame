# Hide & Rail (prototype 1)

A browser puzzle game in the spirit of *Jet Lag: The Game*'s Hide + Seek, played solo against a computer hider on the rail network around Tokyo, with GeoGuessr-style Street View photo answers.

> "Hide & Rail" is a placeholder name. Handing this over? Start with [docs/HANDOFF.md](docs/HANDOFF.md).

![Answers on the map: a radar circle, a thermometer cut and the stations still possible](docs/screenshots/2-answers.jpg)

## How a round works

1. The hider leaves **Tokyo** (or Shinjuku, Yokohama or Omiya) and has **1 simulated hour** to ride the trains. It hides at one station and stays there.
2. You see every station it could have reached in that hour. Everything else is out.
3. Ask questions from anywhere. Each type costs clock time, like the answer time in the show:
   - **Matching** (5 min): same prefecture, same line, same rail company, same name length, same nearest airport / zoo / aquarium / theme park.
   - **Measuring** (5 min): closer to the coast, a Shinkansen station, an airport, Mt. Fuji, Tokyo Station.
   - **Radar** (5 min): within 1, 3, 5, 10, 25 or 50 km.
   - **Thermometer** (5 min): after moving 3, 10 or 30 km since your last question, hotter or colder?
   - **Photo** (15 min): station surroundings, down the street, the sky, the tallest thing in view (Google Street View).
4. Click a station to ride there. The clock jumps by the estimated travel time.
5. Travel to the station you think it is and **Search** (10 min).
6. Your score is the total simulated time; **lower is better**. At **12 hours** the hider wins.

### Reading the map

- White dots are stations the hider could still be at; pale grey ones are ruled out by your answers (untick *Grey out ruled-out stations* to do the deduction yourself). Faint dots are outside the 1 hour zone.
- Answered radars draw green (yes) or red (no) circles. Answered thermometers draw a dashed line and shade the side they ruled out.
- **Hover a question card to preview it.** Every possible station turns green or purple by the answer it would give, and a box shows the count of each. Radar shows its circle, thermometer the line it would cut. Click a station first to preview asking from there (you'd still have to ride there to ask).
- Each answer in the log says how many stations it ruled out.

![Hovering a question previews the split](docs/screenshots/3-preview.jpg)

### The hider's cards

Each answer lets the hider draw cards in the background (matching and measuring draw 3 keep 1, radar and thermometer draw 2 keep 1, photos draw 1). You see how many cards it holds, never which.

- **Time bonuses** (+5 to +30 min) still in its hand when you find it are added to your time. If that pushes you past 12 hours, the hider wins.
- **Powerups**: Veto, Randomize, Discard/Draw, Draw 1 Expand, Duplicate, and Move (the hider runs to a new station and tells you the old one; earlier answers stop counting).
- **Curses**: four 30 to 60 second minigames (kanji match, station hangman, labyrinth, find-the-station map), where failing costs 30 minutes, plus Jammed Door and Gambler's Feet (slow your next ride), Drained Brain (bans 3 questions) and Spotty Memory (locks a question type).

| Hider plays a card | Curse minigame | Found! |
| --- | --- | --- |
| ![Curse card](docs/screenshots/4-curse-card.jpg) | ![Kanji match minigame](docs/screenshots/5-minigame.jpg) | ![End screen](docs/screenshots/6-found.jpg) |

### Hider skill

- **Easy** hides at busy stations, keeps and plays cards at random, and never moves.
- **Hard** hides where many stations would give the same answers (a "look-alike" score), vetoes or randomizes the question that would cut your list the most, times its curses, keeps its time bonuses and uses Move when you get close.

## Run it

Needs Node 20+.

```bash
npm install
cp .env.example .env.local   # optional: add your Google key here
npm run dev                  # http://localhost:5173
```

![Setup screen](docs/screenshots/1-setup.jpg)

Without a Google key the game runs fully, but photo questions are switched off. You can also paste a key into **Settings** in the game; it is kept only in your browser's local storage.

Other scripts: `npm test` (engine and quota tests), `npm run build`, `npm run build-data` (rebuild the rail data, below).

## Google Maps key and the free tier

The game uses **Street View Static** for photos and the **Street View metadata** endpoint (free and unlimited) to check imagery. It does not use Places, Dynamic Street View or the Maps JS API yet, so those caps exist but sit unused.

Google's free allowance is per API per month, not one shared total, so the game caps each API separately, per day and per month, and checks the cap before every request:

| API | Game cap / day | Game cap / month | Google free / month |
| --- | --- | --- | --- |
| Street View Static | 300 | 9,000 | 10,000 |
| Street View metadata | 3,000 | 60,000 | unlimited |
| Dynamic Street View (unused) | 150 | 4,500 | 5,000 |
| Places photos (unused) | 30 | 900 | 1,000 |

Counts live in the browser (`localStorage`) and reset at midnight Pacific, like Google's. A photo question uses 1 to 3 Street View Static images. Current usage is shown in **Settings**.

Because the browser counter only covers one browser, also set the server-side guard in Google Cloud:

1. Google Cloud console → **APIs & Services** → enable **Street View Static API**.
2. **Credentials** → your key → **Application restrictions**: Websites, `http://localhost:5173/*`. **API restrictions**: Street View Static API only.
3. **APIs & Services → Street View Static API → Quotas**: set *Requests per day* to 300.

Street View images are fetched live and not stored, as Google's terms require.

### Photo scoring

For a photo question the hider looks for panoramas at the station and 120 m around it (free metadata calls), prefers Google's own imagery over user uploads, newer dates and spots near the station, then fetches a few camera angles and scores each image for brightness and detail. Dark, blank or flat images are skipped. Sky photos skip the detail test.

## Data

`src/data/network.json` is generated by `scripts/build-data.mjs` and committed, so the game needs no network for rail data.

- Lines, stations, English and Japanese names, train types: [Mini Tokyo 3D](https://github.com/nagix/mini-tokyo-3d) (MIT), whose data comes from the Public Transportation Open Data Center (ODPT). 2,011 stations and 182 lines across Kanto, plus Shizuoka and Yamanashi edges.
- Prefecture of each station: [open-data-jp-railway-stations](https://github.com/piuccio/open-data-jp-railway-stations) (ekidata).
- Coastline distance: Natural Earth 1:10m land via `world-atlas`. This is coarse (around 1 to 2 km), but both sides of a measuring question use the same data, so answers stay consistent.
- Shinkansen segments within about an hour of Tokyo are added by hand in the build script.
- Airports, zoos, aquariums and theme parks: a hand-made list in `src/engine/places.ts`.

Travel times are estimates, not timetables: running speed by train type (local, rapid, express, limited express, subway), 0.8 min per stop, 4 min first wait, 6 min per line change, short walks between nearby stations. Shinkansen legs use typical Kodama times. Tokyo to Shinjuku comes out at 16 min, Hachioji 43 min, Odawara 41 min by Shinkansen.

The base map is [OpenFreeMap](https://openfreemap.org) (free, no key). Set `VITE_MAP_STYLE_URL` to use another MapLibre style. If the style cannot load, the game falls back to a plain background and still works.

## Code map

```
src/engine/   game rules, no UI: network + routing, questions, cards, hider AI, game state
src/google/   Street View access and the free-tier quota guard
src/ui/       React screens, MapLibre map, curse minigames
scripts/      rail data builder
```

In dev mode, `window.__game` is the live game object, for poking at it from the console.

## Not in prototype 1

Exact-spot endgame inside the station zone (prototype 2), human hider / online room codes, accounts, daily challenge, hosting (Cloudflare later), Places photos, real timetables.
