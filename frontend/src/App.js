import React, { useState, useEffect } from 'react';
import './App.css';
import Menu from './components/Menu';
import GameView from './components/GameView';
import Leaderboard from './components/Leaderboard';
import GameOver from './components/GameOver';
import PvPSelect from './components/PvPSelect';
import RaidSelect from './components/RaidSelect';
import OnlinePvPLobby from './components/OnlinePvPLobby';
import FactionChampionship from './components/FactionChampionship';
import * as SFX from './game/audio';

const STORAGE_KEY = 'starsea_player_id';
const SAVE_KEY = 'starsea_save';
const MUTE_KEY = 'starsea_muted';

export default function App() {
  const [screen, setScreen] = useState('menu');
  const [playerName, setPlayerName] = useState('');
  const [playerId, setPlayerId] = useState(localStorage.getItem(STORAGE_KEY) || '');
  const [saveData, setSaveData] = useState(null);
  const [gameResult, setGameResult] = useState(null);
  const [pvpOpponent, setPvpOpponent] = useState(null);
  const [raidDef, setRaidDef] = useState(null);
  const [pvpName, setPvpName] = useState('');
  const [muted, setMuted] = useState(localStorage.getItem(MUTE_KEY) === '1');
  // Online PvP state
  const [onlineSession, setOnlineSession] = useState(null); // { ws, role, peer }

  useEffect(() => { SFX.setMuted(muted); }, [muted]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStorage.setItem(MUTE_KEY, next ? '1' : '0');
  };

  useEffect(() => {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      try { setSaveData(JSON.parse(raw)); } catch { /* noop */ }
    }
  }, []);

  const startNewGame = (name) => {
    setPlayerName(name);
    setSaveData(null);
    localStorage.removeItem(SAVE_KEY);
    setPvpOpponent(null);
    setRaidDef(null);
    setOnlineSession(null);
    setScreen('game');
  };

  const continueGame = () => {
    if (saveData) {
      setPlayerName(saveData.name);
      setPvpOpponent(null);
      setRaidDef(null);
      setOnlineSession(null);
      setScreen('game');
    }
  };

  const startPvP = (opponent) => { setPvpOpponent(opponent); setRaidDef(null); setOnlineSession(null); setScreen('game'); };
  const startRaid = (raid) => { setRaidDef(raid); setPvpOpponent(null); setOnlineSession(null); setScreen('game'); };
  const startOnline = (session) => { setOnlineSession(session); setPvpOpponent(null); setRaidDef(null); setScreen('game'); };

  const challengeFromLeaderboard = (opponent) => {
    setPvpName(playerName || '挑战者');
    setPvpOpponent(opponent);
    setRaidDef(null);
    setOnlineSession(null);
    setScreen('game');
  };

  const onSeasonEnd = (result) => {
    setGameResult(result);
    setScreen('gameover');
  };

  const onSavePersist = (data) => {
    setSaveData(data);
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  };

  return (
    <div className="App">
      <div className="starfield" />
      <button
        data-testid="mute-btn"
        onClick={toggleMute}
        title={muted ? '已静音 — 点击恢复' : '点击静音'}
        style={{
          position: 'fixed', top: 12, right: 12, zIndex: 100,
          background: 'rgba(8,6,24,0.78)',
          border: `1px solid ${muted ? 'rgba(255,58,92,0.6)' : 'rgba(0,240,255,0.6)'}`,
          color: muted ? '#ff3a5c' : '#00f0ff',
          width: 36, height: 36, fontSize: 16, borderRadius: 2,
          cursor: 'pointer', fontFamily: 'inherit',
        }}
      >
        {muted ? '🔇' : '🔊'}
      </button>

      {screen === 'menu' && (
        <Menu
          saveData={saveData}
          onNewGame={startNewGame}
          onContinue={continueGame}
          onLeaderboard={() => setScreen('leaderboard')}
          onPvP={(name) => { setPvpName(name); setScreen('pvp_select'); }}
          onRaid={(name) => { setPlayerName(name); setScreen('raid_select'); }}
          onOnlinePvP={(name) => { setPlayerName(name); setScreen('online_lobby'); }}
          onChampionship={() => setScreen('championship')}
        />
      )}
      {screen === 'game' && (
        <GameView
          name={onlineSession ? playerName : (pvpOpponent ? (pvpName || playerName) : playerName)}
          initialSave={pvpOpponent || raidDef || onlineSession ? null : saveData}
          playerId={playerId}
          setPlayerId={(id) => { setPlayerId(id); localStorage.setItem(STORAGE_KEY, id); }}
          onSeasonEnd={onSeasonEnd}
          onSavePersist={onSavePersist}
          onExitToMenu={() => setScreen('menu')}
          pvpMode={!!pvpOpponent}
          pvpOpponent={pvpOpponent}
          raidMode={!!raidDef}
          raidDef={raidDef}
          onlineMode={!!onlineSession}
          onlineSession={onlineSession}
          existingFaction={saveData?.faction}
        />
      )}
      {screen === 'leaderboard' && (
        <Leaderboard onBack={() => setScreen('menu')} onChallenge={challengeFromLeaderboard} />
      )}
      {screen === 'pvp_select' && (
        <PvPSelect onStart={startPvP} onBack={() => setScreen('menu')} />
      )}
      {screen === 'raid_select' && (
        <RaidSelect onStart={startRaid} onBack={() => setScreen('menu')} />
      )}
      {screen === 'online_lobby' && (
        <OnlinePvPLobby
          playerName={playerName}
          factionId={saveData?.faction}
          onMatchStart={startOnline}
          onBack={() => setScreen('menu')}
        />
      )}
      {screen === 'championship' && (
        <FactionChampionship onBack={() => setScreen('menu')} />
      )}
      {screen === 'gameover' && (
        <GameOver
          result={gameResult}
          saveData={saveData}
          onBackToMenu={() => {
            if (gameResult?.season_completed || gameResult?.died) {
              localStorage.removeItem(SAVE_KEY);
              setSaveData(null);
            }
            setPvpOpponent(null);
            setRaidDef(null);
            setOnlineSession(null);
            setScreen('menu');
          }}
          onLeaderboard={() => setScreen('leaderboard')}
        />
      )}
    </div>
  );
}
