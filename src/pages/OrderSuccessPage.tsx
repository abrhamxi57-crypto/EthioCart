import { useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, Package, ArrowRight } from 'lucide-react';
import { api, formatMoney } from '../lib/api';

export function OrderSuccessPage() {
  const [params] = useSearchParams();
  const orderId = params.get('orderId');
  const orderNumber = params.get('orderNumber');

  const { data } = useQuery({
    queryKey: ['order-confirmation', orderId],
    queryFn: async () => (await api.get(`/orders/${orderId}`)).data,
    enabled: Boolean(orderId),
  });

  const order = data?.order;

  return (
    <div className="max-w-2xl mx-auto px-6 py-16">
      <div className="bg-white rounded-xl border border-[#E4E4E0] p-8">
        <div className="flex items-center gap-3 text-[#1F4E46]">
          <CheckCircle2 className="w-7 h-7" />
          <p className="text-sm font-semibold">Payment Verified & Confirmed</p>
        </div>

        <h1 className="text-3xl font-bold tracking-tight text-[#141514] mt-3">
          Order {order?.orderNumber || orderNumber} Confirmed
        </h1>
        <p className="text-sm text-[#5A5D5A] mt-2 leading-relaxed">
          Your payment webhook settlement succeeded, inventory has been committed, and your shipment record has been queued for studio calibration and crating.
        </p>

        {order && (
          <div className="mt-6 pt-6 border-t border-[#E4E4E0] space-y-4">
            {order.shipment && (
              <div className="bg-[#F7F7F5] rounded-lg border border-[#E4E4E0] p-4 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-3">
                  <Package className="w-5 h-5 text-[#1F4E46]" />
                  <div>
                    <p className="font-semibold text-[#141514]">
                      {order.shipment.carrier} · Tracking {order.shipment.trackingNumber}
                    </p>
                    <p className="text-[#5A5D5A] mt-0.5">
                      Status: {order.shipment.status}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[#1F4E46] font-medium">{order.status}</span>
              </div>
            )}

            <div className="divide-y divide-[#EFEFEA] text-sm">
              {order.items?.map(
                (item: {
                  id: number;
                  productName: string;
                  variantName: string;
                  sku: string;
                  quantity: number;
                  subtotalCents: number;
                }) => (
                  <div key={item.id} className="py-3 flex justify-between gap-3">
                    <div>
                      <p className="font-medium text-[#141514]">{item.productName}</p>
                      <p className="text-xs text-[#5A5D5A]">
                        {item.variantName} · SKU {item.sku} · Qty {item.quantity}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-medium">
                      {formatMoney(item.subtotalCents)}
                    </span>
                  </div>
                )
              )}
            </div>

            <div className="flex justify-between pt-3 border-t border-[#E4E4E0] font-bold text-base">
              <span>Total Paid</span>
              <span className="font-mono tabular-nums">{formatMoney(order.totalCents)}</span>
            </div>
          </div>
        )}

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/orders"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#141514] text-white text-sm font-medium hover:bg-[#1F4E46]"
          >
            <span>Track My Orders</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/products"
            className="px-5 py-2.5 rounded-lg border border-[#E4E4E0] text-sm font-medium text-[#141514] hover:bg-[#F5F5F2]"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
