// 星海征途 - Game engine (canvas-based 2D top-down)
import { techStats } from './tech';
import { BOSS_DEFS } from './quests';
import { getFaction } from './factions';
import { computeShopBonuses } from './shop';
import * as SFX from './audio';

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

    // Mode flags
    this.pvpMode = !!opts.pvpMode;
    this.raidMode = !!opts.raidMode;
    this.raidDef = opts.raidDef || null;
    this.onlineMode = !!opts.onlineMode;
    this.onlineWs = opts.onlineWs || null;
    this.onlineRole = opts.onlineRole || null;
    this.onlinePeer = opts.onlinePeer || null;
    this.onlineEnded = false;
    this.peerPlayer = null; // {x,y,angle,hp,name,faction}
    this.peerBullets = []; // bullets fired by remote
    this.lastNetSend = 0;
    this.pvpTimer = 300;
    this.pvpOpponent = opts.pvpOpponent || null;
    this.pvpKills = 0;
    this.pvpComplete = false;

    // Faction & reputation
    this.factionId = opts.factionId || null;
    this.faction = this.factionId ? getFaction(this.factionId) : null;
    this.factionRep = opts.initial?.factionRep ?? 0;

    // Resources
    this.resources = init.resources || { metal: 0, energy: 0, blueprint: 0, ancient_key: 0 };

    // Quests + lifetime stats
    this.completedQuests = init.completedQuests || [];
    this.bossesKilled = init.bossesKilled || [];
    this.bossesSpawned = new Set();
    this.stats_lifetime = {
      kills: opts.initial?.kills || 0,
      hijacks: opts.initial?.hijacks || 0,
      relayBuilt: opts.initial?.relayBuilt || 0,
      tradeVolume: opts.initial?.tradeVolume || 0,
      cloneCount: 0,
    };

    // Clone fleet (data assimilation - GDD §4.3)
    this.clones = []; // each {kind, x, y, vx, vy, angle, fireCd, hp, hpMax}
    this.cloneMax = 3;

    // Shop items (REP purchases)
    this.shopItems = opts.shopItems || [];

    // Owned tech & derived stats
    this.owned = [...(opts.ownedTech || ['w1'])];
    this.recomputeStats();

    // Relay stations
    this.relayStations = [];
    this.relayMax = 3;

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
    this.virtualMove = { x: 0, y: 0 }; // touch joystick

    this.spawnInitial();
    this.bindInput();
  }

  setVirtualMove(x, y) {
    this.virtualMove.x = x;
    this.virtualMove.y = y;
  }

  recomputeStats() {
    this.stats = techStats(this.owned);
    // Apply faction bonuses
    if (this.faction) {
      const b = this.faction.bonuses;
      if (b.dmgMul) this.stats.dmgMul *= b.dmgMul;
      if (b.fireRateMul) this.stats.fireRateMul *= b.fireRateMul;
      if (b.shieldRegenAdd) this.stats.shieldRegen += b.shieldRegenAdd;
      if (b.blueprintMul) this.stats.factionBlueprintMul = b.blueprintMul;
      if (b.hijackBlueprint) this.stats.factionHijackBlueprint = b.hijackBlueprint;
    }
    // Apply shop bonuses from REP purchases
    if (this.shopItems && this.shopItems.length > 0) {
      const sb = computeShopBonuses(this.shopItems);
      this.stats.dmgMul *= sb.dmgMul;
      this.stats.speedMul *= sb.speedMul;
      this.stats.factionBlueprintMul = (this.stats.factionBlueprintMul || 1) * sb.blueprintMul;
      this.stats.blueprintBonus += sb.blueprintBonus;
      this.stats.hijackRange = Math.round(this.stats.hijackRange * sb.hijackRangeMul);
      this.stats.shieldMax += sb.shieldBonus;
      this.cloneMax = 3 + sb.cloneMaxBonus;
    }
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
    if (this.onlineMode) {
      // Online 1v1: empty arena, peer is the only enemy
      this.peerPlayer = {
        x: 0, y: -200,
        angle: Math.PI / 2,
        hp: 100, hpMax: 100,
        shield: 0, shieldMax: 0,
        name: this.onlinePeer?.name || 'Peer',
        faction: this.onlinePeer?.faction,
        firePulse: 0,
      };
      this.onlineMatchTimer = 180;
      this.onlineMatchEnded = false;
      this.bindOnlineWs();
      return;
    }
    if (this.raidMode && this.raidDef) {
      this.spawnBoss(this.raidDef.bossId);
      const diff = this.raidDef.difficulty;
      const minions = 3 + diff * 2;
      for (let i = 0; i < minions; i++) {
        this.spawnEnemy(diff > 2 ? 'aberration' : 'drone', 'middle');
      }
      if (diff >= 3) {
        for (let i = 0; i < diff - 1; i++) this.spawnEnemy('guard', 'inner');
      }
      return;
    }
    if (this.pvpMode) {
      const lv = this.pvpOpponent?.level || 1;
      const eliteCount = 5 + lv * 2;
      const aberCount = 2 + lv;
      const guardCount = Math.max(1, lv - 1);
      for (let i = 0; i < eliteCount; i++) this.spawnEnemy('drone', 'middle');
      for (let i = 0; i < aberCount; i++) this.spawnEnemy('aberration', 'inner');
      for (let i = 0; i < guardCount; i++) this.spawnEnemy('guard', 'inner');
      const boost = 1 + lv * 0.15;
      for (const e of this.enemies) {
        e.hp *= boost; e.hpMax *= boost;
        e.cfg = { ...e.cfg, dmg: Math.round(e.cfg.dmg * boost), score: Math.round(e.cfg.score * 1.5) };
      }
      return;
    }
    for (let i = 0; i < 30; i++) this.spawnAsteroid('outer');
    for (let i = 0; i < 20; i++) this.spawnAsteroid('middle');
    for (let i = 0; i < 8; i++) this.spawnEnemy('drone', 'middle');
    for (let i = 0; i < 4; i++) this.spawnEnemy('aberration', 'inner');
    for (let i = 0; i < 2; i++) this.spawnEnemy('guard', 'inner');
  }

  bindOnlineWs() {
    const ws = this.onlineWs;
    if (!ws) return;
    ws.onmessage = (ev) => {
      try {
        const m = JSON.parse(ev.data);
        if (m.type === 'state') {
          if (this.peerPlayer) {
            this.peerPlayer.x = m.x;
            this.peerPlayer.y = m.y;
            this.peerPlayer.angle = m.angle;
            this.peerPlayer.hp = m.hp;
            this.peerPlayer.hpMax = m.hpMax || this.peerPlayer.hpMax;
            this.peerPlayer.shield = m.shield || 0;
            this.peerPlayer.shieldMax = m.shieldMax || 0;
            if (m.fire) this.peerPlayer.firePulse = 0.15;
          }
        } else if (m.type === 'bullet') {
          this.peerBullets.push({
            x: m.x, y: m.y, vx: m.vx, vy: m.vy,
            life: m.life || 1, dmg: m.dmg, color: '#ff3a5c',
          });
        } else if (m.type === 'hit') {
          // Peer dealt damage to me
          const reduced = m.dmg * (1 - this.stats.dmgReduce);
          if (this.player.shield > 0) {
            const absorbed = Math.min(this.player.shield, reduced);
            this.player.shield -= absorbed;
            this.player.hp -= Math.max(0, reduced - absorbed);
          } else {
            this.player.hp -= reduced;
          }
          this.player.hitFlash = 0.18;
          SFX.sfxHit();
        } else if (m.type === 'end' || m.type === 'peer_left') {
          if (!this.onlineEnded) {
            this.onlineEnded = true;
            const peerHp = this.peerPlayer?.hp || 0;
            const myWin = m.type === 'peer_left' || peerHp <= 0;
            this.toast(myWin ? '在线对战胜利!' : '在线对战失败', myWin ? '#00f0ff' : '#ff3a5c');
            (myWin ? SFX.sfxVictory : SFX.sfxDeath)();
            setTimeout(() => {
              this.opts.onSeasonEnd && this.opts.onSeasonEnd({ onlineWin: myWin });
              this.stop();
            }, 1500);
          }
        }
      } catch { /* */ }
    };
    ws.onclose = () => {
      if (!this.onlineEnded) {
        this.onlineEnded = true;
        this.toast('对手已断开', '#ff3a5c');
        setTimeout(() => {
          this.opts.onSeasonEnd && this.opts.onSeasonEnd({ onlineWin: true });
          this.stop();
        }, 1200);
      }
    };
  }

  sendNet(data) {
    if (!this.onlineWs || this.onlineWs.readyState !== 1) return;
    try { this.onlineWs.send(JSON.stringify(data)); } catch { /* */ }
  }

  spawnBoss(bossId) {
    const def = BOSS_DEFS[bossId];
    if (!def) return;
    const [r0, r1] = def.zone === 'middle'
      ? [WORLD.innerR + 100, WORLD.middleR - 100]
      : [120, WORLD.innerR - 60];
    const ang = rand(0, TAU);
    const r = rand(r0, r1);
    this.enemies.push({
      kind: 'boss',
      bossId,
      x: Math.cos(ang) * r, y: Math.sin(ang) * r,
      vx: 0, vy: 0,
      angle: rand(0, TAU),
      hp: def.hp, hpMax: def.hp,
      cfg: { ...def, blueprint: 0, key: 0 },
      fireCd: 0,
      hitFlash: 0,
      summonCd: 4, // for swarm boss
    });
    this.toast(`⚠ Boss 出现: ${def.name}`, def.color);
    SFX.sfxBossSpawn();
    if (this.opts.onEvent) this.opts.onEvent({ type: 'boss_spawn', bossId, name: def.name });
  }

  // Add a clone via data assimilation (GDD §4.3)
  addClone(kind) {
    if (this.clones.length >= this.cloneMax) return false;
    const cfg = {
      drone:      { hp: 24, fire: 0.9, dmg: 5, size: 9,  color: '#7adfff', range: 220, fireCd: 0.7 },
      aberration: { hp: 50, fire: 0.8, dmg: 8, size: 11, color: '#ff8edc', range: 260, fireCd: 0.8 },
      guard:      { hp: 90, fire: 0.6, dmg: 12, size: 14, color: '#cda6ff', range: 300, fireCd: 1.0 },
    }[kind] || null;
    if (!cfg) return false;
    const ang = rand(0, TAU);
    this.clones.push({
      kind,
      x: this.player.x + Math.cos(ang) * 60,
      y: this.player.y + Math.sin(ang) * 60,
      vx: 0, vy: 0,
      angle: 0,
      hp: cfg.hp, hpMax: cfg.hp,
      cfg,
      fireCd: 0,
      orbitAng: ang,
    });
    this.stats_lifetime.cloneCount = (this.stats_lifetime.cloneCount || 0) + 1;
    SFX.sfxClone();
    this.toast(`数据吞噬成功 · 克隆 ${kind === 'drone' ? '无人机' : kind === 'aberration' ? '畸变体' : '守卫'} 加入舰队`, '#7adfff');
    return true;
  }

  updateOnline(dt) {
    // Send my state to peer at 15Hz
    this.lastNetSend += dt;
    if (this.lastNetSend >= 1 / 15) {
      this.lastNetSend = 0;
      this.sendNet({
        type: 'state',
        x: this.player.x, y: this.player.y, angle: this.player.angle,
        hp: this.player.hp, hpMax: this.player.hpMax,
        shield: this.player.shield, shieldMax: this.player.shieldMax,
      });
    }

    // Update peer bullets, check if they hit me
    for (const b of this.peerBullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (Math.hypot(b.x - this.player.x, b.y - this.player.y) < 14) {
        const reduced = b.dmg * (1 - this.stats.dmgReduce);
        if (this.player.shield > 0) {
          const absorbed = Math.min(this.player.shield, reduced);
          this.player.shield -= absorbed;
          this.player.hp -= Math.max(0, reduced - absorbed);
        } else {
          this.player.hp -= reduced;
        }
        this.player.hitFlash = 0.18;
        SFX.sfxHit();
        b.dead = true;
      }
    }
    this.peerBullets = this.peerBullets.filter(b => !b.dead && b.life > 0);

    // Check if my bullets hit peer (treat peer as "enemy")
    if (this.peerPlayer && this.peerPlayer.hp > 0) {
      for (const b of this.bullets) {
        if (b.dead) continue;
        if (Math.hypot(b.x - this.peerPlayer.x, b.y - this.peerPlayer.y) < 16) {
          // Send hit event to peer
          this.sendNet({ type: 'hit', dmg: b.dmg });
          // Apply locally to peer (predicted)
          this.peerPlayer.hp = Math.max(0, this.peerPlayer.hp - b.dmg);
          this.spark(b.x, b.y, '#fff');
          b.dead = true;
          if (this.peerPlayer.hp <= 0 && !this.onlineEnded) {
            this.onlineEnded = true;
            this.score += 2000;
            this.toast('在线对战胜利!', '#00f0ff');
            SFX.sfxVictory();
            this.sendNet({ type: 'end', winner: this.onlineRole });
            setTimeout(() => {
              this.opts.onSeasonEnd && this.opts.onSeasonEnd({ onlineWin: true });
              this.stop();
            }, 1500);
          }
        }
      }
    }
    // Decay peer fire pulse
    if (this.peerPlayer && this.peerPlayer.firePulse > 0) {
      this.peerPlayer.firePulse -= dt;
    }
  }

  updateClones(dt) {
    for (const c of this.clones) {
      if (c.dead) continue;
      // Orbit player
      c.orbitAng += dt * 0.4;
      const targetX = this.player.x + Math.cos(c.orbitAng) * 75;
      const targetY = this.player.y + Math.sin(c.orbitAng) * 75;
      const dx = targetX - c.x, dy = targetY - c.y;
      const m = Math.hypot(dx, dy) || 1;
      const sp = 200;
      c.x += (dx / m) * Math.min(m, sp * dt);
      c.y += (dy / m) * Math.min(m, sp * dt);
      // Fire at nearest enemy
      c.fireCd -= dt;
      let nearest = null, nd = c.cfg.range;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = dist(c, e);
        if (d < nd) { nd = d; nearest = e; }
      }
      if (nearest) {
        c.angle = Math.atan2(nearest.y - c.y, nearest.x - c.x);
        if (c.fireCd <= 0) {
          this.bullets.push({
            x: c.x + Math.cos(c.angle) * 12,
            y: c.y + Math.sin(c.angle) * 12,
            vx: Math.cos(c.angle) * 600,
            vy: Math.sin(c.angle) * 600,
            life: c.cfg.range / 600,
            dmg: c.cfg.dmg,
            pierce: 0,
          });
          c.fireCd = c.cfg.fireCd;
        }
      }
    }
    this.clones = this.clones.filter(c => !c.dead);
  }

  buildRelayStation() {
    if (this.pvpMode || this.raidMode) { this.toast('此模式无法建造', '#ff3a5c'); return false; }
    if (this.relayStations.length >= this.relayMax) {
      this.toast(`已达上限 (${this.relayMax} 座)`, '#ff3a5c');
      return false;
    }
    const cost = { metal: 20, energy: 15, blueprint: 3 };
    for (const k of Object.keys(cost)) {
      if ((this.resources[k] || 0) < cost[k]) {
        this.toast(`资源不足 · 需要 20 金属/15 能源/3 蓝图`, '#ff3a5c');
        return false;
      }
    }
    for (const k of Object.keys(cost)) this.resources[k] -= cost[k];
    this.relayStations.push({
      x: this.player.x, y: this.player.y,
      hp: 200, hpMax: 200,
      pulse: 0,
    });
    this.stats_lifetime.relayBuilt = (this.stats_lifetime.relayBuilt || 0) + 1;
    SFX.sfxRelay();
    this.toast(`数据中继站建造完成 +20% 伤害光环`, '#00f0ff');
    if (this.opts.onEvent) this.opts.onEvent({ type: 'relay_built', count: this.relayStations.length });
    return true;
  }

  inRelayAura() {
    for (const r of this.relayStations) {
      if (Math.hypot(this.player.x - r.x, this.player.y - r.y) < 200) return true;
    }
    return false;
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
    // Online 1v1 mode
    if (this.onlineMode) {
      this.onlineMatchTimer = Math.max(0, this.onlineMatchTimer - dt);
      if (this.onlineMatchTimer <= 0 && !this.onlineEnded) {
        this.onlineEnded = true;
        // tie-breaker: whoever has higher hp wins
        const myHp = this.player.hp;
        const peerHp = this.peerPlayer?.hp || 0;
        const myWin = myHp >= peerHp;
        this.sendNet({ type: 'end', winner: myWin ? this.onlineRole : (this.onlineRole === 'host' ? 'guest' : 'host') });
        this.toast(myWin ? '时间到 · 你胜利!' : '时间到 · 你失败', myWin ? '#00f0ff' : '#ff3a5c');
        setTimeout(() => {
          this.opts.onSeasonEnd && this.opts.onSeasonEnd({ onlineWin: myWin });
          this.stop();
        }, 1500);
      }
    }

    // Raid mode
    if (this.raidMode) {
      const liveEnemies = this.enemies.filter(e => !e.dead).length;
      if (liveEnemies === 0 && !this.pvpComplete) {
        this.pvpComplete = true;
        const reward = this.raidDef?.reward || { blueprint: 5, score: 1000 };
        if (reward.blueprint) this.resources.blueprint += reward.blueprint;
        if (reward.ancient_key) this.resources.ancient_key += reward.ancient_key;
        if (reward.score) this.score += reward.score;
        this.toast(`副本胜利! +${reward.blueprint || 0} 蓝图 +${reward.score || 0} 分`, '#ffb84d');
        SFX.sfxVictory();
        setTimeout(() => {
          this.opts.onSeasonEnd && this.opts.onSeasonEnd({ raidWin: true, raidId: this.raidDef?.id });
          this.stop();
        }, 1500);
      }
    } else if (this.pvpMode) {
      this.pvpTimer -= dt;
      const liveEnemies = this.enemies.filter(e => !e.dead).length;
      if (liveEnemies === 0 && !this.pvpComplete) {
        this.pvpComplete = true;
        const reward = 5 + (this.pvpOpponent?.level || 1) * 3;
        this.resources.blueprint += reward;
        this.score += 1500 + this.pvpKills * 50;
        this.toast(`突袭胜利! +${reward} 蓝图`, '#00f0ff');
        SFX.sfxVictory();
        setTimeout(() => {
          this.opts.onSeasonEnd && this.opts.onSeasonEnd({ pvpWin: true });
          this.stop();
        }, 1500);
      } else if (this.pvpTimer <= 0 && !this.pvpComplete) {
        this.pvpComplete = true;
        this.toast('突袭失败 · 时间耗尽', '#ff3a5c');
        setTimeout(() => {
          this.opts.onSeasonEnd && this.opts.onSeasonEnd({ pvpWin: false });
          this.stop();
        }, 1500);
      }
    } else if (!this.onlineMode) {
      // Day clock (only in main season — skip in online/raid/pvp)
      this.dayTimer += dt;
      if (this.dayTimer >= this.dayLength) {
        this.dayTimer = 0;
        this.day += 1;
        this.spawnEnemy('drone', 'middle');
        if (this.day % 2 === 0) this.spawnEnemy('aberration', 'inner');
        if (this.day % 4 === 0) this.spawnEnemy('guard', 'inner');
        if (this.day === 6 && !this.bossesSpawned.has('echo')) { this.bossesSpawned.add('echo'); this.spawnBoss('echo'); }
        if (this.day === 11 && !this.bossesSpawned.has('swarm')) { this.bossesSpawned.add('swarm'); this.spawnBoss('swarm'); }
        if (this.day === 15 && !this.bossesSpawned.has('core')) { this.bossesSpawned.add('core'); this.spawnBoss('core'); }
        if (this.day === 21 && !this.bossesSpawned.has('storm')) { this.bossesSpawned.add('storm'); this.spawnBoss('storm'); }
        if (this.day === 26 && !this.bossesSpawned.has('eye')) { this.bossesSpawned.add('eye'); this.spawnBoss('eye'); }
        if (this.day > 30) {
          this.opts.onSeasonEnd && this.opts.onSeasonEnd();
          this.stop();
          return;
        }
        if (this.opts.onEvent) this.opts.onEvent({ type: 'day_change', day: this.day });
      }
    }

    // Player input
    this.handlePlayer(dt);

    // Update enemies
    for (const e of this.enemies) this.updateEnemy(e, dt);
    // Update clones
    this.updateClones(dt);
    // Update asteroids
    for (const a of this.asteroids) { a.rot += a.spin * dt; }
    // Update relay stations
    for (const r of this.relayStations) { r.pulse = (r.pulse + dt * 2) % TAU; }
    // Bullets
    this.updateBullets(dt);
    this.updateEBullets(dt);
    // Online: update peer bullets and check own hit
    if (this.onlineMode) this.updateOnline(dt);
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
        if (p.type === 'data_fragment') {
          // Try to clone
          this.addClone(p.cloneKind || 'drone');
        }
        SFX.sfxPickup();
        p.dead = true;
      }
    }
    this.pickups = this.pickups.filter(p => !p.dead);

    // Toasts
    for (const t of this.toasts) t.t -= dt;
    this.toasts = this.toasts.filter(t => t.t > 0);

    // Shield regen (boosted by relay aura)
    if (this.stats.shieldRegen > 0 && this.player.shield < this.player.shieldMax) {
      const auraMul = this.inRelayAura() ? 1.5 : 1;
      this.player.shield = Math.min(this.player.shieldMax, this.player.shield + this.stats.shieldRegen * auraMul * dt);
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
      relayCount: this.relayStations.length,
      relayMax: this.relayMax,
      bossesKilled: [...this.bossesKilled],
      pvpMode: this.pvpMode,
      raidMode: this.raidMode,
      onlineMode: this.onlineMode,
      onlineMatchTimer: this.onlineMatchTimer,
      peerHp: this.peerPlayer?.hp,
      peerHpMax: this.peerPlayer?.hpMax,
      peerName: this.peerPlayer?.name,
      pvpTimer: this.pvpTimer,
      pvpKills: this.pvpKills,
      inRelayAura: this.inRelayAura(),
      factionRep: this.factionRep,
      cloneCount: this.clones.length,
      cloneMax: this.cloneMax,
      lifetimeStats: { ...this.stats_lifetime },
    });

    // Death check
    if (this.player.hp <= 0) {
      SFX.sfxDeath();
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
    if (this.virtualMove.x || this.virtualMove.y) {
      ax += this.virtualMove.x;
      ay += this.virtualMove.y;
    }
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
    const auraMul = this.inRelayAura() ? 1.2 : 1;
    const dmg = baseDmg * this.stats.dmgMul * this.stats.allBonus * auraMul;
    const speed = 720;
    const ang = this.player.angle;
    const offsets = this.stats.splitShot ? [-0.12, 0, 0.12] : [0];
    for (const off of offsets) {
      const a = ang + off;
      const bx = this.player.x + Math.cos(a) * 18;
      const by = this.player.y + Math.sin(a) * 18;
      const vx = Math.cos(a) * speed;
      const vy = Math.sin(a) * speed;
      const life = this.stats.range / speed;
      this.bullets.push({ x: bx, y: by, vx, vy, life, dmg, pierce: this.stats.pierce });
      // Broadcast bullet to peer in online mode
      if (this.onlineMode) {
        this.sendNet({ type: 'bullet', x: bx, y: by, vx, vy, life, dmg });
      }
    }
    SFX.sfxFire();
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
        SFX.sfxHit();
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
    this.stats_lifetime.kills = (this.stats_lifetime.kills || 0) + 1;
    if (this.factionId) this.factionRep = (this.factionRep || 0) + (e.kind === 'boss' ? 15 : e.kind === 'guard' ? 3 : e.kind === 'aberration' ? 2 : 1);
    if (this.pvpMode) this.pvpKills += 1;
    for (let i = 0; i < 18; i++) this.spark(e.x, e.y, e.cfg.color);
    // Boss kill - record + drops
    if (e.kind === 'boss') {
      this.bossesKilled.push(e.bossId);
      const def = BOSS_DEFS[e.bossId];
      this.toast(`★ Boss 击破: ${def.name}`, '#ffb84d');
      for (let i = 0; i < def.blueprint; i++) {
        this.pickups.push({ type: 'blueprint', amt: 1, x: e.x + rand(-30, 30), y: e.y + rand(-30, 30) });
      }
      for (let i = 0; i < def.key; i++) {
        this.pickups.push({ type: 'ancient_key', amt: 1, x: e.x + rand(-30, 30), y: e.y + rand(-30, 30) });
      }
      if (this.opts.onEvent) this.opts.onEvent({ type: 'boss_killed', bossId: e.bossId });
      return; // bosses do not respawn
    }
    // Drops
    const bpMul = this.stats.factionBlueprintMul || 1;
    if (Math.random() < e.cfg.blueprint * bpMul) {
      this.pickups.push({ type: 'blueprint', amt: 1 + this.stats.blueprintBonus, x: e.x, y: e.y });
    }
    if (e.cfg.key && Math.random() < e.cfg.key) {
      this.pickups.push({ type: 'ancient_key', amt: 1, x: e.x, y: e.y });
    }
    this.pickups.push({ type: 'energy', amt: 3, x: e.x + 6, y: e.y - 6 });
    // Respawn (skip in pvp)
    if (!this.pvpMode) {
      const zone = e.kind === 'drone' ? 'middle' : 'inner';
      setTimeout(() => this.spawnEnemy(e.kind, zone), 5000 + Math.random() * 4000);
    }
  }

  tryHijack() {
    const range = this.stats.hijackRange;
    for (const e of this.enemies) {
      if (e.dead || e.kind === 'boss') continue;
      const d = dist(e, this.player);
      if (d < range && e.hp / e.hpMax < 0.25) {
        // Successful hijack
        e.hp = 0;
        e.dead = true;
        this.score += Math.round(e.cfg.score * 1.5);
        this.stats_lifetime.hijacks = (this.stats_lifetime.hijacks || 0) + 1;
        const factionBonus = this.stats.factionHijackBlueprint || 0;
        const bp = Math.round((1 + this.stats.blueprintBonus + (e.kind === 'guard' ? 2 : e.kind === 'aberration' ? 1 : 0)) * (1 + factionBonus));
        this.resources.blueprint += bp;
        if (e.cfg.key && Math.random() < 0.6) this.resources.ancient_key += 1;
        // Hijacked enemies always drop a data fragment
        if (this.clones.length < this.cloneMax) {
          this.pickups.push({ type: 'data_fragment', cloneKind: e.kind, amt: 1, x: e.x, y: e.y });
        }
        if (this.factionId) this.factionRep = (this.factionRep || 0) + 5;
        for (let i = 0; i < 30; i++) this.spark(e.x, e.y, '#ff3df0');
        SFX.sfxHijack();
        this.toast(`权限劫持成功 +${bp} 蓝图`, '#ff3df0');
        if (!this.pvpMode && !this.raidMode) {
          const zone = e.kind === 'drone' ? 'middle' : 'inner';
          setTimeout(() => this.spawnEnemy(e.kind, zone), 5000 + Math.random() * 4000);
        }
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
    // Boss-only: swarm summons drones periodically
    if (e.kind === 'boss' && e.cfg.pattern === 'swarm') {
      e.summonCd -= dt;
      if (e.summonCd <= 0) {
        e.summonCd = 5.5;
        for (let i = 0; i < 2; i++) {
          this.spawnEnemyAt('drone', e.x + rand(-50, 50), e.y + rand(-50, 50));
        }
      }
    }
    // Fire
    e.fireCd -= dt;
    if (d < range && e.fireCd <= 0) {
      if (e.kind === 'boss') {
        const def = e.cfg;
        if (def.pattern === 'spread') {
          for (let i = -2; i <= 2; i++) {
            const ang = e.angle + i * 0.18;
            this.eBullets.push(this.makeEBullet(e, ang, 360));
          }
        } else if (def.pattern === 'omni') {
          const n = 12;
          for (let i = 0; i < n; i++) {
            const ang = (i / n) * TAU + e.angle;
            this.eBullets.push(this.makeEBullet(e, ang, 320));
          }
        } else if (def.pattern === 'spiral') {
          const t = performance.now() / 200;
          for (let i = 0; i < 6; i++) {
            const ang = e.angle + (i / 6) * TAU + t;
            this.eBullets.push(this.makeEBullet(e, ang, 340));
          }
        } else if (def.pattern === 'swarm') {
          // Swarm boss: light direct fire
          const ang = e.angle + rand(-0.1, 0.1);
          this.eBullets.push(this.makeEBullet(e, ang, 360));
        } else { // ring
          for (let i = -1; i <= 1; i++) {
            const ang = e.angle + i * 0.1;
            this.eBullets.push(this.makeEBullet(e, ang, 380));
          }
        }
      } else {
        const ang = e.angle + rand(-0.06, 0.06);
        this.eBullets.push(this.makeEBullet(e, ang, 380));
      }
      e.fireCd = 1 / e.cfg.fire;
    }
  }

  spawnEnemyAt(kind, x, y) {
    const cfg = {
      drone:       { hp: 32,  speed: 70,  fire: 1.4, dmg: 8,  size: 11, color: '#ff8a4d', range: 260, score: 30, blueprint: 0.18, key: 0 },
      aberration:  { hp: 80,  speed: 55,  fire: 1.0, dmg: 14, size: 14, color: '#ff3df0', range: 320, score: 80, blueprint: 0.45, key: 0 },
      guard:       { hp: 180, speed: 38,  fire: 0.7, dmg: 22, size: 18, color: '#b46cff', range: 380, score: 220, blueprint: 0.85, key: 0.35 },
    }[kind];
    if (!cfg) return;
    this.enemies.push({
      kind, x, y, vx: 0, vy: 0,
      angle: rand(0, TAU),
      hp: cfg.hp, hpMax: cfg.hp,
      cfg,
      fireCd: rand(0, 1.5),
      hitFlash: 0,
    });
  }

  makeEBullet(e, ang, speed) {
    return {
      x: e.x + Math.cos(ang) * e.cfg.size,
      y: e.y + Math.sin(ang) * e.cfg.size,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      life: e.cfg.range / speed + 0.4,
      dmg: e.cfg.dmg,
      color: e.cfg.color,
    };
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
    // Relay stations
    for (const r of this.relayStations) this.drawRelay(ctx, r);
    // Clones (allied)
    for (const c of this.clones) if (!c.dead) this.drawClone(ctx, c);
    // Pickups
    for (const p of this.pickups) this.drawPickup(ctx, p);
    // Enemies
    for (const e of this.enemies) if (!e.dead) this.drawEnemy(ctx, e);
    // Bullets
    for (const b of this.bullets) this.drawBullet(ctx, b, '#00f0ff');
    for (const b of this.eBullets) this.drawBullet(ctx, b, b.color || '#ff3a5c');
    // Peer bullets in online mode
    if (this.onlineMode) {
      for (const b of this.peerBullets) this.drawBullet(ctx, b, '#ff8aae');
    }
    // Particles
    for (const p of this.particles) this.drawParticle(ctx, p);
    // Player
    this.drawPlayer(ctx);
    // Peer player (online mode)
    if (this.onlineMode && this.peerPlayer) this.drawPeerPlayer(ctx);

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
    const colors = { metal: '#9bd9ff', energy: '#ffeb6c', blueprint: '#ff3df0', ancient_key: '#b46cff', data_fragment: '#7adfff' };
    ctx.save();
    ctx.fillStyle = colors[p.type] || '#fff';
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 12;
    if (p.type === 'data_fragment') {
      // Distinct hex shape with rotation
      const t = performance.now() / 200;
      ctx.translate(p.x, p.y);
      ctx.rotate(t);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        ctx.lineTo(Math.cos(a) * 7, Math.sin(a) * 7);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  drawClone(ctx, c) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    ctx.fillStyle = c.cfg.color;
    ctx.shadowColor = c.cfg.color;
    ctx.shadowBlur = 8;
    if (c.kind === 'drone') {
      ctx.beginPath();
      ctx.moveTo(c.cfg.size, 0);
      ctx.lineTo(-c.cfg.size * 0.7, c.cfg.size * 0.7);
      ctx.lineTo(-c.cfg.size * 0.4, 0);
      ctx.lineTo(-c.cfg.size * 0.7, -c.cfg.size * 0.7);
      ctx.closePath();
      ctx.fill();
    } else if (c.kind === 'aberration') {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const r = c.cfg.size * (i % 2 ? 0.55 : 1);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(c.cfg.size, 0);
      ctx.lineTo(0, c.cfg.size);
      ctx.lineTo(-c.cfg.size, 0);
      ctx.lineTo(0, -c.cfg.size);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Allied marker (cyan ring)
    ctx.strokeStyle = 'rgba(122, 223, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(c.x, c.y, c.cfg.size + 4, 0, TAU); ctx.stroke();
  }

  drawEnemy(ctx, e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);
    const flash = e.hitFlash > 0 ? '#fff' : e.cfg.color;
    ctx.fillStyle = flash;
    ctx.shadowColor = e.cfg.color;
    ctx.shadowBlur = 10;
    if (e.kind === 'boss') {
      // Boss: large multi-shape
      ctx.shadowBlur = 24;
      ctx.beginPath();
      const sides = 8;
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * TAU;
        const r = e.cfg.size * (i % 2 ? 0.65 : 1);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#04020a';
      ctx.beginPath(); ctx.arc(0, 0, e.cfg.size * 0.35, 0, TAU); ctx.fill();
      ctx.fillStyle = e.cfg.color;
      ctx.beginPath(); ctx.arc(0, 0, e.cfg.size * 0.18, 0, TAU); ctx.fill();
    } else if (e.kind === 'drone') {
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
    ctx.fillRect(e.x - w / 2, e.y - e.cfg.size - 8, w, e.kind === 'boss' ? 5 : 3);
    ctx.fillStyle = ratio < 0.25 ? '#ff3df0' : (e.kind === 'boss' ? '#ff3a5c' : '#00f0ff');
    ctx.fillRect(e.x - w / 2, e.y - e.cfg.size - 8, w * ratio, e.kind === 'boss' ? 5 : 3);
    // Boss name label
    if (e.kind === 'boss') {
      ctx.fillStyle = e.cfg.color;
      ctx.font = '600 14px Orbitron, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`★ ${e.cfg.name}`, e.x, e.y - e.cfg.size - 18);
      ctx.textAlign = 'left';
    }
    // Hijack hint
    if (ratio < 0.25 && e.kind !== 'boss' && this.stats.hijackUnlocked && dist(e, this.player) < this.stats.hijackRange) {
      ctx.strokeStyle = '#ff3df0';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.cfg.size + 8 + Math.sin(performance.now()/120) * 2, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  drawRelay(ctx, r) {
    // Aura
    ctx.save();
    const grad = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, 200);
    grad.addColorStop(0, 'rgba(0, 240, 255, 0.18)');
    grad.addColorStop(1, 'rgba(0, 240, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(r.x, r.y, 200, 0, TAU); ctx.fill();
    // Pulse ring
    const pulseR = 60 + Math.sin(r.pulse) * 15;
    ctx.strokeStyle = 'rgba(0,240,255,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(r.x, r.y, pulseR, 0, TAU); ctx.stroke();
    // Tower body
    ctx.translate(r.x, r.y);
    ctx.rotate(r.pulse * 0.5);
    ctx.fillStyle = '#00f0ff';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
    ctx.restore();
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

  drawPeerPlayer(ctx) {
    const p = this.peerPlayer;
    if (!p) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = '#ff3a5c';
    ctx.shadowColor = '#ff3a5c';
    ctx.shadowBlur = p.firePulse > 0 ? 24 : 14;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, 9);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-10, -9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.arc(2, 0, 2, 0, TAU); ctx.fill();
    ctx.restore();
    // HP/shield bars + name
    const w = 50;
    const ratio = (p.hp || 0) / Math.max(1, p.hpMax || 100);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(p.x - w / 2, p.y - 28, w, 4);
    ctx.fillStyle = '#ff3a5c';
    ctx.fillRect(p.x - w / 2, p.y - 28, w * ratio, 4);
    ctx.fillStyle = '#fff';
    ctx.font = '600 11px Orbitron, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`⚔ ${p.name}`, p.x, p.y - 36);
    ctx.textAlign = 'left';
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
        ctx.fillRect(ex - 1, ey - 1, e.kind === 'boss' ? 4 : 2, e.kind === 'boss' ? 4 : 2);
      }
    }
    // relays
    for (const r of this.relayStations) {
      const ex = cx + r.x * scale, ey = cy + r.y * scale;
      ctx.fillStyle = '#00f0ff';
      ctx.fillRect(ex - 1, ey - 1, 3, 3);
    }
    // clones
    for (const c of this.clones) {
      ctx.fillStyle = '#7adfff';
      ctx.fillRect(cx + c.x * scale - 1, cy + c.y * scale - 1, 2, 2);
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
