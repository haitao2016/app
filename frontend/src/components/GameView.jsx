import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Game } from '../game/Game';
import { getTech } from '../game/tech';
import { QUESTS } from '../game/quests';
import { getFaction } from '../game/factions';
import TechTree from './TechTree';
import QuestLog from './QuestLog';
import AllianceModal from './AllianceModal';
import TradeCenter from './TradeCenter';
import MobileControls, { isTouchDevice } from './MobileControls';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function GameView({ name, initialSave, playerId, setPlayerId, onSeasonEnd, onSavePersist, onExitToMenu, pvpMode, pvpOpponent }) {
  const canvasRef = useRef(null);
  const gameRef = useRef(null);
  const [hud, setHud] = useState({
    day: 1, dayProgress: 0, score: 0,
    resources: { metal: 0, energy: 0, blueprint: 0, ancient_key: 0 },
    hp: 100, hpMax: 100, shield: 0, shieldMax: 0,
    aiCoreLevel: 1, zone: 'outer',
    ownedTech: ['w1'],
    relayCount: 0, relayMax: 3,
    bossesKilled: [],
    pvpMode: false, pvpTimer: 300, pvpKills: 0,
    inRelayAura: false,
  });
  const [techOpen, setTechOpen] = useState(false);
  const [questOpen, setQuestOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);

  // Faction & quests stored in saveData; if PvP we still need a faction or null
  const [factionId, setFactionId] = useState(initialSave?.faction || null);
  const [allianceModalOpen, setAllianceModalOpen] = useState(!pvpMode && !initialSave?.faction);
  const [completedQuests, setCompletedQuests] = useState(initialSave?.completed_quests || []);
  const [touch, setTouch] = useState(false);

  useEffect(() => { setTouch(isTouchDevice()); }, []);

  useEffect(() => {
    if (allianceModalOpen) return; // wait for faction selection (non-pvp)
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onResize = () => gameRef.current && gameRef.current.resize();
    window.addEventListener('resize', onResize);

    const game = new Game(canvas, {
      name,
      ownedTech: initialSave?.unlocked_tech || ['w1'],
      factionId: pvpMode ? null : factionId,
      pvpMode,
      pvpOpponent,
      initial: initialSave && !pvpMode ? {
        day: initialSave.day,
        score: initialSave.score,
        resources: initialSave.resources,
        completedQuests: initialSave.completed_quests || [],
        bossesKilled: initialSave.bosses_killed || [],
      } : null,
      onUpdate: (state) => {
        setHud(state);
        // Quest auto-check
        if (!pvpMode) checkQuests(state);
      },
      onEvent: (ev) => {
        // could log events; no-op for now
      },
      onSeasonEnd: async (info) => {
        const isVictory = !info?.died && !info?.pvpWin && !info?.pvpLose;
        const final = {
          name,
          day: gameRef.current.day,
          ai_core_level: gameRef.current.stats.aiCoreLevel,
          score: gameRef.current.score,
          resources: gameRef.current.resources,
          unlocked_tech: gameRef.current.owned,
          season_completed: !pvpMode && (gameRef.current.bossesKilled.includes('eye') || isVictory),
          died: !!info?.died,
          pvpMode: !!pvpMode,
          pvp_win: !!info?.pvpWin,
          pvp_kills: gameRef.current.pvpKills || 0,
          faction: factionId,
          completed_quests: completedQuests,
          bosses_killed: gameRef.current.bossesKilled,
        };
        try {
          if (!pvpMode) {
            const saveRes = await axios.post(`${API}/game/save`, { player_id: playerId || undefined, ...final });
            if (saveRes.data?.player_id) setPlayerId(saveRes.data.player_id);
          }
          await axios.post(`${API}/leaderboard`, { player_id: playerId || undefined, ...final });
        } catch (e) { console.error('submit failed', e); }
        onSeasonEnd(final);
      },
    });

    gameRef.current = game;
    game.start();

    // Hotkeys
    const onKey = (e) => {
      if (allianceModalOpen) return;
      const k = e.key.toLowerCase();
      if (k === 't') setTechOpen((v) => !v);
      if (k === 'q') setQuestOpen((v) => !v);
      if (k === 'j') setTradeOpen((v) => !v);
      if (k === 'b' && !techOpen && !questOpen && !tradeOpen) {
        gameRef.current && gameRef.current.buildRelayStation();
      }
      if (k === 'm') {
        const g = gameRef.current;
        if (g && !pvpMode) {
          const save = buildSave(g);
          axios.post(`${API}/game/save`, { player_id: playerId || undefined, ...save })
            .then(r => { if (r.data?.player_id) setPlayerId(r.data.player_id); })
            .catch(() => {});
          onSavePersist(save);
        }
        onExitToMenu();
      }
    };
    window.addEventListener('keydown', onKey);

    // Auto-save (only main season)
    let saveInt = null;
    if (!pvpMode) {
      saveInt = setInterval(() => {
        const g = gameRef.current;
        if (!g) return;
        const save = buildSave(g);
        onSavePersist(save);
        axios.post(`${API}/game/save`, { player_id: playerId || undefined, ...save })
          .then(r => { if (r.data?.player_id) setPlayerId(r.data.player_id); })
          .catch(() => {});
      }, 15000);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKey);
      if (saveInt) clearInterval(saveInt);
      game.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allianceModalOpen]);

  const buildSave = (g) => ({
    name,
    day: g.day,
    ai_core_level: g.stats.aiCoreLevel,
    score: g.score,
    resources: g.resources,
    unlocked_tech: g.owned,
    season_completed: false,
    faction: factionId,
    completed_quests: completedQuests,
    bosses_killed: g.bossesKilled,
  });

  const checkQuests = (state) => {
    const ctx = {
      resources: state.resources,
      bossesKilled: state.bossesKilled,
      relayCount: state.relayCount,
      aiCoreLevel: state.aiCoreLevel,
    };
    for (const q of QUESTS) {
      if (completedQuests.includes(q.id)) continue;
      if (state.day < q.days[0]) continue;
      if (q.check(ctx)) {
        // Award reward
        const g = gameRef.current;
        if (g) {
          for (const [k, v] of Object.entries(q.reward)) {
            if (k === 'score') g.score += v;
            else g.resources[k] = (g.resources[k] || 0) + v;
          }
          g.toast(`★ 章节完成: ${q.name}`, '#ffb84d');
        }
        setCompletedQuests((prev) => [...prev, q.id]);
        break; // one per frame
      }
    }
  };

  const handleUnlock = (techId) => {
    const g = gameRef.current;
    if (!g) return;
    if (!g.owned.includes(techId)) {
      g.owned.push(techId);
      g.recomputeStats();
      g.applyStatsToPlayer(false);
      const tech = getTech(techId);
      for (const k of Object.keys(tech.cost)) g.resources[k] -= tech.cost[k];
      g.toast(`已解锁 ${tech.name}`, '#ffb84d');
      setHud((h) => ({ ...h, ownedTech: [...g.owned], resources: { ...g.resources } }));
    }
  };

  const handleTrade = (op) => {
    const g = gameRef.current;
    if (!g) return;
    if (op.buy) {
      g.resources.energy -= op.buy.costEnergy;
      g.resources[op.buy.resource] = (g.resources[op.buy.resource] || 0) + op.buy.qty;
      g.toast(`买入 ${op.buy.qty} · -${op.buy.costEnergy} 能源`, '#ffb84d');
    }
    if (op.sell) {
      g.resources[op.sell.resource] -= op.sell.qty;
      g.resources.energy += op.sell.gainEnergy;
      g.toast(`卖出 ${op.sell.qty} · +${op.sell.gainEnergy} 能源`, '#ffb84d');
    }
  };

  const onChooseFaction = (fid) => {
    setFactionId(fid);
    setAllianceModalOpen(false);
  };

  const zoneLabel = {
    outer: '外环 · 碎片浅滩 [安全区]',
    middle: '中环 · 湍流之环 [危险]',
    inner: '内环 · 核心深渊 [极危]',
  }[hud.zone];

  const faction = factionId ? getFaction(factionId) : null;
  const activeChapter = QUESTS.find(q => !completedQuests.includes(q.id) && hud.day >= q.days[0]);

  return (
    <div className="game-wrap">
      <canvas ref={canvasRef} className="game-canvas" data-testid="game-canvas" />

      {/* Alliance modal at start */}
      {allianceModalOpen && <AllianceModal onChoose={onChooseFaction} />}

      {/* Top HUD */}
      {!allianceModalOpen && (
        <div className="hud-top" data-testid="hud-top">
          {hud.pvpMode ? (
            <>
              <div className="hud-pill red">突袭模式 · {pvpOpponent?.name || '?'}</div>
              <div className="hud-pill amber" data-testid="pvp-timer">⏱ <span className="v">{Math.max(0, Math.ceil(hud.pvpTimer))}s</span></div>
              <div className="hud-pill" data-testid="pvp-kills">击破 <span className="v">{hud.pvpKills}</span></div>
              <div className="hud-pill" data-testid="hud-score">分数 <span className="v">{hud.score.toLocaleString()}</span></div>
            </>
          ) : (
            <>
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
              {faction && (
                <div className="hud-pill" data-testid="hud-faction" style={{ borderColor: faction.color, color: faction.color }}>
                  ◆ {faction.name.split(' ')[0]}
                </div>
              )}
              {hud.relayCount > 0 && (
                <div className="hud-pill" data-testid="hud-relay-count">📡 中继 <span className="v">{hud.relayCount}/{hud.relayMax}</span></div>
              )}
              {hud.inRelayAura && (
                <div className="hud-pill" style={{ borderColor: '#00f0ff', color: '#00f0ff' }}>⊕ 光环加成</div>
              )}
            </>
          )}
        </div>
      )}

      {!allianceModalOpen && !hud.pvpMode && (
        <div className="ring-badge" data-testid="ring-badge">{zoneLabel}</div>
      )}

      {/* Active chapter banner */}
      {!allianceModalOpen && !hud.pvpMode && activeChapter && (
        <div data-testid="active-chapter" style={{
          position: 'absolute', top: 110, left: 12,
          background: 'rgba(8,6,24,0.78)', border: '1px solid rgba(180,108,255,0.4)',
          padding: '6px 12px', fontSize: 10, letterSpacing: '0.15em', color: '#fff',
          borderRadius: 2, maxWidth: 320,
        }}>
          <span style={{ color: '#b46cff' }}>第 {activeChapter.chapter} 章 ▸</span> {activeChapter.desc}
        </div>
      )}

      {/* Bottom HUD */}
      {!allianceModalOpen && (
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
            {!hud.pvpMode && (
              <div className="hp-row">
                <span className="lab">日程</span>
                <div className="hp-bar"><div className="hp-fill" style={{ width: `${hud.dayProgress * 100}%`, background: 'linear-gradient(90deg, #b46cff, #ff3df0)' }} /></div>
              </div>
            )}
          </div>
          {!touch && (
            <div className="hint-panel" data-testid="hud-hints">
              <span className="key">WASD</span>移动
              <span className="key">鼠标</span>瞄准
              <span className="key">E</span>劫持
              <span className="key">T</span>科技
              {!hud.pvpMode && <><span className="key">Q</span>任务<span className="key">J</span>交易<span className="key">B</span>建造</>}
              <span className="key">M</span>方舟
            </div>
          )}
        </div>
      )}

      {techOpen && (
        <TechTree
          owned={hud.ownedTech}
          resources={hud.resources}
          onClose={() => setTechOpen(false)}
          onUnlock={handleUnlock}
        />
      )}

      {questOpen && (
        <QuestLog day={hud.day} completed={completedQuests} onClose={() => setQuestOpen(false)} />
      )}

      {tradeOpen && (
        <TradeCenter
          day={hud.day}
          faction={faction}
          resources={hud.resources}
          onTrade={handleTrade}
          onClose={() => setTradeOpen(false)}
        />
      )}

      {/* Mobile controls */}
      {touch && !allianceModalOpen && (
        <MobileControls
          game={gameRef.current}
          onTechToggle={() => setTechOpen(v => !v)}
          onQuestToggle={() => setQuestOpen(v => !v)}
          onTradeToggle={() => setTradeOpen(v => !v)}
          onBuildRelay={() => gameRef.current && gameRef.current.buildRelayStation()}
          onExitArk={() => {
            const g = gameRef.current;
            if (g && !pvpMode) {
              const save = buildSave(g);
              axios.post(`${API}/game/save`, { player_id: playerId || undefined, ...save })
                .then(r => { if (r.data?.player_id) setPlayerId(r.data.player_id); })
                .catch(() => {});
              onSavePersist(save);
            }
            onExitToMenu();
          }}
        />
      )}
    </div>
  );
}
