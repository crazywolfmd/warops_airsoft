import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { gameAPI, perkAPI, supportAPI, locationAPI, paymentAPI, medicAPI } from '../lib/api';
import { formatCountdown, getFactionColor } from '../lib/utils';
import { MapContainer, TileLayer, Marker, Popup, Circle, Polygon, useMap } from 'react-leaflet';
import L from 'leaflet';
import { 
  FirstAidKit, 
  Target, 
  Lightning,
  Binoculars,
  Package,
  Warning,
  Phone,
  X,
  MapPin,
  Users,
  Trophy,
  Clock,
  Broadcast,
  Skull,
  Heart,
  Stack,
  MapTrifold,
  ShoppingCart,
  Bell,
  BellSlash,
  CreditCard,
  PaypalLogo,
  Bandaids,
  NumberCircleSix,
  Check
} from '@phosphor-icons/react';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet marker icons
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Custom marker icons
const createIcon = (color, size = 16) => L.divIcon({
  className: 'custom-marker',
  html: `<div style="
    width: ${size}px; 
    height: ${size}px; 
    background: ${color}; 
    border: 2px solid white; 
    border-radius: 50%;
    box-shadow: 0 0 10px ${color};
  "></div>`,
  iconSize: [size, size],
  iconAnchor: [size/2, size/2],
});

const allyIcon = createIcon('#3ba4ff');
const enemyIcon = createIcon('#ff3b3b');
const selfIcon = createIcon('#00ff9c', 20);
const poiIcon = createIcon('#ffd23b', 14);
const downIcon = createIcon('#666666', 14);

// Map layer options
const MAP_LAYERS = {
  dark: {
    name: 'Tactical',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; CARTO'
  },
  satellite: {
    name: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri'
  },
  street: {
    name: 'Street',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap'
  }
};

// Map center updater component
function MapCenterUpdater({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.setView(center, map.getZoom());
    }
  }, [center, map]);
  return null;
}

// Layer switcher component
function LayerSwitcher({ currentLayer, onLayerChange }) {
  const map = useMap();
  
  useEffect(() => {
    // Update tile layer when currentLayer changes
  }, [currentLayer, map]);
  
  return null;
}

