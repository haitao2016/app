import React, { useState } from 'react';

export default function Menu({ saveData, onNewGame, onContinue, onLeaderboard, onPvP, onRaid, onOnlinePvP, onChampionship }) {
  const [name, setName] = useState(saveData?.name || '');
  const [err, setErr] = useState('');

  const validate = () => {
    const n = name.trim();
    if (!n) { setErr('请输入指挥官代号'); return null; }
    if (n.length > 16) { setErr('代号不可超过 16 字符'); return null; }
    return n;
  };

  const handleStart = () => { const n = validate(); if (n) onNewGame(n); };
  const handlePvP = () => { const n = validate(); if (n) onPvP(n); };
  const handleRaid = () => { const n = validate(); if (n) onRaid(n); };
  const handleOnline = () => { const n = validate(); if (n) onOnlinePvP(n); };

  return (
    <div className="menu-wrap">
      <h1 className="menu-title" data-testid="menu-title">星海征途</h1>
      <div className="menu-sub">STAR · SEA · EXPEDITION</div>
      <p className="menu-slogan">
        “我们出发时,星海尚未命名。<br/>
        我们归来时,帝国已成尘埃。<br/>
        但家,就在数据的尽头。”
      </p>

      <div className="menu-card">
        <label className="label-dim">指挥官代号 / AI Core ID</label>
        <input
          className="input-neon"
          data-testid="player-name-input"
          placeholder="输入名称…"
          value={name}
          maxLength={16}
          onChange={(e) => { setName(e.target.value); setErr(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') handleStart(); }}
        />
        {err && <div style={{ color: '#ff3a5c', fontSize: 11, marginTop: 8, letterSpacing: '0.2em' }}>{err}</div>}

        <button className="btn-neon" data-testid="start-game-btn" onClick={handleStart}>
          启 动 新 赛 季
        </button>

        {saveData && (
          <button className="btn-neon purple" data-testid="continue-btn" onClick={onContinue}>
            继 续 [ 第 {saveData.day} 日 · {saveData.score.toLocaleString()} 分 ]
          </button>
        )}

        <button className="btn-neon" style={{ borderColor: '#ffb84d', color: '#ffb84d' }} data-testid="raid-btn" onClick={handleRaid}>
          远 古 守 卫 副 本
        </button>

        <button className="btn-neon" style={{ borderColor: '#ff3a5c', color: '#ff3a5c' }} data-testid="pvp-btn" onClick={handlePvP}>
          异 步 突 袭 · PvE
        </button>

        <button className="btn-neon" style={{ borderColor: '#00f0ff', color: '#00f0ff' }} data-testid="online-pvp-btn" onClick={handleOnline}>
          实 时 1v1 · 在 线 PvP
        </button>

        <button className="btn-neon" style={{ borderColor: '#ff3df0', color: '#ff3df0' }} data-testid="championship-btn" onClick={onChampionship}>
          阵 营 赛 季 争 霸 赛
        </button>

        <button className="btn-neon amber" data-testid="leaderboard-btn" onClick={onLeaderboard}>
          英 雄 名 录 · 战 神 墙
        </button>
      </div>

      <div style={{ position: 'absolute', bottom: 16, color: 'var(--text-dim)', fontSize: 10, letterSpacing: '0.18em', textAlign: 'center', width: '100%' }}>
        WASD 移动 · 鼠标瞄准/自动开火 · E 劫持 · T 科技 · Q 任务 · J 交易 · B 建造 · L 同盟 · K 商店 · M 方舟
      </div>
    </div>
  );
}
