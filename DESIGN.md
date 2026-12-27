# Visual and art design guide

## Use the existing visual language

- Use this guide with [AGENTS.md](AGENTS.md). Treat **(proposed)** items as recommendations, not established tooling or standards.
- Match the pixel-art medieval island/trading-table presentation visible in [gameplay](docs/screenshots/gameplay.png), [lobby](docs/screenshots/lobby.png), and [multiplayer](docs/screenshots/multiplayer.png).
- Use warm parchment, timber frames, dark maritime panels, gold accents, stepped silhouettes, and small environmental details. Preserve the inviting voyage/exploration tone suggested by the ship, compass, castle, and “Captain’s desk” UI.
- Distinguish the flat, pointy-top board with elevated cottage/city sprites from the scenic landscape illustrations in the lobby. Do not impose one isometric projection on both. The optional isometric board view has its own section below; the flat board stays the default.
- Use the checked-in art as the reference. Do not attribute a named external game/artist inspiration beyond the repository's stated Catan-style gameplay; no art brief or reference provenance is checked in.
- Preserve mixed rendering: code-defined pixel grids compiled into SVG paths plus imported PNG portraits/card faces/landscapes. Do not describe all art as a spritesheet.

## Palette and semantic roles

Use `apps/web/src/lib/ui/tokens.css` as the shared palette source; resolve letter indices through `sprites/art.ts: ink`. Use the following terrain tuples in **base / shade / light / bright** order from `sprites/terrain.ts`; they are not single flat tile fills.

| Resource → terrain | Exact swatches                                | Role/source                       |
| ------------------ | --------------------------------------------- | --------------------------------- |
| Wood → forest      | `#2e6545` / `#173d37` / `#478752` / `#75a45a` | Forest ground, trees and texture  |
| Brick → hill       | `#cc6b43` / `#a44338` / `#e89362` / `#c99961` | Clay ground and rock/kiln patches |
| Sheep → pasture    | `#75a45a` / `#478752` / `#adc36e` / `#fff0cc` | Grass, sheep and meadow details   |
| Wheat → field      | `#bd843c` / `#946039` / `#f5ce70` / `#fff0cc` | Grain rows and warm soil          |
| Ore → mountain     | `#4d6570` / `#34313b` / `#82959b` / `#d8e4d9` | Rock and snowy peaks              |
| Desert             | `#c99961` / `#bd843c` / `#e8c893` / `#fff0cc` | Sand and cactus/skull details     |

| Token/use                     | Exact value(s)                                         | Apply in                                                                                         |
| ----------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Ink/background; shadow        | `#17232a`; `#34313b`                                   | Outlines, page ground, pixel shadows                                                             |
| Bark / wood / tan             | `#513427` / `#946039` / `#c99961`                      | Frames, roads, harbor wood, token edges                                                          |
| Paper / ivory                 | `#e8c893` / `#fff0cc`                                  | Parchment, tokens, primary text                                                                  |
| Gold / amber                  | `#f5ce70` / `#bd843c`                                  | Primary buttons, selected/focus accents, score, highlights                                       |
| Red / clay / coral            | `#a44338` / `#cc6b43` / `#e89362`                      | Hot 6/8 token text, errors/frame, robber instruction strip                                       |
| Pine / forest / leaf          | `#173d37` / `#2e6545` / `#478752`                      | Vegetation and resource card grounds                                                             |
| Grass / lime                  | `#75a45a` / `#adc36e`                                  | Vegetation highlights and green player                                                           |
| Slate / stone / snow          | `#4d6570` / `#82959b` / `#d8e4d9`                      | UI lines, ore, white player                                                                      |
| Deep / ocean / surf / foam    | `#14383f` / `#20565a` / `#367b78` / `#77aba0`          | Board sea, coast strokes, waves, smoke/highlight details                                         |
| Violet / skin                 | `#665572` / `#e4ad7f`                                  | Card/portrait art                                                                                |
| Page / panel / raised         | `#111c22` / `#1c2c32` / `#24383d` / `#2c4449`          | `--bg`, `--panel`, `--panel-2`, `--panel-3` (button faces); `--surface-sunk` `#0d171c` for wells |
| Text / muted / faint / danger | `#fff0cc` / `#b9c5ba` / `#8fa19d` / `#ffab99`          | Body text, secondary text, tertiary labels, rejection alerts                                     |
| Modal backdrop                | `#0a1419d9`                                            | `ui/PixelModal.svelte` (includes alpha)                                                          |
| Valid placement               | Ivory dots/dashes; gold on hover/focus                 | `board/Board.svelte`; no dedicated green “valid” token                                           |
| Invalid placement             | No target overlay; danger alert on rejection           | `Board.svelte`, `components/GameTable.svelte`; no red invalid-cell overlay                       |
| Selected player               | Foam border, ivory outline, other pieces opacity `.42` | `PlayerRail.svelte`, `Board.svelte`                                                              |
| Robber target                 | `#f5ce7015` fill → `#f5ce7044` hover, gold stroke      | `Board.svelte`; dark robber grid, ink shadow ellipse `.46`                                       |

