"""
Gremlins WarOps - Payment System
Supports Stripe and PayPal for perk/pack purchases
"""

from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel, Field
from typing import Optional, Dict, List
from datetime import datetime, timezone
import os
import uuid

# Stripe integration via emergentintegrations
from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout, 
    CheckoutSessionResponse, 
    CheckoutStatusResponse, 
    CheckoutSessionRequest
)

# PayPal SDK
from paypalcheckoutsdk.core import SandboxEnvironment, LiveEnvironment
from paypalcheckoutsdk.orders import OrdersCreateRequest, OrdersCaptureRequest

payment_router = APIRouter(prefix="/api/payments", tags=["payments"])

# ============== PERK & PACK DEFINITIONS ==============

PERKS = {
    "med_kit": {
        "name": "Med Kit",
        "description": "Instant health restoration",
        "price": 1.00,
        "in_game_only": True
    },
    "artillery": {
        "name": "Artillery Strike",
        "description": "Call in fire support on marked area",
        "price": 3.00,
        "in_game_only": True
    },
    "emp": {
        "name": "EMP Strike",
        "description": "Disable enemy electronics - they see naked map only",
        "price": 2.00,
        "in_game_only": True
    },
    "spy": {
        "name": "Spy",
        "description": "Reveal enemy positions for 10 seconds (once per game)",
        "price": 5.00,
        "in_game_only": True
    }
}

PACKS = {
    "starter_pack": {
        "name": "Starter Pack",
        "description": "First-time purchase only! Great value for beginners.",
        "price": 5.00,
        "first_time_only": True,
        "contents": {
            "med_kit": 5,
            "artillery": 1,
            "emp": 1
        }
    },
    "pro_pack": {
        "name": "Pro Pack",
        "description": "Ultimate tactical advantage for serious operators",
        "price": 25.00,
        "first_time_only": False,
        "contents": {
            "med_kit": 20,
            "artillery": 3,
            "emp": 2,
            "spy": 1
        }
    }
}

# Bulk discount: 10% off when buying 10+ of same perk
BULK_DISCOUNT_THRESHOLD = 10
BULK_DISCOUNT_PERCENT = 0.10

# ============== MODELS ==============

class PerkPurchaseRequest(BaseModel):
    perk_type: str
    quantity: int = 1
    game_id: Optional[str] = None  # Required for in-game purchases
    payment_method: str = "stripe"  # stripe or paypal
    origin_url: str  # Frontend origin for redirect URLs

class PackPurchaseRequest(BaseModel):
    pack_type: str
    payment_method: str = "stripe"
    origin_url: str

class PaymentStatusRequest(BaseModel):
    session_id: str

class PerkInventory(BaseModel):
    med_kit: int = 0
    artillery: int = 0
    emp: int = 0
    spy: int = 0

# ============== HELPER FUNCTIONS ==============

def calculate_perk_price(perk_type: str, quantity: int) -> float:
    """Calculate price with bulk discount"""
    if perk_type not in PERKS:
        raise ValueError(f"Invalid perk type: {perk_type}")
    
    base_price = PERKS[perk_type]["price"]
    total = base_price * quantity
    
    # Apply 10% discount for 10+ items
    if quantity >= BULK_DISCOUNT_THRESHOLD:
        total = total * (1 - BULK_DISCOUNT_PERCENT)
    
    return round(total, 2)

def get_stripe_checkout(request: Request) -> StripeCheckout:
    """Initialize Stripe checkout with API key"""
    api_key = os.environ.get('STRIPE_API_KEY')
    if not api_key:
        raise HTTPException(status_code=500, detail="Stripe not configured")
    
    host_url = str(request.base_url).rstrip('/')
    webhook_url = f"{host_url}/api/webhook/stripe"
    return StripeCheckout(api_key=api_key, webhook_url=webhook_url)

