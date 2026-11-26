# Catan UI overhaul: audit and design direction

Branch: `ui-overhaul` (local only, nothing pushed). Scope is presentation only: no engine, protocol, server, rules, or art asset changes. Accessible names, routes, and test hooks stay as they are.

## Baseline

- Typecheck clean, 219 unit tests pass, production build passes.
- 51 of 52 browser tests pass. The one failure (`homepage scenes ... at 1440px`) predates this work: the page is 15px narrower than the viewport because of the reserved scrollbar gutter in this headless Chrome.

## Audit: what works

- A strong, recognisable identity: pixel-art island, timber frames, parchment, gold accents. The board, cards, portraits, and scenes are the best part of the product and stay untouched.
- Solid accessibility groundwork: native dialogs, ARIA names, reduced motion, colourblind patterns, UI scaling.
- The responsive breakpoints (1040 / 670 / 560 / 450px) already cover phones.

## Audit: what holds it back

1. **Three competing type voices.** Bitmap PixelWord, tiny monospace caps (9 to 10px), and a heavy Avenir display with tight tracking ("Chart a new game"). The display face reads like a SaaS landing page, not the island table, and the 9px labels are hard to read.
2. **Inconsistent chrome.** Panels use at least four border/shadow recipes (`.panel`, `.panel-soft`, lobby footer tiles, settler cards, review bar). Spacing is ad hoc (5, 7, 9, 11, 13px values).
3. **Native form controls.** Checkboxes and selects are default browser widgets with an orange accent, which breaks the pixel look in Settings and Board options.
4. **Navigation is uneven.** The lobby header shows only "THE ISLAND TABLE" with no CATAN mark. Exits are named "← Lobby", "← Home", "Leave room", and a bare underlined "New game" link in the footer.
5. **The results screen is a different product.** Smooth gradients, flat tabs, plain rows; it does not share the frame, tab, or button language of the rest of the game.
6. **Wasted space and filler.** The lobby ends in three low-value feature tiles. On the table, the right rail ends in a "Harbor rates" note and the left in a dashed stamp. The map header repeats "ISLAND MAP / CATAN · ISLAND CHART".
7. **Few transitions.** Routes swap instantly. Modals have one clip-path entry and no exit. Tabs and segmented choices have no state motion.
8. **Mobile table.** The masthead wraps buttons onto a second row and the hand panel leaves a gap under the cards.

## Design direction: "Harbor Ledger"

Keep the pixel island identity and make everything around the board feel like one crafted, modern instrument: a captain's ledger on a dark sea. Calm, legible chrome, so the art does the talking.

### Principles

- **Art leads, chrome recedes.** Frames get thinner and quieter; gold is reserved for the one thing that matters on each screen (primary action, your turn, the winner).
- **One system, everywhere.** Every surface is built from the same tokens and four components: Panel, Button, Field, Dialog.
- **Readable first.** No UI text below 11px. Labels move from 9px monospace to 11px tracked caps.
- **Motion with purpose.** Stepped, pixel-honest transitions (no smooth zoom/rotate), all off under reduced motion.

### Typography

| Role | Face | Size |
| --- | --- | --- |
| Brand / big moments | PixelWord bitmap (existing) | Logo, winner banner |
| Headings | System sans, 800, normal tracking | 18 / 22 / 28px |
| Body | System sans, 500 | 14px |
| Labels / eyebrows | Monospace caps, +0.12em | 11px |
| Numbers | Monospace, tabular | room codes, VP, counts |

### Colour (existing palette, new semantic roles)

- Surfaces: `--surface-0` sea-ink page, `--surface-1` panel, `--surface-2` raised, `--surface-sunk` wells. Parchment stays for the turn strip, ship log, and build costs.
- Text: ivory primary, `#b9c5ba` secondary, slate tertiary.
- Accent: gold for primary/your-turn only; foam for focus-adjacent info; coral for robber/danger.
- One border recipe: 2px ink + 1px inner highlight + 3px hard drop shadow. Square corners stay (per DESIGN.md).

### Components

- **Buttons:** three sizes (sm 32, md 40, lg 48), variants primary / secondary / ghost / danger, consistent icon gap.
- **Segmented control:** player count, online Host/Join, results tabs, trade tabs.
- **Pixel switch and checkbox** replacing native ones; pixel select arrow.
- **Dialog:** header (icon well, eyebrow, title, close) / scroll body / sticky footer actions; enter and exit animation.
- **Top bar:** identical on Home, Online, and Table. CATAN pixel wordmark left, context chip centre, actions right. Exits consistently read "Home" or "Leave room".

### Screens

- **Home:** hero art and setup card kept at the same proportions; setup reorganised into clear groups (Captain, Table, Set sail) with one primary action. Feature tiles become a slim strip.
- **Online:** Host / Join grouped clearly; room code as a ticket; seats as a uniform list with open-seat placeholders.
- **Table:** lighter masthead with a turn/phase chip; consolidated side rails; map header trimmed; action bar grouped (Build · Trade · Turn); hand dock aligned.
- **Dialogs:** Settings as grouped switch lists (Sound, Display, Accessibility); Board options, Trade, Discard, Dev card, Pause, Steal all on the shared Dialog.
- **Results:** rebuilt in the pixel frame with a winner banner, podium-style standings, and the same segmented tabs.
- **Transitions:** cross-fade stepped page transitions (View Transitions API, progressive), dialog enter/exit, tab and segment state changes, staggered panel entry on the table.

### Guardrails

- No changes under `packages/`, `apps/server/`, or to any PNG/sprite grid.
- Keep every ARIA name, role, and text the browser tests use.
- Keep breakpoints, the 320px minimum width, UI scale settings, patterns mode, and reduced motion.
