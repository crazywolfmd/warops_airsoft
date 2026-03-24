#!/usr/bin/env python3
"""
Gremlins WarOps Backend API Testing Suite
Tests all API endpoints for the tactical Airsoft platform
"""

import requests
import sys
import json
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional

class GremlinsWarOpsAPITester:
    def __init__(self, base_url: str = "https://airsoft-ops-2.preview.emergentagent.com"):
        self.base_url = base_url
        self.token = None
        self.admin_token = None
        self.user_id = None
        self.admin_id = None
        self.team_id = None
        self.game_id = None
        self.tests_run = 0
        self.tests_passed = 0
        self.failed_tests = []

    def log_result(self, test_name: str, success: bool, details: str = ""):
        """Log test result"""
        self.tests_run += 1
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} - {test_name}")
        if details:
            print(f"    {details}")
        if success:
            self.tests_passed += 1
        else:
            self.failed_tests.append(f"{test_name}: {details}")
        print()

    def make_request(self, method: str, endpoint: str, data: Optional[Dict] = None, 
                    token: Optional[str] = None, expected_status: int = 200) -> tuple[bool, Dict]:
        """Make HTTP request and return success status and response data"""
        url = f"{self.base_url}/api/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        
        if token:
            headers['Authorization'] = f'Bearer {token}'
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=10)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=10)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=10)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers, timeout=10)
            
            success = response.status_code == expected_status
            try:
                response_data = response.json() if response.content else {}
            except:
                response_data = {"raw_response": response.text}
            
            if not success:
                print(f"    Expected {expected_status}, got {response.status_code}")
                print(f"    Response: {response.text[:200]}")
            
            return success, response_data
            
        except Exception as e:
            print(f"    Request failed: {str(e)}")
            return False, {"error": str(e)}

    def test_health_check(self):
        """Test API health endpoint"""
        success, data = self.make_request('GET', 'health')
        self.log_result("Health Check", success, 
                       f"Status: {data.get('status', 'unknown')}" if success else "Health endpoint failed")

    def test_user_registration(self):
        """Test user registration with callsign"""
        timestamp = datetime.now().strftime("%H%M%S")
        
        # Regular user
        user_data = {
            "email": f"player_{timestamp}@warops.com",
            "password": "TacticalPass123!",
            "callsign": f"ALPHA_{timestamp}",
            "role": "player"
        }
        
        success, data = self.make_request('POST', 'auth/register', user_data, expected_status=200)
        if success and 'token' in data:
            self.token = data['token']
            self.user_id = data['user']['id']
        
        self.log_result("User Registration", success, 
                       f"Callsign: {data.get('user', {}).get('callsign', 'N/A')}" if success else "Registration failed")

    def test_admin_registration(self):
        """Test admin user registration"""
        timestamp = datetime.now().strftime("%H%M%S")
        
        admin_data = {
            "email": f"admin_{timestamp}@warops.com",
            "password": "AdminPass123!",
            "callsign": f"COMMAND_{timestamp}",
            "role": "admin"
        }
        
        success, data = self.make_request('POST', 'auth/register', admin_data, expected_status=200)
        if success and 'token' in data:
            self.admin_token = data['token']
            self.admin_id = data['user']['id']
        
        self.log_result("Admin Registration", success, 
                       f"Admin callsign: {data.get('user', {}).get('callsign', 'N/A')}" if success else "Admin registration failed")

    def test_user_login(self):
        """Test user login"""
        if not self.token:
            self.log_result("User Login", False, "No user token from registration")
            return
            
        # Test getting user profile to verify login worked
        success, data = self.make_request('GET', 'auth/me', token=self.token)
        self.log_result("User Login Verification", success, 
                       f"User: {data.get('callsign', 'N/A')}" if success else "Login verification failed")

    def test_team_creation(self):
        """Test team creation"""
        if not self.token:
            self.log_result("Team Creation", False, "No user token")
            return
            
        team_data = {
            "name": "Alpha Squad",
            "tag": "ALPHA",
            "description": "Elite tactical unit"
        }
        
        success, data = self.make_request('POST', 'teams', team_data, token=self.token, expected_status=200)
        if success and 'id' in data:
            self.team_id = data['id']
        
        self.log_result("Team Creation", success, 
                       f"Team: {data.get('name', 'N/A')} [{data.get('tag', 'N/A')}]" if success else "Team creation failed")

    def test_team_listing(self):
        """Test listing teams"""
        success, data = self.make_request('GET', 'teams')
        team_count = len(data) if isinstance(data, list) else 0
        self.log_result("Team Listing", success, 
                       f"Found {team_count} teams" if success else "Team listing failed")

    def test_game_creation(self):
        """Test game creation (admin only)"""
        if not self.admin_token:
            self.log_result("Game Creation", False, "No admin token")
            return
            
        game_data = {
            "name": "Operation Nightfall",
            "description": "Tactical night operation",
            "game_type": "ctf",
            "start_time": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
            "duration_minutes": 90,
            "factions": ["Alpha", "Bravo"],
            "scoring_rules": {"objective": 100, "elimination": 25},
            "respawn_time_seconds": 30,
            "center_lat": 51.505,
            "center_lng": -0.09,
            "zoom_level": 16
        }
        
        success, data = self.make_request('POST', 'games', game_data, token=self.admin_token, expected_status=200)
        if success and 'id' in data:
            self.game_id = data['id']
        
        self.log_result("Game Creation", success, 
                       f"Game: {data.get('name', 'N/A')} ({data.get('game_type', 'N/A')})" if success else "Game creation failed")

    def test_game_listing(self):
        """Test listing games"""
        success, data = self.make_request('GET', 'games')
        game_count = len(data) if isinstance(data, list) else 0
        self.log_result("Game Listing", success, 
                       f"Found {game_count} games" if success else "Game listing failed")

    def test_join_game(self):
        """Test joining a game"""
        if not self.token or not self.game_id or not self.team_id:
            self.log_result("Join Game", False, "Missing token, game_id, or team_id")
            return
            
        join_data = {
            "team_id": self.team_id,
            "faction": "Alpha"
        }
        
        success, data = self.make_request('POST', f'games/{self.game_id}/join', join_data, token=self.token)
        self.log_result("Join Game", success, 
                       f"Joined as {data.get('faction', 'N/A')}" if success else "Failed to join game")

    def test_start_game(self):
        """Test starting a game (admin only)"""
        if not self.admin_token or not self.game_id:
            self.log_result("Start Game", False, "Missing admin token or game_id")
            return
            
        success, data = self.make_request('POST', f'games/{self.game_id}/start', token=self.admin_token)
        self.log_result("Start Game", success, 
                       data.get('message', 'Started') if success else "Failed to start game")

    def test_game_state(self):
        """Test getting game state"""
        if not self.token or not self.game_id:
            self.log_result("Game State", False, "Missing token or game_id")
            return
            
        success, data = self.make_request('GET', f'games/{self.game_id}/state', token=self.token)
        self.log_result("Game State", success, 
                       f"Status: {data.get('status', 'N/A')}" if success else "Failed to get game state")

    def test_perk_system(self):
        """Test perk system"""
        if not self.token or not self.game_id:
            self.log_result("Perk System", False, "Missing token or game_id")
            return
            
        # Get perk status
        success, data = self.make_request('GET', f'games/{self.game_id}/perks/status', token=self.token)
        perk_count = len(data) if isinstance(data, list) else 0
        self.log_result("Perk Status", success, 
                       f"Available perks: {perk_count}" if success else "Failed to get perk status")
        
        # Try to activate a perk
        if success and perk_count > 0:
            perk_data = {
                "game_id": self.game_id,
                "perk_type": "med_kit",
                "target_lat": 51.505,
                "target_lng": -0.09
            }
            
            success, data = self.make_request('POST', f'games/{self.game_id}/perks/activate', perk_data, token=self.token)
            self.log_result("Perk Activation", success, 
                           data.get('message', 'Activated') if success else "Failed to activate perk")

    def test_support_system(self):
        """Test support request system"""
        if not self.token or not self.game_id:
            self.log_result("Support System", False, "Missing token or game_id")
            return
            
        support_data = {
            "game_id": self.game_id,
            "request_type": "medic",
            "lat": 51.505,
            "lng": -0.09,
            "message": "Need immediate medical assistance"
        }
        
        success, data = self.make_request('POST', f'games/{self.game_id}/support', support_data, token=self.token)
        support_id = data.get('id') if success else None
        self.log_result("Support Request", success, 
                       f"Request type: {data.get('request_type', 'N/A')}" if success else "Failed to create support request")
        
        # Test getting support requests
        success, data = self.make_request('GET', f'games/{self.game_id}/support', token=self.token)
        request_count = len(data) if isinstance(data, list) else 0
        self.log_result("Support Listing", success, 
                       f"Found {request_count} support requests" if success else "Failed to list support requests")

    def test_location_update(self):
        """Test location update"""
        if not self.token or not self.game_id:
            self.log_result("Location Update", False, "Missing token or game_id")
            return
            
        location_data = {
            "game_id": self.game_id,
            "lat": 51.505,
            "lng": -0.09
        }
        
        success, data = self.make_request('POST', f'games/{self.game_id}/location', location_data, token=self.token)
        self.log_result("Location Update", success, 
                       data.get('message', 'Updated') if success else "Failed to update location")

    def test_admin_command_center(self):
        """Test admin command center functionality"""
        if not self.admin_token or not self.game_id:
            self.log_result("Admin Command Center", False, "Missing admin token or game_id")
            return
            
        # Test admin game state
        success, data = self.make_request('GET', f'games/{self.game_id}/admin-state', token=self.admin_token)
        player_count = len(data.get('players_full', [])) if success else 0
        self.log_result("Admin Game State", success, 
                       f"Monitoring {player_count} players" if success else "Failed to get admin state")
        
        # Test broadcast
        broadcast_data = {
            "text": "Test broadcast message",
            "faction": None
        }
        success, data = self.make_request('POST', f'games/{self.game_id}/broadcast', broadcast_data, token=self.admin_token)
        self.log_result("Admin Broadcast", success, 
                       data.get('message', 'Sent') if success else "Failed to send broadcast")

    def test_analytics(self):
        """Test analytics endpoints"""
        if not self.admin_token:
            self.log_result("Analytics", False, "Missing admin token")
            return
            
        # Game analytics
        success, data = self.make_request('GET', 'analytics/games', token=self.admin_token)
        total_games = data.get('total_games', 0) if success else 0
        self.log_result("Game Analytics", success, 
                       f"Total games: {total_games}" if success else "Failed to get game analytics")
        
        # Player analytics
        success, data = self.make_request('GET', 'analytics/players', token=self.admin_token)
        total_players = data.get('total_players', 0) if success else 0
        self.log_result("Player Analytics", success, 
                       f"Total players: {total_players}" if success else "Failed to get player analytics")

    def test_sector_control_game_creation(self):
        """Test creating a sector_control game type"""
        if not self.admin_token:
            self.log_result("Sector Control Game Creation", False, "No admin token")
            return
            
        game_data = {
            "name": "Operation Sector Storm",
            "description": "Progressive sector control operation",
            "game_type": "sector_control",
            "start_time": (datetime.now(timezone.utc) + timedelta(hours=2)).isoformat(),
            "duration_minutes": 120,
            "factions": ["Alpha", "Bravo"],
            "scoring_rules": {"sector_per_minute": 10, "elimination": 25},
            "respawn_time_seconds": 45,
            "center_lat": 51.505,
            "center_lng": -0.09,
            "zoom_level": 16
        }
        
        success, data = self.make_request('POST', 'games', game_data, token=self.admin_token, expected_status=200)
        if success and 'id' in data:
            self.sector_game_id = data['id']
        
        self.log_result("Sector Control Game Creation", success, 
                       f"Game: {data.get('name', 'N/A')} (Type: {data.get('game_type', 'N/A')})" if success else "Sector control game creation failed")

    def test_zone_creation_with_sector_properties(self):
        """Test creating zones with sector properties"""
        if not self.admin_token or not hasattr(self, 'sector_game_id'):
            self.log_result("Zone Creation with Sector Properties", False, "Missing admin token or sector game")
            return
            
        zone_data = {
            "name": "Sector Alpha-1",
            "points": [
                {"lat": 51.504, "lng": -0.091},
                {"lat": 51.505, "lng": -0.091},
                {"lat": 51.505, "lng": -0.089},
                {"lat": 51.504, "lng": -0.089}
            ],
            "zone_type": "sector",
            "faction": None,
            "sector_index": 1,
            "base_points": 15,
            "multiplier": 1.5,
            "neighbors": []
        }
        
        success, data = self.make_request('POST', f'games/{self.sector_game_id}/zones', zone_data, token=self.admin_token, expected_status=200)
        if success and 'id' in data:
            self.zone_id = data['id']
        
        self.log_result("Zone Creation with Sector Properties", success, 
                       f"Zone: {data.get('name', 'N/A')} (Multiplier: {data.get('multiplier', 'N/A')})" if success else "Zone creation with sector properties failed")

    def test_zone_capture(self):
        """Test zone capture functionality"""
        if not self.token or not hasattr(self, 'sector_game_id') or not hasattr(self, 'zone_id'):
            self.log_result("Zone Capture", False, "Missing token, sector game, or zone")
            return
            
        # First join the sector control game
        join_data = {
            "team_id": self.team_id,
            "faction": "Alpha"
        }
        success, _ = self.make_request('POST', f'games/{self.sector_game_id}/join', join_data, token=self.token)
        if not success:
            self.log_result("Zone Capture", False, "Failed to join sector game")
            return
            
        # Start the sector control game
        success, _ = self.make_request('POST', f'games/{self.sector_game_id}/start', token=self.admin_token)
        if not success:
            self.log_result("Zone Capture", False, "Failed to start sector game")
            return
            
        capture_data = {
            "zone_id": self.zone_id,
            "faction": "Alpha"
        }
        
        success, data = self.make_request('POST', f'games/{self.sector_game_id}/zones/{self.zone_id}/capture', capture_data, token=self.token)
        self.log_result("Zone Capture", success, 
                       f"Captured by: {data.get('faction', 'N/A')}" if success else "Zone capture failed")

    def test_sector_scoring_calculation(self):
        """Test sector scoring calculation"""
        if not self.admin_token or not hasattr(self, 'sector_game_id'):
            self.log_result("Sector Scoring Calculation", False, "Missing admin token or sector game")
            return
            
        # Calculate sector scores (game should already be started from zone capture test)
        success, data = self.make_request('POST', f'games/{self.sector_game_id}/calculate-sector-scores', token=self.admin_token)
        self.log_result("Sector Scoring Calculation", success, 
                       f"Points awarded: {data.get('points_awarded', {})}" if success else "Sector scoring calculation failed")

    def test_player_elimination_and_respawn(self):
        """Test player elimination and respawn tracking"""
        if not self.token or not self.game_id:
            self.log_result("Player Elimination and Respawn", False, "Missing token or game_id")
            return
            
        # Test elimination
        success, data = self.make_request('POST', f'games/{self.game_id}/player/eliminate', token=self.token)
        respawn_seconds = data.get('respawn_seconds', 0) if success else 0
        self.log_result("Player Elimination", success, 
                       f"Respawn in: {respawn_seconds}s" if success else "Player elimination failed")
        
        # Wait a moment then test respawn (should fail due to cooldown)
        success, data = self.make_request('POST', f'games/{self.game_id}/player/respawn', token=self.token, expected_status=400)
        self.log_result("Player Respawn (Cooldown Check)", success, 
                       "Correctly blocked early respawn" if success else "Respawn cooldown not working")

    def test_broadcast_with_faction_filtering(self):
        """Test broadcast system with faction filtering"""
        if not self.admin_token or not self.game_id:
            self.log_result("Broadcast with Faction Filtering", False, "Missing admin token or game_id")
            return
            
        # Test global broadcast (GM)
        global_broadcast = {
            "text": "Global tactical update from Command",
            "faction": None,
            "sender_type": "admin"
        }
        success, data = self.make_request('POST', f'games/{self.game_id}/broadcast', global_broadcast, token=self.admin_token)
        self.log_result("Global Broadcast (GM)", success, 
                       f"Broadcast sent to: {data.get('faction', 'All')}" if success else "Global broadcast failed")
        
        # Test faction-specific broadcast
        faction_broadcast = {
            "text": "Alpha team tactical update",
            "faction": "Alpha",
            "sender_type": "admin"
        }
        success, data = self.make_request('POST', f'games/{self.game_id}/broadcast', faction_broadcast, token=self.admin_token)
        self.log_result("Faction Broadcast (GM)", success, 
                       f"Broadcast sent to: {data.get('faction', 'N/A')}" if success else "Faction broadcast failed")

    def run_all_tests(self):
        """Run all API tests"""
        print("🎯 GREMLINS WAROPS API TESTING SUITE")
        print("=" * 50)
        print()
        
        # Core functionality tests
        self.test_health_check()
        self.test_user_registration()
        self.test_admin_registration()
        self.test_user_login()
        
        # Team management tests
        self.test_team_creation()
        self.test_team_listing()
        
        # Game management tests
        self.test_game_creation()
        self.test_game_listing()
        self.test_join_game()
        self.test_start_game()
        
        # Game functionality tests
        self.test_game_state()
        self.test_perk_system()
        self.test_support_system()
        self.test_location_update()
        
        # Admin functionality tests
        self.test_admin_command_center()
        self.test_analytics()
        
        # NEW FEATURES TESTING
        print("\n🆕 TESTING NEW FEATURES")
        print("-" * 30)
        self.test_sector_control_game_creation()
        self.test_zone_creation_with_sector_properties()
        self.test_zone_capture()
        self.test_sector_scoring_calculation()
        self.test_player_elimination_and_respawn()
        self.test_broadcast_with_faction_filtering()
        
        # Print summary
        print("=" * 50)
        print(f"📊 TEST SUMMARY")
        print(f"Tests Run: {self.tests_run}")
        print(f"Tests Passed: {self.tests_passed}")
        print(f"Tests Failed: {self.tests_run - self.tests_passed}")
        print(f"Success Rate: {(self.tests_passed/self.tests_run*100):.1f}%")
        
        if self.failed_tests:
            print("\n❌ FAILED TESTS:")
            for failure in self.failed_tests:
                print(f"  - {failure}")
        
        return self.tests_passed == self.tests_run

def main():
    """Main test runner"""
    tester = GremlinsWarOpsAPITester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())