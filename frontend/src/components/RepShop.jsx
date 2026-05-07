import React from 'react';
import { getShopForFaction } from '../game/shop';
import { getFaction } from '../game/factions';

export default function RepShop({ factionId, factionRep, ownedItems, onBuy, onClose }) {
  const items = getShopForFaction(factionId);
  const faction = getFaction(factionId);

  return (
    <div className="overlay" data-testid="shop-overlay">
      <div className="overlay-card">
        <button className="close-x" data-testid="shop-close" onClick={onClose}>×</button>
        <h2 style={{ color: '#ffb84d' }}>声 望 商 店</h2>
        <p className="desc">使用阵营声望兑换永久专属解锁</p>

        {!faction && (
          <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>请先选择阵营</div>
        )}

        {faction && (
          <div data-testid="shop-rep-bar" style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            background: `${faction.color}10`,
            border: `1px solid ${faction.color}66`,
            padding: 12, marginBottom: 16, borderRadius: 2,
          }}>
            <span style={{ color: faction.color, fontSize: 14, fontWeight: 700 }}>◆ {faction.name}</span>
            <span style={{ color: '#fff', fontSize: 16, fontWeight: 700 }}>{factionRep || 0} REP</span>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
          {items.map((it) => {
            const isOwned = (ownedItems || []).includes(it.id);
            const repOk = (factionRep || 0) >= it.minRep;
            const canAfford = (factionRep || 0) >= it.cost;
            const locked = !repOk;
            const purchasable = !isOwned && repOk && canAfford;
            return (
              <div
                key={it.id}
                data-testid={`shop-item-${it.id}`}
                onClick={() => purchasable && onBuy(it)}
                style={{
                  background: isOwned ? 'rgba(255,184,77,0.08)' : 'rgba(0,0,0,0.4)',
                  border: `1px solid ${isOwned ? '#ffb84d' : locked ? 'rgba(255,184,77,0.18)' : 'rgba(255,184,77,0.4)'}`,
                  padding: 14, borderRadius: 2,
                  cursor: purchasable ? 'pointer' : 'not-allowed',
                  opacity: locked ? 0.5 : 1,
                  transition: 'all 0.18s',
                }}
              >
                <div style={{ color: '#fff', fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{it.name}</div>
                <div style={{ color: 'var(--text-dim)', fontSize: 11, lineHeight: 1.5, marginBottom: 8, fontFamily: 'JetBrains Mono, monospace' }}>
                  {it.desc}
                </div>
                <div style={{ color: '#ffb84d', fontSize: 10, letterSpacing: '0.2em' }}>
                  {isOwned ? '✓ 已拥有' : repOk ? `消耗 ${it.cost} REP` : `需要 ${it.minRep} REP 才能购买`}
                </div>
              </div>
            );
          })}
        </div>

        <button className="btn-neon" style={{ marginTop: 18 }} onClick={onClose}>返 回 战 场</button>
      </div>
    </div>
  );
}
