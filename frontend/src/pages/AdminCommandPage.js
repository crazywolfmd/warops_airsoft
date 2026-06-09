import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { gameAPI, missionAPI, supportAPI, mapAPI, analyticsAPI } from '../lib/api';
import { formatCountdown, getFactionColor } from '../lib/utils';
import { MapContainer, TileLayer, Marker, Circle, Polygon, useMapEvents, Popup, Polyline } from 'react-leaflet';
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
  Warning,
  Polygon as PolygonIcon,
  Trash,
  PencilSimple,
  Stack,
  MapTrifold,
  Bandaids,
  ShoppingCart,
  Gear,
  ChartLine,
  CurrencyDollar,
  Lightning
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

// Map layers
const MAP_LAYERS = {
  dark: { name: 'Tactical', url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' },
  satellite: { name: 'Satellite', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}' },
  street: { name: 'Street', url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png' }
};

// Click handler for map
function MapClickHandler({ onMapClick, isDrawing, drawingPoints, setDrawingPoints }) {
  useMapEvents({
    click: (e) => {
      if (isDrawing) {
        setDrawingPoints(prev => [...prev, { lat: e.latlng.lat, lng: e.latlng.lng }]);
      } else {
        onMapClick(e.latlng);
      }
    },
  });
  return null;
}

export default function AdminCommandPage() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { isAdmin, user } = useAuth();
  
  const [gameState, setGameState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [mapLayer, setMapLayer] = useState('dark');
  
  // Zone drawing state
  const [isDrawingZone, setIsDrawingZone] = useState(false);
  const [drawingPoints, setDrawingPoints] = useState([]);
  
  // Forms
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastFaction, setBroadcastFaction] = useState('');
  const [missionForm, setMissionForm] = useState({ title: '', description: '', faction: '', points: 100 });
  const [poiForm, setPoiForm] = useState({ type: 'objective', name: '', lat: 0, lng: 0, radius: 15 });
  const [zoneForm, setZoneForm] = useState({ 
    name: '', 
    zone_type: 'capture', 
    faction: '',
    sector_index: 0,
    base_points: 10,
    multiplier: 1.0
  });

  // Player management
  const [players, setPlayers] = useState([]);
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  
  // Purchasable perks settings
  const [purchasablePerks, setPurchasablePerks] = useState({
    med_kit: true,
    artillery: true,
    emp: false,
    spy: false
  });

  // Game analytics
  const [gameAnalytics, setGameAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  
  // Delete confirmation
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const scoringInterval = useRef(null);

  useEffect(() => {
    if (!isAdmin) {
      navigate('/dashboard');
      return;
    }
    fetchGameState();
    const interval = setInterval(fetchGameState, 3000);
    return () => {
      clearInterval(interval);
      if (scoringInterval.current) clearInterval(scoringInterval.current);
    };
  }, [isAdmin, gameId, navigate]);

  const fetchGameState = async () => {
    try {
      const res = await gameAPI.getAdminState(gameId);
      setGameState(res.data);
      
      // Update purchasable perks from game state
      if (res.data.purchasable_perks) {
        setPurchasablePerks(res.data.purchasable_perks);
      }
      
      // Start sector scoring interval for active sector_control games
      if (res.data.status === 'active' && res.data.game_type === 'sector_control' && !scoringInterval.current) {
        scoringInterval.current = setInterval(async () => {
          try {
            await gameAPI.calculateSectorScores(gameId);
          } catch (err) {
            console.error('Sector scoring failed:', err);
          }
        }, 60000); // Every minute
      }
    } catch (err) {
      console.error('Failed to fetch game state:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch players list
  const fetchPlayers = async () => {
    setLoadingPlayers(true);
    try {
      const res = await gameAPI.getPlayers(gameId);
      setPlayers(res.data);
    } catch (err) {
      console.error('Failed to fetch players:', err);
    } finally {
      setLoadingPlayers(false);
    }
  };

  // Toggle medic status
  const handleToggleMedic = async (playerId, currentStatus) => {
    try {
      await gameAPI.assignMedic(gameId, { player_id: playerId, is_medic: !currentStatus });
      fetchPlayers();
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to update medic status');
    }
  };

  // Update purchasable perks
  const handleUpdatePurchasablePerks = async () => {
    try {
      await gameAPI.updatePurchasablePerks(gameId, { purchasable_perks: purchasablePerks });
      alert('Perk settings saved!');
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to update settings');
    }
  };

  // Fetch game analytics
  const fetchGameAnalytics = async () => {
    setLoadingAnalytics(true);
    try {
      const res = await analyticsAPI.getGameAnalytics(gameId);
      setGameAnalytics(res.data);
    } catch (err) {
      console.error('Failed to fetch game analytics:', err);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  // Delete game
  const handleDeleteGame = async () => {
    setDeleting(true);
    try {
      await gameAPI.delete(gameId);
      navigate('/admin');
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to delete game');
      setDeleting(false);
      setShowDeleteConfirm(false);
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
        if (scoringInterval.current) {
          clearInterval(scoringInterval.current);
          scoringInterval.current = null;
        }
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
        faction: broadcastFaction || null,
        sender_type: 'admin'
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

  // Zone drawing functions
  const startDrawingZone = () => {
    setIsDrawingZone(true);
    setDrawingPoints([]);
  };

  const cancelDrawingZone = () => {
    setIsDrawingZone(false);
    setDrawingPoints([]);
  };

  const finishDrawingZone = async () => {
    if (drawingPoints.length < 3) {
      alert('A zone needs at least 3 points');
      return;
    }
    if (!zoneForm.name.trim()) {
      alert('Please enter a zone name');
      return;
    }
    
    try {
      await mapAPI.addZone(gameId, {
        name: zoneForm.name,
        points: drawingPoints,
        zone_type: zoneForm.zone_type,
        faction: zoneForm.faction || null,
        sector_index: zoneForm.zone_type === 'sector' ? zoneForm.sector_index : null,
        base_points: zoneForm.base_points,
        multiplier: zoneForm.multiplier,
        neighbors: []
      });
      setIsDrawingZone(false);
      setDrawingPoints([]);
      setZoneForm({ name: '', zone_type: 'capture', faction: '', sector_index: 0, base_points: 10, multiplier: 1.0 });
      fetchGameState();
    } catch (err) {
      alert('Failed to create zone');
    }
  };

  const handleCaptureZone = async (zoneId, faction) => {
    try {
      await mapAPI.captureZone(gameId, zoneId, { zone_id: zoneId, faction });
      fetchGameState();
    } catch (err) {
      alert('Failed to capture zone');
    }
  };

  if (loading || !gameState) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-16 h-16 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const { status, scores, pois, zones, players_full, events, all_missions, all_support, factions, game_type } = gameState;
  const mapCenter = [gameState.center_lat || 51.505, gameState.center_lng || -0.09];
  const pendingSupport = all_support?.filter(s => s.status === 'pending') || [];
  const currentMapLayer = MAP_LAYERS[mapLayer];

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
            {game_type === 'sector_control' && (
              <span className="px-2 py-1 text-xs bg-neutral/20 text-neutral">SECTOR</span>
            )}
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
          <MapContainer center={mapCenter} zoom={16} className="h-full w-full" key={mapLayer}>
            <TileLayer url={currentMapLayer.url} attribution="&copy; CARTO" />
            <MapClickHandler 
              onMapClick={handleMapClick} 
              isDrawing={isDrawingZone}
              drawingPoints={drawingPoints}
              setDrawingPoints={setDrawingPoints}
            />
            
            {/* Zones */}
            {zones?.map((zone) => {
              const zoneColor = zone.controlled_by === 'Alpha' ? '#3ba4ff' : 
                               zone.controlled_by === 'Bravo' ? '#ff3b3b' : 
                               zone.faction === 'Alpha' ? '#3ba4ff' :
                               zone.faction === 'Bravo' ? '#ff3b3b' : '#ffd23b';
              return (
                <Polygon
                  key={zone.id}
                  positions={zone.points.map(p => [p.lat, p.lng])}
                  pathOptions={{
                    color: zoneColor,
                    fillOpacity: zone.controlled_by ? 0.4 : 0.2,
                    weight: zone.zone_type === 'sector' ? 3 : 2
                  }}
                >
                  <Popup>
                    <div className="text-sm space-y-2">
                      <strong>{zone.name}</strong>
                      <p className="text-gray-500">{zone.zone_type}</p>
                      {zone.zone_type === 'sector' && (
                        <>
                          <p>Base: {zone.base_points} pts/min</p>
                          <p>Multiplier: ×{zone.multiplier}</p>
                        </>
                      )}
                      <p>Controlled: {zone.controlled_by || 'None'}</p>
                      <div className="flex gap-1 mt-2">
                        {factions?.map(f => (
                          <button
                            key={f}
                            onClick={() => handleCaptureZone(zone.id, f)}
                            className={`px-2 py-1 text-xs ${f === 'Alpha' ? 'bg-ally/20 text-ally' : 'bg-enemy/20 text-enemy'}`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                  </Popup>
                </Polygon>
              );
            })}
            
            {/* Drawing preview */}
            {isDrawingZone && drawingPoints.length > 0 && (
              <>
                <Polyline
                  positions={drawingPoints.map(p => [p.lat, p.lng])}
                  pathOptions={{ color: '#00ff9c', weight: 2, dashArray: '5, 5' }}
                />
                {drawingPoints.length > 2 && (
                  <Polygon
                    positions={drawingPoints.map(p => [p.lat, p.lng])}
                    pathOptions={{ color: '#00ff9c', fillOpacity: 0.2 }}
                  />
                )}
                {drawingPoints.map((point, idx) => (
                  <Circle
                    key={idx}
                    center={[point.lat, point.lng]}
                    radius={3}
                    pathOptions={{ color: '#00ff9c', fillColor: '#00ff9c', fillOpacity: 1 }}
                  />
                ))}
              </>
            )}
            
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
              const isDown = player.status === 'down';
              return (
                <Marker
                  key={player.user_id}
                  position={[player.lat, player.lng]}
                  icon={createPlayerIcon(isDown ? '#666666' : color)}
                >
                  <Popup>
                    <strong>{player.callsign}</strong><br/>
                    {player.faction} - {player.status}
                    {isDown && player.respawn_at && (
                      <><br/>Respawning...</>
                    )}
                  </Popup>
                </Marker>
              );
            })}
            
            {/* Click marker for POI placement */}
            {!isDrawingZone && poiForm.lat && poiForm.lng && poiForm.lat !== 0 && (
              <Circle
                center={[poiForm.lat, poiForm.lng]}
                radius={poiForm.radius}
                pathOptions={{ color: '#00ff9c', fillOpacity: 0.3 }}
              />
            )}
          </MapContainer>
          
          {/* Map Layer Toggle */}
          <div className="absolute top-4 left-4 z-[1000]">
            <button
              onClick={() => {
                const layers = Object.keys(MAP_LAYERS);
                const currentIndex = layers.indexOf(mapLayer);
                setMapLayer(layers[(currentIndex + 1) % layers.length]);
              }}
              className="tactical-panel p-2 bg-panels/90 backdrop-blur flex items-center gap-2 hover:border-primary transition-colors"
            >
              <MapTrifold size={16} className="text-primary" />
              <span className="text-xs">{currentMapLayer.name}</span>
            </button>
          </div>
          
          {/* Scores overlay */}
          <div className="absolute top-4 right-4 z-[1000]">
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
          
          {/* Drawing mode indicator */}
          {isDrawingZone && (
            <div className="absolute bottom-4 left-4 right-4 z-[1000]">
              <div className="tactical-panel p-4 bg-panels/95 backdrop-blur border-primary">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-heading text-primary">DRAWING ZONE</h3>
                    <p className="text-xs text-text-secondary">
                      Click to add points ({drawingPoints.length} points) • Min 3 required
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={cancelDrawingZone} className="glow-btn glow-btn-danger px-3 py-2 text-xs">
                      Cancel
                    </button>
                    <button 
                      onClick={finishDrawingZone} 
                      disabled={drawingPoints.length < 3}
                      className="glow-btn px-3 py-2 text-xs disabled:opacity-50"
                    >
                      <Check size={14} className="mr-1" />
                      Finish
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
          
          {/* Players count */}
          <div className="absolute bottom-4 right-4 z-[1000]">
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
          <div className="flex border-b border-white/10 overflow-x-auto">
            {['overview', 'players', 'missions', 'zones', 'analytics', 'settings', 'support'].map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setActiveTab(tab);
                  if (tab === 'analytics' && !gameAnalytics) fetchGameAnalytics();
                  if (tab === 'players' && players.length === 0) fetchPlayers();
                }}
                className={`flex-1 py-3 text-xs uppercase font-heading transition-colors whitespace-nowrap px-2 ${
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
                    BROADCAST (GM)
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
                      <option value="">Global (All)</option>
                      {factions?.map(f => <option key={f} value={f}>{f} only</option>)}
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
                        {event.sender_callsign && <span className="text-neutral ml-1">— {event.sender_callsign}</span>}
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
                      const isDown = player.status === 'down';
                      return (
                        <div key={player.user_id} className={`text-xs p-2 bg-background border border-white/10 flex justify-between ${isDown ? 'opacity-50' : ''}`}>
                          <span className={colors.text}>{player.callsign}</span>
                          <span className={isDown ? 'text-enemy' : 'text-text-secondary'}>{player.status}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Players Tab */}
            {activeTab === 'players' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-sm flex items-center gap-2">
                    <Users size={16} className="text-ally" />
                    PLAYER MANAGEMENT
                  </h3>
                  <button 
                    onClick={fetchPlayers}
                    className="text-xs text-primary hover:underline"
                  >
                    Refresh
                  </button>
                </div>
                
                {loadingPlayers ? (
                  <p className="text-text-secondary text-sm">Loading players...</p>
                ) : players.length === 0 ? (
                  <div className="text-center py-8">
                    <Users size={32} className="mx-auto text-text-disabled mb-2" />
                    <p className="text-text-secondary text-sm">No players loaded</p>
                    <button 
                      onClick={fetchPlayers}
                      className="mt-2 text-xs text-primary hover:underline"
                    >
                      Load Players
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {players.map((player) => {
                      const colors = getFactionColor(player.faction);
                      return (
                        <div 
                          key={player.id} 
                          className={`p-3 bg-background border ${player.is_medic ? 'border-ally' : 'border-white/10'}`}
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-heading text-sm flex items-center gap-2">
                                {player.callsign}
                                {player.is_medic && (
                                  <span className="px-1.5 py-0.5 bg-ally/20 text-ally text-xs">MEDIC</span>
                                )}
                              </p>
                              <p className={`text-xs ${colors.text}`}>{player.faction}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className={`text-xs ${player.status === 'alive' ? 'text-primary' : 'text-enemy'}`}>
                                {player.status?.toUpperCase()}
                              </span>
                              <button
                                onClick={() => handleToggleMedic(player.id, player.is_medic)}
                                className={`p-2 border transition-colors ${
                                  player.is_medic 
                                    ? 'border-ally bg-ally/20 text-ally hover:bg-ally/30' 
                                    : 'border-white/20 text-text-secondary hover:border-ally hover:text-ally'
                                }`}
                                title={player.is_medic ? 'Remove Medic Role' : 'Assign as Medic'}
                                data-testid={`toggle-medic-${player.id}`}
                              >
                                <Bandaids size={16} />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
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

            {activeTab === 'zones' && (
              <div className="space-y-4">
                {/* Zone Drawing Controls */}
                <div>
                  <h3 className="font-heading text-sm flex items-center gap-2 mb-3">
                    <PolygonIcon size={16} className="text-primary" />
                    ZONE DRAWING
                  </h3>
                  
                  {!isDrawingZone ? (
                    <>
                      <input
                        value={zoneForm.name}
                        onChange={(e) => setZoneForm(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="Zone name"
                        className="tactical-input w-full text-sm mb-2"
                      />
                      <select
                        value={zoneForm.zone_type}
                        onChange={(e) => setZoneForm(prev => ({ ...prev, zone_type: e.target.value }))}
                        className="tactical-input w-full text-sm mb-2"
                      >
                        <option value="capture">Capture Zone</option>
                        <option value="spawn">Spawn Zone</option>
                        <option value="restricted">Restricted Zone</option>
                        <option value="sector">Sector (Scoring)</option>
                      </select>
                      
                      {zoneForm.zone_type === 'sector' && (
                        <div className="space-y-2 mb-2 p-2 bg-background border border-white/10">
                          <p className="text-xs text-text-secondary">Sector Scoring Settings</p>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-xs text-text-disabled">Base Points/min</label>
                              <input
                                type="number"
                                value={zoneForm.base_points}
                                onChange={(e) => setZoneForm(prev => ({ ...prev, base_points: parseInt(e.target.value) || 10 }))}
                                className="tactical-input w-full text-sm"
                              />
                            </div>
                            <div>
                              <label className="text-xs text-text-disabled">Multiplier</label>
                              <input
                                type="number"
                                step="0.1"
                                value={zoneForm.multiplier}
                                onChange={(e) => setZoneForm(prev => ({ ...prev, multiplier: parseFloat(e.target.value) || 1.0 }))}
                                className="tactical-input w-full text-sm"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-xs text-text-disabled">Sector Index (for ordering)</label>
                            <input
                              type="number"
                              value={zoneForm.sector_index}
                              onChange={(e) => setZoneForm(prev => ({ ...prev, sector_index: parseInt(e.target.value) || 0 }))}
                              className="tactical-input w-full text-sm"
                            />
                          </div>
                        </div>
                      )}
                      
                      <select
                        value={zoneForm.faction}
                        onChange={(e) => setZoneForm(prev => ({ ...prev, faction: e.target.value }))}
                        className="tactical-input w-full text-sm mb-2"
                      >
                        <option value="">Neutral / All</option>
                        {factions?.map(f => <option key={f} value={f}>{f} Start</option>)}
                      </select>
                      
                      <button 
                        onClick={startDrawingZone}
                        disabled={!zoneForm.name.trim()}
                        className="glow-btn w-full py-2 text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <PencilSimple size={14} />
                        START DRAWING
                      </button>
                    </>
                  ) : (
                    <div className="p-3 bg-primary/10 border border-primary text-sm">
                      <p className="text-primary font-heading">Drawing Mode Active</p>
                      <p className="text-xs text-text-secondary mt-1">Click on map to add points</p>
                    </div>
                  )}
                </div>

                {/* POI Controls */}
                <div className="border-t border-white/10 pt-4">
                  <h3 className="font-heading text-sm flex items-center gap-2 mb-3">
                    <MapPin size={16} className="text-neutral" />
                    ADD POI
                  </h3>
                  <p className="text-xs text-text-secondary mb-2">Click on map to select location</p>
                  
                  <select
                    value={poiForm.type}
                    onChange={(e) => setPoiForm(prev => ({ ...prev, type: e.target.value }))}
                    className="tactical-input w-full text-sm mb-2"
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
                    className="tactical-input w-full text-sm mb-2"
                  />
                  
                  <div className="grid grid-cols-2 gap-2 mb-2">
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
                  
                  <button onClick={handleAddPOI} className="glow-btn w-full py-2 text-xs mb-2">
                    ADD POI
                  </button>
                  
                  <button onClick={handleSupplyDrop} className="glow-btn glow-btn-ally w-full py-2 text-xs flex items-center justify-center gap-2">
                    <Package size={16} />
                    SPAWN SUPPLY DROP
                  </button>
                </div>

                {/* Existing Zones */}
                <div className="border-t border-white/10 pt-4">
                  <h3 className="font-heading text-sm mb-2">ZONES ({zones?.length || 0})</h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {zones?.map((zone) => (
                      <div key={zone.id} className="p-2 bg-background border border-white/10 flex justify-between items-center">
                        <div>
                          <p className="text-sm">{zone.name}</p>
                          <p className="text-xs text-text-secondary">
                            {zone.zone_type}
                            {zone.controlled_by && ` • ${zone.controlled_by}`}
                            {zone.zone_type === 'sector' && ` • ${zone.base_points}×${zone.multiplier}`}
                          </p>
                        </div>
                        <button
                          onClick={async () => {
                            await mapAPI.removeZone(gameId, zone.id);
                            fetchGameState();
                          }}
                          className="text-enemy hover:text-red-400"
                        >
                          <Trash size={16} />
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

            {/* Analytics Tab */}
            {activeTab === 'analytics' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-sm flex items-center gap-2">
                    <ChartLine size={16} className="text-primary" />
                    GAME ANALYTICS
                  </h3>
                  <button 
                    onClick={fetchGameAnalytics}
                    className="text-xs text-primary hover:underline"
                  >
                    Refresh
                  </button>
                </div>

                {loadingAnalytics ? (
                  <p className="text-text-secondary text-sm">Loading analytics...</p>
                ) : !gameAnalytics ? (
                  <div className="text-center py-8">
                    <ChartLine size={32} className="mx-auto text-text-disabled mb-2" />
                    <button 
                      onClick={fetchGameAnalytics}
                      className="text-xs text-primary hover:underline"
                    >
                      Load Analytics
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Revenue Summary */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-background border border-primary/30">
                        <CurrencyDollar size={18} className="text-primary mb-1" />
                        <p className="text-xl font-heading text-primary">${(gameAnalytics.total_revenue || 0).toFixed(2)}</p>
                        <p className="text-xs text-text-secondary">Total Revenue</p>
                      </div>
                      <div className="p-3 bg-background border border-ally/30">
                        <Users size={18} className="text-ally mb-1" />
                        <p className="text-xl font-heading text-ally">{gameAnalytics.player_count || 0}</p>
                        <p className="text-xs text-text-secondary">Players</p>
                      </div>
                      <div className="p-3 bg-background border border-neutral/30">
                        <Bandaids size={18} className="text-neutral mb-1" />
                        <p className="text-xl font-heading text-neutral">{gameAnalytics.medic_heals || 0}</p>
                        <p className="text-xs text-text-secondary">Medic Heals</p>
                      </div>
                      <div className="p-3 bg-background border border-white/20">
                        <ShoppingCart size={18} className="text-text-secondary mb-1" />
                        <p className="text-xl font-heading">{gameAnalytics.transaction_count || 0}</p>
                        <p className="text-xs text-text-secondary">Transactions</p>
                      </div>
                    </div>

                    {/* Perk Usage */}
                    <div>
                      <h4 className="text-xs text-text-secondary mb-2 uppercase">Perks Used In-Game</h4>
                      <div className="space-y-1">
                        {Object.entries(gameAnalytics.perk_usage || {}).length > 0 ? (
                          Object.entries(gameAnalytics.perk_usage).map(([perk, count]) => (
                            <div key={perk} className="flex items-center justify-between p-2 bg-background border border-white/10">
                              <span className="text-sm capitalize">{perk.replace('_', ' ')}</span>
                              <span className="font-mono text-primary">{count}</span>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-text-secondary">No perks used yet</p>
                        )}
                      </div>
                    </div>

                    {/* Perk Purchases */}
                    <div>
                      <h4 className="text-xs text-text-secondary mb-2 uppercase">Perks Purchased for This Game</h4>
                      <div className="space-y-1">
                        {Object.entries(gameAnalytics.perk_purchases || {}).length > 0 ? (
                          Object.entries(gameAnalytics.perk_purchases).map(([perk, data]) => (
                            <div key={perk} className="flex items-center justify-between p-2 bg-background border border-white/10">
                              <span className="text-sm capitalize">{perk.replace('_', ' ')}</span>
                              <div className="text-right">
                                <span className="font-mono">{data.count}</span>
                                <span className="text-xs text-text-secondary ml-2">(${data.revenue?.toFixed(2)})</span>
                              </div>
                            </div>
                          ))
                        ) : (
                          <p className="text-xs text-text-secondary">No purchases yet</p>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Settings Tab */}
            {activeTab === 'settings' && (
              <div className="space-y-4">
                <h3 className="font-heading text-sm flex items-center gap-2">
                  <Gear size={16} className="text-primary" />
                  IN-GAME PURCHASABLE PERKS
                </h3>
                <p className="text-xs text-text-secondary">
                  Toggle which perks players can purchase during this game
                </p>
                
                <div className="space-y-2">
                  {Object.entries({
                    med_kit: { name: 'Med Kit', desc: 'Requires Medic code' },
                    artillery: { name: 'Artillery Strike', desc: 'Area fire support' },
                    emp: { name: 'EMP Strike', desc: 'Disable electronics' },
                    spy: { name: 'Spy', desc: 'Reveal enemies' }
                  }).map(([key, perk]) => (
                    <div 
                      key={key}
                      className={`p-3 bg-background border ${purchasablePerks[key] ? 'border-primary' : 'border-white/10'} cursor-pointer transition-colors`}
                      onClick={() => setPurchasablePerks(prev => ({ ...prev, [key]: !prev[key] }))}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-heading text-sm">{perk.name}</p>
                          <p className="text-xs text-text-secondary">{perk.desc}</p>
                        </div>
                        <div className={`w-10 h-6 rounded-full p-1 transition-colors ${purchasablePerks[key] ? 'bg-primary' : 'bg-white/20'}`}>
                          <div className={`w-4 h-4 rounded-full bg-white transition-transform ${purchasablePerks[key] ? 'translate-x-4' : ''}`} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                
                <button 
                  onClick={handleUpdatePurchasablePerks}
                  className="glow-btn w-full py-3 text-xs"
                  data-testid="save-perk-settings-btn"
                >
                  SAVE PERK SETTINGS
                </button>

                {/* Danger Zone - Delete Game */}
                <div className="mt-8 pt-4 border-t border-enemy/30">
                  <h4 className="text-xs text-enemy uppercase mb-2">Danger Zone</h4>
                  <button 
                    onClick={() => setShowDeleteConfirm(true)}
                    className="w-full py-3 border border-enemy text-enemy hover:bg-enemy/10 transition-colors flex items-center justify-center gap-2 text-xs font-heading"
                    data-testid="delete-game-btn"
                  >
                    <Trash size={16} />
                    DELETE GAME
                  </button>
                  <p className="text-xs text-text-secondary mt-2">
                    This will permanently delete the game and all related data.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <div className="tactical-panel p-6 max-w-md w-full bg-panels border-enemy">
            <Trash size={48} className="mx-auto mb-4 text-enemy" />
            <h3 className="font-heading text-xl text-center mb-2">DELETE GAME?</h3>
            <p className="text-text-secondary text-sm text-center mb-4">
              Are you sure you want to delete <span className="text-white">{gameState?.name}</span>?
              This will permanently remove:
            </p>
            <ul className="text-xs text-text-secondary mb-6 space-y-1">
              <li>• All game events and logs</li>
              <li>• All missions</li>
              <li>• All support requests</li>
              <li>• All heal codes</li>
              <li>• Player data for this game</li>
            </ul>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                disabled={deleting}
                className="flex-1 py-3 border border-white/20 text-text-secondary hover:bg-white/5 transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteGame}
                disabled={deleting}
                className="flex-1 py-3 bg-enemy/20 border border-enemy text-enemy hover:bg-enemy/30 transition-colors disabled:opacity-50 font-heading"
                data-testid="confirm-delete-btn"
              >
                {deleting ? 'DELETING...' : 'DELETE'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
