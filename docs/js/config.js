export const W = 960, H = 720, GROUND_Y = 620;
// Procedural background: seamless wall tile (1225x903, period crop +
// offset-blend) scrolling at 0.25x world speed, with occasional flair
// (window / torch / banner) spawned pseudo-procedurally on the wall,
// 500-1100px apart in wall-scroll distance. Tile scale 0.7 makes the
// tile 858x632 on screen: bricks ~107px wide, and tile height 632 >
// GROUND_Y 620 so the wall is a single tile row (no vertical repeat).
export const BG = { wallTileScale: 0.7, parallax: 0.25, flairSpacing: [500, 1100] };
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
  disheveled: { file: 'assets/enemy-disheveled.png', fw: 145, fh: 164, frames: 12, scale: 0.87,  weight: 15, hp: 1, speedMul: 0.95, rate: 9,  score: 100, hitW: 63, hitH: 122, wobble: true },
  fentfold:   { file: 'assets/enemy-fentfold.png',   fw: 176, fh: 155, frames: 12, scale: 0.77,  weight: 12, hp: 1, speedMul: 0.7,  rate: 6,  score: 100, hitW: 76, hitH: 98 },
  brute:      { file: 'assets/enemy-brute.png',      fw: 120, fh: 165, frames: 12, scale: 1.02,  weight: 8,  hp: 3, speedMul: 0.6,  rate: 7,  score: 300, hitW: 84, hitH: 142 },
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
// with the visual bottom, not the sprite frame bottom.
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
// Pits: floor is scrolling 128px stone segments; a pit segment
// (256px cross-section asset, slab top flush with the ground line,
// underside cropped by the screen bottom) occasionally replaces two
// segments. Two variants split pit spawns 50/50: spike pit (spikes
// below floor level) and endless pit (mist shaft fading to a black
// abyss). Hazard is the pit opening, +-46px from segment centre;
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
    segW: 256, displayH: 112, hazardHalfW: 46,
    spike: { file: 'assets/spike-pit.png' },
    endless: { file: 'assets/endless-pit.png' },
  },
};

export const OBSTACLES = {
  crates:     { file: 'assets/obstacle-crates.png',     fw: 292, fh: 164, frames: 14, scale: 0.95,  kind: 'ground',  padB: 12, hitW: 58, hitH: 90 },
  haycart:    { file: 'assets/obstacle-haycart.png',    fw: 286, fh: 170, frames: 14, scale: 0.86,  kind: 'ground',  padB: 16, hitW: 92, hitH: 82 },
  barricade:  { file: 'assets/obstacle-barricade.png',  fw: 320, fh: 170, frames: 14, scale: 0.76,  kind: 'ground',  padB: 3,  hitW: 86, hitH: 92 },
  sacks:      { file: 'assets/obstacle-sacks.png',      fw: 320, fh: 160, frames: 14, scale: 0.74,  kind: 'ground',  padB: 0,  hitW: 90, hitH: 84 },
  sign:       { file: 'assets/obstacle-sign.png',       fw: 282, fh: 140, frames: 14, scale: 1.25,  kind: 'hanging', bottom: 85, padB: 0,  hitW: 75,  hitH: 95 },
  chandelier: { file: 'assets/obstacle-chandelier.png', fw: 263, fh: 180, frames: 14, scale: 1.161, kind: 'hanging', bottom: 85, padB: 44, hitW: 100, hitH: 95 },
};
