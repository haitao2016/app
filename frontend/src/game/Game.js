// 星海征途 - Game engine (canvas-based 2D top-down)
import { techStats } from './tech';

const TAU = Math.PI * 2;

// World ring radii (in world coordinates centered at 0,0)
export const WORLD = {
  innerR: 700,    // boundary outer-edge of inner ring (Core Abyss)
  middleR: 1500,  // boundary outer-edge of middle ring (Turbulent)
  outerR: 2400,   // boundary of outer ring (safe Fragment Shoals)
};

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class Game {
  constructor(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { willReadFrequently: false });
    this.opts = opts; // { onUpdate, onSeasonEnd, ownedTech, name, initial }
    this.running = false;
    this.lastTs = 0;
    this.dpr = window.devicePixelRatio || 1;

    // Camera follows player
    this.cam = { x: 0, y: 0 };
    this.viewW = 0;
    this.viewH = 0;

    // Time / season
    const init = opts.initial || {};
    this.day = init.day ?? 1;
    this.dayTimer = 0;
    this.dayLength = 22; // seconds per in-game day
    this.score = init.score ?? 0;

    // Resources
    this.resources = init.resources || { metal: 0, energy: 0, blueprint: 0, ancient_key: 0 };

    // Owned tech & derived stats
    this.owned = [...(opts.ownedTech || ['w1'])];
    this.recomputeStats();

    // Player - start in outer ring (safe zone)
    const startR = (WORLD.middleR + WORLD.outerR) / 2;
    this.player = {
      x: 0, y: startR,
      vx: 0, vy: 0,
      angle: -Math.PI / 2,
      hpMax: 100, hp: 100,
      shieldMax: 0, shield: 0,
      fireCooldown: 0,
      hitFlash: 0,
    };
    this.applyStatsToPlayer(true);
    this.cam.x = this.player.x;
    this.cam.y = this.player.y;

    // Entities
    this.enemies = [];
    this.bullets = [];
    this.eBullets = [];
    this.asteroids = [];
    this.particles = [];
    this.pickups = [];
    this.toasts = [];

    // Input
    this.keys = {};
    this.mouse = { x: 0, y: 0, down: false };
    this.useMouseAim = false;

    this.spawnInitial();
    this.bindInput();
  }

  recomputeStats() {
    this.stats = techStats(this.owned);
  }

  applyStatsToPlayer(reset) {
    const s = this.stats;
    const newHpMax = Math.round((100 + s.hpBonus) * s.allBonus);
    if (reset) {
      this.player.hpMax = newHpMax;
      this.player.hp = newHpMax;
    } else {
      const ratio = this.player.hp / this.player.hpMax;
      this.player.hpMax = newHpMax;
      this.player.hp = Math.min(newHpMax, Math.round(newHpMax * ratio));
    }
    this.player.shieldMax = Math.round(s.shieldMax * s.allBonus);
    if (reset) this.player.shield = this.player.shieldMax;
    else this.player.shield = Math.min(this.player.shieldMax, this.player.shield);
  }

  bindInput() {
    this._kd = (e) => {
      this.keys[e.key.toLowerCase()] = true;
      if (e.key === ' ') e.preventDefault();
    };
    this._ku = (e) => { this.keys[e.key.toLowerCase()] = false; };
    this._mm = (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      this.useMouseAim = true;
    };
    this._md = () => { this.mouse.down = true; };
    this._mu = () => { this.mouse.down = false; };
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    this.canvas.addEventListener('mousemove', this._mm);
    this.canvas.addEventListener('mousedown', this._md);
    this.canvas.addEventListener('mouseup', this._mu);
  }

  unbindInput() {
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    this.canvas.removeEventListener('mousemove', this._mm);
    this.canvas.removeEventListener('mousedown', this._md);
    this.canvas.removeEventListener('mouseup', this._mu);
  }

  spawnInitial() {
    // Asteroids around outer ring
    for (let i = 0; i < 30; i++) this.spawnAsteroid('outer');
    for (let i = 0; i < 20; i++) this.spawnAsteroid('middle');
    // Some enemies in middle and inner
    for (let i = 0; i < 8; i++) this.spawnEnemy('drone', 'middle');
    for (let i = 0; i < 4; i++) this.spawnEnemy('aberration', 'inner');
    for (let i = 0; i < 2; i++) this.spawnEnemy('guard', 'inner');
  }

  spawnAsteroid(zone) {
    const [r0, r1] = zone === 'outer' ? [WORLD.middleR + 100, WORLD.outerR - 80]
                                       : [WORLD.innerR + 80, WORLD.middleR - 80];
    const ang = rand(0, TAU);
    const r = rand(r0, r1);
    const type = Math.random() < 0.55 ? 'metal' : 'energy';
    this.asteroids.push({
      x: Math.cos(ang) * r, y: Math.sin(ang) * r,
      type,
      hp: type === 'metal' ? 24 : 18,
      hpMax: type === 'metal' ? 24 : 18,
      r: rand(14, 22),
      spin: rand(-0.4, 0.4),
      rot: rand(0, TAU),
    });
  }

  spawnEnemy(kind, zone) {
    const [r0, r1] = zone === 'middle' ? [WORLD.innerR + 80, WORLD.middleR - 60]
                                       : [60, WORLD.innerR - 80];
    const ang = rand(0, TAU);
    const r = rand(r0, r1);
    const cfg = {
      drone:       { hp: 32,  speed: 70,  fire: 1.4, dmg: 8,  size: 11, color: '#ff8a4d', range: 260, score: 30, blueprint: 0.18, key: 0 },
      aberration:  { hp: 80,  speed: 55,  fire: 1.0, dmg: 14, size: 14, color: '#ff3df0', range: 320, score: 80, blueprint: 0.45, key: 0 },
      guard:       { hp: 180, speed: 38,  fire: 0.7, dmg: 22, size: 18, color: '#b46cff', range: 380, score: 220, blueprint: 0.85, key: 0.35 },
    }[kind];
    this.enemies.push({
      kind,
      x: Math.cos(ang) * r, y: Math.sin(ang) * r,
      vx: 0, vy: 0,
      angle: rand(0, TAU),
      hp: cfg.hp, hpMax: cfg.hp,
      cfg,
      fireCd: rand(0, 1.5),
      hitFlash: 0,
      disabledTimer: 0, // when low hp can be hijacked
    });
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.viewW = rect.width;
    this.viewH = rect.height;
    this.canvas.width = Math.floor(rect.width * this.dpr);
    this.canvas.height = Math.floor(rect.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  start() {
    this.running = true;
    this.resize();
    const loop = (ts) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000 || 0.016);
      this.lastTs = ts;
      this.update(dt);
      this.render();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame((ts) => { this.lastTs = ts; loop(ts); });
  }

  stop() {
    this.running = false;
    this.unbindInput();
  }

  toast(msg, color = '#ffb84d') {
    this.toasts.push({ msg, color, t: 1.6 });
  }

  update(dt) {
    // Day clock
    this.dayTimer += dt;
    if (this.dayTimer >= this.dayLength) {
      this.dayTimer = 0;
      this.day += 1;
      this.spawnEnemy('drone', 'middle');
      if (this.day % 2 === 0) this.spawnEnemy('aberration', 'inner');
      if (this.day % 4 === 0) this.spawnEnemy('guard', 'inner');
      if (this.day > 30) {
        this.opts.onSeasonEnd && this.opts.onSeasonEnd();
        this.stop();
        return;
      }
    }

    // Player input
    this.handlePlayer(dt);

    // Update enemies
    for (const e of this.enemies) this.updateEnemy(e, dt);
    // Update asteroids
    for (const a of this.asteroids) { a.rot += a.spin * dt; }
    // Bullets
    this.updateBullets(dt);
    this.updateEBullets(dt);
    // Particles
    for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.t -= dt; }
    this.particles = this.particles.filter(p => p.t > 0);

    // Pickups
    for (const p of this.pickups) {
      const d = dist(p, this.player);
      if (d < 200) {
        const ang = Math.atan2(this.player.y - p.y, this.player.x - p.x);
        const sp = 220;
        p.x += Math.cos(ang) * sp * dt;
        p.y += Math.sin(ang) * sp * dt;
      }
      if (d < 22) {
        if (p.type === 'metal') this.resources.metal += p.amt;
        if (p.type === 'energy') this.resources.energy += p.amt;
        if (p.type === 'blueprint') this.resources.blueprint += p.amt;
        if (p.type === 'ancient_key') this.resources.ancient_key += p.amt;
        p.dead = true;
      }
    }
    this.pickups = this.pickups.filter(p => !p.dead);

    // Toasts
    for (const t of this.toasts) t.t -= dt;
    this.toasts = this.toasts.filter(t => t.t > 0);

    // Shield regen
    if (this.stats.shieldRegen > 0 && this.player.shield < this.player.shieldMax) {
      this.player.shield = Math.min(this.player.shieldMax, this.player.shield + this.stats.shieldRegen * dt);
    }
    if (this.player.hitFlash > 0) this.player.hitFlash -= dt;

    // Camera follow
    this.cam.x += (this.player.x - this.cam.x) * 0.12;
    this.cam.y += (this.player.y - this.cam.y) * 0.12;

    // Push UI update
    this.opts.onUpdate && this.opts.onUpdate({
      day: this.day,
      dayProgress: this.dayTimer / this.dayLength,
      score: this.score,
      resources: { ...this.resources },
      hp: this.player.hp, hpMax: this.player.hpMax,
      shield: this.player.shield, shieldMax: this.player.shieldMax,
      aiCoreLevel: this.stats.aiCoreLevel,
      zone: this.currentZone(),
      ownedTech: [...this.owned],
    });

    // Death check
    if (this.player.hp <= 0) {
      this.opts.onSeasonEnd && this.opts.onSeasonEnd({ died: true });
      this.stop();
    }
  }

  currentZone() {
    const r = Math.hypot(this.player.x, this.player.y);
    if (r < WORLD.innerR) return 'inner';
    if (r < WORLD.middleR) return 'middle';
    return 'outer';
  }

  handlePlayer(dt) {
    const speed = 240 * this.stats.speedMul * this.stats.allBonus;
    let ax = 0, ay = 0;
    if (this.keys['w'] || this.keys['arrowup']) ay -= 1;
    if (this.keys['s'] || this.keys['arrowdown']) ay += 1;
    if (this.keys['a'] || this.keys['arrowleft']) ax -= 1;
    if (this.keys['d'] || this.keys['arrowright']) ax += 1;
    const m = Math.hypot(ax, ay) || 1;
    this.player.vx = (ax / m) * speed;
    this.player.vy = (ay / m) * speed;
    this.player.x += this.player.vx * dt;
    this.player.y += this.player.vy * dt;
    // bound to outer
    const rr = Math.hypot(this.player.x, this.player.y);
    if (rr > WORLD.outerR - 40) {
      const ang = Math.atan2(this.player.y, this.player.x);
      this.player.x = Math.cos(ang) * (WORLD.outerR - 40);
      this.player.y = Math.sin(ang) * (WORLD.outerR - 40);
    }

    // Aim: mouse if available, else towards nearest enemy / asteroid
    let aimAng = this.player.angle;
    if (this.useMouseAim) {
      const mx = this.mouse.x - this.viewW / 2 + this.cam.x - this.player.x;
      const my = this.mouse.y - this.viewH / 2 + this.cam.y - this.player.y;
      aimAng = Math.atan2(my, mx);
    } else {
      // fallback: nearest target
      const tgt = this.findNearestTarget();
      if (tgt) aimAng = Math.atan2(tgt.y - this.player.y, tgt.x - this.player.x);
    }
    // Smooth turn
    const turnRate = 8 * this.stats.turnMul;
    let diff = ((aimAng - this.player.angle + Math.PI * 3) % TAU) - Math.PI;
    this.player.angle += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));

    // Fire (auto when SPACE or LMB held, also auto if any nearby target)
    this.player.fireCooldown -= dt;
    const wantFire = this.keys[' '] || this.mouse.down || true; // auto-fire
    if (wantFire && this.player.fireCooldown <= 0) {
      const target = this.findNearestTarget(this.stats.range);
      if (target) {
        this.fireBullet();
        const baseRate = 0.22;
        this.player.fireCooldown = baseRate / this.stats.fireRateMul;
      }
    }

    // Hijack (E)
    if (this.keys['e'] && this.stats.hijackUnlocked) {
      this.tryHijack();
    }
  }

  findNearestTarget(maxR = 99999) {
    let best = null, bd = maxR;
    for (const e of this.enemies) {
      const d = dist(e, this.player);
      if (d < bd) { bd = d; best = e; }
    }
    for (const a of this.asteroids) {
      const d = dist(a, this.player);
      if (d < bd && d < 360) { bd = d; best = a; }
    }
    return best;
  }

  fireBullet() {
    const baseDmg = 12;
    const dmg = baseDmg * this.stats.dmgMul * this.stats.allBonus;
    const speed = 720;
    const ang = this.player.angle;
    const offsets = this.stats.splitShot ? [-0.12, 0, 0.12] : [0];
    for (const off of offsets) {
      const a = ang + off;
      this.bullets.push({
        x: this.player.x + Math.cos(a) * 18,
        y: this.player.y + Math.sin(a) * 18,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: this.stats.range / speed,
        dmg,
        pierce: this.stats.pierce,
      });
    }
  }

  updateBullets(dt) {
    for (const b of this.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      // hit asteroids
      for (const a of this.asteroids) {
        if (a.dead) continue;
        if (Math.hypot(b.x - a.x, b.y - a.y) < a.r) {
          a.hp -= b.dmg;
          this.spark(b.x, b.y, a.type === 'metal' ? '#9bd9ff' : '#ffeb6c');
          if (b.pierce > 0) b.pierce -= 1; else b.dead = true;
          if (a.hp <= 0) this.breakAsteroid(a);
          break;
        }
      }
      if (b.dead) continue;
      // hit enemies
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(b.x - e.x, b.y - e.y) < e.cfg.size + 4) {
          e.hp -= b.dmg;
          e.hitFlash = 0.12;
          this.spark(b.x, b.y, e.cfg.color);
          if (b.pierce > 0) b.pierce -= 1; else b.dead = true;
          if (e.hp <= 0) this.killEnemy(e);
          break;
        }
      }
    }
    this.bullets = this.bullets.filter(b => !b.dead && b.life > 0);
  }

  updateEBullets(dt) {
    for (const b of this.eBullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (Math.hypot(b.x - this.player.x, b.y - this.player.y) < 14) {
        const reduced = b.dmg * (1 - this.stats.dmgReduce);
        // shield first
        if (this.player.shield > 0) {
          const absorbed = Math.min(this.player.shield, reduced);
          this.player.shield -= absorbed;
          const rem = reduced - absorbed;
          if (rem > 0) this.player.hp -= rem;
        } else {
          this.player.hp -= reduced;
        }
        this.player.hitFlash = 0.18;
        b.dead = true;
        this.spark(b.x, b.y, '#ff3a5c');
      }
    }
    this.eBullets = this.eBullets.filter(b => !b.dead && b.life > 0);
  }

  breakAsteroid(a) {
    a.dead = true;
    const drops = a.type === 'metal' ? randInt(3, 6) : randInt(2, 5);
    for (let i = 0; i < drops; i++) {
      this.pickups.push({
        type: a.type,
        amt: a.type === 'metal' ? 2 : 2,
        x: a.x + rand(-12, 12),
        y: a.y + rand(-12, 12),
      });
    }
    for (let i = 0; i < 12; i++) this.spark(a.x, a.y, a.type === 'metal' ? '#9bd9ff' : '#ffeb6c');
    // Replace it elsewhere
    setTimeout(() => this.spawnAsteroid(Math.random() < 0.6 ? 'outer' : 'middle'), 4000);
  }

  killEnemy(e) {
    e.dead = true;
    this.score += e.cfg.score;
    for (let i = 0; i < 18; i++) this.spark(e.x, e.y, e.cfg.color);
    // Drops
    if (Math.random() < e.cfg.blueprint) {
      this.pickups.push({ type: 'blueprint', amt: 1 + this.stats.blueprintBonus, x: e.x, y: e.y });
    }
    if (e.cfg.key && Math.random() < e.cfg.key) {
      this.pickups.push({ type: 'ancient_key', amt: 1, x: e.x, y: e.y });
    }
    this.pickups.push({ type: 'energy', amt: 3, x: e.x + 6, y: e.y - 6 });
    // Respawn
    const zone = e.kind === 'drone' ? 'middle' : 'inner';
    setTimeout(() => this.spawnEnemy(e.kind, zone), 5000 + Math.random() * 4000);
  }

  tryHijack() {
    const range = this.stats.hijackRange;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = dist(e, this.player);
      if (d < range && e.hp / e.hpMax < 0.25) {
        // Successful hijack
        e.hp = 0;
        e.dead = true;
        this.score += Math.round(e.cfg.score * 1.5);
        const bp = 1 + this.stats.blueprintBonus + (e.kind === 'guard' ? 2 : e.kind === 'aberration' ? 1 : 0);
        this.resources.blueprint += bp;
        if (e.cfg.key && Math.random() < 0.6) this.resources.ancient_key += 1;
        for (let i = 0; i < 30; i++) this.spark(e.x, e.y, '#ff3df0');
        this.toast(`权限劫持成功 +${bp} 蓝图`, '#ff3df0');
        const zone = e.kind === 'drone' ? 'middle' : 'inner';
        setTimeout(() => this.spawnEnemy(e.kind, zone), 5000 + Math.random() * 4000);
        return;
      }
    }
  }

  updateEnemy(e, dt) {
    if (e.dead) return;
    const d = dist(e, this.player);
    const range = e.cfg.range;
    const desired = Math.max(120, range * 0.7);
    let mx = 0, my = 0;
    if (d < desired - 30) {
      mx = (e.x - this.player.x) / d;
      my = (e.y - this.player.y) / d;
    } else if (d > desired + 30) {
      mx = (this.player.x - e.x) / d;
      my = (this.player.y - e.y) / d;
    } else {
      mx = -(this.player.y - e.y) / d;
      my = (this.player.x - e.x) / d;
    }
    e.x += mx * e.cfg.speed * dt;
    e.y += my * e.cfg.speed * dt;
    e.angle = Math.atan2(this.player.y - e.y, this.player.x - e.x);
    if (e.hitFlash > 0) e.hitFlash -= dt;
    // Fire
    e.fireCd -= dt;
    if (d < range && e.fireCd <= 0) {
      const ang = e.angle + rand(-0.06, 0.06);
      const speed = 380;
      this.eBullets.push({
        x: e.x + Math.cos(ang) * e.cfg.size,
        y: e.y + Math.sin(ang) * e.cfg.size,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        life: range / speed + 0.4,
        dmg: e.cfg.dmg,
        color: e.cfg.color,
      });
      e.fireCd = 1 / e.cfg.fire;
    }
  }

  spark(x, y, color) {
    const ang = rand(0, TAU);
    const sp = rand(20, 90);
    this.particles.push({
      x, y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp,
      t: rand(0.25, 0.6),
      color,
    });
  }

  // ---------- Render ----------
  render() {
    const ctx = this.ctx;
    const w = this.viewW, h = this.viewH;
    // Clear with deep space gradient
    ctx.fillStyle = '#04020a';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2 - this.cam.x, h / 2 - this.cam.y);

    // Parallax stars (cheap)
    this.drawStars(ctx);

    // Rings
    this.drawRings(ctx);

    // Grid
    this.drawGrid(ctx);

    // Star Dome Ark at center
    this.drawArk(ctx);

    // Asteroids
    for (const a of this.asteroids) if (!a.dead) this.drawAsteroid(ctx, a);
    // Pickups
    for (const p of this.pickups) this.drawPickup(ctx, p);
    // Enemies
    for (const e of this.enemies) if (!e.dead) this.drawEnemy(ctx, e);
    // Bullets
    for (const b of this.bullets) this.drawBullet(ctx, b, '#00f0ff');
    for (const b of this.eBullets) this.drawBullet(ctx, b, b.color || '#ff3a5c');
    // Particles
    for (const p of this.particles) this.drawParticle(ctx, p);
    // Player
    this.drawPlayer(ctx);

    ctx.restore();

    // Edge minimap
    this.drawMinimap(ctx);
    // Toasts
    this.drawToasts(ctx);
  }

  drawStars(ctx) {
    // generated star pattern based on world coordinates
    ctx.save();
    for (let i = 0; i < 60; i++) {
      const x = ((i * 173 + 91) % 4000) - 2000;
      const y = ((i * 257 + 41) % 4000) - 2000;
      const r = (i % 3) * 0.6 + 0.5;
      ctx.fillStyle = i % 5 === 0 ? '#b46cff' : '#fff';
      ctx.globalAlpha = 0.6;
      ctx.fillRect(x, y, r, r);
    }
    ctx.restore();
  }

  drawRings(ctx) {
    const draw = (r, color, alpha = 0.18) => {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 12]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    };
    // Inner danger glow
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, WORLD.innerR);
    grad.addColorStop(0, 'rgba(255, 61, 240, 0.10)');
    grad.addColorStop(1, 'rgba(255, 61, 240, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, WORLD.innerR, 0, TAU); ctx.fill();

    draw(WORLD.innerR, '#ff3df0', 0.5);
    draw(WORLD.middleR, '#b46cff', 0.4);
    draw(WORLD.outerR, '#00f0ff', 0.3);
  }

  drawGrid(ctx) {
    ctx.strokeStyle = 'rgba(126, 86, 255, 0.10)';
    ctx.lineWidth = 1;
    const step = 200;
    const cx = this.cam.x, cy = this.cam.y;
    const startX = Math.floor((cx - this.viewW / 2) / step) * step;
    const endX = cx + this.viewW / 2 + step;
    const startY = Math.floor((cy - this.viewH / 2) / step) * step;
    const endY = cy + this.viewH / 2 + step;
    ctx.beginPath();
    for (let x = startX; x < endX; x += step) {
      ctx.moveTo(x, startY); ctx.lineTo(x, endY);
    }
    for (let y = startY; y < endY; y += step) {
      ctx.moveTo(startX, y); ctx.lineTo(endX, y);
    }
    ctx.stroke();
  }

  drawArk(ctx) {
    ctx.save();
    const t = performance.now() / 1000;
    ctx.rotate(t * 0.2);
    ctx.fillStyle = 'rgba(0,240,255,0.15)';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ctx.lineTo(Math.cos(a) * 36, Math.sin(a) * 36);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
  }

  drawAsteroid(ctx, a) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot);
    ctx.fillStyle = a.type === 'metal' ? '#3a4a6a' : '#5a3d20';
    ctx.strokeStyle = a.type === 'metal' ? '#9bd9ff' : '#ffeb6c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const sides = 6;
    for (let i = 0; i < sides; i++) {
      const ang = (i / sides) * TAU;
      const r = a.r * (0.85 + ((i * 73) % 30) / 100);
      ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Glow nodes
    ctx.fillStyle = a.type === 'metal' ? '#9bd9ff' : '#ffeb6c';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(0, 0, 2, 0, TAU); ctx.fill();
    ctx.restore();
  }

  drawPickup(ctx, p) {
    const colors = { metal: '#9bd9ff', energy: '#ffeb6c', blueprint: '#ff3df0', ancient_key: '#b46cff' };
    ctx.save();
    ctx.fillStyle = colors[p.type] || '#fff';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, TAU); ctx.fill();
    ctx.restore();
  }

  drawEnemy(ctx, e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);
    const flash = e.hitFlash > 0 ? '#fff' : e.cfg.color;
    ctx.fillStyle = flash;
    ctx.shadowColor = e.cfg.color;
    ctx.shadowBlur = 10;
    if (e.kind === 'drone') {
      ctx.beginPath();
      ctx.moveTo(e.cfg.size, 0);
      ctx.lineTo(-e.cfg.size * 0.7, e.cfg.size * 0.7);
      ctx.lineTo(-e.cfg.size * 0.4, 0);
      ctx.lineTo(-e.cfg.size * 0.7, -e.cfg.size * 0.7);
      ctx.closePath();
      ctx.fill();
    } else if (e.kind === 'aberration') {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const r = e.cfg.size * (i % 2 ? 0.55 : 1);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    } else { // guard
      ctx.beginPath();
      ctx.moveTo(e.cfg.size, 0);
      ctx.lineTo(0, e.cfg.size);
      ctx.lineTo(-e.cfg.size, 0);
      ctx.lineTo(0, -e.cfg.size);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#04020a';
      ctx.beginPath(); ctx.arc(0, 0, e.cfg.size * 0.3, 0, TAU); ctx.fill();
    }
    ctx.restore();
    // HP bar
    const w = e.cfg.size * 2;
    const ratio = e.hp / e.hpMax;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(e.x - w / 2, e.y - e.cfg.size - 8, w, 3);
    ctx.fillStyle = ratio < 0.25 ? '#ff3df0' : '#00f0ff';
    ctx.fillRect(e.x - w / 2, e.y - e.cfg.size - 8, w * ratio, 3);
    // Hijack hint
    if (ratio < 0.25 && this.stats.hijackUnlocked && dist(e, this.player) < this.stats.hijackRange) {
      ctx.strokeStyle = '#ff3df0';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.cfg.size + 8 + Math.sin(performance.now()/120) * 2, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  drawBullet(ctx, b, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawParticle(ctx, p) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.t);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 2, 2);
    ctx.restore();
  }

  drawPlayer(ctx) {
    const p = this.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    // Aim line (subtle)
    ctx.strokeStyle = 'rgba(0,240,255,0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(p.angle) * 80, Math.sin(p.angle) * 80);
    ctx.stroke();

    ctx.rotate(p.angle);

    // Engine trail
    if (Math.abs(p.vx) + Math.abs(p.vy) > 10) {
      ctx.fillStyle = 'rgba(0, 240, 255, 0.4)';
      ctx.beginPath();
      ctx.moveTo(-12, 4);
      ctx.lineTo(-22 - Math.random() * 6, 0);
      ctx.lineTo(-12, -4);
      ctx.closePath();
      ctx.fill();
    }

    // Body
    const bodyColor = p.hitFlash > 0 ? '#fff' : '#00f0ff';
    ctx.fillStyle = bodyColor;
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, 9);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, -9);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    // Core dot
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(2, 0, 2, 0, TAU); ctx.fill();
    ctx.restore();

    // Shield ring
    if (p.shield > 0) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = `rgba(180, 108, 255, ${0.3 + 0.3 * (p.shield / p.shieldMax)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawMinimap(ctx) {
    const size = 130;
    const x = this.viewW - size - 16;
    const y = this.viewH - size - 16;
    ctx.save();
    ctx.fillStyle = 'rgba(8, 6, 24, 0.78)';
    ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.4)';
    ctx.strokeRect(x, y, size, size);
    const cx = x + size / 2, cy = y + size / 2;
    const scale = (size / 2 - 4) / WORLD.outerR;
    // rings
    const drawR = (r, color) => {
      ctx.strokeStyle = color;
      ctx.beginPath(); ctx.arc(cx, cy, r * scale, 0, TAU); ctx.stroke();
    };
    drawR(WORLD.innerR, 'rgba(255,61,240,0.6)');
    drawR(WORLD.middleR, 'rgba(180,108,255,0.5)');
    drawR(WORLD.outerR, 'rgba(0,240,255,0.5)');
    // Ark
    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(cx - 1, cy - 1, 3, 3);
    // enemies
    for (const e of this.enemies) if (!e.dead) {
      const ex = cx + e.x * scale, ey = cy + e.y * scale;
      if (ex > x && ex < x + size && ey > y && ey < y + size) {
        ctx.fillStyle = e.cfg.color;
        ctx.fillRect(ex - 1, ey - 1, 2, 2);
      }
    }
    // player
    ctx.fillStyle = '#fff';
    ctx.fillRect(cx + this.player.x * scale - 2, cy + this.player.y * scale - 2, 4, 4);
    ctx.restore();
  }

  drawToasts(ctx) {
    let y = 110;
    for (const t of this.toasts) {
      const alpha = Math.min(1, t.t / 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '600 13px Orbitron, monospace';
      const w = ctx.measureText(t.msg).width + 30;
      const x = this.viewW / 2 - w / 2;
      ctx.fillStyle = 'rgba(8,6,24,0.85)';
      ctx.fillRect(x, y, w, 28);
      ctx.strokeStyle = t.color;
      ctx.strokeRect(x, y, w, 28);
      ctx.fillStyle = t.color;
      ctx.fillText(t.msg, x + 15, y + 19);
      ctx.restore();
      y += 34;
    }
  }
}
