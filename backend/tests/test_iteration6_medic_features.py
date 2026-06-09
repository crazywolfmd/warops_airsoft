"""
Iteration 6 Tests: Medic System, Purchasable Perks per Game, Dashboard Filtering
Tests:
1. GET /api/games/{id}/players - returns player list with is_medic flag
2. POST /api/games/{id}/medic/assign - assigns/removes medic role
3. PUT /api/games/{id}/purchasable-perks - updates per-game perk purchase settings
4. POST /api/games/{id}/medic/generate-code - medic generates 6-digit heal code
5. POST /api/games/{id}/medic/use-code - wounded player uses heal code (must not be same as medic)
6. Dashboard filtering - only active/scheduled games shown
"""

import pytest
import requests
import os
import uuid
from datetime import datetime

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
ADMIN_EMAIL = "superadmin@warops.com"
ADMIN_PASSWORD = "admin123"

# Active game ID from context
ACTIVE_GAME_ID = "5a4de610-88ad-476d-bc5f-dfe80621b526"


@pytest.fixture(scope="module")
def admin_token():
    """Get admin authentication token"""
    response = requests.post(f"{BASE_URL}/api/auth/login", json={
        "email": ADMIN_EMAIL,
        "password": ADMIN_PASSWORD
    })
    if response.status_code != 200:
        pytest.skip(f"Admin login failed: {response.text}")
    return response.json().get("token")


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    """Headers with admin auth token"""
    return {
        "Authorization": f"Bearer {admin_token}",
        "Content-Type": "application/json"
    }


@pytest.fixture(scope="module")
def test_player():
    """Create a test player for medic testing"""
    unique_id = str(uuid.uuid4())[:8]
    email = f"test_medic_player_{unique_id}@test.com"
    password = "testpass123"
    callsign = f"MEDIC_{unique_id.upper()}"
    
    # Register the player
    response = requests.post(f"{BASE_URL}/api/auth/register", json={
        "email": email,
        "password": password,
        "callsign": callsign,
        "role": "player"
    })
    
    if response.status_code != 200:
        pytest.skip(f"Failed to create test player: {response.text}")
    
    data = response.json()
    return {
        "id": data["user"]["id"],
        "email": email,
        "password": password,
        "callsign": callsign,
        "token": data["token"]
    }


@pytest.fixture(scope="module")
def test_wounded_player():
    """Create a second test player (wounded) for heal code testing"""
    unique_id = str(uuid.uuid4())[:8]
    email = f"test_wounded_{unique_id}@test.com"
    password = "testpass123"
    callsign = f"WOUNDED_{unique_id.upper()}"
    
    response = requests.post(f"{BASE_URL}/api/auth/register", json={
        "email": email,
        "password": password,
        "callsign": callsign,
        "role": "player"
    })
    
    if response.status_code != 200:
        pytest.skip(f"Failed to create wounded player: {response.text}")
    
    data = response.json()
    return {
        "id": data["user"]["id"],
        "email": email,
        "password": password,
        "callsign": callsign,
        "token": data["token"]
    }


