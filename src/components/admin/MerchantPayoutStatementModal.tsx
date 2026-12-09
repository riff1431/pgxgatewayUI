import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  EyeOff,
  FileText,
  Loader2,
  Wallet,
  X,
} from 'lucide-react'
import {
  adminApi,
  type PaymentDueLedgerResponse,
  type PaymentDueMerchantGroup,
  type PaymentDueTrancheItem,
} from '@/lib/adminApi'
import {
  downloadMerchantPayoutStatementPdf,
  resolveItemBridgeInfo,
  summarizeDueByBridge,
} from '@/lib/payoutStatementPdf'
import { useBranding } from '@/context/BrandingContext'

export interface StatementScopeOption {
  id: string
  label: string
  tag: 'overdue' | 'today' | 'combined' | 'scheduled'
  group: PaymentDueMerchantGroup
}

interface MerchantPayoutStatementModalProps {
  isOpen: boolean
  onClose: () => void
  /** Pre-loaded merchant bucket from Payment Due / Overdue */
  initialGroup?: PaymentDueMerchantGroup | null
  /** Label of the active view where the user clicked (e.g. "Overdue / Unpaid Past Due" or "Today (2026-12-09)") */
  initialScopeTitle?: string
  initialScopeTag?: 'overdue' | 'today' | 'scheduled'
  /** Full PaymentDueLedgerResponse (optional) to enable "Overdue" vs "Combined All Due" switching */
  ledgerData?: PaymentDueLedgerResponse | null
  /** Optional merchant lookup ID/refId when opened from Merchant Profile / Underwriting Desk */
  lookupMerchantId?: string
  lookupMerchantName?: string
  lookupMerchantRefId?: string
}

function mergeMerchantScopes(
  merchantKey: string,
  ledger: PaymentDueLedgerResponse | null | undefined,
  fallbackGroup?: PaymentDueMerchantGroup | null,
  initialScopeTitle?: string,
  initialScopeTag: 'overdue' | 'today' | 'scheduled' = 'scheduled'
): StatementScopeOption[] {
  const options: StatementScopeOption[] = []

  if (fallbackGroup) {
    options.push({
      id: 'active',
      label: initialScopeTitle || 'Current View',
      tag: initialScopeTag,
      group: fallbackGroup,
    })
  }

  if (!ledger) return options

  const matchesMerchant = (m: PaymentDueMerchantGroup) =>
    m.merchantId === merchantKey ||
    m.merchantRefId?.toUpperCase() === merchantKey.toUpperCase()

  const overdueMatch = ledger.overdue.find(matchesMerchant)
  if (overdueMatch && initialScopeTag !== 'overdue') {
    options.push({
      id: 'overdue',
      label: 'Overdue Unpaid Only',
      tag: 'overdue',
      group: overdueMatch,
    })
  }

  // Build combined scope across Overdue + All Forecast Days (deduplicated)
  const allMatches: PaymentDueMerchantGroup[] = []
  if (overdueMatch) allMatches.push(overdueMatch)
  for (const day of ledger.days) {
    const dayMatch = day.merchants.find(matchesMerchant)
    if (dayMatch) allMatches.push(dayMatch)
  }

  if (allMatches.length > 0) {
    const seenKeys = new Set<string>()
    const mergedItems: PaymentDueTrancheItem[] = []
    let holdDue = 0
    let reserveDue = 0
    let totalDue = 0

    for (const grp of allMatches) {
      for (const item of grp.items) {
        const key = `${item.transactionId}|${item.kind}|${item.dueDate}`
        if (seenKeys.has(key)) continue
        seenKeys.add(key)
        mergedItems.push(item)
        const due = Number(item.remainingDueAmount || 0)
        totalDue += due
        if (item.kind === 'hold_release') holdDue += due
        else reserveDue += due
      }
    }

    const base = allMatches[0]
    const combinedGroup: PaymentDueMerchantGroup = {
      ...base,
      totalDue: Math.round(totalDue * 100) / 100,
      holdDue: Math.round(holdDue * 100) / 100,
      reserveDue: Math.round(reserveDue * 100) / 100,
      itemCount: mergedItems.length,
      items: mergedItems,
    }

    const activeCount = fallbackGroup?.items.length ?? -1
    if (!fallbackGroup || mergedItems.length !== activeCount || allMatches.length > 1) {
      options.push({
        id: 'combined',
        label: 'All Due + Overdue Combined',
        tag: 'combined',
        group: combinedGroup,
      })
    }
  }

  return options
}

