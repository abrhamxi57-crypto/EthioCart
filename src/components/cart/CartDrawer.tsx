import { Link, useNavigate } from 'react-router-dom';
import { X, Minus, Plus, Trash2, ArrowRight } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { formatMoney } from '../../lib/api';

export function CartDrawer() {
  const { cart, drawerOpen, setDrawerOpen, updateQuantity, removeItem } = useCart();
  const navigate = useNavigate();

  if (!drawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#141514]/40 transition-opacity"
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <aside
        aria-label="Shopping bag"
        className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-[#E4E4E0] shadow-xl"
      >
        <div className="px-6 py-4 border-b border-[#E4E4E0] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#141514]">Shopping Bag</h2>
            <p className="text-xs text-[#5A5D5A] mt-0.5 tabular-nums">
              {cart.itemCount} {cart.itemCount === 1 ? 'item' : 'items'} · Authoritative pricing
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="p-2 rounded-lg text-[#5A5D5A] hover:text-[#141514] hover:bg-[#F5F5F2]"
            aria-label="Close bag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-[#E4E4E0]">
          {cart.items.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-[#141514]">Your bag is currently empty</p>
              <p className="text-xs text-[#5A5D5A] mt-1">
                Inspect a reconstructed 3D product, configure your finish, and add it here.
              </p>
              <Link
                to="/products"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex items-center gap-2 mt-6 px-4 py-2 rounded-lg bg-[#141514] text-white text-sm font-medium hover:bg-[#1F4E46]"
              >
                Explore Catalog
              </Link>
            </div>
          ) : (
            cart.items.map((item) => (
              <div key={item.id} className="py-4 flex gap-4">
                <Link
                  to={`/products/${item.productSlug}`}
                  onClick={() => setDrawerOpen(false)}
                  className="w-20 h-20 rounded-lg bg-[#F0F0EC] border border-[#E4E4E0] overflow-hidden shrink-0"
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </Link>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/products/${item.productSlug}`}
                      onClick={() => setDrawerOpen(false)}
                      className="text-sm font-semibold text-[#141514] hover:underline truncate"
                    >
                      {item.productName}
                    </Link>
                    <button
                      type="button"
                      onClick={() => void removeItem(item.id)}
                      className="text-[#5A5D5A] hover:text-red-700 p-1"
                      aria-label={`Remove ${item.productName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-[#5A5D5A] mt-0.5">
                    {item.colorName} · {item.material} · {item.size}
                  </p>
                  <p className="text-[11px] font-mono text-[#5A5D5A] mt-0.5">{item.sku}</p>

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-[#E4E4E0] rounded-lg">
                      <button
                        type="button"
                        onClick={() => void updateQuantity(item.id, item.quantity - 1)}
                        className="px-2.5 py-1 text-[#141514] hover:bg-[#F5F5F2]"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-2.5 text-xs font-mono tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.availableStock}
                        onClick={() => void updateQuantity(item.id, item.quantity + 1)}
                        className="px-2.5 py-1 text-[#141514] hover:bg-[#F5F5F2] disabled:opacity-40"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-semibold font-mono tabular-nums text-[#141514]">
                      {formatMoney(item.subtotalCents)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="border-t border-[#E4E4E0] px-6 py-5 bg-[#F7F7F5] space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#5A5D5A]">Subtotal</span>
              <span className="text-base font-bold font-mono tabular-nums text-[#141514]">
                {formatMoney(cart.subtotalCents)}
              </span>
            </div>
            <p className="text-xs text-[#5A5D5A]">
              Shipping, taxes, and coupon codes are calculated and verified on the server at checkout.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  navigate('/cart');
                }}
                className="px-4 py-2.5 rounded-lg border border-[#D4D4CE] bg-white text-[#141514] text-sm font-medium hover:bg-[#F0F0EC] whitespace-nowrap"
              >
                View Bag
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  navigate('/checkout');
                }}
                className="px-4 py-2.5 rounded-lg bg-[#1F4E46] text-white text-sm font-medium hover:bg-[#173B35] inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <span>Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
