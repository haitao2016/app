// online.js - Online multiplayer (PvP) module
// 在线对战模块 - WebSocket 通信

export class OnlineManager {
  constructor(game) {
    this.game = game;
    this.ws = null;
    this.role = null; // 'host' or 'guest'
    this.peer = null; // { name, faction }
    this.peerPlayer = null; // remote player state
    this.peerBullets = [];
    this.lastSend = 0;
    this.ended = false;
    this.pvpTimer = 300; // 5 minutes
    this.pvpKills = 0;
    this.pvpComplete = false;
  }

  // Initialize WebSocket connection
  init(ws, role, peer) {
    this.ws = ws;
    this.role = role;
    this.peer = peer;
    this.setupHandlers();
  }

  setupHandlers() {
    if (!this.ws) return;
    this.ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        this.handleMessage(msg);
      } catch (e) {
        console.error('WS parse error:', e);
      }
    };
  }

  handleMessage(msg) {
    const t = msg.type;
    if (t === 'state') {
      // Update peer player state
      this.peerPlayer = {
        x: msg.x, y: msg.y,
        angle: msg.angle || 0,
        hp: msg.hp,
        name: this.peer?.name,
        faction: this.peer?.faction,
      };
    } else if (t === 'bullet') {
      // Add peer bullet
      if (this.peerBullets.length < 50) {
        this.peerBullets.push({
          x: msg.x, y: msg.y,
          vx: msg.vx, vy: msg.vy,
          damage: msg.damage || 10,
          life: 2.0,
        });
      }
    } else if (t === 'hit') {
      // Player got hit
      this.onPlayerHit(msg.damage || 10);
    } else if (t === 'end') {
      this.pvpComplete = true;
      this.game.onSeasonEnd?.({
        season_completed: msg.winner === this.role,
        died: msg.winner !== this.role,
        pvpMode: true,
        pvp_win: msg.winner === this.role,
        pvp_kills: this.pvpKills,
      });
    } else if (t === 'peer_left') {
      this.ended = true;
    }
  }

  // Send state update
  sendState(player) {
    if (!this.ws || this.ended) return;
    const now = performance.now();
    if (now - this.lastSend < 50) return; // Throttle to 20fps
    this.lastSend = now;

    this.ws.send(JSON.stringify({
      type: 'state',
      x: player.x, y: player.y,
      angle: player.angle,
      hp: player.hp,
    }));
  }

  // Send bullet
  sendBullet(x, y, vx, vy, damage) {
    if (!this.ws || this.ended) return;
    this.ws.send(JSON.stringify({
      type: 'bullet', x, y, vx, vy, damage,
    }));
  }

  // Send hit notification
  sendHit(damage) {
    if (!this.ws || this.ended) return;
    this.ws.send(JSON.stringify({
      type: 'hit', damage,
    }));
  }

  // End PvP
  end(winner) {
    if (!this.ws || this.ended) return;
    this.ended = true;
    this.ws.send(JSON.stringify({
      type: 'end', winner,
    }));
  }

  onPlayerHit(damage) {
    const p = this.game.player;
    if (p) {
      p.hp = Math.max(0, p.hp - damage);
      p.hitFlash = 0.2;
    }
  }

  // Update timer
  update(dt) {
    if (this.ended) return;
    this.pvpTimer -= dt;
    if (this.pvpTimer <= 0 && !this.pvpComplete) {
      this.pvpComplete = true;
      // Time's up - whoever has more HP wins
      const playerHp = this.game.player?.hp || 0;
      const peerHp = this.peerPlayer?.hp || 0;
      const winner = playerHp >= peerHp ? this.role : (this.role === 'host' ? 'guest' : 'host');
      this.end(winner);
    }
  }

  disconnect() {
    if (this.ws) {
      try {
        this.ws.send(JSON.stringify({ type: 'leave' }));
        this.ws.close();
      } catch (e) {}
      this.ws = null;
    }
    this.ended = true;
  }
}
