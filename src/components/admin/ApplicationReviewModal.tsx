import { useState, useEffect, useRef } from 'react'
import {
  Building2,
  Globe,
  Mail,
  Phone,
  CreditCard,
  FileText,
  CheckCircle2,
  AlertCircle,
  X,
  ExternalLink,
  Download,
  Eye,
  Tag,
  Loader2,
  Copy,
  Check,
  ShieldCheck,
  Clock,
  Server,
  Code,
  Calendar,
  MessageSquare,
  HardDrive,
  FileCheck,
  Zap,
  Coins,
  Landmark,
  Link2,
  Ban,
  Power,
} from 'lucide-react'
import {
  adminApi,
  type ApplicationItem,
  type BridgeProfileType,
  type MerchantGatewayConfigs,
  type MerchantPayoutSourcesResponse,
  type PayoutSourcePool,
} from '@/lib/adminApi'
import type { KycDocumentItem } from './DocumentViewerModal'
import MerchantGatewayConfigCard, { type MerchantGatewayConfigCardHandle } from './MerchantGatewayConfigCard'
import MerchantPayoutStatementModal from './MerchantPayoutStatementModal'
import { isSgxTenant } from '@/lib/utils'

// Helper function to format timestamp in Eastern Time (ET / EST / EDT)
function formatEasternTime(dateInput?: string | Date | null): string {
  if (!dateInput) return ''
  try {
    const d = new Date(dateInput)
    if (isNaN(d.getTime())) return ''
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZoneName: 'short',
    }).format(d)
  } catch {
    return ''
  }
}

function parseOfferSetupFeeNumber(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null
  const str = String(raw).trim()
  if (!str) return null
  const lower = str.toLowerCase()
  if (lower.includes('free') || lower.includes('waived')) return 0
  const cleaned = str.replace(/[^0-9.]/g, '')
  if (!cleaned) return null
  const num = parseFloat(cleaned)
  return isNaN(num) || num < 0 ? null : Math.round(num * 100) / 100
}

interface ApplicationReviewModalProps {
  isOpen: boolean
  app: ApplicationItem | null
  onClose: () => void
  initialTab?: 'dossier' | 'documents' | 'offer'
  onOpenDocViewer: (doc: KycDocumentItem) => void
  onOpenMessageModal: (app: ApplicationItem, defaultMsg?: string) => void
  onDecision: (status: 'approved' | 'rejected', approveMode?: 'trial' | 'live') => Promise<void>
  onExtendTrial?: (id: string, hours?: number) => Promise<void>
  onConvertToLive?: (id: string) => Promise<void>
  onToggleSuspension?: (id: string, suspend: boolean) => Promise<void>
  onRequestLiveActivation?: (id: string, notes?: string) => Promise<void>
  onRejectLiveActivation?: (id: string, reason?: string) => Promise<void>
  onVerifyCryptoPayment?: (id: string, action: 'approve' | 'reject') => Promise<void>
  onOpenArxoCryptoModal?: (mode: 'golive' | 'monthly') => void
  isSuperAdmin?: boolean
  onSubmitOffer: (opts?: { syncGatewayRules?: boolean }) => Promise<void>
  onRevokeOffer: () => Promise<void>
  onGatewaySaved?: (data: {
    assignedBridge: BridgeProfileType
    gatewayConfigs?: MerchantGatewayConfigs
    offer?: ApplicationItem['offer']
  }) => void
  onVisibilitySaved?: (hideOfferAndLedger: boolean) => void
  onSetupFeeUpdated?: (data: {
    setupFeePaid: boolean
    setupFeeAmount: number
    setupPaidAt: string | null
    setupStatus: string
    resolvedSetupFeePaid: boolean
    resolvedSetupFeeAmount: number
  }) => void
  reviewLoading: boolean
  offerRate: string
  setOfferRate: (val: string) => void
  offerVolume: string
  setOfferVolume: (val: string) => void
  offerSettlement: string
  setOfferSettlement: (val: string) => void
  offerReserve: string
  setOfferReserve: (val: string) => void
  offerSetupFee: string
  setOfferSetupFee: (val: string) => void
  offerMonthlyFee: string
  setOfferMonthlyFee: (val: string) => void
  reviewNotes: string
  setReviewNotes: (val: string) => void
}

