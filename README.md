# Grok Walk

Chrome-dino-style auto-runner starring Grok. Phaser 3, ES modules in `docs/`, served via GitHub Pages.

## Controls
- Space / Up / W — normal jump (also start/restart)
- Shift / F — high jump
- Down / S — roll under barriers
- J / X / Click — side-swing attack
- K / C — up-down smash special (full meter clears the screen)
- Touch buttons on screen for phones

Jump ground obstacles, roll under hanging ones, blender the mob.
Enemies: fedora spear (common), secret service (2 HP, briefcase block),
disheveled (steady shuffle), fent-fold (slow, low), neckbeard brute
(3 HP, slow, knocked back hard by swings), boar rider (fast). Obstacles (crates, hay cart, spike
barricade, grain sacks, tavern sign, chandelier) break when swung.
Score from distance + kills; speed ramps up. Spinning W coins
(W front, smug Grok on the back) and rare heart crystals (+1 life)
drift by at high-jump height only — a normal jump cannot reach
them, a high jump can.

## Traps (unbreakable)
Dragon-head wall ornament: idle, glow charge telegraph (0.8s), then it
spits a fireball toward the screen. High mount = roll under it, low
mount = jump over it; swings clang off with sparks. Pits occasionally
replace a stretch of the segmented stone floor, split 50/50 between
spike pits and endless pits (mist shaft over a black abyss) — jump
them: grounded feet over the opening fall in, costing 1 life, then
respawn after ~0.8s with blinking i-frames (game over if none left).
Enemies and ground obstacles fall in too. Traps never spawn
back-to-back and get a longer fairness gap after them.

## Animations
Frames extracted from generated video clips (Grok, enemy walks, obstacle breaks),
magenta chroma-keyed into sprite sheets in `docs/assets/`.

## Background
Procedural castle wall: seamless brick tile (period crop + offset-blend,
`wall-tile.jpg`) scrolling at 0.25x parallax, with window / torch / banner
flair spawning pseudo-procedurally on the wall every 500-1100px. The floor
is a seamless stone tile (one exact pattern period extracted from the
polished mockup, in the spike pit's stone palette) scrolling as 128px
segments; pit segments are composited over two phase-matched floor tiles
so they sit flush with no cut-paste edges.
