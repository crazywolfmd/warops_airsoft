from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone, timedelta
import jwt
import bcrypt

# Stripe integration
from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout, 
    CheckoutSessionResponse, 
    CheckoutStatusResponse, 
    CheckoutSessionRequest
)

# PayPal integration
from paypalserversdk.paypal_serversdk_client import PaypalServersdkClient
from paypalserversdk.http.auth.o_auth_2 import ClientCredentialsAuthCredentials
from paypalserversdk.models.order_request import OrderRequest
from paypalserversdk.models.checkout_payment_intent import CheckoutPaymentIntent
from paypalserversdk.models.purchase_unit_request import PurchaseUnitRequest
from paypalserversdk.models.amount_with_breakdown import AmountWithBreakdown
from paypalserversdk.logging.configuration.api_logging_configuration import LoggingConfiguration, RequestLoggingConfiguration, ResponseLoggingConfiguration

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Config
JWT_SECRET = os.environ.get('JWT_SECRET', 'gremlins-warops-secret-key-2024')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 24

# Create the main app
app = FastAPI(title="Gremlins WarOps API")

# Create routers
api_router = APIRouter(prefix="/api")
security = HTTPBearer()

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

# ============== MODELS ==============

# User Models
class UserCreate(BaseModel):
    email: EmailStr
    password: str
    callsign: str
    role: str = "player"  # player, team_leader, admin

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    callsign: str
    role: str
    team_id: Optional[str] = None
    created_at: str

class UserProfile(BaseModel):
    id: str
    email: str
    callsign: str
    role: str
    team_id: Optional[str] = None
    stats: Dict[str, Any] = {}

# Team Models
class TeamCreate(BaseModel):
    name: str
    tag: str  # 3-5 char tag
    description: Optional[str] = None

class TeamResponse(BaseModel):
    id: str
    name: str
    tag: str
    description: Optional[str] = None
    leader_id: str
    member_ids: List[str] = []
    created_at: str

class TeamInvite(BaseModel):
    user_id: str

# Game Models
class POICreate(BaseModel):
    type: str  # flag, domination, objective, bomb_site, respawn, supply_drop, vip
    name: str
    lat: float
    lng: float
    radius: float = 10.0  # meters
    faction: Optional[str] = None

class ZoneCreate(BaseModel):
    name: str
    points: List[Dict[str, float]]  # [{lat, lng}, ...]
    zone_type: str  # capture, restricted, spawn, sector
    faction: Optional[str] = None
    sector_index: Optional[int] = None  # For sector_control game type
    base_points: int = 10  # Points per minute when captured
    multiplier: float = 1.0  # Score multiplier based on sector position
    neighbors: List[str] = []  # IDs of neighboring zones

class GameCreate(BaseModel):
    name: str
    description: Optional[str] = None
    game_type: str  # ctf, domination, attack_defend, sector_control, custom
    start_time: str  # ISO datetime
    duration_minutes: int = 60
    factions: List[str] = ["Alpha", "Bravo"]
    scoring_rules: Dict[str, int] = {}
    respawn_time_seconds: int = 30
    center_lat: float
    center_lng: float
    zoom_level: int = 16

class GameResponse(BaseModel):
    id: str
    name: str
    description: Optional[str] = None
    game_type: str
    status: str  # scheduled, active, paused, ended
    start_time: str
    duration_minutes: int
    factions: List[str]
    scoring_rules: Dict[str, int]
    respawn_time_seconds: int
    center_lat: float
    center_lng: float
    zoom_level: int
    pois: List[Dict] = []
    zones: List[Dict] = []
    teams: Dict[str, List[str]] = {}  # faction -> team_ids
    scores: Dict[str, int] = {}  # faction -> score
    created_at: str
    created_by: str

# Mission Models
class MissionCreate(BaseModel):
    game_id: str
    title: str
    description: str
    faction: Optional[str] = None  # None = all factions
    objective_type: str  # capture, defend, escort, destroy
    target_poi_id: Optional[str] = None
    points: int = 100
    time_limit_minutes: Optional[int] = None

class MissionResponse(BaseModel):
    id: str
    game_id: str
    title: str
    description: str
    faction: Optional[str] = None
    objective_type: str
    target_poi_id: Optional[str] = None
    points: int
    time_limit_minutes: Optional[int] = None
    status: str  # active, completed, failed
    created_at: str

# Perk Models
class PerkActivation(BaseModel):
    game_id: str
    perk_type: str  # med_kit, artillery, emp, recon, ammo
    target_lat: Optional[float] = None
    target_lng: Optional[float] = None

class PerkConfig(BaseModel):
    perk_type: str
    name: str
    description: str
    cooldown_seconds: int
    uses_per_game: int
    radius: float = 0

# Support Request Models
class SupportRequest(BaseModel):
    game_id: str
    request_type: str  # medic, artillery, ammo, reinforcement
    lat: float
    lng: float
    message: Optional[str] = None

# Player Location Update
class LocationUpdate(BaseModel):
    game_id: str
    lat: float
    lng: float

# Game Join
class GameJoin(BaseModel):
    team_id: str
    faction: str

# Player Status Update (for respawn tracking)
class PlayerStatusUpdate(BaseModel):
    status: str  # alive, down, respawning
    respawn_time: Optional[str] = None  # ISO datetime when player will respawn

# Broadcast Message (Global or Team Lead)
class BroadcastMessage(BaseModel):
    text: str
    faction: Optional[str] = None  # None = global (GM only)
    sender_type: str = "admin"  # admin (GM) or team_leader

# Zone Capture
class ZoneCapture(BaseModel):
    zone_id: str
    faction: str