Use these player colors from `tokens.css`; preserve pattern-mode overrides from `app.css` and marks from `ui/presentation.ts`/`sprites/pieces.ts`.

| Player                   | Default   | Pattern mode | UI mark; board mark |
| ------------------------ | --------- | ------------ | ------------------- |
| Red                      | `#dc735e` | `#e88678`    | ◆; diamond          |
| Teal                     | `#43bcba` | `#59d3d5`    | ◒; horizontal bar   |
| Purple                   | `#b18bd4` | `#d3a5e4`    | ⬟; pentagonal mark  |
| Orange                   | `#ebaa56` | `#e8bc53`    | ▲; triangle         |
| Green                    | `#adc36e` | `#9cd0a0`    | ✚; cross            |
| Blue                     | `#7196e1` | `#91abef`    | ●; wide rectangle   |
| White (legacy-supported) | `#d8e4d9` | `#f4f2dd`    | ■; tall rectangle   |
| Brown (legacy-supported) | `#c99961` | `#bb9fdb`    | ✦; diagonal squares |

- Derive piece highlights/shadows with `pieceStyle`: mix the player color at 64% with ivory/ink. Do not replace these with unrelated fixed colors.
- Preserve the specialist knight/crown swatches in `tokens.css` (including outline `#030a12`, visor `#18d3d9`, crown gold `#f9e153`); consult that file for their complete light/shadow/jewel ramps.
- Do not assume PNG pixels are restricted to CSS swatches: raster artwork has its own colors; `IslandScene.svelte` also uses literal overlay colors such as `#7fc5c5`, `#8ed9d3`, `#0d404b`, and `#ffe89f`.
- Do not claim a `.gpl`, `.aseprite`, or other palette file exists. Use the CSS/TypeScript palette mapping; none of those palette/source-art formats is checked in.

## Sprite inventory and placement specifications

Read paths below relative to `apps/web/src/lib/`. Treat dimensions as logical grid/viewBox units unless explicitly labeled PNG pixels. Use top-left SVG coordinates by default: there is no shared pivot metadata. Preserve the caller offsets for board placement.

