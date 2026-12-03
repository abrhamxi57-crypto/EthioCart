import { Link, useLocation } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';

export function TopNav() {
  const { cart, setDrawerOpen } = useCart();
  const { isAdmin, profile } = useAuth();
  const location = useLocation();

  const navItems = [
    { label: 'Catalog', to: '/products' },
    { label: 'Pipeline', to: '/#pipeline' },
    { label: 'Orders', to: '/orders' },
    { label: profile ? 'Account' : 'Sign In', to: '/account' },
    ...(isAdmin ? [{ label: 'Admin', to: '/admin' }] : [{ label: 'Studio Admin', to: '/admin' }]),
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F7F7F5]/95 border-b border-[#E4E4E0]">
      <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to="/"
          className="text-lg font-bold tracking-tight text-[#141514] whitespace-nowrap shrink-0"
        >
          EthioCart
        </Link>

        {/* Zone 2: 5 concise single-line text links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5A5D5A]"
        >
          {navItems.map((item) => {
            const active =
              item.to !== '/#pipeline' &&
              (location.pathname === item.to ||
                (item.to === '/admin' && location.pathname.startsWith('/admin')));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#141514] ${
                  active ? 'text-[#141514] underline underline-offset-8 decoration-[#1F4E46] decoration-2' : ''
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#141514] text-white text-sm font-medium hover:bg-[#1F4E46] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Bag</span>
            <span className="font-mono tabular-nums text-xs opacity-85">({cart.itemCount})</span>
          </button>
        </div>
      </div>

      {/* Mobile secondary nav strip (compact, under 15% viewport height combined) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden border-t border-[#E4E4E0] px-4 py-2 flex items-center justify-between gap-4 overflow-x-auto text-xs font-medium text-[#5A5D5A]"
      >
        {navItems.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="whitespace-nowrap shrink-0 hover:text-[#141514]"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
