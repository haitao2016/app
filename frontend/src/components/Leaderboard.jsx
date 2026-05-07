import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { getFaction } from '../game/factions';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Leaderboard({ onBack, onChallenge }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    axios.get(`${API}/leaderboard`)
      .then(r => setRows(r.data || []))
      .catch(e => setErr('数据中枢连接失败: ' + (e.message || '')));
  }, []);

  const top3 = (rows || []).slice(0, 3);
  const rest = (rows || []).slice(3);

  return (
    <div className="overlay" data-testid="leaderboard-overlay">
      <div className="overlay-card" style={{ maxWidth: 900 }}>
        <button className="close-x" onClick={onBack} data-testid="lb-close">×</button>
        <h2>英 雄 名 录</h2>
        <p className="desc">星穹方舟 · 全赛季成就索引 · 战神墙</p>

        {err && <div style={{ color: '#ff3a5c', fontSize: 12 }}>{err}</div>}
        {rows === null && !err && <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>载入中…</div>}
        {rows && rows.length === 0 && (
          <div style={{ color: 'var(--text-dim)', fontSize: 12, padding: '20px 0' }}>暂无记录 — 成为首位征途者</div>
        )}

        {/* 战神墙 - Top 3 */}
        {top3.length > 0 && (
          <div data-testid="hall-of-fame" style={{ marginBottom: 22 }}>
            <div style={{ color: '#ffb84d', fontSize: 11, letterSpacing: '0.4em', marginBottom: 12 }}>★ 战 神 墙 · HALL OF FAME ★</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              {top3.map((r, i) => {
                const colors = ['#ffd95c', '#cccccc', '#cd7f32'];
                const labels = ['冠军 · GOLD', '亚军 · SILVER', '季军 · BRONZE'];
                const f = r.faction ? getFaction(r.faction) : null;
                return (
                  <div
                    key={i}
                    data-testid={`hof-${i}`}
                    style={{
                      background: `linear-gradient(135deg, ${colors[i]}18, transparent)`,
                      border: `2px solid ${colors[i]}`,
                      padding: 16,
                      borderRadius: 2,
                      position: 'relative',
                      boxShadow: `0 0 24px ${colors[i]}30`,
                    }}
                  >
                    <div style={{ color: colors[i], fontSize: 10, letterSpacing: '0.3em', marginBottom: 8 }}>
                      {labels[i]}
                    </div>
                    <div style={{ color: '#fff', fontSize: 18, fontWeight: 700, marginBottom: 4 }}>{r.name}</div>
                    {f && (
                      <div style={{ color: f.color, fontSize: 10, letterSpacing: '0.15em', marginBottom: 8 }}>
                        ◆ {f.name.split(' ')[0]}
                      </div>
                    )}
                    <div style={{ color: '#00f0ff', fontSize: 22, fontWeight: 700, fontFamily: 'JetBrains Mono, monospace', marginBottom: 6 }}>
                      {(r.score || 0).toLocaleString()}
                    </div>
                    <div style={{ color: 'var(--text-dim)', fontSize: 10, letterSpacing: '0.15em', marginBottom: 12 }}>
                      第 {r.day} / 30 日 · LV.{r.ai_core_level} · {r.season_completed ? '✓ 归航' : '征途中'}
                    </div>
                    <button
                      data-testid={`challenge-${i}`}
                      onClick={() => onChallenge && onChallenge({ name: r.name, score: r.score, level: r.ai_core_level || 1, day: r.day })}
                      className="btn-neon"
                      style={{
                        margin: 0, padding: '8px 12px',
                        borderColor: '#ff3a5c', color: '#ff3a5c',
                        fontSize: 10, letterSpacing: '0.25em', width: '100%',
                      }}
                    >
                      ⚔ 挑 战 此 神
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Rest of leaderboard */}
        {rest.length > 0 && (
          <table className="lb-table" data-testid="lb-table">
            <thead>
              <tr>
                <th>排名</th>
                <th>指挥官</th>
                <th>分数</th>
                <th>第几日</th>
                <th>核心</th>
                <th>归航</th>
                <th>挑战</th>
              </tr>
            </thead>
            <tbody>
              {rest.map((r, i) => (
                <tr key={i} data-testid={`lb-row-${i}`}>
                  <td><span className="rk">#{i + 4}</span></td>
                  <td style={{ color: '#fff' }}>{r.name}</td>
                  <td style={{ color: '#00f0ff' }}>{(r.score || 0).toLocaleString()}</td>
                  <td>{r.day} / 30</td>
                  <td>LV.{r.ai_core_level}</td>
                  <td>{r.season_completed ? <span className="check">✓</span> : '—'}</td>
                  <td>
                    <button
                      data-testid={`challenge-row-${i}`}
                      onClick={() => onChallenge && onChallenge({ name: r.name, score: r.score, level: r.ai_core_level || 1, day: r.day })}
                      style={{
                        background: 'transparent',
                        border: '1px solid rgba(255,58,92,0.4)',
                        color: '#ff3a5c',
                        padding: '3px 10px',
                        cursor: 'pointer',
                        fontSize: 10,
                        fontFamily: 'inherit',
                        letterSpacing: '0.15em',
                      }}
                    >⚔</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <button className="btn-neon" style={{ marginTop: 20 }} onClick={onBack} data-testid="lb-back">
          返 回 主 菜 单
        </button>
      </div>
    </div>
  );
}
