import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { gameAPI, analyticsAPI } from '../lib/api';
import { formatDate, getGameTypeLabel, getStatusColor } from '../lib/utils';
import { 
  Crosshair,
  GameController,
  Users,
  ChartLine,
  Plus,
  Play,
  Pause,
  Stop,
  Gear,
  SignOut,
  MapTrifold,
  Trophy,
  Clock,
  CreditCard
} from '@phosphor-icons/react';

export default function AdminDashboardPage() {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  
  const [games, setGames] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAdmin) {
      navigate('/dashboard');
      return;
    }
    fetchData();
  }, [isAdmin, navigate]);

  const fetchData = async () => {
    try {
      const [gamesRes, analyticsRes] = await Promise.all([
        gameAPI.list(),
        analyticsAPI.getGames(),
      ]);
      setGames(gamesRes.data);
      setAnalytics(analyticsRes.data);
    } catch (err) {
      console.error('Failed to fetch data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGameAction = async (gameId, action) => {
    try {
      if (action === 'start') await gameAPI.start(gameId);
      else if (action === 'pause') await gameAPI.pause(gameId);
      else if (action === 'resume') await gameAPI.resume(gameId);
      else if (action === 'end') await gameAPI.end(gameId);
      fetchData();
    } catch (err) {
      alert(err.response?.data?.detail || 'Action failed');
    }
  };

  const activeGames = games.filter(g => g.status === 'active');
  const scheduledGames = games.filter(g => g.status === 'scheduled');

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/dashboard" className="flex items-center gap-2">
              <Crosshair size={28} weight="duotone" className="text-primary" />
              <span className="font-heading text-lg text-primary">WAROPS</span>
            </Link>
            <span className="text-xs bg-enemy/20 text-enemy px-2 py-1 font-heading">ADMIN</span>
          </div>

          <nav className="flex items-center gap-4">
            <Link to="/analytics" className="text-text-secondary hover:text-primary">
              <ChartLine size={20} />
            </Link>
            <div className="flex items-center gap-3 pl-4 border-l border-white/10">
              <span className="text-sm font-heading text-primary">{user?.callsign}</span>
              <button onClick={logout} className="text-text-secondary hover:text-enemy">
                <SignOut size={20} />
              </button>
            </div>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <h1 className="font-heading text-2xl">COMMAND CENTER</h1>
          <Link to="/admin/games/new" className="glow-btn px-4 py-2 text-xs flex items-center gap-2" data-testid="create-game-btn">
            <Plus size={16} />
            NEW OPERATION
          </Link>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="tactical-panel p-4">
            <GameController size={24} className="text-primary mb-2" />
            <p className="text-2xl font-heading text-primary">{analytics?.total_games || 0}</p>
            <p className="text-xs text-text-secondary uppercase">Total Games</p>
          </div>
          <div className="tactical-panel p-4">
            <Play size={24} className="text-primary mb-2" />
            <p className="text-2xl font-heading text-primary">{analytics?.active_games || 0}</p>
            <p className="text-xs text-text-secondary uppercase">Active Now</p>
          </div>
          <div className="tactical-panel p-4">
            <Clock size={24} className="text-neutral mb-2" />
            <p className="text-2xl font-heading text-neutral">{scheduledGames.length}</p>
            <p className="text-xs text-text-secondary uppercase">Scheduled</p>
          </div>
          <div className="tactical-panel p-4">
            <Trophy size={24} className="text-ally mb-2" />
            <p className="text-2xl font-heading text-ally">{analytics?.completed_games || 0}</p>
            <p className="text-xs text-text-secondary uppercase">Completed</p>
          </div>
        </div>

        {/* Active Games */}
        {activeGames.length > 0 && (
          <div className="mb-8">
            <h2 className="font-heading text-lg mb-4 flex items-center gap-2">
              <span className="w-2 h-2 bg-primary rounded-full animate-pulse" />
              LIVE OPERATIONS
            </h2>
            <div className="space-y-3">
              {activeGames.map((game) => (
                <div key={game.id} className="tactical-panel p-4 border-l-2 border-primary">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-heading text-lg">{game.name}</h3>
                      <p className="text-sm text-text-secondary">{getGameTypeLabel(game.game_type)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/admin/command/${game.id}`}
                        className="glow-btn px-3 py-2 text-xs"
                        data-testid={`command-${game.id}-btn`}
                      >
                        COMMAND
                      </Link>
                      <button
                        onClick={() => handleGameAction(game.id, 'pause')}
                        className="glow-btn glow-btn-ally px-3 py-2 text-xs"
                      >
                        <Pause size={16} />
                      </button>
                      <button
                        onClick={() => handleGameAction(game.id, 'end')}
                        className="glow-btn glow-btn-danger px-3 py-2 text-xs"
                      >
                        <Stop size={16} />
                      </button>
                    </div>
                  </div>
                  <div className="flex gap-4 mt-3">
                    {Object.entries(game.scores || {}).map(([faction, score]) => (
                      <span key={faction} className="text-sm">
                        <span className={faction === 'Alpha' ? 'text-ally' : 'text-enemy'}>{faction}</span>: {score}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Scheduled Games */}
        <div className="mb-8">
          <h2 className="font-heading text-lg mb-4">SCHEDULED OPERATIONS</h2>
          {scheduledGames.length === 0 ? (
            <div className="tactical-panel p-8 text-center text-text-secondary">
              No scheduled operations
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {scheduledGames.map((game) => (
                <div key={game.id} className="tactical-panel p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <span className="text-xs text-neutral uppercase">{game.status}</span>
                      <h3 className="font-heading">{game.name}</h3>
                      <p className="text-sm text-text-secondary">{getGameTypeLabel(game.game_type)}</p>
                    </div>
                  </div>
                  <p className="text-sm text-text-secondary mb-3">
                    <Clock size={14} className="inline mr-1" />
                    {formatDate(game.start_time)}
                  </p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleGameAction(game.id, 'start')}
                      className="glow-btn flex-1 py-2 text-xs flex items-center justify-center gap-1"
                      data-testid={`start-${game.id}-btn`}
                    >
                      <Play size={14} />
                      START
                    </button>
                    <Link
                      to={`/admin/games/${game.id}/edit`}
                      className="glow-btn glow-btn-ally flex-1 py-2 text-xs text-center"
                    >
                      EDIT
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div>
          <h2 className="font-heading text-lg mb-4">QUICK ACTIONS</h2>
          <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4">
            <Link
              to="/admin/games/new"
              className="tactical-panel p-4 flex items-center gap-3 hover:border-primary/50 transition-colors"
            >
              <Plus size={24} className="text-primary" />
              <span>Create New Game</span>
            </Link>
            <Link
              to="/analytics"
              className="tactical-panel p-4 flex items-center gap-3 hover:border-primary/50 transition-colors"
            >
              <ChartLine size={24} className="text-ally" />
              <span>View Analytics</span>
            </Link>
            <Link
              to="/admin/payments"
              className="tactical-panel p-4 flex items-center gap-3 hover:border-primary/50 transition-colors"
              data-testid="admin-payments-link"
            >
              <CreditCard size={24} className="text-neutral" />
              <span>Payment Analytics</span>
            </Link>
            <Link
              to="/games"
              className="tactical-panel p-4 flex items-center gap-3 hover:border-primary/50 transition-colors"
            >
              <GameController size={24} className="text-neutral" />
              <span>All Games</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
