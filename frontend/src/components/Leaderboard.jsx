import React, { useEffect, useState } from 'react';
import axios from 'axios';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function Leaderboard({ onBack }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    axios.get(`${API}/leaderboard`)
      .then(r => setRows(r.data || []))
      .catch(e => setErr('数据中枢连接失败: ' + (e.message || '')));
  }, []);

  return (
    <div className="overlay" data-testid="leaderboard-overlay">
      <div className="overlay-card">
        <button className="close-x" onClick={onBack} data-testid="lb-close">×</button>
        <h2>英 雄 名 录</h2>
        <p className="desc">星穹方舟 · 全赛季成就索引</p>

        {err && <div style={{ color: '#ff3a5c', fontSize: 12 }}>{err}</div>}
        {rows === null && !err && <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>载入中…</div>}
        {rows && rows.length === 0 && (
          <div style={{ color: 'var(--text-dim)', fontSize: 12, padding: '20px 0' }}>暂无记录 — 成为首位征途者</div>
        )}
        {rows && rows.length > 0 && (
          <table className="lb-table" data-testid="lb-table">
            <thead>
              <tr>
                <th>排名</th>
                <th>指挥官</th>
                <th>分数</th>
                <th>第几日</th>
                <th>核心</th>
                <th>归航</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} data-testid={`lb-row-${i}`}>
                  <td><span className="rk">#{i + 1}</span></td>
                  <td style={{ color: '#fff' }}>{r.name}</td>
                  <td style={{ color: '#00f0ff' }}>{(r.score || 0).toLocaleString()}</td>
                  <td>{r.day} / 30</td>
                  <td>LV.{r.ai_core_level}</td>
                  <td>{r.season_completed ? <span className="check">✓</span> : '—'}</td>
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
