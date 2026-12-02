import { useState, useEffect, useCallback, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  FlaskConical,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useBranding } from '@/context/BrandingContext'
import { checkoutApi, type UltimateCheckoutSessionInfo } from '@/lib/checkoutApi'
import {
  fetchWhiteLabelPayment,
  pollCryptoInvoice,
  resolveCardAcrossProviders,
  simulateWhiteLabelOutcome,
  startCryptoInvoice,
  type CardProviderItem,
  type CryptoInvoiceInfo,
  type WhiteLabelPaymentInfo,
} from '@/lib/onePayCheckoutApi'

type PaymentTab = 'card' | 'crypto'

interface MergedRailOption {
  key: string
  source: '1pay' | 'paygate' | 'card2crypto'
  providerId: string
  label: string
  subtitle: string
  minAmount?: number
  priorityLabel?: string
}

function getRailSubtitle(id: string): string {
  switch (id.toLowerCase()) {
    case 'stripe':
      return 'Visa, Mastercard, Apple Pay & Google Pay'
    case 'creditcard':
      return 'Instant Visa & Mastercard Debit/Credit'
    case 'cashapp':
      return 'Fast Cash App Pay Wallet'
    case 'robinhood':
      return 'Instant US Card & Wallet Transfer'
    case 'banxa':
    case 'rampnetwork':
      return 'Global Debit/Credit & Bank Transfer'
    case 'paypal':
      return 'PayPal Balance, Cards & Pay Later'
    case 'venmo':
      return 'US Mobile Wallet & Linked Card'
    case 'revolut':
      return 'Revolut App & Multi-Currency Cards'
    case 'interac':
      return 'Canadian Interac e-Transfer & Debit'
    case 'coinbase':
      return 'Instant Card, Apple Pay & Wallet'
    default:
      return 'Encrypted Card & Instant Wallet Checkout'
  }
}

