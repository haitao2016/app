import React, { useState, useEffect } from 'react';
import './App.css';
import Menu from './components/Menu';
import GameView from './components/GameView';
import Leaderboard from './components/Leaderboard';
import GameOver from './components/GameOver';
import PvPSelect from './components/PvPSelect';

const STORAGE_KEY = 'starsea_player_id';
const SAVE_KEY = 'starsea_save';

export default function App() {
  const [screen, setScreen] = useState('menu'); // menu | game | leaderboard | gameover | pvp_select
  const [playerName, setPlayerName] = useState('');
  const [playerId, setPlayerId] = useState(localStorage.getItem(STORAGE_KEY) || '');
  const [saveData, setSaveData] = useState(null);
  const [gameResult, setGameResult] = useState(null);
  const [pvpOpponent, setPvpOpponent] = useState(null);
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
    setScreen('game');
  };

  const continueGame = () => {
    if (saveData) {
      setPlayerName(saveData.name);
      setPvpOpponent(null);
      setScreen('game');
    }
  };

  const startPvP = (opponent) => {
    setPvpOpponent(opponent);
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
        />
      )}
      {screen === 'game' && (
        <GameView
          name={pvpOpponent ? pvpName : playerName}
          initialSave={pvpOpponent ? null : saveData}
          playerId={playerId}
          setPlayerId={(id) => { setPlayerId(id); localStorage.setItem(STORAGE_KEY, id); }}
          onSeasonEnd={onSeasonEnd}
          onSavePersist={onSavePersist}
          onExitToMenu={() => setScreen('menu')}
          pvpMode={!!pvpOpponent}
          pvpOpponent={pvpOpponent}
        />
      )}
      {screen === 'leaderboard' && (
        <Leaderboard onBack={() => setScreen('menu')} />
      )}
      {screen === 'pvp_select' && (
        <PvPSelect
          onStart={startPvP}
          onBack={() => setScreen('menu')}
        />
      )}
      {screen === 'gameover' && (
        <GameOver
          result={gameResult}
          saveData={saveData}
          onBackToMenu={() => {
            // Only clear save if season fully ended (not pvp)
            if (gameResult?.season_completed || gameResult?.died) {
              localStorage.removeItem(SAVE_KEY);
              setSaveData(null);
            }
            setPvpOpponent(null);
            setScreen('menu');
          }}
          onLeaderboard={() => setScreen('leaderboard')}
        />
      )}
    </div>
  );
}