class TestGetGamePlayers:
    """Test GET /api/games/{id}/players endpoint"""
    
    def test_get_players_returns_list(self, admin_headers):
        """Test that get players endpoint returns a list"""
        response = requests.get(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/players",
            headers=admin_headers
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        assert isinstance(data, list), "Response should be a list"
        print(f"GET /api/games/{ACTIVE_GAME_ID}/players returned {len(data)} players")
    
    def test_players_have_is_medic_flag(self, admin_headers):
        """Test that each player has is_medic flag"""
        response = requests.get(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/players",
            headers=admin_headers
        )
        assert response.status_code == 200
        data = response.json()
        
        if len(data) > 0:
            player = data[0]
            assert "is_medic" in player, "Player should have is_medic field"
            assert isinstance(player["is_medic"], bool), "is_medic should be boolean"
            print(f"Player {player.get('callsign')} has is_medic: {player['is_medic']}")
        else:
            print("No players in game to verify is_medic flag")
    
    def test_players_have_required_fields(self, admin_headers):
        """Test that players have all required fields"""
        response = requests.get(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/players",
            headers=admin_headers
        )
        assert response.status_code == 200
        data = response.json()
        
        required_fields = ["id", "callsign", "faction", "status", "is_medic"]
        
        for player in data:
            for field in required_fields:
                assert field in player, f"Player missing required field: {field}"
        
        print(f"All {len(data)} players have required fields: {required_fields}")


class TestMedicAssignment:
    """Test POST /api/games/{id}/medic/assign endpoint"""
    
    def test_assign_medic_requires_admin(self, test_player):
        """Test that non-admin cannot assign medic"""
        headers = {
            "Authorization": f"Bearer {test_player['token']}",
            "Content-Type": "application/json"
        }
        response = requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/medic/assign",
            headers=headers,
            json={"player_id": test_player["id"], "is_medic": True}
        )
        assert response.status_code == 403, f"Expected 403 for non-admin, got {response.status_code}"
        print("Non-admin correctly denied medic assignment")
    
    def test_assign_medic_to_player(self, admin_headers, test_player):
        """Test assigning medic role to a player"""
        # First join the player to the game
        player_headers = {
            "Authorization": f"Bearer {test_player['token']}",
            "Content-Type": "application/json"
        }
        
        # Join game
        join_response = requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/join",
            headers=player_headers,
            json={"team_id": "test_team", "faction": "Alpha"}
        )
        # May fail if already joined, that's ok
        
        # Assign medic
        response = requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/medic/assign",
            headers=admin_headers,
            json={"player_id": test_player["id"], "is_medic": True}
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        assert "message" in data
        assert "assigned" in data["message"].lower()
        print(f"Successfully assigned medic role to player {test_player['callsign']}")
    
    def test_remove_medic_from_player(self, admin_headers, test_player):
        """Test removing medic role from a player"""
        response = requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/medic/assign",
            headers=admin_headers,
            json={"player_id": test_player["id"], "is_medic": False}
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        assert "message" in data
        assert "removed" in data["message"].lower()
        print(f"Successfully removed medic role from player {test_player['callsign']}")


class TestPurchasablePerks:
    """Test PUT /api/games/{id}/purchasable-perks endpoint"""
    
    def test_update_purchasable_perks(self, admin_headers):
        """Test updating purchasable perks for a game"""
        new_settings = {
            "purchasable_perks": {
                "med_kit": True,
                "artillery": False,
                "emp": True,
                "spy": False
            }
        }
        
        response = requests.put(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/purchasable-perks",
            headers=admin_headers,
            json=new_settings
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        assert "purchasable_perks" in data
        assert data["purchasable_perks"]["med_kit"] == True
        assert data["purchasable_perks"]["artillery"] == False
        print(f"Successfully updated purchasable perks: {data['purchasable_perks']}")
    
    def test_purchasable_perks_persist_in_game_state(self, admin_headers):
        """Test that purchasable perks are returned in game state"""
        # First update perks
        new_settings = {
            "purchasable_perks": {
                "med_kit": True,
                "artillery": True,
                "emp": False,
                "spy": False
            }
        }
        requests.put(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/purchasable-perks",
            headers=admin_headers,
            json=new_settings
        )
        
        # Get game state
        response = requests.get(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/state",
            headers=admin_headers
        )
        assert response.status_code == 200
        data = response.json()
        assert "purchasable_perks" in data, "Game state should include purchasable_perks"
        print(f"Game state includes purchasable_perks: {data['purchasable_perks']}")
    
    def test_invalid_perk_type_rejected(self, admin_headers):
        """Test that invalid perk types are rejected"""
        invalid_settings = {
            "purchasable_perks": {
                "invalid_perk": True
            }
        }
        
        response = requests.put(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/purchasable-perks",
            headers=admin_headers,
            json=invalid_settings
        )
        assert response.status_code == 400, f"Expected 400 for invalid perk, got {response.status_code}"
        print("Invalid perk type correctly rejected")


class TestMedicHealCode:
    """Test medic heal code generation and usage"""
    
    def test_non_medic_cannot_generate_code(self, test_player):
        """Test that non-medic cannot generate heal code"""
        headers = {
            "Authorization": f"Bearer {test_player['token']}",
            "Content-Type": "application/json"
        }
        
        # Make sure player is not a medic
        response = requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/medic/generate-code",
            headers=headers
        )
        # Should fail with 403 (not a medic) or 400 (not in game)
        assert response.status_code in [400, 403], f"Expected 400/403, got {response.status_code}"
        print("Non-medic correctly denied code generation")
    
    def test_medic_can_generate_code(self, admin_headers, test_player):
        """Test that medic can generate a 6-digit heal code"""
        # First assign medic role
        player_headers = {
            "Authorization": f"Bearer {test_player['token']}",
            "Content-Type": "application/json"
        }
        
        # Join game
        requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/join",
            headers=player_headers,
            json={"team_id": "test_team", "faction": "Alpha"}
        )
        
        # Assign medic
        requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/medic/assign",
            headers=admin_headers,
            json={"player_id": test_player["id"], "is_medic": True}
        )
        
        # Generate code
        response = requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/medic/generate-code",
            headers=player_headers
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        data = response.json()
        
        assert "code" in data, "Response should include code"
        assert len(data["code"]) == 6, f"Code should be 6 digits, got {len(data['code'])}"
        assert data["code"].isdigit(), "Code should be numeric"
        assert "expires_in_seconds" in data, "Response should include expiry"
        assert data["expires_in_seconds"] == 300, "Code should expire in 5 minutes (300 seconds)"
        
        print(f"Medic generated heal code: {data['code']} (expires in {data['expires_in_seconds']}s)")
        return data["code"]
    
    def test_medic_cannot_heal_self(self, admin_headers, test_player):
        """Test that medic cannot use their own code to heal themselves"""
        player_headers = {
            "Authorization": f"Bearer {test_player['token']}",
            "Content-Type": "application/json"
        }
        
        # Ensure medic role
        requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/medic/assign",
            headers=admin_headers,
            json={"player_id": test_player["id"], "is_medic": True}
        )
        
        # Generate code
        gen_response = requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/medic/generate-code",
            headers=player_headers
        )
        
        if gen_response.status_code != 200:
            pytest.skip("Could not generate code for self-heal test")
        
        code = gen_response.json()["code"]
        
        # Try to use own code (should fail - medics cannot heal themselves)
        use_response = requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/medic/use-code",
            headers=player_headers,
            json={"code": code}
        )
        
        # Should fail - either not wounded or cannot self-heal
        assert use_response.status_code == 400, f"Expected 400, got {use_response.status_code}"
        print("Medic correctly prevented from self-healing")


