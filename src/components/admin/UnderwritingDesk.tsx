import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Building2,
  Users,
  Clock,
  ShieldCheck,
  ShieldAlert,
  XCircle,
  Search,
  Check,
  Tag,
  Copy,
  Mail,
  FileCheck,
  FileText,
  Activity,
  Terminal,
  Zap,
  Boxes,
  Fingerprint,
  MessageSquare,
  Trash2,
  AlertTriangle,
  X,
  Send,
  Loader2,
} from 'lucide-react'
import {
  adminApi,
  type ApplicationItem,
  type AdminStats,
  type MerchantMessageItem,
  type PaginationMeta,
} from '@/lib/adminApi'
import PaginationBar, { type PageSizeOption } from './PaginationBar'
import MessageDeliveryBadge from '@/components/shared/MessageDeliveryBadge'
import { formatMessageDateTime } from '@/lib/messageStatus'
import { isSgxTenant } from '@/lib/utils'
import {
  subscribeToAdminNewMessages,
  subscribeToMessageDelivered,
  subscribeToMessageRead,
} from '@/lib/socket'
import ApplicationReviewModal from './ApplicationReviewModal'
import DocumentViewerModal, { type KycDocumentItem } from './DocumentViewerModal'
import ArxopayCryptoPaymentModal from './ArxopayCryptoPaymentModal'
import { verifyCryptoPayment } from '@/lib/setupApi'

interface UnderwritingDeskProps {
  isSuperAdmin?: boolean
  onShowToast?: (title: string, message: string, type: 'success' | 'error' | 'info') => void
  onStatsChange?: (stats: AdminStats) => void
}

type ApplicationStatusFilter =
  | 'without_live'
  | 'all'
  | 'under_review'
  | 'approved'
  | 'live'
  | 'draft'
  | 'rejected'

const BRIDGE_BADGE_META = {
  marketplace: {
    short: 'Market #1',
    cls: 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/40',
    title: 'PGX MarketPlace Bridge (Stripe #1)',
  },
  leads: {
    short: 'Leads #2',
    cls: 'bg-amber-500/15 text-amber-300 border border-amber-500/40',
    title: 'PGX Leads Bridge (Stripe #2)',
  },
  '1pay': {
    short: '1pay #3',
    cls: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40',
    title: '1pay.cx Card-to-Crypto (Bridge #3 — High Risk)',
  },
  paygate: {
    short: 'PayGate #4',
    cls: 'bg-purple-500/15 text-purple-300 border border-purple-500/40',
    title: 'WithoutKYC / PayGate.to (Bridge #4)',
  },
  card2crypto: {
    short: 'C2C #5',
    cls: 'bg-sky-500/15 text-sky-300 border border-sky-500/40',
    title: 'Card2Crypto (Bridge #5)',
  },
  ultimate: {
    short: 'Ultimate #6',
    cls: 'bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/40',
    title: 'PGX Ultimate Combined (Bridge #6: 1pay + PayGate + C2C)',
  },
  zenvora: {
    short: 'Zenvora #7',
    cls: 'bg-rose-500/15 text-rose-300 border border-rose-500/40',
    title: 'Zenvora Digital Bridge (Stripe #3 — zenvoradigital.shop)',
  },
  rotator: {
    short: 'Rotator #8',
    cls: 'bg-indigo-500/15 text-indigo-300 border border-indigo-500/40',
    title: 'PGX Stripe Rotator (Bridge #8 — Rotating Stripes Pool · Strict 3DS)',
  },
  payeasy: {
    short: 'CashApp #9',
    cls: 'bg-emerald-500/15 text-[#00D632] border border-emerald-500/40',
    title: 'PayEasy Cash App Only (Bridge #9 — US USD)',
  },
  rotator_auto: {
    short: 'Rotator #10 Auto',
    cls: 'bg-sky-500/15 text-sky-300 border border-sky-500/40',
    title: 'PGX Stripe Rotator Auto 3DS (Bridge #10 — Automatic 3DS Pool)',
  },
  leads_auto: {
    short: 'Leads #11 Auto',
    cls: 'bg-amber-500/15 text-amber-200 border border-amber-400/45',
    title: 'PGX Leads Auto 3DS (Bridge #11 — Stripe #2 Only · Automatic 3DS)',
  },
} as const

type BridgeKey = keyof typeof BRIDGE_BADGE_META

