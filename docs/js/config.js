export const W = 960, H = 720, GROUND_Y = 620;
// Procedural background: seamless wall tile (1225x903, period crop +
// offset-blend) scrolling at 0.25x world speed, with occasional flair
// (window / torch / banner) spawned pseudo-procedurally on the wall,
// 500-1100px apart in wall-scroll distance. Tile scale 0.7 makes the
// tile 858x632 on screen: bricks ~107px wide, and tile height 632 >
// GROUND_Y 620 so the wall is a single tile row (no vertical repeat).
export const BG = { wallTileScale: 0.7, parallax: 0.25, flairSpacing: [500, 1100] };
// Floor: one exact pattern period extracted from the polished
// mockup's floor strip (slab / brick / rocky underside in the spike
// pit's stone palette), 256x200 asset shown as a 128x100 segment.
// Seam column diff is below the strip's natural adjacent-column
// diff, so segments tile without a visible joint. A pit segment
// (256 wide) is composited over two of these tiles, phase-matched
// to the neighbouring segments, so it butts in flush.
export const FLOOR = { file: 'assets/floor.png', segW: 128, h: H - GROUND_Y };
// h = display height px; y = centre y (banner: top y, hangs from the
// top edge); yVar = random +- placement; weight = share of spawns.
export const FLAIR = {
  window: { file: 'assets/flair-window.png', h: 270, y: 215, yVar: 25, weight: 35 },
  torch:  { file: 'assets/flair-torch.png',  h: 112, y: 335, yVar: 45, weight: 35 },
  banner: { file: 'assets/flair-banner.png', h: 252, y: 4,   yVar: 10, weight: 30 },
};
// Jump feel test: normal jump (Space/Up/W) apex ~190px, high jump
// (Shift/F) keeps the old ~324px apex. Same animation for both.
export const GRAVITY = 2300, JUMP_VEL = 935, HIGH_JUMP_VEL = 1240;
// scale: per-animation display scale so body size matches the walk
// reference (walk content ~210px tall in-frame). Swing content is
// bulkier/wider and reads bigger, so it is shrunk a bit; roll content
// is ~188px (nearly standing height) and is shrunk a lot so the rolled
// body sits around waist height (~55% of standing height).
export const SHEETS = {
  walk:   { file: 'assets/walk.png',   fw: 164, fh: 220, frames: 12, scale: 0.85 },
  jump:   { file: 'assets/jump.png',   fw: 199, fh: 220, frames: 16, scale: 0.85 },
  roll:   { file: 'assets/roll.png',   fw: 233, fh: 220, frames: 16, scale: 0.52 },
  swing:  { file: 'assets/swing.png',  fw: 371, fh: 220, frames: 12, scale: 0.78 },
  smash:  { file: 'assets/smash.png',  fw: 334, fh: 220, frames: 18, scale: 0.85 },
};

// Enemy variants: 12-frame walk loops extracted from video clips,
// downscaled 0.30x. scale normalises display content height vs the
// ~178px player (secret/disheveled ~140px, fentfold ~115 low,
// brute ~165, boar ~145; fedora scaled up extra since his spear
// inflates content height, body ~140). weight = share of enemy
// spawns; speedMul multiplies base approach speed (world + 90).
// hitW/hitH scaled with the sprites but kept forgiving.
export const ENEMIES = {
  fedora:     { file: 'assets/enemy-fedora.png',     fw: 124, fh: 198, frames: 12, scale: 1.05,  weight: 40, hp: 1, speedMul: 1.0,  rate: 10, score: 100, hitW: 74, hitH: 135 },
  secret:     { file: 'assets/enemy-secret.png',     fw: 157, fh: 184, frames: 12, scale: 0.78,  weight: 15, hp: 2, speedMul: 1.05, rate: 12, score: 200, hitW: 66, hitH: 122 },
  disheveled: { file: 'assets/enemy-disheveled.png', fw: 145, fh: 164, frames: 12, scale: 0.87,  weight: 15, hp: 1, speedMul: 0.95, rate: 9,  score: 100, hitW: 63, hitH: 122 },
  fentfold:   { file: 'assets/enemy-fentfold.png',   fw: 176, fh: 155, frames: 12, scale: 0.77,  weight: 12, hp: 1, speedMul: 0.7,  rate: 6,  score: 100, hitW: 76, hitH: 98 },
  brute:      { file: 'assets/enemy-brute.png',      fw: 120, fh: 165, frames: 12, scale: 1.02,  weight: 8,  hp: 2, speedMul: 0.6,  rate: 7,  score: 300, hitW: 84, hitH: 142 },
  boar:       { file: 'assets/enemy-boar.png',       fw: 176, fh: 172, frames: 12, scale: 0.88,  weight: 10, hp: 1, speedMul: 1.6,  rate: 14, score: 200, hitW: 104, hitH: 122 },
};

