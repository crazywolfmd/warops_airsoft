# Gremlins WarOps - Product Requirements Document

## Original Problem Statement
Build a dark-theme tactical web platform for organizing and running Airsoft tactical field games in real time.

## Architecture

### Tech Stack
- **Frontend**: React 19 + Tailwind CSS + Leaflet (react-leaflet) + Phosphor Icons + Framer Motion + Recharts
- **Backend**: FastAPI + Motor (async MongoDB driver) + PyJWT + bcrypt
- **Database**: MongoDB
- **Real-time**: Polling-based (3-second intervals)
- **Maps**: Leaflet with multiple tile layers (CartoDB Dark, Satellite, Street)

### User Personas
1. **Player**: Registers, joins teams, participates in games, uses perks and support calls
2. **Team Leader**: Manages team, can send team broadcasts
3. **Admin (Game Master)**: Creates games, controls battlefield, sends global broadcasts

## What's Been Implemented (Jan 2026)

### Phase 1 - MVP (Complete)
- ✅ JWT authentication with role-based access
- ✅ Team CRUD operations
- ✅ Game CRUD with full lifecycle
- ✅ POI and Zone management
- ✅ Mission system
- ✅ Perk system (Med Kit, Artillery, EMP, Recon, Ammo)
- ✅ Support request system
- ✅ GPS player location tracking
- ✅ Analytics dashboard

### Phase 2 - New Features (Complete)
- ✅ **Zone Drawing Tool**: Admin can draw polygon zones on map by clicking points
- ✅ **Player Respawn Tracking**: 
  - "I'M HIT" button for players to report elimination
  - Full-screen respawn overlay with countdown timer
  - Server-side respawn time validation
- ✅ **Map Layer Toggle**: Switch between Tactical/Satellite/Street views
- ✅ **Broadcast System Enhancement**:
  - Global broadcasts (GM only)
  - Team-only broadcasts (Team Leaders to their faction)
  - Faction filter in broadcast UI
- ✅ **Sector Control Game Type**:
  - Map divided into sectors with progressive capture
  - Base points per sector per minute
  - Multiplier system for deeper captures
  - Automatic sector scoring calculation

### Backend Endpoints Added
- POST `/api/games/{id}/player/eliminate` - Report player elimination
- POST `/api/games/{id}/player/respawn` - Request respawn
- PUT `/api/games/{id}/zones/{zone_id}` - Update zone properties
- POST `/api/games/{id}/zones/{zone_id}/capture` - Capture a zone
- POST `/api/games/{id}/calculate-sector-scores` - Calculate sector scoring

### Frontend Pages Updated
- ActiveGamePage: Respawn overlay, map layer toggle, elimination button
- AdminCommandPage: Zone drawing tool, sector scoring config, enhanced broadcast
- CreateGamePage: Sector control game type with info panel

## Prioritized Backlog

### P1 (Next)
- Push notifications for mobile alerts (WebSocket or Service Worker)
- Team chat integration
- Zone neighbor configuration for adjacency rules

### P2 (Future)
- Tournament mode with brackets
- League rankings and seasons
- AI match analytics
- Heatmap replays of player movement
- Photo/video capture during games

## Next Tasks
1. Implement WebSocket or Service Worker for push notifications
2. Add team chat within games
3. Build tournament bracket system
4. Add zone neighbor adjacency validation
