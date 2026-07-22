import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Game } from '../game/Game';
import { getTech } from '../game/tech';
import { QUESTS } from '../game/quests';
import { getFaction } from '../game/factions';
import { getFactionQuests, checkFactionQuest } from '../game/reputation';
import * as SFX from '../game/audio';
import TechTree from './TechTree';
import QuestLog from './QuestLog';
import AllianceModal from './AllianceModal';
import TradeCenter from './TradeCenter';
import AllianceCenter from './AllianceCenter';
import RepShop from './RepShop';
import MobileControls, { isTouchDevice } from './MobileControls';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function GameView({ name, initialSave, playerId, setPlayerId, onSeasonEnd, onSavePersist, onExitToMenu, pvpMode, pvpOpponent, raidMode, raidDef, onlineMode, onlineSession, existingFaction }) {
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
    pvpMode: false, raidMode: false, onlineMode: false,
    pvpTimer: 300, pvpKills: 0,
    onlineMatchTimer: 180, peerHp: 100, peerHpMax: 100, peerName: '',
    inRelayAura: false,
    factionRep: 0,
    cloneCount: 0, cloneMax: 3,
    lifetimeStats: {},
  });
  const [techOpen, setTechOpen] = useState(false);
  const [questOpen, setQuestOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [allianceOpen, setAllianceOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const isInstance = pvpMode || raidMode || onlineMode;

  const [factionId, setFactionId] = useState(initialSave?.faction || (onlineMode ? existingFaction : null));
  const [allianceModalOpen, setAllianceModalOpen] = useState(!isInstance && !initialSave?.faction);
  const [allianceId, setAllianceId] = useState(initialSave?.alliance_id || null);
  const [completedQuests, setCompletedQuests] = useState(initialSave?.completed_quests || []);
  const [tradeVolume, setTradeVolume] = useState(0);
  const [shopOwned, setShopOwned] = useState(initialSave?.shop_items || []);
  const [touch, setTouch] = useState(false);

  useEffect(() => { setTouch(isTouchDevice()); }, []);

  useEffect(() => {
    if (allianceModalOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    SFX.resumeAudio();
    SFX.startBGM();

    const onResize = () => gameRef.current && gameRef.current.resize();
    window.addEventListener('resize', onResize);

    const game = new Game(canvas, {
      name,
      ownedTech: initialSave?.unlocked_tech || ['w1'],
      shopItems: shopOwned,
      factionId: pvpMode || raidMode ? null : factionId,
      pvpMode,
      pvpOpponent,
      raidMode,
      raidDef,
      onlineMode,
      onlineWs: onlineSession?.ws,
      onlineRole: onlineSession?.role,
      onlinePeer: onlineSession?.peer,
      initial: initialSave && !isInstance ? {
        day: initialSave.day,
        score: initialSave.score,
        resources: initialSave.resources,
        completedQuests: initialSave.completed_quests || [],
        bossesKilled: initialSave.bosses_killed || [],
        factionRep: initialSave.faction_rep || 0,
      } : null,
      onUpdate: (state) => {
        setHud(state);
        if (!isInstance) checkQuests(state);
      },
      onEvent: () => {},
      onSeasonEnd: async (info) => {
        const isVictory = !info?.died && !info?.pvpWin && !info?.pvpLose && !info?.raidWin && !info?.onlineWin;
        const final = {
          name,
          day: gameRef.current.day,
          ai_core_level: gameRef.current.stats.aiCoreLevel,
          score: gameRef.current.score,
          resources: gameRef.current.resources,
          unlocked_tech: gameRef.current.owned,
          season_completed: !isInstance && (gameRef.current.bossesKilled.includes('eye') || isVictory),
          died: !!info?.died,
          pvpMode: !!pvpMode,
          raidMode: !!raidMode,
          onlineMode: !!onlineMode,
          pvp_win: !!info?.pvpWin,
          raid_win: !!info?.raidWin,
          online_win: !!info?.onlineWin,
          pvp_kills: gameRef.current.pvpKills || 0,
          faction: factionId,
          faction_rep: gameRef.current.factionRep || 0,
          alliance_id: allianceId,
          completed_quests: completedQuests,
          bosses_killed: gameRef.current.bossesKilled,
          clones: (gameRef.current.clones || []).map(c => c.kind),
          shop_items: shopOwned,
        };
        try {
          if (!isInstance) {
            const saveRes = await axios.post(`${API}/game/save`, { player_id: playerId || undefined, ...final });
            if (saveRes.data?.player_id) setPlayerId(saveRes.data.player_id);
          }
          await axios.post(`${API}/leaderboard`, { player_id: playerId || undefined, ...final });
        } catch (e) { console.error('submit failed', e); }
        SFX.stopBGM();
        onSeasonEnd(final);
      },
    });

    gameRef.current = game;
    game.start();

    const onKey = (e) => {
      if (allianceModalOpen) return;
      const k = e.key.toLowerCase();
      if (k === 't') setTechOpen((v) => !v);
      if (k === 'q' && !isInstance) setQuestOpen((v) => !v);
      if (k === 'j' && !isInstance) setTradeOpen((v) => !v);
      if (k === 'l' && !isInstance) setAllianceOpen((v) => !v);
      if (k === 'k' && !isInstance) setShopOpen((v) => !v);
      if (k === 'b' && !techOpen && !questOpen && !tradeOpen && !allianceOpen && !shopOpen) {
        gameRef.current && gameRef.current.buildRelayStation();
      }
      if (k === 'm' && !onlineMode) {
        const g = gameRef.current;
        if (g && !isInstance) {
          const save = buildSave(g);
          axios.post(`${API}/game/save`, { player_id: playerId || undefined, ...save })
            .then(r => { if (r.data?.player_id) setPlayerId(r.data.player_id); })
            .catch(() => {});
          onSavePersist(save);
        }
        SFX.stopBGM();
        onExitToMenu();
      }
    };
    window.addEventListener('keydown', onKey);

    let saveInt = null;
    if (!isInstance) {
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
      SFX.stopBGM();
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
    faction_rep: g.factionRep || 0,
    alliance_id: allianceId,
    completed_quests: completedQuests,
    bosses_killed: g.bossesKilled,
    clones: (g.clones || []).map(c => c.kind),
    shop_items: shopOwned,
  });

  const checkQuests = (state) => {
    const ctx = {
      resources: state.resources,
      bossesKilled: state.bossesKilled,
      relayCount: state.relayCount,
      aiCoreLevel: state.aiCoreLevel,
      score: state.score,
      ownedTech: state.ownedTech,
      kills: state.lifetimeStats?.kills || 0,
      hijacks: state.lifetimeStats?.hijacks || 0,
      relayBuilt: state.lifetimeStats?.relayBuilt || 0,
      tradeVolume,
      cloneCount: state.lifetimeStats?.cloneCount || 0,
    };
    for (const q of QUESTS) {
      if (completedQuests.includes(q.id)) continue;
      if (state.day < q.days[0]) continue;
      if (q.check(ctx)) {
        const g = gameRef.current;
        if (g) {
          for (const [k, v] of Object.entries(q.reward)) {
            if (k === 'score') g.score += v;
            else g.resources[k] = (g.resources[k] || 0) + v;
          }
          g.toast(`★ 章节完成: ${q.name}`, '#ffb84d');
          SFX.sfxLevelUp();
        }
        setCompletedQuests((prev) => [...prev, q.id]);
        return;
      }
    }
    if (factionId && state.day >= 4) {
      const fqs = getFactionQuests(factionId);
      for (const q of fqs) {
        if (completedQuests.includes(q.id)) continue;
        if (checkFactionQuest(q, ctx)) {
          const g = gameRef.current;
          if (g) {
            for (const [k, v] of Object.entries(q.reward)) {
              if (k === 'score') g.score += v;
              else g.resources[k] = (g.resources[k] || 0) + v;
            }
            g.factionRep = (g.factionRep || 0) + q.rep;
            g.toast(`★ 阵营任务完成: ${q.name} +${q.rep} 声望`, '#ffb84d');
            SFX.sfxLevelUp();
          }
          setCompletedQuests((prev) => [...prev, q.id]);
          return;
        }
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
      SFX.sfxLevelUp();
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
      g.stats_lifetime.tradeVolume = (g.stats_lifetime.tradeVolume || 0) + op.buy.qty;
      setTradeVolume(v => v + op.buy.qty);
      SFX.sfxClick();
    }
    if (op.sell) {
      g.resources[op.sell.resource] -= op.sell.qty;
      g.resources.energy += op.sell.gainEnergy;
      g.toast(`卖出 ${op.sell.qty} · +${op.sell.gainEnergy} 能源`, '#ffb84d');
      g.stats_lifetime.tradeVolume = (g.stats_lifetime.tradeVolume || 0) + op.sell.qty;
      setTradeVolume(v => v + op.sell.qty);
      SFX.sfxClick();
    }
  };

  const handleAllianceContribute = (q) => {
    const g = gameRef.current;
    if (!g) return;
    if (q.metal) g.resources.metal -= q.metal;
    if (q.energy) g.resources.energy -= q.energy;
    if (q.blueprint) g.resources.blueprint -= q.blueprint;
    g.toast('联盟贡献已记录', '#00f0ff');
    SFX.sfxRelay();
  };

  const handleShopBuy = (item) => {
    const g = gameRef.current;
    if (!g) return;
    if ((g.factionRep || 0) < item.cost) { g.toast('声望不足', '#ff3a5c'); return; }
    g.factionRep -= item.cost;
    const next = [...shopOwned, item.id];
    setShopOwned(next);
    g.shopItems = next;
    g.recomputeStats();
    g.applyStatsToPlayer(false);
    g.toast(`已解锁 ${item.name}`, '#ffb84d');
    SFX.sfxLevelUp();
  };

  const onChooseFaction = (fid) => {
    setFactionId(fid);
    setAllianceModalOpen(false);
    SFX.sfxLevelUp();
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

      {allianceModalOpen && <AllianceModal onChoose={onChooseFaction} />}

      {!allianceModalOpen && (
        <div className="hud-top" data-testid="hud-top">
          {hud.onlineMode ? (
            <>
              <div className="hud-pill" style={{ borderColor: '#00f0ff', color: '#00f0ff' }}>实时 1v1</div>
              <div className="hud-pill amber" data-testid="online-timer">⏱ <span className="v">{Math.max(0, Math.ceil(hud.onlineMatchTimer || 0))}s</span></div>
              <div className="hud-pill red" data-testid="peer-info">
                vs {hud.peerName} · HP <span className="v">{Math.ceil(hud.peerHp || 0)}/{hud.peerHpMax || 100}</span>
              </div>
              <div className="hud-pill" data-testid="hud-score">分数 <span className="v">{hud.score.toLocaleString()}</span></div>
            </>
          ) : hud.raidMode ? (
            <>
              <div className="hud-pill amber" data-testid="raid-mode-label">副本 · {raidDef?.name || ''}</div>
              <div className="hud-pill" data-testid="hud-score">分数 <span className="v">{hud.score.toLocaleString()}</span></div>
              <div className="hud-pill" data-testid="hud-clones">克隆 <span className="v">{hud.cloneCount}/{hud.cloneMax}</span></div>
            </>
          ) : hud.pvpMode ? (
            <>
              <div className="hud-pill red">突袭 · {pvpOpponent?.name || '?'}</div>
              <div className="hud-pill amber" data-testid="pvp-timer">⏱ <span className="v">{Math.max(0, Math.ceil(hud.pvpTimer))}s</span></div>
              <div className="hud-pill" data-testid="pvp-kills">击破 <span className="v">{hud.pvpKills}</span></div>
              <div className="hud-pill" data-testid="hud-score">分数 <span className="v">{hud.score.toLocaleString()}</span></div>
            </>
          ) : (
            <>
              <div className="hud-pill" data-testid="hud-day">第 <span className="v">{hud.day}</span>/30 日</div>
              <div className="hud-pill purple">AI核心 <span className="v">LV.{hud.aiCoreLevel}</span></div>
              <div className="hud-pill" data-testid="hud-score">分数 <span className="v">{hud.score.toLocaleString()}</span></div>
              <div className="hud-pill">⛏ <span className="v">{hud.resources.metal}</span></div>
              <div className="hud-pill amber">⚡ <span className="v">{hud.resources.energy}</span></div>
              <div className="hud-pill" style={{ borderColor: 'rgba(255,61,240,0.5)', color: '#ff3df0' }}>📜 <span className="v">{hud.resources.blueprint}</span></div>
              {hud.resources.ancient_key > 0 && (<div className="hud-pill purple">🗝 <span className="v">{hud.resources.ancient_key}</span></div>)}
              {faction && (
                <div className="hud-pill" data-testid="hud-faction" style={{ borderColor: faction.color, color: faction.color }}>
                  ◆ {faction.name.split(' ')[0]}
                </div>
              )}
              {factionId && (
                <div className="hud-pill" data-testid="hud-rep" style={{ borderColor: '#b46cff', color: '#b46cff' }}>
                  REP <span className="v">{hud.factionRep || 0}</span>
                </div>
              )}
              {hud.cloneCount > 0 && (
                <div className="hud-pill" data-testid="hud-clones" style={{ borderColor: '#7adfff', color: '#7adfff' }}>
                  🤖 克隆 <span className="v">{hud.cloneCount}/{hud.cloneMax}</span>
                </div>
              )}
              {hud.relayCount > 0 && (
                <div className="hud-pill" data-testid="hud-relay-count">📡 <span className="v">{hud.relayCount}/{hud.relayMax}</span></div>
              )}
              {hud.inRelayAura && (
                <div className="hud-pill" style={{ borderColor: '#00f0ff', color: '#00f0ff' }}>⊕ 光环</div>
              )}
            </>
          )}
        </div>
      )}

      {!allianceModalOpen && !isInstance && (
        <div className="ring-badge" data-testid="ring-badge">{zoneLabel}</div>
      )}

      {!allianceModalOpen && !isInstance && activeChapter && (
        <div data-testid="active-chapter" style={{
          position: 'absolute', top: 110, left: 12,
          background: 'rgba(8,6,24,0.78)', border: '1px solid rgba(180,108,255,0.4)',
          padding: '6px 12px', fontSize: 10, letterSpacing: '0.15em', color: '#fff',
          borderRadius: 2, maxWidth: 320,
        }}>
          <span style={{ color: '#b46cff' }}>第 {activeChapter.chapter} 章 ▸</span> {activeChapter.desc}
        </div>
      )}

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
            {!isInstance && (
              <div className="hp-row">
                <span className="lab">日程</span>
                <div className="hp-bar"><div className="hp-fill" style={{ width: `${hud.dayProgress * 100}%`, background: 'linear-gradient(90deg, #b46cff, #ff3df0)' }} /></div>
              </div>
            )}
          </div>
          {!touch && (
            <div className="hint-panel" data-testid="hud-hints">
              <span className="key">WASD</span>移动
              <span className="key">E</span>劫持
              <span className="key">T</span>科技
              {!isInstance && <><span className="key">Q</span>任务<span className="key">J</span>交易<span className="key">B</span>建造<span className="key">L</span>同盟<span className="key">K</span>商店</>}
              {!onlineMode && <span className="key">M</span>}{!onlineMode && '方舟'}
            </div>
          )}
        </div>
      )}

      {techOpen && (
        <TechTree owned={hud.ownedTech} resources={hud.resources} onClose={() => setTechOpen(false)} onUnlock={handleUnlock} />
      )}
      {questOpen && (
        <QuestLog day={hud.day} completed={completedQuests} factionId={factionId} factionRep={hud.factionRep} onClose={() => setQuestOpen(false)} />
      )}
      {tradeOpen && (
        <TradeCenter day={hud.day} faction={faction} resources={hud.resources} onTrade={handleTrade} onClose={() => setTradeOpen(false)} />
      )}
      {allianceOpen && (
        <AllianceCenter
          playerId={playerId} playerName={name} factionId={factionId} allianceId={allianceId}
          resources={hud.resources}
          onJoin={(aid) => setAllianceId(aid)}
          onContribute={handleAllianceContribute}
          onClose={() => setAllianceOpen(false)}
        />
      )}
      {shopOpen && (
        <RepShop
          factionId={factionId}
          factionRep={hud.factionRep}
          ownedItems={shopOwned}
          onBuy={handleShopBuy}
          onClose={() => setShopOpen(false)}
        />
      )}

      {touch && !allianceModalOpen && (
        <MobileControls
          game={gameRef.current}
          onTechToggle={() => setTechOpen(v => !v)}
          onQuestToggle={() => !isInstance && setQuestOpen(v => !v)}
          onTradeToggle={() => !isInstance && setTradeOpen(v => !v)}
          onBuildRelay={() => gameRef.current && gameRef.current.buildRelayStation()}
          onExitArk={() => {
            const g = gameRef.current;
            if (g && !isInstance) {
              const save = buildSave(g);
              axios.post(`${API}/game/save`, { player_id: playerId || undefined, ...save })
                .then(r => { if (r.data?.player_id) setPlayerId(r.data.player_id); })
                .catch(() => {});
              onSavePersist(save);
            }
            SFX.stopBGM();
            onExitToMenu();
          }}
        />
      )}
    </div>
  );
}
