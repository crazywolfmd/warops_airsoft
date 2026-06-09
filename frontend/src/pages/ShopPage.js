import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { paymentAPI } from '../lib/api';
import { 
  CaretLeft,
  ShoppingCart,
  FirstAidKit,
  Target,
  Lightning,
  Eye,
  Package,
  CreditCard,
  Minus,
  Plus,
  CheckCircle,
  Tag,
  Star,
  X,
  PaypalLogo
} from '@phosphor-icons/react';

const PERK_ICONS = {
  med_kit: FirstAidKit,
  artillery: Target,
  emp: Lightning,
  spy: Eye
};

const PERK_COLORS = {
  med_kit: 'text-primary',
  artillery: 'text-enemy',
  emp: 'text-ally',
  spy: 'text-neutral'
};

export default function ShopPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [catalog, setCatalog] = useState(null);
  const [inventory, setInventory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(null);
  const [quantities, setQuantities] = useState({
    med_kit: 1,
    artillery: 1,
    emp: 1,
    spy: 1
  });
  const [activeTab, setActiveTab] = useState('perks');
  const [paymentModal, setPaymentModal] = useState(null); // {type: 'perk'|'pack', item: string, quantity?: number}
  
  // Check for success/cancel from payment
  const paymentSuccess = searchParams.get('session_id');
  const paypalOrderId = searchParams.get('paypal_order_id');
  const paymentCancelled = searchParams.get('cancelled');

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (paymentSuccess) {
      // Verify Stripe payment and refresh inventory
      verifyPayment(paymentSuccess);
    }
    if (paypalOrderId) {
      // Capture PayPal payment
      capturePayPalOrder(paypalOrderId);
    }
  }, [paymentSuccess, paypalOrderId]);

  const capturePayPalOrder = async (orderId) => {
    try {
      const res = await paymentAPI.paypalCaptureOrder(orderId);
      if (res.data.status === 'completed') {
        // Refresh inventory
        const inventoryRes = await paymentAPI.getInventory();
        setInventory(inventoryRes.data);
      }
    } catch (err) {
      console.error('PayPal capture failed:', err);
    }
  };

  const fetchData = async () => {
    try {
      const [catalogRes, inventoryRes] = await Promise.all([
        paymentAPI.getCatalog(),
        paymentAPI.getInventory()
      ]);
      setCatalog(catalogRes.data);
      setInventory(inventoryRes.data);
    } catch (err) {
      console.error('Failed to fetch shop data:', err);
    } finally {
      setLoading(false);
    }
  };

  const verifyPayment = async (sessionId) => {
    try {
      const res = await paymentAPI.stripeStatus(sessionId);
      if (res.data.payment_status === 'paid') {
        // Refresh inventory
        const inventoryRes = await paymentAPI.getInventory();
        setInventory(inventoryRes.data);
      }
    } catch (err) {
      console.error('Payment verification failed:', err);
    }
  };

  const handlePerkPurchase = async (perkType, paymentMethod = 'stripe') => {
    const quantity = quantities[perkType];
    setPurchasing(perkType);
    setPaymentModal(null);
    
    try {
      if (paymentMethod === 'stripe') {
        const res = await paymentAPI.stripePerkCheckout({
          perk_type: perkType,
          quantity,
          origin_url: window.location.origin
        });
        // Redirect to Stripe checkout
        window.location.href = res.data.checkout_url;
      } else if (paymentMethod === 'paypal') {
        const res = await paymentAPI.paypalPerkCreateOrder({
          perk_type: perkType,
          quantity,
          origin_url: window.location.origin
        });
        // Redirect to PayPal approval
        if (res.data.approve_url) {
          // Add return URL params for PayPal
          const returnUrl = `${window.location.origin}/shop?paypal_order_id=${res.data.order_id}`;
          window.location.href = res.data.approve_url;
        }
      }
    } catch (err) {
      alert(err.response?.data?.detail || 'Purchase failed');
      setPurchasing(null);
    }
  };

  const handlePackPurchase = async (packType, paymentMethod = 'stripe') => {
    setPurchasing(packType);
    setPaymentModal(null);
    
    try {
      if (paymentMethod === 'stripe') {
        const res = await paymentAPI.stripePackCheckout({
          pack_type: packType,
          origin_url: window.location.origin
        });
        window.location.href = res.data.checkout_url;
      } else if (paymentMethod === 'paypal') {
        const res = await paymentAPI.paypalPackCreateOrder({
          pack_type: packType,
          origin_url: window.location.origin
        });
        if (res.data.approve_url) {
          window.location.href = res.data.approve_url;
        }
      }
    } catch (err) {
      alert(err.response?.data?.detail || 'Purchase failed');
      setPurchasing(null);
    }
  };

  const openPaymentModal = (type, item, quantity = null) => {
    setPaymentModal({ type, item, quantity });
  };

  const updateQuantity = (perkType, delta) => {
    setQuantities(prev => ({
      ...prev,
      [perkType]: Math.max(1, Math.min(100, prev[perkType] + delta))
    }));
  };

  const calculateTotal = (perkType) => {
    const qty = quantities[perkType];
    const basePrice = catalog?.perks[perkType]?.price || 0;
    const total = basePrice * qty;
    const hasDiscount = qty >= (catalog?.bulk_discount?.threshold || 10);
    const discountedTotal = hasDiscount ? total * 0.9 : total;
    return { total, discountedTotal, hasDiscount };
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-16 h-16 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-panels border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/dashboard" className="flex items-center gap-2 text-text-secondary hover:text-primary">
            <CaretLeft size={20} />
            <span className="text-sm">Dashboard</span>
          </Link>
          
          <div className="flex items-center gap-3">
            <ShoppingCart size={24} className="text-primary" />
            <span className="font-heading text-lg">TACTICAL SHOP</span>
          </div>
          
          <div className="text-right">
            <p className="text-xs text-text-secondary">YOUR CALLSIGN</p>
            <p className="text-sm text-primary font-heading">{user?.callsign}</p>
          </div>
        </div>
      </header>

      {/* Payment Success Banner */}
      {(paymentSuccess || paypalOrderId) && (
        <div className="bg-primary/20 border-b border-primary p-4">
          <div className="max-w-7xl mx-auto flex items-center gap-3">
            <CheckCircle size={24} className="text-primary" />
            <span className="text-primary">Payment successful! Your items have been added to your inventory.</span>
          </div>
        </div>
      )}

      {/* Payment Cancelled Banner */}
      {paymentCancelled && (
        <div className="bg-enemy/20 border-b border-enemy p-4">
          <div className="max-w-7xl mx-auto flex items-center gap-3">
            <X size={24} className="text-enemy" />
            <span className="text-enemy">Payment was cancelled. No charges were made.</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {/* Inventory Banner */}
        <div className="tactical-panel p-4 mb-6">
          <h3 className="font-heading text-sm text-text-secondary mb-3">YOUR INVENTORY</h3>
          <div className="grid grid-cols-4 gap-4">
            {Object.entries(PERK_ICONS).map(([type, Icon]) => (
              <div key={type} className="flex items-center gap-3">
                <Icon size={24} className={PERK_COLORS[type]} />
                <div>
                  <p className="text-2xl font-heading">{inventory?.inventory?.[type] || 0}</p>
                  <p className="text-xs text-text-secondary capitalize">{type.replace('_', ' ')}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-4 mb-6">
          <button
            onClick={() => setActiveTab('perks')}
            className={`px-6 py-3 font-heading text-sm transition-colors ${
              activeTab === 'perks' 
                ? 'bg-primary/20 border border-primary text-primary' 
                : 'bg-panels border border-white/10 text-text-secondary hover:border-primary/50'
            }`}
          >
            INDIVIDUAL PERKS
          </button>
          <button
            onClick={() => setActiveTab('packs')}
            className={`px-6 py-3 font-heading text-sm transition-colors ${
              activeTab === 'packs' 
                ? 'bg-primary/20 border border-primary text-primary' 
                : 'bg-panels border border-white/10 text-text-secondary hover:border-primary/50'
            }`}
          >
            PERK PACKS
          </button>
        </div>

        {/* Discount Info */}
        {activeTab === 'perks' && (
          <div className="flex items-center gap-2 mb-6 p-3 bg-neutral/10 border border-neutral/30">
            <Tag size={20} className="text-neutral" />
            <span className="text-sm text-neutral">
              Buy 10+ of the same perk and get <strong>10% OFF!</strong>
            </span>
          </div>
        )}

        {/* Perks Tab */}
        {activeTab === 'perks' && (
          <div className="grid md:grid-cols-2 gap-6">
            {catalog?.perks && Object.entries(catalog.perks).map(([type, perk]) => {
              const Icon = PERK_ICONS[type];
              const colorClass = PERK_COLORS[type];
              const qty = quantities[type];
              const { total, discountedTotal, hasDiscount } = calculateTotal(type);
              
              return (
                <div key={type} className="tactical-panel p-5">
                  <div className="flex items-start gap-4 mb-4">
                    <div className={`w-14 h-14 bg-panels border border-white/20 flex items-center justify-center`}>
                      <Icon size={32} className={colorClass} />
                    </div>
                    <div className="flex-1">
                      <h3 className="font-heading text-lg">{perk.name}</h3>
                      <p className="text-sm text-text-secondary">{perk.description}</p>
                      <p className={`text-xl font-heading mt-1 ${colorClass}`}>
                        ${perk.price.toFixed(2)}
                        <span className="text-xs text-text-secondary ml-1">each</span>
                      </p>
                    </div>
                  </div>

                  {/* Quantity Selector */}
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-sm text-text-secondary">Quantity:</span>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => updateQuantity(type, -1)}
                        className="w-8 h-8 bg-panels border border-white/20 flex items-center justify-center hover:border-primary transition-colors"
                      >
                        <Minus size={16} />
                      </button>
                      <span className="font-mono text-xl w-12 text-center">{qty}</span>
                      <button
                        onClick={() => updateQuantity(type, 1)}
                        className="w-8 h-8 bg-panels border border-white/20 flex items-center justify-center hover:border-primary transition-colors"
                      >
                        <Plus size={16} />
                      </button>
                      <button
                        onClick={() => setQuantities(prev => ({ ...prev, [type]: 10 }))}
                        className={`px-2 py-1 text-xs border ${qty >= 10 ? 'border-neutral text-neutral' : 'border-white/20 text-text-secondary'}`}
                      >
                        10+
                      </button>
                    </div>
                  </div>

                  {/* Total & Buy */}
                  <div className="flex items-center justify-between">
                    <div>
                      {hasDiscount ? (
                        <div className="flex items-center gap-2">
                          <span className="text-text-disabled line-through">${total.toFixed(2)}</span>
                          <span className="text-xl font-heading text-primary">${discountedTotal.toFixed(2)}</span>
                          <span className="text-xs bg-neutral/20 text-neutral px-2 py-0.5">-10%</span>
                        </div>
                      ) : (
                        <span className="text-xl font-heading">${total.toFixed(2)}</span>
                      )}
                    </div>
                    <button
                      onClick={() => openPaymentModal('perk', type, qty)}
                      disabled={purchasing === type}
                      className="glow-btn px-6 py-2 flex items-center gap-2 disabled:opacity-50"
                      data-testid={`buy-${type}-btn`}
                    >
                      <CreditCard size={18} />
                      {purchasing === type ? 'PROCESSING...' : 'BUY NOW'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Packs Tab */}
        {activeTab === 'packs' && (
          <div className="grid md:grid-cols-2 gap-6">
            {catalog?.packs && Object.entries(catalog.packs).map(([type, pack]) => {
              const isStarterPack = type === 'starter_pack';
              const hasPurchased = inventory?.purchases?.some(p => p.pack_type === type && p.status === 'paid');
              const canPurchase = !isStarterPack || !hasPurchased;
              
              return (
                <div 
                  key={type} 
                  className={`tactical-panel p-5 relative ${isStarterPack ? 'border-neutral' : 'border-primary'}`}
                >
                  {isStarterPack && (
                    <div className="absolute -top-3 left-4 bg-neutral text-background px-3 py-1 text-xs font-heading flex items-center gap-1">
                      <Star size={12} weight="fill" />
                      FIRST TIME ONLY
                    </div>
                  )}
                  
                  <div className="flex items-start justify-between mb-4 mt-2">
                    <div>
                      <h3 className="font-heading text-xl">{pack.name}</h3>
                      <p className="text-sm text-text-secondary">{pack.description}</p>
                    </div>
                    <div className="text-right">
                      <p className={`text-3xl font-heading ${isStarterPack ? 'text-neutral' : 'text-primary'}`}>
                        ${pack.price.toFixed(2)}
                      </p>
                    </div>
                  </div>

                  {/* Pack Contents */}
                  <div className="bg-background p-4 mb-4">
                    <h4 className="text-xs text-text-secondary mb-3 font-heading">INCLUDES:</h4>
                    <div className="grid grid-cols-2 gap-3">
                      {Object.entries(pack.contents).map(([perkType, qty]) => {
                        const Icon = PERK_ICONS[perkType];
                        const colorClass = PERK_COLORS[perkType];
                        return (
                          <div key={perkType} className="flex items-center gap-2">
                            <Icon size={20} className={colorClass} />
                            <span className="text-sm">
                              <strong className={colorClass}>{qty}x</strong> {perkType.replace('_', ' ')}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Value Calculation */}
                  <div className="flex items-center justify-between mb-4 text-sm text-text-secondary">
                    <span>Individual value:</span>
                    <span>
                      ${Object.entries(pack.contents).reduce((sum, [type, qty]) => 
                        sum + (catalog?.perks[type]?.price || 0) * qty, 0
                      ).toFixed(2)}
                    </span>
                  </div>

                  {/* Buy Button */}
                  <button
                    onClick={() => openPaymentModal('pack', type)}
                    disabled={purchasing === type || !canPurchase}
                    className={`w-full py-3 flex items-center justify-center gap-2 font-heading ${
                      canPurchase 
                        ? (isStarterPack ? 'glow-btn bg-neutral/20 border-neutral text-neutral hover:bg-neutral/30' : 'glow-btn')
                        : 'bg-panels border border-white/10 text-text-disabled cursor-not-allowed'
                    }`}
                    data-testid={`buy-${type}-btn`}
                  >
                    <Package size={20} />
                    {!canPurchase ? 'ALREADY PURCHASED' : (purchasing === type ? 'PROCESSING...' : 'PURCHASE PACK')}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Purchase History */}
        {inventory?.purchases?.length > 0 && (
          <div className="mt-8">
            <h2 className="font-heading text-lg mb-4">PURCHASE HISTORY</h2>
            <div className="tactical-panel overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-background">
                  <tr>
                    <th className="text-left p-3 text-text-secondary font-heading text-xs">DATE</th>
                    <th className="text-left p-3 text-text-secondary font-heading text-xs">ITEM</th>
                    <th className="text-left p-3 text-text-secondary font-heading text-xs">QUANTITY</th>
                    <th className="text-right p-3 text-text-secondary font-heading text-xs">AMOUNT</th>
                    <th className="text-right p-3 text-text-secondary font-heading text-xs">STATUS</th>
                  </tr>
                </thead>
                <tbody>
                  {inventory.purchases.slice(0, 10).map((purchase) => (
                    <tr key={purchase.id} className="border-t border-white/10">
                      <td className="p-3 font-mono text-xs">
                        {new Date(purchase.created_at).toLocaleDateString()}
                      </td>
                      <td className="p-3">
                        {purchase.type === 'perk' 
                          ? purchase.perk_type?.replace('_', ' ')
                          : purchase.pack_type?.replace('_', ' ')
                        }
                      </td>
                      <td className="p-3">{purchase.quantity || 1}</td>
                      <td className="p-3 text-right font-mono">${purchase.amount?.toFixed(2)}</td>
                      <td className="p-3 text-right">
                        <span className={`text-xs uppercase ${
                          purchase.status === 'paid' ? 'text-primary' : 'text-neutral'
                        }`}>
                          {purchase.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Payment Method Modal */}
      {paymentModal && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
          <div className="tactical-panel p-6 max-w-md w-full relative">
            <button
              onClick={() => setPaymentModal(null)}
              className="absolute top-4 right-4 text-text-secondary hover:text-white"
            >
              <X size={24} />
            </button>
            
            <h3 className="font-heading text-xl mb-2">SELECT PAYMENT METHOD</h3>
            <p className="text-text-secondary text-sm mb-6">
              Choose how you&apos;d like to pay for your 
              {paymentModal.type === 'perk' 
                ? ` ${paymentModal.quantity || 1}x ${paymentModal.item.replace('_', ' ')}`
                : ` ${paymentModal.item.replace('_', ' ')}`
              }
            </p>

            <div className="space-y-3">
              {/* Stripe Option */}
              {catalog?.payment_methods?.includes('stripe') && (
                <button
                  onClick={() => paymentModal.type === 'perk' 
                    ? handlePerkPurchase(paymentModal.item, 'stripe')
                    : handlePackPurchase(paymentModal.item, 'stripe')
                  }
                  className="w-full p-4 bg-panels border border-white/20 hover:border-primary/50 flex items-center gap-4 transition-colors"
                  data-testid="payment-stripe-btn"
                >
                  <div className="w-12 h-12 bg-[#635BFF]/20 flex items-center justify-center rounded">
                    <CreditCard size={28} className="text-[#635BFF]" />
                  </div>
                  <div className="text-left flex-1">
                    <p className="font-heading text-lg">Credit / Debit Card</p>
                    <p className="text-xs text-text-secondary">Powered by Stripe</p>
                  </div>
                </button>
              )}

              {/* PayPal Option */}
              {catalog?.payment_methods?.includes('paypal') && (
                <button
                  onClick={() => paymentModal.type === 'perk' 
                    ? handlePerkPurchase(paymentModal.item, 'paypal')
                    : handlePackPurchase(paymentModal.item, 'paypal')
                  }
                  className="w-full p-4 bg-panels border border-white/20 hover:border-[#00457C]/50 flex items-center gap-4 transition-colors"
                  data-testid="payment-paypal-btn"
                >
                  <div className="w-12 h-12 bg-[#00457C]/20 flex items-center justify-center rounded">
                    <PaypalLogo size={28} className="text-[#00457C]" />
                  </div>
                  <div className="text-left flex-1">
                    <p className="font-heading text-lg">PayPal</p>
                    <p className="text-xs text-text-secondary">Pay with your PayPal account</p>
                  </div>
                </button>
              )}
            </div>

            <p className="text-xs text-text-disabled text-center mt-4">
              All transactions are secure and encrypted
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
