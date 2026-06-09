# Gremlins WarOps - Product Requirements Document

## Original Problem Statement
Build a dark-theme tactical web platform for organizing and running Airsoft tactical field games in real time with monetization through perk and pack purchases.

## Architecture

### Tech Stack
- **Frontend**: React 19 + Tailwind CSS + Leaflet + Phosphor Icons + Recharts
- **Backend**: FastAPI + Motor (MongoDB) + PyJWT + bcrypt + Stripe + PayPal Server SDK
- **Database**: MongoDB
- **Payments**: Stripe (primary) + PayPal (sandbox configured)
- **Real-time**: Polling-based (3-second intervals)
- **Maps**: Leaflet with multiple tile layers

## What's Been Implemented (June 2026)

### Core Platform
- ✅ JWT authentication with role-based access
- ✅ Team management (create/join/leave)
- ✅ Game management with full lifecycle
- ✅ Live tactical map with GPS tracking
- ✅ Perk system with cooldowns
- ✅ Support call system
- ✅ Mission system
- ✅ Zone drawing tool
- ✅ Player respawn tracking with countdown
- ✅ Map layer toggle (Tactical/Satellite/Street)
- ✅ Sector Control game type with progressive scoring
- ✅ Analytics dashboard

### Payment System
- ✅ **Stripe Integration** with checkout sessions
- ✅ **PayPal Integration** with Orders API (sandbox)
- ✅ **Payment Method Selection Modal** - Users choose Stripe or PayPal
- ✅ **Individual Perks** purchasable:
  - Med Kit: $1.00
  - Artillery Strike: $3.00
  - EMP Strike: $2.00
  - Spy: $5.00
- ✅ **Perk Packs** purchasable:
  - Starter Pack: $5.00 (first-time only) - 5 Med, 1 Art, 1 EMP
  - Pro Pack: $25.00 (unlimited) - 20 Med, 3 Art, 2 EMP, 1 Spy
- ✅ **Bulk Discount**: 10% off when buying 10+ of same perk
- ✅ **User Inventory System** with persistent storage
- ✅ **Purchase History** tracking
- ✅ **Shop Page** with tabs for perks/packs

### Admin Features
- ✅ **Admin Dashboard** with game management
- ✅ **Admin Command Center** for live game control
- ✅ **Admin Payments Analytics** (/admin/payments):
  - Transaction list with filtering (status, type, date range, search)
  - Summary cards (Total, Revenue, Paid, Pending, Avg Order)
  - CSV export functionality
  - User details (callsign, email) per transaction

### Payment Endpoints
**Stripe:**
- POST `/api/payments/stripe/perk/checkout` - Create Stripe checkout for perk
- POST `/api/payments/stripe/pack/checkout` - Create Stripe checkout for pack
- GET `/api/payments/stripe/status/{session_id}` - Verify payment & fulfill

**PayPal:**
- POST `/api/payments/paypal/perk/create-order` - Create PayPal order for perk
- POST `/api/payments/paypal/pack/create-order` - Create PayPal order for pack
- POST `/api/payments/paypal/capture/{order_id}` - Capture approved order
- GET `/api/payments/paypal/status/{order_id}` - Check order status

**Common:**
- GET `/api/payments/catalog` - Get all perks/packs with prices (includes payment_methods: ['stripe', 'paypal'])
- POST `/api/payments/calculate-price` - Calculate with bulk discount
- GET `/api/payments/inventory` - Get user's perk inventory
- POST `/api/payments/use-perk/{game_id}` - Consume a perk from inventory

**Admin:**
- GET `/api/admin/payments/transactions` - All transactions with user details
- GET `/api/admin/payments/summary` - Revenue analytics, top buyers

## Pricing Summary

| Item | Price | Notes | In-Game Purchase |
|------|-------|-------|-----------------|
| Med Kit | $1.00 | Instant revive | ✅ Yes |
| Artillery Strike | $3.00 | Area fire support | ✅ Yes |
| EMP Strike | $2.00 | Disables enemy electronics | ❌ No |
| Spy | $5.00 | Reveals enemies for 10s (1x per game) | ❌ No |
| Starter Pack | $5.00 | First purchase only, worth $10 | Shop only |
| Pro Pack | $25.00 | Unlimited, worth $38 | Shop only |
| Bulk (10+) | -10% | Same perk type | Shop only |

## Push Notifications (June 2026)
Dual notification system implemented:
- **Browser Push Notifications**: For when app is in background (requires permission)
- **In-App Toast Notifications**: Real-time alerts within the app

### Notified Events:
- Game Started / Paused / Ended
- Zone Captured (ally or enemy)
- Admin Broadcasts
- New Missions / Team Missions

## In-Game Purchases (June 2026)
- Shop button added to Active Game HUD
- Only perks with `purchasable_in_game: true` appear in the in-game shop
- **Admin can toggle purchasable perks per game** in Settings tab
- Supports both Stripe and PayPal payments
- Purchases immediately added to player inventory

## Medic System (June 2026)
- **Game Master assigns Medic role** to players via Admin Command Center > Players tab
- **Multiple medics allowed** per team/game
- **Medic "HEAL" button** appears in active game HUD for designated medics
- **6-digit heal code** generated with 5-minute expiry
- **Wounded player enters code** to use their Med Kit
- **Self-heal prevention**: Medics cannot use their own codes
- All heal codes logged for accountability

### Medic Flow:
```
1. GM assigns medic via Admin Command > Players tab
2. Medic (alive) clicks HEAL button → gets 6-digit code (e.g., "847291")
3. Medic tells code to wounded teammate
4. Wounded player enters code → Med Kit consumed → Player revived
```

## Perk Usage Analytics (June 2026)
- **Global Analytics** in `/analytics` page:
  - Total revenue, perks purchased, medic heals, pack revenue
  - Per-perk breakdown: count and revenue
  - Per-pack breakdown: count and revenue
- **Per-Game Analytics** in Admin Command Center:
  - Analytics tab shows game-specific stats
  - Revenue, player count, medic heals, transaction count
  - Perks used in-game and perks purchased for this game

## Admin Features
- **Delete Games** - Delete any game regardless of status
  - Confirmation modal showing all data to be deleted
  - Removes: game, events, missions, support requests, heal codes

## Admin Credentials
- **Email**: superadmin@warops.com
- **Password**: admin123

## Next Tasks (Backlog)
1. Add subscription/season pass options
2. Build perk usage analytics for admins
3. Add referral/affiliate program
4. Pre-game lobby chat for team strategy
5. Game history/replay viewing system
6. Tournament mode with league rankings
7. Spectator mode for eliminated players
8. Gift perks feature
