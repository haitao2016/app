import React, { useState } from 'react';
import { FACTIONS } from '../game/factions';

export default function AllianceModal({ onChoose }) {
  const [hover, setHover] = useState(null);
  return (
    <div className="overlay" data-testid="alliance-overlay">
      <div className="overlay-card">
        <h2>选择阵营</h2>
        <p className="desc">三大势力等待你的归属 · 此选择将持续整个赛季</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          {FACTIONS.map((f) => (
            <div
              key={f.id}
              data-testid={`faction-${f.id}`}
              onMouseEnter={() => setHover(f.id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => onChoose(f.id)}
              style={{
                background: hover === f.id ? 'rgba(180,108,255,0.12)' : 'rgba(0,0,0,0.4)',
                border: `1px solid ${hover === f.id ? f.color : 'rgba(0,240,255,0.25)'}`,
                padding: 18,
                borderRadius: 2,
                cursor: 'pointer',
                transition: 'all 0.18s',
                transform: hover === f.id ? 'translateY(-3px)' : 'none',
                boxShadow: hover === f.id ? `0 0 28px ${f.color}40` : 'none',
              }}
            >
              <div style={{ color: f.color, fontSize: 16, fontWeight: 700, letterSpacing: '0.15em', marginBottom: 6 }}>
                {f.name}
              </div>
              <div style={{ color: 'var(--text-dim)', fontSize: 11, fontStyle: 'italic', marginBottom: 12, fontFamily: 'JetBrains Mono, monospace' }}>
                «{f.motto}»
              </div>
              <div style={{ color: '#fff', fontSize: 12, letterSpacing: '0.06em', lineHeight: 1.6, fontFamily: 'JetBrains Mono, monospace' }}>
                {f.desc}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
