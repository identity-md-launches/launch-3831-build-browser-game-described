# LOCKS FRFR

A 3D light puzzle for the browser. Turn mirrors and prisms to carry a lantern's beam to the lock in each sealed room. There is no timer and no way to lose, and any move can be undone.

This is **stage 3 of 3, the finished game**: eight hand-built rooms, each bringing in a new idea or combining earlier ones, with the fewest turns rising every room. The rooms stand in a ruined, firelit hall, with effects on every event and a generated music bed.

| Room | Name | New idea | Fewest turns |
| --- | --- | --- | --- |
| 1 | The Antechamber | Mirrors (taught by play: the first hint names the controls) | 4 |
| 2 | The Prism Hall | Prisms: all light leaves by the bright face; light striking that face is lost | 6 |
| 3 | The Tinted Pane | Coloured glass tints white light; a coloured lock opens only to its colour | 7 |
| 4 | Blue Hour | Tinted light cannot pass glass of another colour | 8 |
| 5 | The Split Beam | Splitters send light straight on and turn it; two locks must be lit at once | 9 |
| 6 | The Watching Eye | Doors stand open only while the eye is lit | 10 |
| 7 | Eye and Door | A splitter keeps the eye lit while the other half goes through the door | 11 |
| 8 | The Last Lock | Red to one lock, blue to the other, and the eye kept lit | 12 |

Solving a room leads straight to the next after a short pause. Solving room 8 calls `kit.end({ won: true })`. There is no timer, no move limit and no way to fail. Each room's solving turns are written in a comment beside it in `src/game/levels.ts`.

**Score.** A room is worth 500 + 100 per room number, plus up to 500 more that shrinks by 50 for each turn over the fewest. The `Score` counter shows the running total and the kit keeps the best.

**HUD.** The objective always names the room and its goal ("Room 3: light the red lock", "Room 5: light both locks"). The meters show `Lock lit` / `Locks lit` and, in rooms with a door, `Door open`. The counters show the room, turns, fewest turns and score. Short notices answer each event: a door opening or shutting, one of two locks lit, a lock refusing the wrong colour, each undo.

**Feedback.** A turned piece hops and flashes. New light runs out from the lantern along its path rather than appearing at once. Beams take the colour of the glass they passed. Locks glow while lit and open their shackles when the room is solved. Doors sink into the floor while open. Eyes spin and glow while lit. Every event has its own generated sound.

It is built on the Tokies game template: Vite + Three.js, with a protected platform kit. The game itself is only `src/game`.

## Look and sound (stage 3)

- **Hall and atmosphere** (`src/game/stage.ts`): the room stands in a dark hall of broken, fluted stone columns (`columnTexture`), with fallen capitals and scattered rubble. Two iron braziers burn on the near side, each with a flickering flame, glowing coals and (above `low` quality) a warm point light. Faint moonlight shafts fall the way the shadow-casting key light comes. There is also fog, and dust drifting through the light. The near wall is a low kerb, so it never hides the last row of the board.
- **Effects** (`src/game/effects.ts`): pooled sparks, soft puffs and spreading floor rings. Each event has its own: a turn throws gold sparks and a ring, undo and restart a cyan ring, a lit lock a burst in its colour, a refused lock a red puff, a door opening or shutting a puff of dust (plus a teal ring when it opens), and an unlock a large burst, a double ring and a brief brightening of the view. Glittering motes drift along the beam in its colour, and embers rise from the braziers. After the last lock, bursts of coloured light go off over the hall behind the end screen.
- **Room changes** (`src/game/index.ts`): a solved room sinks into the floor with a grinding rumble, and the next rises into place with a ring of light and a puff of dust.
- **Sound** (`src/game/audio.ts`, all oscillators and noise into `kit.audio.out`): a drone that moves to a new chord each room, wind that swells and falls, and a slow music box of pentatonic bells (with an echo) that grows busier as the beam nears the lock and runs quickly while the room is open. There is also a beam hum, a generated reverb, and a sound for every action and event.
- **Settings respected:** `kit.quality` scales the particle pools and emission, shadows, the brazier lights, the rubble count and bloom (off on `low`). `kit.reducedMotion` turns off the unlock brightening, the room sinking and rising, the flame and light flicker, the camera sway and the pulses. Particles move more slowly.

## Play

| Do | Keyboard and mouse | Touch | Controller |
| --- | --- | --- | --- |
| Choose a piece | Arrows / WASD, or move the mouse | Stick or drag | Either stick |
| Turn (clockwise) | F or left click | Turn | RT |
| Turn back | Space | Turn back | A |
| Undo | G or right click | Undo | LT |
| Restart room | E | Restart room | X |

