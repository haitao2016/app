import React, { useEffect, useRef } from 'react';
import { getFaction } from '../game/factions';

export default function ShareCard({ result, factionId }) {
  const canvasRef = useRef(null);
  const downloadRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = 1200, H = 675;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background gradient
    const bg = ctx.createRadialGradient(W * 0.3, H * 0.3, 100, W / 2, H / 2, W);
    bg.addColorStop(0, '#1a0e3a');
    bg.addColorStop(1, '#04020a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Stars
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = i % 7 === 0 ? '#b46cff' : i % 4 === 0 ? '#00f0ff' : '#ffffff';
      ctx.globalAlpha = Math.random() * 0.8 + 0.2;
      const x = Math.random() * W;
      const y = Math.random() * H;
      const r = Math.random() * 2 + 0.5;
      ctx.fillRect(x, y, r, r);
    }
    ctx.globalAlpha = 1;

    // Title
    ctx.font = 'bold 88px Orbitron, sans-serif';
    const grad = ctx.createLinearGradient(0, 80, W, 180);
    grad.addColorStop(0, '#00f0ff');
    grad.addColorStop(0.5, '#b46cff');
    grad.addColorStop(1, '#ff3df0');
    ctx.fillStyle = grad;
    ctx.shadowColor = '#b46cff';
    ctx.shadowBlur = 20;
    ctx.fillText('星海征途', 80, 150);
    ctx.shadowBlur = 0;

    ctx.font = '24px Orbitron, sans-serif';
    ctx.fillStyle = '#00f0ff';
    ctx.fillText('STAR · SEA · EXPEDITION', 80, 190);

    // Frame line
    ctx.strokeStyle = 'rgba(180,108,255,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 40, W - 80, H - 80);

    // Player name
    ctx.font = 'bold 38px Orbitron, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`指挥官 ${result?.name || '匿名'}`, 80, 280);

    // Verdict
    const verdict = result?.season_completed ? '归 航 方 舟' : result?.died ? '核 心 陨 落' : '征 途 完 成';
    const verdictColor = result?.season_completed ? '#00f0ff' : result?.died ? '#ff3a5c' : '#b46cff';
    ctx.font = 'bold 64px Orbitron, sans-serif';
    ctx.fillStyle = verdictColor;
    ctx.shadowColor = verdictColor;
    ctx.shadowBlur = 16;
    ctx.fillText(verdict, 80, 380);
    ctx.shadowBlur = 0;

    // Faction
    if (factionId) {
      const f = getFaction(factionId);
      if (f) {
        ctx.font = '24px Orbitron, sans-serif';
        ctx.fillStyle = f.color;
        ctx.fillText(`◆ ${f.name}`, 80, 425);
      }
    }

    // Stats grid
    const stats = [
      { l: '最终分数', v: (result?.score || 0).toLocaleString(), c: '#00f0ff' },
      { l: '坚持天数', v: `${result?.day || 0} / 30`, c: '#b46cff' },
      { l: 'AI 核心', v: `LV.${result?.ai_core_level || 1}`, c: '#ffb84d' },
      { l: '蓝图储量', v: `${result?.resources?.blueprint || 0}`, c: '#ff3df0' },
    ];
    const baseX = 80, baseY = 470;
    const cellW = 250, cellH = 130;
    stats.forEach((s, i) => {
      const x = baseX + (i % 4) * (cellW + 18);
      const y = baseY;
      ctx.strokeStyle = s.c;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, cellW, cellH);
      ctx.fillStyle = `${s.c}20`;
      ctx.fillRect(x, y, cellW, cellH);
      ctx.font = '18px JetBrains Mono, monospace';
      ctx.fillStyle = '#7a86ad';
      ctx.fillText(s.l, x + 18, y + 38);
      ctx.font = 'bold 44px Orbitron, sans-serif';
      ctx.fillStyle = s.c;
      ctx.fillText(s.v, x + 18, y + 95);
    });

    // Watermark
    ctx.font = '14px JetBrains Mono, monospace';
    ctx.fillStyle = 'rgba(216, 228, 255, 0.5)';
    ctx.fillText('「我们出发时,星海尚未命名 — 我们归来时,家就在数据的尽头。」', 80, H - 60);

    // Decorative ship
    ctx.save();
    ctx.translate(W - 200, 250);
    ctx.rotate(-0.4);
    ctx.fillStyle = '#00f0ff';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.moveTo(40, 0);
    ctx.lineTo(-30, 26);
    ctx.lineTo(-18, 0);
    ctx.lineTo(-30, -26);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(6, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Convert to blob URL
    canvas.toBlob((blob) => {
      if (downloadRef.current) {
        downloadRef.current.href = URL.createObjectURL(blob);
      }
    }, 'image/png');
  }, [result, factionId]);

  const onShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [new File([blob], 'star-sea.png', { type: 'image/png' })] })) {
        try {
          await navigator.share({
            title: '星海征途 · 战报',
            text: '我的星海征途之旅 — 一起来挑战吧!',
            files: [new File([blob], 'star-sea-report.png', { type: 'image/png' })],
          });
        } catch (e) { /* user canceled */ }
      } else {
        downloadRef.current && downloadRef.current.click();
      }
    }, 'image/png');
  };

  return (
    <div data-testid="share-card-block" style={{ marginTop: 18 }}>
      <div style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(180,108,255,0.4)', padding: 8, borderRadius: 2 }}>
        <canvas ref={canvasRef} style={{ width: '100%', display: 'block' }} data-testid="share-canvas" />
      </div>
      <a ref={downloadRef} download="star-sea-report.png" style={{ display: 'none' }}>download</a>
      <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
        <button className="btn-neon" data-testid="share-download-btn" onClick={() => downloadRef.current && downloadRef.current.click()}>
          下 载 战 报 PNG
        </button>
        <button className="btn-neon purple" data-testid="share-native-btn" onClick={onShare}>
          一 键 分 享
        </button>
      </div>
    </div>
  );
}
