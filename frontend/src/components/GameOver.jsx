import React from 'react';
import ShareCard from './ShareCard';

export default function GameOver({ result, saveData, onBackToMenu, onLeaderboard }) {
  const data = result || saveData || {};
  const victory = data.season_completed && !data.died;
  const died = data.died;
  const isPvP = data.pvpMode;
  const isRaid = data.raidMode;
  const isOnline = data.onlineMode;
  const pvpWin = data.pvp_win;
  const raidWin = data.raid_win;
  const onlineWin = data.online_win;

  let title;
  let titleColor;
  if (isOnline) {
    title = onlineWin ? '在 线 胜 利' : '在 线 失 败';
    titleColor = onlineWin ? '#00f0ff' : '#ff3a5c';
  } else if (isRaid) {
    title = raidWin ? '副 本 通 关' : '副 本 失 败';
    titleColor = raidWin ? '#ffb84d' : '#ff3a5c';
  } else if (isPvP) {
    title = pvpWin ? '突 袭 胜 利' : '突 袭 失 败';
    titleColor = pvpWin ? '#00f0ff' : '#ff3a5c';
  } else if (victory) {
    title = '归 航 方 舟';
    titleColor = '#00f0ff';
  } else if (died) {
    title = '核 心 失 联';
    titleColor = '#ff3a5c';
  } else {
    title = '赛 季 结 算';
    titleColor = '#b46cff';
  }

  return (
    <div className="overlay" data-testid="gameover-overlay">
      <div className="overlay-card go-card">
        <h1 style={{ background: 'none', WebkitBackgroundClip: 'unset', color: titleColor, textShadow: `0 0 30px ${titleColor}` }}>
          {title}
        </h1>
        <p className="desc">
          {isRaid && raidWin && '副本通关 · 蓝图与积分已入账'}
          {isRaid && !raidWin && '副本失败 · 数据已归档'}
          {isPvP && pvpWin && '你击破了对手精英舰队 · 蓝图与积分已入账'}
          {isPvP && !pvpWin && '时间耗尽 · 舰队战败 · 重整旗鼓再来'}
          {victory && !isPvP && !isRaid && '恭喜!您的 AI 核心穿越大荒,成功回归星穹方舟'}
          {died && '您的 AI 核心在星海中陨落 · 数据已归档'}
          {!victory && !died && !isPvP && !isRaid && '征途归档完成'}
        </p>

        <div className="stats">
          {isPvP ? (
            <>
              <div className="go-stat" data-testid="result-score">
                <div className="l">最终分数</div>
                <div className="v">{(data.score || 0).toLocaleString()}</div>
              </div>
              <div className="go-stat" data-testid="result-pvp-kills">
                <div className="l">击破单位</div>
                <div className="v">{data.pvp_kills || 0}</div>
              </div>
              <div className="go-stat">
                <div className="l">蓝图收益</div>
                <div className="v">{data.resources?.blueprint || 0}</div>
              </div>
              <div className="go-stat">
                <div className="l">AI 核心</div>
                <div className="v">LV.{data.ai_core_level || 1}</div>
              </div>
            </>
          ) : (
            <>
              <div className="go-stat" data-testid="result-score">
                <div className="l">最终分数</div>
                <div className="v">{(data.score || 0).toLocaleString()}</div>
              </div>
              <div className="go-stat" data-testid="result-day">
                <div className="l">坚持日数</div>
                <div className="v">{data.day || 0} / 30</div>
              </div>
              <div className="go-stat">
                <div className="l">AI 核心</div>
                <div className="v">LV.{data.ai_core_level || 1}</div>
              </div>
              <div className="go-stat">
                <div className="l">蓝图存档</div>
                <div className="v">{data.resources?.blueprint || 0}</div>
              </div>
            </>
          )}
        </div>

        {!isPvP && !isRaid && !isOnline && <ShareCard result={data} factionId={data.faction} />}

        <button className="btn-neon" style={{ marginTop: 18 }} onClick={onLeaderboard} data-testid="go-leaderboard-btn">
          查 看 英 雄 名 录
        </button>
        <button className="btn-neon purple" onClick={onBackToMenu} data-testid="go-menu-btn">
          返 回 主 菜 单
        </button>
      </div>
    </div>
  );
}
