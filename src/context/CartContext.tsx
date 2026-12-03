import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, CartDTO } from '../lib/api';
import { useAuth } from './AuthContext';

interface CartContextValue {
  cart: CartDTO;
  loading: boolean;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  refreshCart: () => Promise<void>;
  addToCart: (params: {
    productId: number;
    variantId: number;
    quantity?: number;
    configuration?: Record<string, string | number | boolean>;
  }) => Promise<void>;
  updateQuantity: (itemId: number, quantity: number) => Promise<void>;
  removeItem: (itemId: number) => Promise<void>;
}

const EMPTY_CART: CartDTO = { cartId: null, items: [], subtotalCents: 0, itemCount: 0 };

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  const [cart, setCart] = useState<CartDTO>(EMPTY_CART);
  const [loading, setLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const refreshCart = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get('/cart');
      setCart(data);
    } catch {
      // Keep current cart state on transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCart();
  }, [refreshCart, profile?.id]);

  const addToCart = useCallback(
    async (params: {
      productId: number;
      variantId: number;
      quantity?: number;
      configuration?: Record<string, string | number | boolean>;
    }) => {
      const { data } = await api.post('/cart/items', {
        productId: params.productId,
        variantId: params.variantId,
        quantity: params.quantity ?? 1,
        configuration: params.configuration,
      });
      setCart(data);
      setDrawerOpen(true);
    },
    []
  );

  const updateQuantity = useCallback(async (itemId: number, quantity: number) => {
    const { data } = await api.patch(`/cart/items/${itemId}`, { quantity });
    setCart(data);
  }, []);

  const removeItem = useCallback(async (itemId: number) => {
    const { data } = await api.delete(`/cart/items/${itemId}`);
    setCart(data);
  }, []);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        drawerOpen,
        setDrawerOpen,
        refreshCart,
        addToCart,
        updateQuantity,
        removeItem,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
