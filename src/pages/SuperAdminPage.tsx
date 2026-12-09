import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ShieldCheck,
  Lock,
  LogOut,
  RefreshCw,
  Loader2,
  AlertCircle,
  Building2,
  Landmark,
  UserPlus,
  Copy,
  Check,
  Ban,
  KeyRound,
  X,
  CheckCircle2,
  Users,
  Search,
  ArrowRightLeft,
  Eye,
  EyeOff,
  Sliders,
  Calculator,
  Coins,
  Menu,
  Globe,
} from 'lucide-react'
import {
  adminApi,
  getStoredSuperAdminToken,
  setStoredSuperAdminToken,
  removeStoredSuperAdminToken,
  type SuperAdminAnalytics,
  type ResellerTenant,
  type ApplicationItem,
} from '@/lib/adminApi'
import BrandingTab from '@/components/admin/BrandingTab'
import Logo from '@/components/brand/Logo'
import SuperAdminAnalyticsBar from '@/components/admin/SuperAdminAnalyticsBar'
import TransactionsTab from '@/components/admin/TransactionsTab'
import PaymentDueTab from '@/components/admin/PaymentDueTab'
import LeadsTab from '@/components/admin/LeadsTab'
import SuperAdminIntegrationDesk from '@/components/admin/SuperAdminIntegrationDesk'
import PlatformSettingsTab from '@/components/admin/PlatformSettingsTab'
import SuperAdminSidebar, { type SuperAdminTabId } from '@/components/admin/SuperAdminSidebar'
import UnderwritingDesk from '@/components/admin/UnderwritingDesk'
import PaginationBar, { type PageSizeOption } from '@/components/admin/PaginationBar'