// Breakable obstacles: 14-frame break sheets (projectile streak
// stripped), downscaled 0.25x, frame 0 = intact. scale sizes the
// intact obstacle (ground ~110-125px tall, padB = transparent
// frame px below artwork so ground art bottom sits on GROUND_Y). Hanging: bottom = visual
// bottom px above ground (85: chest height on the ~178px player,
// standing hitbox 135 clearly collides, roll hitbox 55 clears by
// 30px); padB = transparent frame px below the artwork (chandelier
// frame has 44, so its visual bottom sat ~51px above its sprite
// bottom and read as clearable while the hitbox still penalised).
// hitW/hitH are forgiving display-px hitboxes whose bottom aligns
// with the visual bottom, not the sprite frame bottom. padB is
// measured to the artwork's mass bottom, not its alpha bbox:
// crates' bbox pad is 13 but the crate base ends at pad 16 (sparse
// fringe below), so padB 12 left it floating ~4px. Crates padB is
// deliberately 27, 11 frame px past the mass bottom: the stack is
// drawn in perspective, so at padB 16 only the screen-facing corner
// touched the ground line and it read as supported by that corner.
// Sinking ~10 display px puts the base mass into the floor. The
// other ground obstacles sit flat (haycart wheel + leg, barricade
// two feet, sacks flat base) and keep their measured padB. Sacks
// sheet: magenta keying residue filled the bottom 6 frame rows
// full-width; stripped (magenta-ish pixels only, sack art kept).
// Haycart sheet is colour-graded to the scene (it was the most
// saturated obstacle, brightest highlights, and its edge pixels
// were far lighter than the others -- no dark outline, read flat):
// saturation x0.82, value curve 0.94*v^1.12, slight cool tint,
// silhouette edge pixels darkened x0.52 as an outline, bottom
// shading gradient; same grade on all 14 break frames, alpha
// untouched. It also gets a wider/stronger contact shadow
// (shadowW/shadowAlpha; default hitW+44 at 0.32).
// Wall/floor traps (unbreakable): dragon-head ornament + spike pit.
// Dragon: 3-pose sheet (closed / charging / spitting, baked downward
// flame stripped, jaw rebuilt from the charging pose), frame 205x256,
// mouth at frame (102,168) so mouthDy px below centre at displayH.
// It spits TOWARD THE SCREEN, not at the player: a radial fireball
// (16-frame explosion sheet, frames recentred, played fast at 20fps
// with layered translucent copies, scale-up, rotation jitter, radial
// embers and a pulsing glow) expands in front of the ornament at
// mount height. Hazard is a circle (r=44, the white-hot core; the
// visual fireball is ~1.7x that) at the mouth during peak frames 4-8
// only. Mounts random: high centre 110px up (hazard bottom 66px up:
// standing hitbox 135 collides, roll hitbox 55 clears by 11px) or
// low centre 40px up (hazard top 84px up: standing AND roll collide,
// jump clears with feet >84px at centre crossing, less at the edge).
// Cycle idle -> charge 0.8s (glow telegraph) -> spit 0.85s -> cooldown.
// Spit starts when the ornament is 180 + 0.38*speed px out, so it
// crosses the player (x=180) 0.38s after ignition, mid-peak-frame,
// at any speed. Scrolls at world speed on the wall layer (depth
// behind gameplay); the fireball layers sit in front of the player.
// Pits: floor is scrolling 128px textured stone segments (FLOOR
// above); a pit segment (256x100 cross-section composited over two
// floor tiles, slab top flush with the ground line) occasionally
// replaces two segments. Two variants split pit spawns 50/50: spike
// pit (spikes below floor level) and endless pit (mist shaft fading
// to a black abyss). Hazard is the pit opening, +-46px from centre;
// grounded feet inside it fall in (see startFall in main.js): lose
// 1 life, respawn at the player's x after ~0.8s with blinking
// i-frames, game over if no lives remain. Normal jump carries
// ~260px at base speed, so the 92px opening clears easily.
// Enemies and ground obstacles fall in too (no score).
export const TRAPS = {
  dragon: {
    file: 'assets/dragon.png', fw: 205, fh: 256, displayH: 150, mouthDy: 23,
    highMouthY: GROUND_Y - 110, lowMouthY: GROUND_Y - 40,
    chargeTime: 0.8, spitTime: 0.85, hazardR: 44,
    flame: { file: 'assets/flame.png', fw: 160, fh: 220, frames: 16, rate: 20, peak: [4, 8] },
  },
  pit: {
    segW: 256, displayH: 100, hazardHalfW: 46,
    spike: { file: 'assets/spike-pit.png' },
    endless: { file: 'assets/endless-pit.png' },
  },
};