def get_paypal_client():
    """Initialize PayPal client"""
    client_id = os.environ.get('PAYPAL_CLIENT_ID')
    secret = os.environ.get('PAYPAL_SECRET')
    
    if not client_id or not secret:
        return None  # PayPal not configured
    
    # Use sandbox for testing
    environment = SandboxEnvironment(client_id=client_id, client_secret=secret)
    return environment

# ============== ENDPOINTS ==============

@payment_router.get("/catalog")
async def get_catalog():
    """Get available perks and packs with prices"""
    return {
        "perks": PERKS,
        "packs": PACKS,
        "bulk_discount": {
            "threshold": BULK_DISCOUNT_THRESHOLD,
            "percent": BULK_DISCOUNT_PERCENT * 100
        },
        "payment_methods": ["stripe", "paypal"]
    }

@payment_router.post("/calculate-price")
async def calculate_price(perk_type: str, quantity: int):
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

# ============== STRIPE ENDPOINTS ==============

@payment_router.post("/stripe/perk/checkout")
async def stripe_perk_checkout(
    purchase: PerkPurchaseRequest,
    request: Request,
    db=None  # Will be injected
):
    """Create Stripe checkout for perk purchase"""
    if purchase.perk_type not in PERKS:
        raise HTTPException(status_code=400, detail="Invalid perk type")
    
    perk = PERKS[purchase.perk_type]
    amount = calculate_perk_price(purchase.perk_type, purchase.quantity)
    
    stripe = get_stripe_checkout(request)
    
    # Build URLs from frontend origin
    success_url = f"{purchase.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{purchase.origin_url}/payment/cancel"
    
    metadata = {
        "type": "perk",
        "perk_type": purchase.perk_type,
        "quantity": str(purchase.quantity),
        "game_id": purchase.game_id or "",
        "user_id": ""  # Will be filled from auth
    }
    
    checkout_request = CheckoutSessionRequest(
        amount=amount,
        currency="usd",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata
    )
    
    session: CheckoutSessionResponse = await stripe.create_checkout_session(checkout_request)
    
    return {
        "checkout_url": session.url,
        "session_id": session.session_id,
        "amount": amount,
        "perk": perk["name"],
        "quantity": purchase.quantity
    }

@payment_router.post("/stripe/pack/checkout")
async def stripe_pack_checkout(
    purchase: PackPurchaseRequest,
    request: Request,
    db=None
):
    """Create Stripe checkout for pack purchase"""
    if purchase.pack_type not in PACKS:
        raise HTTPException(status_code=400, detail="Invalid pack type")
    
    pack = PACKS[purchase.pack_type]
    amount = pack["price"]
    
    stripe = get_stripe_checkout(request)
    
    success_url = f"{purchase.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{purchase.origin_url}/payment/cancel"
    
    metadata = {
        "type": "pack",
        "pack_type": purchase.pack_type,
        "user_id": ""
    }
    
    checkout_request = CheckoutSessionRequest(
        amount=amount,
        currency="usd",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata
    )
    
    session: CheckoutSessionResponse = await stripe.create_checkout_session(checkout_request)
    
    return {
        "checkout_url": session.url,
        "session_id": session.session_id,
        "amount": amount,
        "pack": pack["name"],
        "contents": pack["contents"]
    }