export default function SuperAdminPage() {
  const [token, setToken] = useState<string | null>(() => getStoredSuperAdminToken())
  const [analytics, setAnalytics] = useState<SuperAdminAnalytics | null>(null)
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<SuperAdminTabId>(() => {
    const path = window.location.pathname.toLowerCase()
    if (path.includes('transaction')) return 'transactions'
    if (path.includes('setting')) return 'settings'
    if (path.includes('branding')) return 'branding'
    if (path.includes('merchant') || path.includes('routing')) return 'merchants'
    return 'overview'
  })
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  // Super Admin Merchant Routing State
  const [superMerchants, setSuperMerchants] = useState<ApplicationItem[]>([])
  const [superMerchantsLoading, setSuperMerchantsLoading] = useState(false)
  const [reassigningMerchantId, setReassigningMerchantId] = useState<string | null>(null)
  const [selectedTargetResellers, setSelectedTargetResellers] = useState<Record<string, string>>({})
  const [merchantSearch, setMerchantSearch] = useState('')
  const [routingPage, setRoutingPage] = useState(1)
  const [routingPageSize, setRoutingPageSize] = useState<PageSizeOption>(25)

  // Resellers Management State
  const [resellersList, setResellersList] = useState<ResellerTenant[]>([])
  const [resellersLoading, setResellersLoading] = useState(false)
  const [resellersPage, setResellersPage] = useState(1)
  const [resellersPageSize, setResellersPageSize] = useState<PageSizeOption>(10)
  const [showProvisionModal, setShowProvisionModal] = useState(false)

  // Provision Form State
  const [formName, setFormName] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formPassword, setFormPassword] = useState('')
  const [formFeeRate, setFormFeeRate] = useState(12.0)
  const [formPayoutTerms, setFormPayoutTerms] = useState('Weekly Wire / Crypto Transfer')
  const [formDomains, setFormDomains] = useState('')
  const [formBrandName, setFormBrandName] = useState('')
  const [formBrandLogo, setFormBrandLogo] = useState('')
  const [formPrimaryColor, setFormPrimaryColor] = useState('#00f0ff')
  const [formWholesalePct, setFormWholesalePct] = useState(9.0)
  const [formFixedCents, setFormFixedCents] = useState(0)
  const [formSetupFee, setFormSetupFee] = useState(1499)
  const [formMonthlyFee, setFormMonthlyFee] = useState(499)
  const [formHoldDays, setFormHoldDays] = useState(14)
  const [formReserveRate, setFormReserveRate] = useState(10)
  const [formReserveDays, setFormReserveDays] = useState(60)
  const [provisionLoading, setProvisionLoading] = useState(false)
  const [provisionError, setProvisionError] = useState<string | null>(null)

  // Newly Provisioned / Reset Credentials Card Banner
  const [provisionedReceipt, setProvisionedReceipt] = useState<{
    name: string
    email: string
    password: string
    resellerId: string
    feeRate: number
    title?: string
  } | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  // View Credentials / Access Vault Modal State
  const [viewAccessReseller, setViewAccessReseller] = useState<ResellerTenant | null>(null)

  // Dynamic Fee Adjustment Modal State
  const [adjustingReseller, setAdjustingReseller] = useState<ResellerTenant | null>(null)
  const [editBasePlatformFee, setEditBasePlatformFee] = useState<number>(9.0)
  const [editMerchantFeeRate, setEditMerchantFeeRate] = useState<number>(12.0)
  const [editPayoutTerms, setEditPayoutTerms] = useState<string>('Weekly Wire / Crypto Transfer')
  const [feeSaving, setFeeSaving] = useState(false)
  const [feeError, setFeeError] = useState<string | null>(null)

  // White-Label Domain, Branding & Locked Cost Modal State
  const [configReseller, setConfigReseller] = useState<ResellerTenant | null>(null)
  const [cfgDomains, setCfgDomains] = useState('')
  const [cfgSiteName, setCfgSiteName] = useState('')
  const [cfgLogoUrl, setCfgLogoUrl] = useState('')
  const [cfgPrimaryColor, setCfgPrimaryColor] = useState('#00f0ff')
  const [cfgWholesalePct, setCfgWholesalePct] = useState(9.0)
  const [cfgFixedCents, setCfgFixedCents] = useState(0)
  const [cfgSetupFee, setCfgSetupFee] = useState(1499)
  const [cfgMonthlyFee, setCfgMonthlyFee] = useState(499)
  const [cfgHoldDays, setCfgHoldDays] = useState(14)
  const [cfgReserveRate, setCfgReserveRate] = useState(10)
  const [cfgReserveDays, setCfgReserveDays] = useState(60)
  const [cfgSaving, setCfgSaving] = useState(false)

  // Reset Password Modal State
  const [resetModalReseller, setResetModalReseller] = useState<ResellerTenant | null>(null)
  const [resetNewPassword, setResetNewPassword] = useState('')
  const [resetLoading, setResetLoading] = useState(false)

  // Super Admin Login Form State
  const [loginEmail, setLoginEmail] = useState('superadmin@pgxgateway.com')
  const [loginPassword, setLoginPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loginLoading, setLoginLoading] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)

  // Toast State
  const [toastMessage, setToastMessage] = useState<{ title: string; desc: string; type: 'success' | 'error' } | null>(null)

  const showToast = (title: string, desc: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ title, desc, type })
    setTimeout(() => setToastMessage(null), 4000)
  }

  useEffect(() => {
    const handleAuthFailed = () => {
      setToken(null)
      setAnalytics(null)
      setLoginPassword('')
      showToast('Session Expired', 'Super Admin session expired. Please sign in again.', 'error')
    }
    window.addEventListener('pgx_superadmin_auth_failed', handleAuthFailed)
    return () => window.removeEventListener('pgx_superadmin_auth_failed', handleAuthFailed)
  }, [])

  const fetchSuperAdminData = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const res = await adminApi.getSuperAdminAnalytics()
      if (res.data) {
        setAnalytics(res.data)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch Super Admin analytics'
      showToast('Error', msg, 'error')
    } finally {
      setLoading(false)
    }
  }, [token])

  const fetchResellers = useCallback(async () => {
    if (!token) return
    setResellersLoading(true)
    try {
      const res = await adminApi.getSuperAdminResellersList()
      if (res.data) {
        setResellersList(res.data)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load resellers list'
      showToast('Error', msg, 'error')
    } finally {
      setResellersLoading(false)
    }
  }, [token])

  const fetchSuperMerchants = useCallback(async () => {
    setSuperMerchantsLoading(true)
    try {
      const res = await adminApi.getApplications({ limit: 'all' })
      if (res.data) setSuperMerchants(res.data)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch merchants'
      showToast('Error', msg, 'error')
    } finally {
      setSuperMerchantsLoading(false)
    }
  }, [])

  const handleReassignMerchant = async (merchantId: string) => {
    const targetResellerId = selectedTargetResellers[merchantId]
    if (!targetResellerId) {
      showToast('Select Reseller', 'Please select a destination reseller tenant.', 'error')
      return
    }
    setReassigningMerchantId(merchantId)
    try {
      await adminApi.reassignMerchantReseller(merchantId, targetResellerId)
      showToast(
        'Merchant Reassigned',
        `Merchant transferred to ${targetResellerId === 'admin_root' ? 'Primary Root Gateway' : targetResellerId}`,
        'success'
      )
      await fetchSuperMerchants()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Reassignment failed'
      showToast('Transfer Error', msg, 'error')
    } finally {
      setReassigningMerchantId(null)
    }
  }

  useEffect(() => {
    fetchSuperAdminData()
    if (activeTab === 'resellers') {
      fetchResellers()
    }
    if (activeTab === 'merchants' || activeTab === 'pgx_merchants') {
      fetchSuperMerchants()
      fetchResellers()
    }
  }, [fetchSuperAdminData, fetchResellers, fetchSuperMerchants, activeTab])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError(null)
    setLoginLoading(true)

    try {
      const res = await adminApi.superAdminLogin({
        email: loginEmail,
        password: loginPassword,
      })

      if (res.token) {
        setToken(res.token)
        setStoredSuperAdminToken(res.token)
        showToast('Authenticated', 'Welcome back, Super Administrator.', 'success')
      } else {
        setLoginError('Authentication failed: No access token issued.')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid Super Admin credentials'
      setLoginError(msg)
    } finally {
      setLoginLoading(false)
    }
  }

  const handleLogout = () => {
    removeStoredSuperAdminToken()
    setToken(null)
    setAnalytics(null)
    setLoginPassword('')
    showToast('Signed Out', 'Super Admin session terminated securely.', 'success')
  }

  // Password generator helper
  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*'
    let pwd = ''
    for (let i = 0; i < 16; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    return pwd
  }

  const handleOpenProvisionModal = () => {
    setFormName('')
    setFormEmail('')
    setFormPassword(generateStrongPassword())
    setFormFeeRate(12.0)
    setFormPayoutTerms('Weekly Wire / Crypto Transfer')
    setFormDomains('')
    setFormBrandName('')
    setFormBrandLogo('')
    setFormPrimaryColor('#00f0ff')
    setFormWholesalePct(9.0)
    setFormFixedCents(0)
    setFormSetupFee(1499)
    setFormMonthlyFee(499)
    setFormHoldDays(14)
    setFormReserveRate(10)
    setFormReserveDays(60)
    setProvisionError(null)
    setShowProvisionModal(true)
  }

  const handleProvisionReseller = async (e: React.FormEvent) => {
    e.preventDefault()
    setProvisionError(null)

    if (formFeeRate < formWholesalePct) {
      setProvisionError(`Merchant fee rate cannot be lower than locked wholesale floor (${formWholesalePct}%).`)
      return
    }

    setProvisionLoading(true)
    try {
      const res = await adminApi.createResellerTenant({
        name: formName,
        email: formEmail,
        password: formPassword,
        merchantFeeRate: formFeeRate,
        payoutTerms: formPayoutTerms,
        domains: formDomains,
        branding: {
          siteName: formBrandName.trim() || formName.trim(),
          logoUrl: formBrandLogo.trim(),
          primaryColor: formPrimaryColor.trim(),
        },
        pricing: {
          wholesalePct: formWholesalePct,
          wholesaleFixedCents: formFixedCents,
          setupFee: formSetupFee,
          monthlyFee: formMonthlyFee,
          holdDays: formHoldDays,
          reserveRate: formReserveRate,
          reserveDays: formReserveDays,
        },
      })

      if (res.data) {
        setProvisionedReceipt({
          name: formName,
          email: formEmail,
          password: formPassword,
          resellerId: res.data.resellerId,
          feeRate: formFeeRate,
          title: 'New Reseller Provisioned Successfully!',
        })
        setShowProvisionModal(false)
        fetchResellers()
        fetchSuperAdminData()
        showToast('Reseller Provisioned', `${formName} tenant created successfully.`, 'success')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to provision reseller tenant'
      setProvisionError(msg)
    } finally {
      setProvisionLoading(false)
    }
  }

  const handleToggleStatus = async (reseller: ResellerTenant) => {
    const newStatus = reseller.status === 'active' ? 'suspended' : 'active'
    try {
      await adminApi.updateResellerStatus(reseller.resellerId, newStatus)
      showToast(
        'Status Updated',
        `Reseller ${reseller.name} is now ${newStatus}.`,
        newStatus === 'active' ? 'success' : 'error'
      )
      fetchResellers()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update reseller status'
      showToast('Error', msg, 'error')
    }
  }

  const handleOpenAdjustFeeModal = (reseller: ResellerTenant) => {
    setAdjustingReseller(reseller)
    setEditBasePlatformFee(reseller.feeSettings?.basePlatformFee ?? 9.0)
    setEditMerchantFeeRate(reseller.feeSettings?.merchantFeeRate ?? 12.0)
    setEditPayoutTerms(reseller.payoutTerms || 'Weekly Wire / Crypto Transfer')
    setFeeError(null)
  }

  const handleOpenWhiteLabelModal = (reseller: ResellerTenant) => {
    setConfigReseller(reseller)
    setCfgDomains((reseller.domains || []).join(', '))
    setCfgSiteName(reseller.branding?.siteName || reseller.name || '')
    setCfgLogoUrl(reseller.branding?.logoUrl || '')
    setCfgPrimaryColor(reseller.branding?.primaryColor || '#00f0ff')
    setCfgWholesalePct(reseller.pricing?.wholesalePct ?? reseller.feeSettings?.basePlatformFee ?? 9.0)
    setCfgFixedCents(reseller.pricing?.wholesaleFixedCents ?? 0)
    setCfgSetupFee(reseller.pricing?.setupFee ?? 1499)
    setCfgMonthlyFee(reseller.pricing?.monthlyFee ?? 499)
    setCfgHoldDays(reseller.pricing?.holdDays ?? 14)
    setCfgReserveRate(reseller.pricing?.reserveRate ?? 10)
    setCfgReserveDays(reseller.pricing?.reserveDays ?? 60)
  }

  const handleSaveWhiteLabelConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!configReseller) return
    setCfgSaving(true)
    try {
      const res = await adminApi.updateResellerTenantConfig(configReseller.resellerId, {
        domains: cfgDomains,
        branding: {
          siteName: cfgSiteName.trim(),
          logoUrl: cfgLogoUrl.trim(),
          primaryColor: cfgPrimaryColor.trim(),
        },
        pricing: {
          wholesalePct: cfgWholesalePct,
          wholesaleFixedCents: cfgFixedCents,
          setupFee: cfgSetupFee,
          monthlyFee: cfgMonthlyFee,
          holdDays: cfgHoldDays,
          reserveRate: cfgReserveRate,
          reserveDays: cfgReserveDays,
        },
      })
      showToast('White-Label Updated', res.message || 'Domain, branding, and locked pricing saved.', 'success')
      setConfigReseller(null)
      fetchResellers()
    } catch (err: unknown) {
      showToast('Error', err instanceof Error ? err.message : 'Failed to save white-label config', 'error')
    } finally {
      setCfgSaving(false)
    }
  }

  const handleSaveFeeStructure = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!adjustingReseller) return
    if (editMerchantFeeRate < editBasePlatformFee) {
      setFeeError(`Merchant fee rate cannot be set lower than your platform cut (${editBasePlatformFee.toFixed(1)}%).`)
      return
    }
    setFeeSaving(true)
    setFeeError(null)
    try {
      const res = await adminApi.updateResellerFeeStructure(adjustingReseller.resellerId, {
        basePlatformFee: editBasePlatformFee,
        merchantFeeRate: editMerchantFeeRate,
        payoutTerms: editPayoutTerms,
      })
      showToast('Fee Structure Updated', res.message || 'Commercial terms saved successfully.', 'success')
      setAdjustingReseller(null)
      fetchResellers()
      fetchSuperAdminData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update fee structure'
      setFeeError(msg)
      showToast('Update Failed', msg, 'error')
    } finally {
      setFeeSaving(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resetModalReseller || !resetNewPassword) return

    setResetLoading(true)
    try {
      await adminApi.resetResellerPassword(resetModalReseller.resellerId, resetNewPassword)
      
      // Update top banner receipt so Super Admin can immediately copy the new credentials
      setProvisionedReceipt({
        name: resetModalReseller.name,
        email: resetModalReseller.email,
        password: resetNewPassword,
        resellerId: resetModalReseller.resellerId,
        feeRate: resetModalReseller.feeSettings?.merchantFeeRate || 12.0,
        title: `Password Reset for ${resetModalReseller.name}`,
      })

      showToast(
        'Password Reset',
        `Password updated for ${resetModalReseller.name}. Credentials card updated above.`,
        'success'
      )
      setResetModalReseller(null)
      setResetNewPassword('')
      if (viewAccessReseller) {
        setViewAccessReseller(null)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reset password'
      showToast('Error', msg, 'error')
    } finally {
      setResetLoading(false)
    }
  }

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 2500)
    showToast('Copied', 'Copied to clipboard.', 'success')
  }

  // Copy Complete Client Invite Text
  const handleCopyResellerInvite = (reseller: ResellerTenant) => {
    const rate = reseller.feeSettings?.merchantFeeRate || 12.0
    const msg = `PGX Gateway Reseller Portal Credentials:
Portal URL: ${window.location.origin}/admin
Company / Partner: ${reseller.name}
Login Email: ${reseller.email}
Reseller ID: ${reseller.resellerId}
Assigned Fee Rate: ${rate}%
Status: ${reseller.status.toUpperCase()}`

    copyToClipboard(msg, `invite_${reseller.resellerId}`)
    showToast('Copied', `Login invite details for ${reseller.name} copied!`, 'success')
  }

  // LOGIN SCREEN
  if (!token) {
    return (
      <div className="min-h-[calc(100vh-4.5rem)] flex items-center justify-center p-4 relative">
        <div className="w-full max-w-md p-8 rounded-3xl bg-[#060b20]/95 border-2 border-amber-400/80 shadow-[0_0_50px_rgba(251,191,36,0.35)] backdrop-blur-2xl relative animate-fade-in">
          {/* Header */}
          <div className="text-center space-y-3 pb-6 border-b border-amber-500/20">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-500 via-yellow-500 to-amber-600 mx-auto flex items-center justify-center text-black shadow-[0_0_25px_rgba(251,191,36,0.6)]">
              <ShieldCheck className="h-9 w-9 stroke-[2.5]" />
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                Root Platform Control
              </div>
              <h1 className="text-2xl font-black text-white tracking-tight mt-0.5">
                Super Admin Access Gate
              </h1>
            </div>
            <p className="text-xs text-slate-300">
              Master authorization for platform owner. Oversight of all resellers, merchants, and hardwired 9% fee revenue.
            </p>
          </div>

          {loginError && (
            <div className="mt-4 p-3 rounded-xl bg-red-950/70 border border-red-500/60 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{loginError}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4 mt-6 text-xs">
            <div className="space-y-1.5">
              <label className="font-semibold text-slate-200">Super Admin Email</label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                className="w-full bg-[#05091d] border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-200">Master Secret Password</label>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full bg-[#05091d] border border-amber-500/40 rounded-xl pl-3.5 pr-10 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 font-mono"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 p-1 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full mt-2 py-3 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-black font-extrabold shadow-[0_0_25px_rgba(251,191,36,0.5)] transition-all flex items-center justify-center gap-2 text-sm cursor-pointer disabled:opacity-50"
            >
              {loginLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-black" />
                  <span>Verifying Master Credentials...</span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4 text-black stroke-[2.5]" />
                  <span>Authorize Super Admin Session</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-800/80 text-center">
            <Link
              to="/admin"
              className="text-[11px] text-slate-400 hover:text-amber-300 transition-colors inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Looking for Reseller Portal? Go to /admin</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  // Reset pagination when search or page size changes
  useEffect(() => {
    setRoutingPage(1)
  }, [merchantSearch, routingPageSize])

  useEffect(() => {
    setResellersPage(1)
  }, [resellersPageSize])

  const filteredRoutingMerchants = superMerchants.filter((m) => {
    if (!merchantSearch.trim()) return true
    const q = merchantSearch.trim().toLowerCase()
    const qNoAt = q.replace(/^@+/, '')
    return (
      m.legalName?.toLowerCase().includes(q) ||
      m.fullName?.toLowerCase().includes(q) ||
      m.businessEmail?.toLowerCase().includes(q) ||
      m.phone?.toLowerCase().includes(q) ||
      m.whatsapp?.toLowerCase().includes(q) ||
      (qNoAt && m.telegram?.toLowerCase().replace(/^@+/, '').includes(qNoAt)) ||
      m.refId?.toLowerCase().includes(q) ||
      m.resellerId?.toLowerCase().includes(q)
    )
  })

  const routingTotal = filteredRoutingMerchants.length
  const routingTotalPages =
    routingPageSize === 'all' ? 1 : Math.max(1, Math.ceil(routingTotal / routingPageSize))
  const safeRoutingPage = Math.min(routingPage, routingTotalPages)
  const paginatedRoutingMerchants =
    routingPageSize === 'all'
      ? filteredRoutingMerchants
      : filteredRoutingMerchants.slice(
          (safeRoutingPage - 1) * routingPageSize,
          safeRoutingPage * routingPageSize
        )

  const resellersTotal = resellersList.length
  const resellersTotalPages =
    resellersPageSize === 'all' ? 1 : Math.max(1, Math.ceil(resellersTotal / resellersPageSize))
  const safeResellersPage = Math.min(resellersPage, resellersTotalPages)
  const paginatedResellers =
    resellersPageSize === 'all'
      ? resellersList
      : resellersList.slice(
          (safeResellersPage - 1) * resellersPageSize,
          safeResellersPage * resellersPageSize
        )

  // AUTHENTICATED SUPER ADMIN COMMAND CENTER
  return (
    <div className="w-full max-w-[1440px] min-w-0 min-h-screen pb-16 px-3.5 sm:px-6 lg:px-8 mx-auto space-y-5 sm:space-y-6 pt-4 animate-fade-in relative overflow-x-clip">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 p-4 rounded-2xl shadow-2xl border backdrop-blur-xl flex items-center gap-3 animate-slide-up text-xs font-semibold ${
            toastMessage.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500 text-emerald-200'
              : 'bg-red-950/90 border-red-500 text-red-200'
          }`}
        >
          {toastMessage.type === 'success' ? (
            <Check className="h-5 w-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="h-5 w-5 text-red-400 shrink-0" />
          )}
          <div>
            <div className="font-bold">{toastMessage.title}</div>
            <div className="text-[11px] opacity-80">{toastMessage.desc}</div>
          </div>
        </div>
      )}

      {/* Top Header Bar */}
      <header className="relative lg:sticky lg:top-3 z-30 w-full min-w-0 flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 p-3 sm:p-4 rounded-2xl sm:rounded-3xl bg-[#060b20]/95 border border-amber-400/40 backdrop-blur-2xl shadow-[0_0_30px_rgba(251,191,36,0.15)]">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <Logo size="sm" />
          <div className="h-8 w-px bg-amber-500/20 hidden md:block" />
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/80 text-amber-300 text-xs font-mono font-bold truncate">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span className="truncate">SUPER ADMIN COMMAND CENTER</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          {/* Mobile Hamburger Menu Trigger */}
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="lg:hidden px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer shadow-[0_0_15px_rgba(251,191,36,0.6)] border border-amber-300 transition-all shrink-0 active:scale-95"
            aria-label="Open Navigation Menu"
          >
            <Menu className="h-3.5 w-3.5" />
            <span>Menu</span>
          </button>

          <button
            onClick={() => {
              fetchSuperAdminData()
              if (activeTab === 'resellers') fetchResellers()
              if (activeTab === 'merchants') {
                fetchSuperMerchants()
                fetchResellers()
              }
              showToast('Refreshed', 'Telemetry synced.', 'success')
            }}
            disabled={loading || resellersLoading}
            className="p-2 sm:p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
            title="Refresh Ledger"
          >
            <RefreshCw className={`h-4 w-4 ${loading || resellersLoading ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-red-950/50 hover:bg-red-900/60 border border-red-500/40 text-red-300 text-xs font-bold transition-all cursor-pointer whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>End Session</span>
          </button>
        </div>
      </header>

      
      {/* Super Admin Dashboard Grid: Sidebar (3 Cols) + Main Content (9 Cols) */}
      <div className="w-full max-w-full min-w-0 flex flex-col lg:flex-row gap-5 lg:gap-7 items-start">
        
        {/* Left Sidebar (Col 3 on desktop) */}
        <div className="w-full max-w-full min-w-0 lg:w-72 xl:w-80 shrink-0 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto no-scrollbar">
          <SuperAdminSidebar
            activeTab={activeTab}
            onTabChange={(tab) => setActiveTab(tab)}
            resellerCount={resellersList.length || analytics?.resellers?.length || 1}
            merchantCount={superMerchants.length}
            pendingReviewsCount={superMerchants.filter((m) => m.applicationStatus === 'under_review').length}
            mobileOpen={mobileSidebarOpen}
            onMobileOpenChange={setMobileSidebarOpen}
            onRefresh={() => {
              fetchSuperAdminData()
              if (activeTab === 'resellers') fetchResellers()
              if (activeTab === 'merchants') {
                fetchSuperMerchants()
                fetchResellers()
              }
              showToast('Refreshed', 'Telemetry synced.', 'success')
            }}
            onLogout={handleLogout}
            isRefreshing={loading || resellersLoading}
          />
        </div>

        {/* Main Content Area (Col 9 on desktop) */}
        <div className="w-full max-w-full min-w-0 flex-1 space-y-5 sm:space-y-6">
          {/* Telemetry Hero Bar in Main Content */}
          <SuperAdminAnalyticsBar
            onRefresh={() => {
              fetchSuperAdminData()
              fetchResellers()
            }}
          />

          {/* TAB: EMBEDDED UNDERWRITING DESK (PGX MERCHANTS) */}
          {activeTab === 'pgx_merchants' && (
            <div className="space-y-6 animate-fade-in w-full max-w-full min-w-0">
              <UnderwritingDesk isSuperAdmin={true} onShowToast={showToast} />
            </div>
          )}

          {/* TAB 1: OVERVIEW & 9% AUDIT */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-fade-in w-full max-w-full min-w-0">
          {/* Revenue Forecast Matrix */}
          <div className="p-4 sm:p-6 rounded-3xl bg-[#060b20]/90 border-[1.5px] border-amber-400/80 shadow-[0_0_25px_rgba(251,191,36,0.25)] backdrop-blur-xl space-y-4 w-full max-w-full min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-amber-500/20">
              <div className="flex items-center gap-2 min-w-0">
                <Landmark className="h-5 w-5 text-amber-400 shrink-0" />
                <h3 className="text-base font-bold text-white tracking-tight break-words">
                  Super Admin Commission Matrix (Hardwired 9.0%)
                </h3>
              </div>
              <span className="text-xs font-mono text-amber-300 bg-amber-950/70 border border-amber-500/40 px-3 py-1 rounded-full font-bold self-start sm:self-auto shrink-0">
                Platform Cut: 9.0% Exact
              </span>
            </div>

            <p className="text-xs text-slate-300">
              Your 9% platform commission is automatically calculated on every transaction routed through your resellers' Stripe gateways. Below is your projected gross income at various monthly volume thresholds:
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
              {[
                { volume: 100000, label: '$100,000 Volume' },
                { volume: 250000, label: '$250,000 Volume' },
                { volume: 500000, label: '$500,000 Volume' },
                { volume: 750000, label: '$750,000 Client Goal', highlight: true },
              ].map((tier) => {
                const superAdminEarnings = tier.volume * 0.09

                return (
                  <div
                    key={tier.volume}
                    className={`p-4 rounded-2xl border ${
                      tier.highlight
                        ? 'bg-gradient-to-b from-amber-950/60 to-[#07102e] border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.3)]'
                        : 'bg-[#060c24] border-slate-700/60'
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase text-slate-400 flex justify-between">
                      <span>{tier.label}</span>
                      {tier.highlight && <span className="text-amber-300">★ Target</span>}
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-amber-300 font-mono mt-1">
                      ${superAdminEarnings.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      Your 9% Cut / Month
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONNECTED RESELLERS */}
      {activeTab === 'resellers' && (
        <div className="space-y-6 animate-fade-in w-full max-w-full min-w-0">
          {/* Credentials Card Banner (Appears on Provisioning or Password Reset) */}
          {provisionedReceipt && (
            <div className="p-4 sm:p-6 rounded-3xl bg-emerald-950/50 border-2 border-emerald-400/90 shadow-[0_0_35px_rgba(52,211,153,0.35)] backdrop-blur-xl space-y-4 animate-scale-in w-full max-w-full min-w-0">
              <div className="flex items-center justify-between pb-3 border-b border-emerald-500/30">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {provisionedReceipt.title || 'Client Administrative Credentials Ready'}
                    </h3>
                    <p className="text-[11px] text-emerald-300">
                      Copy and forward these access credentials to your reseller client.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setProvisionedReceipt(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-black/50 border border-emerald-500/30">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Company / Partner</div>
                  <div className="font-bold text-white font-mono mt-0.5 truncate">{provisionedReceipt.name}</div>
                  <div className="text-[10px] text-slate-400 font-mono truncate">{provisionedReceipt.resellerId}</div>
                </div>

                <div className="p-3 rounded-xl bg-black/50 border border-emerald-500/30">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Login Email</div>
                  <div className="font-bold text-emerald-300 font-mono mt-0.5 truncate">{provisionedReceipt.email}</div>
                  <div className="text-[10px] text-slate-400">Portal: /admin</div>
                </div>

                <div className="p-3 rounded-xl bg-black/50 border border-emerald-500/30">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Password</div>
                  <div className="font-bold text-amber-300 font-mono mt-0.5 truncate">{provisionedReceipt.password}</div>
                  <div className="text-[10px] text-slate-400">Client can change in /admin</div>
                </div>

                <div className="p-3 rounded-xl bg-black/50 border border-emerald-500/30 flex flex-col justify-center">
                  <button
                    onClick={() => {
                      const msg = `PGX Gateway Reseller Portal Credentials:\nPortal URL: ${window.location.origin}/admin\nCompany: ${provisionedReceipt.name}\nLogin Email: ${provisionedReceipt.email}\nInitial Password: ${provisionedReceipt.password}\nAssigned Fee Rate: ${provisionedReceipt.feeRate}%`
                      copyToClipboard(msg, 'receipt_full')
                    }}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-500/20 transition-all text-xs"
                  >
                    {copiedKey === 'receipt_full' ? (
                      <>
                        <Check className="h-4 w-4 text-black" />
                        <span>Copied All Details!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4 text-black" />
                        <span>Copy Client Message</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Resellers Table Container */}
          <div className="rounded-3xl bg-[#060b20]/90 border-[1.5px] border-amber-400/80 shadow-[0_0_25px_rgba(251,191,36,0.25)] backdrop-blur-xl overflow-hidden w-full max-w-full min-w-0">
            <div className="p-4 sm:p-5 border-b border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 w-full min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="h-5 w-5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white tracking-tight break-words">
                    Provisioned Reseller Tenants & Connected Stripe Accounts
                  </h3>
                  <p className="text-[11px] text-slate-400 break-words">
                    Each reseller operates their isolated Stripe gateway with independent sub-merchants. Scroll horizontally if needed.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenProvisionModal}
                className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-black font-black text-xs shadow-[0_0_20px_rgba(251,191,36,0.6)] cursor-pointer transition-all w-full sm:w-auto shrink-0"
              >
                <UserPlus className="h-4 w-4 stroke-[2.5]" />
                <span>Provision New Reseller</span>
              </button>
            </div>

            {/* Responsive Table Wrapper with Horizontal Scrollbar */}
            <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-amber-500/30 scrollbar-track-transparent w-full max-w-full min-w-0">
              <table className="w-full text-left text-xs border-collapse min-w-[1150px]">
                <thead>
                  <tr className="border-b border-amber-500/20 bg-[#09153d]/70 text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[180px]">Partner / Company</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[200px]">Login Email</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[140px]">Stripe Gateway</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[110px]">Merchant Fee Rate</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[140px] text-amber-300">Super Admin Cut</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[120px] text-fuchsia-300">Reseller Margin</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[110px] text-right">Volume</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[120px] text-right text-amber-300">9% Fees Earned</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[100px] text-center">Status</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[150px] text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-500/15">
                  {resellersList.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-slate-400">
                        {resellersLoading ? 'Loading provisioned resellers...' : 'No resellers found.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedResellers.map((reseller) => {
                      const rate = reseller.feeSettings?.merchantFeeRate || 12.0
                      const baseFee = reseller.feeSettings?.basePlatformFee ?? 9.0
                      const margin = (rate - baseFee).toFixed(1)
                      const isRoot = reseller.resellerId === 'admin_root'

                      return (
                        <tr key={reseller.resellerId} className="hover:bg-slate-800/30 transition-colors">
                          <td className="px-4 py-3.5 whitespace-nowrap font-mono font-bold text-white">
                            <div className="font-sans font-bold">{reseller.name || 'Unnamed Partner'}</div>
                            <div className="text-[10px] text-slate-400 font-mono font-normal">{reseller.resellerId}</div>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-mono text-slate-300">
                            {reseller.email || 'N/A'}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            {reseller.stripe?.isConfigured ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-400/80 shadow-sm whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                                <span>Linked ({reseller.stripe.mode?.toUpperCase() || 'TEST'})</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold text-amber-300 bg-amber-500/10 border border-amber-400/60 shadow-sm whitespace-nowrap">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                                <span>Pending Keys</span>
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-bold text-cyan-300 font-mono">
                            {rate.toFixed(1)}%
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-bold text-amber-300 font-mono">
                            {baseFee.toFixed(1)}% {baseFee !== 9.0 ? (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40 font-sans ml-1">Custom</span>
                            ) : (
                              <span className="text-[10px] text-amber-400/80 font-normal">(Standard)</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-bold text-fuchsia-300 font-mono">
                            +{margin}% Spread
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap text-right font-black text-white font-mono">
                            ${(reseller.totalVolumeProcessed || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap text-right font-black text-amber-300 font-mono">
                            ${(reseller.totalPlatformFeesEarned || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap text-center">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                                reseller.status === 'active'
                                  ? 'text-emerald-300 bg-emerald-500/10 border border-emerald-400/80'
                                  : 'text-red-300 bg-red-500/10 border border-red-400/80'
                              }`}
                            >
                              {reseller.status === 'active' ? 'Active' : 'Suspended'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {/* 1. Copy Client Login Invite */}
                              <button
                                type="button"
                                onClick={() => handleCopyResellerInvite(reseller)}
                                title="Copy Client Login Info & Portal Link"
                                className="p-1.5 rounded-lg bg-emerald-950/50 hover:bg-emerald-900/70 border border-emerald-500/50 text-emerald-300 transition-all cursor-pointer shadow-sm"
                              >
                                {copiedKey === `invite_${reseller.resellerId}` ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5 text-emerald-300" />
                                )}
                              </button>

                              {/* White-Label Domain, Branding & Locked Cost */}
                              <button
                                type="button"
                                onClick={() => handleOpenWhiteLabelModal(reseller)}
                                title="White-Label Domain, Branding & Locked Cost"
                                className="p-1.5 rounded-lg bg-purple-950/50 hover:bg-purple-900/70 border border-purple-500/50 text-purple-300 transition-all cursor-pointer shadow-sm"
                              >
                                <Globe className="h-3.5 w-3.5 text-purple-300" />
                              </button>

                              {/* Adjust Fee Structure & Spread */}
                              <button
                                type="button"
                                onClick={() => handleOpenAdjustFeeModal(reseller)}
                                title="Adjust Commercial Fee Structure & Spread"
                                className="p-1.5 rounded-lg bg-amber-950/50 hover:bg-amber-900/70 border border-amber-500/50 text-amber-300 transition-all cursor-pointer shadow-sm"
                              >
                                <Sliders className="h-3.5 w-3.5 text-amber-400" />
                              </button>

                              {/* 2. View Complete Credentials Vault */}
                              <button
                                type="button"
                                onClick={() => setViewAccessReseller(reseller)}
                                title="View Full Credentials & Invite Vault"
                                className="p-1.5 rounded-lg bg-cyan-950/50 hover:bg-cyan-900/70 border border-cyan-500/50 text-cyan-300 transition-all cursor-pointer shadow-sm"
                              >
                                <ShieldCheck className="h-3.5 w-3.5 text-cyan-300" />
                              </button>

                              {!isRoot && (
                                <>
                                  {/* 3. Reset Password */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResetModalReseller(reseller)
                                      setResetNewPassword(generateStrongPassword())
                                    }}
                                    title="Reset Password"
                                    className="p-1.5 rounded-lg bg-amber-950/50 hover:bg-amber-900/70 border border-amber-500/50 text-amber-300 transition-all cursor-pointer shadow-sm"
                                  >
                                    <KeyRound className="h-3.5 w-3.5" />
                                  </button>

                                  {/* 4. Suspend / Activate Toggle */}
                                  <button
                                    type="button"
                                    onClick={() => handleToggleStatus(reseller)}
                                    title={reseller.status === 'active' ? 'Suspend Reseller' : 'Activate Reseller'}
                                    className={`p-1.5 rounded-lg border text-xs transition-all cursor-pointer shadow-sm ${
                                      reseller.status === 'active'
                                        ? 'bg-red-950/50 border-red-500/50 text-red-300 hover:bg-red-900/70'
                                        : 'bg-emerald-950/50 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/70'
                                    }`}
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <PaginationBar
            page={safeResellersPage}
            pageSize={resellersPageSize}
            total={resellersTotal}
            totalPages={resellersTotalPages}
            loading={resellersLoading}
            itemLabel="resellers"
            onPageChange={setResellersPage}
            onPageSizeChange={setResellersPageSize}
          />
        </div>
      )}

      {/* TAB 3: SUB-MERCHANT ROUTING & TENANT REASSIGNMENT DESK */}
      {activeTab === 'merchants' && (
        <div className="space-y-6 animate-fade-in w-full max-w-full min-w-0">
          <div className="p-4 sm:p-6 rounded-3xl bg-[#060b20]/90 border-[1.5px] border-amber-400/80 shadow-[0_0_25px_rgba(251,191,36,0.25)] backdrop-blur-xl space-y-5 w-full max-w-full min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-amber-500/20 w-full min-w-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-400/50 flex items-center justify-center text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.3)] shrink-0">
                  <Users className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white tracking-tight break-words">
                    Platform Sub-Merchant Tenant Routing Desk
                  </h3>
                  <p className="text-[11px] text-slate-400 break-words">
                    Audit and reassign sub-merchants to any reseller tenant node. Direct organic registrations default to Root.
                  </p>
                </div>
              </div>

              {/* Search Input */}
              <div className="relative w-full sm:w-72 shrink-0 min-w-0">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={merchantSearch}
                  onChange={(e) => setMerchantSearch(e.target.value)}
                  placeholder="Search name, company, email, phone, Telegram..."
                  className="w-full pl-9 pr-3.5 py-2 rounded-xl bg-slate-950/80 border border-amber-500/30 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 transition-all"
                />
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-amber-500/30 scrollbar-track-transparent w-full max-w-full min-w-0">
              <table className="w-full text-left text-xs border-collapse min-w-[950px]">
                <thead>
                  <tr className="border-b border-amber-500/20 bg-[#09153d]/70 text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[200px]">Merchant / Company</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[180px]">Contact Email</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[170px]">Current Tenant Reseller</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[110px] text-center">Status</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[110px]">Joined Date</th>
                    <th className="px-4 py-3.5 whitespace-nowrap min-w-[240px] text-right">Transfer Tenant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-500/15">
                  {filteredRoutingMerchants.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        {superMerchantsLoading ? 'Loading merchants across all tenants...' : 'No merchants found matching your query.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedRoutingMerchants.map((merchant) => {
                        const currentResellerId = merchant.resellerId || 'admin_root'
                        const targetId = selectedTargetResellers[merchant._id] || currentResellerId
                        const isChanging = targetId !== currentResellerId
                        const isReassigning = reassigningMerchantId === merchant._id

                        return (
                          <tr key={merchant._id} className="hover:bg-slate-800/30 transition-colors">
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="font-bold text-white text-sm">{merchant.legalName || merchant.fullName}</div>
                              <div className="text-[10px] text-slate-400 font-mono">Ref: {merchant.refId || merchant._id.slice(-8)}</div>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap font-mono text-slate-300">
                              <div>{merchant.businessEmail}</div>
                              <div className="text-[10px] text-slate-400 font-sans">{merchant.phone}</div>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold ${
                                currentResellerId === 'admin_root'
                                  ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-400/50'
                                  : 'bg-purple-500/10 text-purple-300 border border-purple-400/50'
                              }`}>
                                <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                                <span>{currentResellerId === 'admin_root' ? 'Primary Root (admin_root)' : currentResellerId}</span>
                              </span>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-center">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                merchant.applicationStatus === 'approved'
                                  ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-400/60'
                                  : merchant.applicationStatus === 'rejected'
                                  ? 'bg-red-500/10 text-red-300 border border-red-400/60'
                                  : 'bg-amber-500/10 text-amber-300 border border-amber-400/60'
                              }`}>
                                {merchant.applicationStatus === 'approved' ? 'Approved' : merchant.applicationStatus === 'rejected' ? 'Rejected' : 'Under Review'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-slate-400 font-mono text-[11px]">
                              {merchant.createdAt ? new Date(merchant.createdAt).toLocaleDateString() : 'N/A'}
                            </td>
                            <td className="px-4 py-3.5 whitespace-nowrap text-right">
                              <div className="flex items-center justify-end gap-2">
                                <select
                                  value={targetId}
                                  onChange={(e) => setSelectedTargetResellers((prev) => ({ ...prev, [merchant._id]: e.target.value }))}
                                  className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-amber-500/30 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-amber-400 cursor-pointer"
                                >
                                  <option value="admin_root">Primary Root (admin_root)</option>
                                  {resellersList
                                    .filter((r) => r.resellerId !== 'admin_root')
                                    .map((r) => (
                                      <option key={r.resellerId} value={r.resellerId}>
                                        {r.name} ({r.resellerId})
                                      </option>
                                    ))}
                                </select>

                                <button
                                  type="button"
                                  disabled={!isChanging || isReassigning}
                                  onClick={() => handleReassignMerchant(merchant._id)}
                                  className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all ${
                                    isChanging
                                      ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-black shadow-[0_0_12px_rgba(251,191,36,0.6)] hover:brightness-110'
                                      : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50'
                                  }`}
                                >
                                  {isReassigning ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <ArrowRightLeft className="h-3 w-3" />
                                  )}
                                  <span>Transfer</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        )
                      })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <PaginationBar
            page={safeRoutingPage}
            pageSize={routingPageSize}
            total={routingTotal}
            totalPages={routingTotalPages}
            loading={superMerchantsLoading}
            itemLabel="merchants"
            onPageChange={setRoutingPage}
            onPageSizeChange={setRoutingPageSize}
          />
        </div>
      )}

      {/* TAB 4: WHITE-LABEL & SYSTEM BRANDING SETTINGS */}
      {activeTab === 'branding' && (
        <div className="space-y-6 animate-fade-in">
          <BrandingTab onShowToast={showToast} />
        </div>
      )}

      {/* TAB: WHITE-GLOVE INTEGRATION DESK */}
      {activeTab === 'integrations' && (
        <div className="space-y-6 animate-fade-in">
          <SuperAdminIntegrationDesk
            onSuccessToast={(title, desc) => showToast(title, desc, 'success')}
            onErrorToast={(title, desc) => showToast(title, desc, 'error')}
          />
        </div>
      )}

      {/* TAB: SUPER ADMIN PLATFORM SETTINGS */}
      {activeTab === 'settings' && (
        <div className="space-y-6 animate-fade-in">
          <PlatformSettingsTab
            onSuccessToast={(title, desc) => showToast(title, desc, 'success')}
            onErrorToast={(title, desc) => showToast(title, desc, 'error')}
          />
        </div>
      )}

      {/* TAB 3: GLOBAL MASTER TRANSACTION LEDGER */}
      {activeTab === 'transactions' && (
        <div className="space-y-6 animate-fade-in">
          <TransactionsTab onShowToast={showToast} isSuperAdmin={true} />
        </div>
      )}

      {/* TAB 4: PAYMENT DUE LEDGER (DAILY & 7-DAY FORECAST) */}
      {activeTab === 'payment_due' && (
        <div className="space-y-6 animate-fade-in">
          <PaymentDueTab onShowToast={showToast} />
        </div>
      )}

      {/* TAB 5: CHECKOUT LEADS & MARKETING CONTACTS */}
      {activeTab === 'leads' && (
        <div className="space-y-6 animate-fade-in">
          <LeadsTab onShowToast={showToast} />
        </div>
      )}

      
        </div>
      </div>

      {/* MODAL 1: VIEW RESELLER ACCESS VAULT */}
      {viewAccessReseller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 rounded-3xl bg-[#060b20] border-2 border-cyan-400/80 shadow-[0_0_50px_rgba(0,240,255,0.3)] space-y-4 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-cyan-500/20">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-cyan-400" />
                <h3 className="text-base font-bold text-white tracking-tight">
                  Reseller Access & Credentials Vault
                </h3>
              </div>
              <button
                onClick={() => setViewAccessReseller(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Complete administrative access information for <strong className="text-white">{viewAccessReseller.name}</strong>.
            </p>

            <div className="space-y-2.5 text-xs">
              {/* Portal URL */}
              <div className="p-3 rounded-2xl bg-black/50 border border-slate-700/60 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Portal Login URL</div>
                  <div className="font-mono text-cyan-300 font-bold mt-0.5">{window.location.origin}/admin</div>
                </div>
                <button
                  onClick={() => copyToClipboard(`${window.location.origin}/admin`, 'vault_url')}
                  className="px-3 py-1.5 rounded-xl bg-cyan-950/60 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === 'vault_url' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>Copy</span>
                </button>
              </div>

              {/* Login Email */}
              <div className="p-3 rounded-2xl bg-black/50 border border-slate-700/60 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Login Email</div>
                  <div className="font-mono text-white font-bold mt-0.5">{viewAccessReseller.email || 'N/A'}</div>
                </div>
                <button
                  onClick={() => copyToClipboard(viewAccessReseller.email || '', 'vault_email')}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === 'vault_email' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>Copy</span>
                </button>
              </div>

              {/* Tenant ID */}
              <div className="p-3 rounded-2xl bg-black/50 border border-slate-700/60 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Tenant / Reseller ID</div>
                  <div className="font-mono text-amber-300 font-bold mt-0.5">{viewAccessReseller.resellerId}</div>
                </div>
                <button
                  onClick={() => copyToClipboard(viewAccessReseller.resellerId, 'vault_id')}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                >
                  {copiedKey === 'vault_id' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>Copy</span>
                </button>
              </div>

              {/* Fee Structure */}
              <div className="p-3 rounded-2xl bg-black/50 border border-slate-700/60 grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Merchant Rate</div>
                  <div className="font-mono text-cyan-300 font-bold mt-0.5">
                    {(viewAccessReseller.feeSettings?.merchantFeeRate || 12).toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Platform Split</div>
                  <div className="font-mono text-amber-300 font-bold mt-0.5">
                    9.0% Admin / +{((viewAccessReseller.feeSettings?.merchantFeeRate || 12) - 9).toFixed(1)}% Reseller
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => handleCopyResellerInvite(viewAccessReseller)}
                className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-500/20 text-xs"
              >
                <Copy className="h-4 w-4 text-black" />
                <span>Copy Full Client Invitation</span>
              </button>

              {viewAccessReseller.resellerId !== 'admin_root' && (
                <button
                  type="button"
                  onClick={() => {
                    setResetModalReseller(viewAccessReseller)
                    setResetNewPassword(generateStrongPassword())
                  }}
                  className="py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold flex items-center justify-center gap-1.5 cursor-pointer text-xs"
                >
                  <KeyRound className="h-4 w-4 text-black" />
                  <span>Generate New Password</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: PROVISION NEW RESELLER MODAL */}
      {showProvisionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 rounded-3xl bg-[#060b20] border-2 border-amber-400/80 shadow-[0_0_50px_rgba(251,191,36,0.35)] space-y-4 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-amber-500/20">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-amber-400" />
                <h3 className="text-base font-bold text-white tracking-tight">
                  Provision New Reseller / Tenant
                </h3>
              </div>
              <button
                onClick={() => setShowProvisionModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {provisionError && (
              <div className="p-3 rounded-xl bg-red-950/70 border border-red-500/60 text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{provisionError}</span>
              </div>
            )}

            <form onSubmit={handleProvisionReseller} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="font-semibold text-slate-200">Company / Partner Name</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Apex Global Payments"
                  className="w-full bg-[#05091d] border border-amber-500/40 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-200">Business Login Email</label>
                <input
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="e.g. admin@apexpayments.com"
                  className="w-full bg-[#05091d] border border-amber-500/40 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400 font-mono"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="font-semibold text-slate-200">Initial Password</label>
                  <button
                    type="button"
                    onClick={() => setFormPassword(generateStrongPassword())}
                    className="text-[10px] text-amber-400 hover:underline"
                  >
                    Regenerate
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  className="w-full bg-[#05091d] border border-amber-500/40 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400 font-mono"
                />
              </div>

              <div className="space-y-1.5 p-3 rounded-2xl bg-black/40 border border-amber-500/20">
                <div className="flex justify-between items-center text-[11px]">
                  <span className="font-bold text-white">Merchant Fee Rate: {formFeeRate.toFixed(1)}%</span>
                  <span className="text-amber-400 font-mono">Floor: {formWholesalePct.toFixed(1)}%</span>
                </div>
                <input
                  type="range"
                  min={Math.min(5.0, formWholesalePct)}
                  max="25.0"
                  step="0.1"
                  value={formFeeRate}
                  onChange={(e) => setFormFeeRate(parseFloat(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>{formWholesalePct.toFixed(1)}% Platform Base</span>
                  <span className="text-fuchsia-300 font-bold">
                    Reseller Markup Spread: +{Math.max(0, formFeeRate - formWholesalePct).toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* White-Label Domain, Brand & Locked Cost */}
              <div className="p-3 rounded-2xl bg-purple-950/20 border border-purple-500/30 space-y-2.5">
                <div className="text-[11px] font-bold text-purple-200 uppercase tracking-wider">
                  White-Label Domain, Branding &amp; Locked Cost (Optional)
                </div>
                <input
                  type="text"
                  value={formDomains}
                  onChange={(e) => setFormDomains(e.target.value)}
                  placeholder="Domain(s): ohsgaming.com, panel.ohsgaming.com"
                  className="w-full bg-[#05091d] border border-purple-500/35 rounded-xl px-3 py-2 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:border-purple-400"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={formBrandName}
                    onChange={(e) => setFormBrandName(e.target.value)}
                    placeholder="Brand Name (OHS Gaming)"
                    className="bg-[#05091d] border border-purple-500/35 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none"
                  />
                  <div className="flex items-center gap-2 bg-[#05091d] border border-purple-500/35 rounded-xl px-2.5 py-1.5">
                    <span className="text-[10px] text-slate-400">Theme</span>
                    <input
                      type="color"
                      value={formPrimaryColor}
                      onChange={(e) => setFormPrimaryColor(e.target.value)}
                      className="h-6 w-8 bg-transparent border-0 cursor-pointer"
                    />
                    <span className="text-[10px] font-mono text-slate-300">{formPrimaryColor}</span>
                  </div>
                </div>
                <input
                  type="text"
                  value={formBrandLogo}
                  onChange={(e) => setFormBrandLogo(e.target.value)}
                  placeholder="Logo Image URL (https://...)"
                  className="w-full bg-[#05091d] border border-purple-500/35 rounded-xl px-3 py-2 text-xs text-white font-mono placeholder-slate-500 focus:outline-none"
                />
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  <div>
                    <label className="text-slate-400 block mb-0.5">Wholesale %</label>
                    <input
                      type="number"
                      step="0.1"
                      value={formWholesalePct}
                      onChange={(e) => setFormWholesalePct(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#05091d] border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5">Fixed Cents</label>
                    <input
                      type="number"
                      value={formFixedCents}
                      onChange={(e) => setFormFixedCents(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-[#05091d] border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5">Setup ($)</label>
                    <input
                      type="number"
                      value={formSetupFee}
                      onChange={(e) => setFormSetupFee(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#05091d] border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5">Monthly ($)</label>
                    <input
                      type="number"
                      value={formMonthlyFee}
                      onChange={(e) => setFormMonthlyFee(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#05091d] border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5">Hold Days</label>
                    <input
                      type="number"
                      value={formHoldDays}
                      onChange={(e) => setFormHoldDays(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-[#05091d] border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5">Reserve % / Days</label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        value={formReserveRate}
                        onChange={(e) => setFormReserveRate(parseFloat(e.target.value) || 0)}
                        className="w-1/2 bg-[#05091d] border border-slate-700 rounded-lg px-1.5 py-1 text-white font-mono"
                      />
                      <input
                        type="number"
                        value={formReserveDays}
                        onChange={(e) => setFormReserveDays(parseInt(e.target.value, 10) || 0)}
                        className="w-1/2 bg-[#05091d] border border-slate-700 rounded-lg px-1.5 py-1 text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-200">Settlement / Payout Terms</label>
                <input
                  type="text"
                  value={formPayoutTerms}
                  onChange={(e) => setFormPayoutTerms(e.target.value)}
                  placeholder="e.g. Weekly Wire / USDT Transfer"
                  className="w-full bg-[#05091d] border border-amber-500/40 rounded-xl px-3 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowProvisionModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={provisionLoading}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-black font-extrabold shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {provisionLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-black" />
                      <span>Provisioning...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4 text-black stroke-[2.5]" />
                      <span>Confirm & Provision</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: ADJUST PARTNER COMMERCIAL TERMS & FEE STRUCTURE */}
      {adjustingReseller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-6 rounded-3xl bg-[#060b20] border-2 border-amber-400/80 shadow-[0_0_50px_rgba(251,191,36,0.35)] space-y-5 my-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-amber-500/20">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.3)]">
                  <Sliders className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">
                    Adjust Commercial Terms & Fee Structure
                  </h3>
                  <p className="text-[11px] text-amber-300/80 font-mono">
                    Partner: {adjustingReseller.name} ({adjustingReseller.resellerId})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAdjustingReseller(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {feeError && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/50 text-red-200 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{feeError}</span>
              </div>
            )}

            <form onSubmit={handleSaveFeeStructure} className="space-y-4">
              {/* Rate Controls (2-column) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 1. Super Admin Platform Cut */}
                <div className="space-y-1.5 p-3.5 rounded-2xl bg-amber-950/20 border border-amber-500/30">
                  <label className="text-xs font-bold text-amber-300 flex items-center justify-between">
                    <span>Super Admin Cut (%)</span>
                    <span className="text-[10px] text-amber-400/70 font-mono">Wholesale Royalty</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="50"
                      required
                      value={editBasePlatformFee}
                      onChange={(e) => setEditBasePlatformFee(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#05091d] border border-amber-500/40 rounded-xl px-3 py-2 text-white font-mono font-bold text-sm focus:outline-none focus:border-amber-400"
                    />
                    <span className="absolute right-3 text-xs font-mono text-amber-400">%</span>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Platform royalty retained by you on every transaction.
                  </p>
                </div>

                {/* 2. Merchant Retail Fee Rate */}
                <div className="space-y-1.5 p-3.5 rounded-2xl bg-cyan-950/20 border border-cyan-500/30">
                  <label className="text-xs font-bold text-cyan-300 flex items-center justify-between">
                    <span>Merchant Fee Rate (%)</span>
                    <span className="text-[10px] text-cyan-400/70 font-mono">Sub-Merchant Retail</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="number"
                      step="0.1"
                      min={editBasePlatformFee}
                      max="50"
                      required
                      value={editMerchantFeeRate}
                      onChange={(e) => setEditMerchantFeeRate(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#05091d] border border-cyan-500/40 rounded-xl px-3 py-2 text-white font-mono font-bold text-sm focus:outline-none focus:border-cyan-400"
                    />
                    <span className="absolute right-3 text-xs font-mono text-cyan-400">%</span>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Total transaction fee charged to sub-merchants.
                  </p>
                </div>
              </div>

              {/* Dynamic Spread Metric Badge */}
              <div className="p-3 rounded-2xl bg-purple-950/30 border border-purple-500/40 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Coins className="h-4 w-4 text-fuchsia-400" />
                  <span className="text-xs font-bold text-white">Computed Reseller Margin Spread:</span>
                </div>
                <div className="text-sm font-black text-fuchsia-300 font-mono">
                  +{Math.max(0, editMerchantFeeRate - editBasePlatformFee).toFixed(1)}% Spread
                </div>
              </div>

              {/* Live Multi-Tier Revenue Split Matrix */}
              <div className="rounded-2xl bg-[#030718] border border-amber-500/20 p-3.5 space-y-2 overflow-x-auto">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Calculator className="h-3.5 w-3.5 text-amber-400" />
                  <span>Projected Monthly Income Split by Volume</span>
                </div>
                <div className="w-full min-w-[280px]">
                  <div className="grid grid-cols-4 gap-2 text-[10px] border-b border-slate-800 pb-1.5 font-bold text-slate-400 uppercase font-mono">
                    <div>Volume</div>
                    <div className="text-amber-300">You ({editBasePlatformFee.toFixed(1)}%)</div>
                    <div className="text-fuchsia-300">Partner (+{Math.max(0, editMerchantFeeRate - editBasePlatformFee).toFixed(1)}%)</div>
                    <div className="text-right text-cyan-300">Merchants Net</div>
                  </div>
                  {[100000, 500000, 750000].map((vol) => {
                    const spread = Math.max(0, editMerchantFeeRate - editBasePlatformFee)
                    const sa = (vol * editBasePlatformFee) / 100
                    const res = (vol * spread) / 100
                    const net = vol - (vol * editMerchantFeeRate) / 100
                    return (
                      <div key={vol} className="grid grid-cols-4 gap-2 text-xs font-mono py-1 border-b border-slate-800/40">
                        <div className="font-bold text-white">${(vol / 1000).toFixed(0)}k</div>
                        <div className="font-bold text-amber-300">${sa.toLocaleString('en-US', { maximumFractionDigits: 0 })}</div>
                        <div className="font-bold text-fuchsia-300">${res.toLocaleString('en-US', { maximumFractionDigits: 0 })}</div>
                        <div className="font-bold text-slate-300 text-right">${net.toLocaleString('en-US', { maximumFractionDigits: 0 })}</div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Payout Settlement Terms Input */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300 uppercase">
                  Settlement & Payout Schedule
                </label>
                <input
                  type="text"
                  value={editPayoutTerms}
                  onChange={(e) => setEditPayoutTerms(e.target.value)}
                  placeholder="e.g. Weekly Wire / Crypto USDT Transfer"
                  className="w-full bg-[#05091d] border border-slate-700 rounded-xl px-3.5 py-2 text-base sm:text-xs min-h-[44px] text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Modal Action Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustingReseller(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={feeSaving || editMerchantFeeRate < editBasePlatformFee}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-black font-extrabold text-xs shadow-[0_0_20px_rgba(251,191,36,0.5)] transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {feeSaving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-black" />
                      <span>Saving Terms...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4 text-black stroke-[3]" />
                      <span>Save Commercial Terms</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: RESET PASSWORD MODAL */}
      {resetModalReseller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto p-4 sm:p-6 rounded-3xl bg-[#060b20] border-2 border-amber-400/80 shadow-[0_0_50px_rgba(251,191,36,0.35)] space-y-4 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-amber-500/20">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-amber-400" />
                <h3 className="text-base font-bold text-white tracking-tight">
                  Reset Reseller Password
                </h3>
              </div>
              <button
                onClick={() => setResetModalReseller(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Assign a new administrative password for <strong className="text-white">{resetModalReseller.name}</strong> ({resetModalReseller.email}).
            </p>

            <form onSubmit={handleResetPassword} className="space-y-4 text-xs">
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <label className="font-semibold text-slate-200">New Password</label>
                  <button
                    type="button"
                    onClick={() => setResetNewPassword(generateStrongPassword())}
                    className="text-[10px] text-amber-400 hover:underline"
                  >
                    Regenerate
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  className="w-full bg-[#05091d] border border-amber-500/40 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-amber-400 font-mono"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setResetModalReseller(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="flex-1 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {resetLoading ? 'Updating...' : 'Set New Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: WHITE-LABEL DOMAIN, BRANDING & LOCKED PRICING */}
      {configReseller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto p-5 rounded-3xl bg-[#060b20] border-2 border-purple-400/80 shadow-[0_0_50px_rgba(168,85,247,0.35)] space-y-4 my-auto">
            <div className="flex items-center justify-between pb-3 border-b border-purple-500/20">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-purple-300" />
                <div>
                  <h3 className="text-base font-bold text-white">
                    White-Label &amp; Wholesale Config: {configReseller.name}
                  </h3>
                  <p className="text-[11px] text-purple-300 font-mono">{configReseller.resellerId}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfigReseller(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWhiteLabelConfig} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-200 block mb-1">Assigned Domain(s)</label>
                <input
                  type="text"
                  value={cfgDomains}
                  onChange={(e) => setCfgDomains(e.target.value)}
                  placeholder="ohsgaming.com, panel.ohsgaming.com"
                  className="w-full bg-[#05091d] border border-purple-500/40 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-200 block mb-1">Brand Site Name</label>
                  <input
                    type="text"
                    value={cfgSiteName}
                    onChange={(e) => setCfgSiteName(e.target.value)}
                    placeholder="OHS Gaming"
                    className="w-full bg-[#05091d] border border-purple-500/40 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-200 block mb-1">Theme Accent Color</label>
                  <div className="flex items-center gap-2 bg-[#05091d] border border-purple-500/40 rounded-xl px-3 py-1.5">
                    <input
                      type="color"
                      value={cfgPrimaryColor}
                      onChange={(e) => setCfgPrimaryColor(e.target.value)}
                      className="h-6 w-8 bg-transparent border-0 cursor-pointer"
                    />
                    <span className="font-mono text-slate-300">{cfgPrimaryColor}</span>
                  </div>
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-200 block mb-1">Brand Logo URL</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={cfgLogoUrl}
                    onChange={(e) => setCfgLogoUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 bg-[#05091d] border border-purple-500/40 rounded-xl px-3 py-2 text-white font-mono"
                  />
                  <label className="px-3 py-2 rounded-xl bg-purple-500/20 border border-purple-400/50 text-purple-200 font-bold cursor-pointer shrink-0">
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        try {
                          const up = await adminApi.uploadBrandingAsset(file, 'pgxgateway/resellers')
                          if (up.data?.url) setCfgLogoUrl(up.data.url)
                        } catch (err: unknown) {
                          showToast('Upload Failed', err instanceof Error ? err.message : 'Failed to upload logo', 'error')
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-[#040817] border border-amber-500/30 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Locked Wholesale Floors (Reseller Cannot Undercut)
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <label className="text-slate-400 block mb-0.5">Wholesale %</label>
                    <input
                      type="number"
                      step="0.1"
                      value={cfgWholesalePct}
                      onChange={(e) => setCfgWholesalePct(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#060b20] border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5">Fixed Cents</label>
                    <input
                      type="number"
                      value={cfgFixedCents}
                      onChange={(e) => setCfgFixedCents(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-[#060b20] border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5">Setup Fee ($)</label>
                    <input
                      type="number"
                      value={cfgSetupFee}
                      onChange={(e) => setCfgSetupFee(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#060b20] border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5">Monthly ($)</label>
                    <input
                      type="number"
                      value={cfgMonthlyFee}
                      onChange={(e) => setCfgMonthlyFee(parseFloat(e.target.value) || 0)}
                      className="w-full bg-[#060b20] border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5">Hold Days</label>
                    <input
                      type="number"
                      value={cfgHoldDays}
                      onChange={(e) => setCfgHoldDays(parseInt(e.target.value, 10) || 0)}
                      className="w-full bg-[#060b20] border border-slate-700 rounded-lg px-2 py-1 text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5">Reserve % / Days</label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        value={cfgReserveRate}
                        onChange={(e) => setCfgReserveRate(parseFloat(e.target.value) || 0)}
                        className="w-1/2 bg-[#060b20] border border-slate-700 rounded-lg px-1.5 py-1 text-white font-mono"
                      />
                      <input
                        type="number"
                        value={cfgReserveDays}
                        onChange={(e) => setCfgReserveDays(parseInt(e.target.value, 10) || 0)}
                        className="w-1/2 bg-[#060b20] border border-slate-700 rounded-lg px-1.5 py-1 text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setConfigReseller(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={cfgSaving}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-cyan-500 text-white font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {cfgSaving ? 'Saving...' : 'Save White-Label Config'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
