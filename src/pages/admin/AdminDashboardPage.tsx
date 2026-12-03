import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { api, formatMoney } from '../../lib/api';

export function AdminDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: async () => (await api.get('/admin/dashboard')).data,
  });

  if (isLoading) {
    return <div className="h-72 rounded-xl bg-[#EFEFEA] animate-pulse" />;
  }

  const kpis = data?.kpis || {};
  const lowStock = data?.lowStockItems || [];
  const recentOrders = data?.recentOrders || [];
  const recentJobs = data?.recentJobs || [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E4E4E0]">
        <div>
          <p className="text-xs text-[#5A5D5A]">Commerce & 3D Asset Operations</p>
          <h1 className="text-2xl font-bold tracking-tight text-[#141514] mt-1">
            Operations Overview
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/admin/reconstruction"
            className="px-4 py-2 rounded-lg bg-[#1F4E46] text-white text-xs font-medium hover:bg-[#173B35]"
          >
            New 3D Reconstruction Job
          </Link>
          <Link
            to="/admin/products"
            className="px-4 py-2 rounded-lg border border-[#E4E4E0] bg-white text-xs font-medium text-[#141514] hover:bg-[#F5F5F2]"
          >
            Add Product
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-5">
          <p className="text-xs text-[#5A5D5A]">Settled Revenue</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#141514] mt-1">
            {formatMoney(kpis.revenueCents || 0)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-5">
          <p className="text-xs text-[#5A5D5A]">Total Orders</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#141514] mt-1">
            {kpis.orders ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-5">
          <p className="text-xs text-[#5A5D5A]">Published Catalog</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#141514] mt-1">
            {kpis.products ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-5">
          <p className="text-xs text-[#5A5D5A]">Active Reconstruction Jobs</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#1F4E46] mt-1">
            {kpis.activeReconstructionJobs ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-5">
          <p className="text-xs text-[#5A5D5A]">3D Versions Awaiting Approval</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#141514] mt-1">
            {kpis.modelsAwaitingApproval ?? 0}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-5">
          <p className="text-xs text-[#5A5D5A]">Low Stock SKUs</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#141514] mt-1">
            {kpis.lowStockCount ?? 0}
          </p>
        </div>
      </div>

      {/* Recent Reconstruction Jobs & Recent Orders */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white rounded-xl border border-[#E4E4E0] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#141514]">Recent 3D Reconstruction Jobs</h2>
            <Link
              to="/admin/reconstruction"
              className="text-xs font-medium text-[#1F4E46] inline-flex items-center gap-1 hover:underline"
            >
              <span>Manage Pipeline</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-[#EFEFEA] text-xs">
            {recentJobs.map(
              (job: {
                id: number;
                productName: string;
                provider: string;
                status: string;
                progressPct: number;
              }) => (
                <div key={job.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-[#141514] truncate">
                      #{job.id} · {job.productName}
                    </p>
                    <p className="text-[#5A5D5A] font-mono mt-0.5">{job.provider}</p>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <p className="text-[#1F4E46] font-medium">{job.status}</p>
                    <p className="text-[#5A5D5A]">{job.progressPct}%</p>
                  </div>
                </div>
              )
            )}
          </div>
        </section>

        <section className="bg-white rounded-xl border border-[#E4E4E0] p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[#141514]">Recent Orders</h2>
            <Link
              to="/admin/orders"
              className="text-xs font-medium text-[#1F4E46] inline-flex items-center gap-1 hover:underline"
            >
              <span>All Orders</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="text-xs text-[#5A5D5A] py-4">No orders placed yet.</p>
          ) : (
            <div className="divide-y divide-[#EFEFEA] text-xs">
              {recentOrders.map(
                (o: {
                  id: number;
                  orderNumber: string;
                  status: string;
                  totalCents: number;
                  createdAt: string;
                }) => (
                  <div key={o.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-mono font-semibold text-[#141514]">{o.orderNumber}</p>
                      <p className="text-[#5A5D5A] mt-0.5">
                        {new Date(o.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <p className="font-semibold text-[#141514]">{formatMoney(o.totalCents)}</p>
                      <p className="text-[#1F4E46]">{o.status}</p>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </section>
      </div>

      {/* Low Stock Watchlist */}
      {lowStock.length > 0 && (
        <section className="bg-white rounded-xl border border-[#E4E4E0] p-6">
          <h2 className="text-sm font-semibold text-[#141514] mb-3">Low Stock Watchlist</h2>
          <div className="divide-y divide-[#EFEFEA] text-xs">
            {lowStock.map(
              (item: {
                variantId: number;
                sku: string;
                productName: string;
                variantName: string;
                totalStock: number;
                reservedStock: number;
              }) => (
                <div key={item.variantId} className="py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <span className="font-mono font-medium text-[#141514]">{item.sku}</span>
                    <span className="mx-2 text-[#5A5D5A]">·</span>
                    <span>
                      {item.productName} ({item.variantName})
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-amber-800 font-medium">
                    {item.totalStock - item.reservedStock} available (total {item.totalStock}, reserved{' '}
                    {item.reservedStock})
                  </span>
                </div>
              )
            )}
          </div>
        </section>
      )}
    </div>
  );
}
