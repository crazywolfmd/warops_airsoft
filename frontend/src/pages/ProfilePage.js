import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../lib/api';
import { 
  CaretLeft,
  User,
  Trophy,
  Target,
  GameController
} from '@phosphor-icons/react';

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [callsign, setCallsign] = useState(user?.callsign || '');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!callsign.trim()) return;

    setLoading(true);
    setSuccess(false);

    try {
      const res = await authAPI.updateProfile({ callsign });
      updateUser(res.data);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <Link to="/dashboard" className="flex items-center gap-2 text-text-secondary hover:text-primary">
            <CaretLeft size={20} />
            <span className="text-sm">Dashboard</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-4 py-6">
        {/* Profile Card */}
        <div className="tactical-panel p-6 mb-6">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-16 h-16 bg-primary/20 border border-primary flex items-center justify-center">
              <User size={32} className="text-primary" />
            </div>
            <div>
              <h1 className="font-heading text-2xl">{user?.callsign}</h1>
              <p className="text-text-secondary">{user?.email}</p>
              <span className="text-xs text-primary uppercase">{user?.role}</span>
            </div>
          </div>

          {/* Edit Form */}
          <form onSubmit={handleSubmit}>
            <label className="tactical-label">Callsign</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={callsign}
                onChange={(e) => setCallsign(e.target.value)}
                className="tactical-input flex-1"
                placeholder="Enter callsign"
                data-testid="profile-callsign-input"
              />
              <button
                type="submit"
                disabled={loading}
                className="glow-btn px-6 text-sm disabled:opacity-50"
                data-testid="update-profile-btn"
              >
                {loading ? '...' : 'UPDATE'}
              </button>
            </div>
            {success && (
              <p className="text-primary text-sm mt-2">Profile updated!</p>
            )}
          </form>
        </div>

        {/* Stats */}
        <div className="tactical-panel p-6">
          <h2 className="font-heading text-lg mb-4">STATISTICS</h2>
          <div className="grid grid-cols-3 gap-4">
            <div className="text-center p-4 bg-background border border-white/10">
              <GameController size={24} className="mx-auto mb-2 text-primary" />
              <p className="text-2xl font-heading">{user?.stats?.games_played || 0}</p>
              <p className="text-xs text-text-secondary">Games Played</p>
            </div>
            <div className="text-center p-4 bg-background border border-white/10">
              <Target size={24} className="mx-auto mb-2 text-ally" />
              <p className="text-2xl font-heading">{user?.stats?.objectives_completed || 0}</p>
              <p className="text-xs text-text-secondary">Objectives</p>
            </div>
            <div className="text-center p-4 bg-background border border-white/10">
              <Trophy size={24} className="mx-auto mb-2 text-neutral" />
              <p className="text-2xl font-heading">{user?.stats?.total_points || 0}</p>
              <p className="text-xs text-text-secondary">Total Points</p>
            </div>
          </div>
        </div>

        {/* Account Info */}
        <div className="tactical-panel p-6 mt-6">
          <h2 className="font-heading text-lg mb-4">ACCOUNT</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-white/10">
              <span className="text-text-secondary">User ID</span>
              <span className="font-mono text-xs">{user?.id?.slice(0, 8)}...</span>
            </div>
            <div className="flex justify-between py-2 border-b border-white/10">
              <span className="text-text-secondary">Role</span>
              <span className="text-primary uppercase">{user?.role}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-white/10">
              <span className="text-text-secondary">Team</span>
              {user?.team_id ? (
                <Link to={`/teams/${user.team_id}`} className="text-ally hover:underline">
                  View Team
                </Link>
              ) : (
                <span className="text-text-disabled">No team</span>
              )}
            </div>
            <div className="flex justify-between py-2">
              <span className="text-text-secondary">Member Since</span>
              <span>{user?.created_at ? new Date(user.created_at).toLocaleDateString() : 'N/A'}</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
