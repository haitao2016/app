// entities.js - Game entity definitions and management
// 实体管理模块 - 玩家、敌人、子弹、克隆体

import { BOSS_DEFS } from './quests';

const TAU = Math.PI * 2;

export class EntityManager {
  constructor(game) {
    this.game = game;
    this.enemies = [];
    this.bullets = [];
    this.clones = [];
    this.particleEffects = [];
  }

  // Player creation
  createPlayer(startR) {
    return {
      x: 0, y: startR,
      vx: 0, vy: 0,
      angle: -Math.PI / 2,
      hpMax: 100, hp: 100,
      shieldMax: 0, shield: 0,
      fireCooldown: 0,
      hitFlash: 0,
    };
  }

  // Enemy spawning
  spawnEnemy(x, y, kind, hpMult = 1) {
    const def = ENEMY_DEFS[kind] || ENEMY_DEFS.drone;
    this.enemies.push({
      x, y, vx: 0, vy: 0,
      kind,
      hp: def.hp * hpMult,
      hpMax: def.hp * hpMult,
      fireCd: def.fireRate,
      angle: 0,
      ...def,
    });
  }

  spawnBoss(bossId, x, y) {
    const def = BOSS_DEFS[bossId];
    if (!def) return null;
    return {
      x, y, vx: 0, vy: 0,
      kind: 'boss',
      bossId,
      hp: def.hp,
      hpMax: def.hp,
      ...def,
    };
  }

  // Bullet management
  spawnBullet(x, y, vx, vy, damage, owner = 'player') {
    this.bullets.push({ x, y, vx, vy, damage, owner, life: 2.0 });
  }

  removeBullet(idx) {
    this.bullets.splice(idx, 1);
  }

  // Clone management
  addClone(clone) {
    if (this.clones.length < this.game.cloneMax) {
      this.clones.push(clone);
      return true;
    }
    return false;
  }

  removeClone(idx) {
    this.clones.splice(idx, 1);
  }

  // Update all entities
  update(dt) {
    this.updateBullets(dt);
    this.updateEnemies(dt);
    this.updateClones(dt);
    this.updateParticles(dt);
  }

  updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) {
        this.bullets.splice(i, 1);
      }
    }
  }

  updateEnemies(dt) {
    for (const e of this.enemies) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.fireCd -= dt;
    }
  }

  updateClones(dt) {
    for (const c of this.clones) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.fireCd -= dt;
    }
  }

  updateParticles(dt) {
    for (let i = this.particleEffects.length - 1; i >= 0; i--) {
      this.particleEffects[i].life -= dt;
      if (this.particleEffects[i].life <= 0) {
        this.particleEffects.splice(i, 1);
      }
    }
  }

  // Cleanup
  clear() {
    this.enemies = [];
    this.bullets = [];
    this.clones = [];
    this.particleEffects = [];
  }
}

const ENEMY_DEFS = {
  drone: { hp: 20, speed: 80, fireRate: 1.5, color: '#ff3a5c', size: 12 },
  fighter: { hp: 50, speed: 60, fireRate: 1.0, color: '#ff8c00', size: 18 },
  cruiser: { hp: 150, speed: 40, fireRate: 0.7, color: '#9d00ff', size: 28 },
};
