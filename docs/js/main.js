import { W, H, GROUND_Y, GRAVITY, JUMP_VEL, HIGH_JUMP_VEL, BG, FLAIR, SHEETS, ENEMIES, OBSTACLES } from './config.js';

class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  preload() {
    for (const [key, s] of Object.entries(SHEETS))
      this.load.spritesheet(key, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    for (const [key, s] of Object.entries(ENEMIES))
      this.load.spritesheet('enemy-' + key, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    for (const [key, s] of Object.entries(OBSTACLES))
      this.load.spritesheet('obstacle-' + key, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    this.load.image('wall-tile', 'assets/wall-tile.jpg');
    for (const [key, s] of Object.entries(FLAIR))
      this.load.image('flair-' + key, s.file);
  }

  create() {
    this.state = 'start';
    this.score = 0; this.kills = 0; this.lives = 3; this.meter = 0;
    this.speed = 320; this.distance = 0;
    this.attacking = false; this.smashing = false; this.rolling = false;
    this.airborne = false;
    this.invulnUntil = 0; this.spawnIn = 600; // px until next spawn
    this.pickupIn = 8; // seconds to first coin (then 12-20s, 10% heart)

    // background: procedural castle wall. Seamless brick tileSprite
    // scrolling at BG.parallax (0.25x) world speed above a flat
    // code-drawn stone floor so ground obstacles sit on a clean line.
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
    if (!this.textures.exists('floor')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0x4a4453, 1); g.fillRect(0, 0, 128, H - GROUND_Y);
      g.fillStyle(0x5a5468, 1); g.fillRect(0, 0, 128, 8);
      g.lineStyle(3, 0x38323f, 1); g.lineBetween(0, 0, 0, H - GROUND_Y);
      g.lineStyle(2, 0x403a4a, 1); g.lineBetween(0, 46, 128, 46);
      g.generateTexture('floor', 128, H - GROUND_Y); g.destroy();
    }
    this.floor = this.add.tileSprite(0, GROUND_Y, W, H - GROUND_Y, 'floor').setOrigin(0, 0).setDepth(-1);
    this.add.rectangle(0, GROUND_Y - 3, W, 6, 0x000000, 0.28).setOrigin(0, 0).setDepth(0);
    this.makePickupTextures();

    for (const [key, s] of Object.entries(SHEETS)) {
      const rate = key === 'walk' ? 12 : key === 'roll' ? 23 : key === 'smash' ? 14 : 16;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key, { start: 0, end: s.frames - 1 }), frameRate: rate, repeat: key === 'walk' ? -1 : 0 });
    }
    for (const [key, s] of Object.entries(ENEMIES))
      this.anims.create({ key: 'enemy-' + key, frames: this.anims.generateFrameNumbers('enemy-' + key, { start: 0, end: s.frames - 1 }), frameRate: s.rate, repeat: -1 });
    for (const [key, s] of Object.entries(OBSTACLES))
      this.anims.create({ key: 'break-' + key, frames: this.anims.generateFrameNumbers('obstacle-' + key, { start: 0, end: s.frames - 1 }), frameRate: 18, repeat: 0 });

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
    this.add.text(W - 16, 12, 'v-bg1', { ...style, fontSize: '16px', color: '#ffd7f2' }).setOrigin(1, 0).setDepth(30);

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
      'Space / Up / W — jump · Shift / F — high jump\nDown / S — roll (under barriers)\nJ / X / Click — side swings\nK / C — smash (full meter clears screen)\nP / Esc — pause / resume',
      { fontFamily: 'monospace', fontSize: '20px', color: '#ffffff', align: 'center', lineSpacing: 7 }).setOrigin(0.5);
    this.pauseOverlay.add([pauseDim, pauseTitle,
      ...mkMenuBtn(285, 'Resume', () => this.resumeGame()),
      ...mkMenuBtn(365, 'Restart', () => this.restartFromPause()),
      pauseControls]);

    this.overlay = this.add.container(0, 0).setDepth(20);
    const dim = this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0, 0);
    this.overlayTitle = this.add.text(W / 2, 230, 'GROK WALK', { fontFamily: 'monospace', fontSize: '56px', color: '#ffd7f2' }).setOrigin(0.5);
    this.overlayText = this.add.text(W / 2, 390,
      'Space / Up / W — jump · Shift / F — high jump\nDown / S — roll (under barriers)\nJ / X / Click — side swings\nK / C — smash (full meter clears screen)\nP / Esc — pause\n\nPress Space or tap to start',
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
    if (this.state !== 'play' || this.smashing || this.rolling) return;
    if (!this.airborne) {
      this.airborne = true;
      // normal apex ~190px clears ground obstacles/enemies;
      // high keeps the old ~324px apex. Same animation either way.
      this.player.setVelocityY(high ? -HIGH_JUMP_VEL : -JUMP_VEL);
      this.playAnim('jump');
    }
  }

  roll() {
    if (this.state !== 'play' || this.rolling || this.attacking || this.smashing || !this.onGround()) return;
    this.rolling = true;
    this.playAnim('roll');
    this.player.once('animationcomplete', () => { this.rolling = false; });
  }

  attack() {
    if (this.state !== 'play' || this.attacking || this.smashing) return;
    this.attacking = true;
    this.playAnim('swing');
    this.player.once('animationcomplete', () => { this.attacking = false; });
    // hit window in front of her
    this.time.delayedCall(150, () => {
      for (const e of [...this.enemies.getChildren()]) {
        if (e.active && Math.abs(e.x - this.player.x) < 190 && Math.abs(e.y - this.player.y) < 200) this.damageEnemy(e);
      }
      for (const o of [...this.obstacles.getChildren()]) {
        if (o.active && !o.getData('broken') && Math.abs(o.x - this.player.x) < 200 && Math.abs(o.y - this.player.y) < 230) this.breakObstacle(o);
      }
    });
  }

  smash() {
    if (this.state !== 'play' || this.smashing || this.meter < 100) return;
    this.meter = 0; this.smashing = true; this.attacking = false; this.airborne = false;
    this.player.setVelocityY(0); this.player.y = GROUND_Y;
    this.playAnim('smash');
    this.cameras.main.shake(350, 0.012);
    this.time.delayedCall(550, () => {
      for (const e of [...this.enemies.getChildren()]) if (e.active) this.killEnemy(e);
      for (const o of [...this.obstacles.getChildren()]) if (o.active && !o.getData('broken')) this.breakObstacle(o);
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
  // briefcase block (cyan flash + BLOCK). Per-enemy cooldown stops a
  // single swing registering twice via attack window + overlap.
  damageEnemy(e) {
    const now = this.time.now;
    if (!e.active || now < (e.getData('hitReadyAt') || 0)) return;
    e.setData('hitReadyAt', now + 400);
    const hp = e.getData('hp') - 1;
    e.setData('hp', hp);
    if (hp <= 0) { this.killEnemy(e); return; }
    this.meter = Math.min(100, this.meter + 8);
    const blocked = e.getData('type') === 'secret';
    e.setTint(blocked ? 0x99eeff : 0xffffff);
    this.time.delayedCall(140, () => { if (e.active) e.clearTint(); });
    e.setData('knockUntil', now + 200);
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
    if (now < this.invulnUntil || this.smashing) return;
    this.invulnUntil = now + 1200;
    this.lives--;
    this.cameras.main.shake(200, 0.01);
    this.player.setTint(0xff6666);
    this.time.delayedCall(250, () => this.player.clearTint());
    this.updateHud();
    if (this.lives <= 0) this.gameOver();
  }

  hitEnemy(e) {
    if (this.smashing) { this.killEnemy(e); return; }
    if (this.attacking) { this.damageEnemy(e); return; }
    if (this.time.now < this.invulnUntil) return;
    e.destroy();
    this.hurt();
  }

  hitObstacle(o) {
    if (o.getData('broken')) return;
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

  spawn() {
    const roll = Math.random();
    if (roll < 0.45) {
      const type = this.pickWeighted(ENEMIES);
      const cfg = ENEMIES[type];
      const e = this.enemies.create(W + 110, GROUND_Y, 'enemy-' + type).setOrigin(0.5, 1).setDepth(3);
      e.setScale(cfg.scale);
      e.body.setAllowGravity(false);
      const bw = cfg.hitW / cfg.scale, bh = cfg.hitH / cfg.scale;
      e.body.setSize(bw, bh);
      e.body.setOffset((cfg.fw - bw) / 2, cfg.fh - bh);
      e.setData({ type, hp: cfg.hp, phase: Math.random() * Math.PI * 2, knockUntil: 0, hitReadyAt: 0 });
      e.play('enemy-' + type);
      this.addShadow(e, cfg.hitW + 26);
      e.setVelocityX(-(this.speed + 90) * cfg.speedMul);
    } else {
      // obstacles: ground = jump it or break it, hanging = roll under
      // it or break it (visual bottom cfg.bottom px up; padB shifts
      // the sprite so the artwork, not the frame, sits at bottom).
      // Both breakable by swing.
      const kind = roll < 0.75 ? 'ground' : 'hanging';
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
      if (kind === 'ground') this.addShadow(o, cfg.hitW + 44);
      o.body.setVelocityX(-this.speed);
    }
  }

  addShadow(obj, w) {
    const sh = this.add.ellipse(obj.x, GROUND_Y + 6, w, 16, 0x000000, 0.32).setDepth(1);
    obj.setData('shadow', sh);
    obj.once('destroy', () => sh.destroy());
    return sh;
  }

  makePickupTextures() {
    if (!this.textures.exists('coin')) {
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffc933, 1); g.fillCircle(22, 22, 20);
      g.lineStyle(4, 0xb97e10, 1); g.strokeCircle(22, 22, 18);
      g.fillStyle(0xffe27a, 1); g.fillCircle(22, 22, 12);
      g.fillStyle(0xfff6c9, 1); g.fillCircle(16, 15, 5);
      g.generateTexture('coin', 44, 44); g.clear();
      g.fillStyle(0xff4d6d, 1);
      g.fillCircle(15, 16, 11); g.fillCircle(33, 16, 11);
      g.fillTriangle(5, 20, 43, 20, 24, 44);
      g.fillStyle(0xff8fa8, 1); g.fillCircle(14, 13, 5);
      g.generateTexture('heart', 48, 46); g.destroy();
    }
  }

  spawnPickup() {
    const heart = Math.random() < 0.1 && this.lives < 5;
    const type = heart ? 'heart' : 'coin';
    // coins at high-jump height (~300px up: high apex 324, normal 190
    // cannot reach); hearts reachable by normal or high jump
    const h = heart ? Phaser.Math.Between(170, 300) : Phaser.Math.Between(285, 315);
    const pk = this.pickups.create(W + 80, GROUND_Y - h, type).setDepth(5);
    pk.body.setAllowGravity(false);
    pk.body.setSize(52, 52);
    pk.setData({ type, baseY: GROUND_Y - h, phase: Math.random() * Math.PI * 2 });
    pk.body.setVelocityX(-this.speed);
  }

  collectPickup(pk) {
    if (!pk.active) return;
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
    }
    if (this.state === 'play') {
      // tilePosition is in texture px, so divide by tileScale for a
      // true 0.25x on-screen parallax; flair moves at the same rate
      const wallDx = this.speed * BG.parallax * dt;
      this.bg.tilePositionX += wallDx / BG.wallTileScale;
      this.floor.tilePositionX += this.speed * dt;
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
        this.player.y = GROUND_Y; this.player.setVelocityY(0); this.airborne = false;
      }
    }

    const bw = 48 / this.player.scaleX, bh = (this.rolling ? 55 : 135) / this.player.scaleY;
    this.player.body.setSize(bw, bh);
    this.player.body.setOffset((this.player.frame.width - bw) / 2, this.player.frame.height - bh);

    if (!this.attacking && !this.smashing && !this.rolling) {
      const want = this.airborne ? 'jump' : 'walk';
      if (this.player.anims.currentAnim?.key !== want) this.playAnim(want);
      if (want === 'jump') this.player.anims.pause(this.player.body.velocity.y < 0 ? this.player.anims.currentAnim.frames[6] : this.player.anims.currentAnim.frames[11]);
    }
    this.playerShadow.x = this.player.x; this.playerShadow.setAlpha(this.airborne ? 0.16 : 0.32);
    this.player.setAlpha(time < this.invulnUntil && Math.floor(time / 100) % 2 ? 0.45 : 1);

    this.spawnIn -= this.speed * dt;
    if (this.spawnIn <= 0) {
      this.spawn();
      // gap in px scales with speed: always >=1.5s between spawns,
      // so landing from a jump / finishing a roll always leaves reaction time
      this.spawnIn = this.speed * Phaser.Math.FloatBetween(1.5, 2.1);
    }

    for (const e of [...this.enemies.getChildren()]) {
      const cfg = ENEMIES[e.getData('type')];
      if (time < e.getData('knockUntil')) e.setVelocityX(300); // knocked right
      else {
        let v = (this.speed + 90) * cfg.speedMul;
        if (cfg.wobble) v *= 1 + 0.45 * Math.sin(time / 280 + e.getData('phase')); // erratic shuffle
        e.setVelocityX(-v);
      }
      const esh = e.getData('shadow'); if (esh) esh.x = e.x;
      if (e.x < -160) e.destroy();
    }
    for (const o of [...this.obstacles.getChildren()]) {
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
      if (pk.getData('type') === 'coin') pk.scaleX = Math.abs(Math.sin(time / 220 + pk.getData('phase'))) * 0.85 + 0.15;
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
