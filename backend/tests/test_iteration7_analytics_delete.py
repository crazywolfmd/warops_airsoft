"""
Iteration 7 Tests: Perk Analytics, Game-Specific Analytics, and Delete Game
- GET /api/analytics/perks - returns perk usage and revenue stats
- GET /api/analytics/games/{id} - returns game-specific analytics
- DELETE /api/games/{id} - deletes game and related data
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
ADMIN_EMAIL = "superadmin@warops.com"
ADMIN_PASSWORD = "admin123"


@pytest.fixture(scope="module")
def admin_token():
    """Get admin authentication token"""
    response = requests.post(
        f"{BASE_URL}/api/auth/login",
        json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}
    )
    assert response.status_code == 200, f"Admin login failed: {response.text}"
    return response.json()["token"]


@pytest.fixture(scope="module")
def admin_headers(admin_token):
    """Get headers with admin auth token"""
    return {
        "Authorization": f"Bearer {admin_token}",
        "Content-Type": "application/json"
    }


@pytest.fixture(scope="module")
def active_game_id(admin_headers):
    """Get an active game ID for testing"""
    response = requests.get(f"{BASE_URL}/api/games", headers=admin_headers)
    assert response.status_code == 200
    games = response.json()
    active_games = [g for g in games if g.get("status") == "active"]
    if active_games:
        return active_games[0]["id"]
    # If no active game, return any game
    if games:
        return games[0]["id"]
    pytest.skip("No games available for testing")


class TestPerkAnalytics:
    """Tests for GET /api/analytics/perks endpoint"""
    
    def test_perk_analytics_returns_200(self, admin_headers):
        """Perk analytics endpoint returns 200 status"""
        response = requests.get(f"{BASE_URL}/api/analytics/perks", headers=admin_headers)
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
    
    def test_perk_analytics_has_required_fields(self, admin_headers):
        """Perk analytics response has all required fields"""
        response = requests.get(f"{BASE_URL}/api/analytics/perks", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        required_fields = [
            "perk_usage",
            "perk_purchases",
            "pack_purchases",
            "total_perk_revenue",
            "total_pack_revenue",
            "total_revenue",
            "total_perks_purchased",
            "total_medic_heals"
        ]
        
        for field in required_fields:
            assert field in data, f"Missing required field: {field}"
    
    def test_perk_analytics_revenue_is_numeric(self, admin_headers):
        """Revenue fields are numeric values"""
        response = requests.get(f"{BASE_URL}/api/analytics/perks", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        assert isinstance(data["total_perk_revenue"], (int, float))
        assert isinstance(data["total_pack_revenue"], (int, float))
        assert isinstance(data["total_revenue"], (int, float))
        assert isinstance(data["total_perks_purchased"], int)
        assert isinstance(data["total_medic_heals"], int)
    
    def test_perk_analytics_usage_is_dict(self, admin_headers):
        """Perk usage is a dictionary"""
        response = requests.get(f"{BASE_URL}/api/analytics/perks", headers=admin_headers)
        assert response.status_code == 200
        data = response.json()
        
        assert isinstance(data["perk_usage"], dict)
        assert isinstance(data["perk_purchases"], dict)
        assert isinstance(data["pack_purchases"], dict)
    
    def test_perk_analytics_requires_admin(self):
        """Perk analytics requires admin authentication"""
        # Test without auth
        response = requests.get(f"{BASE_URL}/api/analytics/perks")
        assert response.status_code in [401, 403], "Should require authentication"


class TestGameSpecificAnalytics:
    """Tests for GET /api/analytics/games/{id} endpoint"""
    
    def test_game_analytics_returns_200(self, admin_headers, active_game_id):
        """Game-specific analytics endpoint returns 200 status"""
        response = requests.get(
            f"{BASE_URL}/api/analytics/games/{active_game_id}",
            headers=admin_headers
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
    
    def test_game_analytics_has_required_fields(self, admin_headers, active_game_id):
        """Game analytics response has all required fields"""
        response = requests.get(
            f"{BASE_URL}/api/analytics/games/{active_game_id}",
            headers=admin_headers
        )
        assert response.status_code == 200
        data = response.json()
        
        required_fields = [
            "game_id",
            "game_name",
            "status",
            "player_count",
            "perk_usage",
            "perk_purchases",
            "medic_heals",
            "total_revenue",
            "perk_revenue",
            "transaction_count"
        ]
        
        for field in required_fields:
            assert field in data, f"Missing required field: {field}"
    
    def test_game_analytics_returns_correct_game_id(self, admin_headers, active_game_id):
        """Game analytics returns data for the correct game"""
        response = requests.get(
            f"{BASE_URL}/api/analytics/games/{active_game_id}",
            headers=admin_headers
        )
        assert response.status_code == 200
        data = response.json()
        
        assert data["game_id"] == active_game_id
    
    def test_game_analytics_player_count_is_int(self, admin_headers, active_game_id):
        """Player count is an integer"""
        response = requests.get(
            f"{BASE_URL}/api/analytics/games/{active_game_id}",
            headers=admin_headers
        )
        assert response.status_code == 200
        data = response.json()
        
        assert isinstance(data["player_count"], int)
        assert data["player_count"] >= 0
    
    def test_game_analytics_revenue_is_numeric(self, admin_headers, active_game_id):
        """Revenue fields are numeric"""
        response = requests.get(
            f"{BASE_URL}/api/analytics/games/{active_game_id}",
            headers=admin_headers
        )
        assert response.status_code == 200
        data = response.json()
        
        assert isinstance(data["total_revenue"], (int, float))
        assert isinstance(data["perk_revenue"], (int, float))
        assert isinstance(data["transaction_count"], int)
    
    def test_game_analytics_invalid_game_returns_404(self, admin_headers):
        """Invalid game ID returns 404"""
        response = requests.get(
            f"{BASE_URL}/api/analytics/games/invalid-game-id-12345",
            headers=admin_headers
        )
        assert response.status_code == 404
    
    def test_game_analytics_requires_admin(self, active_game_id):
        """Game analytics requires admin authentication"""
        response = requests.get(f"{BASE_URL}/api/analytics/games/{active_game_id}")
        assert response.status_code in [401, 403], "Should require authentication"


class TestDeleteGame:
    """Tests for DELETE /api/games/{id} endpoint"""
    
    def test_delete_game_creates_and_deletes(self, admin_headers):
        """Can create a game and delete it"""
        # Create a test game
        create_response = requests.post(
            f"{BASE_URL}/api/games",
            headers=admin_headers,
            json={
                "name": "TEST_DELETE_GAME_1",
                "description": "Test game for deletion",
                "game_type": "ctf",
                "start_time": "2026-01-10T10:00:00Z",
                "duration_minutes": 60,
                "factions": ["Alpha", "Bravo"],
                "center_lat": 51.505,
                "center_lng": -0.09
            }
        )
        assert create_response.status_code == 200, f"Failed to create game: {create_response.text}"
        game_id = create_response.json()["id"]
        
        # Delete the game
        delete_response = requests.delete(
            f"{BASE_URL}/api/games/{game_id}",
            headers=admin_headers
        )
        assert delete_response.status_code == 200, f"Failed to delete game: {delete_response.text}"
        
        # Verify response message
        data = delete_response.json()
        assert "message" in data
        assert "deleted" in data["message"].lower()
    
    def test_delete_game_removes_from_database(self, admin_headers):
        """Deleted game is no longer accessible"""
        # Create a test game
        create_response = requests.post(
            f"{BASE_URL}/api/games",
            headers=admin_headers,
            json={
                "name": "TEST_DELETE_GAME_2",
                "description": "Test game for deletion verification",
                "game_type": "domination",
                "start_time": "2026-01-10T11:00:00Z",
                "duration_minutes": 45,
                "factions": ["Alpha", "Bravo"],
                "center_lat": 51.505,
                "center_lng": -0.09
            }
        )
        assert create_response.status_code == 200
        game_id = create_response.json()["id"]
        
        # Verify game exists
        get_response = requests.get(
            f"{BASE_URL}/api/games/{game_id}",
            headers=admin_headers
        )
        assert get_response.status_code == 200
        
        # Delete the game
        delete_response = requests.delete(
            f"{BASE_URL}/api/games/{game_id}",
            headers=admin_headers
        )
        assert delete_response.status_code == 200
        
        # Verify game no longer exists
        get_after_delete = requests.get(
            f"{BASE_URL}/api/games/{game_id}",
            headers=admin_headers
        )
        assert get_after_delete.status_code == 404, "Game should not exist after deletion"
    
    def test_delete_invalid_game_returns_404(self, admin_headers):
        """Deleting non-existent game returns 404"""
        response = requests.delete(
            f"{BASE_URL}/api/games/non-existent-game-id-12345",
            headers=admin_headers
        )
        assert response.status_code == 404
    
    def test_delete_game_requires_admin(self):
        """Delete game requires admin authentication"""
        response = requests.delete(f"{BASE_URL}/api/games/some-game-id")
        assert response.status_code in [401, 403], "Should require authentication"


class TestAnalyticsAPIIntegration:
    """Integration tests for analytics API in api.js"""
    
    def test_analytics_perks_endpoint_accessible(self, admin_headers):
        """analyticsAPI.getPerks endpoint is accessible"""
        response = requests.get(f"{BASE_URL}/api/analytics/perks", headers=admin_headers)
        assert response.status_code == 200
    
    def test_analytics_game_endpoint_accessible(self, admin_headers, active_game_id):
        """analyticsAPI.getGameAnalytics endpoint is accessible"""
        response = requests.get(
            f"{BASE_URL}/api/analytics/games/{active_game_id}",
            headers=admin_headers
        )
        assert response.status_code == 200
    
    def test_game_delete_endpoint_accessible(self, admin_headers):
        """gameAPI.delete endpoint is accessible"""
        # Create and delete a test game
        create_response = requests.post(
            f"{BASE_URL}/api/games",
            headers=admin_headers,
            json={
                "name": "TEST_API_DELETE",
                "game_type": "ctf",
                "start_time": "2026-01-10T12:00:00Z",
                "duration_minutes": 30,
                "factions": ["Alpha", "Bravo"],
                "center_lat": 51.505,
                "center_lng": -0.09
            }
        )
        assert create_response.status_code == 200
        game_id = create_response.json()["id"]
        
        delete_response = requests.delete(
            f"{BASE_URL}/api/games/{game_id}",
            headers=admin_headers
        )
        assert delete_response.status_code == 200


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
