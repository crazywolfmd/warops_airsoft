import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { teamAPI } from '../lib/api';
import { CaretLeft, Shield } from '@phosphor-icons/react';

export default function CreateTeamPage() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!name.trim() || !tag.trim()) {
      setError('Name and tag are required');
      return;
    }
    
    if (tag.length < 2 || tag.length > 5) {
      setError('Tag must be 2-5 characters');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await teamAPI.create({ name, tag, description });
      updateUser({ team_id: res.data.id, role: 'team_leader' });
      navigate(`/teams/${res.data.id}`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create team');
    } finally {
      setLoading(false);
    }
  };

  if (user?.team_id) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="tactical-panel p-6 max-w-md text-center">
          <Shield size={48} className="mx-auto mb-4 text-primary" />
          <h2 className="font-heading text-xl mb-2">Already in a Team</h2>
          <p className="text-text-secondary mb-4">You must leave your current team before creating a new one.</p>
          <Link to={`/teams/${user.team_id}`} className="glow-btn px-4 py-2">
            View Your Team
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <Link to="/teams" className="flex items-center gap-2 text-text-secondary hover:text-primary">
            <CaretLeft size={20} />
            <span className="text-sm">Back to Teams</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-lg mx-auto px-4 py-8">
        <div className="tactical-panel p-6">
          <div className="flex items-center gap-3 mb-6">
            <Shield size={32} className="text-primary" />
            <h1 className="font-heading text-2xl">CREATE TEAM</h1>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-enemy/10 border border-enemy text-enemy text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="tactical-label">Team Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="tactical-input w-full"
                placeholder="Enter team name"
                maxLength={50}
                data-testid="team-name-input"
              />
            </div>

            <div>
              <label className="tactical-label">Team Tag (2-5 chars)</label>
              <input
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value.toUpperCase())}
                className="tactical-input w-full font-mono"
                placeholder="GRM"
                maxLength={5}
                data-testid="team-tag-input"
              />
              <p className="text-xs text-text-disabled mt-1">
                Displayed as [{tag || 'TAG'}] before player names
              </p>
            </div>

            <div>
              <label className="tactical-label">Description (Optional)</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="tactical-input w-full h-24 resize-none"
                placeholder="Team description..."
                maxLength={500}
                data-testid="team-description-input"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="glow-btn w-full py-3 text-sm font-semibold disabled:opacity-50"
              data-testid="create-team-submit-btn"
            >
              {loading ? 'CREATING...' : 'CREATE TEAM'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
