import React, { useState, useRef, useEffect } from 'react';
import { getFaction } from '../game/factions';

const buildWsUrl = () => {
  const base = process.env.REACT_APP_BACKEND_URL;
  // Convert http(s):// → ws(s)://
  const wsBase = base.replace(/^http/, 'ws');
  return `${wsBase}/api/ws/pvp`;
};

export default function OnlinePvPLobby({ playerName, factionId, onMatchStart, onBack }) {
  const [mode, setMode] = useState(null); // null | 'create' | 'join'
  const [code, setCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [status, setStatus] = useState(''); // 'connecting' | 'waiting' | 'matched' | 'error'
  const [err, setErr] = useState('');
  const wsRef = useRef(null);

  const cleanup = () => {
    if (wsRef.current) {
      try { wsRef.current.close(); } catch { /* */ }
      wsRef.current = null;
    }
  };

  useEffect(() => () => cleanup(), []);

  const openWs = () => {
    setStatus('connecting');
    setErr('');
    const ws = new WebSocket(buildWsUrl());
    wsRef.current = ws;
    return new Promise((resolve, reject) => {
      const to = setTimeout(() => { reject(new Error('连接超时')); ws.close(); }, 8000);
      ws.onopen = () => { clearTimeout(to); resolve(ws); };
      ws.onerror = (e) => { clearTimeout(to); reject(e); };
    });
  };

  const handleCreate = async () => {
    setMode('create');
    try {
      const ws = await openWs();
      ws.send(JSON.stringify({ type: 'create', name: playerName, faction: factionId }));
      ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.type === 'created') { setCode(m.code); setStatus('waiting'); }
        if (m.type === 'matched') {
          // hand over the WS to game
          onMatchStart({ ws, role: m.role, peer: m.peer });
        }
        if (m.type === 'error') { setErr(m.message); setStatus('error'); }
      };
      ws.onclose = () => { if (status !== 'matched') setStatus('error'); };
    } catch (e) {
      setErr('WebSocket 连接失败 — 请确认服务可达');
      setStatus('error');
    }
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) { setErr('请输入房间码'); return; }
    setMode('join');
    try {
      const ws = await openWs();
      ws.send(JSON.stringify({ type: 'join', code: joinCode.trim().toUpperCase(), name: playerName, faction: factionId }));
      ws.onmessage = (ev) => {
        const m = JSON.parse(ev.data);
        if (m.type === 'matched') {
          onMatchStart({ ws, role: m.role, peer: m.peer });
        }
        if (m.type === 'error') { setErr(m.message); setStatus('error'); }
      };
      ws.onclose = () => { if (status !== 'matched') setStatus('error'); };
    } catch (e) {
      setErr('WebSocket 连接失败');
      setStatus('error');
    }
  };

  const faction = getFaction(factionId);

  return (
    <div className="overlay" data-testid="online-pvp-overlay">
      <div className="overlay-card">
        <button className="close-x" data-testid="online-pvp-close" onClick={() => { cleanup(); onBack(); }}>×</button>
        <h2 style={{ color: '#00f0ff' }}>实 时 1v1 对 战</h2>
        <p className="desc">WebSocket 实时同步 · 创建房间或输入对手房间码 · 3 分钟限时</p>

        <div style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(0,240,255,0.25)', padding: 12, borderRadius: 2, marginBottom: 16, fontSize: 12 }}>
          <div style={{ color: 'var(--text-dim)', letterSpacing: '0.15em' }}>
            指挥官: <span style={{ color: '#fff' }}>{playerName}</span>
            {faction && <span style={{ marginLeft: 12, color: faction.color }}>◆ {faction.name.split(' ')[0]}</span>}
          </div>
        </div>

        {!mode && (
          <div style={{ display: 'grid', gap: 10 }}>
            <button className="btn-neon" data-testid="online-create-btn" onClick={handleCreate}>
              创 建 房 间(等候对手)
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                data-testid="online-code-input"
                placeholder="输入房间码 (4 位)"
                className="input-neon"
                value={joinCode}
                maxLength={4}
                onChange={(e) => { setJoinCode(e.target.value.toUpperCase()); setErr(''); }}
                style={{ flex: 1, textTransform: 'uppercase', letterSpacing: '0.4em', textAlign: 'center', fontSize: 18 }}
                onKeyDown={(e) => { if (e.key === 'Enter') handleJoin(); }}
              />
              <button className="btn-neon purple" data-testid="online-join-btn" style={{ width: 100, margin: 0 }} onClick={handleJoin}>
                加 入
              </button>
            </div>
          </div>
        )}

        {mode === 'create' && (
          <div data-testid="online-room-info" style={{ textAlign: 'center', padding: 20 }}>
            {status === 'connecting' && <div style={{ color: 'var(--text-dim)' }}>建立连接中…</div>}
            {status === 'waiting' && (
              <>
                <div style={{ color: 'var(--text-dim)', fontSize: 11, letterSpacing: '0.3em', marginBottom: 8 }}>房间码 ROOM CODE</div>
                <div data-testid="online-room-code" style={{
                  fontSize: 64, fontWeight: 900, letterSpacing: '0.4em',
                  color: '#00f0ff', textShadow: '0 0 20px #00f0ff',
                  fontFamily: 'JetBrains Mono, monospace', marginBottom: 20,
                }}>
                  {code}
                </div>
                <div style={{ color: 'var(--text-dim)', fontSize: 11, letterSpacing: '0.2em' }}>
                  ⌛ 等待对手加入…
                </div>
              </>
            )}
            {status === 'error' && <div style={{ color: '#ff3a5c' }}>{err}</div>}
          </div>
        )}

        {mode === 'join' && (
          <div data-testid="online-join-info" style={{ textAlign: 'center', padding: 20 }}>
            {status === 'connecting' && <div style={{ color: 'var(--text-dim)' }}>连接中…</div>}
            {status === 'error' && <div style={{ color: '#ff3a5c' }}>{err || '加入失败'}</div>}
          </div>
        )}

        {err && status !== 'error' && (
          <div style={{ color: '#ff3a5c', fontSize: 11, marginTop: 10 }}>{err}</div>
        )}

        <button className="btn-neon" style={{ marginTop: 18 }} onClick={() => { cleanup(); onBack(); }}>
          返 回 主 菜 单
        </button>
      </div>
    </div>
  );
}
