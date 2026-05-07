import React from 'react';

export default function GameOver({ result, saveData, onBackToMenu, onLeaderboard }) {
  const data = result || saveData || {};
  const victory = data.season_completed && !data.died;
  const died = data.died;

  return (
    <div className="overlay" data-testid="gameover-overlay">
      <div className="overlay-card go-card">
        <h1>{victory ? '归 航 方 舟' : died ? '核 心 失 联' : '赛 季 结 算'}</h1>
        <p className="desc">
          {victory && '恭喜!您的 AI 核心穿越大荒,成功回归星穹方舟'}
          {died && '您的 AI 核心在星海中陨落 · 数据已归档'}
          {!victory && !died && '征途归档完成'}
        </p>

        <div className="stats">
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
        </div>

        <button className="btn-neon" onClick={onLeaderboard} data-testid="go-leaderboard-btn">
          查 看 英 雄 名 录
        </button>
        <button className="btn-neon purple" onClick={onBackToMenu} data-testid="go-menu-btn">
          返 回 主 菜 单
        </button>
      </div>
    </div>
  );
}
