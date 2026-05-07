import React from 'react';
import { QUESTS, getActiveQuests } from '../game/quests';

export default function QuestLog({ day, completed, onClose }) {
  const active = getActiveQuests(day, completed);
  const all = QUESTS;
  return (
    <div className="overlay" data-testid="quest-overlay">
      <div className="overlay-card">
        <button className="close-x" data-testid="quest-close" onClick={onClose}>×</button>
        <h2>任务日志</h2>
        <p className="desc">章节式主线 · 完成可获得蓝图与远古密钥</p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {all.map((q) => {
            const isDone = completed.includes(q.id);
            const isActive = !isDone && day >= q.days[0];
            const isLocked = !isDone && !isActive;
            return (
              <div
                key={q.id}
                data-testid={`quest-${q.id}`}
                style={{
                  background: isDone ? 'rgba(0,240,255,0.08)' : isActive ? 'rgba(180,108,255,0.10)' : 'rgba(0,0,0,0.4)',
                  border: `1px solid ${isDone ? '#00f0ff' : isActive ? '#b46cff' : 'rgba(180,108,255,0.18)'}`,
                  padding: '14px 16px',
                  borderRadius: 2,
                  opacity: isLocked ? 0.45 : 1,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <div style={{ color: isDone ? '#00f0ff' : '#fff', fontSize: 14, fontWeight: 700, letterSpacing: '0.1em' }}>
                    第 {q.chapter} 章 · {q.name}
                  </div>
                  <div style={{ fontSize: 10, letterSpacing: '0.2em', color: 'var(--text-dim)' }}>
                    第 {q.days[0]}-{q.days[1]} 日 · {isDone ? '✓ 完成' : isActive ? '进行中' : '未解锁'}
                  </div>
                </div>
                <div style={{ color: 'var(--text-dim)', fontSize: 11, fontStyle: 'italic', marginBottom: 6, fontFamily: 'JetBrains Mono, monospace' }}>
                  “{q.story}”
                </div>
                <div style={{ color: '#fff', fontSize: 12, letterSpacing: '0.05em', marginBottom: 4 }}>
                  目标: {q.desc}
                </div>
                <div style={{ color: '#ff3df0', fontSize: 11, letterSpacing: '0.15em' }}>
                  奖励: {Object.entries(q.reward).map(([k, v]) =>
                    `${v} ${k === 'blueprint' ? '蓝图' : k === 'ancient_key' ? '密钥' : k === 'metal' ? '金属' : k === 'energy' ? '能源' : k === 'score' ? '分' : k}`
                  ).join(' + ')}
                </div>
              </div>
            );
          })}
        </div>

        <button className="btn-neon" style={{ marginTop: 18 }} onClick={onClose} data-testid="quest-close-btn">
          返 回 战 场
        </button>
      </div>
    </div>
  );
}
