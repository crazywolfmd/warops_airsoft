import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { gameAPI, missionAPI, supportAPI, mapAPI } from '../lib/api';
import { formatCountdown, getFactionColor } from '../lib/utils';
import { MapContainer, TileLayer, Marker, Circle, Polygon, useMapEvents, Popup } from 'react-leaflet';
import L from 'leaflet';
import { 
  CaretLeft,
  Play,
  Pause,
  Stop,
  Broadcast,
  Target,
  MapPin,
  Users,
  Trophy,
  Plus,
  Package,
  FirstAidKit,
  Check,
  X,
  Warning
} from '@phosphor-icons/react';
import 'leaflet/dist/leaflet.css';

// Custom icons
const createPlayerIcon = (color) => L.divIcon({
  className: 'custom-marker',
  html: `<div style="width: 14px; height: 14px; background: ${color}; border: 2px solid white; border-radius: 50%; box-shadow: 0 0 8px ${color};"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

const poiIcon = L.divIcon({
  className: 'custom-marker',
  html: `<div style="width: 12px; height: 12px; background: #ffd23b; border: 2px solid white; border-radius: 50%;"></div>`,
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

// Click handler component for map
function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click: (e) => onMapClick(e.latlng),
  });
  return null;
}

export default function AdminCommandPage() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  
  const [gameState, setGameState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  
  // Forms
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastFaction, setBroadcastFaction] = useState('');
  const [missionForm, setMissionForm] = useState({ title: '', description: '', faction: '', points: 100 });
  const [poiForm, setPoiForm] = useState({ type: 'objective', name: '', lat: 0, lng: 0, radius: 15 });

  useEffect(() => {
    if (!isAdmin) {
      navigate('/dashboard');
      return;
    }
    fetchGameState();
    const interval = setInterval(fetchGameState, 3000);
    return () => clearInterval(interval);
  }, [isAdmin, gameId, navigate]);

  const fetchGameState = async () => {
    try {
      const res = await gameAPI.getAdminState(gameId);
      setGameState(res.data);
    } catch (err) {
      console.error('Failed to fetch game state:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGameAction = async (action) => {
    try {
      if (action === 'start') await gameAPI.start(gameId);
      else if (action === 'pause') await gameAPI.pause(gameId);
      else if (action === 'resume') await gameAPI.resume(gameId);
      else if (action === 'end') {
        if (!window.confirm('End this game?')) return;
        await gameAPI.end(gameId);
      }
      fetchGameState();
    } catch (err) {
      alert(err.response?.data?.detail || 'Action failed');
    }
  };

  const handleBroadcast = async () => {
    if (!broadcastText.trim()) return;
    try {
      await gameAPI.broadcast(gameId, { 
        text: broadcastText, 
        faction: broadcastFaction || null 
      });
      setBroadcastText('');
      setBroadcastFaction('');
    } catch (err) {
      alert('Broadcast failed');
    }
  };

  const handleCreateMission = async () => {
    if (!missionForm.title.trim()) return;
    try {
      await missionAPI.create(gameId, {
        game_id: gameId,
        ...missionForm,
        faction: missionForm.faction || null,
        objective_type: 'capture',
      });
      setMissionForm({ title: '', description: '', faction: '', points: 100 });
      fetchGameState();
    } catch (err) {
      alert('Failed to create mission');
    }
  };

  const handleAddPOI = async () => {
    if (!poiForm.name.trim() || !poiForm.lat || !poiForm.lng) return;
    try {
      await mapAPI.addPOI(gameId, poiForm);
      setPoiForm({ type: 'objective', name: '', lat: 0, lng: 0, radius: 15 });
      fetchGameState();
    } catch (err) {
      alert('Failed to add POI');
    }
  };

  const handleMapClick = (latlng) => {
    setPoiForm(prev => ({ ...prev, lat: latlng.lat, lng: latlng.lng }));
  };

  const handleSupplyDrop = async () => {
    if (!poiForm.lat || !poiForm.lng) {
      alert('Click on map to select location first');
      return;
    }
    try {
      await gameAPI.spawnSupplyDrop(gameId, { lat: poiForm.lat, lng: poiForm.lng });
      fetchGameState();
    } catch (err) {
      alert('Failed to spawn supply drop');
    }
  };

  const handleRespondSupport = async (supportId, status) => {
    try {
      await supportAPI.respond(supportId, { status, message: 'Acknowledged' });
      fetchGameState();
    } catch (err) {
      alert('Failed to respond');
    }
  };

  if (loading || !gameState) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-16 h-16 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const { status, scores, pois, zones, players_full, events, all_missions, all_support, factions } = gameState;
  const mapCenter = [gameState.center_lat || 51.505, gameState.center_lng || -0.09];
  const pendingSupport = all_support?.filter(s => s.status === 'pending') || [];

  return (
    <div className="min-h-screen bg-background" data-testid="admin-command-page">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-full mx-auto px-4 py-2 flex items-center justify-between">
          <Link to="/admin" className="flex items-center gap-2 text-text-secondary hover:text-primary">
            <CaretLeft size={20} />
            <span className="text-sm">Admin</span>
          </Link>
          
          <h1 className="font-heading text-lg">{gameState.name}</h1>
          
          <div className="flex items-center gap-2">
            <span className={`px-3 py-1 text-xs font-heading ${status === 'active' ? 'text-primary' : 'text-neutral'}`}>
              {status?.toUpperCase()}
            </span>
            {status === 'scheduled' && (
              <button onClick={() => handleGameAction('start')} className="glow-btn px-3 py-1 text-xs" data-testid="start-game-btn">
                <Play size={14} />
              </button>
            )}
            {status === 'active' && (
              <>
                <button onClick={() => handleGameAction('pause')} className="glow-btn glow-btn-ally px-3 py-1 text-xs">
                  <Pause size={14} />
                </button>
                <button onClick={() => handleGameAction('end')} className="glow-btn glow-btn-danger px-3 py-1 text-xs">
                  <Stop size={14} />
                </button>
              </>
            )}
            {status === 'paused' && (
              <>
                <button onClick={() => handleGameAction('resume')} className="glow-btn px-3 py-1 text-xs">
                  <Play size={14} />
                </button>
                <button onClick={() => handleGameAction('end')} className="glow-btn glow-btn-danger px-3 py-1 text-xs">
                  <Stop size={14} />
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="flex h-[calc(100vh-48px)]">
        {/* Map */}
        <div className="flex-1 relative">
          <MapContainer center={mapCenter} zoom={16} className="h-full w-full">
            <TileLayer
              url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
              attribution='&copy; CARTO'
            />
            <MapClickHandler onMapClick={handleMapClick} />
            
            {/* Zones */}
            {zones?.map((zone) => (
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
            {pois?.map((poi) => (
              <React.Fragment key={poi.id}>
                <Circle
                  center={[poi.lat, poi.lng]}
                  radius={poi.radius}
                  pathOptions={{ color: '#ffd23b', fillOpacity: 0.1 }}
                />
                <Marker position={[poi.lat, poi.lng]} icon={poiIcon}>
                  <Popup>{poi.name} ({poi.type})</Popup>
                </Marker>
              </React.Fragment>
            ))}
            
            {/* Players */}
            {players_full?.map((player) => {
              if (!player.lat || !player.lng) return null;
              const color = player.faction === 'Alpha' ? '#3ba4ff' : '#ff3b3b';
              return (
                <Marker
                  key={player.user_id}
                  position={[player.lat, player.lng]}
                  icon={createPlayerIcon(color)}
                >
                  <Popup>
                    <strong>{player.callsign}</strong><br/>
                    {player.faction} - {player.status}
                  </Popup>
                </Marker>
              );
            })}
            
            {/* Click marker */}
            {poiForm.lat && poiForm.lng && poiForm.lat !== 0 && (
              <Circle
                center={[poiForm.lat, poiForm.lng]}
                radius={poiForm.radius}
                pathOptions={{ color: '#00ff9c', fillOpacity: 0.3 }}
              />
            )}
          </MapContainer>
          
          {/* Scores overlay */}
          <div className="absolute top-4 left-4 z-[1000]">
            <div className="tactical-panel p-3 bg-panels/90 backdrop-blur">
              <h3 className="font-heading text-xs text-text-secondary mb-2">SCORE</h3>
              <div className="flex gap-4">
                {Object.entries(scores || {}).map(([faction, score]) => {
                  const colors = getFactionColor(faction);
                  return (
                    <div key={faction} className="text-center">
                      <p className={`font-heading text-2xl ${colors.text}`}>{score}</p>
                      <p className="text-xs text-text-secondary">{faction}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          
          {/* Players count overlay */}
          <div className="absolute top-4 right-4 z-[1000]">
            <div className="tactical-panel p-3 bg-panels/90 backdrop-blur">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-ally" />
                <span className="text-sm">{players_full?.length || 0} Players</span>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="w-96 bg-panels border-l border-white/10 flex flex-col">
          {/* Tabs */}
          <div className="flex border-b border-white/10">
            {['overview', 'missions', 'map', 'support'].map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`flex-1 py-3 text-xs uppercase font-heading transition-colors ${
                  activeTab === tab ? 'text-primary border-b-2 border-primary' : 'text-text-secondary'
                }`}
              >
                {tab}
                {tab === 'support' && pendingSupport.length > 0 && (
                  <span className="ml-1 px-1 bg-enemy text-white text-xs rounded-full">
                    {pendingSupport.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {activeTab === 'overview' && (
              <div className="space-y-4">
                {/* Broadcast */}
                <div>
                  <h3 className="font-heading text-sm mb-2 flex items-center gap-2">
                    <Broadcast size={16} className="text-primary" />
                    BROADCAST
                  </h3>
                  <textarea
                    value={broadcastText}
                    onChange={(e) => setBroadcastText(e.target.value)}
                    placeholder="Message to players..."
                    className="tactical-input w-full h-20 resize-none text-sm"
                    data-testid="broadcast-input"
                  />
                  <div className="flex gap-2 mt-2">
                    <select
                      value={broadcastFaction}
                      onChange={(e) => setBroadcastFaction(e.target.value)}
                      className="tactical-input flex-1 text-sm"
                    >
                      <option value="">All Factions</option>
                      {factions?.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                    <button 
                      onClick={handleBroadcast}
                      className="glow-btn px-4 text-xs"
                      data-testid="send-broadcast-btn"
                    >
                      SEND
                    </button>
                  </div>
                </div>

                {/* Recent Events */}
                <div>
                  <h3 className="font-heading text-sm mb-2">RECENT EVENTS</h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {events?.slice(0, 10).map((event) => (
                      <div key={event.id} className="text-xs p-2 bg-background border border-white/10">
                        <span className="text-primary">{event.type}</span>
                        {event.message && <span className="text-text-secondary ml-2">{event.message}</span>}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Players */}
                <div>
                  <h3 className="font-heading text-sm mb-2">PLAYERS</h3>
                  <div className="space-y-1 max-h-48 overflow-y-auto">
                    {players_full?.map((player) => {
                      const colors = getFactionColor(player.faction);
                      return (
                        <div key={player.user_id} className="text-xs p-2 bg-background border border-white/10 flex justify-between">
                          <span className={colors.text}>{player.callsign}</span>
                          <span className="text-text-secondary">{player.status}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'missions' && (
              <div className="space-y-4">
                <h3 className="font-heading text-sm flex items-center gap-2">
                  <Target size={16} className="text-neutral" />
                  CREATE MISSION
                </h3>
                <input
                  value={missionForm.title}
                  onChange={(e) => setMissionForm(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="Mission title"
                  className="tactical-input w-full text-sm"
                  data-testid="mission-title-input"
                />
                <textarea
                  value={missionForm.description}
                  onChange={(e) => setMissionForm(prev => ({ ...prev, description: e.target.value }))}
                  placeholder="Description"
                  className="tactical-input w-full h-16 resize-none text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={missionForm.faction}
                    onChange={(e) => setMissionForm(prev => ({ ...prev, faction: e.target.value }))}
                    className="tactical-input text-sm"
                  >
                    <option value="">All Factions</option>
                    {factions?.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                  <input
                    type="number"
                    value={missionForm.points}
                    onChange={(e) => setMissionForm(prev => ({ ...prev, points: parseInt(e.target.value) || 0 }))}
                    placeholder="Points"
                    className="tactical-input text-sm"
                  />
                </div>
                <button onClick={handleCreateMission} className="glow-btn w-full py-2 text-xs" data-testid="create-mission-btn">
                  CREATE MISSION
                </button>

                <div className="border-t border-white/10 pt-4">
                  <h3 className="font-heading text-sm mb-2">ACTIVE MISSIONS</h3>
                  <div className="space-y-2">
                    {all_missions?.filter(m => m.status === 'active').map((mission) => (
                      <div key={mission.id} className="p-2 bg-background border border-white/10">
                        <p className="font-heading text-sm">{mission.title}</p>
                        <p className="text-xs text-text-secondary">{mission.description}</p>
                        <div className="flex justify-between mt-1">
                          <span className="text-xs text-neutral">{mission.points} pts</span>
                          <button
                            onClick={async () => {
                              await missionAPI.complete(mission.id);
                              fetchGameState();
                            }}
                            className="text-xs text-primary hover:underline"
                          >
                            Complete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'map' && (
              <div className="space-y-4">
                <h3 className="font-heading text-sm flex items-center gap-2">
                  <MapPin size={16} className="text-neutral" />
                  ADD POI
                </h3>
                <p className="text-xs text-text-secondary">Click on map to select location</p>
                
                <select
                  value={poiForm.type}
                  onChange={(e) => setPoiForm(prev => ({ ...prev, type: e.target.value }))}
                  className="tactical-input w-full text-sm"
                >
                  <option value="objective">Objective</option>
                  <option value="flag">Flag</option>
                  <option value="domination">Domination Point</option>
                  <option value="respawn">Respawn</option>
                  <option value="bomb_site">Bomb Site</option>
                </select>
                
                <input
                  value={poiForm.name}
                  onChange={(e) => setPoiForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="POI name"
                  className="tactical-input w-full text-sm"
                  data-testid="poi-name-input"
                />
                
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={poiForm.lat || ''}
                    onChange={(e) => setPoiForm(prev => ({ ...prev, lat: parseFloat(e.target.value) }))}
                    placeholder="Latitude"
                    className="tactical-input text-sm"
                    step="0.0001"
                  />
                  <input
                    type="number"
                    value={poiForm.lng || ''}
                    onChange={(e) => setPoiForm(prev => ({ ...prev, lng: parseFloat(e.target.value) }))}
                    placeholder="Longitude"
                    className="tactical-input text-sm"
                    step="0.0001"
                  />
                </div>
                
                <div>
                  <label className="text-xs text-text-secondary">Radius (m)</label>
                  <input
                    type="number"
                    value={poiForm.radius}
                    onChange={(e) => setPoiForm(prev => ({ ...prev, radius: parseInt(e.target.value) || 10 }))}
                    className="tactical-input w-full text-sm"
                    min={5}
                    max={100}
                  />
                </div>
                
                <button onClick={handleAddPOI} className="glow-btn w-full py-2 text-xs" data-testid="add-poi-btn">
                  ADD POI
                </button>
                
                <div className="border-t border-white/10 pt-4">
                  <button onClick={handleSupplyDrop} className="glow-btn glow-btn-ally w-full py-2 text-xs flex items-center justify-center gap-2">
                    <Package size={16} />
                    SPAWN SUPPLY DROP
                  </button>
                </div>

                <div className="border-t border-white/10 pt-4">
                  <h3 className="font-heading text-sm mb-2">CURRENT POIS</h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {pois?.map((poi) => (
                      <div key={poi.id} className="p-2 bg-background border border-white/10 flex justify-between items-center">
                        <div>
                          <p className="text-sm">{poi.name}</p>
                          <p className="text-xs text-text-secondary">{poi.type}</p>
                        </div>
                        <button
                          onClick={async () => {
                            await mapAPI.removePOI(gameId, poi.id);
                            fetchGameState();
                          }}
                          className="text-enemy hover:text-red-400"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'support' && (
              <div className="space-y-4">
                <h3 className="font-heading text-sm flex items-center gap-2">
                  <FirstAidKit size={16} className="text-enemy" />
                  SUPPORT REQUESTS ({pendingSupport.length})
                </h3>
                
                {pendingSupport.length === 0 ? (
                  <p className="text-text-secondary text-sm">No pending requests</p>
                ) : (
                  <div className="space-y-2">
                    {pendingSupport.map((req) => {
                      const colors = getFactionColor(req.faction);
                      return (
                        <div key={req.id} className={`p-3 bg-background border ${colors.border}`}>
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <span className={`text-xs uppercase font-heading ${colors.text}`}>
                                {req.request_type}
                              </span>
                              <p className="text-sm font-semibold">{req.callsign}</p>
                            </div>
                            <span className={`text-xs ${colors.text}`}>{req.faction}</span>
                          </div>
                          {req.message && <p className="text-xs text-text-secondary mb-2">{req.message}</p>}
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleRespondSupport(req.id, 'acknowledged')}
                              className="glow-btn flex-1 py-1 text-xs flex items-center justify-center gap-1"
                            >
                              <Check size={14} />
                              ACK
                            </button>
                            <button
                              onClick={() => handleRespondSupport(req.id, 'denied')}
                              className="glow-btn glow-btn-danger flex-1 py-1 text-xs flex items-center justify-center gap-1"
                            >
                              <X size={14} />
                              DENY
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
