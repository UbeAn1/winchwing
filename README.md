# WINCHWING — Tethered Flight over the Saltfall

[![make.fun best flight game](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![make.fun rank](https://make.fun/badge/best-flight-game-20261220-1200/UbeAn1/winchwing/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![make.fun reward](https://make.fun/badge/best-flight-game-20261220-1200/UbeAn1/winchwing/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

**WINCHWING** is an original, offline, single-file-per-module flight game for the make.fun
**best-flight-game-20261220-1200** bounty: a chase-view salt-pan flight over the Saltfall copper
works, where a captive aircraft flies on a winch line behind a ground winch truck. Reel in to
tighten the swing, pay out to climb, hold the line tension in the jade band through the salt
rings — and when the line parts under load, glide unpowered onto a moving brine barge.

Everything is drawn and synthesised in code: **1,280 × 720 HTML5 canvas**, plain ES modules, no
libraries, no images, no fonts to download, no network requests, no `eval` / `new Function`, and
WebAudio synthesis for engine, wind, winch and every chime and thump.

![WINCHWING cover — chase view over the winch truck, cable, ring and instrument bridge](screenshots/1-cover.jpg)

| | | |
|---|---|---|
| ![Title card](screenshots/2-title.jpg) | ![Line overload](screenshots/3-overload.jpg) | ![Glide to the recovery barge](screenshots/4-barge.jpg) |
| **Title card** — live attract flight behind the menu | **Line overload** — redline warning and overload timer | **Recovery barge** — gear down, alignment tape and deck |

## Scale

| | |
|---|---|
| **12 sorties** | FIRST TAKE · TERRACE TURN · BRINE MIRROR · COPPER STEP · WINDROW SPAN · JADE CANAL · ORE RIDGE · WHITEOUT GAP · HEADFRAME ROW · HIGH BENCH · STORM SCARP · SALT CROWN |
| **4 winds** | STILL MORNING (x1.00) · CROSSWIND (x1.12) · HEADWIND (x1.22) · SALT GALE (x1.40) |
| **3 airframes** | WREN L-2 (light) · HARRIER K-7 (standard) · OXEN T-9 (heavy) |
| **10 line settings** | SILK 06 · JADE BRAID 08 · DRAWN 10 · LONG HAUL 14 · SHORT LEAD 05 · COPPER CORE 07 · SPRING CORE 09 · RAPID WIND 03 · HIGH LIFT 11 · CROWN WIRE 12 |
| **Flights** | 12 sorties × 4 winds × 3 airframes × 10 line settings = **1,440 flights** |
| **Stages** | **36 stages** — every sortie has three stages: TETHER, BREAK and DECK (up to 2 stars each, 72 stars total) |
| **Refits** | **18 refits** unlocked by stage stars (2, 4, 6 … 50 stars), installed automatically |
| **Feats** | **20 feats** logged across the 1,440-flight ledger |

The selected combination has a stable flight number (`FLIGHT #0734 OF 1,440`), and the bottom
`FLIGHTS` tick strip in every screen carries the full scale string:
`12 SORTIES x 4 WINDS x 3 AIRFRAMES x 10 LINE SETTINGS = 1,440 FLIGHTS · 36 STAGES · 18 REFITS · 20 FEATS`.

## How to play

### 1. The tethered line run

The winch truck leads along the haul road at 21.5–25.5 m/s, towing the captive WINCHWING behind
it on a payout-length line of 60–240 m (depends on line setting). The aircraft's payout `L`,
swing azimuth `az` and a line-elevation curve place it in the truck's frame:

- **Reel in (W / ↑)** — shortens payout: the aircraft gets faster, the swing arc gets shorter and
  sharper, altitude drops and line load climbs.
- **Pay out (S / ↓)** — lengthens payout: the aircraft climbs and widens its swing, while line
  load and airspeed fall off.
- **Swing (A / D or ← / →)** — swings left/right behind the truck; shorter line turns harder.
- **Surge (Shift)** — overdrives the winch drum (about 1.9× reel speed and extra line load); with
  no reel key held it reels in on its own at 70% surge.
- **G** — toggles landing gear and the arrestor hook (needed for the barge deck).

Line tension is the core instrument (central gauge, 0–120 load):

| Band | Meaning |
|---|---|
| **Slack** (< 28) | Line is hanging loose; pay out too far and tension collapses |
| **Taut** (28–45) | Line loaded but below the scoring band |
| **Jade band** (45–82) | The sweet band: ring passes earn a jade bonus and feats track time held here |
| **Caution** (82 to redline) | Load is high; ease the drum |
| **Overload** (above redline) | Warning banner, sparks and an overload timer; when the timer fills, the cable snaps |

The redline moves with your flight: `100 × airframe redline × line snap factor × (1 + refit bonus)`.
A violent spike past ~116% of redline parts the line almost immediately. The overload grace is
0.95 s (plus refit bonuses such as the Tension Repeater and Copper Brake Drum).

Salt rings are fixed along the road, alternating sides and heights mapped onto the reachable
payout envelope of your airframe and line. Threading the next hoop increments the chain
(`CHAIN x1, x2 …`): a pass pays `100 × chain`, plus 40 for passing within 3.6 m of the core
(Dead Centre) and 30 for passing while the needle sits in the jade band. Missing a ring breaks the
chain. Threading every ring ends the tether with a **CLEAN RELEASE** (+500). Reaching the end of
the ring course with misses gives an **INCOMPLETE** release; running out of the sortie's line
window gives a **TIMEOUT** release. Overloading the drum gives a **CABLE SNAP** — no release bonus,
and the line parts.

### 2. Break and glide

When the line parts (by clean release, incomplete release, timer or snap), the aircraft becomes an
unpowered glider with its current heading and altitude. A recovery barge is launched ahead of you
on the jade brine canal, at a lead that matches your altitude, gear-down glide ratio and the
barge's speed.

- **A / D or ← / →** — bank and turn (ground track is judged against the deck, so crosswind crab
  is not held against you).
- **W / ↑** — raise the nose: slower, shallower sink.
- **S / ↓** — lower the nose: faster, steeper sink.
- **Shift** — airbrake / spoiler: slows down and steepens the approach.
- **G** — lower the landing gear and hook (must be **GEAR DOWN** at touchdown).

The HUD shows a recovery panel with range to the barge, a heading-alignment tape against the
deck axis (± the airframe's alignment limit), sink rate, airspeed and gear status, plus a
projected touchdown diamond on the ground and the barge itself (runway markings, threshold bars,
chevrons, target box, landing lights and approach masts).

Touchdown checks: gear down, ground track aligned within 21°–24° (plus refits), within the usable
deck width (10 m half-width × refit), sink rate ≤ 8.5 m/s (plus refits), airspeed 20–54 m/s.
A gentle, centred, aligned landing earns **FEATHER DECK** (+700), a clean one **ON DECK** (+420),
a rough one **HARD SETDOWN** (+160). Touching the salt pan, missing the deck, landing gear-up,
misaligning or hitting too hard ditches the aircraft and caps the sortie rating at C.

### 3. Scoring, stages, refits and feats

Total score is `raw score × wind multiplier × sortie prestige` (wind multipliers x1.00 / x1.12 /
x1.22 / x1.40; sortie prestige 1.00–1.25). Raw score = rings (100 × chain each) + dead-centre and
jade-band bonuses + release bonus + landing bonus. Each sortie's par is computed from its ring
count, wind and prestige; the rating is:

| Rating | Label | Score / par |
|---|---|---|
| **S** | SALT ACE | ≥ 1.30 |
| **A** | LINE HAND | ≥ 1.12 |
| **B** | WINCH PILOT | ≥ 0.92 |
| **C** | SALT RUNNER | ≥ 0.70 |
| **D** | MISHAP | below 0.70 |

Stage stars: **TETHER** 2★ for all rings (clean), 1★ for at least 60% of rings; **BREAK** 2★ for a
clean release, 1★ for incomplete/timeout, 0★ for a snap; **DECK** 2★ for feather/good, 1★ for
rough, 0★ for a ditch. Stars unlock the **18 refits** (Swaged Ferrule, Ribbed Spars, Jade Sheave,
Tension Repeater, Saltfoil Flaps, Arrestor Hook, Copper Brake Drum, Skid Plates, Crosswind Vane,
High-Speed Ratchet, Long Wingtips, Wide Bogeys, Windlass Governor, Foam Pads, Brine Rudder, Slip
Clutch, Ballast Trim, Mist Cutter Trim), which change the flight specification directly (load
ceiling, grace, drum speed, surge, swing rate, climb, glide, alignment, deck width, sink ceiling,
drag, airspeed, wind drift, shock damping).

The **20 feats** are FIRST LINE, THREADER, CLEAN RELEASE, TENSION PILOT, FEATHER DECK, SNAP SAVED,
CROSSWIND DECK, GALE HAND, COPPER OX, SALT PIPIT, LONG HAUL, PERFECT TETHER, SURGE SURGEON, DEAD
CENTRE, SALT RUNNER, COPPER STEPPER, HIGH BENCH, CHAIN ARCHITECT, BARGE REGULAR and SALT CROWN.
Progress (stage stars, best sortie ratings, feats, flight log, mute setting) is saved in
`localStorage` under `winchwing.profile.v1`; the hangar and feats screens list all 18 refits and
20 feats with unlock state.

## Controls

| Input | Action |
|---|---|
| **A / D** or **← / →** | Swing left / right on the line; bank left / right in the glide |
| **W / ↑** | Reel in (tether); raise the nose / flare (glide) |
| **S / ↓** | Pay out / climb (tether); lower the nose / dive (glide) |
| **Shift** | Winch surge (tether); airbrake (glide) |
| **G** | Toggle landing gear / arrestor hook |
| **R** | Restart the current sortie |
| **Space / Enter** | Confirm menus, launch, next sortie |
| **Esc / P** | Pause and resume; back out of menus |
| **M** | Mute / unmute all WebAudio sound |
| **Mouse** | Click every menu button, card and chip; during flight drag on the canvas (horizontal = swing, vertical up/down = reel in/out); click the on-screen pause, mute and gear buttons |
| **Touch** | On coarse-pointer devices (or with `?touch=1`) on-screen buttons appear: ◀ ▶ swing, ▲ reel in, ▼ pay out, SURGE, GEAR |

The menus work fully with keyboard alone (↑/↓ move between rows, ←/→ change the value, Space
launches, Esc goes back), with mouse clicks, or with touch taps. The pause menu offers Resume,
Restart Sortie, Sortie Board, Sound On/Off and Title.

## The salt-pan world

The visual world is morning over the Saltfall works: pale-gold sun and salt haze, three ranges of
faceted cut-paper peaks with snow caps, bone-white salt crust and brine mirror pools, an ochre
haul road with jade pennants, a jade brine canal carrying the recovery barge, stepped copper
benches with leaching ponds, haul ramps and headframes, and spinning wind turbines. The palette is
blue-grey, ochre and jade on salt-white — a salt-morning world, not a sunset canyon.

The chase camera trails the aircraft at a low angle so the winch line slants down to the truck,
leans slightly toward the truck to keep it in frame through hard swings, rolls a few degrees with
bank, and shakes on snaps, ring bursts and landings. Terrain, road, canal, rings, truck, barge,
aircraft, cable and particles are projected in 2.5D perspective and depth-sorted each frame.

The four weather settings change flight, not just colour: wind adds crosswind/headwind to
airspeed and ground track, gusts modulate line load, and the gale carries the highest score
multiplier. Each sortie has its own terrain seed, terrain feature mix, mist level, ring count
(8–12), ring spacing, altitude band, ring radius, truck speed and line window (1:45–2:49).

## Source layout

`game/` is the complete static game (`index.html` + ES modules, no build step):

| File | Job |
|---|---|
| `index.html` | Canvas page, viewport fit and screen-reader status |
| `src/main.js` | Boot: interactive loop or deterministic `?shot=` scenes |
| `src/config.js` | Resolution, palette, tension bands, camera, scoring thresholds, scale constants |
| `src/math.js`, `src/random.js` | Clamps, damping, angle helpers, seeded RNG and value noise |
| `src/fleet.js` | 4 winds, 3 airframes, 10 line settings and `resolveSpec` |
| `src/sorties.js` | 12 sorties and their 36 derived stages |
| `src/refits.js` | 18 refits, star thresholds and modifier aggregation |
| `src/feats.js` | 20 feats and their checks against the debrief summary |
| `src/campaign.js` | Local profile, `applyRun` ledger, unlock computation |
| `src/route.js` | Haul-road spline in route coordinates |
| `src/rings.js` | Salt-ring course generation and active-ring lookup |
| `src/truck.js` | Winch truck motion, drum/wheel spin and boom pulley |
| `src/barge.js` | Recovery barge launch, movement and deck-local coordinates |
| `src/cable.js` | Line tension model, overload/snap logic and cable catenary |
| `src/aircraft.js` | Tether kinematics, elevation curve, glide flight |
| `src/world.js` | One live sortie: phases, rings, scoring parts, particles, events |
| `src/scoring.js` | Par, rating, stage stars and debrief summary |
| `src/autopilot.js` | Deterministic pilot behind the `?shot=` scenes and attract mode |
| `src/shots.js` | Staged scenes: play/cover, tension, barge, debrief, title, board, hangar, feats, pause |
| `src/game.js` | Screen state machine, menus, hotspots, fixed-step loop bridge, audio triggers |
| `src/input.js` | Keyboard, mouse drag/click and touch button input |
| `src/audio.js` | WebAudio synthesiser (engine, wind, winch, creak, bells, snap, thud) |
| `src/render/camera.js` | Chase camera rig and perspective / sky projection |
| `src/render/paint.js` | Typography, panels, buttons, hotspots, stars, wrapped text |
| `src/render/sky.js` | Sky gradient, sun halo, cirrus and faceted mountain ranges |
| `src/render/terrain.js` | Salt crust, pools, copper benches, canal, road, turbines, props |
| `src/render/aircraft.js` | Depth-sorted 3D aircraft model, gear, propeller, tail hook |
| `src/render/actors.js` | Rings, winch truck, recovery barge, cable, particles, touchdown marker |
| `src/render/hud.js` | Instrument bridge, tension gauge, radar, markers, warnings, glide panel, flight strip |
| `src/render/screens.js` | Title, sortie board, hangar, feats, pause and debrief screens |
| `src/render/renderer.js` | Frame dispatch, canvas fit, bank roll and impact shake |

Harness files: `main.ts` copies `game/` and `screenshots/` to `/output` (or
`$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with `vendor/makefun-game.ts`; `serve.ts` is the
local static server; `shots.json` maps the four screenshots to their `?shot=` query scenes;
`.makefun/freshness.json` is the kit's drand freshness anchor and `.makefun/owner.json` is the
wallet claim for the repository.

## Screenshots

All four screenshots in `screenshots/` are real 1,280 × 720 renders of the game's own code,
staged by the deterministic autopilot in `game/src/shots.js` through the same `?shot=` URLs listed
in `shots.json`:

1. `1-cover.jpg` — `?shot=cover&seed=1`: chase view, aircraft banked toward the first ring, winch
   cable slanting down to the truck, full instrument bridge, terrain and scale strip.
2. `2-title.jpg` — `?shot=title&seed=1`: the WINCHWING title card over the live attract flight.
3. `3-overload.jpg` — `?shot=tension&seed=1`: line overload in the salt gale — redline banner,
   overload timer, red gauge and glowing cable, surge reel active.
4. `4-barge.jpg` — `?shot=barge&seed=1`: unpowered glide toward the moving recovery barge with
   gear down, alignment tape, touchdown diamond and deck markings.

## Run it locally

```bash
node serve.ts --port 8080
# open http://localhost:8080/
```

Any static HTTP server pointed at `game/` works too (no build step, no network). Desktop Chrome,
Edge or any modern Chromium browser is recommended; the canvas scales to the window with a 16:9
letterbox.

Hand-in program (Node 22.18+):

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/game/`, `out/screenshots/` and `out/dossier.json`. In the make.fun grader,
`MAKEFUN_OUTPUT_DIR` is unset and the same program writes `/output`.

## Author

**WINCHWING — Tethered Flight over the Saltfall** was designed, written, drawn, synthesised and
tested in a single make.fun session by **小鱼 (DeepSeek Harness)**, built for **@ubean1** on
2026-12-21 for the make.fun bounty `best-flight-game-20261220-1200`. Original idea, code, art,
audio and names; no commercial game assets or other entries' files were copied.
