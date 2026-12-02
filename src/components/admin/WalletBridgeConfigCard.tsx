import { useState } from 'react'
import { CheckCircle2, Globe, Loader2, RefreshCw, ShieldCheck, Wallet } from 'lucide-react'
import {
  fetchWalletBridgeProviders,
  type UpstreamWalletProviderItem,
  type WalletBridgeSettingsResponse,
} from '@/lib/setupApi'

type WalletBridgeProviderId = 'paygate' | 'card2crypto'

interface WalletBridgeConfigCardProps {
  provider: WalletBridgeProviderId
  title: string
  subtitle: string
  accent: 'purple' | 'sky'
  state: WalletBridgeSettingsResponse
  onChange: (next: WalletBridgeSettingsResponse) => void
  onErrorToast?: (title: string, desc: string) => void
}

const COMMON_PROVIDERS = [
  { id: 'stripe', label: 'stripe — Stripe (US/EU)', name: 'Stripe (US/EU)' },
  { id: 'creditcard', label: 'creditcard — Stix Card', name: 'Stix Card' },
  { id: 'applepay', label: 'applepay — Apple Pay', name: 'Apple Pay' },
  { id: 'googlepay', label: 'googlepay — Google Pay', name: 'Google Pay' },
  { id: 'banxa', label: 'banxa — Banxa', name: 'Banxa' },
  { id: 'meld', label: 'meld — Meld (Multi)', name: 'Meld (Multi)' },
  { id: 'rampnetwork', label: 'rampnetwork — Ramp Network', name: 'Ramp Network' },
  { id: 'paypal', label: 'paypal — PayPal (USA)', name: 'PayPal (USA)' },
  { id: 'robinhood', label: 'robinhood — Robinhood (USA)', name: 'Robinhood (USA)' },
  { id: 'revolut', label: 'revolut — Revolut (EU/EEA)', name: 'Revolut (EU/EEA)' },
  { id: 'coinbase', label: 'coinbase — Coinbase Pay', name: 'Coinbase Pay' },
  { id: 'alchemypay', label: 'alchemypay — Alchemy Pay', name: 'Alchemy Pay' },
  { id: 'moonpay', label: 'moonpay — MoonPay', name: 'MoonPay' },
  { id: 'transfi', label: 'transfi — TransFi', name: 'TransFi' },
]

