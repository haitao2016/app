import React, { useState, useEffect } from 'react';
import './App.css';
import Menu from './components/Menu';
import GameView from './components/GameView';
import Leaderboard from './components/Leaderboard';
import GameOver from './components/GameOver';
import PvPSelect from './components/PvPSelect';
import RaidSelect from './components/RaidSelect';

const STORAGE_KEY = 'starsea_player_id';
const SAVE_KEY = 'starsea_save';

export default function App() {
  const [screen, setScreen] = useState('menu');
  const [playerName, setPlayerName] = useState('');
  const [playerId, setPlayerId] = useState(localStorage.getItem(STORAGE_KEY) || '');
  const [saveData, setSaveData] = useState(null);
  const [gameResult, setGameResult] = useState(null);
  const [pvpOpponent, setPvpOpponent] = useState(null);
  const [raidDef, setRaidDef] = useState(null);
  const [pvpName, setPvpName] = useState('');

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
    setScreen('game');
  };

  const continueGame = () => {
    if (saveData) {
      setPlayerName(saveData.name);
      setPvpOpponent(null);
      setRaidDef(null);
      setScreen('game');
    }
  };

  const startPvP = (opponent) => {
    setPvpOpponent(opponent);
    setRaidDef(null);
    setScreen('game');
  };

  const startRaid = (raid) => {
    setRaidDef(raid);
    setPvpOpponent(null);
    setScreen('game');
  };

  // From leaderboard: challenge any player as opponent (auto names "挑战者")
  const challengeFromLeaderboard = (opponent) => {
    setPvpName(playerName || '挑战者');
    setPvpOpponent(opponent);
    setRaidDef(null);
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
      {screen === 'menu' && (
        <Menu
          saveData={saveData}
          onNewGame={startNewGame}
          onContinue={continueGame}
          onLeaderboard={() => setScreen('leaderboard')}
          onPvP={(name) => { setPvpName(name); setScreen('pvp_select'); }}
          onRaid={(name) => { setPlayerName(name); setScreen('raid_select'); }}
        />
      )}
      {screen === 'game' && (
        <GameView
          name={pvpOpponent ? (pvpName || playerName) : playerName}
          initialSave={pvpOpponent || raidDef ? null : saveData}
          playerId={playerId}
          setPlayerId={(id) => { setPlayerId(id); localStorage.setItem(STORAGE_KEY, id); }}
          onSeasonEnd={onSeasonEnd}
          onSavePersist={onSavePersist}
          onExitToMenu={() => setScreen('menu')}
          pvpMode={!!pvpOpponent}
          pvpOpponent={pvpOpponent}
          raidMode={!!raidDef}
          raidDef={raidDef}
        />
      )}
      {screen === 'leaderboard' && (
        <Leaderboard
          onBack={() => setScreen('menu')}
          onChallenge={challengeFromLeaderboard}
        />
      )}
      {screen === 'pvp_select' && (
        <PvPSelect onStart={startPvP} onBack={() => setScreen('menu')} />
      )}
      {screen === 'raid_select' && (
        <RaidSelect onStart={startRaid} onBack={() => setScreen('menu')} />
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
            setScreen('menu');
          }}
          onLeaderboard={() => setScreen('leaderboard')}
        />
      )}
    </div>
  );
}