export default function ApplicationReviewModal({
  isOpen,
  app,
  onClose,
  initialTab = 'dossier',
  onOpenDocViewer,
  onOpenMessageModal,
  onDecision,
  onExtendTrial,
  onConvertToLive,
  onToggleSuspension,
  onRequestLiveActivation,
  onRejectLiveActivation,
  onVerifyCryptoPayment,
  onOpenArxoCryptoModal,
  isSuperAdmin = false,
  onSubmitOffer,
  onRevokeOffer,
  onGatewaySaved,
  onVisibilitySaved,
  onSetupFeeUpdated,
  reviewLoading,
  offerRate,
  setOfferRate,
  offerVolume,
  setOfferVolume,
  offerSettlement,
  setOfferSettlement,
  offerReserve,
  setOfferReserve,
  offerSetupFee,
  setOfferSetupFee,
  offerMonthlyFee,
  setOfferMonthlyFee,
  reviewNotes,
  setReviewNotes,
}: ApplicationReviewModalProps) {
  const isSgx = isSgxTenant({ resellerId: app?.resellerId, refId: app?.refId })
  const [activeTab, setActiveTab] = useState<'dossier' | 'documents' | 'offer'>(initialTab)
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [approvalMode, setApprovalMode] = useState<'trial' | 'live'>('trial')
  const gatewayConfigRef = useRef<MerchantGatewayConfigCardHandle>(null)
  const [editedGatewayAppId, setEditedGatewayAppId] = useState<string | null>(null)
  const gatewayRulesEditedInSession = Boolean(app?._id && editedGatewayAppId === app._id)

  // Bridge Routing & Risk Sharding Profile State
  const [selectedBridge, setSelectedBridge] = useState<BridgeProfileType>(
    app?.assignedBridge || 'marketplace'
  )
  const [visibilityOverride, setVisibilityOverride] = useState<{ id: string; value: boolean } | null>(null)
  const [visibilitySaving, setVisibilitySaving] = useState(false)
  const hideOfferAndLedger =
    app?._id && visibilityOverride?.id === app._id
      ? visibilityOverride.value
      : Boolean(app?.hideOfferAndLedger)

  const handleToggleVisibility = async () => {
    if (!app?._id || visibilitySaving) return
    const nextVal = !hideOfferAndLedger
    setVisibilitySaving(true)
    try {
      await adminApi.updateMerchantVisibility(app._id, nextVal)
      setVisibilityOverride({ id: app._id, value: nextVal })
      onVisibilitySaved?.(nextVal)
    } finally {
      setVisibilitySaving(false)
    }
  }

  const flushGatewayEditsBeforeAction = async (): Promise<{ ok: boolean; savedOrEdited: boolean }> => {
    if (!gatewayConfigRef.current) {
      return { ok: true, savedOrEdited: gatewayRulesEditedInSession }
    }
    const res = await gatewayConfigRef.current.saveIfDirty()
    if (!res.ok) {
      setActiveTab('offer')
      return { ok: false, savedOrEdited: gatewayRulesEditedInSession }
    }
    if (res.saved && app?._id) {
      setEditedGatewayAppId(app._id)
    }
    return { ok: true, savedOrEdited: gatewayRulesEditedInSession || res.saved }
  }

  const handleSafeSubmitOffer = async () => {
    const { ok, savedOrEdited } = await flushGatewayEditsBeforeAction()
    if (!ok) return
    await onSubmitOffer(savedOrEdited ? { syncGatewayRules: false } : undefined)
  }

  const handleSafeDecision = async (status: 'approved' | 'rejected', mode?: 'trial' | 'live') => {
    if (status === 'approved') {
      const { ok } = await flushGatewayEditsBeforeAction()
      if (!ok) return
    }
    await onDecision(status, mode)
  }

  const bridgeDisplayMap: Record<BridgeProfileType, { short: string; full: string }> = {
    marketplace: { short: 'PGX MarketPlace (#1)', full: 'PGX MarketPlace (Stripe #1)' },
    leads: { short: 'PGX Leads (#2)', full: 'PGX Leads (Stripe #2)' },
    '1pay': { short: '1pay.cx Card-to-Crypto (#3)', full: '1pay.cx Card-to-Crypto (#3)' },
    paygate: { short: 'WithoutKYC / PayGate (#4)', full: 'WithoutKYC / PayGate.to (#4)' },
    card2crypto: { short: 'Card2Crypto (#5)', full: 'Card2Crypto (#5)' },
    ultimate: { short: 'PGX Ultimate (#6)', full: 'PGX Ultimate Combined (1pay + PayGate + C2C #6)' },
    zenvora: { short: 'Zenvora Digital (#7)', full: 'Zenvora Digital (Stripe #3)' },
    rotator: { short: 'Stripe Rotator (#8)', full: 'PGX Stripe Rotator (Bridge #8 — Rotating Stripes · Strict 3DS)' },
    payeasy: { short: 'PayEasy Cash App (#9)', full: 'PayEasy Cash App Only (Bridge #9 — US USD)' },
    rotator_auto: { short: 'Stripe Rotator Auto 3DS (#10)', full: 'PGX Stripe Rotator Auto 3DS (Bridge #10 — Automatic 3DS)' },
    leads_auto: { short: 'PGX Leads Auto 3DS (#11)', full: 'PGX Leads Auto 3DS (Bridge #11 — Stripe #2 Only · Auto 3DS)' },
  }

  useEffect(() => {
    if (app?.assignedBridge) {
      setSelectedBridge(app.assignedBridge)
    }
  }, [app?.assignedBridge])

  // Disburse Daily Payout / Settlement State
  const [isPayoutModalOpen, setIsPayoutModalOpen] = useState(false)
  const [isDueStatementOpen, setIsDueStatementOpen] = useState(false)
  const [payoutAmount, setPayoutAmount] = useState('')
  const [payoutMethod, setPayoutMethod] = useState<'crypto_usdc' | 'bank_swift'>('crypto_usdc')
  const [payoutSourcePool, setPayoutSourcePool] = useState<PayoutSourcePool>('general')
  const [payoutSourcesData, setPayoutSourcesData] = useState<MerchantPayoutSourcesResponse | null>(null)
  const [payoutSourcesLoading, setPayoutSourcesLoading] = useState(false)
  const [payoutDestination, setPayoutDestination] = useState('')
  const [payoutReference, setPayoutReference] = useState('')
  const [payoutNotes, setPayoutNotes] = useState('')
  const [useNowPaymentsApi, setUseNowPaymentsApi] = useState(false)
  const [payoutCurrency, setPayoutCurrency] = useState('usdcmatic')
  const [payout2FACode, setPayout2FACode] = useState('')
  const [pendingVerifyBatchId, setPendingVerifyBatchId] = useState<string | null>(null)
  const [payoutSubmitting, setPayoutSubmitting] = useState(false)
  const [payoutSuccessMsg, setPayoutSuccessMsg] = useState<string | null>(null)
  const [payoutErrorMsg, setPayoutErrorMsg] = useState<string | null>(null)

  // Independent Setup Fee Paid/Unpaid & Custom Stripe Link State
  const [setupFeeAmountDraft, setSetupFeeAmountDraft] = useState('499')
  const [setupIncludeCardFee, setSetupIncludeCardFee] = useState(false)
  const [setupStatusSaving, setSetupStatusSaving] = useState(false)
  const [setupLinkGenerating, setSetupLinkGenerating] = useState(false)
  const [generatedSetupLink, setGeneratedSetupLink] = useState<string | null>(null)
  const [generatedSetupTotal, setGeneratedSetupTotal] = useState<number | null>(null)
  const [copiedSetupLink, setCopiedSetupLink] = useState(false)
  const [setupActionError, setSetupActionError] = useState<string | null>(null)
  const [setupActionSuccess, setSetupActionSuccess] = useState<string | null>(null)
  const [monthlyWaived, setMonthlyWaived] = useState(Boolean(app?.subscription?.waived))

  useEffect(() => {
    if (!app) return
    const parsedOfferNum = parseOfferSetupFeeNumber(app.offer?.setupFee)
    const resolvedAmt = app.resolvedSetupFeeAmount ?? app.setupFeeAmount
    const defaultAmt =
      typeof resolvedAmt === 'number' && !isNaN(resolvedAmt) && (resolvedAmt > 0 || parsedOfferNum === 0)
        ? String(resolvedAmt)
        : parsedOfferNum !== null
          ? String(parsedOfferNum)
          : '499'
    setSetupFeeAmountDraft(defaultAmt)
  }, [app?._id, app?.resolvedSetupFeeAmount, app?.setupFeeAmount, app?.offer?.setupFee])

  useEffect(() => {
    if (!app) return
    setMonthlyWaived(Boolean(app.subscription?.waived))
    setGeneratedSetupLink(null)
    setGeneratedSetupTotal(null)
    setSetupActionError(null)
    setSetupActionSuccess(null)
  }, [app?._id])

  const handleDisbursePayout = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!app) return
    const amt = parseFloat(payoutAmount)
    if (isNaN(amt) || amt <= 0) {
      setPayoutErrorMsg('Please enter a valid payout amount.')
      return
    }

    setPayoutSubmitting(true)
    setPayoutErrorMsg(null)
    setPayoutSuccessMsg(null)

    try {
      const res = await adminApi.recordMerchantPayout(app._id, {
        amount: amt,
        method: payoutMethod,
        sourcePool: payoutSourcePool,
        destination: payoutDestination.trim(),
        reference: payoutReference.trim() || (useNowPaymentsApi ? 'NOWPayments Auto Payout' : 'Daily Settlement Deposit'),
        notes: payoutNotes.trim(),
        useNowPayments: payoutMethod === 'crypto_usdc' && useNowPaymentsApi,
        currency: payoutMethod === 'crypto_usdc' && useNowPaymentsApi ? payoutCurrency : undefined,
        verificationCode: payoutMethod === 'crypto_usdc' && useNowPaymentsApi && payout2FACode.trim()
          ? payout2FACode.trim()
          : undefined,
      })

      const respMeta = res as { requires2FAVerification?: boolean; batchId?: string; message?: string }
      if (respMeta.requires2FAVerification && respMeta.batchId) {
        setPendingVerifyBatchId(respMeta.batchId)
        setPayoutSuccessMsg(
          respMeta.message ||
            `Payout batch ${respMeta.batchId} created! Enter your 6-digit NOWPayments 2FA code below to verify.`
        )
        return
      }

      setPayoutSuccessMsg(
        respMeta.message ||
          `Successfully recorded daily deposit of $${amt.toFixed(2)} for ${app.legalName || app.fullName}!`
      )
      setPendingVerifyBatchId(null)
      setPayout2FACode('')
      if (app.balance) {
        app.balance.netBalance = Math.max(0, (app.balance.netBalance || 0) - amt)
      }
      setTimeout(() => {
        setIsPayoutModalOpen(false)
        setPayoutSuccessMsg(null)
      }, 2000)
    } catch (err: unknown) {
      setPayoutErrorMsg(err instanceof Error ? err.message : 'Failed to record payout.')
    } finally {
      setPayoutSubmitting(false)
    }
  }

  const handleVerifyPendingBatch = async () => {
    if (!pendingVerifyBatchId || !payout2FACode.trim()) {
      setPayoutErrorMsg('Enter your 6-digit NOWPayments 2FA verification code.')
      return
    }
    setPayoutSubmitting(true)
    setPayoutErrorMsg(null)
    try {
      await adminApi.verifyNowPaymentsPayout(pendingVerifyBatchId, payout2FACode.trim())
      setPayoutSuccessMsg(`Batch ${pendingVerifyBatchId} verified and dispatched via NOWPayments!`)
      setPendingVerifyBatchId(null)
      setPayout2FACode('')
      setTimeout(() => {
        setIsPayoutModalOpen(false)
        setPayoutSuccessMsg(null)
      }, 2000)
    } catch (err: unknown) {
      setPayoutErrorMsg(err instanceof Error ? err.message : '2FA verification failed.')
    } finally {
      setPayoutSubmitting(false)
    }
  }

  // Reset tab when modal opens or initialTab changes
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab)
    }
  }, [isOpen, initialTab])

  // ESC key handler
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen || !app) return null

  // Copy helper with feedback
  const handleCopy = (text: string, fieldId: string) => {
    navigator.clipboard.writeText(text)
    setCopiedField(fieldId)
    setTimeout(() => setCopiedField(null), 2000)
  }

  // Build document list for this application
  const kycDocs: KycDocumentItem[] = [
    {
      id: 'businessReg',
      title: 'Business Registration Document',
      category: 'Business Registration',
      fileName: app.businessRegDoc?.name,
      fileSize: app.businessRegDoc?.size,
      fileUrl: app.businessRegDoc?.url || app.businessRegDoc?.path,
      uploadedAt: app.businessRegDoc?.uploadedAt,
    },
    {
      id: 'directorId',
      title: 'Director / Owner Government ID',
      category: 'Director ID',
      fileName: app.directorIdDoc?.name,
      fileSize: app.directorIdDoc?.size,
      fileUrl: app.directorIdDoc?.url || app.directorIdDoc?.path,
      uploadedAt: app.directorIdDoc?.uploadedAt,
    },
    {
      id: 'processingStatement',
      title: 'Processing Statements (3 Months)',
      category: 'Processing Statements',
      fileName: app.processingStatementDoc?.name,
      fileSize: app.processingStatementDoc?.size,
      fileUrl: app.processingStatementDoc?.url || app.processingStatementDoc?.path,
      uploadedAt: app.processingStatementDoc?.uploadedAt,
    },
  ]

  const uploadedDocsCount = kycDocs.filter((d) => Boolean(d.fileUrl)).length

  // Helper to trigger direct download
  const downloadDocument = async (doc: KycDocumentItem) => {
    if (!doc.fileUrl) return
    const isCloudinaryPdf = doc.fileUrl.includes('res.cloudinary.com') && doc.fileUrl.toLowerCase().includes('.pdf')
    const targetUrl = isCloudinaryPdf ? doc.fileUrl.replace(/\.pdf(?:\?.*)?$/i, '.jpg') : doc.fileUrl

    try {
      const response = await fetch(targetUrl)
      const blob = await response.blob()
      const blobUrl = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = blobUrl
      const baseName = (doc.fileName || doc.title).replace(/\.[^/.]+$/, '')
      a.download = isCloudinaryPdf ? `${baseName}.jpg` : doc.fileName || `${baseName}.jpg`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      window.URL.revokeObjectURL(blobUrl)
    } catch {
      window.open(targetUrl, '_blank')
    }
  }

  // Normalized website url
  const rawWebsite = app.website || app.websiteDomain
  const websiteUrl = rawWebsite
    ? rawWebsite.startsWith('http://') || rawWebsite.startsWith('https://')
      ? rawWebsite
      : `https://${rawWebsite}`
    : null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-5 bg-black/85 backdrop-blur-md animate-fade-in overflow-y-auto">
      <div className="w-full max-w-5xl xl:max-w-6xl rounded-2xl sm:rounded-3xl bg-[#060b20] border-[1.5px] border-cyan-400 shadow-[0_0_50px_rgba(0,240,255,0.4)] flex flex-col max-h-[94vh] sm:max-h-[92vh] overflow-hidden my-auto">
        
        {/* Top Header Banner */}
        <div className="px-3 sm:px-6 py-2.5 sm:py-3.5 border-b border-cyan-500/20 bg-gradient-to-r from-[#040819] via-[#091538] to-[#040819] shrink-0">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-cyan-500/10 border border-cyan-400/50 flex items-center justify-center text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.25)] shrink-0">
                <Building2 className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-lg font-black text-white tracking-tight truncate max-w-[150px] xs:max-w-[220px] sm:max-w-none">
                    {app.legalName || app.fullName}
                  </h2>
                  {app.refId && (
                    <button
                      type="button"
                      onClick={() => handleCopy(app.refId || '', 'refId')}
                      className="inline-flex items-center gap-1 font-mono text-[10px] text-cyan-300 bg-cyan-950/70 border border-cyan-500/40 px-1.5 sm:px-2 py-0.5 rounded-full font-bold hover:bg-cyan-900/50 transition-colors cursor-pointer shrink-0"
                      title="Click to copy Ref ID"
                    >
                      <span>{app.refId}</span>
                      {copiedField === 'refId' ? <Check className="h-2.5 w-2.5 text-emerald-400" /> : <Copy className="h-2.5 w-2.5" />}
                    </button>
                  )}
                  <span className="text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 shrink-0">
                    Tenant: {app.resellerId || 'admin_root'}
                  </span>
                </div>
                <p className="text-[10px] sm:text-xs text-slate-400 flex items-center gap-1.5 sm:gap-2 mt-0.5 flex-wrap">
                  <span className="truncate max-w-[120px] xs:max-w-none">ID: <span className="font-mono text-cyan-300">{app._id}</span></span>
                  <span className="hidden xs:inline">•</span>
                  <span className="hidden xs:inline">{new Date(app.createdAt).toLocaleDateString()}</span>
                  <span>•</span>
                  <span className="capitalize text-slate-300 truncate">
                    Industry: <strong className="text-cyan-300">{app.industry?.replace('-', ' ') || 'General Business'}</strong>
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {/* Application Status Pill */}
              {app.accountMode === 'suspended' && app.applicationStatus !== 'rejected' && (
                <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold text-rose-300 bg-rose-500/15 border border-rose-400 shadow-[0_0_10px_rgba(244,63,94,0.3)] flex items-center gap-1">
                  <Ban className="h-3 w-3" />
                  <span>Disabled</span>
                </span>
              )}
              {app.applicationStatus === 'approved' && app.accountMode !== 'suspended' && (
                <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.3)] flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  <span className="hidden xs:inline">Approved Active</span><span className="xs:hidden">Approved</span>
                </span>
              )}
              {app.applicationStatus === 'under_review' && (
                <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400 shadow-[0_0_10px_rgba(0,240,255,0.3)] flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  <span className="hidden xs:inline">Under Review</span><span className="xs:hidden">Review</span>
                </span>
              )}
              {app.applicationStatus === 'rejected' && (
                <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold text-red-300 bg-red-500/15 border border-red-400 shadow-[0_0_10px_rgba(239,68,68,0.3)] flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  Declined
                </span>
              )}
              {app.applicationStatus === 'draft' && (
                <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold text-slate-400 bg-slate-800 border border-slate-700">
                  Draft
                </span>
              )}

              <button
                type="button"
                onClick={() => onOpenMessageModal(app)}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl bg-cyan-950/70 border border-cyan-400/40 text-cyan-300 hover:text-white hover:bg-cyan-900/60 shadow-[0_0_10px_rgba(0,240,255,0.2)] text-[10px] sm:text-xs font-bold transition-all cursor-pointer shrink-0"
                title="Send Real-Time Message to Merchant"
              >
                <MessageSquare className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-cyan-400" />
                <span className="hidden xs:inline">Message</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="text-slate-400 hover:text-white p-1 sm:p-1.5 rounded-xl hover:bg-slate-800/60 transition-colors cursor-pointer"
                title="Close Underwriting Window (Esc)"
              >
                <X className="h-4 w-4 sm:h-5 sm:w-5" />
              </button>
            </div>
          </div>

          {/* Underwriting Navigation Tabs */}
          <div className="flex items-center gap-1.5 sm:gap-2 mt-2 sm:mt-2.5 pt-2 border-t border-cyan-500/15 overflow-x-auto no-scrollbar scrollbar-none">
            <button
              type="button"
              onClick={() => setActiveTab('dossier')}
              className={`px-3 sm:px-4 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer shrink-0 ${
                activeTab === 'dossier'
                  ? 'bg-cyan-500/20 border border-cyan-400 text-cyan-200 shadow-[0_0_12px_rgba(0,240,255,0.3)]'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/40 border border-transparent'
              }`}
            >
              <FileCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-cyan-400" />
              <span className="hidden xs:inline">Merchant Profile &</span> Dossier
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('documents')}
              className={`px-3 sm:px-4 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer shrink-0 ${
                activeTab === 'documents'
                  ? 'bg-cyan-500/20 border border-cyan-400 text-cyan-200 shadow-[0_0_12px_rgba(0,240,255,0.3)]'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/40 border border-transparent'
              }`}
            >
              <FileText className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-cyan-400" />
              <span>KYC Docs</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[9px] sm:text-[10px] font-bold ${
                  uploadedDocsCount > 0
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                }`}
              >
                {uploadedDocsCount}/3
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('offer')}
              className={`px-3 sm:px-4 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all flex items-center gap-1.5 sm:gap-2 cursor-pointer shrink-0 ${
                activeTab === 'offer'
                  ? 'bg-fuchsia-500/20 border border-fuchsia-400 text-fuchsia-200 shadow-[0_0_12px_rgba(217,70,239,0.3)]'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/40 border border-transparent'
              }`}
            >
              <Tag className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-fuchsia-400" />
              <span className="xs:hidden">Decision & Offer</span>
              <span className="hidden xs:inline">Underwriting Decision & Offer</span>
              {app.offer?.isAvailable && (
                <span className="w-2 h-2 rounded-full bg-fuchsia-400 animate-pulse" />
              )}
            </button>
          </div>
        </div>

        {/* Modal Body / Tab Content */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4 sm:space-y-6">
          
          {/* Live Activation Request Alert Banner */}
          {app.liveActivationRequest?.status === 'pending' && (
            <div className="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-r from-amber-950/70 via-yellow-950/40 to-amber-950/70 border border-amber-400/60 shadow-[0_0_15px_rgba(251,191,36,0.25)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-400/60 flex items-center justify-center text-amber-300 shrink-0">
                  <Zap className="h-4 w-4 fill-current animate-pulse" />
                </div>
                <div className="min-w-0 text-xs">
                  <div className="font-bold text-amber-200 text-sm">
                    {isSuperAdmin
                      ? `⚡ Live Activation Requested by Reseller (${app.resellerId || 'Partner'})`
                      : `⏳ Live Activation Request Pending Review by Super Admin`}
                  </div>
                  <div className="text-[11px] text-amber-300/80 truncate mt-0.5">
                    {isSuperAdmin
                      ? `Requested on ${app.liveActivationRequest.requestedAt ? new Date(app.liveActivationRequest.requestedAt).toLocaleString() : 'recently'}. Please review KYC documents and merchant website before approving.`
                      : `Submitted on ${app.liveActivationRequest.requestedAt ? new Date(app.liveActivationRequest.requestedAt).toLocaleString() : 'recently'}. Platform Super Admin will verify and activate within 24 hours.`}
                  </div>
                </div>
              </div>
              {isSuperAdmin && onConvertToLive && (
                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  {onRejectLiveActivation && (
                    <button
                      type="button"
                      disabled={reviewLoading}
                      onClick={() => onRejectLiveActivation(app._id, 'Declined by Super Administrator')}
                      className="px-3 py-1.5 rounded-xl border border-red-500/60 bg-red-500/10 hover:bg-red-500/20 text-red-300 font-bold text-xs transition-all cursor-pointer whitespace-nowrap"
                    >
                      Decline Request
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => onConvertToLive(app._id)}
                    className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs shadow-[0_0_14px_rgba(16,185,129,0.5)] transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>Approve & Go Live 🚀</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Crypto Payment Proof Submitted Alert Banner */}
          {app.cryptoPayment &&
            app.cryptoPayment.status === 'pending' &&
            Boolean(app.cryptoPayment.txHash?.trim() || app.cryptoPayment.currency || app.cryptoPayment.submittedAt) && (
            <div className="p-3 sm:p-4 rounded-2xl bg-gradient-to-r from-fuchsia-950/70 via-purple-950/50 to-fuchsia-950/70 border border-fuchsia-400/60 shadow-[0_0_20px_rgba(217,70,239,0.3)] flex flex-col md:flex-row md:items-center justify-between gap-3 animate-fade-in">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/50 flex items-center justify-center text-fuchsia-300 shadow-[0_0_12px_rgba(217,70,239,0.35)] shrink-0">
                  <Coins className="h-5 w-5 animate-pulse" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-white text-xs sm:text-sm tracking-wide">
                      🪙 Crypto Setup Payment Submitted{app.cryptoPayment.currency ? ` (${app.cryptoPayment.currency})` : ''}
                    </span>
                    {app.cryptoPayment.network && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40">
                        {app.cryptoPayment.network}
                      </span>
                    )}
                    {(() => {
                      const rawOfferSetup = app.offer?.setupFee || offerSetupFee
                      const offerFeeParsed = rawOfferSetup
                        ? /^(free|waived|none|\$?\s*0+(?:\.0+)?)$/i.test(String(rawOfferSetup).trim())
                          ? 0
                          : parseFloat(String(rawOfferSetup).replace(/[^0-9.]/g, ''))
                        : null
                      const displayFee =
                        offerFeeParsed !== null && !isNaN(offerFeeParsed) && offerFeeParsed >= 0
                          ? offerFeeParsed
                          : app.cryptoPayment.amount !== undefined && app.cryptoPayment.amount !== 450
                            ? app.cryptoPayment.amount
                            : 999
                      return (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                          ${displayFee} USD
                        </span>
                      )
                    })()}
                  </div>
                  <div className="text-xs text-slate-300 font-mono mt-1 break-all flex items-center gap-1.5 flex-wrap">
                    <span className="text-slate-400 font-sans">TxID:</span>
                    {app.cryptoPayment.txHash ? (
                      <a
                        href={
                          app.cryptoPayment.currency === 'USDC'
                            ? `https://etherscan.io/tx/${app.cryptoPayment.txHash}`
                            : `https://www.blockchain.com/explorer/transactions/btc/${app.cryptoPayment.txHash}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="text-cyan-400 hover:underline inline-flex items-center gap-1"
                      >
                        <span>{app.cryptoPayment.txHash}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-amber-300 font-sans text-[11px]">Submitted via WhatsApp / Email</span>
                    )}
                  </div>
                </div>
              </div>

              {isSuperAdmin && onVerifyCryptoPayment && (
                <div className="flex items-center gap-2 shrink-0 self-end md:self-auto flex-wrap">
                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => onVerifyCryptoPayment(app._id, 'reject')}
                    className="px-3 py-1.5 rounded-xl border border-red-500/60 bg-red-500/10 hover:bg-red-500/20 text-red-300 font-bold text-xs transition-all cursor-pointer whitespace-nowrap"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => onVerifyCryptoPayment(app._id, 'approve')}
                    className="px-3.5 sm:px-4 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs shadow-[0_0_14px_rgba(16,185,129,0.5)] transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>Confirm Live 🚀</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 1: BUSINESS PROFILE & DOSSIER */}
          {activeTab === 'dossier' && (
            <div className="space-y-6 animate-fade-in">
              {/* Entity & Contact 2-Column Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Card 1: Legal Entity Details */}
                <div className="p-4 rounded-2xl bg-[#08102b] border border-cyan-500/20 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-cyan-500/10">
                    <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Building2 className="h-4 w-4 text-cyan-400" />
                      Legal Entity Information
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">Step {app.currentStep || 3} of 3</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">Legal Name</span>
                      <span className="font-bold text-white text-sm">{app.legalName || 'N/A'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">DBA / Trade Name</span>
                      <span className="font-bold text-white text-sm">{app.fullName}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">Industry Classification</span>
                      <span className="font-semibold text-cyan-300 capitalize">
                        {app.industry?.replace('-', ' ') || 'General Business'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">Years in Business</span>
                      <span className="font-semibold text-slate-200">{app.yearsInBusiness || 'Not Specified'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">Terms & Conditions</span>
                      <span className={`inline-flex items-center gap-1 font-semibold ${app.agreedToTerms ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {app.agreedToTerms ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Agreed & Signed</span>
                          </>
                        ) : (
                          <>
                            <Clock className="h-3 w-3" />
                            <span>Pending Agreement</span>
                          </>
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block font-medium">Setup Workflow Status</span>
                      <span className="font-mono text-[11px] text-slate-300 uppercase">
                        {app.setupStatus?.replace('_', ' ') || 'Pending Review'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card 2: Merchant Contact & Channels */}
                <div className="p-4 rounded-2xl bg-[#08102b] border border-cyan-500/20 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-cyan-500/10">
                    <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Mail className="h-4 w-4 text-cyan-400" />
                      Contact & Communication
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenMessageModal(app)}
                      className="text-[11px] font-bold text-cyan-300 hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Send Direct Message</span>
                    </button>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex items-center justify-between p-2 rounded-xl bg-[#040817] border border-cyan-500/10">
                      <div>
                        <span className="text-[10px] text-slate-400 block">Primary Contact Person</span>
                        <span className="font-bold text-white">{app.fullName}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-2 rounded-xl bg-[#040817] border border-cyan-500/10">
                      <div className="min-w-0 pr-2">
                        <span className="text-[10px] text-slate-400 block">Business Email</span>
                        <a
                          href={`mailto:${app.businessEmail}`}
                          className="font-bold text-cyan-300 hover:underline truncate block"
                        >
                          {app.businessEmail}
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(app.businessEmail, 'email')}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                        title="Copy Email"
                      >
                        {copiedField === 'email' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>

                    <div className="flex items-center justify-between p-2 rounded-xl bg-[#040817] border border-cyan-500/10">
                      <div>
                        <span className="text-[10px] text-slate-400 block flex items-center gap-1">
                          <Phone className="h-3 w-3 text-cyan-400" />
                          <span>Phone Number</span>
                        </span>
                        <a href={`tel:${app.phone}`} className="font-bold text-white hover:text-cyan-300">
                          {app.phone}
                        </a>
                      </div>
                      <div className="flex items-center gap-1">
                        {app.whatsapp && (
                          <a
                            href={`https://wa.me/${app.whatsapp.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-400/40"
                          >
                            WhatsApp
                          </a>
                        )}
                        {app.telegram && (
                          <a
                            href={`https://t.me/${app.telegram.replace('@', '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-1 rounded-lg bg-sky-500/20 text-sky-300 text-[10px] font-bold border border-sky-400/40"
                          >
                            Telegram
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopy(app.phone, 'phone')}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                          title="Copy Phone"
                        >
                          {copiedField === 'phone' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

              </div>

              {/* Processing Profile & Financial Underwriting Metrics */}
              <div className="p-4 rounded-2xl bg-[#08102b] border border-cyan-500/20 space-y-3">
                <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-cyan-500/10">
                  <CreditCard className="h-4 w-4 text-cyan-400" />
                  Processing Profile & Risk Metrics
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/10">
                    <span className="text-[10px] text-slate-400 block">Est. Monthly Volume</span>
                    <span className="font-bold text-white text-sm capitalize">
                      {app.monthlyVolume === 'under-10k' ? '< $10,000 / mo' : (app.monthlyVolume?.replace('-', ' ') || 'Not Specified')}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/10">
                    <span className="text-[10px] text-slate-400 block">Avg. Transaction Size</span>
                    <span className="font-bold text-white text-sm">{app.avgTransaction || 'Not Specified'}</span>
                  </div>

                  <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/10">
                    <span className="text-[10px] text-slate-400 block">Chargeback Rate</span>
                    <span className="font-bold text-emerald-400 text-sm">{app.chargebackRate || '< 1.0% (Clean)'}</span>
                  </div>

                  <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/10">
                    <span className="text-[10px] text-slate-400 block">Current Processor</span>
                    <span className="font-bold text-cyan-300 text-sm">{app.currentProcessor || 'None / New Entity'}</span>
                  </div>
                </div>
              </div>

              {/* Online Presence & Technical Stack */}
              <div className="p-4 rounded-2xl bg-[#08102b] border border-cyan-500/20 space-y-3">
                <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5 pb-2 border-b border-cyan-500/10">
                  <Globe className="h-4 w-4 text-cyan-400" />
                  Online Store & Technical Infrastructure
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/10 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 block">Merchant Store / Website</span>
                      <span className="font-bold text-white truncate max-w-[150px] block">
                        {rawWebsite || 'No URL Provided'}
                      </span>
                    </div>
                    {websiteUrl && (
                      <a
                        href={websiteUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400 text-cyan-300 font-bold text-[11px] hover:bg-cyan-500/25 flex items-center gap-1"
                        title="Visit Live Storefront"
                      >
                        <span>Visit</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/10">
                    <span className="text-[10px] text-slate-400 block flex items-center gap-1">
                      <Code className="h-3 w-3 text-cyan-400" />
                      Platform / Tech Stack
                    </span>
                    <span className="font-bold text-white">{app.techStack || 'Custom / Web App'}</span>
                  </div>

                  <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/10">
                    <span className="text-[10px] text-slate-400 block flex items-center gap-1">
                      <Server className="h-3 w-3 text-cyan-400" />
                      Hosting Infrastructure
                    </span>
                    <span className="font-bold text-white">{app.hostingProvider || 'Cloud Infrastructure'}</span>
                  </div>

                  {isSuperAdmin && (
                    <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/10">
                      <span className="text-[10px] text-slate-400 block flex items-center gap-1">
                        <ShieldCheck className="h-3 w-3 text-cyan-400" />
                        Assigned Stripe Bridge
                      </span>
                      <span
                        className={`font-bold font-mono text-xs ${
                          selectedBridge === '1pay'
                            ? 'text-emerald-400'
                            : selectedBridge === 'paygate'
                              ? 'text-purple-400'
                              : selectedBridge === 'card2crypto'
                                ? 'text-sky-400'
                                : selectedBridge === 'ultimate'
                                  ? 'text-fuchsia-400'
                                  : selectedBridge === 'zenvora'
                                    ? 'text-rose-400'
                                    : selectedBridge === 'rotator'
                                      ? 'text-indigo-400'
                                      : selectedBridge === 'rotator_auto'
                                        ? 'text-sky-400'
                                        : selectedBridge === 'payeasy'
                                        ? 'text-emerald-400'
                                        : selectedBridge === 'leads' || selectedBridge === 'leads_auto'
                                        ? 'text-amber-400'
                                        : 'text-cyan-300'
                        }`}
                      >
                        {(bridgeDisplayMap[selectedBridge] || bridgeDisplayMap.marketplace).short}
                      </span>
                    </div>
                  )}
                </div>

                {app.gitRepoUrl && (
                  <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/10 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block">GitHub Repository for PGX Gateway Integration</span>
                      <span className="font-mono text-cyan-300 text-xs">{app.gitRepoUrl}</span>
                    </div>
                    <a
                      href={app.gitRepoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1 rounded-lg bg-purple-500/15 border border-purple-400 text-purple-300 text-xs font-bold hover:bg-purple-500/25 flex items-center gap-1"
                    >
                      <span>Open Repo</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                )}
              </div>

                  {/* Reason for Applying & Underwriting Justification */}
              {(app.switchReason || app.companyDescription) && (
                <div className="p-4 rounded-2xl bg-[#08102b] border border-cyan-500/20 space-y-2 text-xs">
                  <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider block">
                    Merchant Justification & Switch Reason
                  </span>
                  {app.switchReason && (
                    <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/10 text-slate-200 leading-relaxed italic">
                      "{app.switchReason}"
                    </div>
                  )}
                  {app.companyDescription && (
                    <p className="text-slate-300 leading-relaxed mt-1">
                      <strong className="text-white">Business Description:</strong> {app.companyDescription}
                    </p>
                  )}
                </div>
              )}

              {/* SuperAdmin Independent Setup Fee Paid/Unpaid & Manual Stripe Link Generator */}
              {isSuperAdmin && (() => {
                const isSetupPaid = Boolean(app.resolvedSetupFeePaid ?? app.setupFeePaid)
                const currentCounted = Number(app.resolvedSetupFeeAmount ?? app.setupFeeAmount ?? 0)
                const numericDraft = Math.max(0, Number(setupFeeAmountDraft) || 0)
                const previewTotal = setupIncludeCardFee
                  ? Math.round((numericDraft + Math.round(numericDraft * 0.03 * 100) / 100) * 100) / 100
                  : numericDraft

                const handleSetSetupFeePaid = async (paid: boolean) => {
                  setSetupStatusSaving(true)
                  setSetupActionError(null)
                  setSetupActionSuccess(null)
                  try {
                    const res = await adminApi.updateMerchantSetupFeeStatus(app._id, {
                      paid,
                      amount: paid ? numericDraft : 0,
                    })
                    if (res.success && res.data) {
                      onSetupFeeUpdated?.(res.data)
                      setSetupActionSuccess(
                        res.message ||
                          (paid
                            ? `Marked Paid ($${res.data.resolvedSetupFeeAmount.toFixed(2)})`
                            : 'Marked Unpaid — removed from platform revenue.')
                      )
                    }
                  } catch (err: unknown) {
                    setSetupActionError(
                      err instanceof Error ? err.message : 'Failed to update setup fee status.'
                    )
                  } finally {
                    setSetupStatusSaving(false)
                  }
                }

                const handleGenerateSetupLink = async () => {
                  if (isNaN(numericDraft) || numericDraft < 1) {
                    setSetupActionError('Enter a valid amount of at least $1.00 to generate a Stripe link.')
                    return
                  }
                  setSetupLinkGenerating(true)
                  setSetupActionError(null)
                  setSetupActionSuccess(null)
                  try {
                    const res = await adminApi.generateAdminSetupFeeLink(app._id, {
                      amount: numericDraft,
                      includeStripeFee: setupIncludeCardFee,
                    })
                    if (res.success && res.checkoutUrl) {
                      setGeneratedSetupLink(res.checkoutUrl)
                      setGeneratedSetupTotal(res.amount)
                      setSetupActionSuccess(
                        `Stripe link generated for $${res.amount.toFixed(2)} via ${res.bridgeUsed}.`
                      )
                    } else {
                      setSetupActionError(res.message || 'Failed to generate setup fee link.')
                    }
                  } catch (err: unknown) {
                    setSetupActionError(
                      err instanceof Error ? err.message : 'Failed to generate setup fee Stripe link.'
                    )
                  } finally {
                    setSetupLinkGenerating(false)
                  }
                }

                return (
                  <div className="p-4 rounded-2xl bg-[#08102b] border border-purple-500/35 space-y-3.5 text-xs shadow-[0_0_20px_rgba(168,85,247,0.12)]">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-purple-500/20">
                      <div>
                        <span className="text-xs font-bold text-purple-300 uppercase tracking-wider flex items-center gap-1.5">
                          <CreditCard className="h-4 w-4 text-purple-400" />
                          <span>Setup Fee Payment &amp; Manual Stripe Link</span>
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Independent of Live status. Only merchants marked <strong className="text-white">Paid</strong> count toward platform Setup Fee revenue.
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${
                          isSetupPaid
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/50'
                            : 'bg-amber-500/15 text-amber-300 border-amber-400/50'
                        }`}
                      >
                        {isSetupPaid
                          ? `PAID · $${currentCounted.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          : numericDraft === 0
                            ? 'WAIVED ($0) · MARK PAID'
                            : 'DID NOT PAY ($0)'}
                      </span>
                    </div>

                    {setupActionError && (
                      <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/40 text-red-300 text-[11px]">
                        {setupActionError}
                      </div>
                    )}
                    {setupActionSuccess && (
                      <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 text-[11px]">
                        {setupActionSuccess}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                      <div className="md:col-span-3 space-y-1">
                        <label className="text-[10px] text-slate-400 block font-semibold">
                          Setup Fee Amount (USD)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={setupFeeAmountDraft}
                          onChange={(e) => setSetupFeeAmountDraft(e.target.value)}
                          placeholder="499"
                          className="w-full px-3 py-2 rounded-xl bg-[#040817] border border-purple-500/35 text-white text-xs font-mono focus:outline-none focus:border-purple-400"
                        />
                      </div>

                      <div className="md:col-span-4 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={setupStatusSaving}
                          onClick={() => void handleSetSetupFeePaid(true)}
                          className={`flex-1 px-3 py-2 rounded-xl font-bold text-xs border transition-all cursor-pointer disabled:opacity-50 ${
                            isSetupPaid
                              ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                              : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-400/45'
                          }`}
                        >
                          {setupStatusSaving ? 'Saving...' : 'Mark Paid'}
                        </button>
                        <button
                          type="button"
                          disabled={setupStatusSaving}
                          onClick={() => void handleSetSetupFeePaid(false)}
                          className={`flex-1 px-3 py-2 rounded-xl font-bold text-xs border transition-all cursor-pointer disabled:opacity-50 ${
                            !isSetupPaid
                              ? 'bg-amber-500 text-slate-950 border-amber-400'
                              : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-400/45'
                          }`}
                        >
                          {setupStatusSaving ? 'Saving...' : "Didn't Pay"}
                        </button>
                      </div>

                      <div className="md:col-span-5 flex flex-col gap-1.5">
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={setupIncludeCardFee}
                            onChange={(e) => setSetupIncludeCardFee(e.target.checked)}
                            className="accent-purple-400 cursor-pointer"
                          />
                          <span>Add 3% Stripe fee (Total: ${previewTotal.toFixed(2)})</span>
                        </label>
                        <button
                          type="button"
                          disabled={setupLinkGenerating || numericDraft < 1}
                          title={
                            numericDraft < 1
                              ? 'Setup fee is $0 — click Mark Paid directly without generating a Stripe link.'
                              : undefined
                          }
                          onClick={() => void handleGenerateSetupLink()}
                          className="w-full px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 hover:brightness-110 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {setupLinkGenerating ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Generating Stripe Link...</span>
                            </>
                          ) : (
                            <>
                              <Link2 className="h-3.5 w-3.5" />
                              <span>Generate Setup Fee Link (${previewTotal.toFixed(2)})</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {generatedSetupLink && (
                      <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/40 space-y-2">
                        <div className="text-[10px] font-bold text-cyan-300 uppercase tracking-wider">
                          Ready-to-Send Stripe Payment Link
                          {generatedSetupTotal !== null ? ` ($${generatedSetupTotal.toFixed(2)})` : ''}
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            readOnly
                            value={generatedSetupLink}
                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-cyan-200 text-[11px] font-mono focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(generatedSetupLink)
                              setCopiedSetupLink(true)
                              setTimeout(() => setCopiedSetupLink(false), 2000)
                            }}
                            className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedSetupLink ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                            <span>{copiedSetupLink ? 'Copied' : 'Copy'}</span>
                          </button>
                          <a
                            href={generatedSetupLink}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1 shrink-0"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Open</span>
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Waive Monthly Maintenance Fee Control */}
                    <div className="pt-2 border-t border-purple-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold text-slate-200">
                          Monthly Maintenance Fee ({monthlyWaived ? 'Waived' : `$${app.subscription?.monthlyFee ?? 99}/mo`})
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {monthlyWaived
                            ? 'Waived by admin — client will not be charged or auto-paused.'
                            : 'Billed 30 days from Live date (48h grace before gateway pause).'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={setupStatusSaving}
                        onClick={async () => {
                          setSetupStatusSaving(true)
                          setSetupActionError(null)
                          setSetupActionSuccess(null)
                          try {
                            const nextWaived = !monthlyWaived
                            const res = await adminApi.waiveMerchantMonthlyFee(app._id, {
                              waived: nextWaived,
                            })
                            setMonthlyWaived(nextWaived)
                            app.subscription = {
                              ...(app.subscription || { status: 'active', monthlyFee: 99, autoRenew: true }),
                              ...(res.data?.subscription || {}),
                              waived: nextWaived,
                            }
                            if (res.data?.accountMode === 'live') {
                              app.accountMode = 'live'
                            }
                            setSetupActionSuccess(
                              nextWaived
                                ? 'Monthly maintenance fee waived.'
                                : 'Monthly maintenance billing resumed.'
                            )
                            window.dispatchEvent(new Event('pgx_super_analytics_refresh'))
                          } catch (err: unknown) {
                            setSetupActionError(
                              err instanceof Error ? err.message : 'Failed to update monthly fee waiver'
                            )
                          } finally {
                            setSetupStatusSaving(false)
                          }
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer shrink-0 disabled:opacity-50 ${
                          monthlyWaived
                            ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                            : 'bg-purple-500/15 border-purple-400/50 text-purple-200 hover:bg-purple-500/25'
                        }`}
                      >
                        {monthlyWaived ? 'Resume Monthly Billing' : 'Waive Monthly Fee'}
                      </button>
                    </div>
                  </div>
                )
              })()}

            </div>
          )}

          {/* TAB 2: KYC & COMPLIANCE DOCUMENTS */}
          {activeTab === 'documents' && (
            <div className="space-y-5 animate-fade-in">
              <div className="flex items-center justify-between pb-2 border-b border-cyan-500/15">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-cyan-400" />
                    <span>Uploaded KYC & Verification Documents</span>
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Encrypted compliance vault hosted on Cloudinary with 256-Bit SSL verification.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/40 text-cyan-300">
                    {uploadedDocsCount} of 3 Documents Uploaded
                  </span>
                </div>
              </div>

              {/* 3 KYC Document Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {kycDocs.map((doc, idx) => {
                  const hasFile = Boolean(doc.fileUrl)
                  const isPdf =
                    doc.fileName?.toLowerCase().endsWith('.pdf') ||
                    doc.fileUrl?.toLowerCase().includes('.pdf')

                  return (
                    <div
                      key={doc.id || idx}
                      className={`p-4 rounded-2xl border transition-all flex flex-col justify-between ${
                        hasFile
                          ? 'bg-[#070f2d] border-cyan-500/40 shadow-[0_0_20px_rgba(0,240,255,0.15)] hover:border-cyan-300'
                          : 'bg-[#05091a] border-slate-800/80 opacity-70'
                      }`}
                    >
                      {/* Document Card Header */}
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                              hasFile
                                ? 'bg-cyan-500/15 border border-cyan-400/50 text-cyan-300'
                                : 'bg-slate-800/60 border border-slate-700 text-slate-500'
                            }`}
                          >
                            {isPdf ? <FileText className="h-5 w-5" /> : <FileCheck className="h-5 w-5" />}
                          </div>

                          {hasFile ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/40 shadow-[0_0_8px_rgba(16,185,129,0.25)]">
                              <CheckCircle2 className="h-3 w-3" />
                              Cloudinary Vault
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-300/80 border border-amber-500/30">
                              <Clock className="h-3 w-3" />
                              Pending Upload
                            </span>
                          )}
                        </div>

                        <div>
                          <h5 className="font-bold text-white text-sm tracking-tight">{doc.title}</h5>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                            {doc.id === 'businessReg' && 'Certificate of Incorporation or Trade License'}
                            {doc.id === 'directorId' && "Director's Passport, National ID, or License"}
                            {doc.id === 'processingStatement' && '3 Months Processing History & Statements'}
                          </p>
                        </div>

                        {/* File Details or Empty Placeholder */}
                        {hasFile ? (
                          <div className="p-3 rounded-xl bg-[#040817] border border-cyan-500/20 space-y-1 text-xs">
                            <div className="font-mono text-cyan-300 truncate font-semibold" title={doc.fileName}>
                              {doc.fileName || 'document_file.pdf'}
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                              <span className="flex items-center gap-1">
                                <HardDrive className="h-3 w-3 text-cyan-400" />
                                {doc.fileSize || 'Standard Size'}
                              </span>
                              {doc.uploadedAt && (
                                <span className="flex items-center gap-1">
                                  <Calendar className="h-3 w-3 text-cyan-400" />
                                  {new Date(doc.uploadedAt).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="p-3 rounded-xl bg-[#040817]/60 border border-dashed border-slate-700 text-center py-4 text-xs text-slate-500 space-y-1">
                            <AlertCircle className="h-5 w-5 text-amber-400/70 mx-auto" />
                            <p className="text-[11px] text-slate-400 font-semibold">No Document Attached</p>
                            <p className="text-[10px] text-slate-500">Merchant has not uploaded this file yet.</p>
                          </div>
                        )}
                      </div>

                      {/* Document Card Actions */}
                      <div className="pt-4 border-t border-cyan-500/10 mt-4">
                        {hasFile ? (
                          <div className="space-y-2">
                            <button
                              type="button"
                              onClick={() => onOpenDocViewer(doc)}
                              className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-xs shadow-[0_0_15px_rgba(0,240,255,0.4)] transition-all flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Eye className="h-4 w-4" />
                              <span>Preview Document</span>
                            </button>

                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => downloadDocument(doc)}
                                className="py-1.5 px-2.5 rounded-lg bg-[#09153a] hover:bg-[#0f215c] border border-cyan-500/40 text-cyan-300 font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <Download className="h-3 w-3" />
                                <span>Download</span>
                              </button>

                              <a
                                href={
                                  doc.fileUrl?.includes('res.cloudinary.com') && doc.fileUrl?.toLowerCase().includes('.pdf')
                                    ? doc.fileUrl.replace(/\.pdf(?:\?.*)?$/i, '.jpg')
                                    : doc.fileUrl
                                }
                                target="_blank"
                                rel="noreferrer"
                                className="py-1.5 px-2.5 rounded-lg bg-[#09153a] hover:bg-[#0f215c] border border-cyan-500/40 text-cyan-300 font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <span>Open Raw</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenMessageModal(
                                app,
                                `Regarding your merchant application: Please upload your ${doc.title} in your dashboard under Verification Documents so our underwriting team can complete your account activation.`
                              )
                            }
                            className="w-full py-2 px-3 rounded-xl bg-[#09153a] hover:bg-[#0f215c] border border-amber-500/40 text-amber-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Request via Message</span>
                          </button>
                        )}
                      </div>

                    </div>
                  )
                })}
              </div>

              {/* Underwriting Verification Checklist */}
              <div className="p-4 rounded-2xl bg-[#08102b] border border-cyan-500/20 text-xs space-y-2">
                <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider block">
                  Underwriting Compliance Standards
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-300 text-[11px]">
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-[#040817]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    <span>Business registration is valid & officially stamped</span>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-[#040817]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    <span>Director ID has not expired and photo is clear</span>
                  </div>
                  <div className="flex items-center gap-2 p-2 rounded-lg bg-[#040817]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    <span>Processing volume matches declared merchant category</span>
                  </div>
                </div>
              </div>

            </div>
          )}

          {/* TAB 3: CUSTOM PROCESSING OFFER & DECISION */}
          {activeTab === 'offer' && (
            <div className="space-y-5 animate-fade-in">
              <div className="flex items-center justify-between pb-2 border-b border-cyan-500/15">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <Tag className="h-4 w-4 text-fuchsia-400" />
                    <span>Processing Terms & Custom Interchange Offer</span>
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configure custom MDR rates, volume ceilings, rolling reserves, and settlement schedule.
                  </p>
                </div>
                {app.offer?.isAvailable && (
                  <button
                    type="button"
                    onClick={onRevokeOffer}
                    disabled={reviewLoading}
                    className="text-xs text-red-400 hover:text-red-300 underline cursor-pointer disabled:opacity-50"
                  >
                    Reset Offer to Blank
                  </button>
                )}
              </div>

              {/* Live Status Notification */}
              {app.offer?.isAvailable ? (
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-white">Offer is currently Live on Merchant Dashboard</div>
                      <div className="text-[11px] text-emerald-200/90 mt-0.5">
                        Current terms: <strong>{app.offer.rate}</strong>{app.offer.volume ? <> • <strong>{app.offer.volume}</strong></> : null} • <strong>{app.offer.settlement}</strong> • Reserve: <strong>{app.offer.reserve}</strong> • Setup: <strong>{app.offer.setupFee || (app.tier === 2 ? '$2,500' : '$1,499')}</strong> • Monthly: <strong>{app.offer.monthlyFee || '$499 / month'}</strong>
                      </div>
                    </div>
                  </div>
                  {app.offer.accepted && (
                    <div className="flex flex-col sm:items-end gap-1 shrink-0 self-start sm:self-auto">
                      <span className="px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400 text-cyan-300 text-xs font-bold whitespace-nowrap shadow-[0_0_10px_rgba(0,240,255,0.2)]">
                        Accepted by Merchant ✓
                      </span>
                      {Boolean(app.offer.acceptedAt || (app as any).updatedAt) && (
                        <span className="text-[10px] text-cyan-200/80 font-mono font-medium flex items-center gap-1">
                          <Clock className="h-3 w-3 text-cyan-400 shrink-0" />
                          <span>
                            {formatEasternTime(app.offer.acceptedAt || (app as any).updatedAt)}
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2.5">
                  <Clock className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-amber-200">No Custom Offer Sent Yet (Blank Rate Display)</div>
                    <div className="text-[11px] text-amber-300/80 mt-0.5 leading-relaxed">
                      Merchant dashboard currently displays: <em>"Please check back every 24hrs to see if offer is available and accept to proceed"</em> with blank rate fields.
                    </div>
                  </div>
                </div>
              )}

              {/* Restricted Merchant View Toggle (Hide Offer, Fees & Ledger from Merchant User) */}
              {app && (
                <div className="p-3.5 rounded-2xl bg-[#08102b] border border-amber-500/35 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                      <span>Restricted User View (Hide Offer & Ledger)</span>
                      {hideOfferAndLedger && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/50">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Hides offer rates, fees, invoices, and owed/ledger balances from the merchant dashboard while keeping only transaction statuses visible. Admins still see everything.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleVisibility}
                    disabled={visibilitySaving}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 border flex items-center gap-1.5 disabled:opacity-50 ${
                      hideOfferAndLedger
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200 hover:bg-amber-500/30'
                        : 'bg-[#04081c] border-slate-700 text-slate-300 hover:border-cyan-400/50 hover:text-white'
                    }`}
                  >
                    {visibilitySaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{hideOfferAndLedger ? 'Hidden (Turn Off)' : 'Visible (Hide Now)'}</span>
                  </button>
                </div>
              )}

              {/* Multi-Gateway Routing & Per-Processor Rules (Platform Super Admin & Root Admin Only) */}
              {isSuperAdmin && app && (
                <MerchantGatewayConfigCard
                  ref={gatewayConfigRef}
                  key={app._id}
                  merchantId={app._id}
                  assignedBridge={selectedBridge}
                  gatewayConfigs={app.gatewayConfigs}
                  onPrimaryRuleChange={(terms) => {
                    if (terms.rate) setOfferRate(terms.rate)
                    if (terms.settlement) setOfferSettlement(terms.settlement)
                    if (terms.reserve) setOfferReserve(terms.reserve)
                  }}
                  onSaved={(savedData) => {
                    setSelectedBridge(savedData.assignedBridge)
                    setEditedGatewayAppId(app._id)
                    if (savedData.offer) {
                      if (savedData.offer.rate) setOfferRate(savedData.offer.rate)
                      if (savedData.offer.settlement) setOfferSettlement(savedData.offer.settlement)
                      if (savedData.offer.reserve) setOfferReserve(savedData.offer.reserve)
                    }
                    onGatewaySaved?.(savedData)
                  }}
                />
              )}

              {/* Underwriter Quick Tier Presets (hidden for SGX so PGX cost numbers are never pre-filled) */}
              {!isSgx && (
              <div className="p-3 sm:p-3.5 rounded-2xl bg-[#08102b] border border-cyan-500/25 space-y-2">
                <span className="text-[10px] sm:text-[11px] font-bold text-slate-300 uppercase tracking-wider block">
                  Default Tier Presets:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOfferRate('9.0% + $0.30')
                      setOfferVolume('Up to $250,000')
                      setOfferSettlement('Weekly (14 Days Hold)')
                      setOfferReserve('10% (60 Days)')
                      setOfferSetupFee('$1,499')
                      setOfferMonthlyFee('$499 / month')
                    }}
                    className="p-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/60 text-emerald-300 text-left cursor-pointer transition-all shadow-[0_0_10px_rgba(16,185,129,0.2)] flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between font-bold text-xs">
                      <span>★ Tier 1 (Default)</span>
                      <span className="font-mono text-[11px] text-emerald-400">$1,499 Setup</span>
                    </div>
                    <div className="text-[11px] text-emerald-200/80 mt-1">
                      9.0% + $0.30 • 14d Hold • 10% Res • $499/mo
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setOfferRate('15.0% + $0.30')
                      setOfferVolume('Up to $250,000')
                      setOfferSettlement('Bi-Weekly (45 Days Hold)')
                      setOfferReserve('20% (90 Days)')
                      setOfferSetupFee('$2,500')
                      setOfferMonthlyFee('$499 / month')
                    }}
                    className="p-2.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/60 text-purple-300 text-left cursor-pointer transition-all shadow-[0_0_10px_rgba(217,70,239,0.2)] flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between font-bold text-xs">
                      <span>Tier 2 (Doc Exception)</span>
                      <span className="font-mono text-[11px] text-purple-300">$2,500 Setup</span>
                    </div>
                    <div className="text-[11px] text-purple-200/80 mt-1">
                      15.0% + $0.30 • 45d Hold • 20% Res • $499/mo
                    </div>
                  </button>
                </div>
              </div>
              )}

              {/* Term Inputs Grid (SGX: 3 core buttons in 1 row without Volume + cost suggestions; Others: 6-card grid) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {/* 1. MDR */}
                <div className="p-3 rounded-xl bg-[#08102b] border border-cyan-500/20 space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 block">Interchange Fee (MDR)</label>
                  <input
                    type="text"
                    value={offerRate}
                    onChange={(e) => setOfferRate(e.target.value)}
                    placeholder={isSgx ? 'Suggestion (Cost): 7.5% + $0.50' : 'e.g. 9.0% + $0.30'}
                    className="w-full bg-[#040817] border border-cyan-500/40 rounded-lg px-3 py-2 text-white font-bold text-sm focus:outline-none focus:border-cyan-400"
                  />
                  <span className="text-[10px] text-slate-500 block">
                    {isSgx ? 'Cost: 7.5% + $0.50 — enter your client rate' : 'Custom blended gateway rate'}
                  </span>
                </div>

                {/* 2. Volume (Hidden for SGX white-label) */}
                {!isSgx && (
                <div className="p-3 rounded-xl bg-[#08102b] border border-cyan-500/20 space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 block">Processing Volume Limit</label>
                  <input
                    type="text"
                    value={offerVolume}
                    onChange={(e) => setOfferVolume(e.target.value)}
                    placeholder="e.g. Up to $250,000 / mo"
                    className="w-full bg-[#040817] border border-cyan-500/40 rounded-lg px-3 py-2 text-white font-bold text-sm focus:outline-none focus:border-cyan-400"
                  />
                  <span className="text-[10px] text-slate-500 block">Monthly underwriting ceiling</span>
                </div>
                )}

                {/* 3. Settlement */}
                <div className="p-3 rounded-xl bg-[#08102b] border border-cyan-500/20 space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 block">Settlement Schedule</label>
                  <input
                    type="text"
                    value={offerSettlement}
                    onChange={(e) => setOfferSettlement(e.target.value)}
                    placeholder={isSgx ? 'Suggestion (Cost): 7 Days' : 'e.g. Daily (Next Day)'}
                    className="w-full bg-[#040817] border border-cyan-500/40 rounded-lg px-3 py-2 text-white font-bold text-sm focus:outline-none focus:border-cyan-400"
                  />
                  <span className="text-[10px] text-slate-500 block">
                    {isSgx ? 'Cost: 7 Days — enter your client schedule' : 'Payout frequency to merchant bank'}
                  </span>
                </div>

                {/* 4. Reserve */}
                <div className="p-3 rounded-xl bg-[#08102b] border border-cyan-500/20 space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 block">Rolling Risk Reserve</label>
                  <input
                    type="text"
                    value={offerReserve}
                    onChange={(e) => setOfferReserve(e.target.value)}
                    placeholder={isSgx ? 'Suggestion (Cost): 10%, 30 Days' : 'e.g. 5% (90 Days)'}
                    className="w-full bg-[#040817] border border-cyan-500/40 rounded-lg px-3 py-2 text-white font-bold text-sm focus:outline-none focus:border-cyan-400"
                  />
                  <span className="text-[10px] text-slate-500 block">
                    {isSgx ? 'Cost: 10%, 30 Days — enter your client reserve' : 'Holdback for chargeback protection'}
                  </span>
                </div>

                {/* 5. Set Up Fee */}
                <div className="p-3 rounded-xl bg-[#08102b] border border-cyan-500/20 space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 block">Set Up Fee (One-Time)</label>
                  <input
                    type="text"
                    value={offerSetupFee}
                    onChange={(e) => {
                      const val = e.target.value
                      setOfferSetupFee(val)
                      const parsedVal = parseOfferSetupFeeNumber(val)
                      if (parsedVal !== null) {
                        setSetupFeeAmountDraft(String(parsedVal))
                      }
                    }}
                    placeholder="e.g. $1,499"
                    className="w-full bg-[#040817] border border-cyan-500/40 rounded-lg px-3 py-2 text-amber-300 font-bold text-sm focus:outline-none focus:border-cyan-400"
                  />
                  <span className="text-[10px] text-slate-500 block">White-glove onboarding activation</span>
                </div>

                {/* 6. Monthly Maintenance Fee */}
                <div className="p-3 rounded-xl bg-[#08102b] border border-cyan-500/20 space-y-1.5">
                  <label className="text-[11px] font-bold text-slate-300 block">Monthly Maintenance Fee</label>
                  <input
                    type="text"
                    value={offerMonthlyFee}
                    onChange={(e) => setOfferMonthlyFee(e.target.value)}
                    placeholder="e.g. $499 / month"
                    className="w-full bg-[#040817] border border-cyan-500/40 rounded-lg px-3 py-2 text-purple-300 font-bold text-sm focus:outline-none focus:border-cyan-400"
                  />
                  <span className="text-[10px] text-slate-500 block">Recurring portal maintenance</span>
                </div>
              </div>

              {/* Underwriter Note */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">
                  Underwriter Approval Message / Offer Note (Sent to Merchant)
                </label>
                <textarea
                  rows={2}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="e.g. Congratulations! Your application has been approved under Tier 1 low-risk terms with daily settlement."
                  className="w-full bg-[#040817] border border-cyan-500/40 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 resize-none"
                />
              </div>

              {/* Account Activation Clarity Callout */}
              {app.accountMode !== 'live' && (
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/40 text-amber-200 text-[11px] flex items-start gap-2.5">
                  <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <strong className="text-white">Account Mode: {app.accountMode === 'trial' ? '24h Trial Sandbox' : 'Not Activated Yet'}</strong>
                    {' — '}
                    Sending an Offer only publishes terms to the merchant dashboard. To unlock Live API Docs &amp; live processing (especially with a <strong>$0</strong> setup fee), toggle <strong>Full Live</strong> below and click <strong>{app.applicationStatus === 'approved' ? 'Go Live' : 'Approve Live'}</strong>.
                  </div>
                </div>
              )}

              {/* Dedicated Offer Action Controls inside Tab 3 */}
              <div className="p-3.5 rounded-2xl bg-[#081232] border border-fuchsia-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_0_20px_rgba(217,70,239,0.15)]">
                <div className="text-xs text-slate-300 min-w-0">
                  <div className="font-bold text-white flex items-center gap-1.5">
                    <Tag className="h-4 w-4 text-fuchsia-400 shrink-0" />
                    <span>Commercial Offer Submission</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {app.offer?.isAvailable
                      ? 'Offer is live on merchant dashboard. Updating terms will refresh their acceptance prompt.'
                      : 'Broadcast this customized interchange offer directly to the merchant dashboard.'}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onOpenMessageModal(app, reviewNotes ? `Regarding your offer terms: ${reviewNotes}` : undefined)}
                    className="px-3 py-2 rounded-xl border border-cyan-500/40 bg-cyan-950/50 hover:bg-cyan-900/50 text-cyan-300 font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5"
                    title="Send a direct message regarding this offer"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Message Merchant</span>
                  </button>

                  {app.offer?.isAvailable && onRevokeOffer && (
                    <button
                      type="button"
                      disabled={reviewLoading}
                      onClick={onRevokeOffer}
                      className="px-3 py-2 rounded-xl border border-rose-500/40 bg-rose-950/30 hover:bg-rose-900/50 text-rose-300 font-bold text-xs transition-all cursor-pointer"
                    >
                      Revoke Offer
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => void handleSafeSubmitOffer()}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-purple-700 via-fuchsia-600 to-purple-700 hover:brightness-110 text-white font-bold text-xs shadow-[0_0_16px_rgba(217,70,239,0.5)] transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {reviewLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                        <span>Saving Offer...</span>
                      </>
                    ) : (
                      <>
                        <Tag className="h-3.5 w-3.5" />
                        <span>{app.offer?.isAvailable ? 'Update Processing Offer' : 'Send Processing Offer 🚀'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

            </div>
          )}

        </div>

        {/* Persistent Bottom Underwriter Action Bar (Visible across all tabs) */}
        <div className="px-3 sm:px-6 py-2.5 sm:py-3.5 border-t border-cyan-500/20 bg-[#040817] flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2 sm:gap-3 text-xs text-slate-400 shrink-0">
            <span className="font-semibold text-white whitespace-nowrap">Underwriting Actions:</span>
            {app.applicationStatus === 'approved' && app.accountMode === 'trial' ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400/50">
                <Clock className="h-3 w-3 text-cyan-400 animate-pulse" />
                <span>
                  {app.trial?.expiresAt && new Date() > new Date(app.trial.expiresAt)
                    ? 'Trial Expired'
                    : `24h Trial Active (~${Math.max(0, Math.round((new Date(app.trial?.expiresAt || 0).getTime() - Date.now()) / (3600 * 1000)))}h left)`}
                </span>
              </span>
            ) : (
              <span className="hidden 2xl:inline text-slate-500">
                Review documents and verify details before confirming live processing.
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2.5 w-full xl:w-auto justify-end shrink-0">
            {/* If merchant is currently in Trial mode, provide 1-click Extend and Convert to Live */}
            {app.applicationStatus === 'approved' && app.accountMode === 'trial' ? (
              <div className="grid grid-cols-3 sm:flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  disabled={reviewLoading}
                  onClick={() => onExtendTrial?.(app._id, 24)}
                  className="px-2.5 py-1.5 sm:px-4 sm:py-2 rounded-xl sm:rounded-full border border-cyan-500/60 bg-cyan-500/10 text-cyan-300 font-bold text-xs hover:bg-cyan-500/20 shadow-[0_0_12px_rgba(0,240,255,0.25)] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1 whitespace-nowrap min-h-[38px] sm:min-h-[40px]"
                >
                  <Clock className="h-3 w-3" />
                  <span>+24h</span>
                </button>

                <button
                  type="button"
                  disabled={reviewLoading}
                  onClick={() => void handleSafeSubmitOffer()}
                  className="px-2.5 py-1.5 sm:px-4 sm:py-2 rounded-xl sm:rounded-full bg-gradient-to-r from-purple-700 via-fuchsia-600 to-purple-700 text-white font-bold text-xs shadow-[0_0_12px_rgba(217,70,239,0.45)] hover:shadow-[0_0_20px_rgba(217,70,239,0.75)] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1 whitespace-nowrap min-h-[38px] sm:min-h-[40px]"
                  title="Send or update commercial processing offer"
                >
                  {reviewLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Tag className="h-3 w-3 shrink-0" />
                      <span>{app.offer?.isAvailable ? 'Update Offer' : 'Send Offer'}</span>
                    </>
                  )}
                </button>

                {isSuperAdmin ? (
                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => {
                      void (async () => {
                        const { ok } = await flushGatewayEditsBeforeAction()
                        if (!ok) return
                        await onConvertToLive?.(app._id)
                      })()
                    }}
                    className="px-2.5 py-1.5 sm:px-5 sm:py-2 rounded-xl sm:rounded-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-500 text-slate-950 font-black text-xs shadow-[0_0_16px_rgba(16,185,129,0.6)] hover:shadow-[0_0_25px_rgba(16,185,129,0.85)] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1 whitespace-nowrap min-h-[38px] sm:min-h-[40px]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>Go Live 🚀</span>
                  </button>
                ) : app.liveActivationRequest?.status === 'pending' ? (
                  <span className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/50 shadow-[0_0_10px_rgba(251,191,36,0.2)] whitespace-nowrap min-h-[38px]">
                    <Clock className="h-3 w-3 text-amber-400 animate-pulse" />
                    <span>Pending</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => {
                      if (onOpenArxoCryptoModal && (app.resellerId === 'ARXO' || app.refId?.startsWith('ARXO-'))) {
                        onOpenArxoCryptoModal('golive')
                      } else {
                        onRequestLiveActivation?.(app._id)
                      }
                    }}
                    className="px-2.5 py-1.5 sm:px-5 sm:py-2 rounded-xl sm:rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 font-black text-xs shadow-[0_0_14px_rgba(251,191,36,0.5)] hover:shadow-[0_0_22px_rgba(251,191,36,0.8)] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1 whitespace-nowrap min-h-[38px] sm:min-h-[40px]"
                  >
                    <Zap className="h-3.5 w-3.5 fill-current" />
                    <span>Go Live ⚡</span>
                  </button>
                )}
              </div>
            ) : app.applicationStatus === 'approved' && app.accountMode === 'live' ? (
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-2.5 w-full xl:w-auto justify-end">
                {/* Disburse Daily Settlement Payout Button */}
                <button
                  type="button"
                  disabled={reviewLoading}
                  onClick={() => setIsDueStatementOpen(true)}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl bg-indigo-500/15 border border-indigo-400/60 text-indigo-200 hover:bg-indigo-500/25 font-bold text-xs transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] whitespace-nowrap"
                  title="Open full-screen Pay Due / Overdue breakdown & download PDF invoice"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span>Due Statement / PDF</span>
                </button>

                <button
                  type="button"
                  disabled={reviewLoading}
                  onClick={() => {
                    const pref = app.payoutSettings?.preferredMethod || 'crypto_usdc'
                    setPayoutMethod(pref)
                    setPayoutSourcePool('general')
                    const defaultDest =
                      pref === 'bank_swift'
                        ? `${app.payoutSettings?.bankSwift?.bankName || ''} / IBAN: ${app.payoutSettings?.bankSwift?.ibanOrAccountNumber || ''} (SWIFT: ${app.payoutSettings?.bankSwift?.swiftBic || ''})`
                        : app.payoutSettings?.cryptoUsdc?.address || ''
                    setPayoutDestination(defaultDest)
                    setPayoutAmount(app.balance?.netBalance ? String(app.balance.netBalance) : '')
                    setPayoutReference('')
                    setPayoutNotes('')
                    setPayoutErrorMsg(null)
                    setPayoutSuccessMsg(null)
                    setPayoutSourcesData(null)
                    setPayoutSourcesLoading(true)
                    setIsPayoutModalOpen(true)
                    void adminApi
                      .getMerchantPayoutSources(app._id)
                      .then((res) => {
                        if (res.success && res.data) {
                          setPayoutSourcesData(res.data)
                        }
                      })
                      .catch(() => {})
                      .finally(() => setPayoutSourcesLoading(false))
                  }}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-600 text-white font-bold text-xs shadow-[0_0_14px_rgba(16,185,129,0.5)] hover:shadow-[0_0_22px_rgba(16,185,129,0.75)] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] whitespace-nowrap"
                >
                  <Landmark className="h-3.5 w-3.5 shrink-0" />
                  <span>Disburse Daily Payout / Deposit</span>
                </button>

                {onOpenArxoCryptoModal && (app.resellerId === 'ARXO' || app.refId?.startsWith('ARXO-')) && (
                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => onOpenArxoCryptoModal('monthly')}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 via-fuchsia-600 to-purple-600 text-white font-bold text-xs shadow-[0_0_14px_rgba(217,70,239,0.5)] hover:shadow-[0_0_22px_rgba(217,70,239,0.75)] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] whitespace-nowrap"
                  >
                    <Coins className="h-3.5 w-3.5 shrink-0" />
                    <span>Pay Monthly Fee ($499 Crypto)</span>
                  </button>
                )}
                {isSuperAdmin && onToggleSuspension && (
                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => void onToggleSuspension(app._id, true)}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl border border-amber-500/70 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 hover:text-white font-bold text-xs transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] whitespace-nowrap"
                    title="Temporarily disable / suspend merchant processing"
                  >
                    <Ban className="h-3.5 w-3.5 shrink-0" />
                    <span>Disable</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={reviewLoading}
                  onClick={() => void handleSafeSubmitOffer()}
                  className="w-full sm:w-auto px-4 py-2 rounded-xl bg-gradient-to-r from-purple-700 via-fuchsia-600 to-purple-700 text-white font-bold text-xs shadow-[0_0_14px_rgba(217,70,239,0.5)] hover:shadow-[0_0_22px_rgba(217,70,239,0.75)] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] whitespace-nowrap"
                >
                  {reviewLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Tag className="h-3.5 w-3.5 shrink-0" />
                      <span>{app.offer?.isAvailable ? 'Update Processing Offer' : 'Send Offer'}</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2.5 w-full xl:w-auto justify-end">
                {isSuperAdmin && (
                  <div className="inline-flex items-center justify-center p-0.5 rounded-full bg-slate-950 border border-cyan-500/30 text-xs shrink-0 self-center sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setApprovalMode('trial')}
                      className={`px-3 py-1 rounded-full font-bold transition-all whitespace-nowrap text-[11px] sm:text-xs cursor-pointer ${
                        approvalMode === 'trial'
                          ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-slate-950 shadow-[0_0_8px_rgba(0,240,255,0.4)]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      ⏳ 24h Trial
                    </button>
                    <button
                      type="button"
                      onClick={() => setApprovalMode('live')}
                      className={`px-3 py-1 rounded-full font-bold transition-all whitespace-nowrap text-[11px] sm:text-xs cursor-pointer ${
                        approvalMode === 'live'
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 shadow-[0_0_8px_rgba(16,185,129,0.4)]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      🟢 Full Live
                    </button>
                  </div>
                )}

                {/* Subtle visual divider on desktop */}
                <div className="h-6 w-px bg-slate-800 hidden sm:block mx-0.5 shrink-0" />

                <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                  {/* Disable / Re-enable Button (Super Admin Only for Live/Approved/Suspended/Declined Merchants) */}
                  {isSuperAdmin && onToggleSuspension && (app.applicationStatus === 'approved' || app.applicationStatus === 'rejected' || app.accountMode === 'suspended') && (() => {
                    const isDisabled = app.accountMode === 'suspended' || app.applicationStatus === 'rejected'
                    return (
                      <button
                        type="button"
                        disabled={reviewLoading}
                        onClick={() => void onToggleSuspension(app._id, !isDisabled)}
                        className={`px-3 sm:px-3.5 py-2 rounded-xl sm:rounded-full border font-bold text-xs transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] whitespace-nowrap ${
                          isDisabled
                            ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 hover:text-white'
                            : 'border-amber-500/70 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 hover:text-white'
                        }`}
                        title={isDisabled ? 'Re-enable merchant processing' : 'Temporarily disable / suspend merchant processing'}
                      >
                        {isDisabled ? <Power className="h-3.5 w-3.5 shrink-0" /> : <Ban className="h-3.5 w-3.5 shrink-0" />}
                        <span>{isDisabled ? 'Re-enable' : 'Disable'}</span>
                      </button>
                    )
                  })()}

                  {/* Decline Button */}
                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => onDecision('rejected')}
                    className="px-3 sm:px-3.5 py-2 rounded-xl sm:rounded-full border border-red-500/70 bg-red-500/10 text-red-300 hover:text-white font-bold text-xs hover:bg-red-500/20 transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center min-h-[38px] sm:min-h-[40px] whitespace-nowrap"
                  >
                    <span>Decline</span>
                  </button>

                  {/* Send / Update Offer Button */}
                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => void handleSafeSubmitOffer()}
                    className="px-3 sm:px-4 py-2 rounded-xl sm:rounded-full bg-gradient-to-r from-purple-700 via-fuchsia-600 to-purple-700 text-white font-bold text-xs shadow-[0_0_12px_rgba(217,70,239,0.45)] hover:shadow-[0_0_20px_rgba(217,70,239,0.75)] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] whitespace-nowrap"
                  >
                    {reviewLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <Tag className="h-3.5 w-3.5 shrink-0" />
                        <span className="sm:hidden">Offer</span>
                        <span className="hidden sm:inline">{app.offer?.isAvailable ? 'Update Offer' : 'Send Offer'}</span>
                      </>
                    )}
                  </button>

                  {/* Approve Button */}
                  <button
                    type="button"
                    disabled={reviewLoading}
                    onClick={() => void handleSafeDecision('approved', isSuperAdmin ? approvalMode : 'trial')}
                    className={`px-3 sm:px-5 py-2 rounded-xl sm:rounded-full font-black text-xs transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[40px] whitespace-nowrap ${
                      (!isSuperAdmin || approvalMode === 'trial')
                        ? 'bg-gradient-to-r from-cyan-400 via-blue-500 to-fuchsia-500 text-slate-950 shadow-[0_0_14px_rgba(0,240,255,0.6)] hover:shadow-[0_0_22px_rgba(0,240,255,0.85)]'
                        : 'bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-500 text-slate-950 shadow-[0_0_14px_rgba(16,185,129,0.6)] hover:shadow-[0_0_22px_rgba(16,185,129,0.85)]'
                    }`}
                  >
                    {reviewLoading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-950" />
                        <span>Approving...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 stroke-[2.5] shrink-0" />
                        <span>{(!isSuperAdmin || approvalMode === 'trial') ? 'Approve Trial' : 'Approve Live'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Admin Daily Payout / Deposit Modal */}
        {isPayoutModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
            <div className="relative w-full max-w-lg rounded-3xl bg-[#060b20] border-[1.5px] border-emerald-500/80 shadow-[0_0_40px_rgba(16,185,129,0.35)] p-6 sm:p-7 space-y-5 text-white">
              <button
                type="button"
                onClick={() => setIsPayoutModalOpen(false)}
                className="absolute top-5 right-5 p-2 rounded-xl bg-slate-800/60 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 pb-3 border-b border-emerald-500/20">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-300 shrink-0">
                  <Landmark className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">
                    Record Daily Settlement Deposit
                  </h3>
                  <p className="text-xs text-slate-400">
                    {app.legalName || app.fullName} ({app.refId || 'PGX Merchant'})
                  </p>
                </div>
              </div>

              {payoutSuccessMsg ? (
                <div className="p-4 rounded-2xl bg-emerald-950/70 border border-emerald-400 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>{payoutSuccessMsg}</span>
                </div>
              ) : (
                <form onSubmit={handleDisbursePayout} className="space-y-4 text-xs">
                  {/* Available Balance Callout */}
                  <div className="p-3.5 rounded-2xl bg-[#030614] border border-emerald-500/30 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                        Current Matured Net Balance
                      </span>
                      <div className="text-xl font-black text-emerald-400 font-mono mt-0.5">
                        ${(app.balance?.netBalance || 0).toFixed(2)} USD
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      14-Day Hold Cleared
                    </span>
                  </div>

                  {/* Per-Treasury Pool Breakdown (1pay Dash vs Polygon USDC vs Stripe) */}
                  <div className="p-3 rounded-2xl bg-[#030614] border border-cyan-500/25 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                        Treasury Source Breakdown
                      </span>
                      {payoutSourcesLoading && (
                        <span className="text-[10px] text-slate-400 flex items-center gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" /> Loading pools...
                        </span>
                      )}
                    </div>
                    {payoutSourcesData ? (
                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        {[
                          {
                            id: '1pay_dash' as PayoutSourcePool,
                            label: '1pay Dash (#3)',
                            accent: 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10',
                            stats: payoutSourcesData.pools['1pay_dash'],
                          },
                          {
                            id: 'polygon_usdc' as PayoutSourcePool,
                            label: 'Polygon USDC (#4/#5)',
                            accent: 'text-purple-300 border-purple-500/35 bg-purple-500/10',
                            stats: payoutSourcesData.pools.polygon_usdc,
                          },
                          {
                            id: 'stripe_ecom' as PayoutSourcePool,
                            label: 'Stripe (#1/#2)',
                            accent: 'text-cyan-300 border-cyan-500/35 bg-cyan-500/10',
                            stats: payoutSourcesData.pools.stripe_ecom,
                          },
                        ].map((pool) => (
                          <button
                            key={pool.id}
                            type="button"
                            onClick={() => {
                              setPayoutSourcePool(pool.id)
                              if (pool.stats.remaining > 0) {
                                setPayoutAmount(pool.stats.remaining.toFixed(2))
                              }
                            }}
                            className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                              payoutSourcePool === pool.id
                                ? `${pool.accent} ring-1 ring-white/30`
                                : 'bg-[#060c24] border-slate-800 text-slate-300 hover:border-slate-700'
                            }`}
                          >
                            <div className="font-bold truncate">{pool.label}</div>
                            <div className="font-mono text-xs font-black mt-0.5">
                              ${pool.stats.remaining.toFixed(2)} owed
                            </div>
                            <div className="text-[9px] text-slate-400 mt-0.5">
                              {pool.stats.count} tx · Paid ${pool.stats.paid.toFixed(0)}
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : !payoutSourcesLoading ? (
                      <div className="text-[11px] text-slate-500">
                        Pool breakdown unavailable; recording to General Ledger.
                      </div>
                    ) : null}
                  </div>

                  {/* Treasury Paid From Selector */}
                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-semibold">Treasury Paid From</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {[
                        { id: 'general' as PayoutSourcePool, label: 'General Pool' },
                        { id: '1pay_dash' as PayoutSourcePool, label: '1pay.cx Dash' },
                        { id: 'polygon_usdc' as PayoutSourcePool, label: 'Polygon USDC' },
                        { id: 'stripe_ecom' as PayoutSourcePool, label: 'Stripe Treasury' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPayoutSourcePool(opt.id)}
                          className={`p-2 rounded-xl border text-center text-[11px] font-bold transition-all cursor-pointer ${
                            payoutSourcePool === opt.id
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                              : 'bg-[#030614] border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Method Switcher */}
                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-semibold">Disbursement Rail</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPayoutMethod('crypto_usdc')
                          if (app.payoutSettings?.cryptoUsdc?.address) {
                            setPayoutDestination(app.payoutSettings.cryptoUsdc.address)
                          }
                        }}
                        className={`p-2 rounded-xl border text-center transition-all cursor-pointer font-bold ${
                          payoutMethod === 'crypto_usdc'
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-[0_0_12px_rgba(0,240,255,0.25)]'
                            : 'bg-[#030614] border-slate-700 text-slate-400'
                        }`}
                      >
                        Crypto USDC
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPayoutMethod('bank_swift')
                          if (app.payoutSettings?.bankSwift?.ibanOrAccountNumber) {
                            setPayoutDestination(
                              `${app.payoutSettings.bankSwift.bankName || ''} / IBAN: ${app.payoutSettings.bankSwift.ibanOrAccountNumber} (SWIFT: ${app.payoutSettings.bankSwift.swiftBic || ''})`
                            )
                          }
                        }}
                        className={`p-2 rounded-xl border text-center transition-all cursor-pointer font-bold ${
                          payoutMethod === 'bank_swift'
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-[0_0_12px_rgba(0,240,255,0.25)]'
                            : 'bg-[#030614] border-slate-700 text-slate-400'
                        }`}
                      >
                        Bank SWIFT Wire
                      </button>
                    </div>
                  </div>

                  {/* Amount Input */}
                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-semibold flex items-center justify-between">
                      <span>Disbursed Amount ($ USD)</span>
                      <button
                        type="button"
                        onClick={() => setPayoutAmount(String(app.balance?.netBalance || 0))}
                        className="text-[10px] text-cyan-400 hover:underline cursor-pointer"
                      >
                        Max (${(app.balance?.netBalance || 0).toFixed(2)})
                      </button>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={payoutAmount}
                      onChange={(e) => setPayoutAmount(e.target.value)}
                      placeholder="Enter amount sent to merchant..."
                      className="w-full rounded-xl border border-emerald-500/40 bg-[#060c24] px-3.5 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 font-mono text-sm"
                    />
                  </div>

                  {/* Destination Input */}
                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-semibold">
                      Recipient Coordinates (Address / Account)
                    </label>
                    <input
                      type="text"
                      required
                      value={payoutDestination}
                      onChange={(e) => setPayoutDestination(e.target.value)}
                      placeholder="e.g. 0x... or Bank Name & IBAN"
                      className="w-full rounded-xl border border-emerald-500/40 bg-[#060c24] px-3.5 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 font-mono text-xs"
                    />
                  </div>

                  {/* NOWPayments Live Transfer Option (Crypto only) */}
                  {payoutMethod === 'crypto_usdc' && (
                    <div className="p-3 rounded-xl bg-indigo-950/30 border border-indigo-500/35 space-y-2.5">
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={useNowPaymentsApi}
                          onChange={(e) => setUseNowPaymentsApi(e.target.checked)}
                          className="accent-indigo-400 w-4 h-4 cursor-pointer"
                        />
                        <span className="text-xs font-bold text-indigo-200">
                          Send Live Crypto via NOWPayments Custody API
                        </span>
                      </label>
                      {useNowPaymentsApi && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-300 font-semibold block">
                              Coin / Network
                            </label>
                            <select
                              value={payoutCurrency}
                              onChange={(e) => setPayoutCurrency(e.target.value)}
                              className="w-full rounded-lg border border-indigo-500/40 bg-[#060c24] px-2.5 py-2 text-white font-mono text-xs focus:outline-none"
                            >
                              <option value="usdcmatic">USDC Polygon (usdcmatic)</option>
                              <option value="usdc">USDC ERC-20 (usdc)</option>
                              <option value="usdttrc20">USDT TRC-20 (usdttrc20)</option>
                              <option value="usdcsol">USDC Solana (usdcsol)</option>
                              <option value="usdcbsc">USDC BEP-20 (usdcbsc)</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-300 font-semibold block">
                              2FA Code (If Enabled)
                            </label>
                            <input
                              type="text"
                              value={payout2FACode}
                              onChange={(e) => setPayout2FACode(e.target.value)}
                              placeholder="Optional 6-digit code"
                              className="w-full rounded-lg border border-indigo-500/40 bg-[#060c24] px-2.5 py-2 text-white font-mono text-xs focus:outline-none"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Reference / TxID Input */}
                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-semibold">
                      Wire MT103 Ref / Crypto TxID {useNowPaymentsApi && payoutMethod === 'crypto_usdc' ? '(Auto-generated)' : ''}
                    </label>
                    <input
                      type="text"
                      required={!(useNowPaymentsApi && payoutMethod === 'crypto_usdc')}
                      value={payoutReference}
                      onChange={(e) => setPayoutReference(e.target.value)}
                      placeholder={
                        useNowPaymentsApi && payoutMethod === 'crypto_usdc'
                          ? 'Auto-filled by NOWPayments batch ID'
                          : 'e.g. FED-WIRE-992144 or 0x8a92f...'
                      }
                      className="w-full rounded-xl border border-emerald-500/40 bg-[#060c24] px-3.5 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 font-mono text-xs"
                    />
                  </div>

                  {pendingVerifyBatchId && (
                    <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 space-y-2">
                      <p className="text-[11px] text-amber-200 font-semibold">
                        Batch <span className="font-mono">{pendingVerifyBatchId}</span> requires 2FA verification:
                      </p>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={payout2FACode}
                          onChange={(e) => setPayout2FACode(e.target.value)}
                          placeholder="Enter 6-digit 2FA code"
                          className="flex-1 rounded-lg border border-amber-400/50 bg-[#060c24] px-3 py-1.5 text-white font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={payoutSubmitting}
                          onClick={() => void handleVerifyPendingBatch()}
                          className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                        >
                          Verify Batch
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Notes Input */}
                  <div className="space-y-1.5">
                    <label className="text-slate-300 font-semibold">Internal Notes / Settlement Remarks</label>
                    <input
                      type="text"
                      value={payoutNotes}
                      onChange={(e) => setPayoutNotes(e.target.value)}
                      placeholder="e.g. Day 14 matured gross volume payout"
                      className="w-full rounded-xl border border-emerald-500/40 bg-[#060c24] px-3.5 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-400 text-xs"
                    />
                  </div>

                  {payoutErrorMsg && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{payoutErrorMsg}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsPayoutModalOpen(false)}
                      className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={payoutSubmitting}
                      className="px-6 py-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-xs shadow-[0_0_20px_rgba(16,185,129,0.5)] hover:shadow-[0_0_25px_rgba(16,185,129,0.7)] cursor-pointer disabled:opacity-50 flex items-center gap-2"
                    >
                      {payoutSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                      <span>Record Daily Deposit</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

      {/* Full-Screen Isolated Merchant Payout Statement Modal */}
      <MerchantPayoutStatementModal
        isOpen={isDueStatementOpen}
        onClose={() => setIsDueStatementOpen(false)}
        lookupMerchantId={app._id}
        lookupMerchantName={app.legalName || app.fullName}
        lookupMerchantRefId={app.refId}
      />

      </div>
    </div>
  )
}
