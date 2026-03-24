import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { analyticsAPI } from '../lib/api';
import { 
  CaretLeft,
  ChartLine,
  Users,
  Trophy,
  GameController,
  TrendUp
} from '@phosphor-icons/react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';

export default function AnalyticsPage() {
  const { isAdmin } = useAuth();
  const [gameAnalytics, setGameAnalytics] = useState(null);
  const [playerAnalytics, setPlayerAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const fetchAnalytics = async () => {
    try {
      const [gamesRes, playersRes] = await Promise.all([
        analyticsAPI.getGames(),
        analyticsAPI.getPlayers(),
      ]);
      setGameAnalytics(gamesRes.data);
      setPlayerAnalytics(playersRes.data);
    } catch (err) {
      console.error('Failed to fetch analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  // Mock chart data
  const gameActivityData = [
    { name: 'Mon', games: 2 },
    { name: 'Tue', games: 3 },
    { name: 'Wed', games: 1 },
    { name: 'Thu', games: 4 },
    { name: 'Fri', games: 6 },
    { name: 'Sat', games: 8 },
    { name: 'Sun', games: 5 },
  ];

  const scoreDistribution = [
    { name: 'Alpha', score: 1250 },
    { name: 'Bravo', score: 980 },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <Link to={isAdmin ? "/admin" : "/dashboard"} className="flex items-center gap-2 text-text-secondary hover:text-primary">
            <CaretLeft size={20} />
            <span className="text-sm">Back</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-6">
          <ChartLine size={32} className="text-primary" />
          <h1 className="font-heading text-2xl">ANALYTICS</h1>
        </div>

        {loading ? (
          <div className="tactical-panel p-8 text-center">
            <p className="text-text-secondary">Loading analytics...</p>
          </div>
        ) : (
          <>
            {/* Stats Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <div className="tactical-panel p-4">
                <GameController size={24} className="text-primary mb-2" />
                <p className="text-3xl font-heading text-primary">{gameAnalytics?.total_games || 0}</p>
                <p className="text-xs text-text-secondary uppercase">Total Games</p>
              </div>
              <div className="tactical-panel p-4">
                <Users size={24} className="text-ally mb-2" />
                <p className="text-3xl font-heading text-ally">{playerAnalytics?.total_players || 0}</p>
                <p className="text-xs text-text-secondary uppercase">Players</p>
              </div>
              <div className="tactical-panel p-4">
                <Trophy size={24} className="text-neutral mb-2" />
                <p className="text-3xl font-heading text-neutral">{playerAnalytics?.total_teams || 0}</p>
                <p className="text-xs text-text-secondary uppercase">Teams</p>
              </div>
              <div className="tactical-panel p-4">
                <TrendUp size={24} className="text-primary mb-2" />
                <p className="text-3xl font-heading text-primary">{gameAnalytics?.active_games || 0}</p>
                <p className="text-xs text-text-secondary uppercase">Active Now</p>
              </div>
            </div>

            {/* Charts */}
            <div className="grid lg:grid-cols-2 gap-6 mb-8">
              {/* Game Activity Chart */}
              <div className="tactical-panel p-4">
                <h3 className="font-heading text-sm text-text-secondary mb-4">WEEKLY GAME ACTIVITY</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={gameActivityData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1a1d24" />
                      <XAxis dataKey="name" stroke="#a1a1aa" fontSize={12} />
                      <YAxis stroke="#a1a1aa" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#1a1d24',
                          border: '1px solid rgba(0, 255, 156, 0.2)',
                          borderRadius: 0,
                        }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="games" 
                        stroke="#00ff9c" 
                        strokeWidth={2}
                        dot={{ fill: '#00ff9c', strokeWidth: 2 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Faction Score Distribution */}
              <div className="tactical-panel p-4">
                <h3 className="font-heading text-sm text-text-secondary mb-4">FACTION PERFORMANCE</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scoreDistribution}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1a1d24" />
                      <XAxis dataKey="name" stroke="#a1a1aa" fontSize={12} />
                      <YAxis stroke="#a1a1aa" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#1a1d24',
                          border: '1px solid rgba(0, 255, 156, 0.2)',
                          borderRadius: 0,
                        }}
                      />
                      <Bar dataKey="score" fill="#3ba4ff" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Top Players */}
            <div className="tactical-panel p-4">
              <h3 className="font-heading text-sm text-text-secondary mb-4">TOP OPERATORS</h3>
              {playerAnalytics?.top_players?.length > 0 ? (
                <div className="space-y-2">
                  {playerAnalytics.top_players.slice(0, 10).map((player, index) => (
                    <div
                      key={player.id}
                      className="flex items-center justify-between p-3 bg-background border border-white/10"
                    >
                      <div className="flex items-center gap-4">
                        <span className={`font-heading text-lg w-8 ${
                          index === 0 ? 'text-neutral' : index === 1 ? 'text-text-secondary' : index === 2 ? 'text-amber-700' : 'text-text-disabled'
                        }`}>
                          #{index + 1}
                        </span>
                        <div>
                          <p className="font-heading">{player.callsign}</p>
                          <p className="text-xs text-text-secondary">{player.stats?.games_played || 0} games played</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-heading text-primary">{player.stats?.total_points || 0}</p>
                        <p className="text-xs text-text-secondary">points</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-text-secondary">No player data available</p>
              )}
            </div>

            {/* Recent Games */}
            <div className="tactical-panel p-4 mt-6">
              <h3 className="font-heading text-sm text-text-secondary mb-4">RECENT OPERATIONS</h3>
              {gameAnalytics?.recent_games?.length > 0 ? (
                <div className="space-y-2">
                  {gameAnalytics.recent_games.map((game) => (
                    <Link
                      key={game.id}
                      to={`/games/${game.id}`}
                      className="flex items-center justify-between p-3 bg-background border border-white/10 hover:border-primary/50 transition-colors"
                    >
                      <div>
                        <p className="font-heading">{game.name}</p>
                        <p className="text-xs text-text-secondary">{game.game_type}</p>
                      </div>
                      <span className={`text-xs uppercase ${
                        game.status === 'active' ? 'text-primary' : 
                        game.status === 'ended' ? 'text-text-disabled' : 'text-neutral'
                      }`}>
                        {game.status}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-text-secondary">No games yet</p>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
