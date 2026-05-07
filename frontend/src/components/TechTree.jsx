import React from 'react';
import { TECH_TREE, canAfford, requirementsMet } from '../game/tech';

export default function TechTree({ owned, resources, onClose, onUnlock }) {
  const cats = ['核心', '武器', '护盾', '引擎', '权限'];
  return (
    <div className="overlay" data-testid="tech-overlay">
      <div className="overlay-card">
        <button className="close-x" data-testid="tech-close" onClick={onClose}>×</button>
        <h2>科技解析</h2>
        <p className="desc">使用蓝图数据块与远古算法密钥升级 AI 核心模组</p>

        {cats.map((cat) => (
          <div key={cat} style={{ marginBottom: 22 }}>
            <div style={{ color: '#00f0ff', fontSize: 11, letterSpacing: '0.3em', marginBottom: 8 }}>{cat}</div>
            <div className="tech-grid">
              {TECH_TREE.filter(t => t.cat === cat).map(t => {
                const isOwned = owned.includes(t.id);
                const reqOk = requirementsMet(t, owned);
                const afford = canAfford(t.cost, resources);
                const locked = !reqOk || (!afford && !isOwned);
                const className = `tech-item ${isOwned ? 'owned' : ''} ${locked && !isOwned ? 'locked' : ''}`;
                const costText = Object.entries(t.cost)
                  .map(([k, v]) => `${v} ${k === 'blueprint' ? '蓝图' : k === 'ancient_key' ? '密钥' : k}`)
                  .join(' · ') || '免费';
                return (
                  <div
                    key={t.id}
                    data-testid={`tech-${t.id}`}
                    className={className}
                    onClick={() => { if (!isOwned && !locked) onUnlock(t.id); }}
                  >
                    <div className="name">{t.name}</div>
                    <div className="effect">{t.effect}</div>
                    <div className="cost">
                      {isOwned ? '✓ 已激活' : (reqOk ? `消耗: ${costText}` : `需要: ${t.requires.join(', ')}`)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          <button className="btn-neon" data-testid="tech-resume" onClick={onClose}>返 回 战 场</button>
        </div>
      </div>
    </div>
  );
}