function renderBridgeBadge(app: ApplicationItem) {
  const cfgs = app.gatewayConfigs
  const enabledList: BridgeKey[] = []
  if (cfgs?.marketplace?.enabled) enabledList.push('marketplace')
  if (cfgs?.leads?.enabled) enabledList.push('leads')
  if (cfgs?.onepay?.enabled) enabledList.push('1pay')
  if (cfgs?.paygate?.enabled) enabledList.push('paygate')
  if (cfgs?.card2crypto?.enabled) enabledList.push('card2crypto')
  if (cfgs?.ultimate?.enabled) enabledList.push('ultimate')
  if (cfgs?.zenvora?.enabled) enabledList.push('zenvora')
  if (cfgs?.rotator?.enabled) enabledList.push('rotator')
  if (cfgs?.payeasy?.enabled) enabledList.push('payeasy')
  if (cfgs?.rotator_auto?.enabled) enabledList.push('rotator_auto')
  if (cfgs?.leads_auto?.enabled) enabledList.push('leads_auto')

  // Keep assigned primary bridge first when multiple gateways are enabled
  const primaryId = app.assignedBridge as BridgeKey | undefined
  if (primaryId && enabledList.includes(primaryId)) {
    enabledList.splice(enabledList.indexOf(primaryId), 1)
    enabledList.unshift(primaryId)
  }

  if (enabledList.length >= 2) {
    const combined = enabledList.map((b) => BRIDGE_BADGE_META[b].short).join(' + ')
    return (
      <span
        className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider bg-purple-500/15 text-purple-300 border border-purple-500/40"
        title={`Multi-Gateway Active (Primary first): ${combined}`}
      >
        {combined}
      </span>
    )
  }

  const bridge: BridgeKey = enabledList[0] || (app.assignedBridge as BridgeKey) || 'marketplace'
  const meta = BRIDGE_BADGE_META[bridge] || BRIDGE_BADGE_META.marketplace
  return (
    <span
      className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider ${meta.cls}`}
      title={meta.title}
    >
      {meta.short}
    </span>
  )
}

export default function UnderwritingDesk({
  isSuperAdmin = false,
  onShowToast,
  onStatsChange,
}: UnderwritingDeskProps) {
  const [applications, setApplications] = useState<ApplicationItem[]>([])
  const [loading, setLoading] = useState(false)
  const [stats, setStats] = useState<AdminStats>({
    totalMerchants: 0,
    withoutLive: 0,
    pendingReview: 0,
    approved: 0,
    live: 0,
    draft: 0,
    rejected: 0,
    unreadMerchants: 0,
  })

  const [statusFilter, setStatusFilter] = useState<ApplicationStatusFilter>('without_live')
  const [unreadOnlyFilter, setUnreadOnlyFilter] = useState(false)
  const [tenantFilter, setTenantFilter] = useState<string>('all')
  const [resellerOptions, setResellerOptions] = useState<{ id: string; label: string }[]>([
    { id: 'all', label: 'All Portfolios (Direct + Partners)' },
    { id: 'admin_root', label: 'Direct PGX (admin_root)' },
    { id: 'ARXO', label: 'Arxopay Partner (ARXO)' },
  ])
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<PageSizeOption>(25)
  const [pagination, setPagination] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  })

  useEffect(() => {
    if (!isSuperAdmin) return
    adminApi.getSuperAdminResellersList().then((res) => {
      if (res.data && Array.isArray(res.data) && res.data.length > 0) {
        const options = [
          { id: 'all', label: 'All Portfolios (Direct + Partners)' },
          { id: 'admin_root', label: 'Direct PGX (admin_root)' },
        ]
        res.data.forEach((r) => {
          if (r.resellerId && r.resellerId !== 'admin_root') {
            options.push({
              id: r.resellerId,
              label: `${r.name || r.resellerId} (${r.resellerId})`,
            })
          }
        })
        setResellerOptions(options)
      }
    }).catch(() => {})
  }, [isSuperAdmin])

  // Selected Application for Review Drawer
  const [selectedApp, setSelectedApp] = useState<ApplicationItem | null>(null)
  const [reviewInitialTab, setReviewInitialTab] = useState<'dossier' | 'documents' | 'offer'>('dossier')
  const [reviewLoading, setReviewLoading] = useState(false)

  // Custom Interchange Offer Form State
  const [offerRate, setOfferRate] = useState('')
  const [offerVolume, setOfferVolume] = useState('')
  const [offerSettlement, setOfferSettlement] = useState('')
  const [offerReserve, setOfferReserve] = useState('')
  const [offerSetupFee, setOfferSetupFee] = useState('')
  const [offerMonthlyFee, setOfferMonthlyFee] = useState('')
  const [reviewNotes, setReviewNotes] = useState('')

  // Document Viewer Modal State
  const [previewKycDoc, setPreviewKycDoc] = useState<KycDocumentItem | null>(null)

  // Direct Messaging Modal State
  const [messagingApp, setMessagingApp] = useState<ApplicationItem | null>(null)
  const [messageHistory, setMessageHistory] = useState<MerchantMessageItem[]>([])
  const [newMessageText, setNewMessageText] = useState('')
  const [sendingMessage, setSendingMessage] = useState(false)
  const [loadingMessages, setLoadingMessages] = useState(false)

  // Delete Confirmation Modal State
  const [deletingApp, setDeletingApp] = useState<ApplicationItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // UI Helpers
  const [copiedRefId, setCopiedRefId] = useState<string | null>(null)

  // Arxopay Wholesale Crypto Payment Modal State ($499 Go Live or $499 Monthly)
  const [arxoCryptoModal, setArxoCryptoModal] = useState<{
    isOpen: boolean
    merchantId: string
    merchantRefId?: string
    merchantLegalName?: string
    mode: 'golive' | 'monthly'
  }>({
    isOpen: false,
    merchantId: '',
    mode: 'golive',
  })

  // Check for live Arxopay sub-merchants due for 30-day recurring maintenance
  const dueMonthlyMerchants = applications.filter((app) => {
    const isArxo = app.resellerId === 'ARXO' || app.refId?.startsWith('ARXO-')
    if (!isArxo || app.accountMode !== 'live') return false
    const nextDue = app.arxopayWholesale?.monthlyMaintenance?.nextDueAt
    if (!nextDue) return true
    return new Date() >= new Date(nextDue)
  })

  const onShowToastRef = useRef(onShowToast)
  const onStatsChangeRef = useRef(onStatsChange)
  onShowToastRef.current = onShowToast
  onStatsChangeRef.current = onStatsChange

  const showToast = useCallback(
    (title: string, message: string, type: 'success' | 'error' | 'info' = 'info') => {
      if (onShowToastRef.current) {
        onShowToastRef.current(title, message, type)
      }
    },
    []
  )

  const getInitials = (name?: string, fallback = 'PG'): string => {
    if (!name || !name.trim()) return fallback
    const parts = name.trim().split(/\s+/)
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase()
    }
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }

  const handleCopyRefId = (e: React.MouseEvent, refId: string) => {
    e.stopPropagation()
    navigator.clipboard.writeText(refId)
    setCopiedRefId(refId)
    showToast('Copied Reference ID', refId, 'success')
    setTimeout(() => setCopiedRefId(null), 2000)
  }

  // Reset to page 1 when filters or search change
  useEffect(() => {
    setPage(1)
  }, [statusFilter, unreadOnlyFilter, searchQuery, tenantFilter, pageSize])

  // Fetch Applications & Stats
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const hasSearch = Boolean(searchQuery.trim())
      const [appsRes, statsRes] = await Promise.all([
        adminApi.getApplications({
          status: !hasSearch && statusFilter !== 'all' ? statusFilter : undefined,
          search: searchQuery.trim() || undefined,
          unreadOnly: !hasSearch && unreadOnlyFilter ? true : undefined,
          resellerId: tenantFilter !== 'all' ? tenantFilter : undefined,
          page: pageSize === 'all' ? 1 : page,
          limit: pageSize,
        }),
        adminApi.getStats({
          resellerId: tenantFilter !== 'all' ? tenantFilter : undefined,
        }),
      ])

      const fetchedApps = appsRes.data || []
      setApplications(fetchedApps)
      if (appsRes.pagination) {
        setPagination(appsRes.pagination)
      } else {
        setPagination({
          total: fetchedApps.length,
          page: 1,
          limit: fetchedApps.length,
          totalPages: 1,
        })
      }

      if (statsRes.data) {
        setStats(statsRes.data)
        if (onStatsChangeRef.current) {
          onStatsChangeRef.current(statsRes.data)
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch applications'
      showToast('Data Retrieval Error', msg, 'error')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, unreadOnlyFilter, searchQuery, tenantFilter, page, pageSize, showToast])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // Real-time rule: when any merchant sends a new message, bump that merchant straight to the top
  useEffect(() => {
    const unsub = subscribeToAdminNewMessages((payload) => {
      const incoming = payload.message
      const senderRole = incoming?.senderRole
      if (senderRole && senderRole !== 'merchant') return

      const targetId = payload.merchantId
      if (!targetId) return

      const msgAt = payload.lastMerchantMessageAt || incoming?.createdAt || new Date().toISOString()
      const isCurrentlyOpen = messagingApp?._id === targetId

      if (isCurrentlyOpen && incoming?._id && incoming.content) {
        setMessageHistory((prev) => {
          if (prev.some((m) => m._id === incoming._id)) return prev
          const allowedTypes = ['system', 'offer', 'document', 'general', 'compliance', 'support'] as const
          const msgType = allowedTypes.includes(incoming.type as (typeof allowedTypes)[number])
            ? (incoming.type as MerchantMessageItem['type'])
            : 'support'
          const newEntry: MerchantMessageItem = {
            _id: incoming._id!,
            merchantId: targetId,
            title: incoming.title || 'Merchant Inquiry',
            content: incoming.content!,
            senderRole: 'merchant',
            senderName: incoming.senderName,
            type: msgType,
            isRead: true,
            createdAt: msgAt,
            updatedAt: msgAt,
          }
          return [newEntry, ...prev]
        })
        void adminApi.getMerchantMessages(targetId).catch(() => {})
      }

      let foundInLoadedList = false
      setApplications((prev) => {
        const idx = prev.findIndex((a) => a._id === targetId)
        if (idx === -1) return prev
        foundInLoadedList = true
        const target = prev[idx]
        const nextUnread = isCurrentlyOpen
          ? 0
          : typeof payload.adminUnreadCount === 'number'
            ? payload.adminUnreadCount
            : (target.unreadMessagesCount || 0) + 1
        const updated: ApplicationItem = {
          ...target,
          lastMerchantMessageAt: msgAt,
          deskSortAt: msgAt,
          unreadMessagesCount: nextUnread,
        }
        return [updated, ...prev.filter((a) => a._id !== targetId)]
      })

      if (!foundInLoadedList) {
        void fetchData()
      }
    })
    return () => unsub()
  }, [fetchData, messagingApp?._id])

  // Open Review Drawer
  const openReviewModal = (app: ApplicationItem, tab: 'dossier' | 'documents' | 'offer' = 'dossier') => {
    setSelectedApp(app)
    setReviewInitialTab(tab)
    const isSgx = isSgxTenant({ resellerId: app.resellerId, refId: app.refId })
    const tier = app.tier || (app.offer?.rate?.includes('15') || app.offer?.setupFee?.includes('2500') ? 2 : 1)

    if (isSgx) {
      // SGX white-label: keep offer inputs blank until SGX admin explicitly enters & sends their own terms
      if (app.offer?.isAvailable) {
        setOfferRate(app.offer.rate || '')
        setOfferVolume('')
        setOfferSettlement(app.offer.settlement || '')
        setOfferReserve(app.offer.reserve || '')
        setOfferSetupFee(app.offer.setupFee || '')
        setOfferMonthlyFee(app.offer.monthlyFee || '')
      } else {
        setOfferRate('')
        setOfferVolume('')
        setOfferSettlement('')
        setOfferReserve('')
        setOfferSetupFee('')
        setOfferMonthlyFee('')
      }
    } else if (tier === 2) {
      setOfferRate(app.offer?.rate || '15.0% + $0.30')
      setOfferVolume(app.offer?.volume || 'Up to $250,000')
      setOfferSettlement(app.offer?.settlement || 'Bi-Weekly (45 Days Hold)')
      setOfferReserve(app.offer?.reserve || '20% (90 Days)')
      setOfferSetupFee(app.offer?.setupFee || '$2,500')
      setOfferMonthlyFee(app.offer?.monthlyFee || '$499 / month')
    } else {
      setOfferRate(app.offer?.rate || '9.0% + $0.30')
      setOfferVolume(app.offer?.volume || 'Up to $250,000')
      setOfferSettlement(app.offer?.settlement || 'Weekly (14 Days Hold)')
      setOfferReserve(app.offer?.reserve || '10% (60 Days)')
      setOfferSetupFee(app.offer?.setupFee || '$1,499')
      setOfferMonthlyFee(app.offer?.monthlyFee || '$499 / month')
    }
    setReviewNotes('')
  }

  // Execute Review Decision (Approve or Reject with 24h Trial vs Direct Live)
  const handleDecision = async (status: 'approved' | 'rejected', approveMode: 'trial' | 'live' = 'trial') => {
    if (!selectedApp) return
    setReviewLoading(true)
    try {
      await adminApi.reviewApplication(selectedApp._id, {
        status,
        approveMode,
        trialHours: 24,
        notes: reviewNotes,
      })

      showToast(
        status === 'approved'
          ? (approveMode === 'trial' ? '24h Integration Trial Activated! ⏳' : 'Application Approved (Live Active)! 🎉')
          : 'Application Declined',
        `Merchant ${selectedApp.legalName || selectedApp.fullName} has been updated in real time via WebSockets.`,
        'success'
      )
      setSelectedApp(null)
      fetchData()
      window.dispatchEvent(new CustomEvent('pgx_super_analytics_refresh'))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to submit underwriting review'
      showToast('Action Failed', msg, 'error')
    } finally {
      setReviewLoading(false)
    }
  }

  // Extend Merchant Trial (+24h)
  const handleExtendTrial = async (id: string, hours = 24) => {
    setReviewLoading(true)
    try {
      await adminApi.extendMerchantTrial(id, hours)
      showToast('Trial Extended! ⏳', `Extended by ${hours} hours successfully.`, 'success')
      setSelectedApp(null)
      fetchData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to extend trial'
      showToast('Extension Failed', msg, 'error')
    } finally {
      setReviewLoading(false)
    }
  }

  // Convert Merchant Directly to Live Processing
  const handleConvertToLive = async (id: string) => {
    setReviewLoading(true)
    try {
      await adminApi.convertMerchantToLive(id)
      showToast('Converted to Live! 🚀', 'Merchant is now permanently active for live processing.', 'success')
      setSelectedApp(null)
      fetchData()
      window.dispatchEvent(new CustomEvent('pgx_super_analytics_refresh'))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to convert to live'
      showToast('Conversion Failed', msg, 'error')
    } finally {
      setReviewLoading(false)
    }
  }

  // Disable / Suspend or Re-enable Merchant Processing
  const handleToggleSuspension = async (id: string, suspend: boolean) => {
    setReviewLoading(true)
    try {
      const res = await adminApi.toggleMerchantSuspension(id, {
        suspend,
        reason: suspend ? reviewNotes?.trim() || 'Disabled by platform administrator.' : undefined,
      })
      showToast(
        suspend ? 'Merchant Disabled' : 'Merchant Re-enabled',
        suspend
          ? 'Merchant account is suspended and blocked from processing payments.'
          : 'Merchant processing access has been restored.',
        suspend ? 'error' : 'success'
      )
      if (res.data) {
        setSelectedApp(res.data)
      }
      fetchData()
      window.dispatchEvent(new CustomEvent('pgx_super_analytics_refresh'))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update merchant status'
      showToast('Action Failed', msg, 'error')
    } finally {
      setReviewLoading(false)
    }
  }

  // Request Live Activation (Reseller requests Super Admin sign-off)
  const handleRequestLiveActivation = async (id: string, notes?: string) => {
    setReviewLoading(true)
    try {
      await adminApi.requestLiveActivation(id, notes)
      showToast('Live Request Submitted! ⚡', 'Platform Super Administrator has been notified to review and activate within 24 hours.', 'success')
      setSelectedApp(null)
      fetchData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to submit live request'
      showToast('Submission Failed', msg, 'error')
    } finally {
      setReviewLoading(false)
    }
  }

  // Super Admin declines Live Activation Request
  const handleRejectLiveActivation = async (id: string, reason?: string) => {
    setReviewLoading(true)
    try {
      await adminApi.rejectLiveActivation(id, reason)
      showToast('Live Request Declined', 'The live activation request was declined.', 'success')
      setSelectedApp(null)
      fetchData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to decline request'
      showToast('Action Failed', msg, 'error')
    } finally {
      setReviewLoading(false)
    }
  }

  // Super Admin verifies/declines Crypto Payment Submission
  const handleVerifyCryptoPayment = async (id: string, action: 'approve' | 'reject') => {
    setReviewLoading(true)
    try {
      await verifyCryptoPayment(id, { action, activateLive: action === 'approve' })
      showToast(
        action === 'approve' ? 'Crypto Payment Confirmed! 🪙' : 'Crypto Declined',
        action === 'approve' ? 'Merchant setup fee marked as paid and gateway unlocked.' : 'Payment proof rejected.',
        action === 'approve' ? 'success' : 'error'
      )
      setSelectedApp(null)
      fetchData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to process crypto verification'
      showToast('Verification Failed', msg, 'error')
    } finally {
      setReviewLoading(false)
    }
  }

  // Submit Processing Offer to Merchant
  const handleSubmitOffer = async (opts?: { syncGatewayRules?: boolean }) => {
    if (!selectedApp) return
    const isSgx = isSgxTenant({ resellerId: selectedApp.resellerId, refId: selectedApp.refId })
    if (isSgx) {
      if (!offerRate.trim() || !offerSettlement.trim() || !offerReserve.trim()) {
        showToast(
          'Missing Offer Terms',
          'Please enter Rate, Settlement, and Reserve before sending the offer to your client.',
          'error'
        )
        return
      }
    }
    setReviewLoading(true)
    try {
      await adminApi.submitOffer(
        selectedApp._id,
        {
          rate: offerRate.trim(),
          volume: isSgx ? '' : offerVolume,
          settlement: offerSettlement.trim(),
          reserve: offerReserve.trim(),
          setupFee: offerSetupFee.trim(),
          monthlyFee: offerMonthlyFee.trim(),
          isAvailable: true,
          ...(opts?.syncGatewayRules === false ? { syncGatewayRules: false } : {}),
        },
        reviewNotes ||
          (selectedApp.offer?.accepted
            ? 'Your updated processing schedule is now active immediately.'
            : 'Your customized processing offer is now available. Please review and accept to proceed.')
      )

      showToast(
        'Processing Offer Submitted! 📋',
        `Offer dispatched to ${selectedApp.fullName}. Merchant dashboard updated in real time.`,
        'success'
      )
      setSelectedApp(null)
      fetchData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to submit processing offer'
      showToast('Offer Dispatch Failed', msg, 'error')
    } finally {
      setReviewLoading(false)
    }
  }

  // Reset/Revoke Offer to Blank/Pending
  const handleRevokeOffer = async () => {
    if (!selectedApp) return
    setReviewLoading(true)
    try {
      await adminApi.reviewApplication(selectedApp._id, {
        status: selectedApp.applicationStatus === 'approved' ? 'approved' : 'under_review',
        offer: {
          rate: '',
          volume: '',
          settlement: '',
          reserve: '',
          isAvailable: false,
          accepted: false,
        },
        notes: 'Processing offer retracted for underwriting re-assessment.',
      })

      showToast('Offer Reset', 'Merchant dashboard offer reset to blank state.', 'success')
      setSelectedApp(null)
      fetchData()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reset offer'
      showToast('Reset Failed', msg, 'error')
    } finally {
      setReviewLoading(false)
    }
  }

  // Handle Permanent Application Deletion
  const handleConfirmDelete = async () => {
    if (!deletingApp) return
    setIsDeleting(true)
    try {
      const res = await adminApi.deleteApplication(deletingApp._id)
      if (res.success) {
        showToast('Application Deleted', res.message || 'Merchant application permanently deleted.', 'success')
        setApplications((prev) => prev.filter((app) => app._id !== deletingApp._id))
        setDeletingApp(null)
        fetchData()
      } else {
        showToast('Delete Failed', res.message || 'Failed to delete merchant application.', 'error')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error deleting merchant application'
      showToast('Delete Failed', msg, 'error')
    } finally {
      setIsDeleting(false)
    }
  }

  // Open Message Modal
  const openMessageModal = async (app: ApplicationItem, defaultMsg?: string) => {
    setMessagingApp(app)
    setNewMessageText(defaultMsg || '')
    setLoadingMessages(true)
    setApplications((prev) =>
      prev.map((a) => (a._id === app._id ? { ...a, unreadMessagesCount: 0 } : a))
    )
    try {
      const res = await adminApi.getMerchantMessages(app._id)
      if (res.success && res.data) {
        setMessageHistory(res.data)
      } else {
        setMessageHistory([])
      }
    } catch {
      setMessageHistory([])
    } finally {
      setLoadingMessages(false)
    }
  }

  // Real-time delivery & read receipt updates while admin message thread is open
  useEffect(() => {
    if (!messagingApp?._id) return
    const targetId = messagingApp._id
    const unsubDeliv = subscribeToMessageDelivered((data) => {
      if (data.merchantId && data.merchantId !== targetId) return
      setMessageHistory((prev) =>
        prev.map((m) =>
          m.senderRole !== 'merchant' && !m.deliveredAt
            ? { ...m, deliveredAt: data.deliveredAt || new Date().toISOString() }
            : m
        )
      )
    })
    const unsubRead = subscribeToMessageRead((data) => {
      if (data.merchantId && data.merchantId !== targetId) return
      if (data.all) {
        setMessageHistory((prev) =>
          prev.map((m) =>
            m.senderRole !== 'merchant'
              ? {
                  ...m,
                  isRead: true,
                  deliveredAt: m.deliveredAt || data.deliveredAt || data.readAt || null,
                  readAt: m.readAt || data.readAt || new Date().toISOString(),
                }
              : m
          )
        )
      } else if (data.id) {
        setMessageHistory((prev) =>
          prev.map((m) =>
            m._id === data.id
              ? {
                  ...m,
                  isRead: true,
                  deliveredAt: m.deliveredAt || data.deliveredAt || data.readAt || null,
                  readAt: data.readAt || m.readAt || new Date().toISOString(),
                }
              : m
          )
        )
      }
    })
    return () => {
      unsubDeliv()
      unsubRead()
    }
  }, [messagingApp?._id])

  // Send Message
  const handleSendMessage = async () => {
    if (!messagingApp || !newMessageText.trim() || sendingMessage) return
    setSendingMessage(true)
    try {
      const res = await adminApi.sendMessageToMerchant(messagingApp._id, { title: 'Underwriting Note', content: newMessageText.trim(), type: 'general' })
      if (res.success) {
        showToast('Message Sent', 'Dispatched to merchant notification panel.', 'success')
        setNewMessageText('')
        // Refresh message list
        const updated = await adminApi.getMerchantMessages(messagingApp._id)
        if (updated.success && updated.data) {
          setMessageHistory(updated.data)
        }
      } else {
        showToast('Message Failed', res.message || 'Failed to dispatch message.', 'error')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to dispatch message'
      showToast('Message Failed', msg, 'error')
    } finally {
      setSendingMessage(false)
    }
  }

  const borderAccent = isSuperAdmin ? 'border-amber-400/80 shadow-[0_0_20px_rgba(251,191,36,0.25)]' : 'border-cyan-400/80 shadow-[0_0_20px_rgba(0,240,255,0.3)]'

  const liveCount = stats.live ?? 0
  const draftCount = stats.draft ?? 0
  const withoutLiveCount = stats.withoutLive ?? Math.max(0, stats.totalMerchants - liveCount)
  const unreadMerchantsCount = stats.unreadMerchants ?? 0

  const kpiCards: Array<{
    filter: ApplicationStatusFilter
    label: string
    value: number
    icon: typeof Users
    borderCls: string
    textCls: string
    iconBoxCls: string
  }> = [
    {
      filter: 'all',
      label: 'Total Merchants',
      value: stats.totalMerchants,
      icon: Users,
      borderCls: isSuperAdmin ? 'border-amber-500/40' : 'border-cyan-500/40',
      textCls: isSuperAdmin ? 'text-amber-300' : 'text-cyan-300',
      iconBoxCls: isSuperAdmin
        ? 'bg-amber-500/10 border-amber-400/60 text-amber-300'
        : 'bg-cyan-500/10 border-cyan-400/60 text-cyan-300',
    },
    {
      filter: 'under_review',
      label: 'Under Review',
      value: stats.pendingReview,
      icon: Clock,
      borderCls: 'border-amber-400/60',
      textCls: 'text-amber-300',
      iconBoxCls: 'bg-amber-500/10 border-amber-400/60 text-amber-300',
    },
    {
      filter: 'approved',
      label: 'Approved (Trial)',
      value: stats.approved,
      icon: ShieldCheck,
      borderCls: 'border-cyan-400/60',
      textCls: 'text-cyan-300',
      iconBoxCls: 'bg-cyan-500/10 border-cyan-400/60 text-cyan-300',
    },
    {
      filter: 'live',
      label: 'Live Active',
      value: liveCount,
      icon: Zap,
      borderCls: 'border-emerald-400/60',
      textCls: 'text-emerald-300',
      iconBoxCls: 'bg-emerald-500/10 border-emerald-400/60 text-emerald-300',
    },
    {
      filter: 'draft',
      label: 'Draft / Incomplete',
      value: draftCount,
      icon: FileText,
      borderCls: 'border-slate-500/50',
      textCls: 'text-slate-300',
      iconBoxCls: 'bg-slate-700/30 border-slate-500/60 text-slate-300',
    },
    {
      filter: 'rejected',
      label: 'Declined',
      value: stats.rejected,
      icon: ShieldAlert,
      borderCls: 'border-red-400/60',
      textCls: 'text-red-400',
      iconBoxCls: 'bg-red-500/10 border-red-400/60 text-red-400',
    },
  ]

  const filterTabs: Array<{
    id: ApplicationStatusFilter
    label: string
    icon: typeof Boxes
  }> = [
    { id: 'without_live', label: `All Apps (w/o Live) (${withoutLiveCount})`, icon: Boxes },
    { id: 'all', label: `All Applications (${stats.totalMerchants})`, icon: Users },
    { id: 'under_review', label: `Pending Review (${stats.pendingReview})`, icon: Clock },
    { id: 'approved', label: `Approved (${stats.approved})`, icon: ShieldCheck },
    { id: 'live', label: `Live (${liveCount})`, icon: Zap },
    { id: 'draft', label: `Draft (${draftCount})`, icon: FileText },
    { id: 'rejected', label: `Declined (${stats.rejected})`, icon: XCircle },
  ]

  return (
    <div className="space-y-5 w-full max-w-full min-w-0">
      {/* SECTION 1: COMPLETE DISJOINT BREAKDOWN KPI CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 w-full min-w-0">
        {kpiCards.map((card) => {
          const CardIcon = card.icon
          const isSelected = statusFilter === card.filter
          return (
            <button
              key={card.filter}
              type="button"
              onClick={() => setStatusFilter(card.filter)}
              className={`p-3 sm:p-4 rounded-2xl bg-[#060b20]/90 border ${card.borderCls} flex items-center justify-between gap-2 min-w-0 text-left transition-all cursor-pointer hover:brightness-110 ${
                isSelected ? 'ring-1 ring-white/40 bg-[#0b1436]' : ''
              }`}
            >
              <div className="min-w-0">
                <div className={`text-[9px] sm:text-[10px] font-semibold ${card.textCls} uppercase tracking-wider truncate`}>
                  {card.label}
                </div>
                <div className="text-lg sm:text-2xl font-black text-white mt-0.5 truncate">
                  {card.value}
                </div>
              </div>
              <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl ${card.iconBoxCls} border flex items-center justify-center shrink-0`}>
                <CardIcon className="h-4 w-4" />
              </div>
            </button>
          )
        })}
      </div>

      {/* SECTION 2: PORTFOLIO SELECTOR FILTER BAR (Super Admin Only) */}
      {isSuperAdmin && (
      <div className="p-3.5 rounded-2xl bg-[#060b20]/90 border border-amber-500/30 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-amber-400" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">Partner Portfolio:</span>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {resellerOptions.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTenantFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                tenantFilter === t.id
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black shadow-[0_0_12px_rgba(251,191,36,0.4)]'
                  : 'bg-[#091332] text-slate-400 hover:text-white border border-slate-700/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      )}

      {/* Arxopay 30-Day Monthly Maintenance Due Alert Banner */}
      {dueMonthlyMerchants.length > 0 && (
        <div className="w-full rounded-3xl bg-gradient-to-r from-[#1c082b] via-[#2a0e3f] to-[#120524] border-[1.5px] border-purple-400/80 shadow-[0_0_25px_rgba(217,70,239,0.35)] p-4 sm:p-5 backdrop-blur-xl space-y-3 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-purple-500/20">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-500/20 border border-purple-400/50 flex items-center justify-center text-purple-300 shrink-0 shadow-[0_0_12px_rgba(217,70,239,0.4)]">
                <Clock className="w-5 h-5 text-purple-300 animate-pulse" />
              </div>
              <div>
                <h4 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <span>Monthly Maintenance Fees Due</span>
                  <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-purple-500/30 text-purple-200 border border-purple-400/50">
                    {dueMonthlyMerchants.length} Merchant{dueMonthlyMerchants.length > 1 ? 's' : ''}
                  </span>
                </h4>
                <p className="text-xs text-purple-200/85 mt-0.5">
                  Arxopay wholesale 30-day recurring maintenance fee of $499.00 USD (Crypto only) is due for active live processing.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
            {dueMonthlyMerchants.map((m) => (
              <div
                key={m._id}
                className="p-3 rounded-2xl bg-[#070214]/90 border border-purple-500/30 flex items-center justify-between gap-3 shadow-[inset_0_0_10px_rgba(217,70,239,0.05)] hover:border-purple-400/60 transition-all"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white text-xs truncate">
                    {m.legalName || m.fullName}
                  </div>
                  <div className="text-[10px] font-mono text-cyan-300 truncate mt-0.5">
                    {m.refId || 'PGX-PX-001'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setArxoCryptoModal({
                      isOpen: true,
                      merchantId: m._id,
                      merchantRefId: m.refId,
                      merchantLegalName: m.legalName || m.fullName,
                      mode: 'monthly',
                    })
                  }
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white font-black text-xs shadow-[0_0_12px_rgba(217,70,239,0.5)] shrink-0 cursor-pointer active:scale-95 transition-all"
                >
                  Pay $499 ⚡
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3: NON-SCROLLING 2x4 / 4x2 FILTER GRID & SEARCH BAR */}
      <div className="w-full max-w-full min-w-0 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Application Views ({withoutLiveCount} active queue + {liveCount} live = {stats.totalMerchants} total)
          </div>
          {/* Search */}
          <div className="relative w-full sm:w-96 shrink-0 min-w-0">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, company, email, phone, Telegram, WhatsApp..."
              className="w-full rounded-xl border border-slate-700/60 bg-[#060c24] pl-9 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-white text-xs font-bold cursor-pointer"
                title="Clear search"
              >
                ×
              </button>
            )}
            {searchQuery.trim() && (
              <div className="mt-1 text-[10px] text-amber-300 font-medium">
                Searching across all merchant statuses (Live, Trial, Pending, Rejected)
              </div>
            )}
          </div>
        </div>

        {/* 2 columns per row on mobile (1-2, 1-2), 4 columns x 2 rows on desktop — all visible without horizontal scrolling */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full">
          {filterTabs.map((tab) => {
            const Icon = tab.icon
            const isActive = statusFilter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-2.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1.5 min-w-0 ${
                  isActive
                    ? tab.id === 'live'
                      ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-slate-950 font-black shadow-[0_0_15px_rgba(16,185,129,0.5)] border border-emerald-300'
                      : 'bg-gradient-to-r from-purple-700 to-fuchsia-600 text-white shadow-[0_0_15px_rgba(217,70,239,0.6)] border border-fuchsia-400'
                    : 'bg-[#08102a] text-slate-300 hover:text-white border border-slate-700/60 hover:border-slate-500'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive
                      ? tab.id === 'live'
                        ? 'text-slate-950'
                        : 'text-white'
                      : tab.id === 'live'
                        ? 'text-emerald-400'
                        : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{tab.label}</span>
              </button>
            )
          })}

          <button
            type="button"
            onClick={() => setUnreadOnlyFilter((prev) => !prev)}
            className={`px-3 py-2.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer flex items-center justify-center sm:justify-start gap-1.5 min-w-0 ${
              unreadOnlyFilter
                ? 'bg-rose-600 text-white shadow-[0_0_14px_rgba(244,63,94,0.55)] border border-rose-400'
                : 'bg-[#08102a] text-slate-300 hover:text-white border border-slate-700/60 hover:border-slate-500'
            }`}
          >
            <MessageSquare className={`h-3.5 w-3.5 shrink-0 ${unreadOnlyFilter ? 'text-white' : 'text-rose-400'}`} />
            <span className="truncate">Unread Messages ({unreadMerchantsCount})</span>
          </button>
        </div>
      </div>

      {/* TOP PAGINATION & VIEW CONTROLS */}
      <PaginationBar
        page={pagination.page}
        pageSize={pageSize}
        total={pagination.total}
        totalPages={pagination.totalPages}
        loading={loading}
        itemLabel="applications"
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />

      {/* SECTION 4: APPLICATIONS DATA VIEW */}

      {/* DESKTOP TABLE VIEW (>= 1024px) */}
      <div className={`hidden lg:block rounded-3xl bg-[#060b20]/90 border-[1.5px] ${borderAccent} overflow-hidden backdrop-blur-xl`}>
        <div className="overflow-x-auto table-scrollbar">
          <table className="w-full text-left text-xs min-w-[890px]">
            <thead className="bg-[#091332] border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-3.5 py-3 whitespace-nowrap min-w-[170px]">
                  <span className="flex items-center gap-1.5 text-cyan-300/90">
                    <Building2 className="h-3.5 w-3.5 text-cyan-400" />
                    Company
                  </span>
                </th>
                <th className="px-3 py-3 whitespace-nowrap min-w-[150px]">
                  <span className="flex items-center gap-1.5 text-cyan-300/90">
                    <Fingerprint className="h-3.5 w-3.5 text-cyan-400" />
                    Contact
                  </span>
                </th>
                <th className="px-2.5 py-3 whitespace-nowrap min-w-[105px]">
                  <span className="flex items-center gap-1.5 text-cyan-300/90">
                    <Zap className="h-3.5 w-3.5 text-cyan-400" />
                    Volume
                  </span>
                </th>
                <th className="px-2.5 py-3 whitespace-nowrap min-w-[110px]">
                  <span className="flex items-center gap-1.5 text-cyan-300/90">
                    <FileCheck className="h-3.5 w-3.5 text-cyan-400" />
                    KYC Docs
                  </span>
                </th>
                <th className="px-2.5 py-3 whitespace-nowrap min-w-[105px]">
                  <span className="flex items-center gap-1.5 text-cyan-300/90">
                    <Activity className="h-3.5 w-3.5 text-cyan-400" />
                    Status
                  </span>
                </th>
                <th className="px-2.5 py-3 whitespace-nowrap min-w-[115px]">
                  <span className="flex items-center gap-1.5 text-cyan-300/90">
                    <FileText className="h-3.5 w-3.5 text-fuchsia-400" />
                    Offer
                  </span>
                </th>
                <th className="px-3 py-3 whitespace-nowrap text-right min-w-[135px] sticky right-0 z-20 bg-[#091332] shadow-[-10px_0_15px_rgba(4,8,26,0.95)] border-l border-slate-700/60">
                  <span className="flex items-center justify-end gap-1.5 text-cyan-300/90">
                    <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                    Actions
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {applications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400 text-xs">
                    {loading ? 'Loading applications from database...' : 'No merchant applications found.'}
                  </td>
                </tr>
              ) : (
                applications.map((app) => {
                  const uploadedDocsCount = [
                    app.businessRegDoc?.url || app.businessRegDoc?.path,
                    app.directorIdDoc?.url || app.directorIdDoc?.path,
                    app.processingStatementDoc?.url || app.processingStatementDoc?.path,
                  ].filter(Boolean).length
                  const isUnderReview = app.applicationStatus === 'under_review'
                  const isApproved = app.applicationStatus === 'approved'

                  return (
                    <tr key={app._id} className="group hover:bg-[#0c1538]/70 border-b border-slate-800/60 transition-all">
                      {/* Company Name */}
                      <td className="px-3.5 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => openReviewModal(app, 'dossier')}
                            className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-950 via-[#0b183f] to-purple-950/80 border border-cyan-400/40 flex items-center justify-center font-black text-[11px] text-cyan-300 shadow-[0_0_10px_rgba(0,240,255,0.2)] shrink-0 transition-all cursor-pointer"
                            title="Open Dossier"
                          >
                            {getInitials(app.legalName)}
                          </button>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => openReviewModal(app, 'dossier')}
                              className="text-left group/name block cursor-pointer"
                              title="Click to view full merchant dossier"
                            >
                              <div className="font-bold text-white text-xs group-hover/name:text-cyan-300 transition-colors truncate max-w-[130px]">
                                {app.legalName || 'Unnamed Entity'}
                              </div>
                            </button>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              {app.refId && (
                                <button
                                  type="button"
                                  onClick={(e) => handleCopyRefId(e, app.refId!)}
                                  className="font-mono text-[9px] text-cyan-300/90 bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/30 px-1 py-0.2 rounded flex items-center gap-1 cursor-pointer"
                                  title="Click to copy Reference ID"
                                >
                                  <span>{app.refId}</span>
                                  {copiedRefId === app.refId ? (
                                    <Check className="h-2.5 w-2.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="h-2.5 w-2.5 opacity-60 hover:opacity-100" />
                                  )}
                                </button>
                              )}
                              <span className="text-[10px] text-slate-400 capitalize truncate max-w-[80px]">
                                {app.industry?.replace('-', ' ') || 'General'}
                              </span>
                              {app.lastMerchantMessageAt && (
                                <span
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium bg-cyan-500/10 text-cyan-300 border border-cyan-500/30"
                                  title={`Last merchant message: ${formatMessageDateTime(app.lastMerchantMessageAt)}`}
                                >
                                  Msg · {formatMessageDateTime(app.lastMerchantMessageAt)}
                                </span>
                              )}
                              {isSuperAdmin && renderBridgeBadge(app)}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Contact */}
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-200 text-xs truncate max-w-[140px]">{app.fullName || 'Unknown Contact'}</div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                          <Mail className="h-2.5 w-2.5 text-cyan-400/70 shrink-0" />
                          <span className="truncate max-w-[130px]" title={app.businessEmail}>{app.businessEmail}</span>
                        </div>
                        {app.phone && (
                          <div className="text-[9px] text-slate-500 font-mono mt-0.5">{app.phone}</div>
                        )}
                      </td>

                      {/* Volume */}
                      <td className="px-2.5 py-3 whitespace-nowrap">
                        <div className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-cyan-950/50 border border-cyan-500/30 text-white font-bold text-[11px]">
                          {app.monthlyVolume === 'under-10k' ? '< $10k' : (app.monthlyVolume?.replace('-', ' ') || 'Not Specified')}
                        </div>
                        <div className="text-[9px] text-slate-400 mt-0.5 truncate max-w-[100px]">
                          <span className="text-slate-500">Proc:</span> {app.currentProcessor || 'None'}
                        </div>
                      </td>

                      {/* Documents */}
                      <td className="px-2.5 py-3 whitespace-nowrap">
                        {uploadedDocsCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => openReviewModal(app, 'documents')}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/50 hover:bg-emerald-500/25 cursor-pointer transition-all shadow-[0_0_8px_rgba(16,185,129,0.2)]"
                            title="Inspect KYC documents"
                          >
                            <FileCheck className="h-3 w-3 text-emerald-400" />
                            <span>{uploadedDocsCount}/3 Verified</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openReviewModal(app, 'documents')}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold text-amber-300/90 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 cursor-pointer transition-all"
                            title="Pending Documents"
                          >
                            <Clock className="h-3 w-3 text-amber-400" />
                            <span>Pending Docs</span>
                          </button>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-2.5 py-3 whitespace-nowrap">
                        {app.liveActivationRequest?.status === 'pending' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-amber-300 bg-amber-500/20 border border-amber-400/80 shadow-[0_0_10px_rgba(251,191,36,0.35)] animate-pulse">
                            <Zap className="h-2.5 w-2.5 text-amber-400 fill-current" />
                            <span>Live Requested ⚡</span>
                          </span>
                        )}
                        {app.cryptoPayment?.status === 'pending' &&
                          Boolean(app.cryptoPayment.txHash?.trim() || app.cryptoPayment.currency || app.cryptoPayment.submittedAt) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-fuchsia-300 bg-fuchsia-500/20 border border-fuchsia-400/80 shadow-[0_0_10px_rgba(217,70,239,0.35)] animate-pulse">
                            <span>Crypto Pending 🪙</span>
                          </span>
                        )}
                        {isUnderReview && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/70 shadow-[0_0_8px_rgba(251,191,36,0.2)]">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                            <span>Under Review</span>
                          </span>
                        )}
                        {isApproved && app.accountMode === 'trial' && app.trial?.status === 'active' && app.liveActivationRequest?.status !== 'pending' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400/70 shadow-[0_0_8px_rgba(0,240,255,0.25)]">
                            <Clock className="h-2.5 w-2.5 text-cyan-400 animate-pulse" />
                            <span>24h Trial</span>
                          </span>
                        )}
                        {isApproved && app.accountMode === 'trial' && app.trial?.status === 'expired' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/70">
                            <Clock className="h-2.5 w-2.5 text-amber-400" />
                            <span>Trial Expired</span>
                          </span>
                        )}
                        {isApproved && app.accountMode === 'suspended' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-rose-300 bg-rose-500/15 border border-rose-400/70">
                            <X className="h-2.5 w-2.5 stroke-[2.5]" />
                            <span>Disabled</span>
                          </span>
                        )}
                        {isApproved && app.accountMode !== 'suspended' && (app.accountMode === 'live' || !app.accountMode || app.trial?.status === 'converted') && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/70 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                            <span>Live Active</span>
                          </span>
                        )}
                        {app.applicationStatus === 'rejected' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-rose-300 bg-rose-500/15 border border-rose-400/70">
                            <X className="h-2.5 w-2.5 stroke-[2.5]" />
                            <span>Declined</span>
                          </span>
                        )}
                        {(app.applicationStatus === 'draft' || !app.applicationStatus) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-slate-400 bg-slate-500/10 border border-slate-400/40">
                            <span>Draft</span>
                          </span>
                        )}
                        {isSuperAdmin && isApproved && (() => {
                          const isSetupPaid = Boolean(app.resolvedSetupFeePaid ?? app.setupFeePaid)
                          const paidAmt = Number(app.resolvedSetupFeeAmount ?? app.setupFeeAmount ?? 0)
                          return (
                            <div className="mt-1">
                              <button
                                type="button"
                                onClick={() => openReviewModal(app, 'dossier')}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border cursor-pointer transition-colors ${
                                  isSetupPaid
                                    ? 'text-emerald-300 bg-emerald-500/10 border-emerald-400/40 hover:bg-emerald-500/20'
                                    : 'text-amber-300 bg-amber-500/10 border-amber-400/40 hover:bg-amber-500/20'
                                }`}
                                title="Click to toggle Setup Fee Paid / Unpaid or generate custom Stripe link"
                              >
                                <span>{isSetupPaid ? `Setup Paid ($${paidAmt.toLocaleString('en-US')})` : 'Setup Unpaid'}</span>
                              </button>
                            </div>
                          )
                        })()}
                      </td>

                      {/* Offer Status */}
                      <td className="px-2.5 py-3 whitespace-nowrap">
                        {app.offer?.isAvailable ? (
                          app.offer.accepted ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400/50 shadow-[0_0_8px_rgba(0,240,255,0.2)]">
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                              <span>Accepted ({app.offer.rate || 'Live'})</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-purple-300 bg-purple-500/15 border border-purple-400/50 shadow-[0_0_8px_rgba(217,70,239,0.2)]">
                              <Tag className="h-2.5 w-2.5" />
                              <span>Offer Sent</span>
                            </span>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold text-slate-400 bg-slate-800/60 border border-slate-700/60">
                            <Clock className="h-2.5 w-2.5 text-amber-400/70" />
                            <span>No Offer</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-3 py-2.5 text-right whitespace-nowrap sticky right-0 z-10 bg-[#060b20] group-hover:bg-[#0c1538] shadow-[-10px_0_15px_rgba(4,8,26,0.95)] border-l border-slate-700/60 transition-colors">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openMessageModal(app)}
                            className="relative p-1.5 rounded-lg bg-[#081335] hover:bg-[#0e2158] border border-cyan-400/50 text-cyan-300 hover:text-white cursor-pointer transition-all"
                            title={app.unreadMessagesCount ? `${app.unreadMessagesCount} unread message(s)` : "Direct Message"}
                          >
                            <MessageSquare className="h-3.5 w-3.5 text-cyan-400" />
                            {Boolean(app.unreadMessagesCount && app.unreadMessagesCount > 0) && (
                              <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-rose-500 text-white font-black text-[9px] shadow-[0_0_8px_rgba(244,63,94,1)] animate-pulse">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                <span className="relative">{app.unreadMessagesCount}</span>
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => openReviewModal(app)}
                            className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-purple-700 via-fuchsia-600 to-purple-700 hover:brightness-110 text-white font-bold text-xs shadow-[0_0_12px_rgba(217,70,239,0.5)] cursor-pointer transition-all inline-flex items-center gap-1"
                            title="Review Dossier & Send Offer"
                          >
                            <FileText className="h-3 w-3 text-fuchsia-200" />
                            <span>Review</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeletingApp(app)}
                            className="p-1.5 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/40 text-rose-300 hover:text-white cursor-pointer transition-all"
                            title="Delete Merchant"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-400" />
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

      {/* MOBILE & TABLET CARDS (< 1024px) */}
      <div className="block lg:hidden w-full max-w-full min-w-0 space-y-3.5">
        {applications.length === 0 ? (
          <div className="rounded-3xl bg-[#060b20]/90 border border-slate-700/60 p-8 text-center text-slate-400 text-xs w-full min-w-0">
            {loading ? 'Loading applications from database...' : 'No merchant applications found.'}
          </div>
        ) : (
          applications.map((app) => {
            const uploadedDocsCount = [
              app.businessRegDoc?.url || app.businessRegDoc?.path,
              app.directorIdDoc?.url || app.directorIdDoc?.path,
              app.processingStatementDoc?.url || app.processingStatementDoc?.path,
            ].filter(Boolean).length
            const isUnderReview = app.applicationStatus === 'under_review'
            const isApproved = app.applicationStatus === 'approved'

            return (
              <div
                key={`mobile-${app._id}`}
                className="w-full min-w-0 overflow-hidden rounded-2xl bg-[#060b20]/95 border border-slate-700/80 p-3.5 sm:p-5 shadow-[0_0_15px_rgba(0,0,0,0.4)] space-y-3.5"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-950 via-[#0b183f] to-purple-950/80 border border-cyan-400/50 flex items-center justify-center font-black text-sm text-cyan-300 shrink-0">
                      {getInitials(app.legalName)}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-white text-sm truncate">
                        {app.legalName || 'Unnamed Entity'}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        {app.refId && (
                          <button
                            type="button"
                            onClick={(e) => handleCopyRefId(e, app.refId!)}
                            className="font-mono text-[9px] text-cyan-300/90 bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-500/30 px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer"
                          >
                            <span>{app.refId}</span>
                            {copiedRefId === app.refId ? (
                              <Check className="h-2.5 w-2.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-2.5 w-2.5 opacity-60" />
                            )}
                          </button>
                        )}
                        <span className="text-[10px] text-slate-400 capitalize">
                          {app.industry?.replace('-', ' ') || 'General Business'}
                        </span>
                        {isSuperAdmin && renderBridgeBadge(app)}
                      </div>
                    </div>
                  </div>

                  {/* Status */}
                  <div className="shrink-0">
                    {app.liveActivationRequest?.status === 'pending' && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold text-amber-300 bg-amber-500/20 border border-amber-400/80 shadow-[0_0_10px_rgba(251,191,36,0.35)] animate-pulse">
                        <Zap className="h-3 w-3 text-amber-400 fill-current" />
                        <span>Live Requested ⚡</span>
                      </span>
                    )}
                    {app.cryptoPayment?.status === 'pending' &&
                      Boolean(app.cryptoPayment.txHash?.trim() || app.cryptoPayment.currency || app.cryptoPayment.submittedAt) && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold text-fuchsia-300 bg-fuchsia-500/20 border border-fuchsia-400/80 shadow-[0_0_10px_rgba(217,70,239,0.35)] animate-pulse">
                        <span>Crypto Pending 🪙</span>
                      </span>
                    )}
                    {isUnderReview && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/70">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                        <span>Under Review</span>
                      </span>
                    )}
                    {isApproved && app.accountMode === 'trial' && app.trial?.status === 'active' && app.liveActivationRequest?.status !== 'pending' && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400/70">
                        <Clock className="h-3 w-3 text-cyan-400 animate-pulse" />
                        <span>24h Trial</span>
                      </span>
                    )}
                    {isApproved && app.accountMode === 'trial' && app.trial?.status === 'expired' && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/70">
                        <Clock className="h-3 w-3 text-amber-400" />
                        <span>Trial Expired</span>
                      </span>
                    )}
                    {isApproved && app.accountMode === 'suspended' && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold text-rose-300 bg-rose-500/15 border border-rose-400/70">
                        <X className="h-3 w-3 stroke-[2.5]" />
                        <span>Disabled</span>
                      </span>
                    )}
                    {isApproved && app.accountMode !== 'suspended' && (app.accountMode === 'live' || !app.accountMode || app.trial?.status === 'converted') && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/70">
                        <Check className="h-3 w-3 stroke-[3]" />
                        <span>Live Active</span>
                      </span>
                    )}
                    {app.applicationStatus === 'rejected' && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold text-rose-300 bg-rose-500/15 border border-rose-400/70">
                        <X className="h-3 w-3 stroke-[2.5]" />
                        <span>Declined</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-[#091332]/60 border border-slate-800 text-xs">
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Contact</div>
                    <div className="font-semibold text-slate-200 mt-0.5 truncate">{app.fullName || 'N/A'}</div>
                    <div className="text-[11px] text-cyan-400/80 truncate mt-0.5">{app.businessEmail}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Est. Volume</div>
                    <div className="font-bold text-white mt-0.5">
                      {app.monthlyVolume === 'under-10k' ? '< $10k / mo' : (app.monthlyVolume?.replace('-', ' ') || 'Not Specified')}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">KYC Verification</div>
                    <div className="mt-1">
                      {uploadedDocsCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => openReviewModal(app, 'documents')}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/50"
                        >
                          <FileCheck className="h-3 w-3 text-emerald-400" />
                          <span>{uploadedDocsCount}/3 Verified</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openReviewModal(app, 'documents')}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold text-amber-300/90 bg-amber-500/10 border border-amber-500/30"
                        >
                          <Clock className="h-3 w-3 text-amber-400" />
                          <span>Pending Docs</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase font-semibold">Offer Status</div>
                    <div className="mt-1">
                      {app.offer?.isAvailable ? (
                        app.offer.accepted ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400/50">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                            <span>Accepted</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-purple-300 bg-purple-500/15 border border-purple-400/50">
                            <Tag className="h-2.5 w-2.5" />
                            <span>Offer Sent</span>
                          </span>
                        )
                      ) : (
                        <span className="text-[10px] text-slate-400">No Offer Sent</span>
                      )}
                      {app.hideOfferAndLedger && (
                        <span className="ms-1.5 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/50">
                          Hidden View
                        </span>
                      )}
                      {isSuperAdmin && isApproved && (() => {
                        const isSetupPaid = Boolean(app.resolvedSetupFeePaid ?? app.setupFeePaid)
                        const paidAmt = Number(app.resolvedSetupFeeAmount ?? app.setupFeeAmount ?? 0)
                        return (
                          <span
                            className={`ms-1.5 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isSetupPaid
                                ? 'text-emerald-300 bg-emerald-500/10 border-emerald-400/40'
                                : 'text-amber-300 bg-amber-500/10 border-amber-400/40'
                            }`}
                          >
                            {isSetupPaid ? `Setup Paid ($${paidAmt.toLocaleString('en-US')})` : 'Setup Unpaid'}
                          </span>
                        )
                      })()}
                    </div>
                  </div>
                </div>

                {/* Mobile Actions Toolbar */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openMessageModal(app)}
                    className={`relative flex-1 py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      Boolean(app.unreadMessagesCount && app.unreadMessagesCount > 0)
                        ? 'bg-rose-950/60 border-rose-500 text-rose-200 shadow-[0_0_15px_rgba(244,63,94,0.4)] animate-pulse'
                        : 'bg-[#09153a] hover:bg-[#0f215c] border-cyan-400/50 text-cyan-300'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Message</span>
                    {Boolean(app.unreadMessagesCount && app.unreadMessagesCount > 0) && (
                      <span className="relative flex items-center justify-center ml-1">
                        <span className="animate-ping absolute inline-flex h-3 w-3 rounded-full bg-rose-400 opacity-75"></span>
                        <span className="relative h-4 min-w-4 px-1 rounded-full bg-rose-500 text-white font-black text-[9px] flex items-center justify-center shadow-[0_0_8px_rgba(244,63,94,1)]">
                          {app.unreadMessagesCount}
                        </span>
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openReviewModal(app)}
                    className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-purple-700 via-fuchsia-600 to-purple-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-[0_0_12px_rgba(217,70,239,0.5)]"
                  >
                    <FileText className="h-3.5 w-3.5 text-fuchsia-200" />
                    <span>Review & Offer</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeletingApp(app)}
                    className="p-2 rounded-xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/40 text-rose-300 hover:text-white cursor-pointer transition-all"
                    title="Delete Merchant"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* SECTION 4.5: DYNAMIC PAGINATION & VIEW CONTROLS */}
      <PaginationBar
        page={pagination.page}
        pageSize={pageSize}
        total={pagination.total}
        totalPages={pagination.totalPages}
        loading={loading}
        itemLabel="applications"
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />

      {/* Review Modal */}
      <ApplicationReviewModal
        isOpen={Boolean(selectedApp)}
        app={selectedApp}
        initialTab={reviewInitialTab}
        onClose={() => setSelectedApp(null)}
        onOpenDocViewer={(doc) => setPreviewKycDoc(doc)}
        onOpenMessageModal={(app, defaultMsg) => openMessageModal(app, defaultMsg)}
        onDecision={handleDecision}
        onExtendTrial={handleExtendTrial}
        onConvertToLive={handleConvertToLive}
        onToggleSuspension={handleToggleSuspension}
        onRequestLiveActivation={handleRequestLiveActivation}
        onRejectLiveActivation={handleRejectLiveActivation}
        onVerifyCryptoPayment={handleVerifyCryptoPayment}
        onOpenArxoCryptoModal={(mode) =>
          selectedApp &&
          setArxoCryptoModal({
            isOpen: true,
            merchantId: selectedApp._id,
            merchantRefId: selectedApp.refId,
            merchantLegalName: selectedApp.legalName || selectedApp.fullName,
            mode,
          })
        }
        isSuperAdmin={isSuperAdmin}
        onSubmitOffer={handleSubmitOffer}
        onRevokeOffer={handleRevokeOffer}
        onVisibilitySaved={(hideOfferAndLedger) => {
          setSelectedApp((prev) => (prev ? { ...prev, hideOfferAndLedger } : prev))
          setApplications((prev) =>
            prev.map((a) =>
              selectedApp && a._id === selectedApp._id ? { ...a, hideOfferAndLedger } : a
            )
          )
        }}
        onSetupFeeUpdated={(data) => {
          setSelectedApp((prev) =>
            prev
              ? {
                  ...prev,
                  setupFeePaid: data.setupFeePaid,
                  setupFeeAmount: data.setupFeeAmount,
                  setupPaidAt: data.setupPaidAt,
                  setupStatus: data.setupStatus,
                  resolvedSetupFeePaid: data.resolvedSetupFeePaid,
                  resolvedSetupFeeAmount: data.resolvedSetupFeeAmount,
                }
              : prev
          )
          setApplications((prev) =>
            prev.map((a) =>
              selectedApp && a._id === selectedApp._id
                ? {
                    ...a,
                    setupFeePaid: data.setupFeePaid,
                    setupFeeAmount: data.setupFeeAmount,
                    setupPaidAt: data.setupPaidAt,
                    setupStatus: data.setupStatus,
                    resolvedSetupFeePaid: data.resolvedSetupFeePaid,
                    resolvedSetupFeeAmount: data.resolvedSetupFeeAmount,
                  }
                : a
            )
          )
          window.dispatchEvent(new CustomEvent('pgx_super_analytics_refresh'))
        }}
        onGatewaySaved={(savedData) => {
          setSelectedApp((prev) =>
            prev
              ? {
                  ...prev,
                  assignedBridge: savedData.assignedBridge,
                  gatewayConfigs: savedData.gatewayConfigs,
                  ...(savedData.offer ? { offer: savedData.offer } : {}),
                }
              : prev
          )
          setApplications((prev) =>
            prev.map((a) =>
              selectedApp && a._id === selectedApp._id
                ? {
                    ...a,
                    assignedBridge: savedData.assignedBridge,
                    gatewayConfigs: savedData.gatewayConfigs,
                    ...(savedData.offer ? { offer: savedData.offer } : {}),
                  }
                : a
            )
          )
          if (savedData.offer) {
            if (savedData.offer.rate) setOfferRate(savedData.offer.rate)
            if (savedData.offer.settlement) setOfferSettlement(savedData.offer.settlement)
            if (savedData.offer.reserve) setOfferReserve(savedData.offer.reserve)
          }
        }}
        reviewLoading={reviewLoading}
        offerRate={offerRate}
        setOfferRate={setOfferRate}
        offerVolume={offerVolume}
        setOfferVolume={setOfferVolume}
        offerSettlement={offerSettlement}
        setOfferSettlement={setOfferSettlement}
        offerReserve={offerReserve}
        setOfferReserve={setOfferReserve}
        offerSetupFee={offerSetupFee}
        setOfferSetupFee={setOfferSetupFee}
        offerMonthlyFee={offerMonthlyFee}
        setOfferMonthlyFee={setOfferMonthlyFee}
        reviewNotes={reviewNotes}
        setReviewNotes={setReviewNotes}
      />

      {/* Document Viewer Modal */}
      <DocumentViewerModal
        isOpen={Boolean(previewKycDoc)}
        activeDoc={previewKycDoc}
        allDocs={previewKycDoc ? [previewKycDoc] : []}
        onClose={() => setPreviewKycDoc(null)}
      />

      {/* Arxopay Wholesale Crypto Payment Modal ($499 Go Live or $499 Monthly) */}
      <ArxopayCryptoPaymentModal
        isOpen={arxoCryptoModal.isOpen}
        onClose={() => setArxoCryptoModal((prev) => ({ ...prev, isOpen: false }))}
        merchantId={arxoCryptoModal.merchantId}
        merchantRefId={arxoCryptoModal.merchantRefId}
        merchantLegalName={arxoCryptoModal.merchantLegalName}
        mode={arxoCryptoModal.mode}
        onSuccess={() => {
          showToast(
            'Crypto Payment Submitted! 🚀',
            arxoCryptoModal.mode === 'golive'
              ? 'Wholesale $1,499 setup fee submitted with TxID. Live activation request pending review.'
              : 'Wholesale $499 monthly maintenance submitted with TxID.',
            'success'
          )
          setSelectedApp(null)
          fetchData()
        }}
      />

      {/* Real-Time Message Modal */}
      {messagingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-lg rounded-3xl bg-[#060b20] border border-cyan-400/50 shadow-[0_0_30px_rgba(0,240,255,0.25)] p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-cyan-500/20">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-cyan-400" />
                <h3 className="text-sm font-bold text-white">
                  Message: {messagingApp.legalName || messagingApp.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMessagingApp(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Message Thread */}
            <div className="h-48 overflow-y-auto space-y-2 p-3 rounded-2xl bg-[#030614] border border-cyan-500/10 text-xs">
              {loadingMessages ? (
                <div className="text-center text-slate-500 py-10 flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                  <span>Loading message thread...</span>
                </div>
              ) : messageHistory.length === 0 ? (
                <div className="text-center text-slate-500 py-10">
                  No prior messages. Send a message to initiate communication.
                </div>
              ) : (
                messageHistory.map((m) => {
                  const isStaff = m.senderRole === 'admin' || m.senderRole === 'system'
                  return (
                    <div
                      key={m._id}
                      className={`p-2.5 rounded-xl max-w-[85%] space-y-1 ${
                        isStaff
                          ? 'ml-auto bg-purple-900/40 border border-purple-500/30 text-white'
                          : 'mr-auto bg-slate-800/60 border border-slate-700/60 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[9px] font-mono opacity-75">
                        <span>{m.senderName || (m.senderRole === 'admin' ? 'Underwriter' : 'Merchant')}</span>
                        <span>{formatMessageDateTime(m.createdAt)}</span>
                      </div>
                      {m.title && (
                        <div className="text-[11px] font-bold text-cyan-200/90">{m.title}</div>
                      )}
                      <div>{m.content}</div>
                      {isStaff && (
                        <div className="flex justify-end pt-0.5">
                          <MessageDeliveryBadge
                            deliveredAt={m.deliveredAt}
                            isSeen={Boolean(m.isRead)}
                            seenAt={m.readAt}
                          />
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>

            {/* Input & Send */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newMessageText}
                onChange={(e) => setNewMessageText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendMessage()
                }}
                placeholder="Type real-time message to merchant..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-cyan-500/30 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                onClick={handleSendMessage}
                disabled={sendingMessage || !newMessageText.trim()}
                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:brightness-110 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all"
              >
                {sendingMessage ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>Send</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="w-full max-w-md rounded-3xl bg-[#060b20] border border-rose-500/40 p-6 space-y-4 shadow-[0_0_30px_rgba(244,63,94,0.3)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400 shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Permanently Delete Merchant?</h3>
                <p className="text-[11px] text-slate-400">
                  This action is irreversible. All test data and settings will be permanently wiped.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs space-y-1">
              <div className="text-white font-bold">{deletingApp.legalName || deletingApp.fullName}</div>
              <div className="text-slate-400 font-mono text-[10px]">{deletingApp.businessEmail}</div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeletingApp(null)}
                className="px-4 py-2 rounded-xl border border-slate-700 bg-slate-900 text-slate-300 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow-[0_0_12px_rgba(239,68,68,0.4)] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                <span>Confirm Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
