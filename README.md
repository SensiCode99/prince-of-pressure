# 👑 Prince of Pressure

**Eric's Florida Jobs #1 · Power Wash: Florida Roofs** — a satisfying power-washing game. Eric (a friend of the
studio, and the star of this series) takes his pressure washer up a ladder to a
Florida roof: terracotta tiles buried under algae-green grime. Strip the dirt away
in real time, beat the stubborn patches, and don't stop until the roof shines.

Single self-contained `index.html` — no external assets. Procedural canvas art,
synthesized WebAudio sound (spray hiss, win chime), no downloads, works offline.

## How to play

- The roof is a 23 × 16 grid of terracotta tiles, each with its own layer of grime.
- Your spray cone strips grime off tiles in real time, revealing clean tile underneath.
- **Dark, crusty tiles are stubborn grime** — they clean at half speed, so give them
  a slower pass. Each one you finish is worth bonus points.
- **Pressure meter:** spraying drains the tank. Run it dry and the washer cuts out
  until it recharges — feather the trigger on big roofs.
- **Win:** clean **98%** of the grime to trigger the **ROOF'S CLEAN** results screen
  with your time and score (faster finishes + stubborn patches = more points).

## Controls

### Desktop
| Action | Keys |
|---|---|
| Move Eric | `W A S D` or arrow keys |
| Aim | Mouse |
| Spray | Hold left mouse button, or hold `SPACE` (sprays toward the mouse / facing) |
| Pause | `P` or `Esc` (also the ⏸ button) |
| Mute | 🔊 button |

### Mobile (touch)
| Action | Gesture |
|---|---|
| Move + spray | Touch and drag on the roof — Eric follows your finger and sprays while you hold |
| Pause | ⏸ button (top right) — also auto-pauses if you switch apps |
| Mute | 🔊 button |

The game also **auto-pauses** when the window loses focus or the tab is hidden.

## Files

- `index.html` — the whole game (art, sound, logic, UI)
- `test-headless.js` — headless test suite (Node `vm` + DOM/canvas stubs)

## Tests

```bash
node test-headless.js
```

Covers: clean boot, spraying measurably removes grime and raises % cleaned,
pressure drain/recharge, win triggering at the 98% threshold, pause freezing
timer/grime/position/pressure, movement — plus two negative controls
(no spray = no cleaning; a mutated build with an unreachable win threshold
must not falsely win).

## Series

*Eric's Florida Jobs* — more Florida gigs for Eric are on the board:
palm-tree coconut trimming, iguana patrol, and a crotch-rocket run.

## License

MIT — see [LICENSE](LICENSE).
