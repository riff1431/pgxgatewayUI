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
  { id: 'stripe', label: 'stripe — Stripe (US/EU)' },
  { id: 'creditcard', label: 'creditcard — Stix Card' },
  { id: 'applepay', label: 'applepay — Apple Pay' },
  { id: 'googlepay', label: 'googlepay — Google Pay' },
  { id: 'banxa', label: 'banxa — Banxa' },
  { id: 'meld', label: 'meld — Meld (Multi)' },
  { id: 'rampnetwork', label: 'rampnetwork — Ramp Network' },
  { id: 'paypal', label: 'paypal — PayPal (USA)' },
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Checkout Routing Mode</label>
            <select
              value={state.routingMode}
              onChange={(e) =>
                onChange({ ...state, routingMode: e.target.value === 'provider' ? 'provider' : 'multi' })
              }
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white text-xs focus:outline-none"
            >
              <option value="multi">Smart Multi-Provider Hosted (Geo-adaptive pay.php)</option>
              <option value="provider">Direct Single Provider (e.g. Stripe US/EU)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">
              Preferred Direct Provider (used when Direct mode is selected)
            </label>
            <select
              value={COMMON_PROVIDERS.some((p) => p.id === state.defaultProvider) ? state.defaultProvider : 'custom'}
              onChange={(e) => {
                const v = e.target.value
                if (v !== 'custom') {
                  onChange({ ...state, defaultProvider: v })
                }
              }}
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
            >
              {COMMON_PROVIDERS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400">
              Note: <code className="text-cyan-300">stripe</code> supports USD (USA buyers) &amp; EUR (EU buyers); non-USD/EUR orders automatically fall back to Smart Multi-Provider.
            </p>
          </div>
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
