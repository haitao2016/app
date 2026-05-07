import React from 'react';
import { QUESTS } from '../game/quests';
import { getFactionQuests, REP_THRESHOLDS, nextRepThreshold, getRepUnlocks } from '../game/reputation';

export default function QuestLog({ day, completed, factionId, factionRep, onClose }) {
  const all = QUESTS;
  const factionQuests = getFactionQuests(factionId);
  const next = nextRepThreshold(factionRep || 0);
  const unlocks = getRepUnlocks(factionRep || 0);

  return (
    <div className="overlay" data-testid="quest-overlay">
      <div className="overlay-card">
        <button className="close-x" data-testid="quest-close" onClick={onClose}>×</button>
        <h2>任务日志</h2>
        <p className="desc">章节式主线 + 阵营专属任务 · 完成可获得蓝图 / 密钥 / 声望</p>

        {factionId && (
          <div data-testid="rep-bar" style={{
            background: 'rgba(180,108,255,0.06)',
            border: '1px solid rgba(180,108,255,0.4)',
            padding: 12, marginBottom: 16, borderRadius: 2,
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
              <span style={{ color: '#b46cff', fontSize: 11, letterSpacing: '0.25em' }}>阵营声望</span>
              <span style={{ color: '#fff', fontSize: 16, fontWeight: 700 }}>{factionRep || 0} REP</span>
            </div>
            {next ? (
              <div style={{ color: 'var(--text-dim)', fontSize: 10, letterSpacing: '0.1em' }}>
                下一阶段: {next.rep} → 解锁「{next.name}」 · 还差 {next.rep - (factionRep || 0)} 声望
              </div>
            ) : (
              <div style={{ color: '#ffb84d', fontSize: 10, letterSpacing: '0.1em' }}>★ 已达最高声望阶段 ★</div>
            )}
            {unlocks.length > 0 && (
              <div style={{ marginTop: 8, color: '#ffb84d', fontSize: 10 }}>
                已解锁: {unlocks.map(u => u.name).join(' · ')}
              </div>
            )}
          </div>
        )}

        <div style={{ color: '#00f0ff', fontSize: 11, letterSpacing: '0.3em', marginBottom: 8 }}>主 线 章 节</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {all.map((q) => {
            const isDone = completed.includes(q.id);
            const isActive = !isDone && day >= q.days[0];
            const isLocked = !isDone && !isActive;
            return (
              <div key={q.id} data-testid={`quest-${q.id}`} style={{
                background: isDone ? 'rgba(0,240,255,0.08)' : isActive ? 'rgba(180,108,255,0.10)' : 'rgba(0,0,0,0.4)',
                border: `1px solid ${isDone ? '#00f0ff' : isActive ? '#b46cff' : 'rgba(180,108,255,0.18)'}`,
                padding: '14px 16px', borderRadius: 2, opacity: isLocked ? 0.45 : 1,
              }}>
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
                <div style={{ color: '#fff', fontSize: 12, letterSpacing: '0.05em', marginBottom: 4 }}>目标: {q.desc}</div>
                <div style={{ color: '#ff3df0', fontSize: 11, letterSpacing: '0.15em' }}>
                  奖励: {Object.entries(q.reward).map(([k, v]) =>
                    `${v} ${k === 'blueprint' ? '蓝图' : k === 'ancient_key' ? '密钥' : k === 'metal' ? '金属' : k === 'energy' ? '能源' : k === 'score' ? '分' : k}`
                  ).join(' + ')}
                </div>
              </div>
            );
          })}
        </div>

        {factionId && factionQuests.length > 0 && (
          <>
            <div style={{ color: '#ffb84d', fontSize: 11, letterSpacing: '0.3em', marginTop: 22, marginBottom: 8 }}>阵 营 专 属 任 务</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {factionQuests.map((q) => {
                const isDone = completed.includes(q.id);
                return (
                  <div key={q.id} data-testid={`fquest-${q.id}`} style={{
                    background: isDone ? 'rgba(255,184,77,0.10)' : 'rgba(0,0,0,0.4)',
                    border: `1px solid ${isDone ? '#ffb84d' : 'rgba(255,184,77,0.3)'}`,
                    padding: '12px 16px', borderRadius: 2,
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ color: '#ffb84d', fontSize: 13, fontWeight: 700, letterSpacing: '0.1em' }}>{q.name}</span>
                      <span style={{ color: '#b46cff', fontSize: 10 }}>+{q.rep} REP {isDone && '· ✓ 完成'}</span>
                    </div>
                    <div style={{ color: '#fff', fontSize: 11, marginBottom: 4 }}>{q.desc}</div>
                    <div style={{ color: '#ff3df0', fontSize: 10, letterSpacing: '0.15em' }}>
                      奖励: {Object.entries(q.reward).map(([k, v]) =>
                        `${v} ${k === 'blueprint' ? '蓝图' : k === 'ancient_key' ? '密钥' : k === 'metal' ? '金属' : k === 'energy' ? '能源' : k}`
                      ).join(' + ')}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        <button className="btn-neon" style={{ marginTop: 18 }} onClick={onClose} data-testid="quest-close-btn">
          返 回 战 场
        </button>
      </div>
    </div>
  );
}