| Asset                         | Dimensions; poses/frames                                 | Anchor/pivot and display                                                                                                                                                      | Source / naming                                                                                                                                                                                           |
| ----------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Six terrain hexes             | 48×56; 3 static variants each                            | Center on hex; stretch to `√3R × 2R`, clip to polygon                                                                                                                         | `sprites/terrain.ts`; `terrains[terrain][abs(q*2+r)%3]`                                                                                                                                                   |
| Number tokens                 | Outer face 38×36; static, no desert token                | Translate `(0,3)` from hex center; number slot 26×14 at `(-13,-9)`                                                                                                            | `board/HexTile.svelte`; inline paths + `PixelWord`                                                                                                                                                        |
| Road, HUD icon                | 16×7; 1                                                  | Top-left; scale varies by caller                                                                                                                                              | `sprites/art.ts`; `road`                                                                                                                                                                                  |
| Road, board span              | Dynamic; 1 generated grid per geometry                   | Endpoints `a,b`; 2-unit raster grid, stepped per column or row; cobbled in the owner's color, lit from the top left; joints are mitered                                       | `sprites/pieces.ts`, `PixelSpan.svelte`; `kind="road"`                                                                                                                                                    |
| Settlement                    | 20×22; 1 base + CSS details                              | Vertex origin; sprite `x=-17,y=-26,scale=1.7` (34×37.4)                                                                                                                       | `sprites/art.ts`, `BuildingSprite.svelte`; `settlement`                                                                                                                                                   |
| City                          | 30×29; 1 base + CSS details                              | Vertex origin; `x=-25,y=-36,scale=1.7` (51×49.3)                                                                                                                              | Same files; `city`                                                                                                                                                                                        |
| Robber                        | 16×15; 1 base + CSS motion                               | Hex origin; `x=-17,y=-25,scale=2.2` (35.2×33)                                                                                                                                 | `sprites/art.ts`, `board/Board.svelte`; `robber`                                                                                                                                                          |
| Harbor deck                   | 20×15; 1                                                 | Dock origin; `(-18,-15)` at 1.8×                                                                                                                                              | `sprites/art.ts`, `HarborSprite.svelte`; `harborDeck`                                                                                                                                                     |
| Ship / claimed ship / mooring | 15×13 / 15×13 / 7×6; 1 each                              | Ship berth offset depends on seaward vector; ship `(-13,-18)` at 1.75×; mooring 1.3×                                                                                          | Same files; `ship`, `harborShip`, `mooring`                                                                                                                                                               |
| Harbor assembly               | Dynamic connectors; 48×54 sign                           | `dock` + two land vertices; sign shows the resource card art (or five resource colors and `?` for any resource) above a large ratio; frame and pennant take the owner's color | `HarborSprite.svelte`, `resourceFaces.ts`                                                                                                                                                                 |
| Dice                          | 16×16; 6 distinct value faces                            | Two 24×24 displays at 1.5×; 5px gap                                                                                                                                           | `sprites/art.ts: die`, `components/Dice.svelte`; `dice1`…`dice6`                                                                                                                                          |
| Resource icons                | 16×16 each; 1                                            | Default top-left, usually 2× unless caller overrides                                                                                                                          | `sprites/art.ts`; `wood`, `brick`, `sheep`, `wheat`, `ore`                                                                                                                                                |
| Resource card faces           | Wood 40×28; brick 32×32; sheep 40×32; wheat/ore 16×16    | Base + 2 idle poses/overlays; viewBox at origin                                                                                                                               | `sprites/art.ts: resourceCardArt`, now only previewed on `/dev/sprites`; sheep image `sprites/wool-reference.png` (218×174 PNG)                                                                           |
| Resource card illustrations   | 54×42 PNG each, full-bleed in the card window            | `object-fit: cover` (desktop hand: `contain`), pixelated scaling                                                                                                              | `sprites/resources/{lumber,brick,wool,grain,ore}.png`, used by `ResourceCard.svelte`; straightened crops of the owner's 2026-11-27 pixel-style mockup (2208×480), averaged down to 54×42, about 7 KB each |
| Resource card widget          | 66×72 CSS px; mobile 52×64                               | Centered art, 4px padding (mobile 3px); count badge bottom-right                                                                                                              | `components/ResourceCard.svelte`; labels Lumber/Brick/Wool/Grain/Ore                                                                                                                                      |
| Development icons             | 16×16; 1 per type                                        | Default top-left                                                                                                                                                              | `sprites/developmentGrids.ts`; `devKnight`, `devRoad`, `devPlenty`, `devMonopoly`, `devVictory`                                                                                                           |
| Development faces             | 180×126 PNG each → 40×28 logical; base + 2 overlay poses | Card viewBox at origin; `DevelopmentArt` renders at 2× inside 76px-high well                                                                                                  | `sprites/development/{knight,road,plenty,monopoly,victory}.png`, registration in `art.ts`                                                                                                                 |
| Card backs                    | 10×11; 1 each                                            | Top-left, caller scale                                                                                                                                                        | `sprites/art.ts`; `back`, `devBack`                                                                                                                                                                       |
| “Any card” icon and face      | 10×12; 54×42; 1 each                                     | Top-left, caller scale; the face fills a resource-face frame                                                                                                                  | `sprites/art.ts`; `anyCard`, `anyCardFace`                                                                                                                                                                |
| Portraits                     | 144×144 PNG each → 16×16 logical; 1                      | Top-left; PlayerRail uses 2.5×                                                                                                                                                | `sprites/portraits/{red,teal,purple,orange,green,blue}.png`; `portrait-<color>`                                                                                                                           |
| Lobby landscapes              | 1024×572 PNG each; 1 + CSS/SVG overlays                  | Crop with per-scene `focus`; motion coordinates 256×143                                                                                                                       | `sprites/scenes/{archipelago,golden-fields,timber-creek,shepherds-vale,snowbound-peaks,clay-canyon}.png`, `landscape.ts`, `IslandScene.svelte`                                                            |
| PWA icons                     | 192×192; 512×512; maskable 512×512 PNG                   | Use manifest purpose/dimensions; no animation                                                                                                                                 | `apps/web/static/icons/catan-{192,512,maskable-512}.png`                                                                                                                                                  |

