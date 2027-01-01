import { W, H, GROUND_Y, GRAVITY, JUMP_VEL, HIGH_JUMP_VEL, BG, FLAIR, FLOOR, SHEETS, ENEMIES, OBSTACLES, TRAPS, PICKUPS } from './config.js';

class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  preload() {
    for (const [key, s] of Object.entries(SHEETS))
      this.load.spritesheet(key, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    for (const [key, s] of Object.entries(ENEMIES))
      this.load.spritesheet('enemy-' + key, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    for (const [key, s] of Object.entries(OBSTACLES))
      this.load.spritesheet('obstacle-' + key, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    this.load.spritesheet('dragon', TRAPS.dragon.file, { frameWidth: TRAPS.dragon.fw, frameHeight: TRAPS.dragon.fh });
    this.load.spritesheet('flame', TRAPS.dragon.flame.file, { frameWidth: TRAPS.dragon.flame.fw, frameHeight: TRAPS.dragon.flame.fh });
    this.load.image('spike-pit', TRAPS.pit.spike.file);
    this.load.image('endless-pit', TRAPS.pit.endless.file);
    this.load.image('floor', FLOOR.file);
    for (const [key, s] of Object.entries(PICKUPS).filter(([, v]) => v.file))
      this.load.spritesheet(key, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    this.load.image('wall-tile', 'assets/wall-tile.jpg');
    for (const [key, s] of Object.entries(FLAIR))
      this.load.image('flair-' + key, s.file);
  }

  create() {
    this.state = 'start';
    this.score = 0; this.kills = 0; this.lives = 3; this.meter = 0;
    this.speed = 320; this.distance = 0;
    this.attacking = false; this.smashing = false; this.rolling = false;
    this.swingId = 0; this.bufferedAttack = false;
    this.airborne = false; this.falling = null; // pit fall state
    this.invulnUntil = 0; this.spawnIn = 600; // px until next spawn
    this.pickupIn = 8; // seconds to first pickup (then 12-20s, 10% heart crystal)

    // background: procedural castle wall. Seamless brick tileSprite
    // scrolling at BG.parallax (0.25x) world speed above the
    // textured stone floor so ground obstacles sit on a clean line.
    // Occasional flair (window high, torch mid with flickering glow,
    // banner hanging from the top) spawns pseudo-procedurally on the
    // wall and scrolls with it, behind all gameplay.
    this.bg = this.add.tileSprite(0, 0, W, GROUND_Y, 'wall-tile').setOrigin(0, 0).setDepth(-3);
    this.bg.setTileScale(BG.wallTileScale, BG.wallTileScale);
    this.makeGlowTexture();
    this.flair = [];
    // pre-populate so the start screen isn't bare; next spawn gap is
    // measured from the last pre-placed piece (spawn point W+140)
    this.spawnFlair(260); this.spawnFlair(820);
    this.nextFlairIn = Phaser.Math.Between(220, 820);
    // floor: scrolling stone segments (128px seamless tile extracted
    // from the polished mockup, FLOOR in config.js) so a pit segment
    // can occasionally replace two of them. Segments scroll at world
    // speed in updateFloor().
    this.makeFireTexture();
    this.floorSegs = [];
    this.pitQueued = false;
    this.dragons = [];
    this.particles = [];
    this.lastSpawnKind = null;
    let fx = -128;
    while (fx < W + 140) fx += this.addFloorSegment(fx);
    this.add.rectangle(0, GROUND_Y - 3, W, 6, 0x000000, 0.28).setOrigin(0, 0).setDepth(0);

    for (const [key, s] of Object.entries(SHEETS)) {
      const rate = key === 'walk' ? 12 : key === 'roll' ? 23 : key === 'smash' ? 14 : key === 'swing' ? 18 : 16;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key, { start: 0, end: s.frames - 1 }), frameRate: rate, repeat: key === 'walk' ? -1 : 0 });
    }
    for (const [key, s] of Object.entries(ENEMIES))
      this.anims.create({ key: 'enemy-' + key, frames: this.anims.generateFrameNumbers('enemy-' + key, { start: 0, end: s.frames - 1 }), frameRate: s.rate, repeat: -1 });
    for (const [key, s] of Object.entries(OBSTACLES))
      this.anims.create({ key: 'break-' + key, frames: this.anims.generateFrameNumbers('obstacle-' + key, { start: 0, end: s.frames - 1 }), frameRate: 18, repeat: 0 });
    for (const [key, s] of Object.entries(PICKUPS).filter(([, v]) => v.file))
      this.anims.create({ key: key + '-spin', frames: this.anims.generateFrameNumbers(key, { start: 0, end: s.frames - 1 }), frameRate: s.rate, repeat: -1 });

    this.player = this.physics.add.sprite(180, GROUND_Y, 'walk').setOrigin(0.5, 1).setDepth(3);
    this.player.setScale(SHEETS.walk.scale);
    this.player.body.setSize(60, 170).setOffset(52, 50);
    this.player.setCollideWorldBounds(false);
    this.playAnim('walk');
    this.playerShadow = this.add.ellipse(180, GROUND_Y + 6, 86, 16, 0x000000, 0.32).setDepth(1);

    this.enemies = this.physics.add.group();
    this.obstacles = this.physics.add.group();
    this.pickups = this.physics.add.group();

    this.physics.add.overlap(this.player, this.enemies, (p, e) => this.hitEnemy(e));
    this.physics.add.overlap(this.player, this.obstacles, (p, o) => this.hitObstacle(o));
    this.physics.add.overlap(this.player, this.pickups, (p, pk) => this.collectPickup(pk));

    // HUD
    const style = { fontFamily: 'monospace', fontSize: '22px', color: '#ffffff', stroke: '#1a1026', strokeThickness: 4 };
    this.hudScore = this.add.text(16, 12, '', style).setDepth(10);
    this.hudLives = this.add.text(16, 42, '', style).setDepth(10);
    this.meterBg = this.add.rectangle(16, 82, 204, 16, 0x000000, 0.5).setOrigin(0, 0).setDepth(10);
    this.meterFill = this.add.rectangle(18, 84, 0, 12, 0xffcc33).setOrigin(0, 0).setDepth(11);
    this.add.text(16, 102, 'SMASH (K)', { ...style, fontSize: '14px' }).setDepth(10);
    this.add.text(W - 16, 12, 'v-fix4', { ...style, fontSize: '16px', color: '#ffd7f2' }).setOrigin(1, 0).setDepth(30);

    // on-screen pause button (top-right, below build marker)
    const pauseBg = this.add.circle(W - 42, 66, 26, 0xffffff, 0.16).setDepth(26).setInteractive();
    this.add.text(W - 42, 66, '❚❚', { fontFamily: 'monospace', fontSize: '18px', color: '#fff' }).setOrigin(0.5).setDepth(27);
    pauseBg.on('pointerdown', (p, lx, ly, ev) => { ev.stopPropagation(); this.togglePause(); });

    // pause overlay menu (hidden until paused)
    this.pauseOverlay = this.add.container(0, 0).setDepth(25).setVisible(false);
    const pauseDim = this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0, 0).setInteractive();
    pauseDim.on('pointerdown', (p, lx, ly, ev) => ev.stopPropagation());
    const pauseTitle = this.add.text(W / 2, 190, 'PAUSED', { fontFamily: 'monospace', fontSize: '52px', color: '#ffd7f2' }).setOrigin(0.5);
    const mkMenuBtn = (y, label, fn) => {
      const bg = this.add.rectangle(W / 2, y, 280, 58, 0xffffff, 0.16).setInteractive();
      const tx = this.add.text(W / 2, y, label, { fontFamily: 'monospace', fontSize: '26px', color: '#ffffff' }).setOrigin(0.5);
      bg.on('pointerover', () => bg.setFillStyle(0xffffff, 0.3));
      bg.on('pointerout', () => bg.setFillStyle(0xffffff, 0.16));
      bg.on('pointerdown', (p, lx, ly, ev) => { ev.stopPropagation(); fn(); });
      return [bg, tx];
    };
    const pauseControls = this.add.text(W / 2, 500,
      'Space / Up / W — jump · Shift / F — high jump\nDown / S — roll (under barriers)\nJ / X / Click — side swings\nK / C — smash (full meter clears screen)\nDragon fire — roll under high, jump low · jump pits, falling in costs a life\nP / Esc — pause / resume',
      { fontFamily: 'monospace', fontSize: '20px', color: '#ffffff', align: 'center', lineSpacing: 7 }).setOrigin(0.5);
    this.pauseOverlay.add([pauseDim, pauseTitle,
      ...mkMenuBtn(285, 'Resume', () => this.resumeGame()),
      ...mkMenuBtn(365, 'Restart', () => this.restartFromPause()),
      pauseControls]);

