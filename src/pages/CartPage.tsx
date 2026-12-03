import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { formatMoney } from '../lib/api';

export function CartPage() {
  const { cart, updateQuantity, removeItem } = useCart();
  const navigate = useNavigate();

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-10">
      <div className="pb-6 border-b border-[#E4E4E0] flex items-end justify-between">
        <div>
          <p className="text-xs text-[#5A5D5A]">Authoritative Server Pricing</p>
          <h1 className="text-3xl font-bold tracking-tight text-[#141514] mt-1">Shopping Bag</h1>
        </div>
        <Link to="/products" className="text-sm font-medium text-[#1F4E46] hover:underline">
          Continue Shopping
        </Link>
      </div>

      {cart.items.length === 0 ? (
        <div className="py-20 text-center bg-white rounded-xl border border-[#E4E4E0] mt-8">
          <p className="text-base font-semibold text-[#141514]">Your bag is empty</p>
          <p className="text-sm text-[#5A5D5A] mt-1">
            Explore our 3D reconstructed catalog and customize a product to begin.
          </p>
          <Link
            to="/products"
            className="inline-block mt-6 px-5 py-2.5 rounded-lg bg-[#141514] text-white text-sm font-medium hover:bg-[#1F4E46]"
          >
            Browse Catalog
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-8 items-start">
          <div className="lg:col-span-8 bg-white rounded-xl border border-[#E4E4E0] divide-y divide-[#E4E4E0]">
            {cart.items.map((item) => (
              <div key={item.id} className="p-6 flex flex-col sm:flex-row gap-5">
                <Link
                  to={`/products/${item.productSlug}`}
                  className="w-28 h-24 rounded-lg bg-[#EFEFEA] border border-[#E4E4E0] overflow-hidden shrink-0"
                >
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  )}
                </Link>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        to={`/products/${item.productSlug}`}
                        className="text-base font-semibold text-[#141514] hover:text-[#1F4E46]"
                      >
                        {item.productName}
                      </Link>
                      <p className="text-xs text-[#5A5D5A] mt-0.5">
                        {item.colorName} · {item.material} · {item.size}
                      </p>
                      <p className="text-[11px] font-mono text-[#5A5D5A] mt-1">
                        SKU {item.sku} · {item.availableStock} currently available
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeItem(item.id)}
                      className="text-[#5A5D5A] hover:text-red-700 p-1.5"
                      aria-label="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <div className="inline-flex items-center border border-[#E4E4E0] rounded-lg">
                      <button
                        type="button"
                        onClick={() => void updateQuantity(item.id, item.quantity - 1)}
                        className="px-3 py-1.5 hover:bg-[#F5F5F2]"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-sm font-mono tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.availableStock}
                        onClick={() => void updateQuantity(item.id, item.quantity + 1)}
                        className="px-3 py-1.5 hover:bg-[#F5F5F2] disabled:opacity-40"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="text-right">
                      <p className="text-base font-bold font-mono tabular-nums text-[#141514]">
                        {formatMoney(item.subtotalCents)}
                      </p>
                      <p className="text-xs text-[#5A5D5A] font-mono tabular-nums">
                        {formatMoney(item.unitPriceCents)} each
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-4 bg-white rounded-xl border border-[#E4E4E0] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#141514]">Order Summary</h2>
            <div className="space-y-2.5 text-sm border-t border-b border-[#EFEFEA] py-4">
              <div className="flex justify-between">
                <span className="text-[#5A5D5A]">Items ({cart.itemCount})</span>
                <span className="font-mono tabular-nums font-medium">
                  {formatMoney(cart.subtotalCents)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#5A5D5A]">Addis Ababa & Regional Courier</span>
                <span className="font-mono text-[#1F4E46]">Complimentary</span>
              </div>
              <div className="flex justify-between text-xs text-[#5A5D5A]">
                <span>Estimated VAT (15%)</span>
                <span className="font-mono tabular-nums">
                  {formatMoney(Math.round(cart.subtotalCents * 0.15))}
                </span>
              </div>
            </div>

            <div className="flex justify-between items-baseline">
              <span className="text-sm font-semibold text-[#141514]">Estimated Total (ETB)</span>
              <span className="text-xl font-bold font-mono tabular-nums text-[#141514]">
                {formatMoney(cart.subtotalCents + Math.round(cart.subtotalCents * 0.15))}
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="w-full px-5 py-3 rounded-lg bg-[#1F4E46] text-white text-sm font-medium hover:bg-[#173B35] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Proceed to Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
