# Gremlins WarOps - Product Requirements Document

## Original Problem Statement
Build a dark-theme tactical web platform for organizing and running Airsoft tactical field games in real time with monetization through perk and pack purchases.

## Architecture

### Tech Stack
- **Frontend**: React 19 + Tailwind CSS + Leaflet + Phosphor Icons + Recharts
- **Backend**: FastAPI + Motor (MongoDB) + PyJWT + bcrypt + Stripe
- **Database**: MongoDB
- **Payments**: Stripe (primary), PayPal (configured but needs client credentials)
- **Real-time**: Polling-based (3-second intervals)
- **Maps**: Leaflet with multiple tile layers

## What's Been Implemented (Jan 2026)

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

### Payment System (NEW)
- ✅ **Stripe Integration** with checkout sessions
- ✅ **Individual Perks** purchasable in-game:
  - Med Kit: $1.00
  - Artillery Strike: $3.00
  - EMP Strike: $2.00
  - Spy: $5.00
- ✅ **Perk Packs** purchasable pre-game:
  - Starter Pack: $5.00 (first-time only) - 5 Med, 1 Art, 1 EMP
  - Pro Pack: $25.00 (unlimited) - 20 Med, 3 Art, 2 EMP, 1 Spy
- ✅ **Bulk Discount**: 10% off when buying 10+ of same perk
- ✅ **User Inventory System** with persistent storage
- ✅ **Purchase History** tracking
- ✅ **Shop Page** with tabs for perks/packs
- ✅ **Payment Result Pages** (success/cancel)

### Payment Endpoints
- GET `/api/payments/catalog` - Get all perks/packs with prices
- POST `/api/payments/calculate-price` - Calculate with bulk discount
- POST `/api/payments/stripe/perk/checkout` - Create Stripe checkout for perk
- POST `/api/payments/stripe/pack/checkout` - Create Stripe checkout for pack
- GET `/api/payments/stripe/status/{session_id}` - Verify payment & fulfill
- GET `/api/payments/inventory` - Get user's perk inventory
- POST `/api/payments/use-perk/{game_id}` - Consume a perk from inventory

## Pricing Summary

| Item | Price | Notes |
|------|-------|-------|
| Med Kit | $1.00 | Instant revive |
| Artillery Strike | $3.00 | Area fire support |
| EMP Strike | $2.00 | Disables enemy electronics |
| Spy | $5.00 | Reveals enemies for 10s (1x per game) |
| Starter Pack | $5.00 | First purchase only, worth $10 |
| Pro Pack | $25.00 | Unlimited, worth $38 |
| Bulk (10+) | -10% | Same perk type |

## Next Tasks
1. Configure PayPal credentials for dual payment support
2. Add in-game perk purchase flow (during active game)
3. Add subscription/season pass options
4. Build perk usage analytics for admins
5. Add referral/affiliate program
