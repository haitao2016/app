import React, { useEffect, useRef, useState } from 'react';

// Detect touch device
export const isTouchDevice = () =>
  typeof window !== 'undefined' &&
  ('ontouchstart' in window || navigator.maxTouchPoints > 0);

export default function MobileControls({ game, onTechToggle, onQuestToggle, onTradeToggle, onBuildRelay, onExitArk }) {
  const [active, setActive] = useState(false);
  const stickRef = useRef(null);
  const knobRef = useRef(null);
  const stickState = useRef({ touchId: null, cx: 0, cy: 0, dx: 0, dy: 0 });

  useEffect(() => {
    setActive(isTouchDevice());
  }, []);

  useEffect(() => {
    if (!active || !game) return;
    const stick = stickRef.current;
    const knob = knobRef.current;
    if (!stick) return;

    const stickStart = (e) => {
      const t = e.changedTouches[0];
      const r = stick.getBoundingClientRect();
      stickState.current = {
        touchId: t.identifier,
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
        dx: 0, dy: 0,
      };
      e.preventDefault();
    };
    const stickMove = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== stickState.current.touchId) continue;
        const dx = t.clientX - stickState.current.cx;
        const dy = t.clientY - stickState.current.cy;
        const len = Math.hypot(dx, dy) || 1;
        const max = 50;
        const nx = (dx / len) * Math.min(len, max);
        const ny = (dy / len) * Math.min(len, max);
        stickState.current.dx = nx / max;
        stickState.current.dy = ny / max;
        if (knob) {
          knob.style.transform = `translate(${nx}px, ${ny}px)`;
        }
        if (game.setVirtualMove) game.setVirtualMove(stickState.current.dx, stickState.current.dy);
        e.preventDefault();
      }
    };
    const stickEnd = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier !== stickState.current.touchId) continue;
        stickState.current = { touchId: null, cx: 0, cy: 0, dx: 0, dy: 0 };
        if (knob) knob.style.transform = `translate(0px, 0px)`;
        if (game.setVirtualMove) game.setVirtualMove(0, 0);
      }
    };

    stick.addEventListener('touchstart', stickStart, { passive: false });
    stick.addEventListener('touchmove', stickMove, { passive: false });
    stick.addEventListener('touchend', stickEnd);
    stick.addEventListener('touchcancel', stickEnd);
    return () => {
      stick.removeEventListener('touchstart', stickStart);
      stick.removeEventListener('touchmove', stickMove);
      stick.removeEventListener('touchend', stickEnd);
      stick.removeEventListener('touchcancel', stickEnd);
    };
  }, [active, game]);

  if (!active) return null;

  const press = (key, isDown) => {
    if (!game) return;
    game.keys[key] = isDown;
  };

  const btn = (label, onTouchStart, onTouchEnd, color = '#00f0ff', testid) => (
    <button
      data-testid={testid}
      onTouchStart={(e) => { e.preventDefault(); onTouchStart && onTouchStart(); }}
      onTouchEnd={(e) => { e.preventDefault(); onTouchEnd && onTouchEnd(); }}
      onClick={(e) => e.preventDefault()}
      style={{
        background: 'rgba(8, 6, 24, 0.78)',
        border: `1.5px solid ${color}`,
        color: color,
        padding: '10px 14px',
        fontFamily: 'Orbitron, monospace',
        fontSize: 11,
        letterSpacing: '0.15em',
        borderRadius: 4,
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      {label}
    </button>
  );

  return (
    <div data-testid="mobile-controls">
      {/* Joystick */}
      <div
        ref={stickRef}
        data-testid="mobile-joystick"
        style={{
          position: 'absolute',
          left: 24,
          bottom: 100,
          width: 130, height: 130,
          borderRadius: '50%',
          background: 'rgba(8, 6, 24, 0.5)',
          border: '2px solid rgba(0, 240, 255, 0.5)',
          touchAction: 'none',
          zIndex: 30,
          pointerEvents: 'auto',
        }}
      >
        <div
          ref={knobRef}
          style={{
            position: 'absolute',
            left: '50%', top: '50%',
            marginLeft: -28, marginTop: -28,
            width: 56, height: 56,
            borderRadius: '50%',
            background: 'rgba(0,240,255,0.25)',
            border: '1.5px solid #00f0ff',
            transition: 'transform 0.04s',
          }}
        />
      </div>

      {/* Right action buttons */}
      <div
        style={{
          position: 'absolute',
          right: 24, bottom: 100,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          zIndex: 30,
        }}
      >
        {btn('🔥 开火', () => press(' ', true), () => press(' ', false), '#ff3a5c', 'mobile-fire')}
        {btn('权限劫持', () => press('e', true), () => press('e', false), '#ff3df0', 'mobile-hijack')}
      </div>

      {/* Top action buttons */}
      <div
        style={{
          position: 'absolute',
          top: 56, right: 12,
          display: 'flex',
          gap: 6,
          zIndex: 30,
        }}
      >
        {btn('任务', onQuestToggle, null, '#b46cff', 'mobile-quest')}
        {btn('科技', onTechToggle, null, '#00f0ff', 'mobile-tech')}
        {btn('交易', onTradeToggle, null, '#ffb84d', 'mobile-trade')}
        {btn('建造', onBuildRelay, null, '#ff3df0', 'mobile-build')}
        {btn('方舟', onExitArk, null, '#ff3a5c', 'mobile-exit')}
      </div>
    </div>
  );
}
