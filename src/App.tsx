import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { TopNav } from './components/layout/TopNav';
import { Footer } from './components/layout/Footer';
import { CartDrawer } from './components/cart/CartDrawer';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderSuccessPage } from './pages/OrderSuccessPage';
import { AccountPage } from './pages/AccountPage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminProductsPage } from './pages/admin/AdminProductsPage';
import { AdminReconstructionPage } from './pages/admin/AdminReconstructionPage';
import { Admin3DAssetsPage } from './pages/admin/Admin3DAssetsPage';
import {
  AdminInventoryPage,
  AdminOrdersPage,
  AdminOperationsPage,
} from './pages/admin/AdminCommerceOpsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <CartProvider>
            <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#141514]">
              <TopNav />
              <div className="flex-1">
                <Routes>
                  {/* Customer Storefront Routes */}
                  <Route path="/" element={<HomePage />} />
                  <Route path="/products" element={<CatalogPage />} />
                  <Route path="/products/:slug" element={<ProductDetailPage />} />
                  <Route path="/categories/:slug" element={<CatalogPage />} />
                  <Route path="/search" element={<CatalogPage />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/checkout" element={<CheckoutPage />} />
                  <Route path="/order-success" element={<OrderSuccessPage />} />
                  <Route path="/orders" element={<AccountPage defaultTab="orders" />} />
                  <Route path="/orders/:id" element={<AccountPage defaultTab="orders" />} />
                  <Route path="/wishlist" element={<AccountPage defaultTab="wishlist" />} />
                  <Route path="/account" element={<AccountPage defaultTab="profile" />} />
                  <Route path="/login" element={<AccountPage defaultTab="orders" />} />
                  <Route path="/register" element={<AccountPage defaultTab="orders" />} />

                  {/* Admin & 3D Studio Routes */}
                  <Route path="/admin" element={<AdminLayout />}>
                    <Route index element={<AdminDashboardPage />} />
                    <Route path="products" element={<AdminProductsPage />} />
                    <Route path="products/new" element={<AdminProductsPage />} />
                    <Route path="products/:id" element={<AdminProductsPage />} />
                    <Route path="categories" element={<AdminProductsPage />} />
                    <Route path="3d-assets" element={<Admin3DAssetsPage />} />
                    <Route path="reconstruction" element={<AdminReconstructionPage />} />
                    <Route path="reconstruction/:id" element={<AdminReconstructionPage />} />
                    <Route path="inventory" element={<AdminInventoryPage />} />
                    <Route path="orders" element={<AdminOrdersPage />} />
                    <Route path="shipping" element={<AdminOrdersPage />} />
                    <Route path="payments" element={<AdminOrdersPage />} />
                    <Route path="customers" element={<AdminOperationsPage />} />
                    <Route path="reviews" element={<AdminOperationsPage />} />
                    <Route path="coupons" element={<AdminOperationsPage />} />
                    <Route path="audit-logs" element={<AdminOperationsPage />} />
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </div>
              <Footer />
              <CartDrawer />
            </div>
          </CartProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
