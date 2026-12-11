import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes, useLocation, Navigate } from 'react-router-dom'
import Navbar from '@/components/layout/Navbar'
import Footer from '@/components/layout/Footer'
import ScrollToTop from '@/components/layout/ScrollToTop'
import PageLoader from '@/components/layout/PageLoader'
import ErrorBoundary from '@/components/ErrorBoundary'
import LanguageWelcomeModal from '@/components/layout/LanguageWelcomeModal'
import { AuthProvider } from '@/context/AuthContext'
import { BrandingProvider, useBranding } from '@/context/BrandingContext'
import { LanguageProvider } from '@/context/LanguageContext'

// Lazy-loaded route components for optimal initial bundle performance
const Home = lazy(() => import('@/pages/Home'))
const SolutionsPage = lazy(() => import('@/pages/SolutionsPage'))
const HowItWorksPage = lazy(() => import('@/pages/HowItWorksPage'))
const SupportPage = lazy(() => import('@/pages/SupportPage'))
const RegistrationPage = lazy(() => import('@/pages/RegistrationPage'))
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const Checkout = lazy(() => import('@/pages/Checkout'))
const WalletBridgeCheckoutPage = lazy(() => import('@/pages/WalletBridgeCheckoutPage'))
const UltimateCheckoutPage = lazy(() => import('@/pages/UltimateCheckoutPage'))
const CashAppCheckoutPage = lazy(() => import('@/pages/CashAppCheckoutPage'))
const WhiteLabelCheckoutPage = lazy(() => import('@/pages/WhiteLabelCheckoutPage'))
const PayLinkPage = lazy(() => import('@/pages/PayLinkPage'))
const AdminPage = lazy(() => import('@/pages/AdminPage'))
const SuperAdminPage = lazy(() => import('@/pages/SuperAdminPage'))

function AppContent() {
  const location = useLocation()
  const { branding, isBrandingReady } = useBranding()
  const isWhiteLabel = Boolean(branding.isWhiteLabelDomain)
  const isDashboard = location.pathname.startsWith('/dashboard')
  const isAdmin = location.pathname.startsWith('/admin')
  const isSuperAdmin = location.pathname.startsWith('/super-admin')

  if (!isBrandingReady) {
    return (
      <div className="min-h-screen bg-[#040714] text-slate-100 flex flex-col font-sans relative overflow-x-clip">
        <div className="fixed inset-0 cyber-grid-floor opacity-35 pointer-events-none -z-20" />
        <PageLoader />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#040714] text-slate-100 flex flex-col font-sans relative overflow-x-clip">
      {/* Scroll To Top on route change */}
      <ScrollToTop />

      {/* Perspective Cyber Grid Background Floor */}
      <div className="fixed inset-0 cyber-grid-floor opacity-35 pointer-events-none -z-20" />
      
      {/* Top Navbar (hidden on /admin and /super-admin to provide full dedicated back-office canvas) */}
      {!isAdmin && !isSuperAdmin && <Navbar isDashboard={isDashboard} />}

      {/* Main Content View with Suspense boundary */}
      <main className="flex-1 flex flex-col min-w-0 w-full overflow-x-clip">
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={isWhiteLabel ? <RegistrationPage /> : <Home />} />
            <Route path="/solutions" element={isWhiteLabel ? <Navigate to="/" replace /> : <SolutionsPage />} />
            <Route path="/industries" element={<Navigate to="/" replace />} />
            <Route path="/how-it-works" element={isWhiteLabel ? <Navigate to="/" replace /> : <HowItWorksPage />} />
            <Route path="/support" element={isWhiteLabel ? <Navigate to="/" replace /> : <SupportPage />} />
            <Route path="/login" element={<RegistrationPage />} />
            <Route path="/register" element={<RegistrationPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/checkout/wallet/:sessionId" element={<WalletBridgeCheckoutPage />} />
            <Route path="/checkout/ultimate/:sessionId" element={<UltimateCheckoutPage />} />
            <Route path="/checkout/cashapp/:sessionId" element={<CashAppCheckoutPage />} />
            <Route path="/checkout/:paymentId" element={<WhiteLabelCheckoutPage />} />
            <Route path="/pay/:slug" element={<PayLinkPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/admin/*" element={<AdminPage />} />
            <Route path="/super-admin" element={isWhiteLabel ? <Navigate to="/admin" replace /> : <SuperAdminPage />} />
            <Route path="/super-admin/*" element={isWhiteLabel ? <Navigate to="/admin" replace /> : <SuperAdminPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>

      {/* Public Pages Footer */}
      {!isAdmin && !isSuperAdmin && !isDashboard && !isWhiteLabel && <Footer />}

      {/* First-Visit Multi-Language Selection Pop-up (suppressed on internal admin consoles) */}
      {!isAdmin && !isSuperAdmin && <LanguageWelcomeModal />}
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <LanguageProvider>
          <BrandingProvider>
            <AuthProvider>
              <AppContent />
            </AuthProvider>
          </BrandingProvider>
        </LanguageProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
