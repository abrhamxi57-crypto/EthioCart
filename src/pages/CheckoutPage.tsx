import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, Lock, Truck, CheckCircle2 } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { api, formatMoney } from '../lib/api';

const SHIPPING_OPTIONS = [
  {
    id: 'STANDARD_GROUND',
    label: 'Addis Ababa & Regional Courier',
    eta: '3–5 business days',
    costCents: 0,
  },
  {
    id: 'EXPRESS_AIR',
    label: 'Ethiopian Express Air Cargo',
    eta: '1–2 business days',
    costCents: 45000,
  },
  {
    id: 'WHITE_GLOVE',
    label: 'Artisan White-Glove Delivery',
    eta: 'Scheduled appointment',
    costCents: 95000,
  },
] as const;

export function CheckoutPage() {
  const { cart, refreshCart } = useCart();
  const { profile, authError, signInWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<'details' | 'payment'>('details');
  const [shippingMethod, setShippingMethod] = useState<'STANDARD_GROUND' | 'EXPRESS_AIR' | 'WHITE_GLOVE'>('STANDARD_GROUND');
  const [address, setAddress] = useState({
    recipientName: profile?.fullName || '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'Ethiopia',
    phone: profile?.phone || '',
  });
  const [notes, setNotes] = useState('');

  // Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountCents: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  // Checkout & payment intent state
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [pendingSession, setPendingSession] = useState<{
    orderId: number;
    orderNumber: string;
    totalCents: number;
    provider: string;
    providerPaymentId: string;
  } | null>(null);

  const selectedShip = SHIPPING_OPTIONS.find((s) => s.id === shippingMethod)!;
  const discountCents = appliedCoupon?.discountCents || 0;
  const taxable = Math.max(0, cart.subtotalCents - discountCents);
  const taxCents = Math.round(taxable * 0.15);
  const totalCents = taxable + selectedShip.costCents + taxCents;

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setCouponError(null);
    try {
      const { data } = await api.post('/coupons/validate', { code: couponInput.trim() });
      setAppliedCoupon({ code: data.code, discountCents: data.discountCents });
    } catch (err: unknown) {
      setAppliedCoupon(null);
      setCouponError(
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
          'Coupon could not be applied.'
      );
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    setSubmitting(true);
    try {
      const { data } = await api.post('/checkout', {
        shippingMethod,
        couponCode: appliedCoupon?.code || null,
        notes,
        shippingAddress: address,
      });
      setPendingSession({
        orderId: data.order.id,
        orderNumber: data.order.orderNumber,
        totalCents: data.order.totalCents,
        provider: data.payment.provider,
        providerPaymentId: data.payment.providerPaymentId,
      });
      setStep('payment');
      await refreshCart();
    } catch (err: unknown) {
      setCheckoutError(
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
          'Could not create order.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAuthorizePayment = async (outcome: 'PAID' | 'FAIL') => {
    if (!pendingSession) return;
    setSubmitting(true);
    setCheckoutError(null);
    try {
      const { data } = await api.post('/payments/authorize', {
        providerPaymentId: pendingSession.providerPaymentId,
        outcome,
      });
      if (data.order?.status === 'PAID') {
        navigate(`/order-success?orderId=${pendingSession.orderId}&orderNumber=${encodeURIComponent(pendingSession.orderNumber)}`);
      } else {
        setCheckoutError(
          'Payment declined by gateway verification. Reserved stock was released back to inventory.'
        );
      }
    } catch (err: unknown) {
      setCheckoutError(
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
          'Payment verification failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!profile) {
    return (
      <div className="max-w-lg mx-auto px-6 py-20 text-center">
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-8">
          <Lock className="w-8 h-8 text-[#1F4E46] mx-auto mb-3" />
          <h1 className="text-2xl font-bold text-[#141514]">Sign in to complete checkout</h1>
          <p className="text-sm text-[#5A5D5A] mt-2 leading-relaxed">
            Orders, saved shipping addresses, and verified payment receipts are linked securely to your customer account. Your shopping bag will automatically merge when you sign in.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="mt-6 w-full px-5 py-3 rounded-lg bg-[#141514] text-white text-sm font-medium hover:bg-[#1F4E46] cursor-pointer"
          >
            Continue with Google Sign-In
          </button>
          {authError && (
            <p className="mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-left">
              {authError}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (step === 'details' && cart.items.length === 0) {
    return (
      <div className="max-w-lg mx-auto px-6 py-20 text-center">
        <h1 className="text-2xl font-bold text-[#141514]">Your bag is empty</h1>
        <Link
          to="/products"
          className="inline-block mt-4 px-5 py-2.5 rounded-lg bg-[#141514] text-white text-sm font-medium"
        >
          Browse Catalog
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-10">
      <div className="pb-6 border-b border-[#E4E4E0]">
        <p className="text-xs text-[#5A5D5A]">
          Step {step === 'details' ? '1 of 2 · Shipping & Authoritative Totals' : '2 of 2 · Verified Payment Settlement'}
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-[#141514] mt-1">Checkout</h1>
      </div>

      {step === 'details' ? (
        <form onSubmit={handleCreateOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8">
          <div className="lg:col-span-7 space-y-8">
            {/* Shipping Address */}
            <section className="bg-white rounded-xl border border-[#E4E4E0] p-6">
              <h2 className="text-base font-semibold text-[#141514] mb-4">Shipping Address</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#5A5D5A] mb-1">
                    Full Recipient Name
                  </label>
                  <input
                    required
                    value={address.recipientName}
                    onChange={(e) => setAddress({ ...address, recipientName: e.target.value })}
                    placeholder="Alex Mercer"
                    className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#5A5D5A] mb-1">
                    Street Address
                  </label>
                  <input
                    required
                    value={address.line1}
                    onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                    placeholder="Bole Road, Woreda 03"
                    className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#5A5D5A] mb-1">
                    Sub-city / Kebele (Optional)
                  </label>
                  <input
                    value={address.line2}
                    onChange={(e) => setAddress({ ...address, line2: e.target.value })}
                    placeholder="Bole Sub-city"
                    className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5D5A] mb-1">City</label>
                  <input
                    required
                    value={address.city}
                    onChange={(e) => setAddress({ ...address, city: e.target.value })}
                    placeholder="Addis Ababa"
                    className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5D5A] mb-1">
                    Postal Code
                  </label>
                  <input
                    required
                    value={address.postalCode}
                    onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                    placeholder="1000"
                    className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5D5A] mb-1">Country</label>
                  <input
                    required
                    value={address.country}
                    onChange={(e) => setAddress({ ...address, country: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5A5D5A] mb-1">Phone</label>
                  <input
                    value={address.phone}
                    onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                    placeholder="+251 91 123 4567"
                    className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                  />
                </div>
              </div>
            </section>

            {/* Shipping Method */}
            <section className="bg-white rounded-xl border border-[#E4E4E0] p-6">
              <h2 className="text-base font-semibold text-[#141514] mb-4 flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#1F4E46]" />
                <span>Shipping Method</span>
              </h2>
              <div className="space-y-3">
                {SHIPPING_OPTIONS.map((opt) => (
                  <label
                    key={opt.id}
                    className={`flex items-center justify-between p-4 rounded-lg border cursor-pointer ${
                      shippingMethod === opt.id
                        ? 'border-[#1F4E46] bg-[#F4F8F7]'
                        : 'border-[#E4E4E0]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="shippingMethod"
                        checked={shippingMethod === opt.id}
                        onChange={() => setShippingMethod(opt.id)}
                        className="accent-[#1F4E46]"
                      />
                      <div>
                        <p className="text-sm font-medium text-[#141514]">{opt.label}</p>
                        <p className="text-xs text-[#5A5D5A]">{opt.eta}</p>
                      </div>
                    </div>
                    <span className="text-sm font-mono tabular-nums font-semibold text-[#141514]">
                      {opt.costCents === 0 ? 'Free' : formatMoney(opt.costCents)}
                    </span>
                  </label>
                ))}
              </div>

              <div className="mt-4">
                <label className="block text-xs font-medium text-[#5A5D5A] mb-1">
                  Delivery Notes (Optional)
                </label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Loading dock access or call before arrival"
                  className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                />
              </div>
            </section>
          </div>

          {/* Right Order Review & Coupon */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#E4E4E0] p-6 space-y-5 lg:sticky lg:top-24">
            <h2 className="text-base font-semibold text-[#141514]">Order Review</h2>
            <div className="divide-y divide-[#EFEFEA] text-sm">
              {cart.items.map((item) => (
                <div key={item.id} className="py-3 flex justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[#141514] truncate">{item.productName}</p>
                    <p className="text-xs text-[#5A5D5A]">
                      {item.colorName} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatMoney(item.subtotalCents)}
                  </span>
                </div>
              ))}
            </div>

            {/* Coupon Code */}
            <div className="pt-2 border-t border-[#EFEFEA]">
              <label className="block text-xs font-medium text-[#5A5D5A] mb-1.5">
                Promo Code (Try FORM10 or STUDIO50)
              </label>
              <div className="flex gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Enter code"
                  className="flex-1 px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg uppercase font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleApplyCoupon()}
                  className="px-4 py-2 rounded-lg border border-[#141514] text-xs font-medium text-[#141514] hover:bg-[#141514] hover:text-white cursor-pointer"
                >
                  Apply
                </button>
              </div>
              {appliedCoupon && (
                <p className="text-xs text-[#1F4E46] mt-1.5 font-medium">
                  Coupon {appliedCoupon.code} applied (−{formatMoney(appliedCoupon.discountCents)})
                </p>
              )}
              {couponError && <p className="text-xs text-red-700 mt-1.5">{couponError}</p>}
            </div>

            <dl className="space-y-2 text-sm border-t border-[#EFEFEA] pt-4">
              <div className="flex justify-between">
                <dt className="text-[#5A5D5A]">Subtotal</dt>
                <dd className="font-mono tabular-nums">{formatMoney(cart.subtotalCents)}</dd>
              </div>
              {discountCents > 0 && (
                <div className="flex justify-between text-[#1F4E46]">
                  <dt>Discount ({appliedCoupon?.code})</dt>
                  <dd className="font-mono tabular-nums">−{formatMoney(discountCents)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-[#5A5D5A]">Shipping</dt>
                <dd className="font-mono tabular-nums">
                  {selectedShip.costCents === 0 ? 'Free' : formatMoney(selectedShip.costCents)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5A5D5A]">VAT (15%)</dt>
                <dd className="font-mono tabular-nums">{formatMoney(taxCents)}</dd>
              </div>
              <div className="flex justify-between pt-3 border-t border-[#E4E4E0] text-base font-bold text-[#141514]">
                <dt>Authoritative Total (ETB)</dt>
                <dd className="font-mono tabular-nums">{formatMoney(totalCents)}</dd>
              </div>
            </dl>

            {checkoutError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {checkoutError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full px-5 py-3 rounded-lg bg-[#1F4E46] text-white text-sm font-medium hover:bg-[#173B35] disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Reserving Inventory…' : 'Reserve Stock & Continue to Payment'}
            </button>
          </div>
        </form>
      ) : (
        /* Step 2: Payment Verification Panel */
        <div className="max-w-xl mx-auto mt-10 bg-white rounded-xl border border-[#E4E4E0] p-8 space-y-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-6 h-6 text-[#1F4E46] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-lg font-bold text-[#141514]">
                Verify Payment for Order {pendingSession?.orderNumber}
              </h2>
              <p className="text-sm text-[#5A5D5A] mt-1">
                Inventory has been atomically reserved. Complete Ethiopian Birr (ETB) payment authorization below to settle your order via signed webhook verification.
              </p>
            </div>
          </div>

          <div className="bg-[#F7F7F5] rounded-lg border border-[#E4E4E0] p-4 text-xs font-mono space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[#5A5D5A]">Payment Intent</span>
              <span className="text-[#141514]">{pendingSession?.providerPaymentId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5A5D5A]">Gateway Provider</span>
              <span className="text-[#141514]">{pendingSession?.provider}</span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#E4E4E0] text-sm font-bold">
              <span>Amount Due (ETB)</span>
              <span className="tabular-nums">{formatMoney(pendingSession?.totalCents || 0)}</span>
            </div>
          </div>

          {checkoutError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {checkoutError}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleAuthorizePayment('PAID')}
              className="flex-1 px-5 py-3 rounded-lg bg-[#1F4E46] text-white text-sm font-medium hover:bg-[#173B35] inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Verifying Webhook…' : 'Authorize & Settle Payment'}</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleAuthorizePayment('FAIL')}
              className="px-4 py-3 rounded-lg border border-[#E4E4E0] text-xs font-medium text-[#5A5D5A] hover:text-red-700 hover:border-red-300 cursor-pointer"
            >
              Simulate Decline
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