export default function ActiveGamePage() {
  const { gameId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { notify, requestPushPermission, pushEnabled, pushPermission } = useNotifications();
  
  const [gameState, setGameState] = useState(null);
  const [perksStatus, setPerksStatus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showPerks, setShowPerks] = useState(false);
  const [showSupport, setShowSupport] = useState(false);
  const [showShop, setShowShop] = useState(false);
  const [showMedicHeal, setShowMedicHeal] = useState(false);
  const [showHealCodeEntry, setShowHealCodeEntry] = useState(false);
  const [myPosition, setMyPosition] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [mapLayer, setMapLayer] = useState('dark');
  const [respawnCountdown, setRespawnCountdown] = useState(null);
  const [catalog, setCatalog] = useState(null);
  const [inventory, setInventory] = useState(null);
  const [purchasing, setPurchasing] = useState(null);
  const [healCode, setHealCode] = useState(null);
  const [healCodeInput, setHealCodeInput] = useState('');
  const [healCodeExpiry, setHealCodeExpiry] = useState(null);
  const [healError, setHealError] = useState('');
  
  const pollInterval = useRef(null);
  const locationWatcher = useRef(null);
  const respawnTimer = useRef(null);
  const lastEventsRef = useRef(new Set());
  const lastGameStatusRef = useRef(null);

  // Fetch game state
  const fetchGameState = useCallback(async () => {
    try {
      const [stateRes, perksRes] = await Promise.all([
        gameAPI.getState(gameId),
        perkAPI.getStatus(gameId).catch(() => ({ data: [] })),
      ]);
      
      const newState = stateRes.data;
      setGameState(newState);
      setPerksStatus(perksRes.data);
      
      // Update respawn countdown from server
      if (newState.my_respawn_seconds !== null && newState.my_respawn_seconds > 0) {
        setRespawnCountdown(newState.my_respawn_seconds);
      } else if (newState.my_status === 'alive') {
        setRespawnCountdown(null);
      }
      
      // Check for game status changes
      if (lastGameStatusRef.current && lastGameStatusRef.current !== newState.status) {
        if (newState.status === 'active' && lastGameStatusRef.current !== 'active') {
          notify('game_started', 'The operation has begun! Good luck, soldier.');
        } else if (newState.status === 'paused') {
          notify('game_paused', 'Game paused by Game Master');
        } else if (newState.status === 'ended') {
          notify('game_ended', 'Operation complete! Check the final scores.');
        }
      }
      lastGameStatusRef.current = newState.status;
      
      // Check for new events (broadcasts, zone captures, missions)
      const events = newState.events || [];
      events.forEach(event => {
        if (lastEventsRef.current.has(event.id)) return;
        lastEventsRef.current.add(event.id);
        
        // Only process recent events (within last 10 seconds)
        const eventTime = new Date(event.timestamp);
        const now = new Date();
        if (now - eventTime > 10000) return;
        
        if (event.type === 'broadcast') {
          notify('broadcast', event.message, { title: `${event.sender_callsign || 'Admin'} Broadcast` });
        } else if (event.type === 'zone_capture') {
          const isAlly = event.faction === newState.my_faction;
          notify(
            isAlly ? 'zone_captured_ally' : 'zone_captured_enemy',
            isAlly ? `Your team captured a zone!` : `Enemy captured a zone!`
          );
        } else if (event.type === 'mission_assigned') {
          notify('mission_new', event.title || 'New mission available');
        }
      });
      
      // Keep only recent events in the set (memory cleanup)
      if (lastEventsRef.current.size > 100) {
        const arr = Array.from(lastEventsRef.current);
        lastEventsRef.current = new Set(arr.slice(-50));
      }
      
      // Legacy notifications (for in-game display)
      const broadcasts = events.filter(e => e.type === 'broadcast') || [];
      if (broadcasts.length > 0) {
        const latestBroadcast = broadcasts[0];
        if (!notifications.find(n => n.id === latestBroadcast.id)) {
          setNotifications(prev => [latestBroadcast, ...prev.slice(0, 4)]);
        }
      }
    } catch (err) {
      if (err.response?.status === 404) {
        navigate('/dashboard');
      }
      setError('Failed to fetch game state');
    } finally {
      setLoading(false);
    }
  }, [gameId, navigate, notifications, notify]);

  // Start GPS tracking
  const startLocationTracking = useCallback(() => {
    if (!navigator.geolocation) return;

    locationWatcher.current = navigator.geolocation.watchPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        setMyPosition([latitude, longitude]);
        
        try {
          await locationAPI.update(gameId, { game_id: gameId, lat: latitude, lng: longitude });
        } catch (err) {
          console.error('Failed to update location:', err);
        }
      },
      (err) => console.error('Geolocation error:', err),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  }, [gameId]);

  // Respawn countdown timer
  useEffect(() => {
    if (respawnCountdown !== null && respawnCountdown > 0) {
      respawnTimer.current = setInterval(() => {
        setRespawnCountdown(prev => {
          if (prev <= 1) {
            clearInterval(respawnTimer.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    
    return () => {
      if (respawnTimer.current) clearInterval(respawnTimer.current);
    };
  }, [respawnCountdown]);

  useEffect(() => {
    fetchGameState();
    startLocationTracking();
    fetchShopData();
    
    // Poll every 3 seconds
    pollInterval.current = setInterval(fetchGameState, 3000);

    return () => {
      if (pollInterval.current) clearInterval(pollInterval.current);
      if (locationWatcher.current) navigator.geolocation.clearWatch(locationWatcher.current);
      if (respawnTimer.current) clearInterval(respawnTimer.current);
    };
  }, [fetchGameState, startLocationTracking]);

  // Fetch shop data for in-game purchases
  const fetchShopData = async () => {
    try {
      const [catalogRes, inventoryRes] = await Promise.all([
        paymentAPI.getCatalog(),
        paymentAPI.getInventory()
      ]);
      setCatalog(catalogRes.data);
      setInventory(inventoryRes.data);
    } catch (err) {
      console.error('Failed to fetch shop data:', err);
    }
  };

  // Handle in-game perk purchase
  const handleInGamePurchase = async (perkType, paymentMethod = 'stripe') => {
    setPurchasing(perkType);
    
    try {
      if (paymentMethod === 'stripe') {
        const res = await paymentAPI.stripePerkCheckout({
          perk_type: perkType,
          quantity: 1,
          game_id: gameId,
          origin_url: window.location.origin
        });
        window.location.href = res.data.checkout_url;
      } else if (paymentMethod === 'paypal') {
        const res = await paymentAPI.paypalPerkCreateOrder({
          perk_type: perkType,
          quantity: 1,
          game_id: gameId,
          origin_url: window.location.origin
        });
        if (res.data.approve_url) {
          window.location.href = res.data.approve_url;
        }
      }
    } catch (err) {
      alert(err.response?.data?.detail || 'Purchase failed');
      setPurchasing(null);
    }
  };

  // Medic: Generate heal code
  const handleGenerateHealCode = async () => {
    try {
      const res = await medicAPI.generateCode(gameId);
      setHealCode(res.data.code);
      setHealCodeExpiry(new Date(res.data.expires_at));
      setShowMedicHeal(true);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to generate code');
    }
  };

  // Wounded player: Use heal code
  const handleUseHealCode = async () => {
    if (healCodeInput.length !== 6) {
      setHealError('Code must be 6 digits');
      return;
    }
    
    try {
      const res = await medicAPI.useCode(gameId, healCodeInput);
      notify('mission_new', res.data.message);
      setShowHealCodeEntry(false);
      setHealCodeInput('');
      setHealError('');
      fetchGameState();
      // Refresh inventory
      const inventoryRes = await paymentAPI.getInventory();
      setInventory(inventoryRes.data);
    } catch (err) {
      setHealError(err.response?.data?.detail || 'Invalid code');
    }
  };

  // Activate perk
  const handleActivatePerk = async (perkType) => {
    try {
      await perkAPI.activate(gameId, {
        game_id: gameId,
        perk_type: perkType,
        target_lat: myPosition?.[0],
        target_lng: myPosition?.[1],
      });
      fetchGameState();
      setShowPerks(false);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to activate perk');
    }
  };

  // Request support
  const handleRequestSupport = async (requestType) => {
    if (!myPosition) {
      alert('Location not available');
      return;
    }
    
    try {
      await supportAPI.request(gameId, {
        game_id: gameId,
        request_type: requestType,
        lat: myPosition[0],
        lng: myPosition[1],
      });
      setShowSupport(false);
      setNotifications(prev => [{
        id: Date.now(),
        type: 'support_sent',
        message: `${requestType.toUpperCase()} request sent`,
        timestamp: new Date().toISOString(),
      }, ...prev.slice(0, 4)]);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to send support request');
    }
  };

  // Report elimination
  const handleElimination = async () => {
    try {
      const res = await gameAPI.eliminate(gameId);
      setRespawnCountdown(res.data.respawn_seconds);
      setNotifications(prev => [{
        id: Date.now(),
        type: 'eliminated',
        message: `You're down! Respawn in ${res.data.respawn_seconds}s`,
        timestamp: new Date().toISOString(),
      }, ...prev.slice(0, 4)]);
    } catch (err) {
      alert(err.response?.data?.detail || 'Failed to report elimination');
    }
  };

  // Respawn
  const handleRespawn = async () => {
    try {
      await gameAPI.respawn(gameId);
      setRespawnCountdown(null);
      fetchGameState();
    } catch (err) {
      alert(err.response?.data?.detail || 'Cannot respawn yet');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-text-secondary font-heading">LOADING TACTICAL DATA...</p>
        </div>
      </div>
    );
  }

  if (error || !gameState) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <Warning size={48} className="text-enemy mx-auto mb-4" />
          <p className="text-enemy">{error || 'Game not found'}</p>
          <button onClick={() => navigate('/dashboard')} className="glow-btn mt-4 px-4 py-2">
            Return to Base
          </button>
        </div>
      </div>
    );
  }

  const { status, scores, pois, zones, players, missions, my_faction, my_status, sector_info, game_type } = gameState;
  const factionColors = getFactionColor(my_faction);
  const mapCenter = myPosition || [gameState.center_lat || 51.505, gameState.center_lng || -0.09];
  const isDown = my_status === 'down';
  const currentMapLayer = MAP_LAYERS[mapLayer];

  return (
    <div className="h-screen w-screen bg-background relative overflow-hidden" data-testid="active-game-page">
      {/* Full screen map */}
      <MapContainer
        center={mapCenter}
        zoom={17}
        className="h-full w-full z-0"
        zoomControl={false}
        key={mapLayer} // Force re-render on layer change
      >
        <TileLayer
          url={currentMapLayer.url}
          attribution={currentMapLayer.attribution}
        />
        <MapCenterUpdater center={myPosition} />
        
        {/* Zones */}
        {zones?.map((zone) => {
          const isControlled = zone.controlled_by;
          const zoneColor = zone.controlled_by === 'Alpha' ? '#3ba4ff' : 
                           zone.controlled_by === 'Bravo' ? '#ff3b3b' : 
                           zone.faction === my_faction ? '#3ba4ff' : '#ffd23b';
          return (
            <Polygon
              key={zone.id}
              positions={zone.points.map(p => [p.lat, p.lng])}
              pathOptions={{
                color: zoneColor,
                fillColor: zoneColor,
                fillOpacity: isControlled ? 0.3 : 0.1,
                weight: zone.zone_type === 'sector' ? 3 : 2,
                dashArray: zone.zone_type === 'sector' ? null : '5, 5'
              }}
            >
              <Popup>
                <div className="text-sm">
                  <strong>{zone.name}</strong>
                  {zone.zone_type === 'sector' && (
                    <>
                      <p className="text-gray-500">Sector • {zone.base_points} pts/min</p>
                      {zone.multiplier > 1 && <p className="text-yellow-500">×{zone.multiplier} multiplier</p>}
                      {zone.controlled_by && <p>Controlled by: {zone.controlled_by}</p>}
                    </>
                  )}
                </div>
              </Popup>
            </Polygon>
          );
        })}
        
        {/* POIs */}
        {pois?.map((poi) => (
          <React.Fragment key={poi.id}>
            <Circle
              center={[poi.lat, poi.lng]}
              radius={poi.radius}
              pathOptions={{
                color: '#ffd23b',
                fillColor: '#ffd23b',
                fillOpacity: 0.1,
                weight: 1,
              }}
            />
            <Marker position={[poi.lat, poi.lng]} icon={poiIcon}>
              <Popup>
                <div className="text-sm">
                  <strong>{poi.name}</strong>
                  <p className="text-gray-500 capitalize">{poi.type}</p>
                </div>
              </Popup>
            </Marker>
          </React.Fragment>
        ))}
        
        {/* Players */}
        {players?.map((player) => {
          if (!player.lat || !player.lng) return null;
          const isMe = player.user_id === user?.id;
          const isTeammate = player.is_teammate;
          const playerIsDown = player.status === 'down';
          
          let icon = isMe ? selfIcon : (isTeammate ? allyIcon : enemyIcon);
          if (playerIsDown && !isMe) icon = downIcon;
          
          return (
            <Marker
              key={player.user_id}
              position={[player.lat, player.lng]}
              icon={icon}
            >
              <Popup>
                <div className="text-sm">
                  <strong className={isMe ? 'text-primary' : (isTeammate ? 'text-ally' : 'text-enemy')}>
                    {isMe ? 'YOU' : player.faction}
                  </strong>
                  <p className="capitalize">{player.status}</p>
                </div>
              </Popup>
            </Marker>
          );
        })}
        
        {/* My position marker */}
        {myPosition && (
          <Marker position={myPosition} icon={selfIcon}>
            <Popup>Your Position</Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Respawn Overlay */}
      {isDown && (
        <div className="fixed inset-0 z-40 bg-black/80 flex items-center justify-center p-4">
          <div className="text-center max-w-sm w-full">
            <Skull size={64} className="mx-auto mb-4 text-enemy" />
            <h2 className="font-heading text-2xl text-enemy mb-2">YOU&apos;RE DOWN</h2>
            
            {showHealCodeEntry ? (
              <div className="tactical-panel p-6 bg-panels mt-4">
                <h3 className="font-heading text-lg text-primary mb-4">ENTER MEDIC CODE</h3>
                <p className="text-sm text-text-secondary mb-4">
                  Ask a medic for a heal code to use your Med Kit
                </p>
                
                <input
                  type="text"
                  value={healCodeInput}
                  onChange={(e) => {
                    setHealCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setHealError('');
                  }}
                  placeholder="000000"
                  className="w-full bg-background border border-white/20 p-4 text-center font-mono text-3xl tracking-[0.5em] focus:border-primary outline-none"
                  maxLength={6}
                  data-testid="heal-code-input"
                />
                
                {healError && (
                  <p className="text-enemy text-sm mt-2">{healError}</p>
                )}
                
                <p className="text-xs text-text-secondary mt-2">
                  Med Kits in inventory: {inventory?.inventory?.med_kit || 0}
                </p>
                
                <div className="flex gap-2 mt-4">
                  <button
                    onClick={() => {
                      setShowHealCodeEntry(false);
                      setHealCodeInput('');
                      setHealError('');
                    }}
                    className="flex-1 py-3 border border-white/20 text-text-secondary hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleUseHealCode}
                    disabled={healCodeInput.length !== 6 || !inventory?.inventory?.med_kit}
                    className="flex-1 glow-btn py-3 disabled:opacity-50"
                    data-testid="submit-heal-code-btn"
                  >
                    HEAL
                  </button>
                </div>
              </div>
            ) : (
              <>
                {respawnCountdown !== null && respawnCountdown > 0 ? (
                  <>
                    <p className="text-text-secondary mb-4">Respawn in</p>
                    <div className="text-6xl font-heading text-primary mb-4">
                      {formatCountdown(respawnCountdown)}
                    </div>
                  </>
                ) : (
                  <button
                    onClick={handleRespawn}
                    className="glow-btn px-8 py-4 text-lg flex items-center gap-2 mx-auto"
                    data-testid="respawn-btn"
                  >
                    <Heart size={24} />
                    RESPAWN
                  </button>
                )}
                
                {/* Option to use Med Kit with Medic code */}
                {inventory?.inventory?.med_kit > 0 && (
                  <button
                    onClick={() => setShowHealCodeEntry(true)}
                    className="mt-4 px-6 py-3 border border-ally text-ally hover:bg-ally/10 flex items-center gap-2 mx-auto transition-colors"
                    data-testid="use-medkit-btn"
                  >
                    <Bandaids size={20} />
                    Use Med Kit ({inventory.inventory.med_kit} available)
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* HUD Overlay - Top */}
      <div className="hud-overlay top-0 left-0 right-0 p-4">
        {/* Status bar */}
        <div className="flex items-center justify-between">
          <button 
            onClick={() => navigate('/dashboard')}
            className="tactical-panel px-3 py-2 flex items-center gap-2"
            data-testid="back-to-dashboard-btn"
          >
            <X size={16} />
            <span className="text-xs font-heading">EXIT</span>
          </button>
          
          <div className={`tactical-panel px-4 py-2 ${factionColors.bg} border ${factionColors.border}`}>
            <span className={`font-heading text-sm ${factionColors.text}`}>
              {my_faction || 'SPECTATOR'}
            </span>
          </div>
          
          <div className={`tactical-panel px-3 py-2 ${status === 'active' ? 'pulse-glow' : ''}`}>
            <span className={`text-xs font-heading ${status === 'active' ? 'text-primary' : 'text-neutral'}`}>
              {status?.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Notifications */}
        {notifications.length > 0 && (
          <div className="mt-4 space-y-2">
            {notifications.slice(0, 3).map((notif) => (
              <div 
                key={notif.id}
                className="tactical-panel p-3 bg-panels/90 backdrop-blur-md border-l-2 border-primary fade-in"
              >
                <div className="flex items-center gap-2">
                  <Broadcast size={16} className="text-primary" />
                  <span className="text-sm">{notif.message}</span>
                  {notif.sender_callsign && (
                    <span className="text-xs text-text-secondary">— {notif.sender_callsign}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* HUD Overlay - Left Side (Missions) */}
      <div className="hud-overlay top-24 left-4 w-64 max-h-48 overflow-y-auto">
        {missions?.length > 0 && (
          <div className="tactical-panel p-3 bg-panels/80 backdrop-blur-md">
            <h3 className="font-heading text-xs text-primary mb-2 flex items-center gap-2">
              <Target size={14} />
              ACTIVE MISSIONS
            </h3>
            <div className="space-y-2">
              {missions.slice(0, 3).map((mission) => (
                <div key={mission.id} className="text-xs">
                  <p className="font-semibold">{mission.title}</p>
                  <p className="text-text-secondary">{mission.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}
        
        {/* Sector Info for sector_control games */}
        {game_type === 'sector_control' && sector_info && (
          <div className="tactical-panel p-3 bg-panels/80 backdrop-blur-md mt-2">
            <h3 className="font-heading text-xs text-neutral mb-2 flex items-center gap-2">
              <Stack size={14} />
              SECTOR CONTROL
            </h3>
            <div className="space-y-1 text-xs">
              {Object.entries(sector_info.controlled_sectors || {}).map(([faction, sectors]) => {
                const colors = getFactionColor(faction);
                return (
                  <div key={faction} className={`${colors.text}`}>
                    {faction}: {sectors.length} sector{sectors.length !== 1 ? 's' : ''}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* HUD Overlay - Right Side (Scores + Map Layer) */}
      <div className="hud-overlay top-24 right-4">
        <div className="tactical-panel p-3 bg-panels/80 backdrop-blur-md">
          <h3 className="font-heading text-xs text-text-secondary mb-2 flex items-center gap-2">
            <Trophy size={14} />
            SCORE
          </h3>
          <div className="space-y-1">
            {Object.entries(scores || {}).map(([faction, score]) => {
              const colors = getFactionColor(faction);
              return (
                <div key={faction} className="flex items-center justify-between">
                  <span className={`text-xs ${colors.text}`}>{faction}</span>
                  <span className={`font-mono font-bold ${colors.text}`}>{score}</span>
                </div>
              );
            })}
          </div>
        </div>
        
        {/* Map Layer Toggle */}
        <div className="tactical-panel p-2 bg-panels/80 backdrop-blur-md mt-2">
          <button
            onClick={() => {
              const layers = Object.keys(MAP_LAYERS);
              const currentIndex = layers.indexOf(mapLayer);
              const nextIndex = (currentIndex + 1) % layers.length;
              setMapLayer(layers[nextIndex]);
            }}
            className="flex items-center gap-2 text-xs w-full justify-center hover:text-primary transition-colors"
            data-testid="map-layer-toggle"
          >
            <MapTrifold size={16} />
            <span>{currentMapLayer.name}</span>
          </button>
        </div>
      </div>

      {/* HUD Overlay - Bottom (Controls) */}
      <div className="hud-overlay bottom-0 left-0 right-0 px-2 sm:px-4 pb-4 safe-bottom">
        <div className="flex items-end justify-between gap-2 sm:gap-4">
          {/* Support / Medic Heal buttons */}
          <div className="flex gap-2">
            <div className="flex flex-col gap-2 flex-shrink-0">
              <button
                onClick={() => setShowSupport(true)}
                disabled={isDown}
                className="glow-btn glow-btn-danger w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center disabled:opacity-50"
                data-testid="call-support-btn"
              >
                <Phone size={20} className="sm:hidden" />
                <Phone size={24} className="hidden sm:block" />
              </button>
              <span className="text-xs text-center text-text-secondary">SUPPORT</span>
            </div>

            {/* Medic HEAL button - only for medics who are alive */}
            {gameState?.is_medic && !isDown && (
              <div className="flex flex-col gap-2 flex-shrink-0">
                <button
                  onClick={handleGenerateHealCode}
                  className="glow-btn glow-btn-ally w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center"
                  data-testid="medic-heal-btn"
                >
                  <Bandaids size={20} className="sm:hidden" />
                  <Bandaids size={24} className="hidden sm:block" />
                </button>
                <span className="text-xs text-center text-ally">HEAL</span>
              </div>
            )}
          </div>

          {/* Center info + Elimination button */}
          <div className="flex flex-col items-center gap-2">
            <div className="tactical-panel p-3 bg-panels/80 backdrop-blur-md">
              <div className="flex items-center justify-around text-center gap-6">
                <div>
                  <MapPin size={16} className="mx-auto text-primary mb-1" />
                  <p className="text-xs text-text-secondary">
                    {myPosition ? `${myPosition[0].toFixed(4)}, ${myPosition[1].toFixed(4)}` : 'NO GPS'}
                  </p>
                </div>
                <div className="border-l border-white/10 pl-4">
                  <Users size={16} className="mx-auto text-ally mb-1" />
                  <p className="text-xs text-text-secondary">
                    {players?.filter(p => p.is_teammate).length || 0} ALLIES
                  </p>
                </div>
                <div className="border-l border-white/10 pl-4">
                  {isDown ? (
                    <>
                      <Skull size={16} className="mx-auto text-enemy mb-1" />
                      <p className="text-xs text-enemy">DOWN</p>
                    </>
                  ) : (
                    <>
                      <Heart size={16} className="mx-auto text-primary mb-1" />
                      <p className="text-xs text-primary">ALIVE</p>
                    </>
                  )}
                </div>
              </div>
            </div>
            
            {/* Elimination button - only show when alive */}
            {!isDown && (
              <button
                onClick={handleElimination}
                className="glow-btn glow-btn-danger px-4 py-2 text-xs flex items-center gap-2"
                data-testid="report-elimination-btn"
              >
                <Skull size={16} />
                I&apos;M HIT
              </button>
            )}
          </div>

          {/* Perks button */}
          <div className="flex flex-col gap-2 flex-shrink-0">
            <button
              onClick={() => setShowPerks(true)}
              disabled={isDown}
              className="glow-btn w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center disabled:opacity-50"
              data-testid="perks-btn"
            >
              <Lightning size={20} className="sm:hidden" />
              <Lightning size={24} className="hidden sm:block" />
            </button>
            <span className="text-xs text-center text-text-secondary">PERKS</span>
          </div>

          {/* Shop button for in-game purchases */}
          <div className="flex flex-col gap-2 flex-shrink-0">
            <button
              onClick={() => setShowShop(true)}
              disabled={isDown}
              className="glow-btn glow-btn-ally w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center disabled:opacity-50 relative"
              data-testid="shop-btn"
            >
              <ShoppingCart size={20} className="sm:hidden" />
              <ShoppingCart size={24} className="hidden sm:block" />
              {inventory?.inventory && Object.values(inventory.inventory).reduce((a,b) => a+b, 0) > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-primary text-background text-xs font-bold rounded-full flex items-center justify-center">
                  {Object.values(inventory.inventory).reduce((a,b) => a+b, 0)}
                </span>
              )}
            </button>
            <span className="text-xs text-center text-text-secondary">SHOP</span>
          </div>
        </div>
      </div>

      {/* Perks Modal */}
      {showPerks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" data-testid="perks-modal">
          <div className="tactical-panel p-4 w-full max-w-sm bg-panels">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-lg text-primary">TACTICAL PERKS</h3>
              <button onClick={() => setShowPerks(false)} className="text-text-secondary hover:text-white">
                <X size={24} />
              </button>
            </div>
            
            <div className="space-y-3">
              {perksStatus.map((perk) => {
                const disabled = perk.uses_remaining <= 0 || perk.cooldown_remaining > 0;
                const Icon = {
                  med_kit: FirstAidKit,
                  artillery: Target,
                  emp: Lightning,
                  recon: Binoculars,
                  ammo: Package,
                }[perk.perk_type] || Lightning;

                return (
                  <button
                    key={perk.perk_type}
                    onClick={() => !disabled && handleActivatePerk(perk.perk_type)}
                    disabled={disabled}
                    className={`w-full p-3 flex items-center gap-3 border transition-colors ${
                      disabled 
                        ? 'bg-panels border-white/10 opacity-50 cursor-not-allowed' 
                        : 'bg-primary/10 border-primary hover:bg-primary/20'
                    }`}
                    data-testid={`perk-${perk.perk_type}-btn`}
                  >
                    <Icon size={24} className={disabled ? 'text-text-disabled' : 'text-primary'} />
                    <div className="flex-1 text-left">
                      <p className="font-heading text-sm">{perk.name}</p>
                      <p className="text-xs text-text-secondary">{perk.description}</p>
                    </div>
                    <div className="text-right">
                      {perk.cooldown_remaining > 0 ? (
                        <span className="text-xs text-neutral font-mono">
                          {formatCountdown(perk.cooldown_remaining)}
                        </span>
                      ) : (
                        <span className="text-xs text-primary">
                          {perk.uses_remaining} left
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Support Modal */}
      {showSupport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" data-testid="support-modal">
          <div className="tactical-panel p-4 w-full max-w-sm bg-panels">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-lg text-enemy">REQUEST SUPPORT</h3>
              <button onClick={() => setShowSupport(false)} className="text-text-secondary hover:text-white">
                <X size={24} />
              </button>
            </div>
            
            <div className="space-y-3">
              <button
                onClick={() => handleRequestSupport('medic')}
                className="w-full p-4 flex items-center gap-3 bg-enemy/10 border border-enemy hover:bg-enemy/20 transition-colors"
                data-testid="call-medic-btn"
              >
                <FirstAidKit size={28} className="text-enemy" />
                <div className="text-left">
                  <p className="font-heading text-enemy">CALL MEDIC</p>
                  <p className="text-xs text-text-secondary">Request immediate medical assistance</p>
                </div>
              </button>
              
              <button
                onClick={() => handleRequestSupport('artillery')}
                className="w-full p-4 flex items-center gap-3 bg-neutral/10 border border-neutral hover:bg-neutral/20 transition-colors"
                data-testid="call-artillery-btn"
              >
                <Target size={28} className="text-neutral" />
                <div className="text-left">
                  <p className="font-heading text-neutral">REQUEST ARTILLERY</p>
                  <p className="text-xs text-text-secondary">Mark position for fire support</p>
                </div>
              </button>
              
              <button
                onClick={() => handleRequestSupport('ammo')}
                className="w-full p-4 flex items-center gap-3 bg-ally/10 border border-ally hover:bg-ally/20 transition-colors"
                data-testid="call-ammo-btn"
              >
                <Package size={28} className="text-ally" />
                <div className="text-left">
                  <p className="font-heading text-ally">REQUEST AMMO</p>
                  <p className="text-xs text-text-secondary">Request ammunition resupply</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-Game Shop Modal */}
      {showShop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" data-testid="shop-modal">
          <div className="tactical-panel p-4 w-full max-w-md bg-panels max-h-[80vh] overflow-y-auto mobile-safe-area">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-lg text-primary">TACTICAL SHOP</h3>
              <button onClick={() => setShowShop(false)} className="text-text-secondary hover:text-white">
                <X size={24} />
              </button>
            </div>

            {/* Current Inventory */}
            {inventory?.inventory && Object.keys(inventory.inventory).length > 0 && (
              <div className="mb-4 p-3 bg-panels/50 border border-white/10">
                <p className="text-xs text-text-secondary mb-2">YOUR INVENTORY</p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(inventory.inventory).map(([type, count]) => (
                    count > 0 && (
                      <span key={type} className="px-2 py-1 bg-primary/20 text-primary text-xs font-mono">
                        {type.replace('_', ' ').toUpperCase()}: {count}
                      </span>
                    )
                  ))}
                </div>
              </div>
            )}

            {/* Available Perks for Purchase */}
            <div className="space-y-3">
              <p className="text-xs text-text-secondary">AVAILABLE FOR PURCHASE</p>
              {catalog?.perks && Object.entries(catalog.perks)
                .filter(([_, perk]) => perk.purchasable_in_game)
                .map(([type, perk]) => {
                  const Icon = {
                    med_kit: FirstAidKit,
                    artillery: Target,
                    emp: Lightning,
                    spy: Binoculars,
                  }[type] || Lightning;

                  return (
                    <div
                      key={type}
                      className="p-3 bg-panels border border-white/20 flex items-center gap-3"
                    >
                      <div className="w-10 h-10 flex items-center justify-center bg-primary/20 border border-primary">
                        <Icon size={22} className="text-primary" />
                      </div>
                      <div className="flex-1">
                        <p className="font-heading text-sm">{perk.name}</p>
                        <p className="text-xs text-text-secondary">{perk.description}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-primary font-bold">${perk.price.toFixed(2)}</p>
                        <div className="flex gap-1 mt-1">
                          {catalog.payment_methods?.includes('stripe') && (
                            <button
                              onClick={() => handleInGamePurchase(type, 'stripe')}
                              disabled={purchasing === type}
                              className="p-1 bg-[#635BFF]/20 border border-[#635BFF]/50 hover:bg-[#635BFF]/30 transition-colors disabled:opacity-50"
                              title="Pay with Card"
                              data-testid={`buy-${type}-stripe`}
                            >
                              <CreditCard size={16} className="text-[#635BFF]" />
                            </button>
                          )}
                          {catalog.payment_methods?.includes('paypal') && (
                            <button
                              onClick={() => handleInGamePurchase(type, 'paypal')}
                              disabled={purchasing === type}
                              className="p-1 bg-[#00457C]/20 border border-[#00457C]/50 hover:bg-[#00457C]/30 transition-colors disabled:opacity-50"
                              title="Pay with PayPal"
                              data-testid={`buy-${type}-paypal`}
                            >
                              <PaypalLogo size={16} className="text-[#00457C]" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              
              {catalog?.perks && Object.values(catalog.perks).every(p => !p.purchasable_in_game) && (
                <p className="text-text-secondary text-sm text-center py-4">
                  No perks available for in-game purchase
                </p>
              )}
            </div>

            {/* Link to full shop */}
            <button
              onClick={() => window.open('/shop', '_blank')}
              className="w-full mt-4 p-3 border border-primary/30 text-primary text-sm hover:bg-primary/10 transition-colors"
            >
              Visit Full Shop for Packs &amp; More
            </button>
          </div>
        </div>
      )}

      {/* Notification Permission Banner */}
      {pushPermission === 'default' && (
        <div className="fixed bottom-20 left-4 right-4 md:left-auto md:right-4 md:w-80 z-40 safe-bottom">
          <div className="tactical-panel p-3 bg-panels/95 backdrop-blur-md border-primary/50">
            <div className="flex items-start gap-3">
              <Bell size={20} className="text-primary flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-heading">Enable Notifications?</p>
                <p className="text-xs text-text-secondary mb-2">
                  Get alerts for zone captures, missions, and broadcasts
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={requestPushPermission}
                    className="px-3 py-1 bg-primary/20 border border-primary text-primary text-xs hover:bg-primary/30 transition-colors"
                  >
                    Enable
                  </button>
                  <button
                    onClick={() => {}} // Just hides it by not doing anything - permission stays 'default'
                    className="px-3 py-1 border border-white/20 text-text-secondary text-xs hover:bg-white/5 transition-colors"
                  >
                    Later
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Medic Heal Code Modal */}
      {showMedicHeal && healCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70" data-testid="medic-code-modal">
          <div className="tactical-panel p-6 w-full max-w-sm bg-panels text-center">
            <Bandaids size={48} className="mx-auto mb-4 text-ally" />
            <h3 className="font-heading text-xl text-ally mb-2">HEAL CODE</h3>
            <p className="text-sm text-text-secondary mb-4">
              Give this code to the wounded player
            </p>
            
            <div className="bg-background border-2 border-ally p-6 mb-4">
              <p className="font-mono text-5xl text-ally tracking-[0.3em]" data-testid="heal-code-display">
                {healCode}
              </p>
            </div>
            
            <p className="text-xs text-text-secondary mb-4">
              Code expires in 5 minutes
              {healCodeExpiry && (
                <span className="block text-neutral mt-1">
                  Expires at {healCodeExpiry.toLocaleTimeString()}
                </span>
              )}
            </p>
            
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setShowMedicHeal(false);
                  setHealCode(null);
                }}
                className="flex-1 py-3 border border-white/20 text-text-secondary hover:bg-white/5"
              >
                Close
              </button>
              <button
                onClick={handleGenerateHealCode}
                className="flex-1 glow-btn glow-btn-ally py-3"
              >
                New Code
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