export default function UltimateCheckoutPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>()
  const { branding } = useBranding()
  const rawBrand = branding.siteName || 'PGX Gateway'
  const brandName = rawBrand.replace(/\s+Platform$/i, '')

  const [session, setSession] = useState<UltimateCheckoutSessionInfo | null>(null)
  const [onePayPayment, setOnePayPayment] = useState<WhiteLabelPaymentInfo | null>(null)
  const [settled, setSettled] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [activeTab, setActiveTab] = useState<PaymentTab>('card')
  const [buyerEmail, setBuyerEmail] = useState('')
  const [selectedRailKey, setSelectedRailKey] = useState<string>('')
  const [triedRailKeys, setTriedRailKeys] = useState<string[]>([])
  const [unavailableRailKeys, setUnavailableRailKeys] = useState<string[]>([])
  const [railResolving, setRailResolving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const [selectedAsset, setSelectedAsset] = useState<string>('')
  const [cryptoInvoice, setCryptoInvoice] = useState<CryptoInvoiceInfo | null>(null)
  const [cryptoLoading, setCryptoLoading] = useState(false)
  const [copiedField, setCopiedField] = useState<'address' | 'amount' | null>(null)
  const [simulating, setSimulating] = useState(false)

  const getTriedStorageKey = useCallback(
    (id: string) => `pgx_ultimate_tried_rails_${id}`,
    []
  )

  const loadTriedKeys = useCallback(
    (id: string): string[] => {
      try {
        const raw = window.sessionStorage.getItem(getTriedStorageKey(id))
        if (!raw) return []
        const parsed = JSON.parse(raw)
        return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
      } catch {
        return []
      }
    },
    [getTriedStorageKey]
  )

  const loadSession = useCallback(async () => {
    if (!sessionId) return
    const [ultimateInfo, pgxStatus] = await Promise.all([
      checkoutApi.getUltimateCheckoutSession(sessionId),
      checkoutApi.getSessionStatus(sessionId).catch(() => null),
    ])

    let wlData: WhiteLabelPaymentInfo | null = null
    if (ultimateInfo.onePay?.paymentId && ultimateInfo.onePay?.apiBase) {
      try {
        wlData = await fetchWhiteLabelPayment(
          ultimateInfo.onePay.apiBase,
          ultimateInfo.onePay.paymentId
        )
      } catch {
        // Non-fatal: secondary card/wallet rails and fallback remain available
      }
    }

    setSession(ultimateInfo)
    setOnePayPayment(wlData)
    if (
      ultimateInfo.status === 'succeeded' ||
      ultimateInfo.status === 'paid' ||
      wlData?.status === 'paid' ||
      pgxStatus?.status === 'succeeded'
    ) {
      setSettled(true)
    }

    const savedTried = loadTriedKeys(ultimateInfo.sessionId)
    setTriedRailKeys(savedTried)

    const initialHasPrimary = (wlData?.cardProviders?.length || 0) > 0
    const initialHasPaygate = (ultimateInfo.paygateRails?.length || 0) > 0
    const initialHasC2C = Boolean(ultimateInfo.card2cryptoFallback)
    if (!initialHasPrimary && !initialHasPaygate && !initialHasC2C && (wlData?.cryptoAssets?.length || 0) > 0) {
      setActiveTab('crypto')
    }

    if (wlData?.cryptoAssets && wlData.cryptoAssets.length > 0) {
      setSelectedAsset((prev) => prev || wlData.cryptoAssets[0].id)
    }
    setLoadError(null)
  }, [loadTriedKeys, sessionId])

  useEffect(() => {
    if (!sessionId) return
    let active = true
    ;(async () => {
      try {
        await loadSession()
      } catch (err: unknown) {
        if (active) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load checkout session.')
        }
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadSession, sessionId])

  // Build deduplicated merged rail list:
  // 1) Express card & wallet rails (Bridge #3 from buyer's geo)
  // 2) Unique card/wallet rails (Bridge #4, filtered <= 3% & non-overlapping)
  // 3) Smart Global Card multi-provider fallback (Bridge #5)
  const mergedRails = useMemo<MergedRailOption[]>(() => {
    if (!session) return []
    const items: MergedRailOption[] = []
    const overlapSet = new Set<string>(
      (session.dedupeOverlapIds || []).map((id) => id.toLowerCase())
    )

    const isUsd = (session.currency || 'USD').toUpperCase() === 'USD'
    const primaryCards = onePayPayment?.cardProviders || []
    for (const p of primaryCards) {
      const id = p.id.toLowerCase()
      overlapSet.add(id)
      const key = `1pay:${id}`
      if (unavailableRailKeys.includes(key)) continue
      if (isUsd && typeof p.minAmount === 'number' && p.minAmount > 0 && session.amount < p.minAmount) {
        continue
      }
      items.push({
        key,
        source: '1pay',
        providerId: p.id,
        label: p.name,
        subtitle: getRailSubtitle(id),
        minAmount: p.minAmount,
        priorityLabel: 'Express',
      })
    }

    for (const rail of session.paygateRails || []) {
      const id = rail.id.toLowerCase()
      if (overlapSet.has(id)) continue
      const key = `paygate:${id}`
      if (unavailableRailKeys.includes(key)) continue
      items.push({
        key,
        source: 'paygate',
        providerId: rail.id,
        label: rail.label,
        subtitle: rail.subtitle || getRailSubtitle(id),
        minAmount: rail.minAmount,
      })
    }

    if (session.card2cryptoFallback && !unavailableRailKeys.includes('card2crypto:smart')) {
      items.push({
        key: 'card2crypto:smart',
        source: 'card2crypto',
        providerId: 'smart',
        label: session.card2cryptoFallback.label || 'Global Smart Card',
        subtitle:
          session.card2cryptoFallback.subtitle ||
          'Auto-selects best available card rail for your region',
      })
    }

    return items
  }, [onePayPayment, session, unavailableRailKeys])

  // Clear error state cleanly via user interactions; effective selection derived in selectedRail memo below

  // Poll crypto invoice & session status every 5s when paying with crypto
  useEffect(() => {
    if (
      !sessionId ||
      activeTab !== 'crypto' ||
      !cryptoInvoice ||
      cryptoInvoice.status === 'confirmed' ||
      settled ||
      !session?.onePay
    ) {
      return
    }
    const apiBase = session.onePay.apiBase
    const wlId = session.onePay.paymentId
    const timer = window.setInterval(async () => {
      try {
        const [updated, pgxStatus] = await Promise.all([
          pollCryptoInvoice(apiBase, wlId),
          checkoutApi.getSessionStatus(sessionId).catch(() => null),
        ])
        setCryptoInvoice(updated)
        if (updated.status === 'confirmed' || pgxStatus?.status === 'succeeded') {
          setSettled(true)
          window.clearInterval(timer)
        }
      } catch {
        // Keep polling gracefully
      }
    }, 5000)
    return () => window.clearInterval(timer)
  }, [activeTab, cryptoInvoice, session, sessionId, settled])

  // Also check PGX settlement status when returning from external card redirect
  useEffect(() => {
    const onFocus = () => {
      if (!sessionId || settled) return
      void loadSession().catch(() => {})
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [loadSession, sessionId, settled])

  const selectedRail = useMemo(() => {
    if (mergedRails.length === 0) return null
    const explicit = selectedRailKey ? mergedRails.find((r) => r.key === selectedRailKey) : null
    if (explicit) return explicit
    return mergedRails.find((r) => !triedRailKeys.includes(r.key)) || mergedRails[0]
  }, [mergedRails, selectedRailKey, triedRailKeys])

  const recommendedNextRail = useMemo(() => {
    if (triedRailKeys.length === 0) return null
    return mergedRails.find((r) => !triedRailKeys.includes(r.key)) || null
  }, [mergedRails, triedRailKeys])

  const recordTriedRail = (railKey: string) => {
    if (!session) return
    const updatedTried = Array.from(new Set([...triedRailKeys, railKey]))
    setTriedRailKeys(updatedTried)
    try {
      window.sessionStorage.setItem(
        getTriedStorageKey(session.sessionId),
        JSON.stringify(updatedTried)
      )
    } catch {
      // Ignore storage errors
    }
    const nextUntried = mergedRails.find((r) => !updatedTried.includes(r.key))
    if (nextUntried) {
      setSelectedRailKey(nextUntried.key)
    }
  }

  const hideFailedRails = useCallback(
    (failedKeys: string[], fallbackMsg: string) => {
      const nextHidden = Array.from(new Set([...unavailableRailKeys, ...failedKeys]))
      setUnavailableRailKeys(nextHidden)
      const remaining = mergedRails.filter((r) => !nextHidden.includes(r.key))
      if (remaining.length > 0) {
        const nextChoice = remaining.find((r) => !triedRailKeys.includes(r.key)) || remaining[0]
        setSelectedRailKey(nextChoice.key)
        setActionError(fallbackMsg)
      } else if ((onePayPayment?.cryptoAssets?.length || 0) > 0) {
        setActiveTab('crypto')
        setActionError('All card options are temporarily busy right now. Please pay with Crypto below.')
      } else {
        setActionError(fallbackMsg)
      }
    },
    [mergedRails, onePayPayment?.cryptoAssets?.length, triedRailKeys, unavailableRailKeys]
  )

  const handleCardCheckout = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session || !selectedRail) return
    setRailResolving(true)
    setActionError(null)
    try {
      if (selectedRail.source === '1pay' && session.onePay && onePayPayment) {
        const matchingProvider: CardProviderItem =
          onePayPayment.cardProviders.find((p) => p.id === selectedRail.providerId) || {
            id: selectedRail.providerId,
            name: selectedRail.label,
          }
        const res = await resolveCardAcrossProviders(
          session.onePay.apiBase,
          session.onePay.paymentId,
          [matchingProvider],
          buyerEmail,
          matchingProvider.id
        )
        if (res.shouldReload) {
          await loadSession()
          setActionError(res.error || 'Checkout options refreshed. Please try again.')
          return
        }
        if (res.url) {
          recordTriedRail(selectedRail.key)
          window.location.href = res.url
          return
        }
        hideFailedRails(
          [selectedRail.key],
          `${selectedRail.label} is temporarily unavailable right now. We refreshed the list with active options.`
        )
        return
      }

      const targetBridge =
        selectedRail.source === 'card2crypto' ? 'card2crypto' : 'paygate'
      const resolved = await checkoutApi.resolveUltimateRail(
        session.sessionId,
        targetBridge,
        selectedRail.providerId,
        buyerEmail
      )
      recordTriedRail(selectedRail.key)
      window.location.href = resolved.url
    } catch (err: unknown) {
      const sameSourceKeys = mergedRails
        .filter((r) => r.source === selectedRail.source)
        .map((r) => r.key)
      hideFailedRails(
        sameSourceKeys.length > 0 ? sameSourceKeys : [selectedRail.key],
        err instanceof Error
          ? err.message
          : `${selectedRail.label} is temporarily unavailable right now. Please select another active option.`
      )
      void loadSession().catch(() => {})
    } finally {
      setRailResolving(false)
    }
  }

  const handleStartCrypto = async () => {
    if (!session?.onePay || !selectedAsset) return
    setCryptoLoading(true)
    setActionError(null)
    try {
      const invoice = await startCryptoInvoice(
        session.onePay.apiBase,
        session.onePay.paymentId,
        selectedAsset
      )
      setCryptoInvoice(invoice)
      if (invoice.status === 'confirmed') {
        setSettled(true)
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to generate crypto address.')
    } finally {
      setCryptoLoading(false)
    }
  }

  const handleSimulateOutcome = async (outcome: 'paid' | 'failed') => {
    if (!session?.onePay) return
    setSimulating(true)
    setActionError(null)
    try {
      await simulateWhiteLabelOutcome(
        session.onePay.apiBase,
        session.onePay.paymentId,
        outcome
      )
      await loadSession()
      if (outcome === 'failed') {
        setActionError('Simulated card decline. Please try another payment option.')
      }
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Test simulation failed.')
    } finally {
      setSimulating(false)
    }
  }

  const handleCopy = (value: string, field: 'address' | 'amount') => {
    void navigator.clipboard.writeText(value)
    setCopiedField(field)
    window.setTimeout(() => setCopiedField(null), 2000)
  }

  const cryptoAssets = onePayPayment?.cryptoAssets || []

  return (
    <div className="min-h-screen bg-[#040714] text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg">
        <div className="mb-4 flex items-center justify-between text-xs text-slate-400">
          <Link to="/" className="inline-flex items-center gap-1.5 hover:text-cyan-300 transition-colors">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to {brandName}</span>
          </Link>
          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
            <Lock className="h-3 w-3" />
            256-Bit TLS Encrypted
          </span>
        </div>

        <div className="rounded-3xl bg-[#070d24]/95 border border-cyan-500/35 shadow-[0_0_50px_-12px_rgba(0,240,255,0.28)] overflow-hidden">
          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
              <p className="text-sm font-medium">Loading secure checkout...</p>
            </div>
          ) : loadError || !session ? (
            <div className="p-8 text-center space-y-4">
              <AlertCircle className="h-10 w-10 text-red-400 mx-auto" />
              <div className="space-y-1">
                <h1 className="text-lg font-bold text-white">Checkout Session Unavailable</h1>
                <p className="text-sm text-slate-400">{loadError || 'This payment link is no longer active.'}</p>
              </div>
              <Button asChild variant="outline" className="border-cyan-500/40 text-cyan-300">
                <Link to="/">Return Home</Link>
              </Button>
            </div>
          ) : settled ? (
            <div className="p-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-400/50 flex items-center justify-center mx-auto text-emerald-400">
                <CheckCircle2 className="h-9 w-9" />
              </div>
              <div className="space-y-1">
                <h1 className="text-2xl font-black text-white">Payment Confirmed</h1>
                <p className="text-sm text-slate-300">
                  Your payment of{' '}
                  <span className="font-bold text-white">
                    ${session.amount.toFixed(2)} {session.currency.toUpperCase()}
                  </span>{' '}
                  to <span className="font-semibold text-cyan-300">{session.merchantName}</span> has been received.
                </p>
              </div>
              <div className="text-xs font-mono text-slate-400 bg-[#040714] border border-slate-800 rounded-xl px-4 py-2.5 inline-block">
                Reference: {session.paymentRef}
              </div>
            </div>
          ) : (
            <>
              {/* Merchant & Order Header */}
              <div className="p-6 border-b border-cyan-500/20 bg-gradient-to-br from-cyan-500/10 via-transparent to-purple-500/10">
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-cyan-300 font-semibold">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span className="truncate">{session.merchantName}</span>
                    </div>
                    <h1 className="text-xl font-black text-white truncate">{session.productName}</h1>
                    <p className="text-xs font-mono text-slate-400">Ref: {session.paymentRef}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">Total Due</div>
                    <div className="text-2xl font-black text-white font-mono">
                      ${session.amount.toFixed(2)}
                    </div>
                    <div className="text-[11px] font-mono text-cyan-400">
                      {session.currency.toUpperCase()}
                    </div>
                  </div>
                </div>

                {(session.testMode || onePayPayment?.testMode) && (
                  <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold">
                      <FlaskConical className="h-3.5 w-3.5" />
                      Sandbox Test Mode Active
                    </span>
                    {session.onePay && onePayPayment?.testMode && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={simulating}
                          onClick={() => void handleSimulateOutcome('paid')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30 font-semibold cursor-pointer"
                        >
                          Simulate Paid
                        </button>
                        <button
                          type="button"
                          disabled={simulating}
                          onClick={() => void handleSimulateOutcome('failed')}
                          className="px-2.5 py-1 rounded-lg bg-red-500/20 border border-red-400/50 text-red-200 hover:bg-red-500/30 font-semibold cursor-pointer"
                        >
                          Simulate Decline
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Payment Method Tabs */}
              {cryptoAssets.length > 0 && mergedRails.length > 0 && (
                <div className="grid grid-cols-2 border-b border-slate-800/80 bg-[#05091b]">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('card')
                      setActionError(null)
                    }}
                    className={`py-3.5 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      activeTab === 'card'
                        ? 'text-cyan-300 border-b-2 border-cyan-400 bg-cyan-500/5'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>Card &amp; Instant Wallets</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('crypto')
                      setActionError(null)
                    }}
                    className={`py-3.5 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      activeTab === 'crypto'
                        ? 'text-emerald-300 border-b-2 border-emerald-400 bg-emerald-500/5'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Coins className="h-4 w-4" />
                    <span>Pay with Crypto</span>
                  </button>
                </div>
              )}

              <div className="p-6 space-y-5">
                {actionError && (
                  <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/40 text-xs text-red-200 flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                    <span>{actionError}</span>
                  </div>
                )}

                {activeTab === 'card' && mergedRails.length > 0 ? (
                  <form onSubmit={handleCardCheckout} className="space-y-4">
                    {triedRailKeys.length > 0 && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200 flex items-start gap-2">
                        <Sparkles className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>
                          {recommendedNextRail ? (
                            <>
                              Card didn&apos;t go through? Try{' '}
                              <strong className="text-white">{recommendedNextRail.label}</strong> next, or select another option below.
                            </>
                          ) : (
                            'If your card was declined, try another payment option below or switch to Crypto.'
                          )}
                        </span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-300 block">
                        Receipt Email <span className="text-slate-500">(optional)</span>
                      </label>
                      <Input
                        type="email"
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="bg-[#040714] border-slate-700 text-white placeholder:text-slate-500 focus:border-cyan-400"
                      />
                    </div>

                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-slate-300 block">
                        Choose Your Preferred Payment Option
                      </span>
                      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                        {mergedRails.map((rail) => {
                          const isSelected = selectedRail?.key === rail.key
                          const wasTried = triedRailKeys.includes(rail.key)
                          const isRecommended = recommendedNextRail?.key === rail.key

                          return (
                            <label
                              key={rail.key}
                              className={`block p-3.5 rounded-2xl border cursor-pointer transition-all ${
                                isSelected
                                  ? 'bg-cyan-500/12 border-cyan-400 shadow-[0_0_20px_-8px_rgba(0,240,255,0.45)]'
                                  : 'bg-[#040714]/80 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <input
                                  type="radio"
                                  name="ultimateRail"
                                  checked={isSelected}
                                  onChange={() => setSelectedRailKey(rail.key)}
                                  className="mt-1 accent-cyan-400 cursor-pointer shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-bold text-white truncate">
                                      {rail.label}
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {isRecommended ? (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                                          Recommended next
                                        </span>
                                      ) : wasTried ? (
                                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-800 text-slate-400">
                                          Tried
                                        </span>
                                      ) : rail.priorityLabel ? (
                                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                                          {rail.priorityLabel}
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between gap-2 mt-0.5">
                                    <span
                                      className={`text-xs ${
                                        isRecommended ? 'text-emerald-300 font-medium' : 'text-slate-400'
                                      }`}
                                    >
                                      {rail.subtitle}
                                    </span>
                                    {rail.minAmount ? (
                                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                                        Min ${rail.minAmount}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                              </div>
                            </label>
                          )
                        })}
                      </div>
                    </div>

                    <Button
                      type="submit"
                      disabled={railResolving || !selectedRail}
                      className="w-full h-12 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-400 to-indigo-500 text-slate-950 font-black text-sm hover:opacity-95 transition-opacity cursor-pointer"
                    >
                      {railResolving ? (
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Connecting securely...
                        </span>
                      ) : (
                        <span>
                          Continue with {selectedRail?.label || 'Selected Option'} — ${session.amount.toFixed(2)}
                        </span>
                      )}
                    </Button>
                  </form>
                ) : cryptoAssets.length > 0 ? (
                  <div className="space-y-4">
                    {!cryptoInvoice ? (
                      <>
                        <div className="space-y-2">
                          <span className="text-xs font-semibold text-slate-300 block">
                            Select Cryptocurrency Network
                          </span>
                          <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                            {cryptoAssets.map((asset) => {
                              const active = selectedAsset === asset.id
                              return (
                                <button
                                  key={asset.id}
                                  type="button"
                                  onClick={() => setSelectedAsset(asset.id)}
                                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                                    active
                                      ? 'bg-emerald-500/15 border-emerald-400 text-white'
                                      : 'bg-[#040714] border-slate-800 text-slate-300 hover:border-slate-700'
                                  }`}
                                >
                                  <div className="text-xs font-bold">{asset.symbol}</div>
                                  <div className="text-[11px] text-slate-400 truncate">
                                    {asset.name} {asset.chain ? `· ${asset.chain}` : ''}
                                  </div>
                                </button>
                              )
                            })}
                          </div>
                        </div>

                        <Button
                          type="button"
                          disabled={cryptoLoading || !selectedAsset}
                          onClick={() => void handleStartCrypto()}
                          className="w-full h-11 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-sm cursor-pointer"
                        >
                          {cryptoLoading ? (
                            <span className="inline-flex items-center gap-2">
                              <Loader2 className="h-4 w-4 animate-spin" />
                              Generating deposit address...
                            </span>
                          ) : (
                            <span>Generate Payment Address</span>
                          )}
                        </Button>
                      </>
                    ) : (
                      <div className="space-y-4 text-center">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                          <Coins className="h-3.5 w-3.5" />
                          <span>
                            Send {cryptoInvoice.expectedDisplay} {cryptoInvoice.symbol}
                            {cryptoInvoice.chain ? ` (${cryptoInvoice.chain})` : ''}
                          </span>
                        </div>

                        {cryptoInvoice.address && (
                          <div className="p-4 rounded-2xl bg-white inline-block mx-auto">
                            <QRCodeSVG value={cryptoInvoice.address} size={172} />
                          </div>
                        )}

                        <div className="space-y-2 text-left">
                          <div className="p-3 rounded-xl bg-[#040714] border border-slate-800 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[10px] text-slate-400 uppercase">Exact Amount</div>
                              <div className="text-xs font-mono font-bold text-white truncate">
                                {cryptoInvoice.expectedDisplay} {cryptoInvoice.symbol}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleCopy(cryptoInvoice.expectedDisplay, 'amount')}
                              className="p-2 rounded-lg bg-slate-900 text-cyan-300 hover:bg-slate-800 cursor-pointer shrink-0"
                            >
                              {copiedField === 'amount' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                            </button>
                          </div>

                          {cryptoInvoice.address && (
                            <div className="p-3 rounded-xl bg-[#040714] border border-slate-800 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[10px] text-slate-400 uppercase">Deposit Address</div>
                                <div className="text-xs font-mono font-bold text-cyan-300 break-all">
                                  {cryptoInvoice.address}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopy(cryptoInvoice.address || '', 'address')}
                                className="p-2 rounded-lg bg-slate-900 text-cyan-300 hover:bg-slate-800 cursor-pointer shrink-0"
                              >
                                {copiedField === 'address' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                          <span>
                            Waiting for blockchain confirmation ({cryptoInvoice.status})...
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No payment options are currently configured for this session.
                  </div>
                )}

                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Powered by {brandName}</span>
                  <span>Instant verification &amp; buyer protection</span>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
