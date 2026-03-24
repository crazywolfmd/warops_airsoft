# Gremlins WarOps - Product Requirements Document

## Original Problem Statement
Build a dark-theme tactical web platform for organizing and running Airsoft tactical field games in real time. Features include player registration, team management, scheduled games, live objectives on map, admin command dashboard with real-time player tracking, mission assignment, scoring, and dynamic game events. Mobile-first design.

## Architecture

### Tech Stack
- **Frontend**: React 19 + Tailwind CSS + Leaflet (react-leaflet) + Phosphor Icons + Framer Motion
- **Backend**: FastAPI + Motor (async MongoDB driver) + PyJWT + bcrypt
- **Database**: MongoDB
- **Real-time**: Polling-based (3-second intervals)
- **Maps**: Leaflet with CartoDB Dark Matter tiles

### User Personas
1. **Player**: Registers, joins teams, participates in games, uses perks and support calls
2. **Team Leader**: Manages team members, communicates with team
3. **Admin (Game Master)**: Creates games, controls battlefield, assigns missions, manages scoring

## Core Requirements (Static)

### Authentication
- JWT-based authentication
- Player registration with callsign
- Role-based access control (player, team_leader, admin)

### Team Management
- Create/join/leave teams
- Team tags (3-5 chars)
- Team member listing

### Game System
- Game types: CTF, Domination, Attack/Defend, Sector Control, Custom
- Game lifecycle: scheduled → active → paused → ended
- Factions: Alpha (blue) and Bravo (red)
- Scoring system with configurable rules

### Map System
- Leaflet with dark tiles (CartoDB Dark Matter)
- POI markers (objectives, flags, respawns, supply drops)
- Zone polygons with faction colors
- Player position tracking (GPS)

### Perk System
- Med Kit, Artillery Strike, EMP Strike, Recon Drone, Ammo Supply
- Cooldowns and limited uses per game

### Support System
- Call Medic, Call Artillery, Call Ammo
- Location-based requests visible to team/admin

## What's Been Implemented (Jan 2026)

### Backend (100%)
- ✅ User registration/login with JWT
- ✅ Team CRUD operations
- ✅ Game CRUD with full lifecycle
- ✅ POI and Zone management
- ✅ Mission system
- ✅ Perk activation with cooldowns
- ✅ Support request system
- ✅ Player location updates
- ✅ Game state polling endpoints
- ✅ Admin state endpoint (sees all players)
- ✅ Broadcast system
- ✅ Supply drop spawning
- ✅ Analytics endpoints

### Frontend (100%)
- ✅ Login/Register page with tactical theme
- ✅ Dashboard with stats and operations list
- ✅ Games list with filters
- ✅ Game detail page with Leaflet map preview
- ✅ Active game page with full HUD
  - Real-time map with player markers
  - Faction status display
  - Score overlay
  - Perk system modal
  - Support request modal
  - Broadcast notifications
- ✅ Teams list and detail pages
- ✅ Team creation page
- ✅ Profile page with stats
- ✅ Admin dashboard
- ✅ Admin command center with live map
- ✅ Analytics page with Recharts

### Design
- ✅ Dark tactical/military HUD theme
- ✅ Colors: #0f1115 (bg), #1a1d24 (panels), #00ff9c (primary), #ff3b3b (enemy), #3ba4ff (ally)
- ✅ Orbitron + Rajdhani fonts
- ✅ Corner brackets decorations
- ✅ Scanline overlay effect
- ✅ Glow buttons with hover states
- ✅ Mobile-first responsive design

## Prioritized Backlog

### P0 (Critical) - DONE
- Core authentication ✅
- Game management ✅
- Live map view ✅

### P1 (High Priority)
- Zone drawing tool in map editor
- Player elimination/respawn tracking
- Push notifications for mobile
- Offline mode support

### P2 (Medium Priority)
- Tournament mode
- League rankings
- Advanced analytics with heatmaps
- Team chat integration
- Photo/video capture during games

### P3 (Nice to Have)
- AI match analytics
- Heatmap replays
- Drone camera integration
- Voice chat integration

## Next Tasks
1. Implement zone drawing tool for admins
2. Add player status tracking (alive/down/respawning)
3. Implement push notifications
4. Add game history and replay viewing
5. Enhance analytics with movement heatmaps