Undo takes back one turn or one restart, so a restart can be undone too. The `Turns` counter is the number of turns behind the room as it stands now: undo gives a turn back, and a restart sets it to 0 (undoing the restart brings the count back with the pieces). So an explored and undone turn never costs the fewest-turns result. The `Fewest` counter shows the least number of turns that open the room. Finishing in fewer turns scores more, but every finish counts. The end screen's `Turns` line still counts every turn made in the run.

Turn and Undo act when their button or key comes back up. If the ring moved to another piece while the button was held, nothing happens. Holding a mouse button to drag the ring (where the browser will not capture the mouse) therefore never turns or undoes anything on the way. The kit gives the game relative mouse motion, not a pointer position, so the mouse moves the ring from piece to piece and a click turns the ringed piece, wherever on screen the click lands. The first-room hint says so.

## Install, preview, rebuild

```bash
npm install          # or: npm ci (uses package-lock.json)
npm run dev          # live development server
npm run build        # publisher's source check (scan/check.mjs), then vite build into dist/
npx vite preview     # serve the built dist/ locally
```

`vite.config.mjs` sets `base: './'`, so the export uses relative asset URLs (`./assets/...`). It works from any subpath or static host.

**Share metadata.** The root `index.html` is a protected platform file, so the title, description, favicon, `og:title` and `og:image` are added to the **exported** `dist/index.html` after the build. To rebuild the committed export exactly, run `npm run build` and then this step:

```bash
node --input-type=module -e '
import { readFileSync, writeFileSync } from "node:fs";
const p = "dist/index.html"; let html = readFileSync(p, "utf8");
const icon = "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 64 64%27%3E%3Crect width=%2764%27 height=%2764%27 rx=%2712%27 fill=%27%2315121a%27/%3E%3Cpath d=%27M10 46 L30 46 L30 18 L54 18%27 stroke=%27%23ffc46b%27 stroke-width=%276%27 fill=%27none%27 stroke-linecap=%27round%27/%3E%3Ccircle cx=%2710%27 cy=%2746%27 r=%276%27 fill=%27%23ffd38a%27/%3E%3Crect x=%2746%27 y=%2730%27 width=%2714%27 height=%2714%27 rx=%273%27 fill=%27%236fe3c4%27/%3E%3C/svg%3E";
const desc = "LOCKS FRFR: a 3D light puzzle in eight rooms. Turn mirrors, prisms and splitters, tint the beam with coloured glass and open doors with light to reach every lock. No timer, and every move can be undone.";
html = html.replace(/<title>[^<]*<\/title>/, `<title>LOCKS FRFR - a light-bending puzzle</title>
    <meta name="description" content="${desc}" />
    <meta property="og:title" content="LOCKS FRFR" />
    <meta property="og:description" content="${desc}" />
    <meta property="og:type" content="website" />
    <meta property="og:image" content="${icon}" />
    <link rel="icon" type="image/svg+xml" href="${icon}" />`);
writeFileSync(p, html);'
```

The committed `dist/index.html` was made by an equivalent script. The only difference is that it uses a larger 1200x630 SVG card for `og:image`. Both images are inline `data:` SVGs, because the game may not ship image files. Some link-unfurl services only fetch `http(s)` images, so they may not show this preview. The publisher rebuilds from `src/game` with its own platform files and ignores this `dist/`.

## How it is split

- `src/game/index.ts` holds the rules of a run: the `GameDefinition`, selection, turn, undo, restart, solving, scoring, the camera, `snapshot()` and `kit.end`.
- `src/game/beam.ts` is the rules of light (pure logic): mirrors, prisms, splitters, coloured glass, coloured locks, doors and eyes. `src/game/levels.ts` holds the eight rooms, drawn as text, with each solution in a comment.
- `src/game/room.ts` builds the 3D room. `src/game/stage.ts` builds the hall, lights, dust and cursor.
- `src/game/effects.ts` holds the pooled sparks, puffs and rings.
- `src/game/picker.ts` chooses pieces from move or look input. `src/game/audio.ts` and `src/game/textures.ts` make all sound and textures in code.
- `src/game/items.json` is still `{ "items": [] }`. Nothing is sold, locked or held back.
- `src/platform/**`, `scan/`, `index.html` and the configs are protected template files and are unchanged. See [TEMPLATE_RULES.md](TEMPLATE_RULES.md).

`snapshot()` reports `score`, `progress` (rooms solved / rooms, never going down) and `health` (always 1). It also reports `stats`: `level`, `levels`, `solved`, `moves`, `par`, `undos`, `restarts`, `totalMoves` and `totalUndos`.

