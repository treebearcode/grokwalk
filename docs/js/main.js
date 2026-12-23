import { W, H, GROUND_Y, SHEETS } from './config.js';

class GameScene extends Phaser.Scene {
  constructor() { super('game'); }

  preload() {
    for (const [key, s] of Object.entries(SHEETS))
      this.load.spritesheet(key, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    this.load.image('goblin', 'assets/goblin.png');
  }

  create() {
    this.state = 'start';
    this.score = 0; this.kills = 0; this.lives = 3; this.meter = 0;
    this.speed = 320; this.distance = 0;
    this.attacking = false; this.smashing = false; this.rolling = false;
    this.airborne = false;
    this.invulnUntil = 0; this.spawnIn = 600; // px until next spawn

    // background: gradient sky + scrolling ground stripes + distant silhouettes
    const sky = this.add.graphics();
    sky.fillGradientStyle(0x2a1e3f, 0x2a1e3f, 0x6b3a5e, 0x6b3a5e, 1);
    sky.fillRect(0, 0, W, H);
    this.hills = this.add.tileSprite(0, GROUND_Y - 60, W, 120, '__DEFAULT').setOrigin(0, 0).setAlpha(0);
    this.groundGfx = this.add.graphics();
    this.groundOffset = 0;

    for (const [key, s] of Object.entries(SHEETS)) {
      const rate = key === 'walk' ? 12 : key === 'roll' ? 23 : key === 'smash' ? 14 : 16;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key, { start: 0, end: s.frames - 1 }), frameRate: rate, repeat: key === 'walk' ? -1 : 0 });
    }

    this.player = this.physics.add.sprite(180, GROUND_Y, 'walk').setOrigin(0.5, 1);
    this.player.setScale(SHEETS.walk.scale);
    this.player.body.setSize(60, 170).setOffset(52, 50);
    this.player.setCollideWorldBounds(false);
    this.playAnim('walk');

    this.enemies = this.physics.add.group();
    this.obstacles = this.physics.add.group();

    this.physics.add.overlap(this.player, this.enemies, (p, e) => this.hitEnemy(e));
    this.physics.add.overlap(this.player, this.obstacles, (p, o) => this.hitObstacle(o));

    // HUD
    const style = { fontFamily: 'monospace', fontSize: '22px', color: '#ffffff' };
    this.hudScore = this.add.text(16, 12, '', style).setDepth(10);
    this.hudLives = this.add.text(16, 42, '', style).setDepth(10);
    this.meterBg = this.add.rectangle(16, 82, 204, 16, 0x000000, 0.5).setOrigin(0, 0).setDepth(10);
    this.meterFill = this.add.rectangle(18, 84, 0, 12, 0xffcc33).setOrigin(0, 0).setDepth(11);
    this.add.text(16, 102, 'SMASH (K)', { ...style, fontSize: '14px' }).setDepth(10);
    this.add.text(W - 16, 12, 'v-pause1', { ...style, fontSize: '16px', color: '#ffd7f2' }).setOrigin(1, 0).setDepth(30);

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
      'Space / Up / W — jump\nDown / S — roll (under barriers)\nJ / X / Click — side swings\nK / C — smash (full meter clears screen)\nP / Esc — pause / resume',
      { fontFamily: 'monospace', fontSize: '20px', color: '#ffffff', align: 'center', lineSpacing: 7 }).setOrigin(0.5);
    this.pauseOverlay.add([pauseDim, pauseTitle,
      ...mkMenuBtn(285, 'Resume', () => this.resumeGame()),
      ...mkMenuBtn(365, 'Restart', () => this.restartFromPause()),
      pauseControls]);

    this.overlay = this.add.container(0, 0).setDepth(20);
    const dim = this.add.rectangle(0, 0, W, H, 0x000000, 0.55).setOrigin(0, 0);
    this.overlayTitle = this.add.text(W / 2, 230, 'GROK WALK', { fontFamily: 'monospace', fontSize: '56px', color: '#ffd7f2' }).setOrigin(0.5);
    this.overlayText = this.add.text(W / 2, 390,
      'Space / Up / W — jump\nDown / S — roll (under barriers)\nJ / X / Click — side swings\nK / C — smash (full meter clears screen)\nP / Esc — pause\n\nPress Space or tap to start',
      { fontFamily: 'monospace', fontSize: '22px', color: '#ffffff', align: 'center', lineSpacing: 8 }).setOrigin(0.5);
    this.overlay.add([dim, this.overlayTitle, this.overlayText]);

    // input
    this.keys = this.input.keyboard.addKeys('SPACE,UP,W,DOWN,S,J,X,K,C,R');
    this.input.keyboard.on('keydown-SPACE', () => this.primaryAction());
    this.input.keyboard.on('keydown-UP', () => this.jump());
    this.input.keyboard.on('keydown-W', () => this.jump());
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

  makeTouchButtons() {
    const btns = [
      ['JUMP', 70, () => this.jump()],
      ['ROLL', 200, () => this.roll()],
      ['SWING', W - 200, () => this.attack()],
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

  jump() {
    if (this.state !== 'play' || this.smashing || this.rolling) return;
    if (!this.airborne) {
      this.airborne = true;
      this.player.setVelocityY(-1240); // apex ~324px simulated (was ~415px: could jump over everything)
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
        if (e.active && Math.abs(e.x - this.player.x) < 190 && Math.abs(e.y - this.player.y) < 200) this.killEnemy(e);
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
      for (const o of [...this.obstacles.getChildren()]) if (o.active) o.destroy();
      this.cameras.main.flash(180, 255, 220, 150);
    });
    this.player.once('animationcomplete', () => { this.smashing = false; });
    this.updateHud();
  }

  killEnemy(e) {
    this.kills++; this.score += 100;
    this.meter = Math.min(100, this.meter + 18);
    const t = this.add.text(e.x, e.y - 160, '+100', { fontFamily: 'monospace', fontSize: '20px', color: '#ffe27a' }).setOrigin(0.5);
    this.tweens.add({ targets: t, y: t.y - 50, alpha: 0, duration: 600, onComplete: () => t.destroy() });
    e.destroy();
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
    if (this.attacking || this.smashing) { this.killEnemy(e); return; }
    if (this.time.now < this.invulnUntil) return;
    e.destroy();
    this.hurt();
  }

  hitObstacle(o) {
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

  spawn() {
    const roll = Math.random();
    if (roll < 0.45) {
      const e = this.enemies.create(W + 80, GROUND_Y, 'goblin').setOrigin(0.5, 1);
      e.setFlipX(true);
      e.body.setAllowGravity(false);
      e.body.setSize(60, 120).setOffset(22, 30);
      e.setVelocityX(-(this.speed + 90));
      this.tweens.add({ targets: e, y: GROUND_Y - 8, duration: 220, yoyo: true, repeat: -1 });
    } else if (roll < 0.75) {
      // ground obstacle: jump it (visual 44x48, forgiving 30x36 hitbox)
      const o = this.add.rectangle(W + 60, GROUND_Y, 44, 48, 0x8a5a3b).setOrigin(0.5, 1);
      this.physics.add.existing(o); this.obstacles.add(o);
      o.body.setAllowGravity(false);
      o.body.setSize(30, 36); o.body.setOffset(7, 12);
      o.body.setVelocityX(-this.speed);
      const label = this.add.text(0, 0, '🪨', { fontSize: '44px' }).setOrigin(0.5);
      o.setData('label', label);
    } else {
      // overhead barrier: roll under it (visual 70x120, bottom 105px up;
      // forgiving 44x100 hitbox, bottom 115px up: standing 135 hits, roll 55 clears by 60)
      const o = this.add.rectangle(W + 60, GROUND_Y - 105, 70, 120, 0x4a6b8a).setOrigin(0.5, 1);
      this.physics.add.existing(o); this.obstacles.add(o);
      o.body.setAllowGravity(false);
      o.body.setSize(44, 100); o.body.setOffset(13, 10);
      o.body.setVelocityX(-this.speed);
      const label = this.add.text(0, 0, '🪧', { fontSize: '44px' }).setOrigin(0.5);
      o.setData('label', label);
    }
  }

  updateHud() {
    this.hudScore.setText(`Score ${Math.floor(this.score)}  Kills ${this.kills}`);
    this.hudLives.setText('♥'.repeat(Math.max(0, this.lives)));
    this.meterFill.width = 200 * this.meter / 100;
    this.meterFill.setFillStyle(this.meter >= 100 ? 0xffe27a : 0xffcc33);
  }

  update(time, delta) {
    const dt = delta / 1000;
    // ground
    this.groundOffset = (this.groundOffset + (this.state === 'play' ? this.speed * dt : 0)) % 64;
    const g = this.groundGfx;
    g.clear();
    g.fillStyle(0x3d2b4f, 1); g.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    g.fillStyle(0xffd7f2, 1); g.fillRect(0, GROUND_Y, W, 4);
    g.fillStyle(0x54397a, 1);
    for (let x = -this.groundOffset; x < W; x += 64) g.fillRect(x, GROUND_Y + 18, 34, 6);

    if (this.state !== 'play') return;

    this.speed = Math.min(640, this.speed + dt * 6);
    this.distance += this.speed * dt / 50;
    this.score += dt * 10;
    this.meter = Math.min(100, this.meter + dt * 1.6);

    // gravity / landing: airborne is explicit state. The old code keyed
    // off player.y, so on the frame a jump started (y still == GROUND_Y)
    // the landing clamp zeroed the jump velocity -> mini hops.
    if (this.airborne) {
      this.player.setVelocityY(this.player.body.velocity.y + 2300 * dt);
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
    this.player.setAlpha(time < this.invulnUntil && Math.floor(time / 100) % 2 ? 0.45 : 1);

    this.spawnIn -= this.speed * dt;
    if (this.spawnIn <= 0) {
      this.spawn();
      // gap in px scales with speed: always >=1.5s between spawns,
      // so landing from a jump / finishing a roll always leaves reaction time
      this.spawnIn = this.speed * Phaser.Math.FloatBetween(1.5, 2.1);
    }

    for (const group of [this.enemies, this.obstacles]) {
      for (const o of [...group.getChildren()]) {
        if (group === this.enemies) o.setVelocityX(-(this.speed + 90)); else o.body.setVelocityX(-this.speed);
        const label = o.getData && o.getData('label');
        if (label) label.setPosition(o.x, o.y - o.height / 2);
        if (o.x < -120) { if (label) label.destroy(); o.destroy(); }
      }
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
