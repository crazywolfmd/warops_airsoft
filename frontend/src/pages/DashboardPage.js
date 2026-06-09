import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { gameAPI, teamAPI } from '../lib/api';
import { formatDate, getGameTypeLabel, getStatusColor, getFactionColor } from '../lib/utils';
import { 
  Crosshair, 
  GameController, 
  Users, 
  Trophy, 
  Plus, 
  MapPin,
  Clock,
  Shield,
  Gear,
  SignOut,
  ChartLine,
  ShoppingCart
} from '@phosphor-icons/react';

export default function DashboardPage() {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [games, setGames] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [gamesRes, teamsRes] = await Promise.all([
        gameAPI.list(),
        teamAPI.list(),
      ]);
      setGames(gamesRes.data);
      setTeams(teamsRes.data);
    } catch (err) {
      console.error('Failed to fetch data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Filter games - only show active and scheduled on dashboard
  const activeGames = games.filter(g => g.status === 'active');
  const scheduledGames = games.filter(g => g.status === 'scheduled');
  const displayGames = [...activeGames, ...scheduledGames];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-2">
            <Crosshair size={28} weight="duotone" className="text-primary" />
            <span className="font-heading text-lg text-primary hidden sm:block">WAROPS</span>
          </Link>

          <nav className="flex items-center gap-4">
            <Link 
              to="/shop" 
              className="flex items-center gap-2 text-neutral hover:text-primary transition-colors"
              data-testid="shop-link"
            >
              <ShoppingCart size={20} />
              <span className="hidden sm:block text-sm">SHOP</span>
            </Link>
            {isAdmin && (
              <>
                <Link 
                  to="/admin" 
                  className="flex items-center gap-2 text-text-secondary hover:text-primary transition-colors"
                  data-testid="admin-dashboard-link"
                >
                  <Gear size={20} />
                  <span className="hidden sm:block text-sm">ADMIN</span>
                </Link>
                <Link 
                  to="/analytics" 
                  className="flex items-center gap-2 text-text-secondary hover:text-primary transition-colors"
                  data-testid="analytics-link"
                >
                  <ChartLine size={20} />
                  <span className="hidden sm:block text-sm">ANALYTICS</span>
                </Link>
              </>
            )}
            <div className="flex items-center gap-3 pl-4 border-l border-white/10">
              <div className="text-right">
                <p className="text-sm font-heading text-primary">{user?.callsign}</p>
                <p className="text-xs text-text-disabled uppercase">{user?.role}</p>
              </div>
              <button 
                onClick={handleLogout}
                className="p-2 text-text-secondary hover:text-enemy transition-colors"
                data-testid="logout-btn"
              >
                <SignOut size={20} />
              </button>
            </div>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Welcome Section */}
        <div className="mb-8">
          <h1 className="font-heading text-2xl sm:text-3xl mb-2">
            WELCOME, <span className="text-primary">{user?.callsign}</span>
          </h1>
          <p className="text-text-secondary">
            {isAdmin ? 'Command Center Active. All systems operational.' : 'Ready for deployment. Select your mission.'}
          </p>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="tactical-panel p-4" data-testid="stat-active-games">
            <div className="flex items-center gap-3">
              <GameController size={24} className="text-primary" />
              <div>
                <p className="text-2xl font-heading text-primary">{activeGames.length}</p>
                <p className="text-xs text-text-secondary uppercase tracking-wider">Active Games</p>
              </div>
            </div>
          </div>
          <div className="tactical-panel p-4" data-testid="stat-scheduled-games">
            <div className="flex items-center gap-3">
              <Clock size={24} className="text-neutral" />
              <div>
                <p className="text-2xl font-heading text-neutral">{scheduledGames.length}</p>
                <p className="text-xs text-text-secondary uppercase tracking-wider">Scheduled</p>
              </div>
            </div>
          </div>
          <div className="tactical-panel p-4" data-testid="stat-total-teams">
            <div className="flex items-center gap-3">
              <Users size={24} className="text-ally" />
              <div>
                <p className="text-2xl font-heading text-ally">{teams.length}</p>
                <p className="text-xs text-text-secondary uppercase tracking-wider">Teams</p>
              </div>
            </div>
          </div>
          <div className="tactical-panel p-4" data-testid="stat-points">
            <div className="flex items-center gap-3">
              <Trophy size={24} className="text-neutral" />
              <div>
                <p className="text-2xl font-heading text-neutral">{user?.stats?.total_points || 0}</p>
                <p className="text-xs text-text-secondary uppercase tracking-wider">Your Points</p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Active/Upcoming Games */}
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-heading text-lg">OPERATIONS</h2>
              {isAdmin && (
                <Link 
                  to="/admin/games/new"
                  className="glow-btn px-4 py-2 text-xs flex items-center gap-2"
                  data-testid="create-game-btn"
                >
                  <Plus size={16} />
                  NEW GAME
                </Link>
              )}
            </div>

            {loading ? (
              <div className="tactical-panel p-8 text-center text-text-secondary">
                <p>Loading operations...</p>
              </div>
            ) : displayGames.length === 0 ? (
              <div className="tactical-panel p-8 text-center">
                <GameController size={48} className="mx-auto mb-4 text-text-disabled" />
                <p className="text-text-secondary">No active or upcoming operations</p>
                {isAdmin && (
                  <Link to="/admin/games/new" className="glow-btn mt-4 inline-block px-4 py-2 text-xs">
                    Create First Game
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {displayGames.slice(0, 6).map((game) => (
                  <Link 
                    key={game.id} 
                    to={game.status === 'active' ? `/game/${game.id}` : `/games/${game.id}`}
                    className="tactical-panel p-4 block hover:border-primary/50 transition-colors"
                    data-testid={`game-card-${game.id}`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-xs uppercase font-heading ${getStatusColor(game.status)}`}>
                            {game.status}
                          </span>
                          <span className="text-text-disabled">•</span>
                          <span className="text-xs text-text-secondary">
                            {getGameTypeLabel(game.game_type)}
                          </span>
                        </div>
                        <h3 className="font-heading text-lg">{game.name}</h3>
                        <div className="flex items-center gap-4 mt-2 text-sm text-text-secondary">
                          <span className="flex items-center gap-1">
                            <Clock size={14} />
                            {formatDate(game.start_time)}
                          </span>
                          <span className="flex items-center gap-1">
                            <MapPin size={14} />
                            {game.duration_minutes}min
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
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
                          <div className="mt-2 flex gap-3 text-sm">
                            {Object.entries(game.scores || {}).map(([faction, score]) => (
                              <span key={faction} className={getFactionColor(faction).text}>
                                {faction}: {score}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </Link>
                ))}
                
                {/* Browse All Games Link */}
                <Link 
                  to="/games"
                  className="block text-center py-3 text-sm text-text-secondary hover:text-primary transition-colors border-t border-white/10 mt-2"
                  data-testid="browse-all-games-link"
                >
                  Browse All Games (including ended)
                </Link>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Team Section */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-heading text-lg">YOUR SQUAD</h2>
              </div>
              
              {user?.team_id ? (
                <Link 
                  to={`/teams/${user.team_id}`}
                  className="tactical-panel p-4 block hover:border-primary/50 transition-colors"
                  data-testid="my-team-card"
                >
                  <div className="flex items-center gap-3">
                    <Shield size={32} className="text-primary" />
                    <div>
                      <p className="font-heading text-primary">TEAM ACTIVE</p>
                      <p className="text-sm text-text-secondary">View Team Details</p>
                    </div>
                  </div>
                </Link>
              ) : (
                <div className="tactical-panel p-4">
                  <p className="text-text-secondary mb-4">You're not in a team yet.</p>
                  <div className="flex gap-2">
                    <Link to="/teams/create" className="glow-btn px-3 py-2 text-xs" data-testid="create-team-btn">
                      Create Team
                    </Link>
                    <Link to="/teams" className="glow-btn glow-btn-ally px-3 py-2 text-xs" data-testid="browse-teams-btn">
                      Browse Teams
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Actions */}
            <div>
              <h2 className="font-heading text-lg mb-4">QUICK ACTIONS</h2>
              <div className="space-y-2">
                <Link 
                  to="/games" 
                  className="tactical-panel p-3 flex items-center gap-3 hover:border-primary/50 transition-colors"
                  data-testid="browse-games-link"
                >
                  <GameController size={20} className="text-primary" />
                  <span>Browse All Games</span>
                </Link>
                <Link 
                  to="/teams" 
                  className="tactical-panel p-3 flex items-center gap-3 hover:border-primary/50 transition-colors"
                  data-testid="browse-teams-link"
                >
                  <Users size={20} className="text-ally" />
                  <span>View Teams</span>
                </Link>
                <Link 
                  to="/profile" 
                  className="tactical-panel p-3 flex items-center gap-3 hover:border-primary/50 transition-colors"
                  data-testid="profile-link"
                >
                  <Gear size={20} className="text-text-secondary" />
                  <span>Profile Settings</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
