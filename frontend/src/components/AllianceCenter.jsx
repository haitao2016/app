import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { getFaction } from '../game/factions';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

export default function AllianceCenter({ playerId, playerName, factionId, allianceId, resources, onJoin, onClose, onContribute }) {
  const [tab, setTab] = useState('list'); // list | mine | create
  const [alliances, setAlliances] = useState([]);
  const [mine, setMine] = useState(null);
  const [name, setName] = useState('');
  const [motto, setMotto] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [contribQty, setContribQty] = useState({ metal: 0, energy: 0, blueprint: 0 });

  const refresh = async () => {
    try {
      const res = await axios.get(`${API}/alliances`);
      setAlliances(res.data || []);
      if (allianceId) {
        try {
          const m = await axios.get(`${API}/alliances/${allianceId}`);
          setMine(m.data);
        } catch { setMine(null); }
      }
    } catch (e) { setErr('载入失败: ' + (e.message || '')); }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, [allianceId]);

  const handleCreate = async () => {
    if (!name.trim()) { setErr('请输入联盟名称'); return; }
    setBusy(true); setErr('');
    try {
      const res = await axios.post(`${API}/alliances`, {
        name: name.trim(), motto: motto.trim(),
        faction: factionId, founder_id: playerId || 'anon-' + Date.now(),
        founder_name: playerName,
      });
      onJoin(res.data.id);
      await refresh();
      setTab('mine');
    } catch (e) { setErr('创建失败: ' + (e.message || '')); }
    setBusy(false);
  };

  const handleJoin = async (aid) => {
    setBusy(true); setErr('');
    try {
      await axios.post(`${API}/alliances/${aid}/join`, {
        player_id: playerId || 'anon-' + Date.now(),
        player_name: playerName,
      });
      onJoin(aid);
      await refresh();
      setTab('mine');
    } catch (e) { setErr('加入失败: ' + (e.response?.data?.detail || e.message)); }
    setBusy(false);
  };

  const handleContribute = async () => {
    if (!allianceId) return;
    const q = { metal: parseInt(contribQty.metal, 10) || 0, energy: parseInt(contribQty.energy, 10) || 0, blueprint: parseInt(contribQty.blueprint, 10) || 0 };
    if (q.metal === 0 && q.energy === 0 && q.blueprint === 0) { setErr('请输入贡献数量'); return; }
    if ((resources.metal || 0) < q.metal || (resources.energy || 0) < q.energy || (resources.blueprint || 0) < q.blueprint) {
      setErr('库存不足'); return;
    }
    setBusy(true); setErr('');
    try {
      await axios.post(`${API}/alliances/${allianceId}/contribute`, {
        player_id: playerId || 'anon-' + Date.now(),
        player_name: playerName,
        ...q,
      });
      onContribute(q);
      setContribQty({ metal: 0, energy: 0, blueprint: 0 });
      await refresh();
    } catch (e) { setErr('贡献失败: ' + (e.message || '')); }
    setBusy(false);
  };

  const tabBtn = (k, label) => (
    <button
      data-testid={`alliance-tab-${k}`}
      onClick={() => setTab(k)}
      className="btn-neon"
      style={{
        flex: 1, margin: 0, padding: '8px 12px', fontSize: 11,
        borderColor: tab === k ? '#00f0ff' : 'rgba(0,240,255,0.25)',
        color: tab === k ? '#fff' : 'var(--text-dim)',
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="overlay" data-testid="alliance-center-overlay">
      <div className="overlay-card">
        <button className="close-x" data-testid="alliance-close" onClick={onClose}>×</button>
        <h2 style={{ color: '#00f0ff' }}>同 盟 协 作</h2>
        <p className="desc">数据中继站共享 · 资源贡献排行 · 联盟级排行榜</p>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          {tabBtn('list', '联盟列表')}
          {tabBtn('mine', allianceId ? '我的联盟' : '我的联盟 (未加入)')}
          {tabBtn('create', '创建联盟')}
        </div>

        {err && <div style={{ color: '#ff3a5c', fontSize: 11, marginBottom: 10 }}>{err}</div>}

        {tab === 'list' && (
          <div style={{ display: 'grid', gap: 10 }}>
            {alliances.length === 0 && <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>暂无联盟 — 成为第一个创建者</div>}
            {alliances.map((a) => {
              const isMine = a.id === allianceId;
              const f = a.faction ? getFaction(a.faction) : null;
              return (
                <div key={a.id} data-testid={`alliance-row-${a.id}`} style={{
                  background: 'rgba(0,0,0,0.4)',
                  border: `1px solid ${isMine ? '#00f0ff' : 'rgba(0,240,255,0.2)'}`,
                  padding: 14, borderRadius: 2,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <div>
                    <div style={{ color: '#fff', fontSize: 14, fontWeight: 700 }}>
                      {a.name} {f && <span style={{ color: f.color, fontSize: 10, marginLeft: 8 }}>◆ {f.name.split(' ')[0]}</span>}
                    </div>
                    <div style={{ color: 'var(--text-dim)', fontSize: 10, marginTop: 4, fontStyle: 'italic' }}>
                      «{a.motto || '—'}»
                    </div>
                    <div style={{ color: '#00f0ff', fontSize: 10, marginTop: 4, letterSpacing: '0.15em' }}>
                      {(a.members || []).length} 成员 · 总贡献 {(a.total_contribution || 0).toLocaleString()}
                    </div>
                  </div>
                  {isMine ? (
                    <span style={{ color: '#00f0ff', fontSize: 12 }}>已加入</span>
                  ) : (
                    <button data-testid={`alliance-join-${a.id}`} className="btn-neon" disabled={busy} style={{ width: 80, padding: '8px 10px', margin: 0, fontSize: 10 }} onClick={() => handleJoin(a.id)}>
                      加 入
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'mine' && (
          allianceId && mine ? (
            <div data-testid="alliance-mine">
              <div style={{ background: 'rgba(0,240,255,0.06)', border: '1px solid #00f0ff', padding: 14, borderRadius: 2, marginBottom: 14 }}>
                <div style={{ color: '#fff', fontSize: 16, fontWeight: 700 }}>{mine.name}</div>
                <div style={{ color: 'var(--text-dim)', fontSize: 11, fontStyle: 'italic' }}>«{mine.motto}»</div>
                <div style={{ color: '#00f0ff', fontSize: 11, marginTop: 6, letterSpacing: '0.15em' }}>
                  总贡献 {(mine.total_contribution || 0).toLocaleString()} · {mine.members.length} 成员
                </div>
              </div>

              <div style={{ marginBottom: 14 }}>
                <div style={{ color: '#b46cff', fontSize: 11, letterSpacing: '0.25em', marginBottom: 8 }}>成员贡献排行</div>
                {mine.members.map((m, i) => (
                  <div key={m.id} style={{
                    display: 'flex', justifyContent: 'space-between',
                    padding: '6px 12px', background: 'rgba(0,0,0,0.3)',
                    borderLeft: `2px solid ${i === 0 ? '#ffb84d' : i === 1 ? '#cccccc' : i === 2 ? '#cd7f32' : 'transparent'}`,
                    marginBottom: 4, fontSize: 11,
                  }}>
                    <span style={{ color: '#fff' }}>#{i + 1} {m.name}</span>
                    <span style={{ color: '#00f0ff' }}>{(m.contribution || 0).toLocaleString()} 贡献</span>
                  </div>
                ))}
              </div>

              <div style={{ background: 'rgba(0,0,0,0.4)', padding: 12, borderRadius: 2, border: '1px solid rgba(255,184,77,0.3)' }}>
                <div style={{ color: '#ffb84d', fontSize: 12, marginBottom: 8, letterSpacing: '0.2em' }}>贡献资源(贡献 = 金属×1 + 能源×2 + 蓝图×10)</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr) auto', gap: 8 }}>
                  {['metal', 'energy', 'blueprint'].map((k) => (
                    <div key={k}>
                      <div style={{ color: 'var(--text-dim)', fontSize: 10 }}>
                        {k === 'metal' ? '金属' : k === 'energy' ? '能源' : '蓝图'} (有 {resources[k] || 0})
                      </div>
                      <input
                        data-testid={`contrib-${k}`}
                        type="number" min="0" max={resources[k] || 0}
                        value={contribQty[k]}
                        onChange={(e) => setContribQty({ ...contribQty, [k]: e.target.value })}
                        style={{ width: '100%', background: 'rgba(0,0,0,0.6)', border: '1px solid rgba(0,240,255,0.3)', color: '#fff', padding: '6px 8px', fontSize: 12, fontFamily: 'inherit' }}
                      />
                    </div>
                  ))}
                  <button data-testid="contrib-submit" className="btn-neon amber" disabled={busy} onClick={handleContribute} style={{ width: 80, margin: 0, padding: '8px 10px', fontSize: 10, alignSelf: 'end' }}>
                    贡 献
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div style={{ color: 'var(--text-dim)', fontSize: 12 }}>您还未加入任何联盟,请到联盟列表加入或创建一个</div>
          )
        )}

        {tab === 'create' && (
          <div style={{ display: 'grid', gap: 10 }}>
            <label className="label-dim">联盟名称</label>
            <input data-testid="alliance-name" className="input-neon" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="星海联盟…" />
            <label className="label-dim">联盟格言(可选)</label>
            <input data-testid="alliance-motto" className="input-neon" value={motto} onChange={(e) => setMotto(e.target.value)} maxLength={36} placeholder="星海无垠 · 同盟无界" />
            <button data-testid="alliance-create-btn" className="btn-neon" disabled={busy} onClick={handleCreate}>
              创 建 联 盟
            </button>
          </div>
        )}

        <button className="btn-neon purple" style={{ marginTop: 18 }} onClick={onClose}>返 回 战 场</button>
      </div>
    </div>
  );
}
