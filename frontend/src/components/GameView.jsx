import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Game } from '../game/Game';
import { getTech } from '../game/tech';
import TechTree from './TechTree';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function GameView({ name, initialSave, playerId, setPlayerId, onSeasonEnd, onSavePersist, onExitToMenu }) {
  const canvasRef = useRef(null);
  const gameRef = useRef(null);
  const [hud, setHud] = useState({
    day: 1, dayProgress: 0, score: 0,
    resources: { metal: 0, energy: 0, blueprint: 0, ancient_key: 0 },
    hp: 100, hpMax: 100, shield: 0, shieldMax: 0,
    aiCoreLevel: 1, zone: 'outer',
    ownedTech: ['w1'],
  });
  const [techOpen, setTechOpen] = useState(false);
  const [hijackFlash, setHijackFlash] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onResize = () => gameRef.current && gameRef.current.resize();
    window.addEventListener('resize', onResize);

    const game = new Game(canvas, {
      name,
      ownedTech: initialSave?.unlocked_tech || ['w1'],
      initial: initialSave ? {
        day: initialSave.day,
        score: initialSave.score,
        resources: initialSave.resources,
      } : null,
      onUpdate: (state) => setHud(state),
      onSeasonEnd: async (info) => {
        const isVictory = !info?.died;
        const final = {
          name,
          day: gameRef.current.day,
          ai_core_level: gameRef.current.stats.aiCoreLevel,
          score: gameRef.current.score,
          resources: gameRef.current.resources,
          unlocked_tech: gameRef.current.owned,
          season_completed: isVictory,
          died: !!info?.died,
        };
        // Submit
        try {
          const saveRes = await axios.post(`${API}/game/save`, { player_id: playerId || undefined, ...final });
          if (saveRes.data?.player_id) setPlayerId(saveRes.data.player_id);
          await axios.post(`${API}/leaderboard`, { player_id: playerId || undefined, ...final });
        } catch (e) { console.error('submit failed', e); }
        onSeasonEnd(final);
      },
    });

    gameRef.current = game;
    game.start();

    // Hotkeys for menu controls
    const onKey = (e) => {
      const k = e.key.toLowerCase();
      if (k === 't') {
        setTechOpen((v) => !v);
      }
      if (k === 'm') {
        // Save & exit
        const g = gameRef.current;
        if (g) {
          const save = {
            name,
            day: g.day,
            ai_core_level: g.stats.aiCoreLevel,
            score: g.score,
            resources: g.resources,
            unlocked_tech: g.owned,
            season_completed: false,
          };
          axios.post(`${API}/game/save`, { player_id: playerId || undefined, ...save })
            .then(r => { if (r.data?.player_id) setPlayerId(r.data.player_id); })
            .catch(() => {});
          onSavePersist(save);
        }
        onExitToMenu();
      }
    };
    window.addEventListener('keydown', onKey);

    // Auto-save every 15s
    const saveInt = setInterval(() => {
      const g = gameRef.current;
      if (!g) return;
      const save = {
        name,
        day: g.day,
        ai_core_level: g.stats.aiCoreLevel,
        score: g.score,
        resources: g.resources,
        unlocked_tech: g.owned,
        season_completed: false,
      };
      onSavePersist(save);
      axios.post(`${API}/game/save`, { player_id: playerId || undefined, ...save })
        .then(r => { if (r.data?.player_id) setPlayerId(r.data.player_id); })
        .catch(() => {});
    }, 15000);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
      clearInterval(saveInt);
      game.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Detect hijack flash via ownedTech change vs blueprint jump (simple visual cue)
  const handleUnlock = (techId) => {
    const g = gameRef.current;
    if (!g) return;
    if (!g.owned.includes(techId)) {
      g.owned.push(techId);
      g.recomputeStats();
      g.applyStatsToPlayer(false);
      // Deduct cost
      const tech = getTech(techId);
      for (const k of Object.keys(tech.cost)) g.resources[k] -= tech.cost[k];
      g.toast(`已解锁 ${tech.name}`, '#ffb84d');
      setHud((h) => ({ ...h, ownedTech: [...g.owned], resources: { ...g.resources } }));
    }
  };

  const zoneLabel = {
    outer: '外环 · 碎片浅滩 [安全区]',
    middle: '中环 · 湍流之环 [危险]',
    inner: '内环 · 核心深渊 [极危]',
  }[hud.zone];

  return (
    <div className="game-wrap">
      <canvas ref={canvasRef} className="game-canvas" data-testid="game-canvas" />

      {/* Top HUD */}
      <div className="hud-top" data-testid="hud-top">
        <div className="hud-pill" data-testid="hud-day">第 <span className="v">{hud.day}</span>/30 日</div>
        <div className="hud-pill purple">AI核心 <span className="v">LV.{hud.aiCoreLevel}</span></div>
        <div className="hud-pill" data-testid="hud-score">分数 <span className="v">{hud.score.toLocaleString()}</span></div>
        <div className="hud-pill">⛏ 金属 <span className="v">{hud.resources.metal}</span></div>
        <div className="hud-pill amber">⚡ 能源 <span className="v">{hud.resources.energy}</span></div>
        <div className="hud-pill" style={{ borderColor: 'rgba(255,61,240,0.5)', color: '#ff3df0' }}>
          📜 蓝图 <span className="v">{hud.resources.blueprint}</span>
        </div>
        {hud.resources.ancient_key > 0 && (
          <div className="hud-pill purple">🗝 远古密钥 <span className="v">{hud.resources.ancient_key}</span></div>
        )}
      </div>

      <div className="ring-badge" data-testid="ring-badge">{zoneLabel}</div>

      {/* Bottom HUD */}
      <div className="hud-bottom">
        <div className="hp-bar-wrap">
          <div className="hp-row">
            <span className="lab">舰体 HP</span>
            <div className="hp-bar"><div className="hp-fill hp" style={{ width: `${(hud.hp / hud.hpMax) * 100}%` }} /></div>
            <span style={{ color: '#fff', fontSize: 10 }}>{Math.ceil(hud.hp)}/{hud.hpMax}</span>
          </div>
          <div className="hp-row">
            <span className="lab">护盾</span>
            <div className="hp-bar"><div className="hp-fill shield" style={{ width: hud.shieldMax ? `${(hud.shield / hud.shieldMax) * 100}%` : '0%' }} /></div>
            <span style={{ color: '#fff', fontSize: 10 }}>{Math.ceil(hud.shield)}/{hud.shieldMax}</span>
          </div>
          <div className="hp-row">
            <span className="lab">日程</span>
            <div className="hp-bar"><div className="hp-fill" style={{ width: `${hud.dayProgress * 100}%`, background: 'linear-gradient(90deg, #b46cff, #ff3df0)' }} /></div>
          </div>
        </div>
        <div className="hint-panel" data-testid="hud-hints">
          <span className="key">WASD</span>移动
          <span className="key">鼠标</span>瞄准
          <span className="key">E</span>劫持
          <span className="key">T</span>科技
          <span className="key">M</span>方舟
        </div>
      </div>

      {techOpen && (
        <TechTree
          owned={hud.ownedTech}
          resources={hud.resources}
          onClose={() => setTechOpen(false)}
          onUnlock={handleUnlock}
        />
      )}

      {hijackFlash && <div className="hijack-flash">权限劫持中…</div>}
    </div>
  );
}
