# LOCKS FRFR

A 3D light puzzle for the browser. Turn mirrors and prisms to carry a lantern's beam to the lock in each sealed room. There is no timer and no way to lose, and any move can be undone.

This is **stage 1 of 3**: the world, the core loop, undo and restart, and the first two rooms.

- **The Antechamber** introduces mirrors. Fewest turns: 4.
- **The Prism Hall** introduces prisms, among decoy pieces. Fewest turns: 6.

Solving the last room ends the run with a win screen. Coloured filters, splitters, doors that open only while lit, and the remaining rooms come in later stages.

It is built on the Tokies game template: Vite + Three.js, with a protected platform kit. The game itself is only `src/game`.

## Play

| Do | Keyboard and mouse | Touch | Controller |
| --- | --- | --- | --- |
| Choose a piece | Arrows / WASD, or move the mouse | Stick or drag | Either stick |
| Turn (clockwise) | F or left click | Turn | RT |
| Turn back | Space | Turn back | A |
| Undo | G or right click | Undo | LT |
| Restart room | E | Restart room | X |

Undo takes back one turn or one restart, so a restart can be undone too. The `Fewest` counter shows the least number of turns that open the room. Finishing in fewer turns scores more, but every finish counts.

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
const desc = "LOCKS FRFR: a 3D light puzzle. Turn mirrors and prisms to carry a lantern beam to the lock in each sealed room. No timer, and every move can be undone.";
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
- `src/game/beam.ts` is the rules of light (pure logic). `src/game/levels.ts` holds the rooms, drawn as text.
- `src/game/room.ts` builds the 3D room. `src/game/stage.ts` builds the hall, lights, dust and cursor.
- `src/game/picker.ts` chooses pieces from move or look input. `src/game/audio.ts` and `src/game/textures.ts` make all sound and textures in code.
- `src/game/items.json` is still `{ "items": [] }`. Nothing is sold, locked or held back.
- `src/platform/**`, `scan/`, `index.html` and the configs are protected template files and are unchanged. See [TEMPLATE_RULES.md](TEMPLATE_RULES.md).

`snapshot()` reports `score`, `progress` (rooms solved / rooms, never going down) and `health` (always 1). It also reports `stats`: `level`, `levels`, `solved`, `moves`, `par`, `undos`, `restarts`, `totalMoves` and `totalUndos`.

## Validation (stage 1, final build)

These are the commands that ran on this machine against the final source, with their results:

| Check | Command | Result |
| --- | --- | --- |
| Publisher source check + production build | `npm run build` | `source check: src/game is clean (9 files)`, then `vite build` succeeded (`dist/index.html`, one JS chunk of about 780 kB, one CSS file) |
| Typecheck | `npx tsc --noEmit -p .` | No errors (strict mode) |
| Level solvability | Breadth-first solver over every setting of every piece (scratch script using `beam.ts` + `levels.ts`) | Room 1: 16 states, 1 solution, minimum 4 = par. Room 2: 1024 states, 8 solved states, minimum 6 = par. Neither room starts solved. |
| Play-through in a browser | Playwright + headless Chromium (SwiftShader WebGL) against `vite preview` of `dist/`, 960x540, keyboard only | Passed on the final build. Play reaches room 1. F turns (Turns 1). G undoes (the beam goes back). E restarts ("Room reset"). G undoes the restart. Choosing pieces with S/D/W and turning them opens room 1 ("Unlocked in 5 turns. It can be done in 4."). Room 2 loads after the pause and is opened in 6 turns ("As few as it can be done"). The end screen shows "Every lock is open", score 1,960, and 2 of 2 rooms. |
| Console | Same run | No page errors. Warnings only: autoplay ("AudioContext was not allowed to start" before the first click; the kit resumes it) and three's `PCFSoftShadowMap` deprecation, which comes from the kit's renderer setup. |
| Phone layout | Same harness, 390x844 with touch, mouse click on Play | The first room renders with the objective at the top, the counters along the bottom, and the board fitted between them (screenshot checked). The 844x390 side view timed out taking a screenshot under SwiftShader, so it was **not observed**. |
| Design probe | `node .imd/reads/skills/design-critic/scripts/taste.mjs --out test/scratch/taste` (Playwright installed outside the repo; SwiftShader flags added through a shim) | **Did not complete.** The `render` check failed with `page.screenshot: Timeout 30000ms exceeded`, because the probe's emulated-mobile screenshots time out while the WebGL canvas renders continuously in software. Its 390-wide first-screen shot was saved and checked: the title "LOCKS FRFR", the one-line tagline, the briefing and the **Play** button are all on the first screen, with the room visible behind them. No other probe check produced a result. |

Not performed: the probe's measured checks (type scale, overflow, share-tag reading at 320/390/1440), a real phone, a real controller, a screen-reader session, native browser zoom, and frame-rate measurement on real GPU hardware. SwiftShader frame rates say nothing about real performance.

### Better Interface review (pinned guide, six domains)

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

1. **MEDIUM, writing/accessibility:** the controls were named only on the kit's Controls screen (`src/game/index.ts`, `update`). **Fixed:** when the first room opens, the game now names the controls in the player's own device terms (keyboard, touch or controller) next to the room note. Rechecked in the final play-through: the HUD showed "Arrows or WASD choose a piece. F or click turns it, G undoes, E restarts the room…".
2. **MEDIUM, colors/UI:** mirrors rendered black, and the room was too dark to read (first desktop screenshot; `src/game/stage.ts`). **Fixed:** added a generated `RoomEnvironment` reflection, raised the hemisphere and key lights, and gave the lock a teal beacon that is always on (`src/game/room.ts`). Rechecked on screenshots.
3. **MEDIUM, UI:** the phone (low quality, no bloom) rendered dim (`src/game/index.ts:30`). **Fixed:** exposure is 1.5 on `low` quality. Not re-screenshotted after the fix.
4. **MEDIUM, interaction:** the picker jumped to steep diagonal pieces before the piece straight ahead (`src/game/picker.ts`, `neighbour`). **Fixed:** steep candidates now score much worse. Rechecked: the full room 2 path chooses the expected pieces.
5. **LOW, layout, open:** on an upright phone the room is limited by the screen's width, so it is drawn fairly small.
6. **Out of scope:** the kit's title tagline uses small tracked capitals (the probe's rule), from the protected `src/platform/shell.css`.

**Completion: incomplete in two checks, otherwise complete for the stated scope.** The game builds, typechecks, and plays from Play to the end screen. The design probe did not complete, and the short phone view was not observed, both because of the headless software-GL limits recorded above.
