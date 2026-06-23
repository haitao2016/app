// render.js - Rendering module
// 渲染模块 - Canvas 绘制逻辑

const TAU = Math.PI * 2;

export class Renderer {
  constructor(game) {
    this.game = game;
  }

  render() {
    const { ctx, canvas, cam, viewW, viewH } = this.game;

    // Clear
    ctx.fillStyle = '#06081a';
    ctx.fillRect(0, 0, viewW, viewH);

    // Save and translate
    ctx.save();
    ctx.translate(viewW / 2 - cam.x, viewH / 2 - cam.y);

    // Draw world rings
    this.drawRings();

    // Draw entities
    this.drawEntities();

    // Restore
    ctx.restore();
  }

  drawRings() {
    const { ctx, WORLD } = this.game;
    // Inner ring (Core Abyss)
    ctx.strokeStyle = 'rgba(255, 58, 92, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, WORLD.innerR, 0, TAU);
    ctx.stroke();

    // Middle ring
    ctx.strokeStyle = 'rgba(255, 140, 0, 0.3)';
    ctx.beginPath();
    ctx.arc(0, 0, WORLD.middleR, 0, TAU);
    ctx.stroke();

    // Outer ring
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.3)';
    ctx.beginPath();
    ctx.arc(0, 0, WORLD.outerR, 0, TAU);
    ctx.stroke();
  }

  drawEntities() {
    // Draw player, enemies, bullets, etc.
    this.drawPlayer();
    this.drawEnemies();
    this.drawBullets();
    this.drawClones();
  }

  drawPlayer() {
    const { ctx, player } = this.game;
    if (!player) return;
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = player.hitFlash > 0 ? '#fff' : '#00f0ff';
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-10, -8);
    ctx.lineTo(-10, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawEnemies() {
    const { ctx, entities } = this.game;
    if (!entities) return;
    for (const e of entities.enemies) {
      ctx.fillStyle = e.color || '#ff3a5c';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size || 12, 0, TAU);
      ctx.fill();
    }
  }

  drawBullets() {
    const { ctx, entities } = this.game;
    if (!entities) return;
    ctx.fillStyle = '#fff';
    for (const b of entities.bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3, 0, TAU);
      ctx.fill();
    }
  }

  drawClones() {
    const { ctx, entities } = this.game;
    if (!entities) return;
    for (const c of entities.clones) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle || 0);
      ctx.fillStyle = '#88ff00';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-7, -5);
      ctx.lineTo(-7, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}