- Use icon names from `SpriteName` in `sprites/art.ts`, not arbitrary filenames in components.
- Use remaining action/status grids as defined: `crown` 16×11, `knight`/`monopoly` 16×14, `hourglass` 11×12, `pause`/`resume` 7×7, `compass`/`menu` 13×13, `book` 15×11, `army` 15×9, `longestRoad` 15×8, `sparkle` 9×9, `smoke` 9×6. Treat these as single base drawings.
- Preserve icon padding at the component level: buttons use an 8px gap and 1.25× icons; modal icon wells are 52px wide/minimum 48px high with 2.5× icons. Do not invent one uniform icon box for differently sized grids.
- Treat `developmentGrids.ts`'s “sprite atlas” comment as ambiguous: no packed atlas image, atlas metadata, tilemap, or atlas-generation command exists in the tracked tree.

## Animation and feedback mapping

Use CSS animations with stepped timing; do not introduce a global sprite FPS/state-machine contract. Use the motion tokens `--dur-1/2/3` and `--step-2/4`. Route changes use a stepped View Transitions cross-fade (`routes/+layout.svelte`), skipped under reduced motion. Read the event sequence in `components/GameTable.svelte`; its transient events drive the board, while persistent state drives resting art.

| Trigger/state           | Existing mapping and timing                                                                                                                                                       | Source                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Card idle               | Base plus two poses/overlays in a 7s `steps(1,end)` loop; changes near 82%, 88%, 94%                                                                                              | `sprites/PixelSprite.svelte`                               |
| Hover/focus/pressed     | Button rise −2px and brightness 1.16; press +2px; card rise −4px; legal-target ghost opacity `.9`                                                                                 | `app.css`, `ResourceCard.svelte`, `Board.svelte`           |
| Settlement/city build   | 460ms/4-step drop and bounce; city upgrade 520ms/9 steps; two sparkles 600ms `steps(4,end)`                                                                                       | `BuildingSprite.svelte`                                    |
| Road/pier construction  | 380ms `steps(8,end)` directional clip reveal                                                                                                                                      | `PixelSpan.svelte`                                         |
| Building idle           | Chimney 1.6s/4 steps; window/flag 2.4s/2 steps                                                                                                                                    | `BuildingSprite.svelte`                                    |
| Piece glow              | Still 80% ivory halo (`drop-shadow` 1.25px + 4.5px) on placed settlements and cities (`--piece-glow`); fainter on the robber (`--robber-glow`); none on placement ghosts          | `tokens.css`, `BuildingSprite.svelte`, `Board.svelte`      |
| Dice roll               | Two dice are thrown over the map and settle at `DICE_SETTLE_MS` (620ms); the total plate lands in 260ms/5 steps and clears after 1100ms; the header dice tumble on the same clock | `effects/DiceToss.svelte`, `Dice.svelte`                   |
| Resource production     | After the dice settle: 950ms tile flash, token bounce, cheering buildings, and one card flight per earned card; clear production at 1300ms                                        | `Board.svelte`, `HexTile.svelte`, `effects/`               |
| Build dust              | Three rings and two dust puffs; clear built event at 1800ms                                                                                                                       | `Board.svelte`, `GameTable.svelte`                         |
| Robber move/idle        | 660ms three-bound stride, 560ms violet impact; idle 800ms/2-step bob; stomps when his own number is rolled; the steal dialog waits 850ms                                          | `Board.svelte`, `GameTable.svelte`                         |
| Harbor claimed/idle     | Ship 2.4s/3-step alternate bob; pennant 800ms/2 steps; ratio gain 650ms/5 steps; dust 450ms/4 steps                                                                               | `HarborSprite.svelte`                                      |
| Legal/active indicator  | Target pulse 1.2s/2 steps; the active seat leans out with a pennant and the screen rim takes that player's color (gold on your turn)                                              | `Board.svelte`, `PlayerRail.svelte`, `GameTable.svelte`    |
| Entry/error/card notice | Panel entry 300ms/5 steps; error shake 240ms/4 steps; a drawn development card turns over in 620ms/9 steps, notice lasts 2800ms                                                   | `app.css`, `effects/DevReveal.svelte`                      |
| Cards changing hands    | 620ms arc from tile, seat, hand, or bank to the owner; the hand counts a card when it lands; `±n` chips 1.25s                                                                     | `effects/flights.ts`, `FlightLayer.svelte`, `Delta.svelte` |
| Your turn/robber        | 1.5s banner sweep across the map                                                                                                                                                  | `effects/Splash.svelte`                                    |
| New game                | Tiles drop in, then coast, harbors, and robber surface (about 1.6s)                                                                                                               | `Board.svelte`                                             |
| Ocean/particles         | Board tide 7.2s/18 steps; leaves 4.8s/6 steps; honor particle setting on board                                                                                                    | `Board.svelte`                                             |
| Lobby scenery           | Rotate six scenes every 12s while visible and motion enabled; sea 7.2s/88 steps; wheat sway 3s/3 steps and ripple 5.8s/65 steps                                                   | `LobbyShell.svelte`, `IslandScene.svelte`                  |

