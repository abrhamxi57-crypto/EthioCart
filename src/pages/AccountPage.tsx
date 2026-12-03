import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Package, Heart, MapPin, User, LogOut, Trash2, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, formatMoney } from '../lib/api';

type AccountTab = 'orders' | 'wishlist' | 'addresses' | 'profile';

export function AccountPage({ defaultTab }: { defaultTab?: AccountTab }) {
  const { profile, loading, authError, isAdmin, signInWithGoogle, logout, refreshProfile } = useAuth();
  const location = useLocation();
  const { id: orderIdParam } = useParams<{ id?: string }>();
  const queryClient = useQueryClient();

  const initialTab: AccountTab =
    defaultTab ||
    (location.pathname.startsWith('/wishlist')
      ? 'wishlist'
      : location.pathname.startsWith('/orders')
        ? 'orders'
        : 'orders');

  const [activeTab, setActiveTab] = useState<AccountTab>(initialTab);
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(
    orderIdParam ? Number(orderIdParam) : null
  );

  // Profile form
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [profileSaved, setProfileSaved] = useState(false);

  // New Address form
  const [addrForm, setAddrForm] = useState({
    label: 'Studio',
    recipientName: '',
    line1: '',
    city: '',
    postalCode: '',
    country: 'Ethiopia',
  });

  const { data: meData } = useQuery({
    queryKey: ['account-me', profile?.id],
    queryFn: async () => (await api.get('/me')).data,
    enabled: Boolean(profile),
  });

  const { data: ordersData } = useQuery({
    queryKey: ['account-orders', profile?.id],
    queryFn: async () => (await api.get('/orders')).data,
    enabled: Boolean(profile),
  });

  const { data: orderDetailData } = useQuery({
    queryKey: ['account-order-detail', selectedOrderId],
    queryFn: async () => (await api.get(`/orders/${selectedOrderId}`)).data,
    enabled: Boolean(profile && selectedOrderId),
  });

  const { data: wishlistData } = useQuery({
    queryKey: ['account-wishlist', profile?.id],
    queryFn: async () => (await api.get('/wishlist')).data,
    enabled: Boolean(profile),
  });

  const saveProfileMutation = useMutation({
    mutationFn: async () => (await api.patch('/me', { fullName, phone })).data,
    onSuccess: async () => {
      setProfileSaved(true);
      await refreshProfile();
    },
  });

  const addAddressMutation = useMutation({
    mutationFn: async () => (await api.post('/addresses', addrForm)).data,
    onSuccess: () => {
      setAddrForm({
        label: 'Studio',
        recipientName: '',
        line1: '',
        city: '',
        postalCode: '',
        country: 'Ethiopia',
      });
      void queryClient.invalidateQueries({ queryKey: ['account-me'] });
    },
  });

  const deleteAddressMutation = useMutation({
    mutationFn: async (id: number) => (await api.delete(`/addresses/${id}`)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['account-me'] });
    },
  });

  const toggleWishlistMutation = useMutation({
    mutationFn: async (productId: number) => (await api.post('/wishlist/toggle', { productId })).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['account-wishlist'] });
    },
  });

  if (loading) {
    return (
      <div className="max-w-[1160px] mx-auto px-6 py-16">
        <div className="h-64 bg-[#EFEFEA] rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-md mx-auto px-6 py-20">
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-8 text-center">
          <h1 className="text-2xl font-bold text-[#141514]">Customer Account</h1>
          <p className="text-sm text-[#5A5D5A] mt-2 leading-relaxed">
            Sign in with Google to access your orders, shipment tracking, saved addresses, and wishlist.
          </p>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="mt-6 w-full px-5 py-3 rounded-lg bg-[#141514] text-white text-sm font-medium hover:bg-[#1F4E46] cursor-pointer"
          >
            Sign In with Google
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

  const ordersList = ordersData?.orders || [];
  const wishlistItems = wishlistData?.items || [];
  const savedAddresses = meData?.addresses || [];

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10">
      <div className="pb-6 border-b border-[#E4E4E0] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#5A5D5A]">
            {profile.email} · {profile.role}
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-[#141514] mt-1">
            {profile.fullName || 'My Account'}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {isAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1F4E46] text-white text-xs font-medium hover:bg-[#173B35]"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Admin Console</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#E4E4E0] bg-white text-xs font-medium text-[#141514] hover:bg-[#F5F5F2] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center gap-1 p-1 bg-[#EFEFEA] rounded-lg w-fit mt-6">
        {(
          [
            { id: 'orders', label: `Orders (${ordersList.length})`, icon: Package },
            { id: 'wishlist', label: `Wishlist (${wishlistItems.length})`, icon: Heart },
            { id: 'addresses', label: `Addresses (${savedAddresses.length})`, icon: MapPin },
            { id: 'profile', label: 'Profile', icon: User },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-[#141514] shadow-xs'
                  : 'text-[#5A5D5A] hover:text-[#141514]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="mt-8">
        {activeTab === 'orders' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              {ordersList.length === 0 ? (
                <div className="bg-white rounded-xl border border-[#E4E4E0] p-10 text-center">
                  <p className="text-sm font-medium text-[#141514]">No orders yet</p>
                  <Link
                    to="/products"
                    className="inline-block mt-4 px-4 py-2 rounded-lg bg-[#141514] text-white text-xs font-medium"
                  >
                    Explore 3D Catalog
                  </Link>
                </div>
              ) : (
                ordersList.map(
                  (order: {
                    id: number;
                    orderNumber: string;
                    status: string;
                    totalCents: number;
                    createdAt: string;
                    items: { id: number; productName: string; quantity: number }[];
                    shipment?: { trackingNumber: string; carrier: string; status: string } | null;
                  }) => (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => setSelectedOrderId(order.id)}
                      className={`w-full text-left bg-white rounded-xl border p-5 transition-colors cursor-pointer ${
                        selectedOrderId === order.id
                          ? 'border-[#1F4E46] bg-[#F7FAF9]'
                          : 'border-[#E4E4E0] hover:border-[#141514]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-bold font-mono text-[#141514]">
                            {order.orderNumber}
                          </p>
                          <p className="text-xs text-[#5A5D5A] mt-0.5">
                            {new Date(order.createdAt).toLocaleDateString()} · {order.items.length}{' '}
                            line item(s)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold font-mono tabular-nums text-[#141514]">
                            {formatMoney(order.totalCents)}
                          </p>
                          <p className="text-xs font-mono text-[#1F4E46] mt-0.5">{order.status}</p>
                        </div>
                      </div>
                      {order.shipment && (
                        <p className="text-xs text-[#5A5D5A] mt-3 pt-2.5 border-t border-[#EFEFEA] font-mono">
                          {order.shipment.carrier} · {order.shipment.trackingNumber} ·{' '}
                          {order.shipment.status}
                        </p>
                      )}
                    </button>
                  )
                )
              )}
            </div>

            <div className="lg:col-span-5">
              {orderDetailData?.order ? (
                <div className="bg-white rounded-xl border border-[#E4E4E0] p-6 space-y-5">
                  <div>
                    <p className="text-xs font-mono text-[#1F4E46]">
                      {orderDetailData.order.status}
                    </p>
                    <h2 className="text-lg font-bold font-mono text-[#141514] mt-0.5">
                      {orderDetailData.order.orderNumber}
                    </h2>
                  </div>

                  <div className="divide-y divide-[#EFEFEA] text-xs">
                    {orderDetailData.order.items.map(
                      (i: {
                        id: number;
                        productName: string;
                        variantName: string;
                        quantity: number;
                        subtotalCents: number;
                      }) => (
                        <div key={i.id} className="py-2.5 flex justify-between gap-3">
                          <div>
                            <p className="font-medium text-[#141514]">{i.productName}</p>
                            <p className="text-[#5A5D5A]">
                              {i.variantName} × {i.quantity}
                            </p>
                          </div>
                          <span className="font-mono tabular-nums">
                            {formatMoney(i.subtotalCents)}
                          </span>
                        </div>
                      )
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#E4E4E0]">
                    <h3 className="text-xs font-semibold text-[#141514] mb-2">Status Timeline</h3>
                    <ul className="space-y-2 text-xs text-[#5A5D5A]">
                      {orderDetailData.order.statusHistory?.map(
                        (h: { id: number; toStatus: string; note: string; createdAt: string }) => (
                          <li key={h.id} className="flex justify-between gap-3">
                            <span>
                              <strong className="font-mono text-[#141514]">{h.toStatus}</strong> —{' '}
                              {h.note}
                            </span>
                            <span className="font-mono shrink-0">
                              {new Date(h.createdAt).toLocaleDateString()}
                            </span>
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-[#E4E4E0] p-8 text-center text-xs text-[#5A5D5A]">
                  Select an order on the left to view full shipment history and configuration receipts.
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'wishlist' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {wishlistItems.length === 0 ? (
              <p className="text-sm text-[#5A5D5A]">No products saved in your wishlist yet.</p>
            ) : (
              wishlistItems.map(
                (item: {
                  id: number;
                  productId: number;
                  productName: string;
                  slug: string;
                  brand: string;
                  basePriceCents: number;
                  imageUrl: string;
                }) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-xl border border-[#E4E4E0] overflow-hidden"
                  >
                    <Link to={`/products/${item.slug}`} className="block aspect-[4/3] bg-[#EFEFEA]">
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.productName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                    </Link>
                    <div className="p-4 flex items-center justify-between gap-2">
                      <div>
                        <Link
                          to={`/products/${item.slug}`}
                          className="text-sm font-semibold text-[#141514] hover:text-[#1F4E46]"
                        >
                          {item.productName}
                        </Link>
                        <p className="text-xs font-mono tabular-nums text-[#5A5D5A] mt-0.5">
                          {formatMoney(item.basePriceCents)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleWishlistMutation.mutate(item.productId)}
                        className="text-[#5A5D5A] hover:text-red-700 p-1.5"
                        aria-label="Remove from wishlist"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )
              )
            )}
          </div>
        )}

        {activeTab === 'addresses' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              {savedAddresses.length === 0 ? (
                <p className="text-sm text-[#5A5D5A]">No saved shipping addresses yet.</p>
              ) : (
                savedAddresses.map(
                  (addr: {
                    id: number;
                    label: string;
                    recipientName: string;
                    line1: string;
                    city: string;
                    postalCode: string;
                    country: string;
                  }) => (
                    <div
                      key={addr.id}
                      className="bg-white rounded-xl border border-[#E4E4E0] p-5 flex items-start justify-between gap-4"
                    >
                      <div className="text-sm">
                        <p className="font-semibold text-[#141514]">
                          {addr.label} · {addr.recipientName}
                        </p>
                        <p className="text-[#5A5D5A] mt-1">
                          {addr.line1}, {addr.postalCode} {addr.city}, {addr.country}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteAddressMutation.mutate(addr.id)}
                        className="text-[#5A5D5A] hover:text-red-700 p-1"
                        aria-label="Delete address"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )
                )
              )}
            </div>

            <form
              className="lg:col-span-5 bg-white rounded-xl border border-[#E4E4E0] p-6 space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                addAddressMutation.mutate();
              }}
            >
              <h2 className="text-base font-semibold text-[#141514]">Add Address</h2>
              <input
                required
                placeholder="Label (Home, Studio)"
                value={addrForm.label}
                onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
              />
              <input
                required
                placeholder="Recipient Name"
                value={addrForm.recipientName}
                onChange={(e) => setAddrForm({ ...addrForm, recipientName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
              />
              <input
                required
                placeholder="Street Address"
                value={addrForm.line1}
                onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="City"
                  value={addrForm.city}
                  onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                />
                <input
                  required
                  placeholder="Postal Code"
                  value={addrForm.postalCode}
                  onChange={(e) => setAddrForm({ ...addrForm, postalCode: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
                />
              </div>
              <input
                required
                placeholder="Country"
                value={addrForm.country}
                onChange={(e) => setAddrForm({ ...addrForm, country: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
              />
              <button
                type="submit"
                disabled={addAddressMutation.isPending}
                className="w-full px-4 py-2.5 rounded-lg bg-[#141514] text-white text-sm font-medium hover:bg-[#1F4E46]"
              >
                Save Address
              </button>
            </form>
          </div>
        )}

        {activeTab === 'profile' && (
          <form
            className="max-w-md bg-white rounded-xl border border-[#E4E4E0] p-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveProfileMutation.mutate();
            }}
          >
            <h2 className="text-base font-semibold text-[#141514]">Profile Details</h2>
            <div>
              <label className="block text-xs font-medium text-[#5A5D5A] mb-1">Full Name</label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#5A5D5A] mb-1">Phone</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#E4E4E0] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={saveProfileMutation.isPending}
              className="px-5 py-2.5 rounded-lg bg-[#1F4E46] text-white text-sm font-medium"
            >
              Update Profile
            </button>
            {profileSaved && (
              <p className="text-xs text-[#1F4E46] font-medium">Profile changes saved.</p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