## Validation (stage 3 revision: reviewer findings)

These ran on this machine against the revised source. The browser is Playwright headless Chromium (SwiftShader), installed outside the repository, serving the built `dist/`.

| Check | Command | Result |
| --- | --- | --- |
| Source check + production build | `npm run build` | `source check: src/game is clean (10 files)`, then `vite build` succeeded (one JS chunk, about 809 kB). The share metadata in `dist/index.html` was put back, with only the script name changed. |
| Typecheck | `npx tsc --noEmit -p .` | No errors. |
| Reduced-motion beam, outside the browser | esbuild bundle of the real `buildRoom`, `parseLevel(LEVELS[0])` and `trace`, then `setBeam` and 120 `update` calls | **Before the fix** (`HEAD` `room.ts`): with `reducedMotion` on, no beam mesh was placed on the path. **After:** both modes give a segment at (-2, 0.42, 0) of length 2 and one at (-1, 0.42, -1.25) of length 2.5 turned 1.57, which is the traced path (0,2)>(2,2)>(2,-0.5). |
| Reduced-motion beam, in the browser | Playwright with `reducedMotion: 'reduce'` at 1280x720 | The screenshot shows the beam from the lantern to the mirror and then north to the wall. F redraws it. |
| Turns follow undo and restart | Playwright, keyboard, room 1 | F gives Turns 1, and G brings it back to 0. F then E gives 0, G gives 1, and G again gives 0. Space then G gives 1, then 0. After an undone turn and a restart, solving room 1 with its 4 turns reads "Unlocked in 4 turns. As few as it can be done." with a score of 1000. |
| Mouse (pointer captured) | Playwright, with presses held 80 ms | A click turns the ringed piece (Turns 1), and a right click undoes it (0). Moving the mouse right hops the ring to the next mirror (screenshot), and a click then turns that piece. Holding the left button while the ring hops, then letting go, turns nothing (Turns stays 0). Holding the right button while the ring hops undoes nothing. |
| First-room hint | Same script | Reads "Arrows, WASD or moving the mouse choose a piece. F or click turns the ringed piece, Space turns it back, G or right-click undoes, E restarts the room. ..." No page errors in any run. |

Not performed in this revision: a full 8-room play-through (the stage 3 one below ran on the earlier source, and the rule and level code it used is unchanged apart from the turn count), a real phone, a real controller, and real-GPU frame rates.

## Validation (stage 3, final build)

These ran on this machine against the final source. The browser is Playwright 1.66 headless Chromium with SwiftShader (software WebGL), installed outside the repository.

