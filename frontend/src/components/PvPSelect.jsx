import React, { useEffect, useState } from 'react';
import axios from 'axios';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function PvPSelect({ onStart, onBack }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    axios.get(`${API}/leaderboard`)
      .then(r => setRows(r.data || []))
      .catch(e => setErr('数据中枢连接失败: ' + (e.message || '')));
  }, []);

  return (
    <div className="overlay" data-testid="pvp-select-overlay">
      <div className="overlay-card">
        <button className="close-x" data-testid="pvp-close" onClick={onBack}>×</button>
        <h2 style={{ color: '#ff3a5c' }}>异 步 突 袭</h2>
        <p className="desc">从英雄名录中选择对手 · 突袭其精英舰队 · 限时 5 分钟</p>

        {err && <div style={{ color: '#ff3a5c', fontSize: 12 }}>{err}</div>}
        {rows === null && !err && <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>载入中…</div>}

        {rows && rows.length === 0 && (
          <div data-testid="pvp-empty" style={{ color: 'var(--text-dim)', fontSize: 12, padding: '20px 0' }}>
            暂无可挑战对手 — 等待其他指挥官上传战绩
          </div>
        )}

        {rows && rows.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {rows.slice(0, 12).map((r, i) => (
              <div
                key={i}
                data-testid={`pvp-target-${i}`}
                onClick={() => onStart({ name: r.name, score: r.score, level: r.ai_core_level || 1, day: r.day })}
                style={{
                  background: 'rgba(0,0,0,0.4)',
                  border: '1px solid rgba(255,58,92,0.4)',
                  padding: 14,
                  borderRadius: 2,
                  cursor: 'pointer',
                  transition: 'all 0.18s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.boxShadow = '0 0 16px rgba(255,58,92,0.4)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'none';
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ color: '#ff3a5c', fontSize: 11, letterSpacing: '0.2em' }}>#{i + 1}</span>
                  <span style={{ color: 'var(--text-dim)', fontSize: 10 }}>LV.{r.ai_core_level || 1}</span>
                </div>
                <div style={{ color: '#fff', fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{r.name}</div>
                <div style={{ color: '#00f0ff', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}>
                  {(r.score || 0).toLocaleString()} 分 · 第 {r.day} 日
                </div>
                <div style={{ marginTop: 8, color: '#ff3df0', fontSize: 10, letterSpacing: '0.2em' }}>
                  ▶ 突 袭
                </div>
              </div>
            ))}
          </div>
        )}

        <button className="btn-neon" style={{ marginTop: 18 }} onClick={onBack} data-testid="pvp-back">
          返 回 主 菜 单
        </button>
      </div>
    </div>
  );
}
