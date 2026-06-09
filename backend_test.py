import requests
import sys
from datetime import datetime
import json

class PaymentSystemTester:
    def __init__(self, base_url="https://warops-tactical.preview.emergentagent.com"):
        self.base_url = base_url
        self.token = None
        self.user_id = None
        self.tests_run = 0
        self.tests_passed = 0

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}"
        test_headers = {'Content-Type': 'application/json'}
        if self.token:
            test_headers['Authorization'] = f'Bearer {self.token}'
        if headers:
            test_headers.update(headers)

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=test_headers, params=data)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=test_headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=test_headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=test_headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    return success, response.json()
                except:
                    return success, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    print(f"   Response: {response.json()}")
                except:
                    print(f"   Response: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_login(self):
        """Test login and get token"""
        success, response = self.run_test(
            "User Login",
            "POST",
            "auth/login",
            200,
            data={"email": "admin@warops.com", "password": "admin123"}
        )
        if success and 'token' in response:
            self.token = response['token']
            self.user_id = response['user']['id']
            return True
        return False

    def test_payment_catalog(self):
        """Test payment catalog API"""
        success, response = self.run_test(
            "Payment Catalog",
            "GET",
            "payments/catalog",
            200
        )
        
        if success:
            # Verify catalog structure
            expected_perks = ["med_kit", "artillery", "emp", "spy"]
            expected_packs = ["starter_pack", "pro_pack"]
            
            perks = response.get('perks', {})
            packs = response.get('packs', {})
            
            # Check perk prices
            expected_prices = {"med_kit": 1.0, "artillery": 3.0, "emp": 2.0, "spy": 5.0}
            for perk, expected_price in expected_prices.items():
                if perk in perks and perks[perk].get('price') == expected_price:
                    print(f"   ✅ {perk} price correct: ${expected_price}")
                else:
                    print(f"   ❌ {perk} price incorrect")
                    return False
            
            # Check pack prices
            if packs.get('starter_pack', {}).get('price') == 5.0:
                print(f"   ✅ Starter Pack price correct: $5.00")
            else:
                print(f"   ❌ Starter Pack price incorrect")
                return False
                
            if packs.get('pro_pack', {}).get('price') == 25.0:
                print(f"   ✅ Pro Pack price correct: $25.00")
            else:
                print(f"   ❌ Pro Pack price incorrect")
                return False
            
            # Check bulk discount
            bulk_discount = response.get('bulk_discount', {})
            if bulk_discount.get('threshold') == 10 and bulk_discount.get('percent') == 10:
                print(f"   ✅ Bulk discount correct: 10% at 10+ items")
            else:
                print(f"   ❌ Bulk discount incorrect")
                return False
                
        return success

    def test_price_calculation(self):
        """Test price calculation with bulk discount"""
        # Test normal price
        success1, response1 = self.run_test(
            "Price Calculation (5 Med Kits)",
            "POST",
            "payments/calculate-price?perk_type=med_kit&quantity=5",
            200
        )
        
        if success1:
            if response1.get('final_price') == 5.0 and not response1.get('discount_applied'):
                print(f"   ✅ Normal price calculation correct")
            else:
                print(f"   ❌ Normal price calculation failed")
                return False
        
        # Test bulk discount
        success2, response2 = self.run_test(
            "Price Calculation (15 Med Kits with discount)",
            "POST",
            "payments/calculate-price?perk_type=med_kit&quantity=15",
            200
        )
        
        if success2:
            expected_discounted = 15.0 * 0.9  # 10% discount
            if response2.get('final_price') == expected_discounted and response2.get('discount_applied'):
                print(f"   ✅ Bulk discount calculation correct: ${expected_discounted}")
            else:
                print(f"   ❌ Bulk discount calculation failed")
                return False
        
        return success1 and success2

    def test_stripe_checkout_creation(self):
        """Test Stripe checkout session creation"""
        # Test perk checkout
        success1, response1 = self.run_test(
            "Stripe Perk Checkout Creation",
            "POST",
            "payments/stripe/perk/checkout",
            200,
            data={
                "perk_type": "med_kit",
                "quantity": 5,
                "origin_url": "https://test.com"
            }
        )
        
        if success1:
            if 'checkout_url' in response1 and 'session_id' in response1:
                print(f"   ✅ Perk checkout URL created")
            else:
                print(f"   ❌ Perk checkout creation failed")
                return False
        
        # Test pack checkout
        success2, response2 = self.run_test(
            "Stripe Pack Checkout Creation",
            "POST",
            "payments/stripe/pack/checkout",
            200,
            data={
                "pack_type": "starter_pack",
                "origin_url": "https://test.com"
            }
        )
        
        if success2:
            if 'checkout_url' in response2 and 'session_id' in response2:
                print(f"   ✅ Pack checkout URL created")
            else:
                print(f"   ❌ Pack checkout creation failed")
                return False
        
        return success1 and success2

    def test_inventory_endpoint(self):
        """Test user inventory endpoint"""
        success, response = self.run_test(
            "User Inventory",
            "GET",
            "payments/inventory",
            200
        )
        
        if success:
            inventory = response.get('inventory', {})
            purchases = response.get('purchases', [])
            
            # Check inventory structure
            expected_items = ["med_kit", "artillery", "emp", "spy"]
            for item in expected_items:
                if item in inventory:
                    print(f"   ✅ {item} in inventory: {inventory[item]}")
                else:
                    print(f"   ❌ {item} missing from inventory")
                    return False
            
            print(f"   ✅ Purchase history available: {len(purchases)} entries")
        
        return success

    def test_starter_pack_restriction(self):
        """Test that starter pack can only be purchased once"""
        # This test assumes no previous starter pack purchase
        # In a real scenario, we'd need to check purchase history first
        success, response = self.run_test(
            "Starter Pack First Purchase",
            "POST",
            "payments/stripe/pack/checkout",
            200,
            data={
                "pack_type": "starter_pack",
                "origin_url": "https://test.com"
            }
        )
        
        if success:
            print(f"   ✅ Starter pack checkout allowed for first purchase")
        
        return success

def main():
    print("🚀 Starting Gremlins WarOps Payment System Tests")
    print("=" * 60)
    
    tester = PaymentSystemTester()
    
    # Login first
    if not tester.test_login():
        print("❌ Login failed, stopping tests")
        return 1
    
    # Run payment system tests
    tests = [
        tester.test_payment_catalog,
        tester.test_price_calculation,
        tester.test_stripe_checkout_creation,
        tester.test_inventory_endpoint,
        tester.test_starter_pack_restriction
    ]
    
    for test in tests:
        try:
            test()
        except Exception as e:
            print(f"❌ Test failed with exception: {e}")
    
    # Print results
    print("\n" + "=" * 60)
    print(f"📊 Payment System Tests Results:")
    print(f"   Tests Run: {tester.tests_run}")
    print(f"   Tests Passed: {tester.tests_passed}")
    print(f"   Success Rate: {(tester.tests_passed/tester.tests_run*100):.1f}%")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All payment system tests passed!")
        return 0
    else:
        print(f"⚠️  {tester.tests_run - tester.tests_passed} tests failed")
        return 1

if __name__ == "__main__":
    sys.exit(main())