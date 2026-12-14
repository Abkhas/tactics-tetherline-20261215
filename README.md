# TETHERLINE: stretch your chained squad around the boss to trap it for 22 — stretch 4 too far and the chain snaps for 14 HP — 40 battles, 16 classes, 80 skills, 60 combos, 12 bosses, 36 relics, 24 foes, 18 terrains

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261214-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600/Abkhas/tactics-tetherline-20261215/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261214-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600/Abkhas/tactics-tetherline-20261215/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261214-1600)

One law: your squad is chained in a ring. Stretch the ring around enemies
to trap them; stretch it too far and it snaps on your own units. The
polygon your bodies draw is the attack.

- Closing the loop traps everything inside for 22 exact damage, +50%
  damage taken, no leaving. Point-in-polygon, computed honestly.
- Chain tension is forecast before every move. Stretch 4 past nominal
  and the weakest link snaps: both endpoint units take 14 HP, trapped
  foes go free. No dice anywhere; resulting HP is printed first.
- Every hard turn is three priced options: close the loop, overextend
  and pay the snap, or drop an anchor (+6 chain, boss escapes).
- MOTHER SHEARS cuts one link per turn unless trapped, telegraphed with
  the exact link and damage. Terrain routes the chain: anchor posts
  shorten it, pillars block it, thorn and saw tiles fray it, water
  conducts the trapped-foe shock.
- 40 battles, 16 classes, 80 skills, 60 combos, 12 bosses, 36 relics,
  24 foes, 18 terrains — every count is a data-table row with its own
  rule line, verified by `node tools/counts-audit.mjs`.

Play: `node serve.ts`, open http://127.0.0.1:8931/ — click a unit, click
a white-ringed tile to stretch the ring, press 1 / 2 / 3 for the priced
options, E ends the turn, C codex, M campaign ledger, R restart.

Deterministic playtest: `node tools/playtest-sim.mjs` (enclosure maths,
snap pricing, blind pressing is negative-EV).

Entered in the make.fun turn-based tactics bounty:
https://make.fun/c/best-turn-based-tactics-game-20261214-1600