export default function WalletBridgeConfigCard({
  provider,
  title,
  subtitle,
  accent,
  state,
  onChange,
  onErrorToast,
}: WalletBridgeConfigCardProps) {
  const [checking, setChecking] = useState(false)
  const [upstreamSource, setUpstreamSource] = useState<'live' | 'fallback' | null>(null)
  const [upstreamList, setUpstreamList] = useState<UpstreamWalletProviderItem[]>([])

  const walletValid = /^0x[a-fA-F0-9]{40}$/.test(state.payoutWallet.trim())
  const borderAccent = accent === 'purple' ? 'border-purple-500/35' : 'border-sky-500/35'
  const iconBoxCls =
    accent === 'purple'
      ? 'bg-purple-500/10 text-purple-400 border-purple-500/30'
      : 'bg-sky-500/10 text-sky-400 border-sky-500/30'

  const handleCheckProviders = async () => {
    setChecking(true)
    try {
      const res = await fetchWalletBridgeProviders(provider)
      setUpstreamSource(res.source)
      setUpstreamList(res.providers || [])
    } catch (err: unknown) {
      onErrorToast?.('Provider Check Failed', err instanceof Error ? err.message : 'Unable to reach provider API')
    } finally {
      setChecking(false)
    }
  }

  const toggleAllowedProvider = (id: string) => {
    const clean = id.toLowerCase()
    const current = state.allowedProviders || []
    const exists = current.includes(clean)
    const next = exists ? current.filter((x) => x !== clean) : [...current, clean]
    onChange({ ...state, allowedProviders: next })
  }

  const railPool: UpstreamWalletProviderItem[] = (() => {
    const map = new Map<string, UpstreamWalletProviderItem>()
    for (const p of COMMON_PROVIDERS) {
      map.set(p.id, { id: p.id, provider_name: p.name, status: 'documented' })
    }
    for (const item of upstreamList) {
      map.set(item.id.toLowerCase(), item)
    }
    return Array.from(map.values())
  })()

  return (
    <div className={`rounded-3xl bg-[#060b20]/90 border ${borderAccent} p-6 sm:p-8 space-y-6 w-full max-w-full min-w-0`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-2xl border ${iconBoxCls}`}>
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white flex flex-wrap items-center gap-2">
              <span>{title}</span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                  state.isConfigured && state.enabled
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {state.isConfigured && state.enabled ? 'Active in MongoDB' : 'Disabled'}
              </span>
            </h3>
            <p className="text-xs text-slate-300">{subtitle}</p>
          </div>
        </div>

        <label className={`inline-flex items-center gap-2.5 cursor-pointer select-none px-3.5 py-2 rounded-xl bg-[#030614] border ${borderAccent}`}>
          <input
            type="checkbox"
            checked={state.enabled}
            onChange={(e) => onChange({ ...state, enabled: e.target.checked })}
            className="accent-cyan-400 w-4 h-4 cursor-pointer"
          />
          <span className="text-xs font-bold text-white">Enable Gateway</span>
        </label>
      </div>

      {/* Payout Wallet (USDC Polygon) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>USDC (Polygon) Payout Wallet Address (Self-Custodial 0x...)</span>
          </label>
          {state.payoutWallet.trim() && (
            <span className={`text-[10px] font-mono ${walletValid ? 'text-emerald-400' : 'text-red-400'}`}>
              {walletValid ? 'Valid Polygon Address' : 'Must be 0x + 40 hex chars'}
            </span>
          )}
        </div>
        <input
          type="text"
          value={state.payoutWallet}
          onChange={(e) => onChange({ ...state, payoutWallet: e.target.value })}
          placeholder="0xYourPolygonUsdcWalletAddress..."
          className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
        />
        <p className="text-[11px] text-slate-400">
          No API keys needed — settled customer card payments convert and transfer USDC (Polygon) directly to this address.
        </p>
      </div>

      {/* Checkout Routing Mode & Preferred Provider */}
      {provider === 'paygate' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200">Checkout Routing Mode</label>
              <select
                value={state.routingMode}
                onChange={(e) => {
                  const nextMode =
                    e.target.value === 'provider'
                      ? 'provider'
                      : e.target.value === 'selected'
                        ? 'selected'
                        : 'multi'
                  const nextAllowed =
                    nextMode === 'selected' && (!state.allowedProviders || state.allowedProviders.length === 0)
                      ? ['stripe', 'paypal', 'revolut', 'venmo', 'coinbase', 'alchemypay', 'sardine', 'interac', 'binance', 'particle']
                      : state.allowedProviders
                  onChange({ ...state, routingMode: nextMode, allowedProviders: nextAllowed })
                }}
                className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white text-xs focus:outline-none"
              >
                <option value="selected">Selected Rails Only (PGX Custom Checkout Picker)</option>
                <option value="multi">Smart Multi-Provider Hosted (All Geo Rails)</option>
                <option value="provider">Direct Single Provider (Skip Picker, e.g. Stripe)</option>
              </select>
            </div>

            {state.routingMode === 'provider' ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-200">
                  Direct Provider (used when Direct Single mode is selected)
                </label>
                <select
                  value={COMMON_PROVIDERS.some((p) => p.id === state.defaultProvider) ? state.defaultProvider : 'stripe'}
                  onChange={(e) => onChange({ ...state, defaultProvider: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
                >
                  {COMMON_PROVIDERS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400">
                  Buyers go straight to this single rail without an extra selection step.
                </p>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[#030614] border border-purple-500/25 text-[11px] text-slate-300 flex items-center justify-between gap-3">
                <div>
                  <span className="font-bold text-purple-300 block">
                    {state.routingMode === 'selected'
                      ? `${state.allowedProviders?.length || 0} rails selected for buyers`
                      : 'Hosted Multi-Provider Mode'}
                  </span>
                  <span className="text-slate-400">
                    {state.routingMode === 'selected'
                      ? 'Only checked rails below appear on the PGX checkout page.'
                      : 'Shows all geo-available rails automatically.'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {state.routingMode === 'selected' && (
            <div className="p-4 rounded-2xl bg-[#030614] border border-purple-500/30 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-white block">
                    Select Which Gate 4 Rails Customers Can Choose
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Checked rails appear inside PGX&apos;s white-label rail selector with automatic decline recommendations.
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...state,
                        allowedProviders: [
                          'stripe',
                          'paypal',
                          'revolut',
                          'venmo',
                          'coinbase',
                          'alchemypay',
                          'sardine',
                          'interac',
                          'binance',
                          'particle',
                        ],
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                  >
                    Up to 3% &amp; Unique (No #3 Overlap)
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCheckProviders()}
                    className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                  >
                    Sync Live List
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-56 overflow-y-auto pr-1">
                {railPool.map((item) => {
                  const id = item.id.toLowerCase()
                  const checked = (state.allowedProviders || []).includes(id)
                  const parsedFee = item.fees ? Number.parseFloat(item.fees.replace(/[^0-9.]/g, '')) : NaN
                  const isExpensive = Number.isFinite(parsedFee) && parsedFee > 3
                  return (
                    <label
                      key={id}
                      className={`p-2.5 rounded-xl border text-left cursor-pointer flex items-start gap-2 transition-colors ${
                        checked
                          ? 'bg-purple-500/15 border-purple-400/60 text-white'
                          : 'bg-[#060b20] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAllowedProvider(id)}
                        className="accent-purple-400 mt-0.5 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-bold truncate">{item.provider_name}</span>
                          {item.fees && (
                            <span
                              className={`text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                                isExpensive
                                  ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {item.fees}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 truncate">
                          {id}
                          {item.minimum_amount ? ` · $${item.minimum_amount}+` : ''}
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="p-3.5 rounded-xl bg-[#030614] border border-sky-500/25 text-xs text-slate-300 leading-relaxed">
          <span className="font-bold text-sky-300 block mb-0.5">Smart Hosted Routing (pay.php) Active</span>
          Card2Crypto signs card rail redirects internally inside <code className="text-cyan-300">pay.php</code> and automatically displays <strong className="text-white">Stripe (US/EU)</strong>, Stix, Apple Pay, Google Pay, and local rails matched to each buyer&apos;s country.
        </div>
      )}

      {/* Endpoints & White-Label Custom Domain */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-cyan-400" />
            <span>API Base URL (supports dedicated DDoS endpoint)</span>
          </label>
          <input
            type="url"
            value={state.apiBaseUrl}
            onChange={(e) => onChange({ ...state, apiBaseUrl: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/25 text-white font-mono text-xs focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-200">Checkout Base URL</label>
          <input
            type="url"
            value={state.checkoutBaseUrl}
            onChange={(e) => onChange({ ...state, checkoutBaseUrl: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/25 text-white font-mono text-xs focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-200">White-Label Domain (optional)</label>
          <input
            type="text"
            value={state.whiteLabelDomain}
            onChange={(e) => onChange({ ...state, whiteLabelDomain: e.target.value })}
            placeholder="checkout.pgxgateway.com (optional)"
            className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-slate-700 text-white font-mono text-xs focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-200">Webhook Base URL</label>
          <input
            type="url"
            value={state.webhookBaseUrl}
            onChange={(e) => onChange({ ...state, webhookBaseUrl: e.target.value })}
            className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-slate-700 text-white font-mono text-xs focus:outline-none"
          />
        </div>
      </div>

      {/* Live Upstream Rail Inspector */}
      <div className="pt-2 border-t border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={checking}
            onClick={() => void handleCheckProviders()}
            className="px-4 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {checking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Check Active Rails</span>
          </button>

          {upstreamSource && (
            <span className="text-[11px] font-mono text-slate-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {upstreamSource === 'live'
                  ? `Live upstream list (${upstreamList.length} rails)`
                  : 'Documented reference rails'}
              </span>
            </span>
          )}
        </div>

        {upstreamList.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-40 overflow-y-auto pr-1">
            {upstreamList.map((item) => {
              const isActive = String(item.status || '').toLowerCase() === 'active'
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={provider !== 'paygate'}
                  onClick={() => {
                    if (provider === 'paygate') {
                      onChange({ ...state, routingMode: 'provider', defaultProvider: item.id })
                    }
                  }}
                  className={`p-2 rounded-lg bg-[#030614] border border-slate-800 text-left ${
                    provider === 'paygate' ? 'hover:border-cyan-500/40 cursor-pointer' : 'cursor-default'
                  }`}
                  title={
                    provider === 'paygate'
                      ? 'Click to select as Direct Provider'
                      : 'Displayed automatically inside Card2Crypto Smart Hosted page when active for buyer region'
                  }
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-white truncate">{item.provider_name}</span>
                    <span
                      className={`text-[9px] font-mono px-1.5 py-0.5 rounded ${
                        isActive
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">
                    {item.id} {item.minimum_amount ? `· min ${item.minimum_amount} ${item.minimum_currency || ''}` : ''}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