| Check | Command | Result |
| --- | --- | --- |
| Publisher source check + production build | `npm run build` | `source check` passed (10 files), then `vite build` succeeded: one JS chunk (about 810 kB), one CSS file. Share metadata was put back into `dist/index.html` (same tags as stage 2, with the new asset names). |
| Typecheck | `npx tsc --noEmit -p .` | No errors. |
| **Full play-through, start to finish (keyboard)** | Scratch Playwright script at 400x300 | **Passed.** Key sequences came from a scratch solver run on the game's own `beam`, `levels` and `picker`. Start-of-room checks: G gives "Nothing to undo", E gives "already as it began", F turns, E resets, G undoes the reset and then the turn. All **8 rooms opened in order** at the fewest turns (rooms 2 to 8 report "As few as it can be done"). The `Door open` meter appears in rooms 6 to 8, and room 8 reads "light the red lock and the blue lock". The end screen shows "Every lock is open", score 10,750, 8 of 8 rooms and 68 turns. No page errors. Took 165 s. |
| Layout at 1280x720, 390x844 (touch), 844x390 (touch) | Scratch Playwright script | Objective, meters, counters, notice, pause and touch buttons are all inside the view, and nothing scrolls (scroll size equals the viewport). The game draws nothing on `hud.canvas`: the camera fits the room into `layout().free`. Screenshots were checked: the room clears the touch buttons on both phone views. A touch tap on **Turn** turned a mirror on the upright and side phone views. |
| Triangles | WebGL draw calls counted in the page | About **21,700 triangles a frame** at 1280x720 (shadow pass included). |
| Network | Same script | No request leaves the page's own origin. |
| Frame rate | Same script | **Not measured on real hardware.** SwiftShader drew 1.5 fps at 1280x720 and 3 to 4 fps on the phone sizes. The scene uses instanced walls, pillars, columns and rubble, pooled particles (one draw each), a 1024 shadow map on medium, and at most 5 point lights. 30 fps on a mid-range laptop is expected but not shown. |
| Design probe | `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | **Did not complete this stage.** Its first screenshot timed out after 30 s under software WebGL. Stage 2's result (14 of 16, with the two failures in the protected `shell.css`) is the last completed run. |

Stage 3 findings (Better Interface, six domains, against the screenshots above):

1. **HIGH, layout/UI:** the full-height near wall hid the bottom row of pieces (`src/game/room.ts`, `putWall`). **Fixed:** the near wall is now a kerb at 0.32 of the height. Rechecked on the 1280x720 screenshot.
2. **MEDIUM, UI:** tall hall columns leaned across the view under the steep camera (`src/game/stage.ts`, `placeHall`). **Fixed:** they are now low broken stumps (0.55 to 1.35 high), with fallen capitals.
3. **MEDIUM, colors:** the brazier coals read as large orange blobs (`src/game/stage.ts`, `coals`). **Fixed:** darker textured coals and a smaller flame.
4. **LOW, colors:** the moonlight shafts crossed the objective on an upright phone. **Fixed:** opacity lowered to 0.035. The text stays readable on its own dark panel.
5. **Open, seen only in software WebGL:** for about 10 to 20 frames after each room loads (at game start and between rooms), lit surfaces render very dark while the beam and glows still show. The cause was not found. It also happens with the sink and rise turned off, and pre-compiling shaders (`renderer.compile`) did not change it. It looks like a slow material or program set-up in SwiftShader. It does not affect play (all 8 rooms were solved through it), but it was not checked on a real GPU.
6. **Out of scope:** the kit's tracked capitals (`src/platform/shell.css`).

Not performed: a real phone, a real controller, a screen reader, and frame rates on real GPU hardware. The design probe did not complete.

## Validation (stage 2, kept for the record)

These ran on this machine against the final source, with these results:

| Check | Command | Result |
| --- | --- | --- |
| Publisher source check + production build | `npm run build` | `source check: src/game is clean (9 files)`, then `vite build` succeeded: `dist/index.html`, one JS chunk (about 800 kB), one CSS file. Share metadata then added to `dist/index.html` as above. |
| Typecheck | `npx tsc --noEmit -p .` | No errors (strict mode). |
| Room solvability and par | Scratch solver (esbuild bundle of `beam.ts` + `levels.ts`) that tries every setting of every piece | All 8 rooms solvable, none starts solved, and each `par` equals the true fewest turns: 4, 6, 7, 8, 9, 10, 11, 12. Rooms 5 to 8 have exactly one solved arrangement. State spaces grow from 16 to 4,096. |
| Room building | Scratch test that builds each room's 3D scene in Node with three, traces its beam and runs 30 update frames | All 8 rooms build, trace, animate and dispose without errors. |
| Key routes | Scratch script using the game's own `picker` (`first`, `neighbour`) | Every piece each solution needs can be reached with the arrow keys. Full key sequences were generated for all 8 rooms. |
| Play-through in a browser | Playwright + headless Chromium (SwiftShader WebGL) against `vite preview` of `dist/`, keyboard only | **Rooms 1 and 2 passed** on this stage's code. Play reaches room 1 with the objective "Room 1: light the lock", the `Lock lit` meter and the Room/Turns/Fewest/Score counters. F turns (Turns 1). G undoes ("Undone. The room is back as it began."). G at the start says "Nothing to undo". E at the start says "already as it began". F then E resets ("Room reset"). G undoes the reset, and G again undoes the turn. Space turns back. The generated keys then open room 1 ("Unlocked in 7 turns", which counts the 3 test turns) and room 2 ("Unlocked in 6 turns. As few as it can be done."), with a score of 1,950. No page errors. |
| Limitation | Same harness | Software WebGL ran at about **2 frames a second** here. Held arrow keys were sometimes missed, and the 2.6 s room-change pause took many real seconds. Rooms 3 to 8 and the end screen were **not reached in the browser**. They rest on the solver, the room-building test and the key-route check above. |
| Design probe | `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` | Ran to completion: **14 of 16 checks passed** (render, layout at 320/390/1440 with no horizontal scroll, targets, contrast, eyebrows, type sizes, type faces, glyphs, slogans, repetition, copy budget, chrome, motion, share). **Failed: casing and tracking** (all-caps, letter-spaced buttons and tagline). Those styles come from the kit's own `src/platform/shell.css`, a protected file the game cannot change. The 390-wide screenshot was checked: the title, tagline, briefing and Play button are on the first screen, with the room behind them. |

Not performed: a real phone, a real controller, a screen-reader session, the side (short) phone view, and frame rates on real GPU hardware.

### Better Interface review (pinned guide, six domains; stage 1, extended in stage 2)

Scope: the game's own surfaces, meaning the 3D scene, the HUD text it sends through the kit, the theme colours, and the share tags in the export. The kit's screens and CSS (`src/platform/**`) are protected and out of scope for fixes.

| Domain | Coverage | Notes |
| --- | --- | --- |
| Accessibility | Checked (source + screenshots) | All input goes through the kit, so keyboard, touch and controller all work, and the full keyboard path was played. State is never shown by colour alone: the lock opens with motion, light, sound and a text notice. The prism direction is a shape (an arrow), and the selection is a shape (brackets). `reducedMotion` turns off flame flicker, camera sway, cursor pulse and beacon pulse. Not performed: screen reader, zoom. |
| Layout | Checked (screenshots at 960x540, 1280x720 and 390x844) | The board is fitted into `layout().free` with `setViewOffset`, so no HUD piece covers it. Short (side) view not observed. |
| Writing | Checked (source + rendered HUD text) | Every message is in plain words and uses the same terms throughout (turn, undo, restart, room, lock). |
| Typography | Checked, owned by the kit | The game sends only short strings. Tracked uppercase labels and the type scale belong to the protected `shell.css`. |
| Colors | Checked | Theme contrast was computed from hex: 15.84:1, 11.79:1 and 11.79:1 (see DESIGN.md). Contrast was not measured on screen over the 3D scene. |
| UI | Checked (screenshots) | Hues have fixed roles: warm for light, teal for the goal, cyan for the selection. Every turnable piece stands on a turntable. Bloom is off on `low` quality. |

Findings, fixes and limitations:

1. **MEDIUM, writing/accessibility:** the controls were named only on the kit's Controls screen (`src/game/index.ts`, `update`). **Fixed:** when the first room opens, the game now names the controls in the player's own device terms (keyboard, touch or controller) next to the room note. Rechecked in the final play-through: the HUD showed "Arrows or WASD choose a piece. F or click turns it, G undoes, E restarts the room…". (Revised after review to name Turn back, the mouse and right-click as well.)
2. **MEDIUM, colors/UI:** mirrors rendered black, and the room was too dark to read (first desktop screenshot; `src/game/stage.ts`). **Fixed:** added a generated `RoomEnvironment` reflection, raised the hemisphere and key lights, and gave the lock a teal beacon that is always on (`src/game/room.ts`). Rechecked on screenshots.
3. **MEDIUM, UI:** the phone (low quality, no bloom) rendered dim (`src/game/index.ts:30`). **Fixed:** exposure is 1.5 on `low` quality. Not re-screenshotted after the fix.
4. **MEDIUM, interaction:** the picker jumped to steep diagonal pieces before the piece straight ahead (`src/game/picker.ts`, `neighbour`). **Fixed:** steep candidates now score much worse. Rechecked: the full room 2 path chooses the expected pieces.
5. **LOW, layout, open:** on an upright phone the room is limited by the screen's width, so it is drawn fairly small.
6. **Out of scope:** the kit's title tagline uses small tracked capitals (the probe's rule), from the protected `src/platform/shell.css`.

Stage 2 findings (`file:line` as of the final source):

7. **MEDIUM, colors/accessibility:** a coloured lock must not be told apart by colour alone (`src/game/room.ts`, locks). **Fixed:** a coloured lock carries a coloured band, the objective names the colour ("light the red lock"), and wrong light gets a notice ("Wrong colour: that lock opens only to red light.") and its own sound.
8. **MEDIUM, writing/UI:** door state was invisible unless the door was on screen (`src/game/index.ts`, `metersFor`). **Fixed:** a `Door open` meter in rooms with a door, plus notices when it opens or shuts.
9. **MEDIUM, interaction:** the kit fixes a meter's label when it is first made, so changing labels did not show (`src/game/index.ts`, `metersFor`). **Fixed:** fixed labels, and meters are dropped and remade per room.
10. **LOW, UI:** new light appeared at once, so the result of a turn was hard to follow (`src/game/room.ts`, `placeBeam`). **Fixed:** light now runs out from the lantern along its path. Reduced motion shows it at once.
11. **Out of scope:** the probe's casing and tracking failures come from `src/platform/shell.css`.

**Completion (stage 2): complete for the stated scope, with the limitations above.** Build, typecheck, solver, room-building and key-route checks passed. The browser play-through covered rooms 1 and 2 only, because software WebGL ran at about 2 frames a second.

Stage 1 completion note, kept for the record: **Completion: incomplete in two checks, otherwise complete for the stated scope.** The game builds, typechecks, and plays from Play to the end screen. The design probe did not complete, and the short phone view was not observed, both because of the headless software-GL limits recorded above.
