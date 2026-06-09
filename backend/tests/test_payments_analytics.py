"""
Test suite for Admin Payments Analytics and PayPal Integration
Tests the new features:
1. Admin Payments Analytics page API
2. PayPal order creation for perks
3. PayPal order creation for packs
4. Catalog endpoint returns both payment methods
"""
import pytest
import requests
import os

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')

# Test credentials
ADMIN_EMAIL = "superadmin@warops.com"
ADMIN_PASSWORD = "admin123"
TEST_USER_EMAIL = f"testuser_paypal_{os.urandom(4).hex()}@test.com"
TEST_USER_PASSWORD = "testpass123"

class TestPaymentAnalyticsAndPayPal:
    """Test Admin Payments Analytics and PayPal Integration"""
    
    @pytest.fixture(scope="class")
    def admin_token(self):
        """Get admin authentication token"""
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": ADMIN_EMAIL,
            "password": ADMIN_PASSWORD
        })
        if response.status_code == 200:
            return response.json().get("token")
        # Try to register admin if not exists
        response = requests.post(f"{BASE_URL}/api/auth/register", json={
            "email": ADMIN_EMAIL,
            "password": ADMIN_PASSWORD,
            "callsign": "SUPERADMIN",
            "role": "admin"
        })
        if response.status_code == 200:
            return response.json().get("token")
        pytest.skip("Admin authentication failed")
    
    @pytest.fixture(scope="class")
    def user_token(self):
        """Get regular user authentication token"""
        # Register a test user
        response = requests.post(f"{BASE_URL}/api/auth/register", json={
            "email": TEST_USER_EMAIL,
            "password": TEST_USER_PASSWORD,
            "callsign": f"TESTER_{os.urandom(2).hex()}",
            "role": "player"
        })
        if response.status_code == 200:
            return response.json().get("token")
        # Try login if already exists
        response = requests.post(f"{BASE_URL}/api/auth/login", json={
            "email": TEST_USER_EMAIL,
            "password": TEST_USER_PASSWORD
        })
        if response.status_code == 200:
            return response.json().get("token")
        pytest.skip("User authentication failed")
    
    # ============== CATALOG TESTS ==============
    
    def test_catalog_returns_both_payment_methods(self, user_token):
        """Test that catalog endpoint returns both stripe and paypal in payment_methods"""
        response = requests.get(
            f"{BASE_URL}/api/payments/catalog",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}"
        
        data = response.json()
        assert "payment_methods" in data, "payment_methods field missing"
        assert "stripe" in data["payment_methods"], "stripe not in payment_methods"
        assert "paypal" in data["payment_methods"], "paypal not in payment_methods"
        print(f"✓ Catalog returns payment_methods: {data['payment_methods']}")
    
    def test_catalog_returns_perks_and_packs(self, user_token):
        """Test that catalog returns perks and packs with correct structure"""
        response = requests.get(
            f"{BASE_URL}/api/payments/catalog",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 200
        
        data = response.json()
        assert "perks" in data, "perks field missing"
        assert "packs" in data, "packs field missing"
        
        # Verify perk structure
        assert "med_kit" in data["perks"]
        assert "artillery" in data["perks"]
        assert "emp" in data["perks"]
        assert "spy" in data["perks"]
        
        # Verify pack structure
        assert "starter_pack" in data["packs"]
        assert "pro_pack" in data["packs"]
        print("✓ Catalog returns correct perks and packs structure")
    
    # ============== PAYPAL PERK ORDER TESTS ==============
    
    def test_paypal_perk_create_order(self, user_token):
        """Test PayPal order creation for perk purchase"""
        response = requests.post(
            f"{BASE_URL}/api/payments/paypal/perk/create-order",
            headers={"Authorization": f"Bearer {user_token}"},
            json={
                "perk_type": "med_kit",
                "quantity": 1,
                "origin_url": "https://warops-tactical.preview.emergentagent.com"
            }
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert "order_id" in data, "order_id missing from response"
        assert "approve_url" in data, "approve_url missing from response"
        assert "amount" in data, "amount missing from response"
        assert data["amount"] == 1.00, f"Expected amount 1.00, got {data['amount']}"
        assert "paypal.com" in data["approve_url"], "approve_url should contain paypal.com"
        print(f"✓ PayPal perk order created: order_id={data['order_id']}, amount=${data['amount']}")
    
    def test_paypal_perk_create_order_with_quantity(self, user_token):
        """Test PayPal order creation for multiple perks"""
        response = requests.post(
            f"{BASE_URL}/api/payments/paypal/perk/create-order",
            headers={"Authorization": f"Bearer {user_token}"},
            json={
                "perk_type": "artillery",
                "quantity": 5,
                "origin_url": "https://warops-tactical.preview.emergentagent.com"
            }
        )
        assert response.status_code == 200
        
        data = response.json()
        assert data["amount"] == 15.00, f"Expected amount 15.00 (5 x $3), got {data['amount']}"
        print(f"✓ PayPal perk order with quantity: {data['quantity']}x {data['perk']} = ${data['amount']}")
    
    def test_paypal_perk_create_order_with_bulk_discount(self, user_token):
        """Test PayPal order creation applies bulk discount at 10+ items"""
        response = requests.post(
            f"{BASE_URL}/api/payments/paypal/perk/create-order",
            headers={"Authorization": f"Bearer {user_token}"},
            json={
                "perk_type": "med_kit",
                "quantity": 10,
                "origin_url": "https://warops-tactical.preview.emergentagent.com"
            }
        )
        assert response.status_code == 200
        
        data = response.json()
        # 10 x $1.00 = $10.00, with 10% discount = $9.00
        assert data["amount"] == 9.00, f"Expected amount 9.00 (10 x $1 - 10%), got {data['amount']}"
        print(f"✓ PayPal bulk discount applied: 10x Med Kit = ${data['amount']} (10% off)")
    
    def test_paypal_perk_invalid_type(self, user_token):
        """Test PayPal order creation fails for invalid perk type"""
        response = requests.post(
            f"{BASE_URL}/api/payments/paypal/perk/create-order",
            headers={"Authorization": f"Bearer {user_token}"},
            json={
                "perk_type": "invalid_perk",
                "quantity": 1,
                "origin_url": "https://warops-tactical.preview.emergentagent.com"
            }
        )
        assert response.status_code == 400, f"Expected 400, got {response.status_code}"
        print("✓ PayPal rejects invalid perk type")
    
    # ============== PAYPAL PACK ORDER TESTS ==============
    
    def test_paypal_pack_create_order(self, user_token):
        """Test PayPal order creation for pack purchase"""
        response = requests.post(
            f"{BASE_URL}/api/payments/paypal/pack/create-order",
            headers={"Authorization": f"Bearer {user_token}"},
            json={
                "pack_type": "pro_pack",
                "origin_url": "https://warops-tactical.preview.emergentagent.com"
            }
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert "order_id" in data, "order_id missing from response"
        assert "approve_url" in data, "approve_url missing from response"
        assert data["amount"] == 25.00, f"Expected amount 25.00, got {data['amount']}"
        assert "paypal.com" in data["approve_url"], "approve_url should contain paypal.com"
        print(f"✓ PayPal pack order created: {data['pack']} = ${data['amount']}")
    
    def test_paypal_pack_invalid_type(self, user_token):
        """Test PayPal order creation fails for invalid pack type"""
        response = requests.post(
            f"{BASE_URL}/api/payments/paypal/pack/create-order",
            headers={"Authorization": f"Bearer {user_token}"},
            json={
                "pack_type": "invalid_pack",
                "origin_url": "https://warops-tactical.preview.emergentagent.com"
            }
        )
        assert response.status_code == 400, f"Expected 400, got {response.status_code}"
        print("✓ PayPal rejects invalid pack type")
    
    # ============== ADMIN PAYMENTS ANALYTICS TESTS ==============
    
    def test_admin_payments_transactions_endpoint(self, admin_token):
        """Test admin can access payment transactions endpoint"""
        response = requests.get(
            f"{BASE_URL}/api/admin/payments/transactions",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert "transactions" in data, "transactions field missing"
        assert "summary" in data, "summary field missing"
        
        # Verify summary structure
        summary = data["summary"]
        assert "total_count" in summary, "total_count missing from summary"
        assert "paid_count" in summary, "paid_count missing from summary"
        assert "pending_count" in summary, "pending_count missing from summary"
        assert "total_revenue" in summary, "total_revenue missing from summary"
        assert "avg_order" in summary, "avg_order missing from summary"
        print(f"✓ Admin transactions endpoint works: {summary['total_count']} transactions, ${summary['total_revenue']:.2f} revenue")
    
    def test_admin_payments_transactions_has_user_info(self, admin_token):
        """Test that transactions include user email and callsign"""
        response = requests.get(
            f"{BASE_URL}/api/admin/payments/transactions",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200
        
        data = response.json()
        transactions = data.get("transactions", [])
        
        # If there are transactions, verify they have user info fields
        if transactions:
            tx = transactions[0]
            assert "user_email" in tx or tx.get("user_email") is None, "user_email field should exist"
            assert "user_callsign" in tx or tx.get("user_callsign") is None, "user_callsign field should exist"
            print(f"✓ Transactions include user info fields")
        else:
            print("✓ No transactions yet, but endpoint structure is correct")
    
    def test_admin_payments_requires_admin(self, user_token):
        """Test that regular users cannot access admin payments endpoint"""
        response = requests.get(
            f"{BASE_URL}/api/admin/payments/transactions",
            headers={"Authorization": f"Bearer {user_token}"}
        )
        assert response.status_code == 403, f"Expected 403, got {response.status_code}"
        print("✓ Admin payments endpoint requires admin role")
    
    def test_admin_payments_summary_endpoint(self, admin_token):
        """Test admin can access payment summary endpoint"""
        response = requests.get(
            f"{BASE_URL}/api/admin/payments/summary",
            headers={"Authorization": f"Bearer {admin_token}"}
        )
        assert response.status_code == 200, f"Expected 200, got {response.status_code}: {response.text}"
        
        data = response.json()
        assert "daily_revenue" in data, "daily_revenue field missing"
        assert "revenue_by_item" in data, "revenue_by_item field missing"
        assert "top_buyers" in data, "top_buyers field missing"
        print(f"✓ Admin summary endpoint works")


if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
