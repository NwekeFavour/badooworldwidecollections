import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { RequireAuth } from '@/components/layout/RequireAuth'
import { StoreLayout } from '@/components/layout/StoreLayout'
import { AuthProvider } from '@/context/AuthContext'
import { CartProvider } from '@/context/CartContext'
import { ProductProvider } from '@/context/ProductContext'
import Account from '@/pages/Account'
import AdminCustomers from '@/pages/admin/Customers'
import AdminDashboard from '@/pages/admin/Dashboard'
import AdminOrders from '@/pages/admin/Orders'
import AdminReferrals from '@/pages/admin/Referrals'
import AdminProducts from '@/pages/admin/Products'
import AdminLogin from '@/pages/auth/AdminLogin'
import ForgotPassword from '@/pages/auth/ForgotPassword'
import Login from '@/pages/auth/Login'
import Register from '@/pages/auth/Register'
import ResendVerification from '@/pages/auth/ResendVerification'
import ResetPassword from '@/pages/auth/ResetPassword'
import VerifyEmail from '@/pages/auth/VerifyEmail'
import Cart from '@/pages/Cart'
import Checkout from '@/pages/Checkout'
import Home from '@/pages/Home'
import NotFound from '@/pages/NotFound'
import OrderConfirmed from '@/pages/OrderConfirmed'
import ProductDetail from '@/pages/ProductDetail'
import Shop from '@/pages/Shop'

const router = createBrowserRouter([
  {
    element: <StoreLayout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/shop', element: <Shop /> },
      { path: '/product/:slug', element: <ProductDetail /> },
      { path: '/cart', element: <Cart /> },
      { path: '/checkout', element: <Checkout /> },
      { path: '/order-confirmed/:id', element: <OrderConfirmed /> },
      {
        element: <RequireAuth role="customer" />,
        children: [{ path: '/account', element: <Account /> }],
      },
    ],
  },
  // Auth screens render full-bleed (no store header/footer)
  { path: '/login', element: <Login /> },
  { path: '/register', element: <Register /> },
  { path: '/:referralCode/register', element: <Register /> },
  { path: '/verify-email', element: <VerifyEmail /> },
  { path: '/resend-verification', element: <ResendVerification /> },
  { path: '/forgot-password', element: <ForgotPassword /> },
  { path: '/reset-password', element: <ResetPassword /> },
  { path: '/admin/login', element: <AdminLogin /> },
  {
    element: <RequireAuth role="admin" />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { path: '/admin', element: <AdminDashboard /> },
          { path: '/admin/products', element: <AdminProducts /> },
          { path: '/admin/orders', element: <AdminOrders /> },
          { path: '/admin/referrals', element: <AdminReferrals /> },
          { path: '/admin/customers', element: <AdminCustomers /> },
        ],
      },
    ],
  },
  {
    element: <StoreLayout />,
    children: [{ path: '*', element: <NotFound /> }],
  },
])

export default function App() {
  return (
    <ProductProvider>
      <AuthProvider>
        <CartProvider>
          <RouterProvider router={router} />
          <Toaster position="top-right" richColors closeButton />
        </CartProvider>
      </AuthProvider>
    </ProductProvider>
  )
}