# ============== AUTH HELPERS ==============

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_token(user_id: str, role: str) -> str:
    payload = {
        "user_id": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload["user_id"]}, {"_id": 0, "password": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def require_admin(user: dict = Depends(get_current_user)):
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user

# ============== AUTH ROUTES ==============

@api_router.post("/auth/register", response_model=dict)
async def register(user: UserCreate):
    existing = await db.users.find_one({"email": user.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "email": user.email,
        "password": hash_password(user.password),
        "callsign": user.callsign,
        "role": user.role,
        "team_id": None,
        "stats": {"games_played": 0, "objectives_completed": 0, "total_points": 0},
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.users.insert_one(user_doc)
    
    token = create_token(user_id, user.role)
    return {"token": token, "user": {k: v for k, v in user_doc.items() if k not in ["password", "_id"]}}

@api_router.post("/auth/login", response_model=dict)
async def login(creds: UserLogin):
    user = await db.users.find_one({"email": creds.email})
    if not user or not verify_password(creds.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_token(user["id"], user["role"])
    return {"token": token, "user": {k: v for k, v in user.items() if k not in ["password", "_id"]}}

@api_router.get("/auth/me", response_model=UserProfile)
async def get_me(user: dict = Depends(get_current_user)):
    return user

@api_router.put("/auth/profile", response_model=UserProfile)
async def update_profile(update: dict, user: dict = Depends(get_current_user)):
    allowed = {"callsign"}
    updates = {k: v for k, v in update.items() if k in allowed}
    if updates:
        await db.users.update_one({"id": user["id"]}, {"$set": updates})
    updated = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password": 0})
    return updated

# ============== TEAM ROUTES ==============

@api_router.post("/teams", response_model=TeamResponse)
async def create_team(team: TeamCreate, user: dict = Depends(get_current_user)):
    if user.get("team_id"):
        raise HTTPException(status_code=400, detail="Already in a team")
    
    team_id = str(uuid.uuid4())
    team_doc = {
        "id": team_id,
        "name": team.name,
        "tag": team.tag.upper()[:5],
        "description": team.description,
        "leader_id": user["id"],
        "member_ids": [user["id"]],
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.teams.insert_one(team_doc)
    await db.users.update_one({"id": user["id"]}, {"$set": {"team_id": team_id, "role": "team_leader"}})
    
    return {k: v for k, v in team_doc.items() if k != "_id"}

@api_router.get("/teams", response_model=List[TeamResponse])
async def list_teams():
    teams = await db.teams.find({}, {"_id": 0}).to_list(100)
    return teams

@api_router.get("/teams/{team_id}", response_model=TeamResponse)
async def get_team(team_id: str):
    team = await db.teams.find_one({"id": team_id}, {"_id": 0})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    return team

@api_router.post("/teams/{team_id}/join")
async def join_team(team_id: str, user: dict = Depends(get_current_user)):
    if user.get("team_id"):
        raise HTTPException(status_code=400, detail="Already in a team")
    
    team = await db.teams.find_one({"id": team_id})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    
    await db.teams.update_one({"id": team_id}, {"$push": {"member_ids": user["id"]}})
    await db.users.update_one({"id": user["id"]}, {"$set": {"team_id": team_id}})
    return {"message": "Joined team successfully"}

@api_router.post("/teams/{team_id}/leave")
async def leave_team(team_id: str, user: dict = Depends(get_current_user)):
    team = await db.teams.find_one({"id": team_id})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    if user["id"] not in team.get("member_ids", []):
        raise HTTPException(status_code=400, detail="Not in this team")
    if team["leader_id"] == user["id"]:
        raise HTTPException(status_code=400, detail="Leaders cannot leave. Transfer leadership first.")
    
    await db.teams.update_one({"id": team_id}, {"$pull": {"member_ids": user["id"]}})
    await db.users.update_one({"id": user["id"]}, {"$set": {"team_id": None}})
    return {"message": "Left team successfully"}

@api_router.get("/teams/{team_id}/members", response_model=List[UserResponse])
async def get_team_members(team_id: str):
    team = await db.teams.find_one({"id": team_id})
    if not team:
        raise HTTPException(status_code=404, detail="Team not found")
    members = await db.users.find({"id": {"$in": team.get("member_ids", [])}}, {"_id": 0, "password": 0}).to_list(50)
    return members

# ============== GAME ROUTES ==============

@api_router.post("/games", response_model=GameResponse)
async def create_game(game: GameCreate, user: dict = Depends(require_admin)):
    game_id = str(uuid.uuid4())
    
    # Default purchasable perks based on global settings
    purchasable_perks = {k: v.get("purchasable_in_game", False) for k, v in PERKS.items()}
    
    game_doc = {
        "id": game_id,
        "name": game.name,
        "description": game.description,
        "game_type": game.game_type,
        "status": "scheduled",
        "start_time": game.start_time,
        "duration_minutes": game.duration_minutes,
        "factions": game.factions,
        "scoring_rules": game.scoring_rules or {"objective": 100, "zone_per_minute": 10, "elimination": 25},
        "respawn_time_seconds": game.respawn_time_seconds,
        "center_lat": game.center_lat,
        "center_lng": game.center_lng,
        "zoom_level": game.zoom_level,
        "pois": [],
        "zones": [],
        "teams": {f: [] for f in game.factions},
        "scores": {f: 0 for f in game.factions},
        "players": {},  # user_id -> {faction, team_id, status, lat, lng, is_medic}
        "perks_config": get_default_perks(),
        "purchasable_perks": purchasable_perks,  # Per-game purchasable settings
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": user["id"]
    }
    await db.games.insert_one(game_doc)
    return {k: v for k, v in game_doc.items() if k not in ["_id", "players", "perks_config"]}

@api_router.get("/games", response_model=List[GameResponse])
async def list_games(game_status: Optional[str] = None):
    query = {}
    if game_status:
        query["status"] = game_status
    games = await db.games.find(query, {"_id": 0, "players": 0, "perks_config": 0}).to_list(100)
    return games

@api_router.get("/games/{game_id}", response_model=dict)
async def get_game(game_id: str):
    game = await db.games.find_one({"id": game_id}, {"_id": 0})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    return game

@api_router.post("/games/{game_id}/join")
async def join_game(game_id: str, join: GameJoin, user: dict = Depends(get_current_user)):
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    if game["status"] not in ["scheduled", "active"]:
        raise HTTPException(status_code=400, detail="Cannot join this game")
    if join.faction not in game["factions"]:
        raise HTTPException(status_code=400, detail="Invalid faction")
    
    player_data = {
        "faction": join.faction,
        "team_id": join.team_id,
        "status": "alive",
        "lat": game["center_lat"],
        "lng": game["center_lng"],
        "perks_used": {},
        "last_perk_time": {},
        "respawn_at": None,  # ISO datetime when player can respawn
        "deaths": 0,
        "eliminations": 0
    }
    
    await db.games.update_one(
        {"id": game_id},
        {
            "$set": {f"players.{user['id']}": player_data},
            "$addToSet": {f"teams.{join.faction}": join.team_id}
        }
    )
    return {"message": "Joined game successfully", "faction": join.faction}

@api_router.post("/games/{game_id}/player/eliminate")
async def eliminate_player(game_id: str, user: dict = Depends(get_current_user)):
    """Player reports their own elimination"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    if game["status"] != "active":
        raise HTTPException(status_code=400, detail="Game not active")
    
    player = game.get("players", {}).get(user["id"])
    if not player:
        raise HTTPException(status_code=400, detail="Not in this game")
    
    respawn_seconds = game.get("respawn_time_seconds", 30)
    respawn_at = (datetime.now(timezone.utc) + timedelta(seconds=respawn_seconds)).isoformat()
    
    await db.games.update_one(
        {"id": game_id},
        {
            "$set": {
                f"players.{user['id']}.status": "down",
                f"players.{user['id']}.respawn_at": respawn_at
            },
            "$inc": {f"players.{user['id']}.deaths": 1}
        }
    )
    
    return {
        "message": "Elimination recorded",
        "respawn_at": respawn_at,
        "respawn_seconds": respawn_seconds
    }

@api_router.post("/games/{game_id}/player/respawn")
async def respawn_player(game_id: str, user: dict = Depends(get_current_user)):
    """Player respawns after waiting the required time"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    if game["status"] != "active":
        raise HTTPException(status_code=400, detail="Game not active")
    
    player = game.get("players", {}).get(user["id"])
    if not player:
        raise HTTPException(status_code=400, detail="Not in this game")
    
    if player.get("status") != "down":
        raise HTTPException(status_code=400, detail="Player is not down")
    
    # Check if respawn time has passed
    respawn_at = player.get("respawn_at")
    if respawn_at:
        respawn_time = datetime.fromisoformat(respawn_at)
        if datetime.now(timezone.utc) < respawn_time:
            remaining = (respawn_time - datetime.now(timezone.utc)).total_seconds()
            raise HTTPException(status_code=400, detail=f"Must wait {int(remaining)} more seconds")
    
    await db.games.update_one(
        {"id": game_id},
        {
            "$set": {
                f"players.{user['id']}.status": "alive",
                f"players.{user['id']}.respawn_at": None
            }
        }
    )
    
    return {"message": "Respawned successfully"}

# ============== MEDIC SYSTEM ROUTES ==============

class MedicAssignment(BaseModel):
    player_id: str
    is_medic: bool

class HealCodeUse(BaseModel):
    code: str

class PurchasablePerksUpdate(BaseModel):
    purchasable_perks: dict  # {"med_kit": true, "artillery": false, ...}

@api_router.put("/games/{game_id}/purchasable-perks")
async def update_purchasable_perks(game_id: str, update: PurchasablePerksUpdate, user: dict = Depends(require_admin)):
    """Update which perks can be purchased during this game"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    # Validate perk types
    valid_perks = set(PERKS.keys())
    for perk_type in update.purchasable_perks.keys():
        if perk_type not in valid_perks:
            raise HTTPException(status_code=400, detail=f"Invalid perk type: {perk_type}")
    
    await db.games.update_one(
        {"id": game_id},
        {"$set": {"purchasable_perks": update.purchasable_perks}}
    )
    
    return {"message": "Purchasable perks updated", "purchasable_perks": update.purchasable_perks}

@api_router.get("/games/{game_id}/players")
async def get_game_players(game_id: str, user: dict = Depends(require_admin)):
    """Get all players in a game with their details"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    players = game.get("players", {})
    player_list = []
    
    for player_id, player_data in players.items():
        # Get user details
        user_doc = await db.users.find_one({"id": player_id}, {"_id": 0, "password": 0})
        if user_doc:
            player_list.append({
                "id": player_id,
                "callsign": user_doc.get("callsign", "Unknown"),
                "email": user_doc.get("email"),
                "faction": player_data.get("faction"),
                "team_id": player_data.get("team_id"),
                "status": player_data.get("status", "alive"),
                "is_medic": player_data.get("is_medic", False),
                "deaths": player_data.get("deaths", 0),
                "eliminations": player_data.get("eliminations", 0)
            })
    
    return player_list

@api_router.post("/games/{game_id}/medic/assign")
async def assign_medic(game_id: str, assignment: MedicAssignment, user: dict = Depends(require_admin)):
    """Assign or remove medic role from a player"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    player = game.get("players", {}).get(assignment.player_id)
    if not player:
        raise HTTPException(status_code=400, detail="Player not in this game")
    
    await db.games.update_one(
        {"id": game_id},
        {"$set": {f"players.{assignment.player_id}.is_medic": assignment.is_medic}}
    )
    
    return {"message": f"Medic status {'assigned' if assignment.is_medic else 'removed'}"}

@api_router.post("/games/{game_id}/medic/generate-code")
async def generate_heal_code(game_id: str, user: dict = Depends(get_current_user)):
    """Medic generates a heal code for a wounded player"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    if game["status"] != "active":
        raise HTTPException(status_code=400, detail="Game not active")
    
    player = game.get("players", {}).get(user["id"])
    if not player:
        raise HTTPException(status_code=400, detail="Not in this game")
    
    if not player.get("is_medic"):
        raise HTTPException(status_code=403, detail="Only medics can generate heal codes")
    
    if player.get("status") == "down":
        raise HTTPException(status_code=400, detail="Cannot generate code while down")
    
    # Generate unique 6-digit code
    import random
    code = ''.join([str(random.randint(0, 9)) for _ in range(6)])
    
    # Store the code with 5 minute expiry
    heal_code = {
        "id": str(uuid.uuid4()),
        "code": code,
        "game_id": game_id,
        "medic_id": user["id"],
        "medic_callsign": user.get("callsign", "Unknown"),
        "used": False,
        "used_by": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat()
    }
    await db.heal_codes.insert_one(heal_code)
    
    return {
        "code": code,
        "expires_in_seconds": 300,
        "expires_at": heal_code["expires_at"]
    }

@api_router.post("/games/{game_id}/medic/use-code")
async def use_heal_code(game_id: str, heal: HealCodeUse, user: dict = Depends(get_current_user)):
    """Wounded player uses a heal code to activate their Med Kit"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    if game["status"] != "active":
        raise HTTPException(status_code=400, detail="Game not active")
    
    player = game.get("players", {}).get(user["id"])
    if not player:
        raise HTTPException(status_code=400, detail="Not in this game")
    
    if player.get("status") != "down":
        raise HTTPException(status_code=400, detail="You are not wounded")
    
    # Find the heal code
    heal_code = await db.heal_codes.find_one({
        "code": heal.code,
        "game_id": game_id,
        "used": False
    })
    
    if not heal_code:
        raise HTTPException(status_code=400, detail="Invalid or already used code")
    
    # Check if code is expired
    expires_at = datetime.fromisoformat(heal_code["expires_at"])
    if datetime.now(timezone.utc) > expires_at:
        raise HTTPException(status_code=400, detail="Code has expired")
    
    # Check if medic is trying to heal themselves
    if heal_code["medic_id"] == user["id"]:
        raise HTTPException(status_code=400, detail="Medics cannot heal themselves")
    
    # Check if player has Med Kit in inventory
    user_doc = await db.users.find_one({"id": user["id"]})
    med_kit_count = user_doc.get("inventory", {}).get("med_kit", 0)
    
    if med_kit_count <= 0:
        raise HTTPException(status_code=400, detail="No Med Kit in inventory")
    
    # Use the code and heal the player
    await db.heal_codes.update_one(
        {"id": heal_code["id"]},
        {"$set": {
            "used": True,
            "used_by": user["id"],
            "used_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    # Consume one Med Kit from inventory
    await db.users.update_one(
        {"id": user["id"]},
        {"$inc": {"inventory.med_kit": -1}}
    )
    
    # Revive the player
    await db.games.update_one(
        {"id": game_id},
        {"$set": {
            f"players.{user['id']}.status": "alive",
            f"players.{user['id']}.respawn_at": None
        }}
    )
    
    # Log the heal event
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "medic_heal",
        "medic_id": heal_code["medic_id"],
        "patient_id": user["id"],
        "code": heal.code,
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    await db.game_events.insert_one(event)
    
    return {
        "message": "Healed successfully!",
        "healed_by": heal_code["medic_callsign"]
    }

@api_router.get("/games/{game_id}/medic/active-codes")
async def get_active_heal_codes(game_id: str, user: dict = Depends(get_current_user)):
    """Get medic's active (unused, non-expired) codes"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    player = game.get("players", {}).get(user["id"])
    if not player or not player.get("is_medic"):
        raise HTTPException(status_code=403, detail="Not a medic")
    
    now = datetime.now(timezone.utc).isoformat()
    codes = await db.heal_codes.find({
        "game_id": game_id,
        "medic_id": user["id"],
        "used": False,
        "expires_at": {"$gt": now}
    }, {"_id": 0}).to_list(10)
    
    return codes

@api_router.post("/games/{game_id}/start")
async def start_game(game_id: str, user: dict = Depends(require_admin)):
    result = await db.games.update_one(
        {"id": game_id, "status": "scheduled"},
        {"$set": {"status": "active", "actual_start_time": datetime.now(timezone.utc).isoformat()}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Game cannot be started")
    
    # Log game start event for notifications
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "game_started",
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    await db.game_events.insert_one(event)
    
    return {"message": "Game started"}

@api_router.post("/games/{game_id}/pause")
async def pause_game(game_id: str, user: dict = Depends(require_admin)):
    result = await db.games.update_one(
        {"id": game_id, "status": "active"},
        {"$set": {"status": "paused"}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Game cannot be paused")
    
    # Log game pause event
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "game_paused",
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    await db.game_events.insert_one(event)
    
    return {"message": "Game paused"}

@api_router.post("/games/{game_id}/resume")
async def resume_game(game_id: str, user: dict = Depends(require_admin)):
    result = await db.games.update_one(
        {"id": game_id, "status": "paused"},
        {"$set": {"status": "active"}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Game cannot be resumed")
    
    # Log game resume event (treated as started again)
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "game_started",
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    await db.game_events.insert_one(event)
    
    return {"message": "Game resumed"}

@api_router.post("/games/{game_id}/end")
async def end_game(game_id: str, user: dict = Depends(require_admin)):
    result = await db.games.update_one(
        {"id": game_id, "status": {"$in": ["active", "paused"]}},
        {"$set": {"status": "ended", "end_time": datetime.now(timezone.utc).isoformat()}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=400, detail="Game cannot be ended")
    
    # Log game end event
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "game_ended",
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    await db.game_events.insert_one(event)
    
    return {"message": "Game ended"}

# ============== POI & ZONE ROUTES ==============

@api_router.post("/games/{game_id}/pois")
async def add_poi(game_id: str, poi: POICreate, user: dict = Depends(require_admin)):
    poi_doc = {
        "id": str(uuid.uuid4()),
        "type": poi.type,
        "name": poi.name,
        "lat": poi.lat,
        "lng": poi.lng,
        "radius": poi.radius,
        "faction": poi.faction,
        "status": "neutral",
        "captured_by": None
    }
    await db.games.update_one({"id": game_id}, {"$push": {"pois": poi_doc}})
    return poi_doc

@api_router.delete("/games/{game_id}/pois/{poi_id}")
async def remove_poi(game_id: str, poi_id: str, user: dict = Depends(require_admin)):
    await db.games.update_one({"id": game_id}, {"$pull": {"pois": {"id": poi_id}}})
    return {"message": "POI removed"}

@api_router.post("/games/{game_id}/zones")
async def add_zone(game_id: str, zone: ZoneCreate, user: dict = Depends(require_admin)):
    zone_doc = {
        "id": str(uuid.uuid4()),
        "name": zone.name,
        "points": zone.points,
        "zone_type": zone.zone_type,
        "faction": zone.faction,
        "controlled_by": None,
        "sector_index": zone.sector_index,
        "base_points": zone.base_points,
        "multiplier": zone.multiplier,
        "neighbors": zone.neighbors,
        "capture_start_time": None,
        "capture_history": []  # Track capture events
    }
    await db.games.update_one({"id": game_id}, {"$push": {"zones": zone_doc}})
    return zone_doc

@api_router.put("/games/{game_id}/zones/{zone_id}")
async def update_zone(game_id: str, zone_id: str, zone: ZoneCreate, user: dict = Depends(require_admin)):
    """Update a zone's properties"""
    update_fields = {
        "zones.$.name": zone.name,
        "zones.$.points": zone.points,
        "zones.$.zone_type": zone.zone_type,
        "zones.$.faction": zone.faction,
        "zones.$.sector_index": zone.sector_index,
        "zones.$.base_points": zone.base_points,
        "zones.$.multiplier": zone.multiplier,
        "zones.$.neighbors": zone.neighbors
    }
    await db.games.update_one(
        {"id": game_id, "zones.id": zone_id},
        {"$set": update_fields}
    )
    return {"message": "Zone updated"}

@api_router.post("/games/{game_id}/zones/{zone_id}/capture")
async def capture_zone(game_id: str, zone_id: str, capture: ZoneCapture, user: dict = Depends(get_current_user)):
    """Record a zone capture by a faction"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    if game["status"] != "active":
        raise HTTPException(status_code=400, detail="Game not active")
    
    # Check if user is in the game and has permission
    player = game.get("players", {}).get(user["id"])
    is_admin = user.get("role") == "admin"
    is_team_leader = user.get("role") == "team_leader"
    
    if not is_admin and not is_team_leader and not player:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    now = datetime.now(timezone.utc).isoformat()
    
    # Update the zone's controlled_by status
    await db.games.update_one(
        {"id": game_id, "zones.id": zone_id},
        {
            "$set": {
                "zones.$.controlled_by": capture.faction,
                "zones.$.capture_start_time": now
            },
            "$push": {
                "zones.$.capture_history": {
                    "faction": capture.faction,
                    "captured_at": now,
                    "captured_by": user["id"]
                }
            }
        }
    )
    
    # Log the event
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "zone_capture",
        "zone_id": zone_id,
        "faction": capture.faction,
        "captured_by": user["id"],
        "timestamp": now
    }
    await db.game_events.insert_one(event)
    
    return {"message": "Zone captured", "faction": capture.faction}

@api_router.delete("/games/{game_id}/zones/{zone_id}")
async def remove_zone(game_id: str, zone_id: str, user: dict = Depends(require_admin)):
    await db.games.update_one({"id": game_id}, {"$pull": {"zones": {"id": zone_id}}})
    return {"message": "Zone removed"}

# ============== MISSION ROUTES ==============

@api_router.post("/games/{game_id}/missions", response_model=MissionResponse)
async def create_mission(game_id: str, mission: MissionCreate, user: dict = Depends(require_admin)):
    mission_id = str(uuid.uuid4())
    mission_doc = {
        "id": mission_id,
        "game_id": game_id,
        "title": mission.title,
        "description": mission.description,
        "faction": mission.faction,
        "objective_type": mission.objective_type,
        "target_poi_id": mission.target_poi_id,
        "points": mission.points,
        "time_limit_minutes": mission.time_limit_minutes,
        "status": "active",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.missions.insert_one(mission_doc)
    
    # Log mission event for notifications
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "mission_assigned",
        "title": mission.title,
        "faction": mission.faction,
        "mission_id": mission_id,
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    await db.game_events.insert_one(event)
    
    return {k: v for k, v in mission_doc.items() if k != "_id"}

@api_router.get("/games/{game_id}/missions", response_model=List[MissionResponse])
async def get_missions(game_id: str, faction: Optional[str] = None):
    query = {"game_id": game_id, "status": "active"}
    if faction:
        query["$or"] = [{"faction": faction}, {"faction": None}]
    missions = await db.missions.find(query, {"_id": 0}).to_list(50)
    return missions

@api_router.post("/missions/{mission_id}/complete")
async def complete_mission(mission_id: str, user: dict = Depends(require_admin)):
    await db.missions.update_one({"id": mission_id}, {"$set": {"status": "completed"}})
    return {"message": "Mission completed"}

# ============== PERK ROUTES ==============

def get_default_perks():
    return [
        {"perk_type": "med_kit", "name": "Med Kit", "description": "Instant revive", "cooldown_seconds": 120, "uses_per_game": 3, "radius": 0},
        {"perk_type": "artillery", "name": "Artillery Strike", "description": "Mark area for strike", "cooldown_seconds": 300, "uses_per_game": 2, "radius": 25},
        {"perk_type": "emp", "name": "EMP Strike", "description": "Disable enemy GPS", "cooldown_seconds": 240, "uses_per_game": 2, "radius": 50},
        {"perk_type": "recon", "name": "Recon Drone", "description": "Reveal enemies", "cooldown_seconds": 180, "uses_per_game": 3, "radius": 100},
        {"perk_type": "ammo", "name": "Ammo Supply", "description": "Team bonus", "cooldown_seconds": 150, "uses_per_game": 4, "radius": 0}
    ]

@api_router.post("/games/{game_id}/perks/activate")
async def activate_perk(game_id: str, perk: PerkActivation, user: dict = Depends(get_current_user)):
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    if game["status"] != "active":
        raise HTTPException(status_code=400, detail="Game not active")
    
    player = game.get("players", {}).get(user["id"])
    if not player:
        raise HTTPException(status_code=400, detail="Not in this game")
    
    # Find perk config
    perk_config = next((p for p in game.get("perks_config", []) if p["perk_type"] == perk.perk_type), None)
    if not perk_config:
        raise HTTPException(status_code=400, detail="Invalid perk")
    
    # Check uses
    uses = player.get("perks_used", {}).get(perk.perk_type, 0)
    if uses >= perk_config["uses_per_game"]:
        raise HTTPException(status_code=400, detail="No uses remaining")
    
    # Check cooldown
    last_use = player.get("last_perk_time", {}).get(perk.perk_type)
    if last_use:
        last_time = datetime.fromisoformat(last_use)
        if datetime.now(timezone.utc) - last_time < timedelta(seconds=perk_config["cooldown_seconds"]):
            raise HTTPException(status_code=400, detail="Perk on cooldown")
    
    # Activate perk
    now = datetime.now(timezone.utc).isoformat()
    await db.games.update_one(
        {"id": game_id},
        {
            "$inc": {f"players.{user['id']}.perks_used.{perk.perk_type}": 1},
            "$set": {f"players.{user['id']}.last_perk_time.{perk.perk_type}": now}
        }
    )
    
    # Log perk activation
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "perk_activation",
        "perk_type": perk.perk_type,
        "user_id": user["id"],
        "faction": player["faction"],
        "lat": perk.target_lat,
        "lng": perk.target_lng,
        "timestamp": now
    }
    await db.game_events.insert_one(event)
    
    return {"message": f"{perk_config['name']} activated", "event_id": event["id"]}

@api_router.get("/games/{game_id}/perks/status")
async def get_perk_status(game_id: str, user: dict = Depends(get_current_user)):
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    player = game.get("players", {}).get(user["id"])
    if not player:
        raise HTTPException(status_code=400, detail="Not in this game")
    
    perks_status = []
    now = datetime.now(timezone.utc)
    for perk in game.get("perks_config", []):
        uses = player.get("perks_used", {}).get(perk["perk_type"], 0)
        last_use = player.get("last_perk_time", {}).get(perk["perk_type"])
        cooldown_remaining = 0
        if last_use:
            last_time = datetime.fromisoformat(last_use)
            elapsed = (now - last_time).total_seconds()
            cooldown_remaining = max(0, perk["cooldown_seconds"] - elapsed)
        
        perks_status.append({
            **perk,
            "uses_remaining": perk["uses_per_game"] - uses,
            "cooldown_remaining": int(cooldown_remaining)
        })
    
    return perks_status

# ============== SUPPORT ROUTES ==============

@api_router.post("/games/{game_id}/support")
async def request_support(game_id: str, req: SupportRequest, user: dict = Depends(get_current_user)):
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    if game["status"] != "active":
        raise HTTPException(status_code=400, detail="Game not active")
    
    player = game.get("players", {}).get(user["id"])
    if not player:
        raise HTTPException(status_code=400, detail="Not in this game")
    
    support_doc = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "user_id": user["id"],
        "callsign": user.get("callsign", "Unknown"),
        "request_type": req.request_type,
        "faction": player["faction"],
        "team_id": player.get("team_id"),
        "lat": req.lat,
        "lng": req.lng,
        "message": req.message,
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.support_requests.insert_one(support_doc)
    return {k: v for k, v in support_doc.items() if k != "_id"}

@api_router.get("/games/{game_id}/support")
async def get_support_requests(game_id: str, request_status: str = "pending"):
    requests = await db.support_requests.find(
        {"game_id": game_id, "status": request_status},
        {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    return requests

@api_router.post("/support/{support_id}/respond")
async def respond_support(support_id: str, response: dict, user: dict = Depends(require_admin)):
    await db.support_requests.update_one(
        {"id": support_id},
        {"$set": {"status": response.get("status", "acknowledged"), "response": response.get("message")}}
    )
    return {"message": "Support request updated"}

# ============== LOCATION & POLLING ROUTES ==============

@api_router.post("/games/{game_id}/location")
async def update_location(game_id: str, loc: LocationUpdate, user: dict = Depends(get_current_user)):
    await db.games.update_one(
        {"id": game_id, f"players.{user['id']}": {"$exists": True}},
        {"$set": {f"players.{user['id']}.lat": loc.lat, f"players.{user['id']}.lng": loc.lng}}
    )
    return {"message": "Location updated"}

@api_router.get("/games/{game_id}/state")
async def get_game_state(game_id: str, user: dict = Depends(get_current_user)):
    """Polling endpoint for real-time game state"""
    game = await db.games.find_one({"id": game_id}, {"_id": 0})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    player = game.get("players", {}).get(user["id"])
    player_faction = player.get("faction") if player else None
    
    # Calculate respawn countdown for current player
    my_respawn_seconds = None
    if player and player.get("status") == "down" and player.get("respawn_at"):
        respawn_time = datetime.fromisoformat(player["respawn_at"])
        remaining = (respawn_time - datetime.now(timezone.utc)).total_seconds()
        my_respawn_seconds = max(0, int(remaining))
    
    # Get recent events (filter by faction for team broadcasts)
    events_query = {"game_id": game_id}
    all_events = await db.game_events.find(events_query, {"_id": 0}).sort("timestamp", -1).limit(30).to_list(30)
    
    # Filter broadcasts - show global (faction=None) and own faction broadcasts
    filtered_events = []
    for event in all_events:
        if event.get("type") == "broadcast":
            event_faction = event.get("faction")
            if event_faction is None or event_faction == player_faction:
                filtered_events.append(event)
        else:
            filtered_events.append(event)
    
    # Get active missions for player's faction
    missions = await db.missions.find(
        {"game_id": game_id, "status": "active", "$or": [{"faction": player_faction}, {"faction": None}]},
        {"_id": 0}
    ).to_list(10)
    
    # Get pending support requests (visible to teammates/admins)
    support = await db.support_requests.find(
        {"game_id": game_id, "status": "pending"},
        {"_id": 0}
    ).to_list(20)
    
    # Get player positions (teammates fully visible, enemies only if revealed)
    player_positions = []
    for pid, pdata in game.get("players", {}).items():
        visible = pdata.get("faction") == player_faction  # Full visibility for teammates
        if visible or pdata.get("revealed"):
            player_positions.append({
                "user_id": pid,
                "faction": pdata.get("faction"),
                "lat": pdata.get("lat"),
                "lng": pdata.get("lng"),
                "status": pdata.get("status"),
                "is_teammate": pdata.get("faction") == player_faction,
                "respawn_at": pdata.get("respawn_at") if visible else None
            })
    
    # Calculate sector scores for sector_control games
    sector_info = None
    if game.get("game_type") == "sector_control":
        sector_info = {
            "controlled_sectors": {},
            "next_scoring": None
        }
        for zone in game.get("zones", []):
            if zone.get("zone_type") == "sector" and zone.get("controlled_by"):
                faction = zone["controlled_by"]
                if faction not in sector_info["controlled_sectors"]:
                    sector_info["controlled_sectors"][faction] = []
                sector_info["controlled_sectors"][faction].append({
                    "zone_id": zone["id"],
                    "name": zone["name"],
                    "multiplier": zone.get("multiplier", 1.0),
                    "base_points": zone.get("base_points", 10)
                })
    
    return {
        "status": game["status"],
        "scores": game.get("scores", {}),
        "pois": game.get("pois", []),
        "zones": game.get("zones", []),
        "players": player_positions,
        "events": filtered_events[:20],
        "missions": missions,
        "support_requests": support,
        "my_faction": player_faction,
        "my_status": player.get("status") if player else None,
        "my_respawn_seconds": my_respawn_seconds,
        "respawn_time_seconds": game.get("respawn_time_seconds", 30),
        "sector_info": sector_info,
        "game_type": game.get("game_type"),
        "is_medic": player.get("is_medic", False) if player else False,
        "purchasable_perks": game.get("purchasable_perks", {})
    }

@api_router.get("/games/{game_id}/admin-state")
async def get_admin_game_state(game_id: str, user: dict = Depends(require_admin)):
    """Admin polling endpoint - sees everything"""
    game = await db.games.find_one({"id": game_id}, {"_id": 0})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    # Get all player data with user info
    player_ids = list(game.get("players", {}).keys())
    users = await db.users.find({"id": {"$in": player_ids}}, {"_id": 0, "password": 0}).to_list(100)
    user_map = {u["id"]: u for u in users}
    
    players_full = []
    for pid, pdata in game.get("players", {}).items():
        user_info = user_map.get(pid, {})
        players_full.append({
            "user_id": pid,
            "callsign": user_info.get("callsign", "Unknown"),
            **pdata
        })
    
    events = await db.game_events.find({"game_id": game_id}, {"_id": 0}).sort("timestamp", -1).limit(50).to_list(50)
    missions = await db.missions.find({"game_id": game_id}, {"_id": 0}).to_list(50)
    support = await db.support_requests.find({"game_id": game_id}, {"_id": 0}).to_list(50)
    
    return {
        **game,
        "players_full": players_full,
        "events": events,
        "all_missions": missions,
        "all_support": support
    }

# ============== ADMIN ACTIONS ==============

@api_router.post("/games/{game_id}/score")
async def update_score(game_id: str, faction: str, points: int, user: dict = Depends(require_admin)):
    await db.games.update_one({"id": game_id}, {"$inc": {f"scores.{faction}": points}})
    return {"message": "Score updated"}

@api_router.post("/games/{game_id}/broadcast")
async def broadcast_message(game_id: str, message: BroadcastMessage, user: dict = Depends(get_current_user)):
    """Send broadcast - Global (admin/GM only) or Team (team_leader to their faction)"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    is_admin = user.get("role") == "admin"
    is_team_leader = user.get("role") == "team_leader"
    player = game.get("players", {}).get(user["id"])
    
    # Determine sender type and validate permissions
    if message.sender_type == "admin":
        if not is_admin:
            raise HTTPException(status_code=403, detail="Only admins can send global broadcasts")
        faction = message.faction  # Can be None (all) or specific faction
    elif message.sender_type == "team_leader":
        if not is_team_leader and not is_admin:
            raise HTTPException(status_code=403, detail="Only team leaders can send team broadcasts")
        if not player:
            raise HTTPException(status_code=400, detail="Not in this game")
        faction = player.get("faction")  # Team leaders can only broadcast to their faction
    else:
        raise HTTPException(status_code=400, detail="Invalid sender_type")
    
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "broadcast",
        "message": message.text,
        "faction": faction,
        "sender_type": message.sender_type,
        "sender_id": user["id"],
        "sender_callsign": user.get("callsign", "Unknown"),
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    await db.game_events.insert_one(event)
    return {"message": "Broadcast sent", "event_id": event["id"], "faction": faction}

@api_router.post("/games/{game_id}/supply-drop")
async def spawn_supply_drop(game_id: str, location: dict, user: dict = Depends(require_admin)):
    poi_doc = {
        "id": str(uuid.uuid4()),
        "type": "supply_drop",
        "name": "Supply Drop",
        "lat": location["lat"],
        "lng": location["lng"],
        "radius": 15,
        "faction": None,
        "status": "active",
        "captured_by": None,
        "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()
    }
    await db.games.update_one({"id": game_id}, {"$push": {"pois": poi_doc}})
    
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "supply_drop",
        "lat": location["lat"],
        "lng": location["lng"],
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    await db.game_events.insert_one(event)
    return {"message": "Supply drop spawned", "poi": poi_doc}

@api_router.post("/games/{game_id}/calculate-sector-scores")
async def calculate_sector_scores(game_id: str, user: dict = Depends(require_admin)):
    """Calculate and apply scores based on controlled sectors. Call periodically (e.g., every minute)"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    if game["status"] != "active":
        raise HTTPException(status_code=400, detail="Game not active")
    if game.get("game_type") != "sector_control":
        raise HTTPException(status_code=400, detail="Not a sector control game")
    
    # Calculate points for each faction based on controlled sectors
    faction_points = {}
    for zone in game.get("zones", []):
        if zone.get("zone_type") == "sector" and zone.get("controlled_by"):
            faction = zone["controlled_by"]
            base_points = zone.get("base_points", 10)
            multiplier = zone.get("multiplier", 1.0)
            points = int(base_points * multiplier)
            
            if faction not in faction_points:
                faction_points[faction] = 0
            faction_points[faction] += points
    
    # Apply points to game scores
    update_ops = {}
    for faction, points in faction_points.items():
        update_ops[f"scores.{faction}"] = points
    
    if update_ops:
        await db.games.update_one({"id": game_id}, {"$inc": update_ops})
    
    # Log the scoring event
    event = {
        "id": str(uuid.uuid4()),
        "game_id": game_id,
        "type": "sector_scoring",
        "points_awarded": faction_points,
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
    await db.game_events.insert_one(event)
    
    return {"message": "Sector scores calculated", "points_awarded": faction_points}

# ============== ANALYTICS ROUTES ==============

@api_router.get("/analytics/games")
async def get_game_analytics(user: dict = Depends(require_admin)):
    total_games = await db.games.count_documents({})
    active_games = await db.games.count_documents({"status": "active"})
    completed_games = await db.games.count_documents({"status": "ended"})
    
    # Get recent games
    recent = await db.games.find({}, {"_id": 0, "players": 0}).sort("created_at", -1).limit(10).to_list(10)
    
    return {
        "total_games": total_games,
        "active_games": active_games,
        "completed_games": completed_games,
        "recent_games": recent
    }

@api_router.get("/analytics/players")
async def get_player_analytics(user: dict = Depends(require_admin)):
    total_players = await db.users.count_documents({})
    total_teams = await db.teams.count_documents({})
    
    # Top players by points
    top_players = await db.users.find(
        {},
        {"_id": 0, "password": 0}
    ).sort("stats.total_points", -1).limit(10).to_list(10)
    
    return {
        "total_players": total_players,
        "total_teams": total_teams,
        "top_players": top_players
    }

@api_router.get("/analytics/perks")
async def get_perk_analytics(user: dict = Depends(require_admin)):
    """Get perk usage and revenue analytics"""
    
    # Get perk usage from game_events
    perk_usage_pipeline = [
        {"$match": {"type": "perk_activation"}},
        {"$group": {
            "_id": "$perk_type",
            "count": {"$sum": 1}
        }}
    ]
    perk_usage = await db.game_events.aggregate(perk_usage_pipeline).to_list(20)
    perk_usage_dict = {p["_id"]: p["count"] for p in perk_usage if p["_id"]}
    
    # Get medic heals
    total_heals = await db.heal_codes.count_documents({"used": True})
    
    # Get payment stats
    payment_pipeline = [
        {"$match": {"status": "paid", "type": "perk"}},
        {"$group": {
            "_id": "$perk_type",
            "count": {"$sum": "$quantity"},
            "revenue": {"$sum": "$amount"}
        }}
    ]
    perk_purchases = await db.payment_transactions.aggregate(payment_pipeline).to_list(20)
    
    # Total revenue from perks
    total_perk_revenue = sum(p.get("revenue", 0) for p in perk_purchases)
    total_perks_purchased = sum(p.get("count", 0) for p in perk_purchases)
    
    # Pack purchases
    pack_pipeline = [
        {"$match": {"status": "paid", "type": "pack"}},
        {"$group": {
            "_id": "$pack_type",
            "count": {"$sum": 1},
            "revenue": {"$sum": "$amount"}
        }}
    ]
    pack_purchases = await db.payment_transactions.aggregate(pack_pipeline).to_list(20)
    total_pack_revenue = sum(p.get("revenue", 0) for p in pack_purchases)
    
    return {
        "perk_usage": perk_usage_dict,
        "perk_purchases": {p["_id"]: {"count": p["count"], "revenue": p["revenue"]} for p in perk_purchases if p["_id"]},
        "pack_purchases": {p["_id"]: {"count": p["count"], "revenue": p["revenue"]} for p in pack_purchases if p["_id"]},
        "total_perk_revenue": total_perk_revenue,
        "total_pack_revenue": total_pack_revenue,
        "total_revenue": total_perk_revenue + total_pack_revenue,
        "total_perks_purchased": total_perks_purchased,
        "total_medic_heals": total_heals
    }

@api_router.get("/analytics/games/{game_id}")
async def get_game_specific_analytics(game_id: str, user: dict = Depends(require_admin)):
    """Get analytics for a specific game"""
    game = await db.games.find_one({"id": game_id}, {"_id": 0})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    # Perk usage in this game
    perk_events = await db.game_events.find(
        {"game_id": game_id, "type": "perk_activation"},
        {"_id": 0}
    ).to_list(500)
    
    perk_usage = {}
    for event in perk_events:
        perk_type = event.get("perk_type", "unknown")
        perk_usage[perk_type] = perk_usage.get(perk_type, 0) + 1
    
    # Medic heals in this game
    medic_heals = await db.heal_codes.count_documents({"game_id": game_id, "used": True})
    
    # Payments for this game
    payments = await db.payment_transactions.find(
        {"game_id": game_id, "status": "paid"},
        {"_id": 0}
    ).to_list(500)
    
    total_revenue = sum(p.get("amount", 0) for p in payments)
    perk_revenue = sum(p.get("amount", 0) for p in payments if p.get("type") == "perk")
    
    # Per-perk breakdown
    perk_purchases = {}
    for p in payments:
        if p.get("type") == "perk":
            perk_type = p.get("perk_type", "unknown")
            if perk_type not in perk_purchases:
                perk_purchases[perk_type] = {"count": 0, "revenue": 0}
            perk_purchases[perk_type]["count"] += p.get("quantity", 1)
            perk_purchases[perk_type]["revenue"] += p.get("amount", 0)
    
    # Player count
    player_count = len(game.get("players", {}))
    
    return {
        "game_id": game_id,
        "game_name": game.get("name"),
        "status": game.get("status"),
        "player_count": player_count,
        "perk_usage": perk_usage,
        "perk_purchases": perk_purchases,
        "medic_heals": medic_heals,
        "total_revenue": total_revenue,
        "perk_revenue": perk_revenue,
        "transaction_count": len(payments)
    }

@api_router.delete("/games/{game_id}")
async def delete_game(game_id: str, user: dict = Depends(require_admin)):
    """Delete a game and all related data"""
    game = await db.games.find_one({"id": game_id})
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    
    # Delete related data
    await db.game_events.delete_many({"game_id": game_id})
    await db.missions.delete_many({"game_id": game_id})
    await db.support_requests.delete_many({"game_id": game_id})
    await db.heal_codes.delete_many({"game_id": game_id})
    
    # Delete the game itself
    await db.games.delete_one({"id": game_id})
    
    return {"message": f"Game '{game.get('name')}' and all related data deleted"}

# ============== ROOT & HEALTH ==============

@api_router.get("/")
async def root():
    return {"message": "Gremlins WarOps API", "version": "1.0.0"}

@api_router.get("/health")
async def health():
    return {"status": "healthy", "timestamp": datetime.now(timezone.utc).isoformat()}

# ============== PAYMENT SYSTEM ==============

# Perk and Pack Definitions
PERKS = {
    "med_kit": {"name": "Med Kit", "description": "Instant health restoration (requires Medic code)", "price": 1.00, "purchasable_in_game": True, "requires_medic": True},
    "artillery": {"name": "Artillery Strike", "description": "Call in fire support on marked area", "price": 3.00, "purchasable_in_game": True, "requires_medic": False},
    "emp": {"name": "EMP Strike", "description": "Disable enemy electronics - they see naked map only", "price": 2.00, "purchasable_in_game": False, "requires_medic": False},
    "spy": {"name": "Spy", "description": "Reveal enemy positions for 10 seconds (once per game)", "price": 5.00, "purchasable_in_game": False, "requires_medic": False}
}

PACKS = {
    "starter_pack": {
        "name": "Starter Pack",
        "description": "First-time purchase only! Great value for beginners.",
        "price": 5.00,
        "first_time_only": True,
        "contents": {"med_kit": 5, "artillery": 1, "emp": 1}
    },
    "pro_pack": {
        "name": "Pro Pack",
        "description": "Ultimate tactical advantage for serious operators",
        "price": 25.00,
        "first_time_only": False,
        "contents": {"med_kit": 20, "artillery": 3, "emp": 2, "spy": 1}
    }
}

BULK_DISCOUNT_THRESHOLD = 10
BULK_DISCOUNT_PERCENT = 0.10

# Payment Models
class PerkPurchaseRequest(BaseModel):
    perk_type: str
    quantity: int = 1
    game_id: Optional[str] = None
    origin_url: str

class PackPurchaseRequest(BaseModel):
    pack_type: str
    origin_url: str

def calculate_perk_price(perk_type: str, quantity: int) -> float:
    if perk_type not in PERKS:
        raise ValueError(f"Invalid perk type: {perk_type}")
    base_price = PERKS[perk_type]["price"]
    total = base_price * quantity
    if quantity >= BULK_DISCOUNT_THRESHOLD:
        total = total * (1 - BULK_DISCOUNT_PERCENT)
    return round(total, 2)

def get_stripe_checkout(request: Request) -> StripeCheckout:
    api_key = os.environ.get('STRIPE_API_KEY')
    if not api_key:
        raise HTTPException(status_code=500, detail="Stripe not configured")
    host_url = str(request.base_url).rstrip('/')
    webhook_url = f"{host_url}/api/webhook/stripe"
    return StripeCheckout(api_key=api_key, webhook_url=webhook_url)

def get_paypal_client() -> PaypalServersdkClient:
    """Create PayPal SDK client"""
    client_id = os.environ.get('PAYPAL_CLIENT_ID')
    client_secret = os.environ.get('PAYPAL_CLIENT_SECRET')
    mode = os.environ.get('PAYPAL_MODE', 'sandbox')
    
    if not client_id or not client_secret:
        raise HTTPException(status_code=500, detail="PayPal not configured")
    
    from paypalserversdk.configuration import Environment
    env = Environment.SANDBOX if mode == 'sandbox' else Environment.PRODUCTION
    
    client = PaypalServersdkClient(
        client_credentials_auth_credentials=ClientCredentialsAuthCredentials(
            o_auth_client_id=client_id,
            o_auth_client_secret=client_secret
        ),
        environment=env,
        logging_configuration=LoggingConfiguration(
            log_level=logging.INFO,
            mask_sensitive_headers=True,
            request_logging_config=RequestLoggingConfiguration(log_body=False),
            response_logging_config=ResponseLoggingConfiguration(log_body=False)
        )
    )
    return client

@api_router.get("/payments/catalog")
async def get_payment_catalog():
    """Get available perks and packs with prices"""
    # Check which payment methods are available
    payment_methods = []
    if os.environ.get('STRIPE_API_KEY'):
        payment_methods.append("stripe")
    if os.environ.get('PAYPAL_CLIENT_ID') and os.environ.get('PAYPAL_CLIENT_SECRET'):
        payment_methods.append("paypal")
    
    return {
        "perks": PERKS,
        "packs": PACKS,
        "bulk_discount": {"threshold": BULK_DISCOUNT_THRESHOLD, "percent": BULK_DISCOUNT_PERCENT * 100},
        "payment_methods": payment_methods
    }

@api_router.post("/payments/calculate-price")
async def calculate_price_endpoint(perk_type: str, quantity: int):
    """Calculate price for perks with discount"""
    try:
        price = calculate_perk_price(perk_type, quantity)
        original = PERKS[perk_type]["price"] * quantity
        discount_applied = quantity >= BULK_DISCOUNT_THRESHOLD
        return {
            "perk_type": perk_type,
            "quantity": quantity,
            "unit_price": PERKS[perk_type]["price"],
            "original_total": round(original, 2),
            "final_price": price,
            "discount_applied": discount_applied,
            "discount_percent": BULK_DISCOUNT_PERCENT * 100 if discount_applied else 0
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.post("/payments/stripe/perk/checkout")
async def stripe_perk_checkout(purchase: PerkPurchaseRequest, request: Request, user: dict = Depends(get_current_user)):
    """Create Stripe checkout for perk purchase"""
    if purchase.perk_type not in PERKS:
        raise HTTPException(status_code=400, detail="Invalid perk type")
    
    perk = PERKS[purchase.perk_type]
    amount = calculate_perk_price(purchase.perk_type, purchase.quantity)
    
    stripe = get_stripe_checkout(request)
    
    success_url = f"{purchase.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{purchase.origin_url}/payment/cancel"
    
    metadata = {
        "type": "perk",
        "perk_type": purchase.perk_type,
        "quantity": str(purchase.quantity),
        "game_id": purchase.game_id or "",
        "user_id": user["id"]
    }
    
    checkout_request = CheckoutSessionRequest(
        amount=amount,
        currency="usd",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata
    )
    
    session: CheckoutSessionResponse = await stripe.create_checkout_session(checkout_request)
    
    # Save transaction to DB
    transaction = {
        "id": str(uuid.uuid4()),
        "session_id": session.session_id,
        "user_id": user["id"],
        "type": "perk",
        "perk_type": purchase.perk_type,
        "quantity": purchase.quantity,
        "amount": amount,
        "currency": "usd",
        "status": "pending",
        "payment_method": "stripe",
        "game_id": purchase.game_id,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.payment_transactions.insert_one(transaction)
    
    return {
        "checkout_url": session.url,
        "session_id": session.session_id,
        "amount": amount,
        "perk": perk["name"],
        "quantity": purchase.quantity
    }

@api_router.post("/payments/stripe/pack/checkout")
async def stripe_pack_checkout(purchase: PackPurchaseRequest, request: Request, user: dict = Depends(get_current_user)):
    """Create Stripe checkout for pack purchase"""
    if purchase.pack_type not in PACKS:
        raise HTTPException(status_code=400, detail="Invalid pack type")
    
    pack = PACKS[purchase.pack_type]
    
    # Check first-time only restriction
    if pack.get("first_time_only"):
        existing = await db.payment_transactions.find_one({
            "user_id": user["id"],
            "pack_type": purchase.pack_type,
            "status": "paid"
        })
        if existing:
            raise HTTPException(status_code=400, detail="Starter Pack can only be purchased once")
    
    amount = pack["price"]
    stripe = get_stripe_checkout(request)
    
    success_url = f"{purchase.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{purchase.origin_url}/payment/cancel"
    
    metadata = {
        "type": "pack",
        "pack_type": purchase.pack_type,
        "user_id": user["id"]
    }
    
    checkout_request = CheckoutSessionRequest(
        amount=amount,
        currency="usd",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata
    )
    
    session: CheckoutSessionResponse = await stripe.create_checkout_session(checkout_request)
    
    transaction = {
        "id": str(uuid.uuid4()),
        "session_id": session.session_id,
        "user_id": user["id"],
        "type": "pack",
        "pack_type": purchase.pack_type,
        "contents": pack["contents"],
        "amount": amount,
        "currency": "usd",
        "status": "pending",
        "payment_method": "stripe",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.payment_transactions.insert_one(transaction)
    
    return {
        "checkout_url": session.url,
        "session_id": session.session_id,
        "amount": amount,
        "pack": pack["name"],
        "contents": pack["contents"]
    }

@api_router.get("/payments/stripe/status/{session_id}")
async def stripe_payment_status(session_id: str, request: Request, user: dict = Depends(get_current_user)):
    """Check Stripe payment status and fulfill if paid"""
    stripe = get_stripe_checkout(request)
    
    try:
        status: CheckoutStatusResponse = await stripe.get_checkout_status(session_id)
        
        # Update transaction in DB
        transaction = await db.payment_transactions.find_one({"session_id": session_id})
        
        if transaction and status.payment_status == "paid" and transaction.get("status") != "paid":
            # Fulfill the purchase - add to user inventory
            await db.payment_transactions.update_one(
                {"session_id": session_id},
                {"$set": {"status": "paid", "paid_at": datetime.now(timezone.utc).isoformat()}}
            )
            
            # Add perks to user inventory
            if transaction.get("type") == "perk":
                perk_type = transaction.get("perk_type")
                quantity = transaction.get("quantity", 1)
                await db.users.update_one(
                    {"id": transaction["user_id"]},
                    {"$inc": {f"inventory.{perk_type}": quantity}}
                )
            elif transaction.get("type") == "pack":
                contents = transaction.get("contents", {})
                for perk_type, qty in contents.items():
                    await db.users.update_one(
                        {"id": transaction["user_id"]},
                        {"$inc": {f"inventory.{perk_type}": qty}}
                    )
        
        return {
            "status": status.status,
            "payment_status": status.payment_status,
            "amount": status.amount_total / 100,
            "currency": status.currency,
            "metadata": status.metadata
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@api_router.get("/payments/inventory")
async def get_user_inventory(user: dict = Depends(get_current_user)):
    """Get current user's perk inventory"""
    user_data = await db.users.find_one({"id": user["id"]}, {"_id": 0, "inventory": 1})
    inventory = user_data.get("inventory", {}) if user_data else {}
    
    # Get purchase history
    purchases = await db.payment_transactions.find(
        {"user_id": user["id"], "status": "paid"},
        {"_id": 0}
    ).sort("created_at", -1).limit(20).to_list(20)
    
    return {
        "inventory": {
            "med_kit": inventory.get("med_kit", 0),
            "artillery": inventory.get("artillery", 0),
            "emp": inventory.get("emp", 0),
            "spy": inventory.get("spy", 0)
        },
        "purchases": purchases
    }

@api_router.post("/payments/use-perk/{game_id}")
async def use_purchased_perk(game_id: str, perk_type: str, user: dict = Depends(get_current_user)):
    """Use a purchased perk in a game (deduct from inventory)"""
    if perk_type not in PERKS:
        raise HTTPException(status_code=400, detail="Invalid perk type")
    
    # Check inventory
    user_data = await db.users.find_one({"id": user["id"]})
    inventory = user_data.get("inventory", {}) if user_data else {}
    
    if inventory.get(perk_type, 0) < 1:
        raise HTTPException(status_code=400, detail=f"No {perk_type} in inventory")
    
    # Deduct from inventory
    await db.users.update_one(
        {"id": user["id"]},
        {"$inc": {f"inventory.{perk_type}": -1}}
    )
    
    return {"message": f"{perk_type} used", "remaining": inventory.get(perk_type, 0) - 1}

@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    """Handle Stripe webhooks"""
    stripe = get_stripe_checkout(request)
    body = await request.body()
    signature = request.headers.get("Stripe-Signature")
    
    try:
        webhook_response = await stripe.handle_webhook(body, signature)
        
        if webhook_response.payment_status == "paid":
            # Update transaction
            await db.payment_transactions.update_one(
                {"session_id": webhook_response.session_id},
                {"$set": {"status": "paid", "paid_at": datetime.now(timezone.utc).isoformat()}}
            )
        
        return {"status": "processed"}
    except Exception as e:
        logger.error(f"Webhook error: {e}")
        return {"status": "error"}

# ============== PAYPAL PAYMENT ENDPOINTS ==============

@api_router.post("/payments/paypal/perk/create-order")
async def paypal_perk_create_order(purchase: PerkPurchaseRequest, user: dict = Depends(get_current_user)):
    """Create a PayPal order for perk purchase"""
    if purchase.perk_type not in PERKS:
        raise HTTPException(status_code=400, detail="Invalid perk type")
    
    perk = PERKS[purchase.perk_type]
    amount = calculate_perk_price(purchase.perk_type, purchase.quantity)
    
    try:
        client = get_paypal_client()
        
        order_request = OrderRequest(
            intent=CheckoutPaymentIntent.CAPTURE,
            purchase_units=[
                PurchaseUnitRequest(
                    amount=AmountWithBreakdown(
                        currency_code="USD",
                        value=f"{amount:.2f}"
                    ),
                    reference_id=f"perk_{purchase.perk_type}_{purchase.quantity}",
                    description=f"{purchase.quantity}x {perk['name']}"
                )
            ]
        )
        
        orders_controller = client.orders
        result = orders_controller.create_order({"body": order_request, "prefer": "return=representation"})
        
        if result.body:
            order_id = result.body.id
            
            # Save transaction to DB
            transaction = {
                "id": str(uuid.uuid4()),
                "paypal_order_id": order_id,
                "user_id": user["id"],
                "type": "perk",
                "perk_type": purchase.perk_type,
                "quantity": purchase.quantity,
                "amount": amount,
                "currency": "usd",
                "status": "pending",
                "payment_method": "paypal",
                "game_id": purchase.game_id,
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.payment_transactions.insert_one(transaction)
            
            # Find the approval URL
            approve_url = None
            for link in result.body.links:
                if link.rel == "approve":
                    approve_url = link.href
                    break
            
            return {
                "order_id": order_id,
                "approve_url": approve_url,
                "amount": amount,
                "perk": perk["name"],
                "quantity": purchase.quantity
            }
        else:
            raise HTTPException(status_code=500, detail="Failed to create PayPal order")
            
    except Exception as e:
        logger.error(f"PayPal order creation error: {e}")
        raise HTTPException(status_code=500, detail=f"PayPal error: {str(e)}")

@api_router.post("/payments/paypal/pack/create-order")
async def paypal_pack_create_order(purchase: PackPurchaseRequest, user: dict = Depends(get_current_user)):
    """Create a PayPal order for pack purchase"""
    if purchase.pack_type not in PACKS:
        raise HTTPException(status_code=400, detail="Invalid pack type")
    
    pack = PACKS[purchase.pack_type]
    
    # Check first-time only restriction
    if pack.get("first_time_only"):
        existing = await db.payment_transactions.find_one({
            "user_id": user["id"],
            "pack_type": purchase.pack_type,
            "status": "paid"
        })
        if existing:
            raise HTTPException(status_code=400, detail="Starter Pack can only be purchased once")
    
    amount = pack["price"]
    
    try:
        client = get_paypal_client()
        
        order_request = OrderRequest(
            intent=CheckoutPaymentIntent.CAPTURE,
            purchase_units=[
                PurchaseUnitRequest(
                    amount=AmountWithBreakdown(
                        currency_code="USD",
                        value=f"{amount:.2f}"
                    ),
                    reference_id=f"pack_{purchase.pack_type}",
                    description=pack["name"]
                )
            ]
        )
        
        orders_controller = client.orders
        result = orders_controller.create_order({"body": order_request, "prefer": "return=representation"})
        
        if result.body:
            order_id = result.body.id
            
            # Save transaction to DB
            transaction = {
                "id": str(uuid.uuid4()),
                "paypal_order_id": order_id,
                "user_id": user["id"],
                "type": "pack",
                "pack_type": purchase.pack_type,
                "contents": pack["contents"],
                "amount": amount,
                "currency": "usd",
                "status": "pending",
                "payment_method": "paypal",
                "created_at": datetime.now(timezone.utc).isoformat()
            }
            await db.payment_transactions.insert_one(transaction)
            
            # Find the approval URL
            approve_url = None
            for link in result.body.links:
                if link.rel == "approve":
                    approve_url = link.href
                    break
            
            return {
                "order_id": order_id,
                "approve_url": approve_url,
                "amount": amount,
                "pack": pack["name"],
                "contents": pack["contents"]
            }
        else:
            raise HTTPException(status_code=500, detail="Failed to create PayPal order")
            
    except Exception as e:
        logger.error(f"PayPal order creation error: {e}")
        raise HTTPException(status_code=500, detail=f"PayPal error: {str(e)}")

@api_router.post("/payments/paypal/capture/{order_id}")
async def paypal_capture_order(order_id: str, user: dict = Depends(get_current_user)):
    """Capture a PayPal order after buyer approval"""
    try:
        client = get_paypal_client()
        orders_controller = client.orders
        
        result = orders_controller.capture_order({"id": order_id, "prefer": "return=representation"})
        
        if result.body and result.body.status == "COMPLETED":
            # Find the transaction and update it
            transaction = await db.payment_transactions.find_one({"paypal_order_id": order_id})
            
            if transaction:
                # Update transaction status
                await db.payment_transactions.update_one(
                    {"paypal_order_id": order_id},
                    {"$set": {"status": "paid", "paid_at": datetime.now(timezone.utc).isoformat()}}
                )
                
                # Add perks to user inventory
                if transaction.get("type") == "perk":
                    perk_type = transaction.get("perk_type")
                    quantity = transaction.get("quantity", 1)
                    await db.users.update_one(
                        {"id": transaction["user_id"]},
                        {"$inc": {f"inventory.{perk_type}": quantity}}
                    )
                elif transaction.get("type") == "pack":
                    contents = transaction.get("contents", {})
                    for perk_type, qty in contents.items():
                        await db.users.update_one(
                            {"id": transaction["user_id"]},
                            {"$inc": {f"inventory.{perk_type}": qty}}
                        )
            
            return {
                "status": "completed",
                "order_id": order_id,
                "message": "Payment captured successfully"
            }
        else:
            return {
                "status": "failed",
                "order_id": order_id,
                "message": "Payment capture failed"
            }
            
    except Exception as e:
        logger.error(f"PayPal capture error: {e}")
        raise HTTPException(status_code=500, detail=f"PayPal capture error: {str(e)}")

@api_router.get("/payments/paypal/status/{order_id}")
async def paypal_order_status(order_id: str, user: dict = Depends(get_current_user)):
    """Check PayPal order status"""
    try:
        client = get_paypal_client()
        orders_controller = client.orders
        
        result = orders_controller.get_order({"id": order_id})
        
        if result.body:
            return {
                "order_id": order_id,
                "status": result.body.status,
                "payer": result.body.payer.email_address if result.body.payer else None
            }
        else:
            raise HTTPException(status_code=404, detail="Order not found")
            
    except Exception as e:
        logger.error(f"PayPal status check error: {e}")
        raise HTTPException(status_code=500, detail=f"PayPal error: {str(e)}")

# ============== ADMIN PAYMENT ANALYTICS ==============

@api_router.get("/admin/payments/transactions")
async def get_admin_transactions(user: dict = Depends(require_admin)):
    """Get all payment transactions with user details for admin"""
    # Get all transactions
    transactions = await db.payment_transactions.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    
    # Get user details for each transaction
    user_ids = list(set(tx.get("user_id") for tx in transactions if tx.get("user_id")))
    users = await db.users.find({"id": {"$in": user_ids}}, {"_id": 0, "id": 1, "email": 1, "callsign": 1}).to_list(500)
    user_map = {u["id"]: u for u in users}
    
    # Enrich transactions with user info
    enriched = []
    for tx in transactions:
        user_info = user_map.get(tx.get("user_id"), {})
        enriched.append({
            **tx,
            "user_email": user_info.get("email"),
            "user_callsign": user_info.get("callsign")
        })
    
    # Calculate summary
    total_count = len(transactions)
    paid_transactions = [tx for tx in transactions if tx.get("status") == "paid"]
    pending_transactions = [tx for tx in transactions if tx.get("status") == "pending"]
    total_revenue = sum(tx.get("amount", 0) for tx in paid_transactions)
    avg_order = total_revenue / len(paid_transactions) if paid_transactions else 0
    
    return {
        "transactions": enriched,
        "summary": {
            "total_count": total_count,
            "paid_count": len(paid_transactions),
            "pending_count": len(pending_transactions),
            "total_revenue": total_revenue,
            "avg_order": avg_order
        }
    }

@api_router.get("/admin/payments/summary")
async def get_payment_summary(user: dict = Depends(require_admin)):
    """Get payment summary statistics"""
    # Revenue by day (last 30 days)
    thirty_days_ago = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    
    paid_transactions = await db.payment_transactions.find({
        "status": "paid",
        "paid_at": {"$gte": thirty_days_ago}
    }, {"_id": 0}).to_list(1000)
    
    # Group by day
    daily_revenue = {}
    for tx in paid_transactions:
        day = tx.get("paid_at", tx.get("created_at", ""))[:10]
        if day:
            daily_revenue[day] = daily_revenue.get(day, 0) + tx.get("amount", 0)
    
    # Revenue by item type
    revenue_by_item = {}
    for tx in paid_transactions:
        item = tx.get("perk_type") or tx.get("pack_type") or "unknown"
        revenue_by_item[item] = revenue_by_item.get(item, 0) + tx.get("amount", 0)
    
    # Top buyers
    buyer_totals = {}
    for tx in paid_transactions:
        uid = tx.get("user_id")
        if uid:
            buyer_totals[uid] = buyer_totals.get(uid, 0) + tx.get("amount", 0)
    
    top_buyer_ids = sorted(buyer_totals.keys(), key=lambda x: buyer_totals[x], reverse=True)[:10]
    top_buyers = []
    if top_buyer_ids:
        users = await db.users.find({"id": {"$in": top_buyer_ids}}, {"_id": 0, "id": 1, "callsign": 1}).to_list(10)
        user_map = {u["id"]: u.get("callsign", "Unknown") for u in users}
        top_buyers = [{"user_id": uid, "callsign": user_map.get(uid, "Unknown"), "total": buyer_totals[uid]} for uid in top_buyer_ids]
    
    return {
        "daily_revenue": daily_revenue,
        "revenue_by_item": revenue_by_item,
        "top_buyers": top_buyers
    }

# Include router
app.include_router(api_router)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
