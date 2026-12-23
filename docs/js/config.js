export const W = 960, H = 720, GROUND_Y = 620;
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
