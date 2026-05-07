import React from 'react';
import { RAID_DEFS, BOSS_DEFS } from '../game/quests';

export default function RaidSelect({ onStart, onBack }) {
  return (
    <div className="overlay" data-testid="raid-select-overlay">
      <div className="overlay-card">
        <button className="close-x" data-testid="raid-close" onClick={onBack}>×</button>
        <h2 style={{ color: '#ffb84d' }}>远 古 守 卫 副 本</h2>
        <p className="desc">选择目标 Boss · 单局挑战 · 击败可获得固定奖励 · 可重复</p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 12 }}>
          {RAID_DEFS.map((r) => {
            const boss = BOSS_DEFS[r.bossId];
            return (
              <div
                key={r.id}
                data-testid={`raid-${r.id}`}
                onClick={() => onStart(r)}
                style={{
                  background: 'rgba(0,0,0,0.4)',
                  border: `1px solid ${boss?.color || '#ffb84d'}55`,
                  padding: 16,
                  borderRadius: 2,
                  cursor: 'pointer',
                  transition: 'all 0.18s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-3px)';
                  e.currentTarget.style.boxShadow = `0 0 20px ${boss?.color || '#ffb84d'}40`;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'none';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                  <span style={{ color: boss?.color || '#fff', fontSize: 15, fontWeight: 700 }}>{r.name}</span>
                  <span style={{ color: '#ff3a5c', fontSize: 10, letterSpacing: '0.2em' }}>难度 {'★'.repeat(r.difficulty)}</span>
                </div>
                <div style={{ color: 'var(--text-dim)', fontSize: 11, marginBottom: 10, lineHeight: 1.5 }}>
                  {r.desc}
                </div>
                <div style={{ color: '#fff', fontSize: 11, marginBottom: 6 }}>
                  目标: <span style={{ color: boss?.color }}>{boss?.name || r.bossId}</span> · HP {boss?.hp.toLocaleString()}
                </div>
                <div style={{ color: '#ffb84d', fontSize: 10, letterSpacing: '0.15em', fontFamily: 'JetBrains Mono, monospace' }}>
                  奖励: {Object.entries(r.reward).map(([k, v]) => `${v} ${k === 'blueprint' ? '蓝图' : k === 'ancient_key' ? '密钥' : k === 'score' ? '分' : k}`).join(' + ')}
                </div>
                <div style={{ marginTop: 10, color: '#ff3a5c', fontSize: 11, letterSpacing: '0.25em' }}>▶ 进 入 副 本</div>
              </div>
            );
          })}
        </div>

        <button className="btn-neon" style={{ marginTop: 18 }} onClick={onBack} data-testid="raid-back">
          返 回 主 菜 单
        </button>
      </div>
    </div>
  );
}
