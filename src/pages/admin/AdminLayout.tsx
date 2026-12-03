import { Link, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Box,
  Cpu,
  Package,
  Warehouse,
  ShoppingCart,
  ShieldAlert,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const ADMIN_NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { to: '/admin/reconstruction', label: 'Reconstruction Jobs', icon: Cpu },
  { to: '/admin/3d-assets', label: '3D Assets & Versions', icon: Box },
  { to: '/admin/products', label: 'Products & Catalog', icon: Package },
  { to: '/admin/inventory', label: 'Inventory', icon: Warehouse },
  { to: '/admin/orders', label: 'Orders & Shipping', icon: ShoppingCart },
  { to: '/admin/audit-logs', label: 'Ops, Coupons & Audit', icon: ShieldAlert },
];

export function AdminLayout() {
  const { profile, loading, authError, isAdmin, signInWithGoogle } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="max-w-[1360px] mx-auto px-6 py-16">
        <div className="h-64 rounded-xl bg-[#EFEFEA] animate-pulse" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="max-w-lg mx-auto px-6 py-20 text-center">
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-8">
          <Lock className="w-8 h-8 text-[#1F4E46] mx-auto mb-3" />
          <h1 className="text-2xl font-bold text-[#141514]">Admin Studio Authentication</h1>
          <p className="text-sm text-[#5A5D5A] mt-2 leading-relaxed">
            Sign in with your administrator Google account to manage 3D reconstruction jobs, approve model versions, adjust inventory, and process orders.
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

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-6 py-20 text-center">
        <div className="bg-white rounded-xl border border-[#E4E4E0] p-8">
          <ShieldAlert className="w-8 h-8 text-amber-700 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-[#141514]">Administrator Role Required</h1>
          <p className="text-sm text-[#5A5D5A] mt-2 leading-relaxed">
            Signed in as <strong>{profile.email}</strong> ({profile.role}). Access to the 3D Reconstruction Studio and Administration Console is restricted to ADMIN and MODEL_OPERATOR accounts.
          </p>
          <Link
            to="/"
            className="inline-block mt-6 px-5 py-2.5 rounded-lg bg-[#141514] text-white text-sm font-medium"
          >
            Return to Storefront
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1400px] mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <aside className="lg:col-span-3 xl:col-span-2 bg-white rounded-xl border border-[#E4E4E0] p-3 lg:sticky lg:top-24">
        <div className="px-3 py-2 border-b border-[#EFEFEA] mb-2">
          <p className="text-xs font-semibold text-[#141514]">Studio Administration</p>
          <p className="text-[11px] text-[#5A5D5A] truncate mt-0.5">{profile.email}</p>
        </div>
        <nav aria-label="Admin navigation" className="space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1F4E46] text-white'
                    : 'text-[#5A5D5A] hover:text-[#141514] hover:bg-[#F5F5F2]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <main className="lg:col-span-9 xl:col-span-10 min-w-0">
        <Outlet />
      </main>
    </div>
  );
}
