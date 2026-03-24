import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { gameAPI } from '../lib/api';
import { formatDate, getGameTypeLabel, getStatusColor, getFactionColor } from '../lib/utils';
import { 
  Crosshair, 
  GameController, 
  Clock, 
  MapPin, 
  Users,
  SignOut,
  Gear,
  CaretLeft,
  MagnifyingGlass
} from '@phosphor-icons/react';

export default function GamesListPage() {
  const { user, logout, isAdmin } = useAuth();
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetchGames();
  }, []);

  const fetchGames = async () => {
    try {
      const res = await gameAPI.list();
      setGames(res.data);
    } catch (err) {
      console.error('Failed to fetch games:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredGames = games.filter(game => {
    const matchesFilter = filter === 'all' || game.status === filter;
    const matchesSearch = game.name.toLowerCase().includes(search.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link to="/dashboard" className="flex items-center gap-2 text-text-secondary hover:text-primary">
              <CaretLeft size={20} />
              <span className="text-sm hidden sm:block">Back</span>
            </Link>
            <div className="flex items-center gap-2">
              <Crosshair size={28} weight="duotone" className="text-primary" />
              <span className="font-heading text-lg text-primary hidden sm:block">WAROPS</span>
            </div>
          </div>

          <nav className="flex items-center gap-4">
            {isAdmin && (
              <Link 
                to="/admin" 
                className="flex items-center gap-2 text-text-secondary hover:text-primary transition-colors"
              >
                <Gear size={20} />
              </Link>
            )}
            <div className="flex items-center gap-3 pl-4 border-l border-white/10">
              <div className="text-right">
                <p className="text-sm font-heading text-primary">{user?.callsign}</p>
              </div>
              <button 
                onClick={logout}
                className="p-2 text-text-secondary hover:text-enemy transition-colors"
              >
                <SignOut size={20} />
              </button>
            </div>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <h1 className="font-heading text-2xl">ALL OPERATIONS</h1>
          {isAdmin && (
            <Link to="/admin/games/new" className="glow-btn px-4 py-2 text-xs">
              + NEW GAME
            </Link>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="relative flex-1 max-w-md">
            <MagnifyingGlass size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-disabled" />
            <input
              type="text"
              placeholder="Search operations..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="tactical-input w-full pl-10"
              data-testid="search-games-input"
            />
          </div>
          <div className="flex gap-2">
            {['all', 'scheduled', 'active', 'ended'].map((status) => (
              <button
                key={status}
                onClick={() => setFilter(status)}
                className={`px-4 py-2 text-xs uppercase font-heading border transition-colors ${
                  filter === status
                    ? 'bg-primary/20 border-primary text-primary'
                    : 'bg-panels border-white/10 text-text-secondary hover:border-primary/50'
                }`}
                data-testid={`filter-${status}-btn`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Games Grid */}
        {loading ? (
          <div className="tactical-panel p-8 text-center text-text-secondary">
            <p>Loading operations...</p>
          </div>
        ) : filteredGames.length === 0 ? (
          <div className="tactical-panel p-8 text-center">
            <GameController size={48} className="mx-auto mb-4 text-text-disabled" />
            <p className="text-text-secondary">No operations found</p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredGames.map((game) => (
              <Link
                key={game.id}
                to={game.status === 'active' ? `/game/${game.id}` : `/games/${game.id}`}
                className="tactical-panel p-4 hover:border-primary/50 transition-colors"
                data-testid={`game-card-${game.id}`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className={`text-xs uppercase font-heading ${getStatusColor(game.status)}`}>
                    {game.status}
                  </span>
                  <span className="text-text-disabled">•</span>
                  <span className="text-xs text-text-secondary">
                    {getGameTypeLabel(game.game_type)}
                  </span>
                </div>
                
                <h3 className="font-heading text-lg mb-3">{game.name}</h3>
                
                <div className="flex items-center gap-4 text-sm text-text-secondary mb-3">
                  <span className="flex items-center gap-1">
                    <Clock size={14} />
                    {formatDate(game.start_time)}
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin size={14} />
                    {game.duration_minutes}min
                  </span>
                </div>

                <div className="flex gap-2">
                  {game.factions.map((faction) => {
                    const colors = getFactionColor(faction);
                    return (
                      <span
                        key={faction}
                        className={`px-2 py-1 text-xs ${colors.bg} ${colors.text} border ${colors.border}`}
                      >
                        {faction}
                      </span>
                    );
                  })}
                </div>

                {game.status === 'active' && (
                  <div className="mt-3 pt-3 border-t border-white/10 flex justify-between">
                    {Object.entries(game.scores || {}).map(([faction, score]) => (
                      <span key={faction} className={`text-sm font-mono ${getFactionColor(faction).text}`}>
                        {faction}: {score}
                      </span>
                    ))}
                  </div>
                )}
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