- Preserve OS `prefers-reduced-motion` and `[data-motion='reduced']`: disable transitions/animations; skip dice tumble delay; launch no flights, dice toss, or banners; hide board particles/dust; show production lighting statically at opacity `.3`.
- Keep every infinite board loop on a shared 400ms step grid (step length and delays are multiples of 400ms). `board/stepLoops.ts` pauses every infinite board loop and advances it once per grid boundary (loops on a `data-quick-loop` element move 30 times a second; keep those few and small), so the board restyles and repaints a few times a second. Running SVG loops otherwise restyle the whole board every frame and kept a throttled phone CPU ~80% busy while idle.
- Do not conflate the particle checkbox with all motion: `settings.particles` gates board leaves; lobby particles currently follow motion suppression, not that checkbox.
- Keep sprite changes stepped. Travel across the screen (`FlightLayer.svelte`) is the one exception: it is eased so a card stays easy to follow.
- Plan card flights only from redacted `GameView` data in `effects/flights.ts`. Cards the viewer cannot see fly face down. Give any new source or destination a `data-anchor`; a flight without a visible anchor is skipped.
- Keep animation cosmetic: never postpone rule resolution or online authority until a visual finishes.

## Board geometry, layering, and input

- Use pointy-top hexes of radius `R=62` SVG units: width `√3R ≈107.39`, height `124`, horizontal neighbor spacing `√3R`, row spacing `1.5R=93`; use shared edges with no extra logical tile gap.
- Use axial `(q,r)` in `packages/game-engine/src/board/topology.ts`; center world positions as `x=√3(q+r/2-centerX)`, `y=1.5(r-centerY)`, then multiply by `R` in `Board.svelte`.
- Keep preset row strings in odd-row offset form (`board/presets.ts`); convert them through engine topology. Do not treat screen pixels as stable hex IDs; preserve generated vertex/edge adjacency.
- Keep the canonical classic topology at 19 hexes/54 vertices/72 edges/9 ports; support expanded 30-hex 5–6-player boards and varying custom map sizes (`engine.test.ts`, presets). Do not hardcode 19 for every map.
- Preserve SVG draw order: waves/grid → coastline shadows → hex terrain/tokens → harvest light → harbors → roads → buildings → build smoke → robber → ambient leaves → robber/road/vertex input overlays.
- Use DOM draw order, not entity z-depth sorting (the isometric view is the exception). Keep controls/notices/trade popup at `--z-controls:5`, dialogs at `--z-overlay:40`, and modal top-layer behavior.
- Preserve legal vertex 28×28 transparent hit regions and road 26-unit transparent strokes. Show ghosts only on hover/focus; do not cover targets with decorative pointer events.
- Keep pan/zoom in `Board.svelte`: zoom 1–3.5, drag/pinch/wheel, arrow-key pan and Home reset. Preserve CSS-zoom compensation and suppress clicks after a drag.
- Keep `Board` keyed by game ID: its static geometry snapshot avoids local Immer-frozen topology/reactivity conflicts.

## Isometric board view

An optional view of the same board, switched with the block button beside the zoom controls or in Settings (`settings.isometric`, off by default). Code lives in `board/iso/`, pictures in `sprites/iso/`, and the art source in `apps/web/art/iso/`.

