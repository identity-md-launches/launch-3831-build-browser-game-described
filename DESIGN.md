# LOCKS FRFR: design

LOCKS FRFR is a calm 3D light puzzle. Each sealed room is lit by a single lantern. Across eight rooms the player turns mirrors, prisms and splitters, tints the beam with coloured glass, and keeps eyes lit to hold doors open, until every lock in the room is lit. The look is a dark stone hall at night: one warm beam of light, cool moonlight from above, and a teal glow on the lock. Everything is generated in code.

The game runs inside the protected Tokies kit. The kit (`src/platform/**`, `index.html`) owns every page element: the title, pause, settings, controls and end screens, the HUD read-outs, the touch buttons, and their fonts and CSS. The game supplies the 3D world, the text and three theme colours. This document covers both parts, and says which one owns each rule.

## Colors

Theme colours for the kit's screens are in `src/game/index.ts` (`gameDefinition.theme`):

| Role | Value | Used for |
| --- | --- | --- |
| `accent` | `#ffc46b` | Primary button, tagline, objective bar (kit CSS `var(--accent)`) |
| `ink` | `#f6ecdc` | Text on the kit's screens and HUD |
| `surface` | `#15121a` | Panel and page surface |

Contrast, computed from these hex values with the WCAG formula (not measured on screen): ink on surface is 15.84:1, accent on surface is 11.79:1, and surface text on the accent button is 11.79:1.

Scene colours (all in `src/game/stage.ts` and `src/game/room.ts`):

