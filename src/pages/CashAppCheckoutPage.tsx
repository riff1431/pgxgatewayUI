import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useBranding } from '@/context/BrandingContext'
import { checkoutApi, type CashAppCheckoutSessionInfo } from '@/lib/checkoutApi'

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function CashAppCheckoutPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>()
  const { branding } = useBranding()
  const rawBrand = branding.siteName || 'PGX Gateway'
  const brandName = rawBrand.replace(/\s+Platform$/i, '')

  const [session, setSession] = useState<CashAppCheckoutSessionInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Deferred email capture state (only shown if API caller omitted customerEmail)
  const [payerEmail, setPayerEmail] = useState('')
  const [payerName, setPayerName] = useState('')
  const [submittingEmail, setSubmittingEmail] = useState(false)

  // Countdown, polling & retry states
  const [remainingMs, setRemainingMs] = useState<number>(15 * 60 * 1000)
  const [manualChecking, setManualChecking] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const syncRemainingFromSession = useCallback((data: CashAppCheckoutSessionInfo) => {
    if (!data.countdownEndsAt) return
    const endMs = new Date(data.countdownEndsAt).getTime()
    if (!Number.isNaN(endMs)) {
      setRemainingMs(Math.max(0, endMs - Date.now()))
    }
  }, [])

  useEffect(() => {
    let active = true
    const load = async () => {
      if (!sessionId) {
        setLoadError('Missing Cash App checkout session identifier.')
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        const data = await checkoutApi.getCashAppSession(sessionId)
        if (!active) return
        setSession(data)
        syncRemainingFromSession(data)
        setLoadError(null)
      } catch (err) {
        if (!active) return
        setLoadError(err instanceof Error ? err.message : 'Unable to load Cash App checkout.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [sessionId, syncRemainingFromSession])

  // Countdown ticker anchored to server payment creation time
  useEffect(() => {
    if (!session || session.needsEmail || session.status !== 'pending' || !session.countdownEndsAt) {
      return
    }
    const endMs = new Date(session.countdownEndsAt).getTime()
    if (Number.isNaN(endMs)) return

    const tick = () => {
      setRemainingMs(Math.max(0, endMs - Date.now()))
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [session])

  // Poll server every 5 seconds while pending & timer not expired
  useEffect(() => {
    if (
      !session ||
      session.needsEmail ||
      session.status !== 'pending' ||
      remainingMs <= 0
    ) {
      return
    }

    let cancelled = false
    const intervalId = window.setInterval(async () => {
      try {
        const latest = await checkoutApi.pollCashAppStatus(session.paymentRef)
        if (cancelled) return
        setSession(latest)
        syncRemainingFromSession(latest)
      } catch {
        // Keep silent between 5s polls
      }
    }, 5000)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
    }
  }, [session, remainingMs, syncRemainingFromSession])

  const handleManualCheck = async () => {
    if (!session) return
    setActionError(null)
    setManualChecking(true)
    try {
      const latest = await checkoutApi.pollCashAppStatus(session.paymentRef)
      setSession(latest)
      syncRemainingFromSession(latest)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to check payment status right now.')
    } finally {
      setManualChecking(false)
    }
  }

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) return
    const cleanEmail = payerEmail.trim().toLowerCase()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setActionError('Please enter a valid email address.')
      return
    }
    setActionError(null)
    setSubmittingEmail(true)
    try {
      const updated = await checkoutApi.initiateCashAppWithEmail(session.paymentRef, {
        email: cleanEmail,
        name: payerName.trim() || undefined,
      })
      setSession(updated)
      syncRemainingFromSession(updated)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create Cash App QR code.')
    } finally {
      setSubmittingEmail(false)
    }
  }

  const handleRetry = async () => {
    if (!session) return
    setActionError(null)
    setRetrying(true)
    try {
      const refreshed = await checkoutApi.retryCashAppAttempt(
        session.paymentRef,
        session.customerEmail || payerEmail.trim() || undefined
      )
      setSession(refreshed)
      syncRemainingFromSession(refreshed)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create a fresh Cash App QR.')
    } finally {
      setRetrying(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 flex flex-col items-center justify-center gap-4 text-center">
        <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center">
          <Loader2 className="h-7 w-7 text-emerald-400 animate-spin" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-bold text-white">Preparing Cash App Checkout...</p>
          <p className="text-xs text-slate-400">Connecting securely via {brandName}</p>
        </div>
      </div>
    )
  }

  if (loadError || !session) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12 space-y-5">
        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/35 text-center space-y-3">
          <AlertCircle className="h-10 w-10 text-red-400 mx-auto" />
          <h1 className="text-lg font-bold text-white">Session Unavailable</h1>
          <p className="text-xs text-red-200">{loadError || 'This Cash App payment link could not be found.'}</p>
          <Button asChild variant="outline" size="sm" className="mt-2">
            <Link to="/">
              <ArrowLeft className="h-4 w-4 mr-1.5" /> Return to {brandName}
            </Link>
          </Button>
        </div>
      </div>
    )
  }

  const isCompleted = session.status === 'completed'
  const isPartiallyPaid = session.status === 'partially_paid' || Boolean(session.partiallyPaid)
  const isFailedOrExpired = session.status === 'failed' || (session.status === 'pending' && !session.needsEmail && remainingMs <= 0)
  const safeReturnUrl = session.successUrl && session.successUrl.startsWith('http') ? session.successUrl : ''

  return (
    <div className="max-w-lg mx-auto px-3 sm:px-4 py-6 sm:py-10 space-y-5 animate-fade-in">
      {/* Top Security Badges */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300">
          <Lock className="h-3.5 w-3.5 text-emerald-400" />
          <span>{brandName} Encrypted Cash App</span>
        </span>
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 border border-emerald-400/40 text-emerald-300">
          <ShieldCheck className="h-3 w-3" /> USD · United States
        </span>
      </div>

      {/* Main Payment Card */}
      <div className="rounded-3xl bg-[#070e27]/95 border border-emerald-500/35 p-5 sm:p-7 shadow-[0_0_30px_rgba(16,185,129,0.14)] space-y-5">
        {/* Merchant & Order Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              {session.merchantName}
            </p>
            <h1 className="text-lg sm:text-xl font-extrabold text-white mt-0.5">
              Pay with Cash App
            </h1>
            <p className="text-xs font-mono text-slate-400 mt-1">
              Order: <span className="text-slate-200 font-semibold">{session.orderId}</span>
            </p>
          </div>
          <div className="text-right shrink-0">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 block">Total Due</span>
            <span className="text-2xl font-black text-emerald-400 font-mono">
              ${session.amount.toFixed(2)}
            </span>
            <span className="text-[10px] text-slate-400 block font-mono">{session.currency}</span>
          </div>
        </div>

        {actionError && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/35 text-xs text-red-200 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
        )}

        {/* COMPLETED STATE */}
        {isCompleted ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-9 w-9 text-emerald-400" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-extrabold text-white">Payment Confirmed!</h2>
              <p className="text-xs text-slate-300">
                Your ${session.amount.toFixed(2)} USD Cash App payment for{' '}
                <span className="font-mono text-emerald-300">{session.orderId}</span> has been verified.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#040817] border border-slate-800 text-[11px] font-mono text-slate-400 flex items-center justify-between">
              <span>Reference</span>
              <span className="text-white">{session.paymentRef}</span>
            </div>
            {safeReturnUrl && (
              <a
                href={safeReturnUrl}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Check className="h-4 w-4" /> Continue to {session.merchantName}
              </a>
            )}
          </div>
        ) : isPartiallyPaid ? (
          <div className="py-4 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-amber-500/15 border border-amber-400/50 flex items-center justify-center mx-auto">
              <AlertCircle className="h-7 w-7 text-amber-400" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-amber-300">Partial Payment Detected</h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Less than the required ${session.amount.toFixed(2)} USD was sent via Cash App
                {session.partiallyPaidAmount !== undefined
                  ? ` ($${session.partiallyPaidAmount.toFixed(2)} received)`
                  : ''}
                . Please contact support with reference{' '}
                <span className="font-mono text-white">{session.paymentRef}</span> to resolve or complete the order.
              </p>
            </div>
          </div>
        ) : session.needsEmail ? (
          /* EMAIL COLLECTION FALLBACK */
          <form onSubmit={handleSubmitEmail} className="space-y-4">
            <p className="text-xs text-slate-300 leading-relaxed">
              Enter your email address (and name if you wish) to generate your personal Cash App QR code and payment button.
            </p>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 block">Email Address *</label>
              <Input
                type="email"
                required
                value={payerEmail}
                onChange={(e) => setPayerEmail(e.target.value)}
                placeholder="you@example.com"
                className="bg-[#040817] border-slate-700 text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 block">Full Name (Optional)</label>
              <Input
                type="text"
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                placeholder="Jane Doe"
                className="bg-[#040817] border-slate-700 text-white"
              />
            </div>
            <Button
              type="submit"
              disabled={submittingEmail}
              className="w-full py-5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer"
            >
              {submittingEmail ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" /> Generating Cash App QR...
                </>
              ) : (
                <>
                  <QrCode className="h-4 w-4 mr-2" /> Continue to Cash App
                </>
              )}
            </Button>
          </form>
        ) : isFailedOrExpired ? (
          /* EXPIRED / FAILED STATE -> HIDE QR & OFFER FRESH ATTEMPT */
          <div className="py-5 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-amber-500/15 border border-amber-400/40 flex items-center justify-center mx-auto">
              <Clock className="h-7 w-7 text-amber-400" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-white">
                {session.status === 'failed' && session.failureCategory !== 'incomplete'
                  ? 'Cash App Payment Not Completed'
                  : '15-Minute Timer Expired'}
              </h2>
              <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
                For your security, the Cash App QR code has been hidden. Click below to generate a fresh QR code and retry your ${session.amount.toFixed(2)} order.
              </p>
            </div>
            <Button
              type="button"
              onClick={handleRetry}
              disabled={retrying}
              className="w-full py-5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer"
            >
              {retrying ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" /> Creating New QR Code...
                </>
              ) : (
                <>
                  <RefreshCw className="h-4 w-4 mr-2" /> Generate New Cash App QR
                </>
              )}
            </Button>
          </div>
        ) : (
          /* ACTIVE PENDING STATE: QR CODE + OPEN CASH APP BUTTON + 15M TIMER */
          <div className="space-y-5">
            {/* Timer Bar */}
            <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30">
              <span className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                <Clock className="h-4 w-4 text-amber-400" />
                Complete payment within
              </span>
              <span className="text-base font-black font-mono text-amber-300 tracking-wider">
                {formatRemaining(remainingMs)}
              </span>
            </div>

            {/* White-framed Cash App QR Code for instant mobile scan */}
            {session.qrUrl && (
              <div className="flex flex-col items-center space-y-2.5">
                <div className="p-3.5 bg-white rounded-2xl shadow-[0_0_24px_rgba(255,255,255,0.12)]">
                  <img
                    src={session.qrUrl}
                    alt="Cash App QR code"
                    className="w-52 h-52 sm:w-56 sm:h-56 object-contain"
                  />
                </div>
                <p className="text-[11px] text-slate-400 text-center">
                  Open <strong className="text-slate-200">Cash App</strong> on your phone and scan this QR code
                </p>
              </div>
            )}

            {/* Open Cash App Mobile Button */}
            {session.cashappUrl && (
              <a
                href={session.cashappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-4 rounded-xl bg-[#00D632] hover:bg-[#00bf2c] text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(0,214,50,0.3)] transition-all"
              >
                <Smartphone className="h-4 w-4" />
                <span>Open Cash App</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-80" />
              </a>
            )}

            {/* Live Polling Footer */}
            <div className="pt-2 border-t border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                Waiting for Cash App confirmation (auto-checks every 5s)
              </span>
              <button
                type="button"
                onClick={handleManualCheck}
                disabled={manualChecking}
                className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-semibold cursor-pointer disabled:opacity-50 self-start sm:self-auto"
              >
                {manualChecking ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshCw className="h-3 w-3" />
                )}
                <span>Refresh Status</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Cancel / Return Link */}
      {!isCompleted && session.cancelUrl && session.cancelUrl.startsWith('http') && (
        <div className="text-center">
          <a
            href={session.cancelUrl}
            className="text-xs text-slate-400 hover:text-white underline underline-offset-4"
          >
            Cancel &amp; return to store
          </a>
        </div>
      )}
    </div>
  )
}