- Keep rules, legal targets, events, pan/zoom and labels in `Board.svelte`; `IsoScene.svelte` only draws them. A new board feature needs both views, with the same ARIA labels and `data-anchor`s.
- Project flat board points with `project` from `board/iso/projection.ts`: true isometric elevation (35.26°), so `y` shrinks by `√(1/3)` and `x` stays. Ground is 12 units above the sea.
- Sort standing art from far to near by its ground point. Numbers are the exception: they are drawn over a building on the tile's near corner so every number stays readable. The robber stands beside a number.
- Load the view on demand (`import('./iso')`) and show it only once its pictures are decoded; keep the flat map if they cannot be fetched.
- Build tiles, pieces and scenery as voxel models (1.5 units per voxel) from `tokens.css` swatches. `bake.ts` path-traces them at 3 px per unit, once by day and once at dusk, into 256-color PNGs plus `frames.json` placements. Run `pnpm art:iso` for everything (about 30 seconds) or `pnpm art:iso city` for matching names; commit the output.
- Draw the owner's color as a tint path under the baked light, so all colors share one picture. Keep the shape marks in pattern mode.
- Set placed settlements and cities off from the busy ground with a thin, slightly see-through ivory rim and a faint ink edge (`outlined` on `IsoSprite.svelte`; the `rim` path in `frames.json`). The rim glows and dims smoothly over 2.8s, each building offset from the others, and holds still with reduced motion. It follows walls and roof only, never the shadow, and placement ghosts have none. Do not use the flat view's `--piece-glow` here: it is too faint on this terrain. Keep player-colored roofs off barns and other scenery.
- The sea is a WebGL canvas behind the SVG (`sea.ts`) at about 10 frames a second in 1.5-unit pixels: it reads the coast from a distance texture for shallows and foam. Without WebGL the scene draws plain depth rings. Ships, clouds and gulls (`IsoLife.svelte`) follow the particles setting.
- Reduced motion holds the sea still, hides sailing ships, clouds, gulls, smoke, dust and beams, and skips the entrance.
- End the entrance once it has played (`arriving`). It delays everything standing on the island, so leaving it on would hide each new building for a second.

| Trigger                 | Isometric mapping and timing                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| New game or view switch | Short tilt, then tiles rise from the sea centre-out (620ms each) and pieces settle on them by 1300ms                                    |
| Resource production     | Tile hops twice, a shaft of light and motes rise 1.15s, producing buildings hop                                                         |
| Build                   | Building falls 560ms and bounces, road 420ms; three rings in the builder's color and four puffs of dust                                 |
| Robber                  | 700ms in three bounds, violet impact; stamps when his own number is rolled                                                              |
| Idle                    | Mill sails 2.4s/6 frames, chimney smoke 1.6s, moored ships 3.2s, all on the shared 400ms grid; building rims 2.8s at 30 frames a second |

## UI composition and control states

