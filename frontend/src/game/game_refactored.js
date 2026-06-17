// game_refactored.js - Main game class using modular components
// 重构后的游戏主类 - 使用模块化组件

import { EntityManager } from './entities';
import { Renderer } from './render';
import { OnlineManager } from './online';
import { AudioManager } from './audio';

const TAU = Math.PI * 2;
const WORLD = {
  innerR: 1200,
  middleR: 2400,
  outerR: 3600,
};

export class Game {
  constructor(canvas, ctx, options = {}) {
    this.canvas = canvas;
    this.ctx = ctx;
    this.viewW = canvas.width;
    this.viewH = canvas.height;
    this.cam = { x: 0, y: 0 };

    this.WORLD = WORLD;

    // Game state
    this.running = false;
    this.paused = false;
    this.day = 1;
    this.ai_core_level = 1;
    this.score = 0;
    this.resources = { metal: 0, energy: 0, blueprint: 0, ancient_key: 0 };
    this.unlocked_tech = [];
    this.season_completed = false;
    this.died = false;
    this.faction = options.faction || null;
    this.faction_rep = 0;
    this.completed_quests = [];
    this.bosses_killed = [];
    this.clones = [];
    this.cloneMax = 3;
    this.pvpMode = options.pvpMode || false;
    this.raidMode = options.raidMode || false;
    this.online = options.online || false;
    this.shop_items = options.shop_items || [];

    // Player
    this.player = this.createPlayer(WORLD.innerR);

    // Managers
    this.entities = new EntityManager(this);
    this.renderer = new Renderer(this);
    this.audio = new AudioManager(this);
    this.onlineMgr = new OnlineManager(this);

    // Online state
    this.pvpKills = 0;

    // Input
    this.keys = {};
    this.mousePos = { x: 0, y: 0 };
    this.setupInput();

    // Game loop
    this.lastTime = 0;
    this.onSeasonEnd = options.onSeasonEnd || null;
  }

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

  setupInput() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.key.toLowerCase()] = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.key.toLowerCase()] = false;
    });
    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mousePos.x = e.clientX - rect.left;
      this.mousePos.y = e.clientY - rect.top;
    });
  }

  start() {
    this.running = true;
    this.lastTime = performance.now();
    this.loop();
  }

  stop() {
    this.running = false;
  }

  loop() {
    if (!this.running) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.update(dt);
    this.renderer.render();

    requestAnimationFrame(() => this.loop());
  }

  update(dt) {
    if (this.paused) return;

    // Update player
    this.updatePlayer(dt);

    // Update entities
    this.entities.update(dt);

    // Update online
    this.onlineMgr.update(dt);
  }

  updatePlayer(dt) {
    const p = this.player;

    // Movement
    const speed = 200;
    let dx = 0, dy = 0;
    if (this.keys['w'] || this.keys['arrowup']) dy -= 1;
    if (this.keys['s'] || this.keys['arrowdown']) dy += 1;
    if (this.keys['a'] || this.keys['arrowleft']) dx -= 1;
    if (this.keys['d'] || this.keys['arrowright']) dx += 1;

    if (dx || dy) {
      const len = Math.hypot(dx, dy);
      p.vx = (dx / len) * speed;
      p.vy = (dy / len) * speed;
    } else {
      p.vx *= 0.9;
      p.vy *= 0.9;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Camera follow
    this.cam.x += (p.x - this.cam.x) * 0.1;
    this.cam.y += (p.y - this.cam.y) * 0.1;

    // Hit flash decay
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
  }

  // Save game data
  getSaveData() {
    return {
      name: this.player.name,
      day: this.day,
      ai_core_level: this.ai_core_level,
      score: this.score,
      resources: { ...this.resources },
      unlocked_tech: [...this.unlocked_tech],
      season_completed: this.season_completed,
      died: this.died,
      faction: this.faction,
      faction_rep: this.faction_rep,
      completed_quests: [...this.completed_quests],
      bosses_killed: [...this.bosses_killed],
      pvpMode: this.pvpMode,
      pvp_win: this.pvpKills > 0,
      pvp_kills: this.pvpKills,
      raidMode: this.raidMode,
      raid_win: false,
      alliance_id: null,
      clones: this.clones.map(c => c.id || ''),
      shop_items: [...this.shop_items],
      online_win: this.online && this.pvpKills > 0,
    };
  }
}