export const OBSTACLES = {
  crates:     { file: 'assets/obstacle-crates.png',     fw: 292, fh: 164, frames: 14, scale: 0.95,  kind: 'ground',  padB: 27, hitW: 58, hitH: 90 },
  haycart:    { file: 'assets/obstacle-haycart.png',    fw: 286, fh: 170, frames: 14, scale: 0.86,  kind: 'ground',  padB: 16, hitW: 92, hitH: 82, shadowW: 168, shadowAlpha: 0.52 },
  barricade:  { file: 'assets/obstacle-barricade.png',  fw: 320, fh: 170, frames: 14, scale: 0.76,  kind: 'ground',  padB: 3,  hitW: 86, hitH: 92 },
  sacks:      { file: 'assets/obstacle-sacks.png',      fw: 320, fh: 160, frames: 14, scale: 0.74,  kind: 'ground',  padB: 0,  hitW: 90, hitH: 84 },
  sign:       { file: 'assets/obstacle-sign.png',       fw: 282, fh: 140, frames: 14, scale: 1.25,  kind: 'hanging', bottom: 85, padB: 0,  hitW: 75,  hitH: 95 },
  chandelier: { file: 'assets/obstacle-chandelier.png', fw: 263, fh: 180, frames: 14, scale: 1.161, kind: 'hanging', bottom: 85, padB: 44, hitW: 100, hitH: 95 },
};

// Pickups: 6-frame spinning sprite sheets (coin: W front -> angled
// -> edge -> smug Grok back -> angled -> W; heart crystal: front ->
// angled -> edge -> back -> angled -> front), magenta-keyed, shown
// 66px tall. Both spawn ONLY at high-jump height, centre 415-435px
// above the ground (+-8px bob). Reachability, with the 135px-tall
// player body and a 56px pickup body: normal jump apex ~182px
// (60fps) puts the body top at y=303, while the pickup's lowest
// bob puts its bottom at y=656-415=241 -- clear by 62px, and still
// clear in headless low-fps trials where the jump overshoots
// (measured body top y~250). High jump apex ~324px; overlap needs
// a feet rise of h-163 (<=280px even at the highest spawn + bob),
// a ~0.45s window around the apex. Coin = +100 / +12 meter; the
// rare roll (10%, only below max lives) = +1 life.
export const PICKUPS = {
  height: [415, 435], heartChance: 0.1, body: 56,
  coin:  { file: 'assets/coin.png',  fw: 132, fh: 132, frames: 6, rate: 10, displayH: 66 },
  heart: { file: 'assets/heart.png', fw: 176, fh: 176, frames: 6, rate: 9,  displayH: 66 },
};
