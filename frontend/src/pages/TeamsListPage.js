import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { teamAPI } from '../lib/api';
import { 
  CaretLeft, 
  Users, 
  Plus, 
  Shield,
  MagnifyingGlass,
  UserPlus
} from '@phosphor-icons/react';

export default function TeamsListPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [joining, setJoining] = useState(null);

  useEffect(() => {
    fetchTeams();
  }, []);

  const fetchTeams = async () => {
    try {
      const res = await teamAPI.list();
      setTeams(res.data);
    } catch (err) {
      console.error('Failed to fetch teams:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinTeam = async (teamId) => {
    setJoining(teamId);
    try {
      await teamAPI.join(teamId);
      // Refresh user data
      window.location.reload();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to join team');
    } finally {
      setJoining(null);
    }
  };

  const filteredTeams = teams.filter(team => 
    team.name.toLowerCase().includes(search.toLowerCase()) ||
    team.tag.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-2 text-text-secondary hover:text-primary">
            <CaretLeft size={20} />
            <span className="text-sm">Dashboard</span>
          </Link>
          
          {!user?.team_id && (
            <Link to="/teams/create" className="glow-btn px-4 py-2 text-xs flex items-center gap-2">
              <Plus size={16} />
              CREATE TEAM
            </Link>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <h1 className="font-heading text-2xl flex items-center gap-3">
            <Users size={28} className="text-ally" />
            TEAMS
          </h1>
        </div>

        {/* Search */}
        <div className="relative max-w-md mb-6">
          <MagnifyingGlass size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-disabled" />
          <input
            type="text"
            placeholder="Search teams..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="tactical-input w-full pl-10"
            data-testid="search-teams-input"
          />
        </div>

        {/* User's current team */}
        {user?.team_id && (
          <div className="mb-6">
            <h2 className="font-heading text-sm text-text-secondary mb-3">YOUR TEAM</h2>
            <Link
              to={`/teams/${user.team_id}`}
              className="tactical-panel p-4 flex items-center gap-4 hover:border-primary/50 transition-colors"
              data-testid="my-team-card"
            >
              <Shield size={32} className="text-primary" />
              <div>
                <p className="font-heading text-primary">View Your Team</p>
                <p className="text-sm text-text-secondary">Manage members and details</p>
              </div>
            </Link>
          </div>
        )}

        {/* Teams List */}
        {loading ? (
          <div className="tactical-panel p-8 text-center text-text-secondary">
            <p>Loading teams...</p>
          </div>
        ) : filteredTeams.length === 0 ? (
          <div className="tactical-panel p-8 text-center">
            <Users size={48} className="mx-auto mb-4 text-text-disabled" />
            <p className="text-text-secondary">No teams found</p>
            {!user?.team_id && (
              <Link to="/teams/create" className="glow-btn mt-4 inline-block px-4 py-2 text-xs">
                Create First Team
              </Link>
            )}
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTeams.map((team) => (
              <div
                key={team.id}
                className="tactical-panel p-4"
                data-testid={`team-card-${team.id}`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <span className="text-xs text-primary font-mono">[{team.tag}]</span>
                    <h3 className="font-heading text-lg">{team.name}</h3>
                  </div>
                  <span className="text-xs text-text-secondary">
                    {team.member_ids?.length || 0} members
                  </span>
                </div>
                
                {team.description && (
                  <p className="text-sm text-text-secondary mb-4 line-clamp-2">
                    {team.description}
                  </p>
                )}

                <div className="flex gap-2">
                  <Link
                    to={`/teams/${team.id}`}
                    className="glow-btn glow-btn-ally flex-1 py-2 text-xs text-center"
                  >
                    VIEW
                  </Link>
                  {!user?.team_id && team.id !== user?.team_id && (
                    <button
                      onClick={() => handleJoinTeam(team.id)}
                      disabled={joining === team.id}
                      className="glow-btn flex-1 py-2 text-xs flex items-center justify-center gap-1"
                      data-testid={`join-team-${team.id}-btn`}
                    >
                      <UserPlus size={14} />
                      {joining === team.id ? '...' : 'JOIN'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
