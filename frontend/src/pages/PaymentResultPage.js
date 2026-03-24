import React, { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { paymentAPI } from '../lib/api';
import { CheckCircle, XCircle, ArrowRight, ShoppingCart } from '@phosphor-icons/react';

export default function PaymentResultPage() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('loading');
  const [paymentData, setPaymentData] = useState(null);
  
  const sessionId = searchParams.get('session_id');
  const isCancel = window.location.pathname.includes('cancel');

  useEffect(() => {
    if (isCancel) {
      setStatus('cancelled');
      return;
    }
    
    if (sessionId) {
      verifyPayment();
    }
  }, [sessionId, isCancel]);

  const verifyPayment = async () => {
    try {
      const res = await paymentAPI.stripeStatus(sessionId);
      setPaymentData(res.data);
      setStatus(res.data.payment_status === 'paid' ? 'success' : 'pending');
    } catch (err) {
      console.error('Payment verification failed:', err);
      setStatus('error');
    }
  };

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-text-secondary font-heading">VERIFYING PAYMENT...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="tactical-panel p-8 max-w-md w-full text-center">
        {status === 'success' && (
          <>
            <div className="w-20 h-20 mx-auto mb-6 bg-primary/20 border border-primary rounded-full flex items-center justify-center">
              <CheckCircle size={48} className="text-primary" />
            </div>
            <h1 className="font-heading text-2xl text-primary mb-2">PURCHASE COMPLETE</h1>
            <p className="text-text-secondary mb-6">
              Your tactical equipment has been added to your inventory.
            </p>
            
            {paymentData && (
              <div className="bg-background p-4 mb-6 text-left">
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-text-secondary">Amount Paid:</span>
                  <span className="font-mono text-primary">${paymentData.amount?.toFixed(2)}</span>
                </div>
                {paymentData.metadata?.perk_type && (
                  <div className="flex justify-between text-sm">
                    <span className="text-text-secondary">Item:</span>
                    <span className="capitalize">{paymentData.metadata.perk_type.replace('_', ' ')} x{paymentData.metadata.quantity}</span>
                  </div>
                )}
                {paymentData.metadata?.pack_type && (
                  <div className="flex justify-between text-sm">
                    <span className="text-text-secondary">Item:</span>
                    <span className="capitalize">{paymentData.metadata.pack_type.replace('_', ' ')}</span>
                  </div>
                )}
              </div>
            )}
            
            <div className="flex gap-3">
              <Link to="/shop" className="glow-btn flex-1 py-3 flex items-center justify-center gap-2">
                <ShoppingCart size={18} />
                CONTINUE SHOPPING
              </Link>
              <Link to="/dashboard" className="glow-btn glow-btn-ally flex-1 py-3 flex items-center justify-center gap-2">
                DASHBOARD
                <ArrowRight size={18} />
              </Link>
            </div>
          </>
        )}

        {status === 'cancelled' && (
          <>
            <div className="w-20 h-20 mx-auto mb-6 bg-neutral/20 border border-neutral rounded-full flex items-center justify-center">
              <XCircle size={48} className="text-neutral" />
            </div>
            <h1 className="font-heading text-2xl text-neutral mb-2">PAYMENT CANCELLED</h1>
            <p className="text-text-secondary mb-6">
              Your payment was cancelled. No charges were made.
            </p>
            <div className="flex gap-3">
              <Link to="/shop" className="glow-btn flex-1 py-3 flex items-center justify-center gap-2">
                <ShoppingCart size={18} />
                BACK TO SHOP
              </Link>
              <Link to="/dashboard" className="glow-btn glow-btn-ally flex-1 py-3 flex items-center justify-center gap-2">
                DASHBOARD
              </Link>
            </div>
          </>
        )}

        {status === 'error' && (
          <>
            <div className="w-20 h-20 mx-auto mb-6 bg-enemy/20 border border-enemy rounded-full flex items-center justify-center">
              <XCircle size={48} className="text-enemy" />
            </div>
            <h1 className="font-heading text-2xl text-enemy mb-2">VERIFICATION FAILED</h1>
            <p className="text-text-secondary mb-6">
              Unable to verify your payment. Please contact support if you were charged.
            </p>
            <Link to="/shop" className="glow-btn w-full py-3">
              RETURN TO SHOP
            </Link>
          </>
        )}

        {status === 'pending' && (
          <>
            <div className="w-20 h-20 mx-auto mb-6 bg-neutral/20 border border-neutral rounded-full flex items-center justify-center animate-pulse">
              <CheckCircle size={48} className="text-neutral" />
            </div>
            <h1 className="font-heading text-2xl text-neutral mb-2">PAYMENT PENDING</h1>
            <p className="text-text-secondary mb-6">
              Your payment is being processed. Items will be added shortly.
            </p>
            <Link to="/dashboard" className="glow-btn w-full py-3">
              GO TO DASHBOARD
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