- The hall: background and fog are `0x0b0a0d`. The floor uses the flagstone texture tinted `0x6a6460`.
- Light: hemisphere `0x9fb2d4` over `0x3a2b20`, a cool key light `0xc8d8ff` that casts shadows, and a warm fill `0xffb27a`.
- Beam (the main colour in play): white-gold core `0xfff1cf` inside an additive amber sleeve `0xffa645`. The lantern is `0xffd38a` / `0xffb347`.
- Goal: the lock's keyholes, beacon and light are teal, `0x6fe3c4`. Teal is used for the goal and nothing else.
- Selection: the cursor brackets are cyan, `0x7fe3ff`. Cyan is used for the player's selection and nothing else.
- Pieces: brushed brass (a canvas texture), silver mirror faces `0xe8f0ff`, and pale blue glass prisms `0x9fd8ff`. A piece's accent glows amber `0xffc46b` while the beam touches it.
- Light hues (`HUE_CORE` / `HUE_GLOW` in `src/game/room.ts`): white `0xfff1cf` / `0xffa645` (the lantern's own), red `0xffd0c4` / `0xff3b2a`, green `0xd6ffd8` / `0x34e86a`, blue `0xd4e2ff` / `0x3d7bff`. A beam segment takes the hue it carries; a spark at a dead end takes it too.
- Coloured glass: a translucent block in its hue (opacity 0.55) between two brass rims. Coloured locks carry a band of their hue; a plain lock glows teal `0x6fe3c4`.
- Splitters: a pale half-silvered pane `0xcfe9ff` (opacity 0.45) between two brass posts, with a cyan `0x8fd8ff` top bar that glows when lit.
- Doors: dark iron bars `0x3c3640` that glow teal as they sink. Eyes: a brass floor ring with a dark crystal that glows teal and spins while lit.

Rule: warm means light, teal means the goal, cyan means the player's choice. Do not give a fourth meaning to one of these hues.

## Typography

The kit's stylesheet `src/platform/shell.css` (protected) sets all type. The game cannot change fonts. What it does control is its text, which follows these rules:

- Room names are short title-case nouns ("The Antechamber", "The Prism Hall"). The objective reads `<Room>: light the lock`.
- A room's note (`LevelDef.note` in `src/game/levels.ts`) is one plain sentence about the room's new idea.
- Feedback uses `kit.hud.say` and states facts with numbers: "Unlocked in 6 turns. As few as it can be done."
- Counters are `Room` (`n of N`), `Turns` and `Fewest`. The kit shows numbers in tabular figures.

## Layout

- The camera is fixed (`fitCamera` in `src/game/index.ts`). It looks down at 58 degrees from the south. Every frame it fits the whole room, walls included, into `kit.hud.layout().free`, the part of the view the kit's HUD leaves clear. `camera.setViewOffset` centres the room in that free area, so the objective, counters, notices and touch buttons never cover the board, whether the view is wide, upright or short.
- Wide view: the room sits in the middle. The objective is top left and the counters bottom right (both placed by the kit).
- Upright phone: the room's width decides its size, so it fills the screen width between the objective and the counter row. Small rooms are drawn small on narrow phones. That is a known limitation.
- The game draws nothing on `kit.hud.canvas`. All read-outs use the kit's own pieces.

## Elevation & Depth

Depth comes from real 3D: shadow-casting walls, pillars and pieces (shadows are off on `low` quality); fog that fades the hall into the dark; and bloom on bright things at medium and high quality (`render` in `index.ts`). A generated `RoomEnvironment` at intensity 0.28 gives metal and glass something to reflect. The kit's panels are flat surfaces drawn by its CSS.

## Shapes

- The board is a square grid, one flagstone per cell. Low brick walls run round the edge, and brick pillars (with stone caps) stop light.
- Every turnable piece sits on a round brass turntable. That one shape means "this can be turned".
- A mirror is a framed, double-sided silver panel with a small gem on top.
- A prism is a triangular glass block. One face is a bright amber panel, and an amber arrow on the turntable points out of it.
- The lantern is a brass post with a cage and a hood. A brass collar shows which way it shines.
- The lock is a brass padlock on a brick plinth. When the beam reaches it, its shackle lifts and turns.

## Components

| Component | Source | Notes |
| --- | --- | --- |
| Beam tracer | `src/game/beam.ts` (`trace`, `bend`, `filtered`) | Pure logic with no Three.js. Directions are 0 east, 1 south, 2 west, 3 north. A mirror has 2 settings (`/`, `\`). A prism has 4 (the way its bright face looks) and swallows light that arrives on that face. A splitter has 2 and sends light both straight on and turned, so a trace is a set of coloured segments. Glass tints white light and stops other colours. Doors open only if every eye is lit with them shut and stays lit with them open. |
| Room data | `src/game/levels.ts` (`LEVELS`, `parseLevel`) | Eight rooms drawn as text: `.` floor, `#` pillar, `L` lantern, `K` lock (colour from `locks`), `/` `\` mirrors, `e s w n` prisms, `Z` `N` splitters, `R G B` glass, `D` door, `o` eye. `par` is the fewest turns, checked by a solver; each room's solution is a comment beside it. |
| HUD | `src/game/index.ts` (`goalFor`, `metersFor`, `countersFor`, `retrace`) | Objective "Room N: light the red lock"; meters `Lock lit`/`Locks lit` and `Door open`; counters Room, Turns, Fewest, Score; notices for doors, half-lit rooms, wrong colours and undo. |
| Feedback | `src/game/room.ts` (`placeBeam`, `update`) | A turned piece hops and flashes (`kick`); new light runs out from the lantern at 34 cells a second (instant with reduced motion); locks glow while lit; doors sink; eyes spin. |
| Room view | `src/game/room.ts` (`buildRoom`) | Builds the floor, walls, pieces, lantern, lock and beam for one board. Pieces ease toward their target angle. `dispose()` frees each room before the next is built. |
| Stage | `src/game/stage.ts` (`buildStage`) | Things every room shares: lights, the hall, dust, shared materials and the cursor. |
| Picker | `src/game/picker.ts` | Move or look jumps the cursor to the nearest piece in that direction. One key press makes one hop, and holding repeats after 0.34 s and then every 0.17 s. |
| Sound | `src/game/audio.ts` | A drone, air and a beam hum that rises as the beam travels further. Effects: select, turn, turn back, undo, restart, nothing-to-do, unlock, win and enter. |
| Textures | `src/game/textures.ts` | Flagstone, brick, brass and glow, drawn on `kit.canvas2d`. |

Actions: `primary` Turn, `jump` Turn back, `secondary` Undo, `use` Restart room. Undo takes back one turn or one restart. Restart can itself be undone. The `Turns` counter is stored with each undo step, so undo gives turns back and a restart sets the count to 0. Turn and Undo act on release, and a hold that moved the ring is cancelled. The beam is placed as soon as it is traced (`setBeam` calls `placeBeam`), so it shows at once with reduced motion.

## Do's and Don'ts

- Do add a room by appending a `LevelDef` to `LEVELS`. Run the solver and set `par` to the minimum it reports. Each room must start unsolved.
- Do keep each new mechanic in `beam.ts` as a pure rule first, then give it a shape in `room.ts`.
- Do keep the meaning of each hue (warm light, teal goal, cyan selection) and the turntable as the sign that a piece turns.
- Don't add timers, move limits or failure states. Undo must reach every earlier state of the room.
- Don't draw on `kit.hud.canvas` without placing it from `kit.hud.layout()` every frame.

## Stage 3 additions (final source)

**Hall** (`src/game/stage.ts`, `placeHall`): 10 broken fluted columns (`CylinderGeometry` with 16 flutes pushed into the vertices, 0.55 to 1.35 high, textured with `columnTexture` tinted `0xb8aa9a`), placed again for each room's size on the north, east and west sides only, so none stands between the camera and the board. Short columns drop their capital beside them. Rubble: 24 (`low`) or 48 dodecahedra. Two braziers stand at the near corners: iron `0x2c2626`, coals emissive `0xc2360a`, a flame sprite `0xff8a30`, and a point light `0xff7a30` above `low`. There are three moonlight shafts `0x9fb8ff`, additive at opacity 0.035, along the key light's direction. The near room wall is a kerb at 0.32 of the wall height.

**Effects** (`src/game/effects.ts`): two pooled additive point clouds (sparks 0.09 and puffs 0.42 in size; 400/120 on `low`, 900/260 otherwise) and 12 pooled floor rings. Colour roles stay as above: gold `0xffc46b` for a turn and the unlock, cyan `0x7fe3ff` for selection, undo and restart, teal or the lock's hue for locks, eyes and doors, dust `0x8a7660` for stone moving, and red `0xff4a3a` for a refused colour. The unlock briefly raises tone-mapping exposure by up to 60 percent (not with reduced motion).

**Motion:** a room sinks 1.5 units over 0.7 s when solved, and the next rises over 0.8 s with an ease-out. Both are off with reduced motion.

**Sound:** a drone with a root per room (`ROOM_ROOTS`), random wind gusts, and music-box bells on a minor pentatonic scale (`SCALE`) through a low-pass, echo and reverb. Every 0.75 s a bell plays with a chance of 30 to 65 percent that rises with the beam's reach; every 0.32 s once the room is open.

**Responsive behaviour (checked at 1280x720, 390x844 and 844x390):** the kit places the objective, meters, counters, notice and touch buttons. The camera fits the room into `layout().free` every frame, so the board sits above the touch buttons on an upright phone and to the left of them on a phone on its side. The game draws nothing on `hud.canvas`.
