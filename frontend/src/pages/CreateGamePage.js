import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { gameAPI } from '../lib/api';
import { 
  CaretLeft,
  GameController,
  MapPin,
  Clock,
  Target
} from '@phosphor-icons/react';

export default function CreateGamePage() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    game_type: 'domination',
    start_time: '',
    duration_minutes: 60,
    factions: ['Alpha', 'Bravo'],
    respawn_time_seconds: 30,
    center_lat: 51.505,
    center_lng: -0.09,
    zoom_level: 16,
  });
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (!isAdmin) {
      navigate('/dashboard');
    }
  }, [isAdmin, navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'duration_minutes' || name === 'respawn_time_seconds' || name === 'zoom_level'
        ? parseInt(value) || 0
        : name === 'center_lat' || name === 'center_lng'
        ? parseFloat(value) || 0
        : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.name.trim() || !formData.start_time) {
      setError('Name and start time are required');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const res = await gameAPI.create({
        ...formData,
        start_time: new Date(formData.start_time).toISOString(),
      });
      navigate(`/admin/games/${res.data.id}/edit`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to create game');
    } finally {
      setLoading(false);
    }
  };

  const gameTypes = [
    { value: 'ctf', label: 'Capture The Flag', description: 'Teams capture enemy flag' },
    { value: 'domination', label: 'Domination', description: 'Teams control zones over time' },
    { value: 'attack_defend', label: 'Attack / Defend', description: 'One faction attacks, another defends' },
    { value: 'sector_control', label: 'Sector Control', description: 'Capture sectors progressively, points multiply!' },
    { value: 'custom', label: 'Custom Scenario', description: 'Define custom rules' },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <Link to="/admin" className="flex items-center gap-2 text-text-secondary hover:text-primary">
            <CaretLeft size={20} />
            <span className="text-sm">Back to Admin</span>
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-4 py-6">
        <div className="tactical-panel p-6">
          <div className="flex items-center gap-3 mb-6">
            <GameController size={32} className="text-primary" />
            <h1 className="font-heading text-2xl">CREATE OPERATION</h1>
          </div>

          {error && (
            <div className="mb-4 p-3 bg-enemy/10 border border-enemy text-enemy text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Basic Info */}
            <div className="space-y-4">
              <h2 className="font-heading text-sm text-text-secondary border-b border-white/10 pb-2">
                BASIC INFO
              </h2>
              
              <div>
                <label className="tactical-label">Operation Name</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  className="tactical-input w-full"
                  placeholder="Operation Thunderstrike"
                  data-testid="game-name-input"
                />
              </div>

              <div>
                <label className="tactical-label">Description</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  className="tactical-input w-full h-24 resize-none"
                  placeholder="Mission briefing..."
                  data-testid="game-description-input"
                />
              </div>

              <div>
                <label className="tactical-label">Game Type</label>
                <select
                  name="game_type"
                  value={formData.game_type}
                  onChange={handleChange}
                  className="tactical-input w-full"
                  data-testid="game-type-select"
                >
                  {gameTypes.map(type => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
                <p className="text-xs text-text-disabled mt-1">
                  {gameTypes.find(t => t.value === formData.game_type)?.description}
                </p>
                
                {formData.game_type === 'sector_control' && (
                  <div className="mt-3 p-3 bg-background border border-neutral/30">
                    <p className="text-xs text-neutral font-heading mb-2">SECTOR CONTROL INFO</p>
                    <p className="text-xs text-text-secondary">
                      Map is divided into sectors. Teams start on opposite sides and progress by capturing 
                      sectors. Each minute a captured sector awards base points × multiplier. 
                      Configure sectors in the Map Editor after creating the game.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Timing */}
            <div className="space-y-4">
              <h2 className="font-heading text-sm text-text-secondary border-b border-white/10 pb-2 flex items-center gap-2">
                <Clock size={16} />
                TIMING
              </h2>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="tactical-label">Start Time</label>
                  <input
                    type="datetime-local"
                    name="start_time"
                    value={formData.start_time}
                    onChange={handleChange}
                    className="tactical-input w-full"
                    data-testid="game-start-time-input"
                  />
                </div>
                <div>
                  <label className="tactical-label">Duration (minutes)</label>
                  <input
                    type="number"
                    name="duration_minutes"
                    value={formData.duration_minutes}
                    onChange={handleChange}
                    className="tactical-input w-full"
                    min={10}
                    max={480}
                    data-testid="game-duration-input"
                  />
                </div>
              </div>

              <div>
                <label className="tactical-label">Respawn Time (seconds)</label>
                <input
                  type="number"
                  name="respawn_time_seconds"
                  value={formData.respawn_time_seconds}
                  onChange={handleChange}
                  className="tactical-input w-full"
                  min={0}
                  max={300}
                  data-testid="game-respawn-input"
                />
              </div>
            </div>

            {/* Location */}
            <div className="space-y-4">
              <h2 className="font-heading text-sm text-text-secondary border-b border-white/10 pb-2 flex items-center gap-2">
                <MapPin size={16} />
                MAP CENTER
              </h2>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="tactical-label">Latitude</label>
                  <input
                    type="number"
                    name="center_lat"
                    value={formData.center_lat}
                    onChange={handleChange}
                    className="tactical-input w-full"
                    step="0.0001"
                    data-testid="game-lat-input"
                  />
                </div>
                <div>
                  <label className="tactical-label">Longitude</label>
                  <input
                    type="number"
                    name="center_lng"
                    value={formData.center_lng}
                    onChange={handleChange}
                    className="tactical-input w-full"
                    step="0.0001"
                    data-testid="game-lng-input"
                  />
                </div>
              </div>
              
              <p className="text-xs text-text-disabled">
                Tip: Right-click on Google Maps to copy coordinates
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="glow-btn w-full py-3 text-sm font-semibold disabled:opacity-50"
              data-testid="create-game-submit-btn"
            >
              {loading ? 'CREATING...' : 'CREATE OPERATION'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
