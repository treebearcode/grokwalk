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
disheveled (erratic speed), fent-fold (slow, low), neckbeard brute
(3 HP, slow), boar rider (fast). Obstacles (crates, hay cart, spike
barricade, grain sacks, tavern sign, chandelier) break when swung.
Score from distance + kills; speed ramps up.

## Traps (unbreakable)
Dragon-head wall ornament: idle, glow charge telegraph (0.8s), then a
particle flame jet (1.2s, ~260px). High mount = roll under the flame,
low mount = jump over it; swings clang off with sparks. Spike pits
occasionally replace a stretch of the segmented stone floor — jump
them, grounded feet in the spikes take damage. Traps never spawn
back-to-back and get a longer fairness gap after them.

## Animations
Frames extracted from generated video clips (Grok, enemy walks, obstacle breaks),
magenta chroma-keyed into sprite sheets in `docs/assets/`.

## Background
Procedural castle wall: seamless brick tile (period crop + offset-blend,
`wall-tile.jpg`) scrolling at 0.25x parallax, with window / torch / banner
flair spawning pseudo-procedurally on the wall every 500-1100px.
