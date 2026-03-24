import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { gameAPI, teamAPI } from '../lib/api';
import { formatDate, getGameTypeLabel, getStatusColor, getFactionColor, formatDuration } from '../lib/utils';
import { MapContainer, TileLayer, Marker, Circle, Polygon } from 'react-leaflet';
import L from 'leaflet';
import { 
  CaretLeft,
  Clock,
  MapPin,
  Users,
  Trophy,
  Play,
  UserPlus,
  Warning
} from '@phosphor-icons/react';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet marker icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

const poiIcon = L.divIcon({
  className: 'custom-marker',
  html: `<div style="width: 12px; height: 12px; background: #ffd23b; border: 2px solid white; border-radius: 50%; box-shadow: 0 0 10px #ffd23b;"></div>`,
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

export default function GameDetailPage() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  
  const [game, setGame] = useState(null);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);
  const [selectedFaction, setSelectedFaction] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    fetchData();
  }, [gameId]);

  const fetchData = async () => {
    try {
      const [gameRes, teamsRes] = await Promise.all([
        gameAPI.get(gameId),
        teamAPI.list(),
      ]);
      setGame(gameRes.data);
      setTeams(teamsRes.data);
      if (gameRes.data.factions?.length > 0) {
        setSelectedFaction(gameRes.data.factions[0]);
      }
    } catch (err) {
      console.error('Failed to fetch game:', err);
      setError('Game not found');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinGame = async () => {
    if (!selectedFaction) {
      setError('Please select a faction');
      return;
    }
    
    setJoining(true);
    setError('');
    
    try {
      await gameAPI.join(gameId, {
        team_id: user?.team_id || 'solo',
        faction: selectedFaction,
      });
      
      // If game is active, go to active game page
      if (game.status === 'active') {
        navigate(`/game/${gameId}`);
      } else {
        fetchData(); // Refresh to show joined status
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to join game');
    } finally {
      setJoining(false);
    }
  };

  const handleStartGame = async () => {
    try {
      await gameAPI.start(gameId);
      navigate(`/game/${gameId}`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to start game');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-text-secondary font-heading">LOADING...</p>
        </div>
      </div>
    );
  }

  if (!game) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Warning size={48} className="text-enemy mx-auto mb-4" />
          <p className="text-enemy mb-4">{error || 'Game not found'}</p>
          <Link to="/games" className="glow-btn px-4 py-2">
            Back to Games
          </Link>
        </div>
      </div>
    );
  }

  const isJoined = game.players && Object.keys(game.players).includes(user?.id);
  const myTeam = teams.find(t => t.id === user?.team_id);
  const mapCenter = [game.center_lat || 51.505, game.center_lng || -0.09];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/games" className="flex items-center gap-2 text-text-secondary hover:text-primary">
            <CaretLeft size={20} />
            <span className="text-sm">Back to Games</span>
          </Link>
          
          <div className={`px-3 py-1 text-xs font-heading uppercase ${getStatusColor(game.status)}`}>
            {game.status}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Game Info */}
          <div className="lg:col-span-2 space-y-6">
            {/* Title & Type */}
            <div>
              <p className="text-sm text-text-secondary mb-2">{getGameTypeLabel(game.game_type)}</p>
              <h1 className="font-heading text-3xl mb-2">{game.name}</h1>
              {game.description && (
                <p className="text-text-secondary">{game.description}</p>
              )}
            </div>

            {/* Map Preview */}
            <div className="tactical-panel overflow-hidden" style={{ height: '300px' }}>
              <MapContainer
                center={mapCenter}
                zoom={game.zoom_level || 15}
                className="h-full w-full"
                scrollWheelZoom={false}
              >
                <TileLayer
                  url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                  attribution='&copy; CARTO'
                />
                
                {/* Zones */}
                {game.zones?.map((zone) => (
                  <Polygon
                    key={zone.id}
                    positions={zone.points.map(p => [p.lat, p.lng])}
                    pathOptions={{
                      color: zone.faction === 'Alpha' ? '#3ba4ff' : '#ff3b3b',
                      fillOpacity: 0.2,
                    }}
                  />
                ))}
                
                {/* POIs */}
                {game.pois?.map((poi) => (
                  <React.Fragment key={poi.id}>
                    <Circle
                      center={[poi.lat, poi.lng]}
                      radius={poi.radius}
                      pathOptions={{ color: '#ffd23b', fillOpacity: 0.1 }}
                    />
                    <Marker position={[poi.lat, poi.lng]} icon={poiIcon} />
                  </React.Fragment>
                ))}
              </MapContainer>
            </div>

            {/* Game Details */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="tactical-panel p-4">
                <div className="flex items-center gap-3 text-text-secondary mb-2">
                  <Clock size={20} />
                  <span className="text-xs uppercase tracking-wider">Start Time</span>
                </div>
                <p className="font-heading">{formatDate(game.start_time)}</p>
              </div>
              
              <div className="tactical-panel p-4">
                <div className="flex items-center gap-3 text-text-secondary mb-2">
                  <MapPin size={20} />
                  <span className="text-xs uppercase tracking-wider">Duration</span>
                </div>
                <p className="font-heading">{formatDuration(game.duration_minutes)}</p>
              </div>
            </div>

            {/* Factions & Scores */}
            <div className="tactical-panel p-4">
              <h3 className="font-heading text-sm text-text-secondary mb-4 flex items-center gap-2">
                <Trophy size={18} />
                FACTIONS
              </h3>
              <div className="grid grid-cols-2 gap-4">
                {game.factions.map((faction) => {
                  const colors = getFactionColor(faction);
                  const factionTeams = game.teams?.[faction] || [];
                  return (
                    <div key={faction} className={`p-4 ${colors.bg} border ${colors.border}`}>
                      <h4 className={`font-heading text-lg ${colors.text}`}>{faction}</h4>
                      <p className="text-3xl font-heading mt-2">{game.scores?.[faction] || 0}</p>
                      <p className="text-xs text-text-secondary mt-2">
                        {factionTeams.length} team{factionTeams.length !== 1 ? 's' : ''} joined
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sidebar - Join/Actions */}
          <div className="space-y-6">
            {error && (
              <div className="p-3 bg-enemy/10 border border-enemy text-enemy text-sm">
                {error}
              </div>
            )}

            {/* Join Section */}
            {!isJoined && game.status !== 'ended' && (
              <div className="tactical-panel p-4">
                <h3 className="font-heading text-lg mb-4">JOIN OPERATION</h3>
                
                {/* Faction Selection */}
                <div className="mb-4">
                  <label className="tactical-label">Select Faction</label>
                  <div className="grid grid-cols-2 gap-2">
                    {game.factions.map((faction) => {
                      const colors = getFactionColor(faction);
                      const isSelected = selectedFaction === faction;
                      return (
                        <button
                          key={faction}
                          onClick={() => setSelectedFaction(faction)}
                          className={`p-3 border transition-colors ${
                            isSelected
                              ? `${colors.bg} ${colors.border} ${colors.text}`
                              : 'bg-panels border-white/10 text-text-secondary hover:border-white/30'
                          }`}
                          data-testid={`select-faction-${faction}-btn`}
                        >
                          <span className="font-heading">{faction}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Team Info */}
                <div className="mb-4 p-3 bg-background border border-white/10">
                  <p className="text-xs text-text-secondary mb-1">YOUR TEAM</p>
                  {myTeam ? (
                    <p className="font-heading text-primary">[{myTeam.tag}] {myTeam.name}</p>
                  ) : (
                    <p className="text-text-disabled">Solo Player</p>
                  )}
                </div>

                <button
                  onClick={handleJoinGame}
                  disabled={joining || !selectedFaction}
                  className="glow-btn w-full py-3 flex items-center justify-center gap-2 disabled:opacity-50"
                  data-testid="join-game-btn"
                >
                  <UserPlus size={20} />
                  {joining ? 'JOINING...' : 'JOIN OPERATION'}
                </button>
              </div>
            )}

            {/* Already Joined */}
            {isJoined && game.status !== 'ended' && (
              <div className="tactical-panel p-4">
                <div className="text-center mb-4">
                  <div className="w-12 h-12 mx-auto mb-3 bg-primary/20 border border-primary flex items-center justify-center">
                    <Users size={24} className="text-primary" />
                  </div>
                  <p className="text-primary font-heading">YOU ARE DEPLOYED</p>
                  <p className="text-sm text-text-secondary mt-1">
                    Faction: {game.players?.[user?.id]?.faction}
                  </p>
                </div>
                
                {game.status === 'active' && (
                  <Link
                    to={`/game/${gameId}`}
                    className="glow-btn w-full py-3 flex items-center justify-center gap-2"
                    data-testid="enter-game-btn"
                  >
                    <Play size={20} />
                    ENTER BATTLEFIELD
                  </Link>
                )}
                
                {game.status === 'scheduled' && (
                  <p className="text-center text-text-secondary text-sm">
                    Waiting for game to start...
                  </p>
                )}
              </div>
            )}

            {/* Admin Controls */}
            {isAdmin && game.status === 'scheduled' && (
              <div className="tactical-panel p-4">
                <h3 className="font-heading text-sm text-text-secondary mb-4">ADMIN CONTROLS</h3>
                <button
                  onClick={handleStartGame}
                  className="glow-btn w-full py-3 flex items-center justify-center gap-2"
                  data-testid="start-game-btn"
                >
                  <Play size={20} />
                  START GAME
                </button>
                <Link
                  to={`/admin/games/${gameId}/edit`}
                  className="glow-btn glow-btn-ally w-full py-3 mt-2 flex items-center justify-center gap-2"
                >
                  EDIT GAME
                </Link>
              </div>
            )}

            {/* Game Rules */}
            <div className="tactical-panel p-4">
              <h3 className="font-heading text-sm text-text-secondary mb-3">RULES</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-text-secondary">Respawn Time</span>
                  <span>{game.respawn_time_seconds}s</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Objective Points</span>
                  <span>{game.scoring_rules?.objective || 100}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-secondary">Zone Control/min</span>
                  <span>{game.scoring_rules?.zone_per_minute || 10}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
