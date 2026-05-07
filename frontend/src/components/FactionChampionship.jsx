import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { FACTIONS, getFaction } from '../game/factions';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function FactionChampionship({ onBack }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    axios.get(`${API}/factions/standings`)
      .then(r => setRows(r.data || []))
      .catch(e => setErr('数据中枢连接失败: ' + (e.message || '')));
  }, []);

  // Build full list with all factions (zero-fill missing)
  const standings = FACTIONS.map(f => {
    const found = (rows || []).find(r => r.faction === f.id);
    return {
      faction: f,
      total_score: found?.total_score || 0,
      max_score: found?.max_score || 0,
      member_count: found?.member_count || 0,
      completed_count: found?.completed_count || 0,
      kills: found?.kills || 0,
    };
  }).sort((a, b) => b.total_score - a.total_score);

  const ruler = standings[0];
  const maxTotal = Math.max(1, ...standings.map(s => s.total_score));

  return (
    <div className="overlay" data-testid="championship-overlay">
      <div className="overlay-card" style={{ maxWidth: 800 }}>
        <button className="close-x" data-testid="championship-close" onClick={onBack}>×</button>
        <h2 style={{ color: '#ff3df0' }}>阵 营 赛 季 争 霸 赛</h2>
        <p className="desc">星穹方舟跨阵营总分排行 · 决出本赛季"统治阵营"</p>

        {err && <div style={{ color: '#ff3a5c', fontSize: 12 }}>{err}</div>}
        {rows === null && !err && <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>载入中…</div>}

        {ruler && ruler.total_score > 0 && (
          <div data-testid="ruling-faction" style={{
            background: `linear-gradient(135deg, ${ruler.faction.color}25, transparent)`,
            border: `2px solid ${ruler.faction.color}`,
            padding: 18, marginBottom: 22,
            boxShadow: `0 0 32px ${ruler.faction.color}40`,
            position: 'relative', borderRadius: 2,
          }}>
            <div style={{ color: ruler.faction.color, fontSize: 11, letterSpacing: '0.4em', marginBottom: 6 }}>
              ★ 本 赛 季 统 治 阵 营 ★
            </div>
            <div style={{ color: '#fff', fontSize: 28, fontWeight: 900, letterSpacing: '0.1em' }}>
              {ruler.faction.name}
            </div>
            <div style={{ color: 'var(--text-dim)', fontSize: 11, fontStyle: 'italic', marginTop: 6 }}>
              «{ruler.faction.motto}»
            </div>
            <div style={{ color: '#ffb84d', fontSize: 11, letterSpacing: '0.2em', marginTop: 10 }}>
              下赛季加入此阵营 · 起始资源 +5% · 专属荣誉徽章
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gap: 14 }}>
          {standings.map((s, i) => {
            const f = s.faction;
            const pct = (s.total_score / maxTotal) * 100;
            return (
              <div
                key={f.id}
                data-testid={`championship-row-${f.id}`}
                style={{
                  background: `linear-gradient(90deg, ${f.color}10, transparent)`,
                  border: `1px solid ${f.color}40`,
                  padding: 14, borderRadius: 2, position: 'relative', overflow: 'hidden',
                }}
              >
                {/* progress bar bg */}
                <div style={{
                  position: 'absolute', left: 0, top: 0, bottom: 0,
                  width: `${pct}%`, background: `${f.color}10`,
                  zIndex: 0,
                }} />
                <div style={{ position: 'relative', zIndex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ color: f.color, fontSize: 16, fontWeight: 700, letterSpacing: '0.1em' }}>
                      #{i + 1} ◆ {f.name}
                    </span>
                    <span style={{ color: '#fff', fontSize: 18, fontWeight: 700, fontFamily: 'JetBrains Mono, monospace' }}>
                      {s.total_score.toLocaleString()}
                    </span>
                  </div>
                  <div style={{ color: 'var(--text-dim)', fontSize: 10, letterSpacing: '0.15em', display: 'flex', gap: 18, fontFamily: 'JetBrains Mono, monospace' }}>
                    <span>👥 {s.member_count} 玩家</span>
                    <span>🏆 单局最高 {s.max_score.toLocaleString()}</span>
                    <span>✓ {s.completed_count} 归航</span>
                    <span>⚔ {s.kills} PvP 击破</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {standings.every(s => s.total_score === 0) && (
          <div data-testid="empty-standings" style={{ color: 'var(--text-dim)', fontSize: 12, padding: '20px 0', textAlign: 'center' }}>
            本赛季尚无阵营战绩 — 你将成为奠基者
          </div>
        )}

        <button className="btn-neon" style={{ marginTop: 22 }} onClick={onBack} data-testid="championship-back">
          返 回 主 菜 单
        </button>
      </div>
    </div>
  );
}