- The map fills the window in `components/GameTable.svelte`; everything else floats over it on `.plate` surfaces: turn banner and dice on top, seats and ledger left, Captain's desk (log and bank) right, hand and actions along the bottom. Keep the open `.stage` area measured and passed to `Board` as `insets`, so the island is fitted between the panels.
- On laptop windows (1041–1360px at compact scale, up to 1500px at standard) draw the table at `zoom: .9` so the hand and actions stay on one row. Larger scales keep their size.
- At 1040px collapse the seats into a strip and move Settlers and Log & build costs into modal drawers; adapt to phones at 670px and to landscape phones at 520px height. Preserve minimum HTML width 320px.
- In the compact layout (1040px and narrower), keep the ship, table name or room code, and status on one nameplate as tall as the header buttons, underlined in the active player's color.
- Show turn ownership in the seat pennant, the screen rim, and the turn banner (parchment for your move, dark while waiting); use coral during the viewer's robber move.
- Keep five resource cards in `Hand.svelte`, upright and evenly spaced, with the development-card stack set apart beside them in the same frame (the illustrated face of the top card, playable first, or a violet compass card back when empty); show the whole picture with the name and a large count below it, never on top of it, and dim the whole card when none are held; VP, award races, and remaining pieces live in `Ledger.svelte`. Keep private values sourced from `view.me`.
- Use `ActionBar.svelte` for legal roll/end-turn actions and build-mode toggles; use disabled build/buy controls and cost tooltips rather than unactionable placement targets.
- Use `TradePanel.svelte`'s Settlers and Bank & ports tabs, single resource list (Give on the left, Get on the right, since a resource can only be on one side of a deal; Settlers adds an “Any card” row that shows the `anyCardFace` sprite), per-resource bank rates, and the deal summary above the submit button; keep its turn clock and pause control in the modal header (`PixelModal` `actions`); show open trades over the map via `TradeTray.svelte`: one row per offer, with one offer at a time unfolded into `ActiveTrade.svelte`. Unfold an offer by itself only when it needs the viewer, and never swap it for another while they are acting on it. Any offer that does not wait for the viewer can be hidden, which leaves only a slim “Show hidden offers” row; hiding is per-viewer presentation state in `GameTable.svelte`, and a hidden offer returns by itself once it needs the viewer. Close optional panels during forced discard/robber/steal/game-over flows.
- Reuse `PixelButton`, `PixelPanel`, `PixelModal`, `PixelTooltip`, and `TopBar`. Keep square corners, 2px ink borders, inset highlights, and hard pixel shadows; avoid replacing the theme with rounded floating cards.
- Follow the "Harbor Ledger" chrome rules (`app.css`, `tokens.css`): `.panel` is the quiet default; `.panel-timber` (bark/wood ring) is reserved for the lobby hero/setup and dialogs; `.plate` is for game UI floating over the map. Gold is for the primary action, the active player, and the winner only.
- Use the shared control classes instead of one-off styles: `.btn` with `.btn-primary`, `.btn-ghost`, `.btn-sm`, `.btn-lg`; `.segmented` for exclusive choices (player count, trade tabs, results tabs); `.chip`/`.chip-accent` for status; `input.switch` for on/off settings. Checkboxes, radios, and selects are restyled globally and keep native semantics.
- Use `TopBar` on every screen except the game table, which floats the same controls over the map: CATAN wordmark left, context chips centre, actions right. Exits read "Home" (to `/`) or "Leave room".
- Preserve button default/primary/hover/pressed/disabled/`aria-pressed` states in `app.css`: disabled opacity `.56`, primary gold with ink text, keyboard focus 2px gold outline. Preserve explicit selected outlines for cards/portraits.
- Show parchment tooltips on hover or focus-within, with 5px/8px padding, 168px/48vw maximum width and no pointer interception; retain the coarse-pointer hover restriction.
- Build settings as flat hairline-separated rows in `SettingsButton.svelte` (name, short note where the name is not self-evident, control on the right); the volume slider plays a sample on release. Keep `PauseDialog.svelte` compact: step and frozen clock in the header, then votes, resume, and settings.
- Evening mode is a rose dusk on the board, map preview and lobby picture; panels keep their normal colours. The sea fades from rose at the top to navy in flat pixel bands (`--evening-sea`) with stepped glints; terrain turns dusty rose, olive and moss (`--evening-land`), while grain uses its own `--evening-grain` so it never reads as brick. Buildings cast long shadows southward (`Board.svelte`). The isometric view bakes a second set of pictures lit by a low sun instead of using these filters. Never tint pieces, number tokens, port signs or hand cards; do not add glows around buildings.
- Use native modal dialogs with focus restoration; keep mandatory dialogs non-dismissible when no `onClose` is supplied (`PixelModal.svelte`).
- Preserve lobby hero/setup proportions (1.75fr:1fr desktop, stacked at 800px) and the matching timber frames. Shade the hero only behind the wordmark and caption so each scene keeps its own colors. On desktop, share spare window height above and below the panels. Keep stable online artwork height, per-scene crop/fallback, and usable setup even if art fails.

## Typography and icon clarity

- Use system vector fonts for body/UI: `'Avenir Next', 'Segoe UI', system-ui, sans-serif`; use `ui-monospace, 'SFMono-Regular', Consolas, monospace` for labels. Do not assume a bundled font or `@font-face`: none exists.
- Use `sprites/PixelWord.svelte` for code-drawn 5×7 uppercase/digit/colon glyphs with a 6-unit advance; keep headings' accessible HTML equivalents because the SVG is `aria-hidden`.
- Use body `.875rem` and small `.75rem` at standard settings; use 1rem/.875rem for large and 1.125rem/1rem for extra-large. Preserve compact `.9` CSS zoom as the current default (`ui/settings.svelte.ts`, `app.css`).
- Use the heading classes `.title-1`/`.title-2`/`.title-3` (`--fs-h1`/`--fs-h2`/`--fs-h3`) and `.eyebrow`/`.pixel-label` (`--fs-label`, 11px at standard scale) instead of ad hoc sizes. Avoid new chrome labels below `--fs-label`.
- Preserve contextual pixel-word sizes: general 9px, map title 11px, table logo 18px, player VP 12px, token number viewport 26×14, lobby logo `clamp(42px,6.5vw,92px)`.
- Keep resource labels at 9px (8px mobile), count badges 12px, and modal headings 1.55em. Acknowledge exceptions such as 7px trade-card labels; do not claim a universal readable-text minimum is enforced.
- Use hero hard drop shadows (bark/ink) and small label text shadows from `LobbyShell.svelte`; use currentColor glyph fills elsewhere. Do not add a universal text outline absent from current CSS.
- Preserve resource silhouettes, development-card marks, player symbols and patterned road dashes. Do not rely solely on color or substitute emoji for established pixel icons.

## Audio and accessibility

