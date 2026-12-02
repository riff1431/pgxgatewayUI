import { useState, useEffect, useCallback } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useBranding } from '@/context/BrandingContext'
import {
  checkoutApi,
  type WalletBridgeSessionInfo,
} from '@/lib/checkoutApi'

export default function WalletBridgeCheckoutPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>()
  const { branding } = useBranding()
  const rawBrand = branding.siteName || 'PGX Gateway'
  const brandName = rawBrand.replace(/\s+Platform$/i, '')

  const [session, setSession] = useState<WalletBridgeSessionInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [selectedRail, setSelectedRail] = useState<string>('')
  const [triedRails, setTriedRails] = useState<string[]>([])
  const [buyerEmail, setBuyerEmail] = useState('')
  const [resolving, setResolving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const getTriedStorageKey = useCallback((id: string) => `pgx_wb_tried_rails_${id}`, [])

  const applySession = useCallback(
    (data: WalletBridgeSessionInfo) => {
      setSession(data)
      setLoadError(null)
      if (data.rails.length > 0) {
        let savedTried: string[] = []
        try {
          const raw = window.sessionStorage.getItem(getTriedStorageKey(data.sessionId))
          if (raw) {
            const parsed = JSON.parse(raw)
            if (Array.isArray(parsed)) {
              savedTried = parsed.filter((x): x is string => typeof x === 'string')
            }
          }
        } catch {
          // Ignore storage restrictions
        }
        setTriedRails(savedTried)
        setSelectedRail((prev) => {
          if (prev && data.rails.some((r) => r.id === prev)) return prev
          const nextUntried = data.rails.find((r) => !savedTried.includes(r.id))
          return (nextUntried || data.rails[0]).id
        })
      }
    },
    [getTriedStorageKey]
  )

  useEffect(() => {
    if (!sessionId) return
    let active = true
    ;(async () => {
      try {
        const data = await checkoutApi.getWalletBridgeSession(sessionId)
        if (active) {
          applySession(data)
        }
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
  }, [applySession, sessionId])

  useEffect(() => {
    const handlePageShow = () => {
      setResolving(false)
      if (!session || session.rails.length === 0) return
      let savedTried: string[] = []
      try {
        const raw = window.sessionStorage.getItem(getTriedStorageKey(session.sessionId))
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed)) {
            savedTried = parsed.filter((x): x is string => typeof x === 'string')
          }
        }
      } catch {
        // Ignore storage restrictions
      }
      if (savedTried.length > 0) {
        setTriedRails(savedTried)
        const nextUntried = session.rails.find((r) => !savedTried.includes(r.id))
        if (nextUntried) {
          setSelectedRail(nextUntried.id)
        }
      }
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [getTriedStorageKey, session])

  const handleContinueToRail = async () => {
    if (!session || session.rails.length === 0) return
    const targetRail = selectedRail || session.rails[0].id
    setActionError(null)
    setResolving(true)
    try {
      const outcome = await checkoutApi.resolveWalletBridgeRail(
        session.sessionId,
        targetRail,
        buyerEmail
      )
      const updatedTried = Array.from(new Set([...triedRails, outcome.providerId]))
      setTriedRails(updatedTried)
      const nextUntried = session.rails.find((r) => !updatedTried.includes(r.id))
      if (nextUntried) {
        setSelectedRail(nextUntried.id)
      }
      try {
        window.sessionStorage.setItem(getTriedStorageKey(session.sessionId), JSON.stringify(updatedTried))
      } catch {
        // Ignore storage restrictions
      }
      setResolving(false)
      window.location.assign(outcome.url)
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to connect to card processor.')
      setResolving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-[65vh] flex flex-col items-center justify-center gap-3 text-slate-300 text-sm">
        <Loader2 className="h-7 w-7 animate-spin text-slate-400" />
        <span>Loading {brandName} checkout</span>
      </div>
    )
  }

  if (loadError || !session) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="rounded-2xl border border-white/10 bg-[#0b1120] p-8 text-center space-y-4">
          <AlertCircle className="h-9 w-9 text-red-400 mx-auto stroke-[1.5]" />
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold text-white">Checkout session unavailable</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              {loadError || 'This checkout session is invalid or has expired.'}
            </p>
          </div>
          <Button asChild variant="outline" className="border-white/15 bg-white/5 text-slate-200 hover:bg-white/10">
            <Link to="/">Return to {brandName}</Link>
          </Button>
        </div>
      </div>
    )
  }

  const formattedAmount = Number(session.amount || 0).toFixed(2)
  const currencyCode = (session.currency || 'USD').toUpperCase()

  if (session.status === 'paid' || session.status === 'succeeded' || session.status === 'completed') {
    return (
      <div className="max-w-lg mx-auto px-4 py-12 animate-fade-in">
        <div className="rounded-2xl border border-emerald-500/30 bg-[#0b1120] overflow-hidden">
          <div className="px-6 py-8 text-center border-b border-white/[0.08]">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 mx-auto flex items-center justify-center text-emerald-400 mb-4">
              <CheckCircle2 className="h-6 w-6 stroke-[1.75]" />
            </div>
            <h1 className="text-xl font-semibold text-white">Payment confirmed</h1>
            <p className="text-xs text-slate-400 mt-1">Settled securely through {brandName}</p>
          </div>
          <div className="p-6 space-y-4 text-xs">
            <div className="rounded-xl bg-[#070b14] border border-white/[0.08] p-4 space-y-3">
              <div className="flex justify-between text-slate-400">
                <span>Merchant</span>
                <span className="font-medium text-white">{session.merchantName}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Order</span>
                <span className="text-slate-200">{session.productName}</span>
              </div>
              <div className="border-t border-white/[0.08] pt-3 flex justify-between items-baseline">
                <span className="text-slate-300 font-medium">Total paid</span>
                <span dir="ltr" className="text-lg font-semibold tabular-nums text-emerald-400">
                  ${formattedAmount} {currencyCode}
                </span>
              </div>
            </div>
            <Button asChild className="w-full h-11 bg-white text-slate-950 hover:bg-slate-200 font-semibold">
              <Link to="/">Return to {brandName}</Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  const recommendedNext =
    triedRails.length > 0 ? session.rails.find((r) => !triedRails.includes(r.id)) : undefined

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12 animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5 stroke-[1.75]" />
          <span>{brandName}</span>
        </Link>
        <div className="inline-flex items-center gap-1.5 text-xs text-slate-400">
          <Lock className="h-3.5 w-3.5 text-emerald-400 stroke-[1.75]" />
          <span>256-bit TLS encrypted</span>
        </div>
      </div>

      <div className="rounded-2xl border border-white/[0.09] bg-[#0b1120] overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Summary */}
        <div className="md:col-span-5 bg-[#080d1a] p-6 sm:p-8 border-b md:border-b-0 md:border-r border-white/[0.08] flex flex-col justify-between gap-8">
          <div className="space-y-6">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-white font-semibold text-xs">
                P
              </div>
              <span className="text-sm font-medium text-white">{session.merchantName || brandName}</span>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs text-slate-400">Amount due</p>
              <div className="flex items-baseline gap-2" dir="ltr">
                <span className="text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums text-white">
                  ${formattedAmount}
                </span>
                <span className="text-xs font-medium text-slate-400">{currencyCode}</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#0b1120] border border-white/[0.07] divide-y divide-white/[0.06] text-xs">
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-slate-400">Order</span>
                <span className="font-medium text-slate-100 truncate">{session.productName}</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-slate-400">Reference</span>
                <span dir="ltr" className="font-mono text-slate-300">{session.paymentRef}</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <span className="text-slate-400">Processing fee</span>
                <span className="text-emerald-400 font-medium">Included</span>
              </div>
            </div>
          </div>

          <div className="space-y-4 pt-2">
            <div className="space-y-2 text-xs text-slate-400">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-slate-400 shrink-0 stroke-[1.5]" />
                <span>Verified merchant checkout protection</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 text-slate-400 shrink-0 stroke-[1.5]" />
                <span>Direct encrypted payment routing</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Rail Picker */}
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div>
              <h1 className="text-base font-semibold text-white">Choose payment option</h1>
              <p className="text-xs text-slate-400 mt-0.5">
                Select one of the enabled card or wallet processors to complete payment
              </p>
            </div>

            {actionError && (
              <div className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-500/35 text-amber-200 text-xs flex items-start gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                <span>{actionError}</span>
              </div>
            )}

            {triedRails.length > 0 && (
              <div className="p-3 rounded-xl bg-emerald-950/35 border border-emerald-500/30 text-emerald-200 text-xs leading-relaxed">
                {recommendedNext ? (
                  <>
                    Card declined or had verification trouble on the previous option? We recommend trying{' '}
                    <strong className="text-white">{recommendedNext.label}</strong> next.
                  </>
                ) : (
                  <>Need another option? Choose any available checkout rail below.</>
                )}
              </div>
            )}

            {session.rails.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/30 text-amber-200 text-xs leading-relaxed">
                All card and wallet processors are temporarily undergoing upstream maintenance right now. Please refresh in a moment or try another checkout method.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {session.rails.map((rail, idx) => {
                    const isSelected = (selectedRail || session.rails[0]?.id) === rail.id
                    const wasTried = triedRails.includes(rail.id)
                    const isRecommended = recommendedNext?.id === rail.id
                    return (
                      <button
                        key={rail.id}
                        type="button"
                        onClick={() => {
                          setSelectedRail(rail.id)
                          setActionError(null)
                        }}
                        className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                          isSelected
                            ? 'bg-[#162038] border-white/35 text-white'
                            : 'bg-[#070b14] border-white/[0.08] text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-xs font-semibold">
                            <CreditCard className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                            <span className="truncate">{rail.label}</span>
                          </div>
                          <p className="text-[11px] text-slate-400 leading-snug">{rail.subtitle}</p>
                          <div
                            className={`text-[10px] ${
                              isRecommended ? 'text-emerald-400 font-medium' : 'text-slate-500'
                            }`}
                          >
                            {isRecommended
                              ? 'Recommended next'
                              : wasTried
                                ? 'Previously tried'
                                : idx === 0
                                  ? 'Primary option'
                                  : 'Available option'}
                          </div>
                        </div>
                        {isSelected && <Check className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />}
                      </button>
                    )
                  })}
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-medium text-slate-300 block">
                    Receipt email (optional)
                  </label>
                  <Input
                    type="email"
                    dir="ltr"
                    placeholder="you@example.com"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    className="h-11 bg-[#070b14] border-white/10 focus-visible:border-white/30 text-white placeholder:text-slate-500"
                  />
                </div>

                <Button
                  size="lg"
                  disabled={resolving || session.status === 'failed' || session.rails.length === 0}
                  onClick={() => void handleContinueToRail()}
                  className="w-full h-12 rounded-xl bg-white text-slate-950 hover:bg-slate-200 font-semibold text-sm cursor-pointer transition-colors"
                >
                  {resolving ? (
                    <span className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Connecting to payment rail...</span>
                    </span>
                  ) : (
                    <span>
                      Pay ${formattedAmount} {currencyCode}
                    </span>
                  )}
                </Button>
              </>
            )}
          </div>

          <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3 w-3 text-emerald-400" />
              <span>Secured by {brandName}</span>
            </span>
            <span dir="ltr" className="font-mono text-slate-500">TLS 1.3</span>
          </div>
        </div>
      </div>
    </div>
  )
}
