import React, { useMemo, useState } from 'react';
import { getMarketPrices } from '../game/factions';

export default function TradeCenter({ day, faction, resources, onTrade, onClose }) {
  const prices = useMemo(() => getMarketPrices(day, faction), [day, faction]);
  const [qty, setQty] = useState({ metal: 1, energy: 1, blueprint: 1 });

  const trade = (resource, action) => {
    const q = parseInt(qty[resource], 10) || 1;
    const p = prices[resource];
    if (action === 'buy') {
      const cost = p.buy * q;
      if (resources.energy < cost) return alert('能源不足');
      onTrade({ buy: { resource, qty: q, costEnergy: cost } });
    } else {
      if ((resources[resource] || 0) < q) return alert('库存不足');
      const gain = p.sell * q;
      onTrade({ sell: { resource, qty: q, gainEnergy: gain } });
    }
  };

  const labels = { metal: '金属矿', energy: '能源矿', blueprint: '蓝图数据块' };

  return (
    <div className="overlay" data-testid="trade-overlay">
      <div className="overlay-card">
        <button className="close-x" data-testid="trade-close" onClick={onClose}>×</button>
        <h2 style={{ color: '#ffb84d' }}>星穹方舟 · 交易中心</h2>
        <p className="desc">第 {day} 日报价 · 价格随日波动 · 能源作为通用货币</p>

        <div style={{ display: 'grid', gap: 10 }}>
          {['metal', 'energy', 'blueprint'].map((r) => (
            <div
              key={r}
              data-testid={`trade-row-${r}`}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto auto auto',
                gap: 10,
                alignItems: 'center',
                background: 'rgba(0,0,0,0.4)',
                border: '1px solid rgba(255,184,77,0.25)',
                padding: 12,
                borderRadius: 2,
              }}
            >
              <div>
                <div style={{ color: '#fff', fontSize: 13, fontWeight: 700 }}>{labels[r]}</div>
                <div style={{ color: 'var(--text-dim)', fontSize: 10, marginTop: 2, letterSpacing: '0.1em', fontFamily: 'JetBrains Mono, monospace' }}>
                  库存 {resources[r] || 0} · 买 ⚡{prices[r].buy}/单 · 卖 ⚡{prices[r].sell}/单
                </div>
              </div>
              <input
                data-testid={`trade-qty-${r}`}
                type="number"
                min="1"
                max="999"
                value={qty[r]}
                onChange={(e) => setQty({ ...qty, [r]: e.target.value })}
                style={{
                  width: 60,
                  background: 'rgba(0,0,0,0.6)',
                  border: '1px solid rgba(0,240,255,0.3)',
                  color: '#fff',
                  padding: '6px 8px',
                  fontFamily: 'inherit',
                  fontSize: 12,
                  outline: 'none',
                }}
              />
              {r !== 'energy' && (
                <button
                  data-testid={`trade-buy-${r}`}
                  className="btn-neon"
                  style={{ width: 80, padding: '8px 10px', margin: 0, fontSize: 10 }}
                  onClick={() => trade(r, 'buy')}
                >
                  买入
                </button>
              )}
              {r === 'energy' && <span />}
              <button
                data-testid={`trade-sell-${r}`}
                className="btn-neon amber"
                style={{ width: 80, padding: '8px 10px', margin: 0, fontSize: 10 }}
                onClick={() => trade(r, 'sell')}
              >
                卖出
              </button>
            </div>
          ))}
        </div>

        <button className="btn-neon" style={{ marginTop: 16 }} onClick={onClose}>返 回 战 场</button>
      </div>
    </div>
  );
}