    this.overlay = this.add.container(0, 0).setDepth(20);
    const dim = this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0, 0);
    this.overlayTitle = this.add.text(W / 2, 230, 'GROK WALK', { fontFamily: 'monospace', fontSize: '56px', color: '#ffd7f2' }).setOrigin(0.5);
    this.overlayText = this.add.text(W / 2, 390,
      'Space / Up / W — jump · Shift / F — high jump\nDown / S — roll (under barriers)\nJ / X / Click — side swings\nK / C — smash (full meter clears screen)\nDragon fire — roll under high, jump low · jump pits, falling in costs a life\nP / Esc — pause\n\nPress Space or tap to start',
      { fontFamily: 'monospace', fontSize: '22px', color: '#ffffff', align: 'center', lineSpacing: 8 }).setOrigin(0.5);
    this.overlay.add([dim, this.overlayTitle, this.overlayText]);

    // input
    this.keys = this.input.keyboard.addKeys('SPACE,UP,W,DOWN,S,J,X,K,C,R');
    this.input.keyboard.on('keydown-SPACE', () => this.primaryAction());
    this.input.keyboard.on('keydown-UP', () => this.jump());
    this.input.keyboard.on('keydown-W', () => this.jump());
    this.input.keyboard.on('keydown-SHIFT', () => this.jump(true));
    this.input.keyboard.on('keydown-F', () => this.jump(true));
    this.input.keyboard.on('keydown-DOWN', () => this.roll());
    this.input.keyboard.on('keydown-S', () => this.roll());
    this.input.keyboard.on('keydown-J', () => this.attack());
    this.input.keyboard.on('keydown-X', () => this.attack());
    this.input.keyboard.on('keydown-K', () => this.smash());
    this.input.keyboard.on('keydown-C', () => this.smash());
    this.input.keyboard.on('keydown-R', () => { if (this.state === 'over') this.restart(); else if (this.state === 'paused') this.restartFromPause(); });
    this.input.keyboard.on('keydown-P', () => this.togglePause());
    this.input.keyboard.on('keydown-ESC', () => this.togglePause());
    this.input.on('pointerdown', (p) => {
      if (this.state === 'paused') return; // pause menu buttons handle themselves
      if (p.y > H - 110) return; // touch buttons handle themselves
      if (this.state !== 'play') this.primaryAction(); else this.attack();
    });

    this.makeTouchButtons();
    this.updateHud();
    window.__grokwalk = this; // headless verification hook
  }

  makeGlowTexture() {
    if (this.textures.exists('torch-glow')) return;
    const c = this.textures.createCanvas('torch-glow', 128, 128);
    const ctx = c.getContext();
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,170,60,0.55)');
    grad.addColorStop(0.45, 'rgba(255,120,30,0.18)');
    grad.addColorStop(1, 'rgba(255,100,20,0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 128, 128);
    c.refresh();
  }

  // one piece of wall flair at screen x; scrolls with the wall in
  // update() and despawns off the left edge. No physics, depth -2
  // (above wall, below floor/gameplay).
  spawnFlair(x) {
    let type = this.pickWeighted(FLAIR);
    if (type === this.lastFlairType) type = this.pickWeighted(FLAIR); // avoid repeats
    this.lastFlairType = type;
    const cfg = FLAIR[type];
    const y = cfg.y + Phaser.Math.Between(-cfg.yVar, cfg.yVar);
    const img = this.add.image(x, Math.max(0, y), 'flair-' + type).setDepth(-2);
    if (type === 'banner') img.setOrigin(0.5, 0); // hangs from top edge
    const scale = cfg.h * Phaser.Math.FloatBetween(0.92, 1.08) / img.height;
    img.setScale(scale);
    const piece = { img, type, phase: Math.random() * Math.PI * 2, glow: null };
    if (type === 'torch') {
      // glow centred on the flame (upper part of the sprite)
      piece.glow = this.add.image(x, y - cfg.h * 0.32, 'torch-glow').setDepth(-2).setScale(1.6);
      piece.glowY = y - cfg.h * 0.32;
    }
    this.flair.push(piece);
  }

  // append one floor segment at x; returns its width. A queued pit
  // takes the next offscreen slot (256x100 cross-section composited
  // over two floor tiles: slab top flush with the ground line,
  // edges feathered into the backing so it butts into the stone
  // segments without a cut-paste line) instead of two segments.
  addFloorSegment(x) {
    if (this.pitQueued && x >= W - 160) {
      const variant = this.pitQueued; // 'spike' | 'endless'
      this.pitQueued = false;
      const img = this.add.image(x, GROUND_Y, variant + '-pit').setOrigin(0, 0).setDepth(-1);
      img.setDisplaySize(TRAPS.pit.segW, TRAPS.pit.displayH);
      this.floorSegs.push({ img, x, w: TRAPS.pit.segW, kind: 'pit', variant });
      return TRAPS.pit.segW;
    }
    const img = this.add.image(x, GROUND_Y, 'floor').setOrigin(0, 0).setDepth(-1);
    img.setDisplaySize(FLOOR.segW, FLOOR.h);
    this.floorSegs.push({ img, x, w: FLOOR.segW, kind: 'stone' });
    return FLOOR.segW;
  }

  updateFloor(dt) {
    for (const s of [...this.floorSegs]) {
      s.x -= this.speed * dt;
      s.img.x = s.x;
      if (s.x + s.w < -10) { s.img.destroy(); this.floorSegs.splice(this.floorSegs.indexOf(s), 1); }
    }
    let right = this.floorSegs.length ? Math.max(...this.floorSegs.map(s => s.x + s.w)) : -128;
    while (right < W + 140) right += this.addFloorSegment(right);
    // pit opening: grounded feet inside it fall in. Terrain, so
    // i-frames / smash do not save her — jump it. Enemies and
    // ground obstacles crossing the opening fall in too.
    for (const s of this.floorSegs) {
      if (s.kind !== 'pit') continue;
      const centre = s.x + s.w / 2;
      if (!this.falling && !this.airborne && this.player.y >= GROUND_Y - 6
        && Math.abs(this.player.x - centre) < TRAPS.pit.hazardHalfW) this.startFall(s.variant);
      for (const e of this.enemies.getChildren())
        if (e.active && !e.getData('pitFall') && e.y >= GROUND_Y - 6
          && Math.abs(e.x - centre) < TRAPS.pit.hazardHalfW - 8) this.dropInPit(e, s.variant);
      for (const o of this.obstacles.getChildren()) {
        const cfg = OBSTACLES[o.getData('type')];
        if (o.active && cfg.kind === 'ground' && !o.getData('broken') && !o.getData('pitFall')
          && Math.abs(o.x - cfg.fw * cfg.scale * 0.08 - centre) < TRAPS.pit.hazardHalfW - 8)
          this.dropInPit(o, s.variant);
      }
    }
  }

  queuePit(variant = 'spike') { this.pitQueued = variant; }

  // grounded over a pit opening: lose 1 life and fall in. She is
  // carried left with the scrolling pit; endless = shrink/fade
  // into the abyss, spike = drop onto the spikes, flash, fade.
  // After ~0.8s respawn at the player's x (180) on the ground
  // with blinking i-frames, or game over if no lives remain.
  startFall(variant) {
    if (this.falling || this.state !== 'play') return;
    this.falling = { variant, t: 0, vy: 40, landed: false };
    this.lives--; this.updateHud();
    this.attacking = this.rolling = this.smashing = false;
    this.bufferedAttack = false; this.swingId++;
    this.airborne = false;
    this.player.setVelocityY(0); this.player.clearTint(); this.player.setAlpha(1);
    this.playAnim('jump');
    this.player.anims.pause(this.player.anims.currentAnim.frames[11]); // falling pose
    this.playerShadow.setAlpha(0);
  }

  updateFall(dt) {
    const f = this.falling;
    f.t += dt;
    this.player.x -= this.speed * dt; // pit scrolls left, she goes with it
    if (f.variant === 'spike') {
      const bedY = GROUND_Y + 54; // feet in the spike bed
      if (!f.landed) {
        f.vy += GRAVITY * dt;
        this.player.y += f.vy * dt;
        if (this.player.y >= bedY) {
          this.player.y = bedY; f.landed = true;
          this.cameras.main.shake(180, 0.01);
          this.player.setTint(0xff6666);
        }
      } else if (f.t > 0.55) this.player.setAlpha(Math.max(0, 1 - (f.t - 0.55) / 0.25));
    } else {
      // endless: slower drop so the shrink/fade reads inside the
      // 100px shaft before she passes the screen bottom
      f.vy += 750 * dt;
      this.player.y += f.vy * dt;
      const p = Math.min(1, f.t / 0.8);
      this.player.setScale(SHEETS.walk.scale * (1 - 0.62 * p));
      this.player.setAlpha(1 - p * p);
      this.player.setRotation(0.22 * p);
    }
    if (f.t >= 0.8) {
      this.falling = null;
      if (this.lives <= 0) this.gameOver(); else this.respawn();
    }
  }

  respawn() {
    this.airborne = this.attacking = this.rolling = this.smashing = false;
    this.playAnim('walk'); // restore scale before resetting the body
    // body.reset, not x/y assignment: the physics body is still
    // down in the pit and would drag the sprite back below floor
    this.player.body.reset(180, GROUND_Y);
    this.player.setVelocityY(0); this.player.setRotation(0);
    this.player.clearTint(); this.player.setAlpha(1);
    this.invulnUntil = this.time.now + 1500; // blinking i-frames
  }

  // enemy / ground obstacle over a pit opening: drop in, no score
  dropInPit(obj, variant) {
    obj.setData('pitFall', { variant, t: 0, vy: 40, baseScale: obj.scaleX });
    if (obj.body) obj.body.enable = false;
    const sh = obj.getData('shadow'); if (sh) sh.setAlpha(0);
  }

  // advance a pit-falling enemy/obstacle; true when it is gone
  updatePitFall(o, dt) {
    const f = o.getData('pitFall');
    f.t += dt;
    o.x -= this.speed * dt;
    if (f.variant === 'spike') {
      if (o.y < GROUND_Y + 50) { f.vy += GRAVITY * dt; o.y = Math.min(GROUND_Y + 50, o.y + f.vy * dt); }
      if (f.t > 0.5) o.setAlpha(Math.max(0, 1 - (f.t - 0.5) / 0.3));
    } else {
      f.vy += 750 * dt; o.y += f.vy * dt;
      const p = Math.min(1, f.t / 0.8);
      o.setScale(f.baseScale * (1 - 0.6 * p));
      o.setAlpha(1 - p * p);
    }
    return f.t >= 0.85;
  }

  makeFireTexture() {
    if (this.textures.exists('fire-dot')) return;
    const c = this.textures.createCanvas('fire-dot', 64, 64);
    const ctx = c.getContext();
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 64, 64);
    c.refresh();
  }

  // dragon-head wall ornament trap. Mounted on the wall layer
  // (depth 1, behind obstacles/player) but scrolls at world speed
  // like other obstacles. Random mount: high = roll under the flame,
  // low = jump over it. It spits toward the screen: a radial
  // fireball expands in front of the ornament at mount height.
  // Cycle idle -> charge -> spit -> cooldown, triggered by distance
  // so peak frames cross the player at any speed (see TRAPS in
  // config.js). Unbreakable: swings clang off it.
  spawnDragon(mount = Math.random() < 0.5 ? 'high' : 'low') {
    const cfg = TRAPS.dragon;
    const mouthY = mount === 'high' ? cfg.highMouthY : cfg.lowMouthY;
    const spitX = 180 + this.speed * 0.38;
    const chargeX = spitX + this.speed * cfg.chargeTime;
    const x = Math.max(W + 150, chargeX + 70);
    const img = this.add.sprite(x, mouthY - cfg.mouthDy, 'dragon').setDepth(1);
    img.setDisplaySize(cfg.displayH * cfg.fw / cfg.fh, cfg.displayH);
    img.setFrame(0);
    const glow = this.add.image(x, mouthY, 'torch-glow').setDepth(5)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(0xff7722).setAlpha(0);
    const flameGlow = this.add.image(x, mouthY, 'torch-glow').setDepth(4)
      .setBlendMode(Phaser.BlendModes.ADD).setTint(0xff6611).setAlpha(0);
    // fireball layers, in front of the player (toward screen):
    // back copy larger/translucent/frame-behind, main, front copy
    // smaller/translucent/frame-ahead, counter-rotating
    const mkLayer = (depth, alpha, add) => {
      const s = this.add.sprite(x, mouthY, 'flame').setDepth(depth).setAlpha(alpha).setVisible(false);
      if (add) s.setBlendMode(Phaser.BlendModes.ADD);
      return s;
    };
    const flameBack = mkLayer(5, 0.42, true);
    const flame = mkLayer(6, 0.96, false);
    const flameFront = mkLayer(7, 0.34, true);
    const d = {
      img, glow, flameGlow, flame, flameBack, flameFront, mount, mouthY, x,
      state: 'idle', t: 0, chargeX, spitX, phase: Math.random() * Math.PI * 2,
      clangReadyAt: 0, emberAcc: 0, smokeAcc: 0, flameFrame: -1,
    };
    this.dragons.push(d);
    return d;
  }

  // toward-screen fireball for one spit frame: sheet frames played
  // fast (manual frame from d.t so layers can offset), whole sprite
  // scaling up toward the camera the entire spit (smoke included),
  // rotation jitter, offset translucent layers, pulsing glow,
  // radial embers (+ smoke as it dissipates). Hazard circle at the
  // mouth during peak frames only.
  updateFlame(d, dt, time) {
    const cfg = TRAPS.dragon, fc = cfg.flame;
    const p = Phaser.Math.Clamp(d.t / cfg.spitTime, 0, 1);
    const frame = Math.min(fc.frames - 1, Math.floor(d.t * fc.rate));
    d.flameFrame = frame;
    const easeOut = 1 - Math.pow(1 - Math.min(1, p / 0.5), 3);
    const pulse = 1 + 0.045 * Math.sin(time / 38 + d.phase);
    const s = (p < 0.5 ? 0.4 + 0.55 * easeOut : 0.95 + 0.27 * (p - 0.5) * 2) * pulse;
    const jitter = Math.sin(time / 47 + d.phase) * 0.07 + Phaser.Math.FloatBetween(-0.025, 0.025);
    const layers = [
      [d.flameBack, frame - 2, 1.22, 12, -9, 0.5 + d.t * 0.9],
      [d.flame, frame, 1, 0, 0, jitter],
      [d.flameFront, frame + 1, 0.82, -11, 8, -0.45 - d.t * 0.7],
    ];
    for (const [spr, f, mul, ox, oy, rot] of layers) {
      spr.setVisible(true)
        .setFrame(Phaser.Math.Clamp(f, 0, fc.frames - 1))
        .setPosition(d.x + ox * s, d.mouthY + oy * s)
        .setScale(s * mul, s * mul * 0.92)
        .setRotation(rot);
    }
    const flick = Math.sin(time / 43 + d.phase) * 0.5 + Math.sin(time / 19 + d.phase * 3.1) * 0.5;
    d.flameGlow.setPosition(d.x, d.mouthY)
      .setScale(2.6 * s * (1 + 0.16 * Math.sin(time / 41 + d.phase) + flick * 0.08))
      .setAlpha(0.5 + flick * 0.18);
    d.glow.setAlpha(0.8 + flick * 0.18).setScale(2.1 + flick * 0.25);
    // radial embers flying out of the fireball toward the screen
    d.emberAcc += dt * 95;
    while (d.emberAcc >= 1) { d.emberAcc -= 1; this.spawnFlameEmber(d, s); }
    if (p > 0.55) {
      d.smokeAcc += dt * 26;
      while (d.smokeAcc >= 1) { d.smokeAcc -= 1; this.spawnFlameSmoke(d, s); }
    }
    // damage: hazard circle (white-hot core) during peak frames
    if (frame >= fc.peak[0] && frame <= fc.peak[1]) {
      const b = this.player.body;
      const nx = Phaser.Math.Clamp(d.x, b.x, b.x + b.width);
      const ny = Phaser.Math.Clamp(d.mouthY, b.y, b.y + b.height);
      if (Math.hypot(d.x - nx, d.mouthY - ny) < cfg.hazardR) this.hurt();
    }
  }

  spawnFlameEmber(d, s) {
    const ang = Math.random() * Math.PI * 2;
    const spd = Phaser.Math.FloatBetween(50, 300);
    this.spawnParticle({
      kind: 'ember', depth: 7,
      x: d.x + Math.cos(ang) * 22 * s,
      y: d.mouthY + Math.sin(ang) * 22 * s,
      vx: Math.cos(ang) * spd - this.speed * 0.5,
      vy: Math.sin(ang) * spd - 30,
      life: Phaser.Math.FloatBetween(0.4, 0.9),
      size: Phaser.Math.FloatBetween(3, 7),
      alpha0: 0.95, color: Math.random() < 0.5 ? 0xffc933 : 0xff8f00,
      drag: 0.85, buoy: -60, turb: 90, flicker: 0.55,
    });
  }

  spawnFlameSmoke(d, s) {
    const ang = Math.random() * Math.PI * 2;
    const spd = Phaser.Math.FloatBetween(20, 110);
    this.spawnParticle({
      kind: 'smoke', smoke: true, depth: 5,
      x: d.x + Math.cos(ang) * 30 * s,
      y: d.mouthY + Math.sin(ang) * 30 * s,
      vx: Math.cos(ang) * spd - this.speed * 0.55,
      vy: Math.sin(ang) * spd - 55,
      life: Phaser.Math.FloatBetween(0.7, 1.1),
      size: Phaser.Math.FloatBetween(34, 60),
      alpha0: 0.16, colors: [0x554a5e, 0x453d4e, 0x37303f],
      drag: 0.5, buoy: -55, turb: 60,
    });
  }

  updateDragons(dt, time) {
    const cfg = TRAPS.dragon;
    for (const d of [...this.dragons]) {
      d.x -= this.speed * dt;
      d.t += dt;
      if (d.state === 'idle' && d.x <= d.chargeX) { d.state = 'charge'; d.t = 0; d.img.setFrame(1); }
      else if (d.state === 'charge' && d.t >= cfg.chargeTime) { d.state = 'spit'; d.t = 0; d.img.setFrame(2); }
      else if (d.state === 'spit' && d.t >= cfg.spitTime) { d.state = 'cooldown'; d.t = 0; d.img.setFrame(0); }

      const flick = Math.sin(time / 43 + d.phase) * 0.5 + Math.sin(time / 19 + d.phase * 3.1) * 0.5;
      const shake = d.state === 'charge' && d.t > 0.5 ? 2 : d.state === 'spit' ? 1.4 : 0;
      d.img.x = d.x + (shake ? Phaser.Math.FloatBetween(-shake, shake) : 0);
      d.img.y = d.mouthY - cfg.mouthDy + (shake ? Phaser.Math.FloatBetween(-shake, shake) * 0.6 : 0);
      d.glow.x = d.x; d.glow.y = d.mouthY;

      if (d.state === 'charge') {
        const p = d.t / cfg.chargeTime;
        d.glow.setAlpha(0.18 + 0.6 * p + flick * 0.08).setScale(0.7 + 1.15 * p + flick * 0.08);
        d.flameGlow.setAlpha(0);
        d.emberAcc += dt * (6 + 26 * p);
        while (d.emberAcc >= 1) { d.emberAcc -= 1; this.spawnEmber(d.x - 8, d.mouthY, true); }
      } else if (d.state === 'spit') {
        this.updateFlame(d, dt, time);
      } else if (d.state === 'cooldown') {
        d.glow.setAlpha(Math.max(0, 0.45 - d.t * 0.75)).setScale(1.4);
        d.flameGlow.setAlpha(0);
        d.flame.setVisible(false); d.flameBack.setVisible(false); d.flameFront.setVisible(false);
        if (d.t < 0.5) {
          d.emberAcc += dt * 12;
          while (d.emberAcc >= 1) { d.emberAcc -= 1; this.spawnEmber(d.x - 8, d.mouthY, true); }
        }
      } else {
        d.glow.setAlpha(0); d.flameGlow.setAlpha(0);
      }

      if (d.x < -200) {
        d.img.destroy(); d.glow.destroy(); d.flameGlow.destroy();
        d.flame.destroy(); d.flameBack.destroy(); d.flameFront.destroy();
        this.dragons.splice(this.dragons.indexOf(d), 1);
      }
    }
  }

  // pooled soft-dot particles (embers / smoke / clang sparks)
  spawnParticle(o) {
    let p = this.particles.find(q => !q.active);
    if (!p) {
      if (this.particles.length >= 540) return null;
      p = { img: this.add.image(0, 0, 'fire-dot').setDepth(6), active: false };
      this.particles.push(p);
    }
    Object.assign(p, {
      active: true, age: 0, drag: 0.55, buoy: 0, turb: 0, grav: 0,
      phase: Math.random() * Math.PI * 2, stretch: 1, alpha0: 0.8,
      colors: null, flicker: 0,
    }, o);
    p.img.setVisible(true).setPosition(p.x, p.y).setDepth(p.depth ?? 6)
      .setBlendMode(p.smoke ? Phaser.BlendModes.NORMAL : Phaser.BlendModes.ADD)
      .setTint(p.colors ? p.colors[0] : p.color);
    return p;
  }

  spawnEmber(x, y, rising) {
    this.spawnParticle({
      kind: 'ember',
      x, y,
      vx: -(this.speed * (rising ? 0.45 : 0.9) + Phaser.Math.FloatBetween(30, rising ? 90 : 300)),
      vy: Phaser.Math.FloatBetween(-125, rising ? -45 : -25),
      life: Phaser.Math.FloatBetween(0.55, 1.25),
      size: Phaser.Math.FloatBetween(3, 6.5),
      alpha0: 0.95, color: Math.random() < 0.5 ? 0xffc933 : 0xff8f00,
      drag: 0.85, buoy: -60, turb: 90, flicker: 0.55,
    });
  }

  clangDragon(d) {
    const now = this.time.now;
    if (now < d.clangReadyAt) return;
    d.clangReadyAt = now + 450;
    for (let i = 0; i < 16; i++) {
      this.spawnParticle({
        kind: 'spark',
        x: d.x - 42, y: d.mouthY - 14,
        vx: Phaser.Math.FloatBetween(-300, 190) - this.speed * 0.4,
        vy: Phaser.Math.FloatBetween(-330, 70),
        life: Phaser.Math.FloatBetween(0.32, 0.58),
        size: Phaser.Math.FloatBetween(3, 5.5),
        alpha0: 1, color: Math.random() < 0.5 ? 0xffe27a : 0xffffff,
        drag: 0.15, grav: 950, stretch: 1.6,
      });
    }
    const t = this.add.text(d.x, d.mouthY - 102, 'CLANG', { fontFamily: 'monospace', fontSize: '17px', color: '#cfd8ff' }).setOrigin(0.5).setDepth(7);
    this.tweens.add({ targets: t, y: t.y - 34, alpha: 0, duration: 480, onComplete: () => t.destroy() });
    this.clangSound();
  }

  clangSound() {
    try {
      this.audioCtx = this.audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') ctx.resume();
      for (const [freq, gain] of [[1244, 0.05], [1866, 0.035], [2489, 0.022], [3322, 0.012]]) {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = 'triangle'; osc.frequency.value = freq * Phaser.Math.FloatBetween(0.98, 1.02);
        g.gain.setValueAtTime(gain, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
        osc.connect(g).connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + 0.24);
      }
    } catch (e) { /* visual clang only */ }
  }

  updateParticles(dt, time) {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) { p.active = false; p.img.setVisible(false); continue; }
      const t = p.age / p.life;
      p.vx += (-this.speed - p.vx) * p.drag * dt;
      p.vy += (p.buoy + p.grav + Math.sin(p.age * 17 + p.phase) * p.turb) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const sizeCurve = 1 - 0.4 * t;
      const size = p.size * sizeCurve;
      const fade = Math.min(1, t / 0.08) * (t > 0.68 ? 1 - (t - 0.68) / 0.32 : 1);
      const flick = 1 - p.flicker / 2 + p.flicker * (0.5 + 0.5 * Math.sin(time / 27 + p.phase * 7));
      p.img.setPosition(p.x, p.y)
        .setScale(size * p.stretch / 64, size / 64)
        .setAlpha(p.alpha0 * fade * flick);
      if (p.colors) {
        const idx = Math.min(p.colors.length - 1, Math.floor(t * p.colors.length));
        p.img.setTint(p.colors[idx]);
      }
    }
  }

  makeTouchButtons() {
    const btns = [
      ['JUMP', 70, () => this.jump()],
      ['HIGH', 185, () => this.jump(true)],
      ['ROLL', 300, () => this.roll()],
      ['SWING', W - 185, () => this.attack()],
      ['SMASH', W - 70, () => this.smash()],
    ];
    for (const [label, x, down, up] of btns) {
      const bg = this.add.circle(x, H - 55, 46, 0xffffff, 0.14).setDepth(15).setInteractive();
      const tx = this.add.text(x, H - 55, label, { fontFamily: 'monospace', fontSize: '15px', color: '#fff' }).setOrigin(0.5).setDepth(16);
      bg.on('pointerdown', (p, lx, ly, ev) => { ev.stopPropagation(); if (this.state === 'paused') return; if (this.state !== 'play') this.primaryAction(); else down(); });
      if (up) { bg.on('pointerup', up); bg.on('pointerout', up); }
    }
  }

  // per-animation display scale (config SHEETS) so body size stays
  // consistent; origin is bottom-centre so feet stay on the ground
  playAnim(key) {
    this.player.setScale(SHEETS[key].scale);
    this.player.play(key, true);
    // resync the physics body NOW, not next update(): sheets have
    // different frame widths/scales, and a physics step with the old
    // sheet's offset at the new scale stretches the body ~110px to
    // the right (swing offset 155 at walk scale) -- contact/hurt at
    // axe range the moment a swing ended
    if (this.player.body) {
      const bw = 48 / this.player.scaleX, bh = (key === 'roll' ? 55 : 135) / this.player.scaleY;
      this.player.body.setSize(bw, bh);
      this.player.body.setOffset((SHEETS[key].fw - bw) / 2, SHEETS[key].fh - bh);
    }
  }

  primaryAction() {
    if (this.state === 'start') { this.state = 'play'; this.overlay.setVisible(false); }
    else if (this.state === 'over') this.restart();
    else this.jump();
  }

  restart() { this.scene.restart(); }

  togglePause() {
    if (this.state === 'play') this.pauseGame();
    else if (this.state === 'paused') this.resumeGame();
  }

  pauseGame() {
    this.state = 'paused';
    this.pausedAt = this.time.now;
    // freeze everything: physics bodies, tweens, delayed calls, animations.
    // update() already returns early when state !== 'play', so spawns,
    // score, meter and gravity stop too.
    this.physics.world.pause();
    this.tweens.pauseAll();
    this.time.paused = true;
    this.anims.pauseAll();
    this.pauseOverlay.setVisible(true);
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.state = 'play';
    // invulnerability is wall-clock based; shift it by the paused duration
    if (this.invulnUntil > this.pausedAt) this.invulnUntil += this.time.now - this.pausedAt;
    this.physics.world.resume();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.anims.resumeAll();
    this.pauseOverlay.setVisible(false);
  }

  restartFromPause() {
    // unfreeze global systems before restarting so the fresh scene
    // doesn't inherit a paused physics world / clock / animation manager
    this.physics.world.resume();
    this.tweens.resumeAll();
    this.time.paused = false;
    this.anims.resumeAll();
    this.restart();
  }

  onGround() { return !this.airborne; }

  jump(high = false) {
    if (this.state !== 'play' || this.smashing || this.rolling || this.falling) return;
    if (!this.airborne) {
      this.airborne = true;
      // normal apex ~190px clears ground obstacles/enemies;
      // high keeps the old ~324px apex. Same animation either way.
      this.player.setVelocityY(high ? -HIGH_JUMP_VEL : -JUMP_VEL);
      if (!this.attacking) this.playAnim('jump');
    }
  }

  roll() {
    if (this.state !== 'play' || this.rolling || this.attacking || this.smashing || this.falling || !this.onGround()) return;
    this.rolling = true;
    this.playAnim('roll');
    this.player.once('animationcomplete', () => { this.rolling = false; });
  }

  attack() {
    if (this.state !== 'play' || this.smashing || this.falling) return;
    // input buffer: a press during a swing chains the next swing the
    // frame this one ends, instead of being dropped -- chaining by
    // eye left a gap the brute crossed into contact between swings
    if (this.attacking) { this.bufferedAttack = true; return; }
    this.attacking = true;
    this.swingId++;
    const id = this.swingId;
    this.playAnim('swing');
    this.player.once('animationcomplete', () => {
      if (id !== this.swingId) return; // interrupted (smash / pit fall)
      this.attacking = false;
      if (this.bufferedAttack) { this.bufferedAttack = false; this.attack(); }
    });
    // hits register over the swing's active window in update(),
    // not one instant check: a brute entering range mid-swing is hit
  }

  smash() {
    if (this.state !== 'play' || this.smashing || this.falling || this.meter < 100) return;
    this.meter = 0; this.smashing = true; this.attacking = false; this.bufferedAttack = false; this.swingId++; this.airborne = false;
    this.player.body.reset(180, GROUND_Y); this.player.setVelocityY(0);
    this.playAnim('smash');
    this.cameras.main.shake(350, 0.012);
    this.time.delayedCall(550, () => {
      for (const e of [...this.enemies.getChildren()]) if (e.active && !e.getData('pitFall')) this.killEnemy(e);
      for (const o of [...this.obstacles.getChildren()]) if (o.active && !o.getData('broken') && !o.getData('pitFall')) this.breakObstacle(o);
      this.cameras.main.flash(180, 255, 220, 150);
    });
    this.player.once('animationcomplete', () => { this.smashing = false; });
    this.updateHud();
  }

  killEnemy(e) {
    const pts = ENEMIES[e.getData('type')]?.score ?? 100;
    this.kills++; this.score += pts;
    this.meter = Math.min(100, this.meter + 18);
    const t = this.add.text(e.x, e.y - 195, '+' + pts, { fontFamily: 'monospace', fontSize: '20px', color: '#ffe27a' }).setOrigin(0.5);
    this.tweens.add({ targets: t, y: t.y - 50, alpha: 0, duration: 600, onComplete: () => t.destroy() });
    e.destroy();
    this.updateHud();
  }

  // one swing hit: hp--, flash + knockback; secret's first hit is a
  // briefcase block (cyan flash + BLOCK). Guard is per-swing (an
  // enemy takes at most one hit per swing, via window or overlap),
  // not a time cooldown, so a chained swing can hit immediately.
  // Knockback is the original small shove, 300px/s x 200ms
  // (+60px total): the brute is 2HP now, so two chained swings
  // kill it before contact without the hard knockback -- the
  // active window, input buffering and body resync do the work.
  damageEnemy(e) {
    if (!e.active || e.getData('lastSwingHit') === this.swingId) return;
    e.setData('lastSwingHit', this.swingId);
    const hp = e.getData('hp') - 1;
    e.setData('hp', hp);
    if (hp <= 0) { this.killEnemy(e); return; }
    this.meter = Math.min(100, this.meter + 8);
    const blocked = e.getData('type') === 'secret';
    e.setTint(blocked ? 0x99eeff : 0xffffff);
    this.time.delayedCall(140, () => { if (e.active) e.clearTint(); });
    e.setData('knockT', 0.2);
    if (blocked) {
      const t = this.add.text(e.x, e.y - 165, 'BLOCK', { fontFamily: 'monospace', fontSize: '18px', color: '#99eeff' }).setOrigin(0.5);
      this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, duration: 500, onComplete: () => t.destroy() });
    }
    this.updateHud();
  }

  breakObstacle(o) {
    if (!o.active || o.getData('broken')) return;
    o.setData('broken', true);
    o.body.enable = false; // debris is harmless; update() scrolls it manually
    o.play('break-' + o.getData('type'));
    // debris must not linger: fade out and destroy once the break
    // animation finishes (14 frames @18fps ~0.78s, +0.35s fade).
    // Safety delayed call covers a missed animationcomplete.
    const fadeOut = () => {
      if (!o.active || o.getData('fading')) return;
      o.setData('fading', true);
      this.tweens.add({ targets: o, alpha: 0, duration: 350, onComplete: () => o.destroy() });
    };
    o.once('animationcomplete', fadeOut);
    this.time.delayedCall(1300, fadeOut);
    this.score += 50;
    this.meter = Math.min(100, this.meter + 10);
    const t = this.add.text(o.x, o.y - 150, '+50', { fontFamily: 'monospace', fontSize: '18px', color: '#ffe27a' }).setOrigin(0.5);
    this.tweens.add({ targets: t, y: t.y - 40, alpha: 0, duration: 500, onComplete: () => t.destroy() });
    this.updateHud();
  }

  hurt() {
    const now = this.time.now;
    if (now < this.invulnUntil || this.smashing || this.falling) return;
    this.invulnUntil = now + 1200;
    this.lives--;
    this.cameras.main.shake(200, 0.01);
    this.player.setTint(0xff6666);
    this.time.delayedCall(250, () => this.player.clearTint());
    this.updateHud();
    if (this.lives <= 0) this.gameOver();
  }

  hitEnemy(e) {
    if (this.falling || e.getData('pitFall')) return;
    if (this.smashing) { this.killEnemy(e); return; }
    if (this.attacking) { this.damageEnemy(e); return; }
    if (this.time.now < this.invulnUntil) return;
    e.destroy();
    this.hurt();
  }

  hitObstacle(o) {
    if (this.falling || o.getData('pitFall') || o.getData('broken')) return;
    if (this.attacking) { this.breakObstacle(o); return; }
    if (this.time.now < this.invulnUntil) return;
    o.destroy();
    this.hurt();
  }

  gameOver() {
    this.state = 'over';
    this.player.anims.stop();
    this.overlayTitle.setText('GAME OVER');
    this.overlayText.setText(`Score ${Math.floor(this.score)}   Kills ${this.kills}\nDistance ${Math.floor(this.distance)}m\n\nPress Space / R or tap to restart`);
    this.overlay.setVisible(true);
  }

  pickWeighted(table) {
    let total = 0;
    for (const v of Object.values(table)) total += v.weight;
    let r = Math.random() * total;
    for (const [key, v] of Object.entries(table)) { r -= v.weight; if (r <= 0) return key; }
    return Object.keys(table)[0];
  }

  // spawn director: returns seconds until the next spawn. Traps
  // (dragon 10%, pit 10% split spike/endless) get a longer fairness gap after them and
  // never spawn back-to-back.
  spawn() {
    const roll = Math.random();
    let kind = roll < 0.38 ? 'enemy'
      : roll < 0.62 ? 'ground'
      : roll < 0.80 ? 'hanging'
      : roll < 0.90 ? 'dragon' : 'pit';
    const isTrap = kind === 'dragon' || kind === 'pit';
    if (isTrap && (this.lastSpawnKind === 'dragon' || this.lastSpawnKind === 'pit')) kind = 'enemy';
    this.lastSpawnKind = kind;
    if (kind === 'dragon') this.spawnDragon();
    else if (kind === 'pit') this.queuePit(Math.random() < 0.5 ? 'spike' : 'endless');
    else if (kind === 'enemy') {
      const type = this.pickWeighted(ENEMIES);
      const cfg = ENEMIES[type];
      const e = this.enemies.create(W + 110, GROUND_Y, 'enemy-' + type).setOrigin(0.5, 1).setDepth(3);
      e.setScale(cfg.scale);
      e.body.setAllowGravity(false);
      const bw = cfg.hitW / cfg.scale, bh = cfg.hitH / cfg.scale;
      e.body.setSize(bw, bh);
      e.body.setOffset((cfg.fw - bw) / 2, cfg.fh - bh);
      e.setData({ type, hp: cfg.hp, phase: Math.random() * Math.PI * 2, knockT: 0, lastSwingHit: -1 });
      e.play('enemy-' + type);
      this.addShadow(e, cfg.hitW + 26);
      e.setVelocityX(-(this.speed + 90) * cfg.speedMul);
    } else {
      // obstacles: ground = jump it or break it, hanging = roll under
      // it or break it (visual bottom cfg.bottom px up; padB shifts
      // the sprite so the artwork, not the frame, sits at bottom).
      // Both breakable by swing.
      const types = Object.keys(OBSTACLES).filter(k => OBSTACLES[k].kind === kind);
      const type = types[Math.floor(Math.random() * types.length)];
      const cfg = OBSTACLES[type];
      const y = kind === 'ground' ? GROUND_Y + (cfg.padB || 0) * cfg.scale : GROUND_Y - cfg.bottom + (cfg.padB || 0) * cfg.scale;
      const o = this.obstacles.create(W + 140, y, 'obstacle-' + type).setOrigin(0.5, 1).setDepth(2);
      o.setScale(cfg.scale);
      o.setFrame(0);
      o.body.setAllowGravity(false);
      const bw = cfg.hitW / cfg.scale, bh = cfg.hitH / cfg.scale;
      o.body.setSize(bw, bh);
      // hitbox centred on the intact obstacle, which sits left of
      // frame centre (debris spreads right in the break frames);
      // bottom aligned to the artwork bottom (fh - padB), so what
      // you see is what collides
      o.body.setOffset(cfg.fw * 0.42 - bw / 2, cfg.fh - (cfg.padB || 0) - bh);
      o.setData({ type, broken: false });
      if (kind === 'ground') this.addShadow(o, cfg.shadowW ?? cfg.hitW + 44, cfg.shadowAlpha);
      o.body.setVelocityX(-this.speed);
    }
    return (kind === 'dragon' || kind === 'pit')
      ? Phaser.Math.FloatBetween(2.3, 2.9) : Phaser.Math.FloatBetween(1.5, 2.1);
  }

  addShadow(obj, w, alpha = 0.32) {
    const sh = this.add.ellipse(obj.x, GROUND_Y + 6, w, 16, 0x000000, alpha).setDepth(1);
    obj.setData('shadow', sh);
    obj.once('destroy', () => sh.destroy());
    return sh;
  }

  // spinning sprite pickup (W coin, or the rare heart crystal),
  // always at high-jump height: a normal jump cannot reach it, a
  // high jump can (math in PICKUPS, config.js). force is a
  // headless-verification hook.
  spawnPickup(force) {
    const heart = force ? force === 'heart'
      : Math.random() < PICKUPS.heartChance && this.lives < 5;
    const type = heart ? 'heart' : 'coin';
    const cfg = PICKUPS[type];
    const h = Phaser.Math.Between(PICKUPS.height[0], PICKUPS.height[1]);
    const pk = this.pickups.create(W + 80, GROUND_Y - h, type).setDepth(5);
    const scale = cfg.displayH / cfg.fh;
    pk.setScale(scale);
    pk.play(type + '-spin');
    pk.anims.setProgress(Math.random()); // desync the spin phase
    pk.body.setAllowGravity(false);
    const bw = PICKUPS.body / scale;
    pk.body.setSize(bw, bw);
    pk.body.setOffset((cfg.fw - bw) / 2, (cfg.fh - bw) / 2);
    pk.setData({ type, baseY: GROUND_Y - h, phase: Math.random() * Math.PI * 2 });
    pk.body.setVelocityX(-this.speed);
    return pk;
  }

  collectPickup(pk) {
    if (!pk.active || this.falling) return;
    const type = pk.getData('type');
    let label;
    if (type === 'heart') { this.lives = Math.min(5, this.lives + 1); label = '+1 HP'; }
    else { this.score += 100; this.meter = Math.min(100, this.meter + 12); label = '+100'; }
    for (let i = 0; i < 8; i++) {
      const sp = this.add.circle(pk.x, pk.y, 3, type === 'heart' ? 0xff8fa8 : 0xffe27a).setDepth(6);
      this.tweens.add({ targets: sp, x: pk.x + Phaser.Math.Between(-46, 46), y: pk.y + Phaser.Math.Between(-46, 30), alpha: 0, duration: 420, onComplete: () => sp.destroy() });
    }
    const t = this.add.text(pk.x, pk.y - 36, label, { fontFamily: 'monospace', fontSize: '20px', color: type === 'heart' ? '#ff8fa8' : '#ffe27a' }).setOrigin(0.5).setDepth(6);
    this.tweens.add({ targets: t, y: t.y - 44, alpha: 0, duration: 650, onComplete: () => t.destroy() });
    pk.destroy();
    this.updateHud();
  }

  updateHud() {
    this.hudScore.setText(`Score ${Math.floor(this.score)}  Kills ${this.kills}`);
    this.hudLives.setText('♥'.repeat(Math.max(0, this.lives)));
    this.meterFill.width = 200 * this.meter / 100;
    this.meterFill.setFillStyle(this.meter >= 100 ? 0xffe27a : 0xffcc33);
  }

  update(time, delta) {
    const dt = delta / 1000;
    // torch flicker runs on the start/game-over screens too, but not
    // while paused (pause overlay should look frozen)
    if (this.state !== 'paused') {
      for (const f of this.flair) {
        if (!f.glow) continue;
        const n = Math.sin(time / 90 + f.phase) * 0.5 + Math.sin(time / 37 + f.phase * 2.7) * 0.5;
        f.glow.setAlpha(0.75 + n * 0.25).setScale(1.6 + n * 0.14);
      }
      this.updateParticles(dt, time);
    }
    if (this.state === 'play') {
      // tilePosition is in texture px, so divide by tileScale for a
      // true 0.25x on-screen parallax; flair moves at the same rate
      const wallDx = this.speed * BG.parallax * dt;
      this.bg.tilePositionX += wallDx / BG.wallTileScale;
      for (const f of [...this.flair]) {
        f.img.x -= wallDx;
        if (f.glow) f.glow.x = f.img.x;
        if (f.img.x < -180) { f.img.destroy(); f.glow?.destroy(); this.flair.splice(this.flair.indexOf(f), 1); }
      }
      this.nextFlairIn -= wallDx;
      if (this.nextFlairIn <= 0) {
        this.spawnFlair(W + 140);
        this.nextFlairIn = Phaser.Math.Between(BG.flairSpacing[0], BG.flairSpacing[1]);
      }
    }

    if (this.state !== 'play') return;

    this.speed = Math.min(640, this.speed + dt * 6);
    this.distance += this.speed * dt / 50;
    this.score += dt * 10;
    this.meter = Math.min(100, this.meter + dt * 1.6);

    // gravity / landing: airborne is explicit state. The old code keyed
    // off player.y, so on the frame a jump started (y still == GROUND_Y)
    // the landing clamp zeroed the jump velocity -> mini hops.
    if (this.airborne) {
      this.player.setVelocityY(this.player.body.velocity.y + GRAVITY * dt);
      if (this.player.body.velocity.y > 0 && this.player.y >= GROUND_Y) {
        this.player.body.reset(180, GROUND_Y); this.player.setVelocityY(0); this.airborne = false;
      }
    }
    // grounded invariant: she runs in place at x=180 on the ground
    // line. If the physics body snaps the sprite off it (large
    // frame step on landing / respawn), reset the body — otherwise
    // she can end up walking below the floor.
    if (!this.airborne && !this.falling && (this.player.x !== 180 || this.player.y !== GROUND_Y))
      this.player.body.reset(180, GROUND_Y);

    const bw = 48 / this.player.scaleX, bh = (this.rolling ? 55 : 135) / this.player.scaleY;
    this.player.body.setSize(bw, bh);
    this.player.body.setOffset((this.player.frame.width - bw) / 2, this.player.frame.height - bh);

    if (this.falling) this.updateFall(dt);
    if (!this.attacking && !this.smashing && !this.rolling && !this.falling) {
      const want = this.airborne ? 'jump' : 'walk';
      if (this.player.anims.currentAnim?.key !== want) this.playAnim(want);
      if (want === 'jump') this.player.anims.pause(this.player.body.velocity.y < 0 ? this.player.anims.currentAnim.frames[6] : this.player.anims.currentAnim.frames[11]);
    }
    this.playerShadow.x = this.player.x;
    this.playerShadow.setAlpha(this.falling ? 0 : this.airborne ? 0.16 : 0.32);
    // i-frames blink her in/out at ~8Hz (62.5ms on / 62.5ms off,
    // alpha 1 <-> 0.1) for the whole invulnerability window —
    // respawn and hurt() alike. Falling sets its own alpha.
    if (!this.falling)
      this.player.setAlpha(time < this.invulnUntil ? (Math.floor(time / 62.5) % 2 ? 0.1 : 1) : 1);

    this.spawnIn -= this.speed * dt;
    if (this.spawnIn <= 0) {
      // gap in px scales with speed: always >=1.5s between spawns
      // (>=2.3s after a trap), so landing from a jump / finishing a
      // roll always leaves reaction time
      this.spawnIn = this.speed * this.spawn();
    }

    this.updateFloor(dt);
    this.updateDragons(dt, time);

    // swing active window (frames 1-9 of 12, by animation frame not
    // clock, so it tracks the axe even if fps dips): anything in axe
    // range (190px ~ axe tip 143 + brute half-width ~50) is hit,
    // including enemies entering range mid-swing. Per-swing guards in
    // damageEnemy/breakObstacle/clangDragon stop double registration.
    if (this.attacking && this.player.anims.currentAnim?.key === 'swing') {
      const f = this.player.anims.currentFrame?.index ?? 0; // 1-based
      if (f >= 2 && f <= 10) {
        for (const e of [...this.enemies.getChildren()])
          if (e.active && !e.getData('pitFall') && Math.abs(e.x - this.player.x) < 190 && Math.abs(e.y - this.player.y) < 200) this.damageEnemy(e);
        for (const o of [...this.obstacles.getChildren()])
          if (o.active && !o.getData('broken') && !o.getData('pitFall') && Math.abs(o.x - this.player.x) < 200 && Math.abs(o.y - this.player.y) < 230) this.breakObstacle(o);
        // dragon ornament is unbreakable: swing clangs off with sparks
        for (const d of this.dragons)
          if (d.clangSwingId !== this.swingId && Math.abs(d.x - this.player.x) < 205 && Math.abs(d.mouthY - this.player.y) < 250) { d.clangSwingId = this.swingId; this.clangDragon(d); }
      }
    }

    for (const e of [...this.enemies.getChildren()]) {
      if (e.getData('pitFall')) { if (this.updatePitFall(e, dt)) e.destroy(); continue; }
      const cfg = ENEMIES[e.getData('type')];
      const knockT = e.getData('knockT') || 0;
      if (knockT > 0) { e.setData('knockT', knockT - dt); e.setVelocityX(300); } // knocked right, +60px total
      else e.setVelocityX(-(this.speed + 90) * cfg.speedMul); // constant approach speed
      const esh = e.getData('shadow'); if (esh) esh.x = e.x;
      if (e.x < -160) e.destroy();
    }
    for (const o of [...this.obstacles.getChildren()]) {
      if (o.getData('pitFall')) { if (this.updatePitFall(o, dt)) o.destroy(); continue; }
      // broken obstacles have their body disabled, so scroll the
      // debris manually with the world until the fade destroys it
      if (o.getData('broken')) o.x -= this.speed * dt;
      else o.body.setVelocityX(-this.speed);
      const osh = o.getData('shadow'); if (osh) { osh.x = o.x - OBSTACLES[o.getData('type')].fw * OBSTACLES[o.getData('type')].scale * 0.08; if (o.getData('broken')) osh.setAlpha(0.14); }
      if (o.x < -260) o.destroy();
    }
    this.pickupIn -= dt;
    if (this.pickupIn <= 0) { this.spawnPickup(); this.pickupIn = Phaser.Math.FloatBetween(12, 20); }
    for (const pk of [...this.pickups.getChildren()]) {
      pk.body.setVelocityX(-this.speed);
      pk.y = pk.getData('baseY') + Math.sin(time / 260 + pk.getData('phase')) * 8;
      if (pk.x < -80) pk.destroy();
    }
    this.updateHud();
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  width: W, height: H,
  parent: 'game',
  backgroundColor: '#2a1e3f',
  physics: { default: 'arcade', arcade: { gravity: { y: 0 }, debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [GameScene],
});