@payment_router.get("/stripe/status/{session_id}")
async def stripe_payment_status(session_id: str, request: Request, db=None):
    """Check Stripe payment status and fulfill if paid"""
    stripe = get_stripe_checkout(request)
    
    try:
        status: CheckoutStatusResponse = await stripe.get_checkout_status(session_id)
        
        return {
            "status": status.status,
            "payment_status": status.payment_status,
            "amount": status.amount_total / 100,  # Convert from cents
            "currency": status.currency,
            "metadata": status.metadata
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

# ============== PAYPAL ENDPOINTS ==============

@payment_router.post("/paypal/perk/checkout")
async def paypal_perk_checkout(purchase: PerkPurchaseRequest, request: Request):
    """Create PayPal order for perk purchase"""
    paypal_env = get_paypal_client()
    if not paypal_env:
        raise HTTPException(status_code=400, detail="PayPal not configured. Please use Stripe.")
    
    if purchase.perk_type not in PERKS:
        raise HTTPException(status_code=400, detail="Invalid perk type")
    
    perk = PERKS[purchase.perk_type]
    amount = calculate_perk_price(purchase.perk_type, purchase.quantity)
    
    try:
        order_request = OrdersCreateRequest()
        order_request.prefer('return=representation')
        order_request.request_body({
            "intent": "CAPTURE",
            "purchase_units": [{
                "reference_id": f"perk_{purchase.perk_type}_{purchase.quantity}",
                "description": f"{perk['name']} x{purchase.quantity}",
                "amount": {
                    "currency_code": "USD",
                    "value": f"{amount:.2f}"
                }
            }],
            "application_context": {
                "return_url": f"{purchase.origin_url}/payment/success?paypal=1",
                "cancel_url": f"{purchase.origin_url}/payment/cancel"
            }
        })
        
        client = paypal_env.client()
        response = client.execute(order_request)
        
        # Find approve URL
        approve_url = None
        for link in response.result.links:
            if link.rel == "approve":
                approve_url = link.href
                break
        
        return {
            "order_id": response.result.id,
            "approve_url": approve_url,
            "amount": amount,
            "perk": perk["name"],
            "quantity": purchase.quantity
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PayPal error: {str(e)}")

@payment_router.post("/paypal/pack/checkout")
async def paypal_pack_checkout(purchase: PackPurchaseRequest, request: Request):
    """Create PayPal order for pack purchase"""
    paypal_env = get_paypal_client()
    if not paypal_env:
        raise HTTPException(status_code=400, detail="PayPal not configured. Please use Stripe.")
    
    if purchase.pack_type not in PACKS:
        raise HTTPException(status_code=400, detail="Invalid pack type")
    
    pack = PACKS[purchase.pack_type]
    amount = pack["price"]
    
    try:
        order_request = OrdersCreateRequest()
        order_request.prefer('return=representation')
        order_request.request_body({
            "intent": "CAPTURE",
            "purchase_units": [{
                "reference_id": f"pack_{purchase.pack_type}",
                "description": pack["name"],
                "amount": {
                    "currency_code": "USD",
                    "value": f"{amount:.2f}"
                }
            }],
            "application_context": {
                "return_url": f"{purchase.origin_url}/payment/success?paypal=1",
                "cancel_url": f"{purchase.origin_url}/payment/cancel"
            }
        })
        
        client = paypal_env.client()
        response = client.execute(order_request)
        
        approve_url = None
        for link in response.result.links:
            if link.rel == "approve":
                approve_url = link.href
                break
        
        return {
            "order_id": response.result.id,
            "approve_url": approve_url,
            "amount": amount,
            "pack": pack["name"],
            "contents": pack["contents"]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PayPal error: {str(e)}")

@payment_router.post("/paypal/capture/{order_id}")
async def paypal_capture_payment(order_id: str, request: Request):
    """Capture PayPal payment after approval"""
    paypal_env = get_paypal_client()
    if not paypal_env:
        raise HTTPException(status_code=400, detail="PayPal not configured")
    
    try:
        capture_request = OrdersCaptureRequest(order_id)
        client = paypal_env.client()
        response = client.execute(capture_request)
        
        return {
            "status": response.result.status,
            "order_id": response.result.id,
            "payer": {
                "email": response.result.payer.email_address if hasattr(response.result, 'payer') else None
            }
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PayPal capture error: {str(e)}")

# ============== INVENTORY MANAGEMENT ==============

@payment_router.get("/inventory/{user_id}")
async def get_inventory(user_id: str, db=None):
    """Get user's perk inventory"""
    # This will be implemented with actual DB
    return {
        "user_id": user_id,
        "inventory": {
            "med_kit": 0,
            "artillery": 0,
            "emp": 0,
            "spy": 0
        },
        "purchases": []
    }