- Use synthesized Web Audio from `audio/sounds.ts` and `audio/mixer.ts`; do not reference nonexistent music/SFX files. Match short pitched chimes, filtered noise/build impacts, and optional low-pass surf ambience; no music track is checked in.
- Route event cues through `audio/gameCues.ts`: roll/seven, harvest, road/settlement/city, offer/trade/decline, card/develop, robber/discard/steal, awards and win/rival-win. Preserve distinct own-turn/rival-turn cues and lower rival levels.
- Preserve sound toggle, 0–100 volume, optional ambience, gesture unlock, hidden-tab muting, cleanup, and reconnect suppression of historical cue bursts. Keep audio randomness independent of game RNG.
- Retain high-contrast ivory/gold on dark surfaces and ink on parchment, plus the optional brighter player palette and shape marks. Do not claim WCAG conformance or measured contrast ratios: no accessibility audit is checked in.
- Preserve ARIA names, live guidance/alerts, native dialog focus, Enter/Space placement, map keyboard pan, UI scaling, reduced motion, and visual equivalents for sound cues.
- **(proposed)** Check contrast, keyboard flow, pattern distinguishability, and 320px/large-scale layouts when adding a visual. Prefer scalable body text for new explanatory content; review existing tiny fixed labels before repeating them.

## Asset pipeline and adding art

- Use the actual code pipeline: `bitmap` splits letter rows; `sheet` stamps pixels; `compile` merges same-swatch horizontal runs into paths using `var(--px-...)`; `PixelSprite` renders crisp SVG or an imported image. Treat `.` as transparent.
- Import PNGs through `art.ts`/`landscape.ts` using Vite; preserve `image-rendering: pixelated` and SVG `shape-rendering="crispEdges"`. Do not claim engine texture filtering/mipmap/compression settings exist.
- Do not assume Aseprite, Tiled, TexturePacker, source PSDs, export presets, atlas packing, sprite trimming, or automated art-size checks: none is checked in. Treat original tools, PNG export settings, and raster provenance as unknown.
- Regenerate `sprites/iso/` with `pnpm art:iso`; it is the one raster folder with checked-in sources (`apps/web/art/iso`).
- Do not hand-edit imported PNG binaries or generated build assets. Edit code grids as source; re-export raster replacements from the owning art source, documenting unavailable originals.
- Use observed sizing as reference, not a hard limit: portraits 144² (~32–38KB), development faces 180×126 (~21–35KB), landscapes 1024×572 (~188–300KB), wool 218×174 (~24KB). **(proposed)** Retain equivalent dimensions/transparent framing and document any size increase; no byte ceiling exists.
- **(proposed)** Add a new raster as a descriptively named PNG in the matching existing folder; document its authoring source, export dimensions/transparency, intended logical viewBox, and source license/provenance in the change description. Do not create an atlas unless a concrete need justifies the pipeline.
- Register new small grids in `art.ts`/`SpriteName`, development icons in `developmentGrids.ts`, card faces in their art mapping, and scene images/focus/overlays in `landscape.ts`/`IslandScene.svelte`. Keep UI descriptions in `ui/presentation.ts`.
- Preview at `/dev/sprites` during `pnpm dev:web`; preserve its production 404. Inspect both light/dark samples, 1×/2×/3×, silhouettes, orientations, ownership, placement effects, patterns, and reduced motion.
- Acknowledge gallery gaps: it samples only wood/brick/sheep resource art and red/blue/white/orange/green/brown pieces, omitting wheat/ore and teal/purple piece rows. **(proposed)** Extend samples when changing omitted art instead of assuming full coverage.
- Run affected browser flows and production/PWA checks after asset-delivery changes; verify offline hashed asset loading and fallback. Use the screenshot paths above as visual references, not as generated sprite sources.

## Do and don't

- **Do:** add a recognizable stepped ore/tool silhouette with shared slate/stone/ivory highlights; **don't:** replace a HUD icon with a soft photographic thumbnail or smooth gradient badge.
- **Do:** keep cottage/city player tint, ink outline and shape mark; **don't:** communicate ownership using an unmarked new hue alone.
- **Do:** add a restrained stepped sparkle tied to an existing event and honor reduced motion; **don't:** add perpetual smooth zoom/rotation or let animation decide legal game state.
- **Do:** keep landscape detail and sprite framing consistent with `scenes/archipelago.png`; **don't:** replace board terrain with full-resolution perspective landscape art that obscures tokens and hit targets. Scenery in the isometric view follows the same rule: it may rise around a number, never over it.