export default function MerchantPayoutStatementModal({
  isOpen,
  onClose,
  initialGroup,
  initialScopeTitle,
  initialScopeTag = 'overdue',
  ledgerData,
  lookupMerchantId,
  lookupMerchantName,
  lookupMerchantRefId,
}: MerchantPayoutStatementModalProps) {
  const { branding } = useBranding()
  const rawBrand = branding.siteName || 'PGX Gateway'
  const brandName = rawBrand.replace(/\s+Platform$/i, '')

  const [fetchedLedger, setFetchedLedger] = useState<PaymentDueLedgerResponse | null>(null)
  const [fetching, setFetching] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [selectedScopeId, setSelectedScopeId] = useState<string>('active')
  const [cleanScreenshotMode, setCleanScreenshotMode] = useState(false)
  const [pdfNotice, setPdfNotice] = useState<string | null>(null)

  const effectiveLedger = ledgerData || fetchedLedger
  const merchantKey =
    initialGroup?.merchantId ||
    initialGroup?.merchantRefId ||
    lookupMerchantId ||
    lookupMerchantRefId ||
    ''

  useEffect(() => {
    if (!isOpen) return
    setCleanScreenshotMode(false)
    setPdfNotice(null)
    setSelectedScopeId(initialGroup ? 'active' : 'combined')
  }, [isOpen, initialGroup, merchantKey])

  useEffect(() => {
    if (!isOpen || ledgerData || (!lookupMerchantId && !lookupMerchantRefId)) return
    let active = true
    setFetching(true)
    setFetchError(null)
    adminApi
      .getPaymentDueLedger({ days: 30 })
      .then((res) => {
        if (!active) return
        if (res.data) setFetchedLedger(res.data)
      })
      .catch((err) => {
        if (!active) return
        setFetchError(err instanceof Error ? err.message : 'Failed to load merchant due schedule.')
      })
      .finally(() => {
        if (active) setFetching(false)
      })
    return () => {
      active = false
    }
  }, [isOpen, ledgerData, lookupMerchantId, lookupMerchantRefId])

  const scopes = useMemo(
    () =>
      mergeMerchantScopes(
        merchantKey,
        effectiveLedger,
        initialGroup,
        initialScopeTitle,
        initialScopeTag
      ),
    [merchantKey, effectiveLedger, initialGroup, initialScopeTitle, initialScopeTag]
  )

  const activeScope =
    scopes.find((s) => s.id === selectedScopeId) || scopes[0] || null

  const financialSummary = useMemo(() => {
    const items = activeScope?.group.items || []
    let gross = 0
    let fees = 0
    let reserve = 0
    for (const item of items) {
      if (item.kind === 'hold_release') {
        gross += Number(item.grossAmount || 0)
        fees += Number(item.feeAmount || 0)
        reserve += Number(item.reserveAmount || 0)
      }
    }
    return { gross, fees, reserve }
  }, [activeScope])

  const bridgeSummary = useMemo(
    () => summarizeDueByBridge(activeScope?.group.items || []),
    [activeScope]
  )

  if (!isOpen) return null

  const activeGroup = activeScope?.group
  const issuedDate = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })

  const handleDownloadPdf = async () => {
    if (!activeGroup || !activeScope) return
    const savedName = await downloadMerchantPayoutStatementPdf({
      merchant: activeGroup,
      scopeTitle: activeScope.label,
      scopeTag: activeScope.tag,
      brandName,
      statementDate: issuedDate,
    })
    setPdfNotice(`Downloaded ${savedName}`)
    window.setTimeout(() => setPdfNotice(null), 4000)
  }

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#030714] overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Isolated Merchant Payout Statement"
    >
      {/* Top Action Toolbar (Hidden cleanly during Screenshot Mode) */}
      {!cleanScreenshotMode ? (
        <div className="sticky top-0 z-20 bg-[#050b1f]/95 backdrop-blur-md border-b border-cyan-500/25 px-3 sm:px-6 py-3">
          <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300 uppercase tracking-wider">
                <FileText className="h-4 w-4" />
                <span>Isolated Client View</span>
              </span>

              {scopes.length > 1 && (
                <div className="inline-flex items-center p-0.5 rounded-xl bg-[#040817] border border-cyan-500/25">
                  {scopes.map((sc) => (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => setSelectedScopeId(sc.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        activeScope?.id === sc.id
                          ? 'bg-cyan-500 text-slate-950 font-black'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {sc.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {activeGroup && (
                <>
                  <button
                    type="button"
                    onClick={() => setCleanScreenshotMode(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-600 text-slate-200 text-xs font-bold cursor-pointer"
                    title="Hide toolbar buttons for a clean mobile/desktop screenshot"
                  >
                    <Camera className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Clean Screenshot</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-black shadow-[0_0_14px_rgba(16,185,129,0.4)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Download PDF Invoice</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl bg-slate-800/90 hover:bg-red-500/20 border border-slate-700 hover:border-red-400/50 text-slate-300 hover:text-red-200 cursor-pointer"
                aria-label="Close full-screen statement"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {pdfNotice && (
            <div className="max-w-4xl mx-auto mt-2 px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-[11px] font-semibold text-emerald-300">
              {pdfNotice}
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setCleanScreenshotMode(false)}
          className="fixed bottom-4 right-4 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900/85 border border-slate-700 text-slate-300 hover:text-white text-[11px] font-bold shadow-lg cursor-pointer backdrop-blur-sm"
        >
          <EyeOff className="h-3.5 w-3.5 text-cyan-400" />
          <span>Show Controls</span>
        </button>
      )}

      {/* Main Isolated Full-Screen Statement Container */}
      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-5 sm:py-8">
        {fetching ? (
          <div className="p-12 rounded-3xl bg-[#060c24] border border-cyan-500/30 text-center space-y-3">
            <Loader2 className="h-8 w-8 animate-spin text-cyan-400 mx-auto" />
            <p className="text-sm font-bold text-white">
              Loading Payout Statement for {lookupMerchantName || lookupMerchantRefId || 'Merchant'}...
            </p>
          </div>
        ) : fetchError ? (
          <div className="p-8 rounded-3xl bg-red-950/25 border border-red-500/40 text-center space-y-3">
            <AlertTriangle className="h-8 w-8 text-red-400 mx-auto" />
            <p className="text-sm font-bold text-white">{fetchError}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : !activeGroup || !activeScope ? (
          <div className="p-10 rounded-3xl bg-[#060c24] border border-emerald-500/35 text-center space-y-3">
            <CheckCircle2 className="h-10 w-10 text-emerald-400 mx-auto" />
            <h2 className="text-lg font-black text-white">
              Nothing Currently Due for {lookupMerchantName || lookupMerchantRefId || 'this merchant'}
            </h2>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              There are zero overdue or upcoming 30-day maturing hold releases or rolling reserve releases for this merchant right now.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
            >
              Back
            </button>
          </div>
        ) : (
          <div className="rounded-3xl bg-[#060c24] border border-cyan-500/35 shadow-[0_0_35px_rgba(0,240,255,0.12)] overflow-hidden">
            {/* Statement Header */}
            <div className="p-5 sm:p-7 bg-gradient-to-br from-[#081232] to-[#050a1e] border-b border-cyan-500/20 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-black uppercase tracking-widest text-cyan-400">
                      {brandName} · Payout Statement
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                        activeScope.tag === 'overdue'
                          ? 'bg-red-500/15 border-red-400/50 text-red-300'
                          : 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                      }`}
                    >
                      {activeScope.label}
                    </span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    {activeGroup.merchantName}
                  </h1>
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="font-mono px-2.5 py-0.5 rounded-md bg-purple-500/15 border border-fuchsia-400/40 text-fuchsia-300 font-bold">
                      {activeGroup.merchantRefId}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-slate-800/90 text-slate-200 font-semibold">
                      <Wallet className="h-3 w-3 text-cyan-400" />
                      {activeGroup.preferredMethod === 'bank_swift' ? 'Bank SWIFT' : 'Crypto USDC'}
                    </span>
                    <span className="text-slate-400">Issued: {issuedDate}</span>
                  </div>
                  {activeGroup.payoutDestination && (
                    <p className="text-[11px] font-mono text-slate-400 break-all pt-0.5">
                      Payout Destination: <span className="text-slate-200">{activeGroup.payoutDestination}</span>
                    </p>
                  )}
                </div>

                <div className="sm:text-right shrink-0 p-3.5 rounded-2xl bg-[#040817] border border-emerald-500/35">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                    Total Owed ({activeGroup.itemCount} item{activeGroup.itemCount === 1 ? '' : 's'})
                  </span>
                  <span className="text-2xl sm:text-3xl font-black font-mono text-emerald-400">
                    ${activeGroup.totalDue.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Breakdown KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div className="p-3 rounded-xl bg-[#04091b] border border-slate-800">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-bold">
                    Gross Sales
                  </span>
                  <span className="text-sm sm:text-base font-black font-mono text-white">
                    ${financialSummary.gross.toFixed(2)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#04091b] border border-amber-500/20">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-bold">
                    Platform Fees
                  </span>
                  <span className="text-sm sm:text-base font-black font-mono text-amber-300">
                    -${financialSummary.fees.toFixed(2)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#04091b] border border-fuchsia-500/20">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-bold">
                    {activeGroup.reserveDue > 0 ? 'Reserve Released' : 'Rolling Reserve'}
                  </span>
                  <span className="text-sm sm:text-base font-black font-mono text-fuchsia-300">
                    {activeGroup.reserveDue > 0
                      ? `+$${activeGroup.reserveDue.toFixed(2)}`
                      : `$${financialSummary.reserve.toFixed(2)}`}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-emerald-950/25 border border-emerald-500/35">
                  <span className="text-[10px] uppercase tracking-wider text-emerald-300/80 block font-bold">
                    Hold Payout Due
                  </span>
                  <span className="text-sm sm:text-base font-black font-mono text-emerald-400">
                    ${activeGroup.holdDue.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Bridge / Gateway Breakdown Strip */}
              {bridgeSummary.length > 0 && (
                <div className="pt-1 space-y-1.5">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
                    Breakdown by Payment Bridge / Gateway
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {bridgeSummary.map((b) => {
                      const isLegacy = b.bridgeCode === 'legacy_stripe' || b.bridgeCode === 'legacy_ecom_1'
                      return (
                        <div
                          key={b.bridgeCode}
                          className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 ${
                            isLegacy
                              ? 'bg-amber-500/10 border-amber-400/40 text-amber-200'
                              : 'bg-cyan-500/10 border-cyan-400/35 text-cyan-200'
                          }`}
                        >
                          <span className="font-bold">{b.bridgeLabel}</span>
                          <span className="text-[10px] opacity-80">({b.itemCount} item{b.itemCount === 1 ? '' : 's'})</span>
                          <span className="font-mono font-black text-white">${b.dueTotal.toFixed(2)}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Itemized Breakdown — Zero-Clipping Mobile Cards + Desktop Table */}
            <div className="p-4 sm:p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Itemized Settlement Breakdown ({activeGroup.items.length})
                </h2>
              </div>

              {/* Mobile Friendly Card List (Zero Horizontal Clipping on Phone Screenshots) */}
              <div className="space-y-2.5 md:hidden">
                {activeGroup.items.map((item, idx) => {
                  const bridgeInfo = resolveItemBridgeInfo(item)
                  const isLegacy = bridgeInfo.code === 'legacy_stripe' || bridgeInfo.code === 'legacy_ecom_1'
                  return (
                    <div
                      key={`${item.transactionId}-${item.kind}-${idx}`}
                      className="p-3.5 rounded-2xl bg-[#04091b] border border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-bold text-cyan-300 break-all">
                            {item.transactionId}
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5 break-all">
                            {item.orderId || item.customerEmail || 'Direct Payment'}
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                isLegacy
                                  ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                                  : 'bg-slate-800 border-slate-600 text-slate-200'
                              }`}
                            >
                              {bridgeInfo.label}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">{item.dueDate}</span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            item.kind === 'hold_release'
                              ? 'bg-cyan-500/15 border border-cyan-500/35 text-cyan-300'
                              : 'bg-fuchsia-500/15 border border-fuchsia-500/35 text-fuchsia-300'
                          }`}
                        >
                          {item.kind === 'hold_release'
                            ? `${item.holdDays ?? 14}d Hold`
                            : `${item.reserveRate ?? 10}% Reserve`}
                        </span>
                      </div>

                    <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-slate-800/80 text-[11px]">
                      <div>
                        <span className="text-[9px] text-slate-500 uppercase block">Gross</span>
                        <span className="font-mono text-slate-200 font-semibold">
                          {item.kind === 'hold_release' ? `$${item.grossAmount.toFixed(2)}` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-500 uppercase block">Fees</span>
                        <span className="font-mono text-amber-300 font-semibold">
                          {item.kind === 'hold_release' ? `-$${item.feeAmount.toFixed(2)}` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] text-slate-500 uppercase block">Reserve</span>
                        <span className="font-mono text-fuchsia-300 font-semibold">
                          {item.kind === 'hold_release'
                            ? `$${item.reserveAmount.toFixed(2)}`
                            : `+$${item.remainingDueAmount.toFixed(2)}`}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[9px] text-emerald-400/80 uppercase block">Owed</span>
                        <span className="font-mono text-emerald-400 font-black">
                          ${item.remainingDueAmount.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>
                  )
                })}
              </div>

              {/* Desktop Full Table */}
              <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-800 bg-[#04091b]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-cyan-500/20 text-[10px] uppercase tracking-wider text-slate-400 bg-[#050c24]">
                      <th className="py-2.5 px-3">Transaction ID</th>
                      <th className="py-2.5 px-3">Order / Customer</th>
                      <th className="py-2.5 px-3">Gateway / Bridge</th>
                      <th className="py-2.5 px-3">Due Date</th>
                      <th className="py-2.5 px-3">Release Type</th>
                      <th className="py-2.5 px-3 text-right">Gross</th>
                      <th className="py-2.5 px-3 text-right">Fees</th>
                      <th className="py-2.5 px-3 text-right">Reserve</th>
                      <th className="py-2.5 px-3 text-right text-emerald-400">Amount Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {activeGroup.items.map((item, idx) => {
                      const bridgeInfo = resolveItemBridgeInfo(item)
                      const isLegacy = bridgeInfo.code === 'legacy_stripe' || bridgeInfo.code === 'legacy_ecom_1'
                      return (
                      <tr key={`${item.transactionId}-${item.kind}-${idx}`} className="hover:bg-slate-900/40">
                        <td className="py-2.5 px-3 font-mono text-cyan-300">{item.transactionId}</td>
                        <td className="py-2.5 px-3 text-slate-200 max-w-[180px] truncate">
                          {item.orderId || item.customerEmail || 'Direct Payment'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                              isLegacy
                                ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                                : 'bg-slate-800 border-slate-600 text-slate-200'
                            }`}
                          >
                            {bridgeInfo.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">{item.dueDate || '-'}</td>
                        <td className="py-2.5 px-3">
                          {item.kind === 'hold_release' ? (
                            <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-[10px] font-bold">
                              {item.holdDays ?? 14}d Hold Release
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-fuchsia-500/15 border border-fuchsia-500/35 text-fuchsia-300 text-[10px] font-bold">
                              {item.reserveRate ?? 10}% Reserve Release
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-slate-200">
                          {item.kind === 'hold_release' ? `$${item.grossAmount.toFixed(2)}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-amber-300">
                          {item.kind === 'hold_release' ? `-$${item.feeAmount.toFixed(2)}` : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-fuchsia-300">
                          {item.kind === 'hold_release'
                            ? `$${item.reserveAmount.toFixed(2)}`
                            : `+$${item.remainingDueAmount.toFixed(2)}`}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-400">
                          ${item.remainingDueAmount.toFixed(2)}
                        </td>
                      </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