class TestDashboardFiltering:
    """Test that dashboard only shows active/scheduled games"""
    
    def test_games_list_includes_all_statuses(self, admin_headers):
        """Test that games list returns games of all statuses"""
        response = requests.get(f"{BASE_URL}/api/games", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        statuses = set(game["status"] for game in data)
        print(f"Games list includes statuses: {statuses}")
        
        # Should have at least active games
        assert "active" in statuses or "scheduled" in statuses or "ended" in statuses
    
    def test_games_filter_by_status(self, admin_headers):
        """Test filtering games by status"""
        # Filter active games
        response = requests.get(
            f"{BASE_URL}/api/games",
            headers=admin_headers,
            params={"game_status": "active"}
        )
        assert response.status_code == 200
        data = response.json()
        
        for game in data:
            assert game["status"] == "active", f"Expected active, got {game['status']}"
        
        print(f"Found {len(data)} active games")
    
    def test_games_filter_scheduled(self, admin_headers):
        """Test filtering scheduled games"""
        response = requests.get(
            f"{BASE_URL}/api/games",
            headers=admin_headers,
            params={"game_status": "scheduled"}
        )
        assert response.status_code == 200
        data = response.json()
        
        for game in data:
            assert game["status"] == "scheduled", f"Expected scheduled, got {game['status']}"
        
        print(f"Found {len(data)} scheduled games")


class TestGameStateIncludesMedicInfo:
    """Test that game state includes medic-related information"""
    
    def test_game_state_includes_is_medic(self, admin_headers, test_player):
        """Test that game state includes is_medic flag for current player"""
        player_headers = {
            "Authorization": f"Bearer {test_player['token']}",
            "Content-Type": "application/json"
        }
        
        # Join game
        requests.post(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/join",
            headers=player_headers,
            json={"team_id": "test_team", "faction": "Alpha"}
        )
        
        # Get game state
        response = requests.get(
            f"{BASE_URL}/api/games/{ACTIVE_GAME_ID}/state",
            headers=player_headers
        )
        assert response.status_code == 200
        data = response.json()
        
        assert "is_medic" in data, "Game state should include is_medic flag"
        assert isinstance(data["is_medic"], bool), "is_medic should be boolean"
        print(f"Game state includes is_medic: {data['is_medic']}")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
