import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, formatMoney } from '../../lib/api';

const ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'PAID',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
  'REFUNDED',
] as const;

export function AdminInventoryPage() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-inventory'],
    queryFn: async () => (await api.get('/admin/inventory')).data,
  });

  const adjustMutation = useMutation({
    mutationFn: async ({ id, delta }: { id: number; delta: number }) =>
      (await api.post(`/admin/inventory/${id}/adjust`, { delta, reason: delta > 0 ? 'RESTOCK' : 'ADMIN_ADJUST' })).data,
    onSuccess: () => {
      setFeedback('Transactional stock ledger updated.');
      void queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
    },
    onError: (err: unknown) => {
      setFeedback(
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
          'Adjustment failed.'
      );
    },
  });

  if (isLoading) return <div className="h-64 rounded-xl bg-[#EFEFEA] animate-pulse" />;

  const rows = data?.inventory || [];

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-[#E4E4E0]">
        <p className="text-xs text-[#5A5D5A]">
          availableStock = totalStock − reservedStock · Atomic Ledger
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-[#141514] mt-1">
          Inventory Management
        </h1>
      </div>

      {feedback && (
        <div className="bg-[#F4F8F7] border border-[#1F4E46]/30 text-[#1F4E46] rounded-xl px-4 py-3 text-xs font-medium">
          {feedback}
        </div>
      )}

      <div className="bg-white rounded-xl border border-[#E4E4E0] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E4E4E0] bg-[#FAFAF8] text-[#5A5D5A]">
            <tr>
              <th className="py-3 px-4 font-medium">SKU / Variant</th>
              <th className="py-3 px-4 font-medium">Warehouse</th>
              <th className="py-3 px-4 font-medium text-right">Total</th>
              <th className="py-3 px-4 font-medium text-right">Reserved</th>
              <th className="py-3 px-4 font-medium text-right">Available</th>
              <th className="py-3 px-4 font-medium text-right">Quick Adjust</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEFEA]">
            {rows.map(
              (row: {
                id: number;
                sku: string;
                productName: string;
                variantName: string;
                warehouseLocation: string;
                totalStock: number;
                reservedStock: number;
                availableStock: number;
              }) => (
                <tr key={row.id} className="hover:bg-[#FAFAF8]">
                  <td className="py-3 px-4">
                    <p className="font-mono font-semibold text-[#141514]">{row.sku}</p>
                    <p className="text-[#5A5D5A]">
                      {row.productName} · {row.variantName}
                    </p>
                  </td>
                  <td className="py-3 px-4 font-mono text-[#5A5D5A]">{row.warehouseLocation}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{row.totalStock}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {row.reservedStock}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-[#1F4E46]">
                    {row.availableStock}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                    <button
                      type="button"
                      onClick={() => adjustMutation.mutate({ id: row.id, delta: -1 })}
                      className="px-2.5 py-1 rounded border border-[#E4E4E0] hover:bg-[#F5F5F2] font-mono cursor-pointer"
                    >
                      −1
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustMutation.mutate({ id: row.id, delta: 5 })}
                      className="px-2.5 py-1 rounded bg-[#141514] text-white hover:bg-[#1F4E46] font-mono cursor-pointer"
                    >
                      +5 Restock
                    </button>
                  </td>
                </tr>
              )
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: async () => (await api.get('/admin/orders')).data,
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: string }) =>
      (await api.patch(`/admin/orders/${id}/status`, { status })).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });

  if (isLoading) return <div className="h-64 rounded-xl bg-[#EFEFEA] animate-pulse" />;

  const ordersList = data?.orders || [];

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-[#E4E4E0]">
        <p className="text-xs text-[#5A5D5A]">
          Order Lifecycle, Payment Verification & Shipment Synchronization
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-[#141514] mt-1">
          Orders & Shipping
        </h1>
      </div>

      {ordersList.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-10 text-center text-sm text-[#5A5D5A]">
          No customer orders have been placed yet. Complete a storefront checkout to see orders flow here.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-[#E4E4E0] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E4E4E0] bg-[#FAFAF8] text-[#5A5D5A]">
              <tr>
                <th className="py-3 px-4 font-medium">Order</th>
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium">Payment</th>
                <th className="py-3 px-4 font-medium">Shipment</th>
                <th className="py-3 px-4 font-medium text-right">Total</th>
                <th className="py-3 px-4 font-medium text-right">Lifecycle Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEA]">
              {ordersList.map(
                (o: {
                  id: number;
                  orderNumber: string;
                  customerEmail: string;
                  customerName: string;
                  status: string;
                  totalCents: number;
                  payment?: { status: string } | null;
                  shipment?: { trackingNumber: string; status: string } | null;
                }) => (
                  <tr key={o.id} className="hover:bg-[#FAFAF8]">
                    <td className="py-3 px-4 font-mono font-semibold text-[#141514]">
                      {o.orderNumber}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-[#141514] font-medium">{o.customerName}</p>
                      <p className="text-[#5A5D5A]">{o.customerEmail}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#1F4E46]">
                      {o.payment?.status || 'PENDING'}
                    </td>
                    <td className="py-3 px-4 font-mono text-[#5A5D5A]">
                      {o.shipment ? `${o.shipment.trackingNumber} (${o.shipment.status})` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatMoney(o.totalCents)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <select
                        value={o.status}
                        onChange={(e) =>
                          statusMutation.mutate({ id: o.id, status: e.target.value })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[#E4E4E0] bg-white font-mono text-xs"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminOperationsPage() {
  const queryClient = useQueryClient();
  const [couponCode, setCouponCode] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('15');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-operations'],
    queryFn: async () => (await api.get('/admin/operations')).data,
  });

  const createCouponMutation = useMutation({
    mutationFn: async () =>
      (
        await api.post('/admin/coupons', {
          code: couponCode,
          discountType,
          discountValue:
            discountType === 'FIXED'
              ? Math.round(Number(discountValue) * 100)
              : Number(discountValue),
        })
      ).data,
    onSuccess: () => {
      setCouponCode('');
      void queryClient.invalidateQueries({ queryKey: ['admin-operations'] });
    },
  });

  const moderateReviewMutation = useMutation({
    mutationFn: async ({ id, status }: { id: number; status: 'APPROVED' | 'REJECTED' }) =>
      (await api.patch(`/admin/reviews/${id}`, { status })).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-operations'] });
    },
  });

  if (isLoading) return <div className="h-64 rounded-xl bg-[#EFEFEA] animate-pulse" />;

  return (
    <div className="space-y-8">
      <div className="pb-5 border-b border-[#E4E4E0]">
        <p className="text-xs text-[#5A5D5A]">
          Coupons, Reviews Moderation, Customers & Immutable Audit Trail
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-[#141514] mt-1">
          Operations & Audit Logs
        </h1>
      </div>

      {/* Coupons */}
      <section className="bg-white rounded-xl border border-[#E4E4E0] p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#141514]">Coupons</h2>
        <form
          className="flex flex-wrap items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            createCouponMutation.mutate();
          }}
        >
          <input
            required
            placeholder="CODE (e.g. AUTUMN15)"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            className="px-3 py-2 text-xs font-mono border border-[#E4E4E0] rounded-lg"
          />
          <select
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as 'PERCENTAGE' | 'FIXED')}
            className="px-3 py-2 text-xs border border-[#E4E4E0] rounded-lg bg-white"
          >
            <option value="PERCENTAGE">Percentage (%)</option>
            <option value="FIXED">Fixed Amount ($)</option>
          </select>
          <input
            required
            type="number"
            min={1}
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            className="w-24 px-3 py-2 text-xs font-mono border border-[#E4E4E0] rounded-lg"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#141514] text-white text-xs font-medium hover:bg-[#1F4E46] cursor-pointer"
          >
            Create Coupon
          </button>
        </form>

        <div className="divide-y divide-[#EFEFEA] text-xs">
          {(data?.coupons || []).map(
            (c: {
              id: number;
              code: string;
              discountType: string;
              discountValue: number;
              usedCount: number;
              maxUses: number;
            }) => (
              <div key={c.id} className="py-2.5 flex justify-between font-mono">
                <span className="font-semibold text-[#141514]">{c.code}</span>
                <span className="text-[#5A5D5A]">
                  {c.discountType === 'PERCENTAGE'
                    ? `${c.discountValue}% off`
                    : `${formatMoney(c.discountValue)} off`}{' '}
                  · {c.usedCount}/{c.maxUses} used
                </span>
              </div>
            )
          )}
        </div>
      </section>

      {/* Reviews Moderation */}
      <section className="bg-white rounded-xl border border-[#E4E4E0] p-6 space-y-3">
        <h2 className="text-sm font-semibold text-[#141514]">Customer Reviews Moderation</h2>
        <div className="divide-y divide-[#EFEFEA] text-xs">
          {(data?.reviews || []).map(
            (r: {
              id: number;
              productName: string;
              authorEmail: string;
              rating: number;
              title: string;
              status: string;
            }) => (
              <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#141514]">
                    {r.productName} · {r.rating}/5 — {r.title}
                  </p>
                  <p className="text-[#5A5D5A]">
                    {r.authorEmail} · Status: <span className="font-mono">{r.status}</span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => moderateReviewMutation.mutate({ id: r.id, status: 'APPROVED' })}
                    className="px-2.5 py-1 rounded border border-[#E4E4E0] hover:bg-[#F4F8F7] text-[#1F4E46] cursor-pointer"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => moderateReviewMutation.mutate({ id: r.id, status: 'REJECTED' })}
                    className="px-2.5 py-1 rounded border border-[#E4E4E0] hover:bg-red-50 text-red-700 cursor-pointer"
                  >
                    Reject
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </section>

      {/* Audit Log Trail */}
      <section className="bg-white rounded-xl border border-[#E4E4E0] p-6 space-y-3">
        <h2 className="text-sm font-semibold text-[#141514]">
          Security & Administrative Audit Logs
        </h2>
        <div className="divide-y divide-[#EFEFEA] text-xs font-mono">
          {(data?.auditLogs || []).map(
            (log: {
              id: number;
              action: string;
              entityType: string;
              entityId: string;
              actorEmail: string;
              createdAt: string;
            }) => (
              <div key={log.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                <span>
                  <strong className="text-[#1F4E46]">{log.action}</strong> · {log.entityType}#
                  {log.entityId} · {log.actorEmail}
                </span>
                <span className="text-[#5A5D5A]">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            )
          )}
        </div>
      </section>
    </div>
  );
}
