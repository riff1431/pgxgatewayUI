import { useState, useEffect, useCallback } from 'react'
import {
  DollarSign,
  CheckCircle2,
  Loader2,
  Phone,
  MessageSquare,
  Sparkles,
  ExternalLink,
  KeyRound,
  Webhook,
  Coins,
  RefreshCw,
  Plus,
  Trash2,
  Activity,
  Repeat,
  BellRing,
  Smartphone,
} from 'lucide-react'
import {
  createDefaultStripeRotatorState,
  DEFAULT_STRIPE_BLOCKED_COUNTRIES,
  DEFAULT_STRIPE_COUNTRY_BLOCK_MESSAGE,
  createDefaultUltimateState,
  createDefaultWalletBridgeState,
  fetchPlatformSettings,
  fetchStripeRotatorHealth,
  mapWalletBridgeResponseToState,
  sendTestStripeBridgeAlert,
  testPayEasyConnection,
  updatePlatformSettings,
  type BuiltInStripeBridgeId,
  type EcomBridgesSettingsMap,
  type EcomBridgeStripeEntry,
  type StripeRotatorCustomBridge,
  type StripeRotatorHealthResponse,
  type StripeRotatorSettingsResponse,
  type UltimateSettingsResponse,
  type WalletBridgeSettingsResponse,
} from '@/lib/setupApi'
import { adminApi } from '@/lib/adminApi'
import WalletBridgeConfigCard from './WalletBridgeConfigCard'

interface PlatformSettingsTabProps {
  onSuccessToast?: (title: string, desc: string) => void
  onErrorToast?: (title: string, desc: string) => void
}

function GithubIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
      />
    </svg>
  )
}

export default function PlatformSettingsTab({ onSuccessToast, onErrorToast }: PlatformSettingsTabProps) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Settings state
  const [setupFeePriceUSD, setSetupFeePriceUSD] = useState<number>(450.0)
  const [officialGithubHandle, setOfficialGithubHandle] = useState('pgxgateway')
  const [affiliateCommissionRate, setAffiliateCommissionRate] = useState<number>(20.0)
  const [supportWhatsapp, setSupportWhatsapp] = useState('+1 (437) 577-8785')

  // 1pay.cx Card-to-Crypto Bridge #3 DB Credentials
  const [onePayEnabled, setOnePayEnabled] = useState(false)
  const [onePayConfigured, setOnePayConfigured] = useState(false)
  const [onePayWebhookUrl, setOnePayWebhookUrl] = useState('https://api.pgxgateway.com/api/v1/webhooks/1pay')
  const [onePayLiveApiKey, setOnePayLiveApiKey] = useState('')
  const [onePayTestApiKey, setOnePayTestApiKey] = useState('')
  const [onePayLiveWebhookSecret, setOnePayLiveWebhookSecret] = useState('')
  const [onePayTestWebhookSecret, setOnePayTestWebhookSecret] = useState('')
  const [onePayLiveEndpointSecret, setOnePayLiveEndpointSecret] = useState('')
  const [onePayCustomCheckoutEnabled, setOnePayCustomCheckoutEnabled] = useState(false)
  const [onePayCustomCheckoutApiBase, setOnePayCustomCheckoutApiBase] = useState('https://pay.pgxgateway.com/api')
  const [onePayCustomCheckoutFrontendBase, setOnePayCustomCheckoutFrontendBase] = useState('https://pgxgateway.com')

  // Bridge #9 — PayEasy Cash App Credentials (stored in MongoDB)
  const [payeasyEnabled, setPayeasyEnabled] = useState(false)
  const [payeasyConfigured, setPayeasyConfigured] = useState(false)
  const [payeasySiteId, setPayeasySiteId] = useState('')
  const [payeasyApiToken, setPayeasyApiToken] = useState('')
  const [payeasyWebhookSecret, setPayeasyWebhookSecret] = useState('')
  const [payeasyWebhookUrl, setPayeasyWebhookUrl] = useState('https://api.pgxgateway.com/api/v1/webhooks/payeasy')
  const [testingPayeasy, setTestingPayeasy] = useState(false)
  const [payeasyTestStatus, setPayeasyTestStatus] = useState<{ ok: boolean; message: string } | null>(null)

  // NOWPayments Automated Crypto Payout Credentials (stored in MongoDB)
  const [npEnabled, setNpEnabled] = useState(false)
  const [npConfigured, setNpConfigured] = useState(false)
  const [npAutoPayoutEnabled, setNpAutoPayoutEnabled] = useState(false)
  const [npMinAutoPayoutUSD, setNpMinAutoPayoutUSD] = useState<number>(10)
  const [npDefaultCurrency, setNpDefaultCurrency] = useState('usdcmatic')
  const [npIpnCallbackUrl, setNpIpnCallbackUrl] = useState('https://api.pgxgateway.com/api/v1/webhooks/nowpayments')
  const [npApiKey, setNpApiKey] = useState('')
  const [npIpnSecret, setNpIpnSecret] = useState('')
  const [npEmail, setNpEmail] = useState('')
  const [npPassword, setNpPassword] = useState('')
  const [npCheckingBal, setNpCheckingBal] = useState(false)
  const [npBalanceText, setNpBalanceText] = useState<string | null>(null)
  const [npRunningSweep, setNpRunningSweep] = useState(false)

  // Gateway #4 (WithoutKYC / PayGate.to), Gateway #5 (Card2Crypto), & Gateway #6 (PGX Ultimate)
  const [paygateState, setPaygateState] = useState<WalletBridgeSettingsResponse>(() =>
    createDefaultWalletBridgeState('paygate')
  )
  const [card2cryptoState, setCard2cryptoState] = useState<WalletBridgeSettingsResponse>(() =>
    createDefaultWalletBridgeState('card2crypto')
  )
  const [ultimateState, setUltimateState] = useState<UltimateSettingsResponse>(() =>
    createDefaultUltimateState()
  )
  const [stripeRotatorState, setStripeRotatorState] = useState<StripeRotatorSettingsResponse>(() =>
    createDefaultStripeRotatorState()
  )
  const [blockedCountriesInput, setBlockedCountriesInput] = useState<string>(() =>
    DEFAULT_STRIPE_BLOCKED_COUNTRIES.join(', ')
  )
  const parseBlockedCountryCodes = (raw: string) =>
    Array.from(
      new Set(
        raw
          .split(/[^a-zA-Z]+/)
          .map((c) => c.trim().toUpperCase())
          .filter((c) => /^[A-Z]{2}$/.test(c))
      )
    )
  const [checkingRotatorHealth, setCheckingRotatorHealth] = useState(false)
  const [sendingTestAlert, setSendingTestAlert] = useState(false)
  const [rotatorHealth, setRotatorHealth] = useState<StripeRotatorHealthResponse | null>(null)
  const [expandedCustomBridgeKeys, setExpandedCustomBridgeKeys] = useState<Record<number, boolean>>({})
  const emptyBridgeEntry = (): EcomBridgeStripeEntry => ({
    testPublishableKey: '',
    testSecretKey: '',
    testWebhookSecret: '',
    livePublishableKey: '',
    liveSecretKey: '',
    liveWebhookSecret: '',
  })
  const [ecomBridgesState, setEcomBridgesState] = useState<EcomBridgesSettingsMap>(() => ({
    marketplace: emptyBridgeEntry(),
    leads: emptyBridgeEntry(),
    zenvora: emptyBridgeEntry(),
  }))

  const loadSettings = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchPlatformSettings()
      setSetupFeePriceUSD(data.setupFeePriceUSD ?? 450.0)
      setOfficialGithubHandle(data.officialGithubHandle || 'pgxgateway')
      setAffiliateCommissionRate(data.affiliateCommissionRate ?? 20.0)
      setSupportWhatsapp(
        data.supportWhatsapp && data.supportWhatsapp !== '+1 (800) 749-4283'
          ? data.supportWhatsapp
          : '+1 (437) 577-8785'
      )
      if (data.onePay) {
        setOnePayEnabled(Boolean(data.onePay.enabled))
        setOnePayConfigured(Boolean(data.onePay.isConfigured))
        setOnePayWebhookUrl(data.onePay.webhookUrl || 'https://api.pgxgateway.com/api/v1/webhooks/1pay')
        setOnePayLiveApiKey(data.onePay.liveApiKey || '')
        setOnePayTestApiKey(data.onePay.testApiKey || '')
        setOnePayLiveWebhookSecret(data.onePay.liveWebhookSecret || '')
        setOnePayTestWebhookSecret(data.onePay.testWebhookSecret || '')
        setOnePayLiveEndpointSecret(data.onePay.liveEndpointSecret || '')
        setOnePayCustomCheckoutEnabled(Boolean(data.onePay.customCheckoutEnabled))
        setOnePayCustomCheckoutApiBase(data.onePay.customCheckoutApiBase || 'https://pay.pgxgateway.com/api')
        setOnePayCustomCheckoutFrontendBase(data.onePay.customCheckoutFrontendBase || 'https://pgxgateway.com')
      }
      if (data.nowPayments) {
        setNpEnabled(Boolean(data.nowPayments.enabled))
        setNpConfigured(Boolean(data.nowPayments.isConfigured))
        setNpAutoPayoutEnabled(Boolean(data.nowPayments.autoPayoutEnabled))
        setNpMinAutoPayoutUSD(data.nowPayments.minAutoPayoutUSD ?? 10)
        setNpDefaultCurrency(data.nowPayments.defaultCurrency || 'usdcmatic')
        setNpIpnCallbackUrl(
          data.nowPayments.ipnCallbackUrl || 'https://api.pgxgateway.com/api/v1/webhooks/nowpayments'
        )
        setNpApiKey(data.nowPayments.apiKey || '')
        setNpIpnSecret(data.nowPayments.ipnSecret || '')
        setNpEmail(data.nowPayments.email || '')
        setNpPassword(data.nowPayments.password || '')
      }
      setPaygateState(mapWalletBridgeResponseToState('paygate', data.paygate))
      setCard2cryptoState(mapWalletBridgeResponseToState('card2crypto', data.card2crypto))
      setUltimateState(createDefaultUltimateState(data.ultimate))
      const nextRotator = createDefaultStripeRotatorState(data.stripeRotator)
      setStripeRotatorState(nextRotator)
      setBlockedCountriesInput((nextRotator.blockedCountries || DEFAULT_STRIPE_BLOCKED_COUNTRIES).join(', '))
      if (data.payeasy) {
        setPayeasyEnabled(Boolean(data.payeasy.enabled))
        setPayeasyConfigured(Boolean(data.payeasy.isConfigured))
        setPayeasySiteId(data.payeasy.siteId || '')
        setPayeasyApiToken(data.payeasy.apiToken || '')
        setPayeasyWebhookSecret(data.payeasy.webhookSecret || '')
        setPayeasyWebhookUrl(data.payeasy.webhookUrl || 'https://api.pgxgateway.com/api/v1/webhooks/payeasy')
      }
      if (data.ecomBridges) {
        setEcomBridgesState({
          marketplace: { ...emptyBridgeEntry(), ...data.ecomBridges.marketplace },
          leads: { ...emptyBridgeEntry(), ...data.ecomBridges.leads },
          zenvora: { ...emptyBridgeEntry(), ...data.ecomBridges.zenvora },
        })
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error connecting to backend'
      onErrorToast?.('Failed to load platform settings', message)
    } finally {
      setLoading(false)
    }
  }, [onErrorToast])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const updated = await updatePlatformSettings({
        setupFeePriceUSD: Number(setupFeePriceUSD),
        officialGithubHandle: officialGithubHandle.trim().replace(/^@/, ''),
        affiliateCommissionRate: Number(affiliateCommissionRate),
        supportWhatsapp: supportWhatsapp.trim(),
        onePay: {
          enabled: onePayEnabled,
          webhookUrl: onePayWebhookUrl.trim(),
          liveApiKey: onePayLiveApiKey,
          testApiKey: onePayTestApiKey,
          liveWebhookSecret: onePayLiveWebhookSecret,
          testWebhookSecret: onePayTestWebhookSecret,
          liveEndpointSecret: onePayLiveEndpointSecret,
          customCheckoutEnabled: onePayCustomCheckoutEnabled,
          customCheckoutApiBase: onePayCustomCheckoutApiBase.trim(),
          customCheckoutFrontendBase: onePayCustomCheckoutFrontendBase.trim(),
        },
        nowPayments: {
          enabled: npEnabled,
          autoPayoutEnabled: npAutoPayoutEnabled,
          minAutoPayoutUSD: Number(npMinAutoPayoutUSD),
          defaultCurrency: npDefaultCurrency.trim().toLowerCase(),
          ipnCallbackUrl: npIpnCallbackUrl.trim(),
          apiKey: npApiKey,
          ipnSecret: npIpnSecret,
          email: npEmail.trim().toLowerCase(),
          password: npPassword,
        },
        paygate: paygateState,
        card2crypto: card2cryptoState,
        ultimate: ultimateState,
        stripeRotator: {
          enabled: stripeRotatorState.enabled,
          failoverEnabled: stripeRotatorState.failoverEnabled,
          alertsEnabled: stripeRotatorState.alertsEnabled,
          healthMonitorEnabled: stripeRotatorState.healthMonitorEnabled,
          alertEmail: stripeRotatorState.alertEmail,
          alertCooldownMinutes: stripeRotatorState.alertCooldownMinutes,
          countryBlockingEnabled: stripeRotatorState.countryBlockingEnabled ?? true,
          blockedCountries: parseBlockedCountryCodes(blockedCountriesInput),
          countryBlockMessage:
            stripeRotatorState.countryBlockMessage || DEFAULT_STRIPE_COUNTRY_BLOCK_MESSAGE,
          enabledBuiltInBridges: stripeRotatorState.enabledBuiltInBridges,
          builtInWeights: stripeRotatorState.builtInWeights,
          customBridges: stripeRotatorState.customBridges,
        },
        payeasy: {
          enabled: payeasyEnabled,
          siteId: payeasySiteId.trim(),
          apiToken: payeasyApiToken,
          webhookSecret: payeasyWebhookSecret,
          webhookUrl: payeasyWebhookUrl.trim(),
        },
        ecomBridges: ecomBridgesState,
      })
      if (updated?.onePay) {
        setOnePayEnabled(Boolean(updated.onePay.enabled))
        setOnePayConfigured(Boolean(updated.onePay.isConfigured))
        setOnePayWebhookUrl(updated.onePay.webhookUrl || onePayWebhookUrl)
        setOnePayLiveApiKey(updated.onePay.liveApiKey || '')
        setOnePayTestApiKey(updated.onePay.testApiKey || '')
        setOnePayLiveWebhookSecret(updated.onePay.liveWebhookSecret || '')
        setOnePayTestWebhookSecret(updated.onePay.testWebhookSecret || '')
        setOnePayLiveEndpointSecret(updated.onePay.liveEndpointSecret || '')
        setOnePayCustomCheckoutEnabled(Boolean(updated.onePay.customCheckoutEnabled))
        setOnePayCustomCheckoutApiBase(updated.onePay.customCheckoutApiBase || onePayCustomCheckoutApiBase)
        setOnePayCustomCheckoutFrontendBase(
          updated.onePay.customCheckoutFrontendBase || onePayCustomCheckoutFrontendBase
        )
      }
      if (updated?.nowPayments) {
        setNpEnabled(Boolean(updated.nowPayments.enabled))
        setNpConfigured(Boolean(updated.nowPayments.isConfigured))
        setNpAutoPayoutEnabled(Boolean(updated.nowPayments.autoPayoutEnabled))
        setNpMinAutoPayoutUSD(updated.nowPayments.minAutoPayoutUSD ?? npMinAutoPayoutUSD)
        setNpDefaultCurrency(updated.nowPayments.defaultCurrency || npDefaultCurrency)
        setNpIpnCallbackUrl(updated.nowPayments.ipnCallbackUrl || npIpnCallbackUrl)
        setNpApiKey(updated.nowPayments.apiKey || '')
        setNpIpnSecret(updated.nowPayments.ipnSecret || '')
        setNpEmail(updated.nowPayments.email || '')
        setNpPassword(updated.nowPayments.password || '')
      }
      if (updated?.paygate) {
        setPaygateState(mapWalletBridgeResponseToState('paygate', updated.paygate))
      }
      if (updated?.card2crypto) {
        setCard2cryptoState(mapWalletBridgeResponseToState('card2crypto', updated.card2crypto))
      }
      if (updated?.ultimate) {
        setUltimateState(createDefaultUltimateState(updated.ultimate))
      }
      if (updated?.stripeRotator) {
        const nextRotator = createDefaultStripeRotatorState(updated.stripeRotator)
        setStripeRotatorState(nextRotator)
        setBlockedCountriesInput((nextRotator.blockedCountries || DEFAULT_STRIPE_BLOCKED_COUNTRIES).join(', '))
      }
      if (updated?.payeasy) {
        setPayeasyEnabled(Boolean(updated.payeasy.enabled))
        setPayeasyConfigured(Boolean(updated.payeasy.isConfigured))
        setPayeasySiteId(updated.payeasy.siteId || '')
        setPayeasyApiToken(updated.payeasy.apiToken || '')
        setPayeasyWebhookSecret(updated.payeasy.webhookSecret || '')
        setPayeasyWebhookUrl(updated.payeasy.webhookUrl || payeasyWebhookUrl)
      }
      if (updated?.ecomBridges) {
        setEcomBridgesState({
          marketplace: { ...emptyBridgeEntry(), ...updated.ecomBridges.marketplace },
          leads: { ...emptyBridgeEntry(), ...updated.ecomBridges.leads },
          zenvora: { ...emptyBridgeEntry(), ...updated.ecomBridges.zenvora },
        })
      }
      onSuccessToast?.(
        'Platform Settings Updated',
        'Setup fee, commissions, 1pay.cx DB credentials, GitHub handle, and support desk saved successfully.'
      )
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Server error occurred'
      onErrorToast?.('Failed to save settings', message)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-16 space-y-4">
        <Loader2 className="w-8 h-8 text-cyan-400 animate-spin" />
        <p className="text-sm text-slate-400">Loading Super Admin platform configurations...</p>
      </div>
    )
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 sm:space-y-8 animate-fade-in w-full max-w-full min-w-0">
      {/* Header */}
      <div className="p-4 sm:p-6 rounded-3xl bg-gradient-to-r from-[#071330] via-[#091a45] to-[#071330] border border-cyan-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 w-full max-w-full min-w-0">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            Super Admin Platform Configuration
          </h2>
          <p className="text-xs sm:text-sm text-slate-300">
            Configure merchant onboarding setup fees, official team GitHub handle, affiliate commissions, and support desk.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 text-[#040819] font-black text-xs sm:text-sm shadow-[0_0_20px_rgba(0,240,255,0.4)] transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 shrink-0 self-start sm:self-auto"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
          Save Platform Settings
        </button>
      </div>

      {/* Bridge Engine Notice Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#06102b] border border-cyan-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 shrink-0">
            <Sparkles className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <div className="text-sm font-bold text-white flex items-center gap-2">
              <span>Payment Processing & Cloaking Engine</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold">
                E-Commerce Bridge Active
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Customer checkouts and Stripe credentials (Test / Live) are securely managed and cloaked via the E-Commerce Storefront Bridge.
            </p>
          </div>
        </div>
        <a
          href="https://pgxmarketplace.shop"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 text-xs font-semibold border border-cyan-500/30 transition-colors shrink-0"
        >
          <span>Storefront Bridge</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* 2-Column Balanced Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 items-start w-full max-w-full min-w-0">
        {/* Card 1: Setup Fee & Affiliate Commission */}
        <div className="rounded-3xl bg-[#060b20]/90 border border-cyan-500/30 p-6 sm:p-8 space-y-6 w-full max-w-full min-w-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Setup Fee & Commissions</h3>
              <p className="text-xs text-slate-300">Dynamic pricing and affiliate splits</p>
            </div>
          </div>

          {/* Setup Fee Amount */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-200">Merchant Setup Fee (USD)</label>
              <span className="text-[10px] text-cyan-300 font-bold">Standard Pricing</span>
            </div>
            <div className="flex items-center rounded-xl bg-[#030614] border border-cyan-500/30 overflow-hidden">
              <span className="px-3 text-cyan-400 font-bold text-sm">$</span>
              <input
                type="number"
                min="0"
                step="1"
                value={setupFeePriceUSD}
                onChange={(e) => setSetupFeePriceUSD(Number(e.target.value))}
                className="w-full pr-4 py-2.5 bg-transparent text-white font-bold text-sm focus:outline-none"
              />
            </div>

            {/* Quick Presets */}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSetupFeePriceUSD(450)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  setupFeePriceUSD === 450
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400'
                    : 'bg-[#030614] text-slate-400 border-slate-700 hover:text-white'
                }`}
              >
                $450 (Standard Tier)
              </button>
              <button
                type="button"
                onClick={() => setSetupFeePriceUSD(565)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  setupFeePriceUSD === 565
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400'
                    : 'bg-[#030614] text-slate-400 border-slate-700 hover:text-white'
                }`}
              >
                $565 (VIP Turnkey)
              </button>
            </div>
          </div>

          {/* Affiliate Commission Rate */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Reseller Affiliate Commission</label>
            <div className="flex items-center rounded-xl bg-[#030614] border border-cyan-500/30 overflow-hidden">
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={affiliateCommissionRate}
                onChange={(e) => setAffiliateCommissionRate(Number(e.target.value))}
                className="w-full pl-4 py-2.5 bg-transparent text-white font-bold text-sm focus:outline-none"
              />
              <span className="px-3 text-cyan-400 font-bold text-sm">%</span>
            </div>
            <p className="text-[11px] text-slate-400">
              Amount credited to reseller: <span className="text-white font-semibold">${((setupFeePriceUSD * affiliateCommissionRate) / 100).toFixed(2)} USD</span> per referred merchant.
            </p>
          </div>
        </div>

        {/* Card 2: GitHub Handle & WhatsApp Desk */}
        <div className="rounded-3xl bg-[#060b20]/90 border border-cyan-500/30 p-6 sm:p-8 space-y-6 w-full max-w-full min-w-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/30">
              <GithubIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Collaboration & Support Desk</h3>
              <p className="text-xs text-slate-300">GitHub team handle and direct merchant communications</p>
            </div>
          </div>

          {/* GitHub Organization or Handle */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">GitHub Organization or Username</label>
            <div className="flex items-center rounded-xl bg-[#030614] border border-cyan-500/30 overflow-hidden">
              <span className="px-3 text-cyan-400 font-mono text-sm font-bold">@</span>
              <input
                type="text"
                placeholder="pgxgateway"
                value={officialGithubHandle}
                onChange={(e) => setOfficialGithubHandle(e.target.value)}
                className="w-full pr-4 py-2.5 bg-transparent text-white font-mono text-sm focus:outline-none"
              />
            </div>
            <p className="text-[11px] text-slate-400">
              Displayed in the merchant&apos;s 1-click collaboration desk to invite your integration team.
            </p>
          </div>

          {/* Crypto Payments & Direct WhatsApp Finance Desk */}
          <div className="space-y-2 pt-4 border-t border-cyan-500/20">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
                <span>Crypto Payments & Finance WhatsApp</span>
              </label>
              <span className="text-[10px] text-emerald-400 font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30">
                Active
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Merchants choosing &ldquo;Pay with Bitcoin&rdquo; for their setup fee will be directed to this WhatsApp number to arrange Bitcoin (BTC) transfer.
            </p>
            <div className="flex items-center rounded-xl bg-[#030614] border border-cyan-500/30 overflow-hidden">
              <span className="px-3 text-emerald-400 font-bold text-sm">
                <Phone className="w-3.5 h-3.5" />
              </span>
              <input
                type="text"
                placeholder="+1 (437) 577-8785"
                value={supportWhatsapp}
                onChange={(e) => setSupportWhatsapp(e.target.value)}
                className="w-full pr-4 py-2.5 bg-transparent text-white font-bold text-sm focus:outline-none"
              />
            </div>
            <div className="p-2.5 rounded-xl bg-[#09153a] border border-cyan-500/20 text-[11px] text-slate-300 flex items-center gap-2">
              <span className="text-emerald-400 font-bold">Auto Message:</span>
              <span className="text-slate-400 truncate italic">
                &ldquo;Hi, I accepted the processing offer and want to pay Setup Fee via Crypto...&rdquo;
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Card 3: 1pay.cx Card-to-Crypto Bridge #3 Database Credentials */}
      <div className="rounded-3xl bg-[#060b20]/90 border border-emerald-500/30 p-6 sm:p-8 space-y-6 w-full max-w-full min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <span>1pay.cx Card-to-Crypto Processor (Bridge #3)</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                    onePayConfigured && onePayEnabled
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {onePayConfigured && onePayEnabled ? 'Active in MongoDB' : 'Disabled'}
                </span>
              </h3>
              <p className="text-xs text-slate-300">
                High-risk merchant processor stored securely in MongoDB (no environment variables required).
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none px-3.5 py-2 rounded-xl bg-[#030614] border border-emerald-500/30">
            <input
              type="checkbox"
              checked={onePayEnabled}
              onChange={(e) => setOnePayEnabled(e.target.checked)}
              className="accent-emerald-400 w-4 h-4 cursor-pointer"
            />
            <span className="text-xs font-bold text-white">Enable Bridge #3</span>
          </label>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Webhook className="w-3.5 h-3.5 text-emerald-400" />
            <span>Webhook Callback URL (Live & Test)</span>
          </label>
          <input
            type="url"
            value={onePayWebhookUrl}
            onChange={(e) => setOnePayWebhookUrl(e.target.value)}
            placeholder="https://api.pgxgateway.com/api/v1/webhooks/1pay"
            className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-emerald-500/30 text-white font-mono text-xs focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Live API Key (pk_...)</label>
            <input
              type="text"
              value={onePayLiveApiKey}
              onChange={(e) => setOnePayLiveApiKey(e.target.value)}
              placeholder="Paste pk_... to rotate"
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Test API Key (pk_test_...)</label>
            <input
              type="text"
              value={onePayTestApiKey}
              onChange={(e) => setOnePayTestApiKey(e.target.value)}
              placeholder="Paste pk_test_... to rotate"
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Live Webhook Signing Secret (whsec_...)</label>
            <input
              type="text"
              value={onePayLiveWebhookSecret}
              onChange={(e) => setOnePayLiveWebhookSecret(e.target.value)}
              placeholder="Paste whsec_... to rotate"
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Test Webhook Signing Secret (whsec_test_...)</label>
            <input
              type="text"
              value={onePayTestWebhookSecret}
              onChange={(e) => setOnePayTestWebhookSecret(e.target.value)}
              placeholder="Paste whsec_test_... to rotate"
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-semibold text-slate-200">Registered Endpoint Signing Secret (Live)</label>
            <input
              type="text"
              value={onePayLiveEndpointSecret}
              onChange={(e) => setOnePayLiveEndpointSecret(e.target.value)}
              placeholder="Paste endpoint secret to rotate"
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
        </div>

        {/* White-Label Custom Checkout Configuration */}
        <div className="pt-4 border-t border-emerald-500/20 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-white">White-Label Custom Checkout (Hide Provider Branding)</h4>
              <p className="text-[11px] text-slate-400">
                Routes Bridge #3 buyers to <span className="font-mono text-cyan-300">pgxgateway.com/checkout/&#123;id&#125;</span> using your custom checkout DNS hostname.
              </p>
            </div>
            <label className="inline-flex items-center gap-2.5 cursor-pointer select-none px-3.5 py-2 rounded-xl bg-[#030614] border border-cyan-500/30 shrink-0">
              <input
                type="checkbox"
                checked={onePayCustomCheckoutEnabled}
                onChange={(e) => setOnePayCustomCheckoutEnabled(e.target.checked)}
                className="accent-cyan-400 w-4 h-4 cursor-pointer"
              />
              <span className="text-xs font-bold text-white">Use Custom Checkout UI</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200">Custom Checkout API Base</label>
              <input
                type="url"
                value={onePayCustomCheckoutApiBase}
                onChange={(e) => setOnePayCustomCheckoutApiBase(e.target.value)}
                placeholder="https://pay.pgxgateway.com/api"
                className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-200">PGX Checkout Origin URL</label>
              <input
                type="url"
                value={onePayCustomCheckoutFrontendBase}
                onChange={(e) => setOnePayCustomCheckoutFrontendBase(e.target.value)}
                placeholder="https://pgxgateway.com"
                className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Card 4: NOWPayments Automated Crypto Payouts (Custody Engine) */}
      <div className="rounded-3xl bg-[#060b20]/90 border border-indigo-500/35 p-6 sm:p-8 space-y-6 w-full max-w-full min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <span>NOWPayments Automated Crypto Payouts</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                    npConfigured && npEnabled
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {npConfigured && npEnabled ? 'Connected in MongoDB' : 'Disabled'}
                </span>
              </h3>
              <p className="text-xs text-slate-300">
                Disburses matured merchant crypto balances directly from your NOWPayments Custody account.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-2 rounded-xl bg-[#030614] border border-indigo-500/30">
              <input
                type="checkbox"
                checked={npEnabled}
                onChange={(e) => setNpEnabled(e.target.checked)}
                className="accent-indigo-400 w-4 h-4 cursor-pointer"
              />
              <span className="text-xs font-bold text-white">Enable Payouts</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-2 rounded-xl bg-[#030614] border border-emerald-500/30">
              <input
                type="checkbox"
                checked={npAutoPayoutEnabled}
                onChange={(e) => setNpAutoPayoutEnabled(e.target.checked)}
                className="accent-emerald-400 w-4 h-4 cursor-pointer"
              />
              <span className="text-xs font-bold text-emerald-300">Daily Auto-Pay Cron</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Default Payout Coin / Network</label>
            <select
              value={npDefaultCurrency}
              onChange={(e) => setNpDefaultCurrency(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#030614] border border-indigo-500/30 text-white font-mono text-xs focus:outline-none"
            >
              <option value="usdcmatic">USDC (Polygon — usdcmatic)</option>
              <option value="usdc">USDC (ERC-20 — usdc)</option>
              <option value="usdttrc20">USDT (TRC-20 — usdttrc20)</option>
              <option value="usdcsol">USDC (Solana — usdcsol)</option>
              <option value="usdcbsc">USDC (BEP-20 — usdcbsc)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Min Auto-Payout (USD)</label>
            <input
              type="number"
              min="1"
              step="1"
              value={npMinAutoPayoutUSD}
              onChange={(e) => setNpMinAutoPayoutUSD(Number(e.target.value))}
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-indigo-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">IPN Webhook URL</label>
            <input
              type="url"
              value={npIpnCallbackUrl}
              onChange={(e) => setNpIpnCallbackUrl(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-indigo-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">NOWPayments API Key</label>
            <input
              type="text"
              value={npApiKey}
              onChange={(e) => setNpApiKey(e.target.value)}
              placeholder="Paste API key to rotate"
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">IPN Secret Key</label>
            <input
              type="text"
              value={npIpnSecret}
              onChange={(e) => setNpIpnSecret(e.target.value)}
              placeholder="Paste IPN secret to rotate"
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Custody Account Email</label>
            <input
              type="email"
              value={npEmail}
              onChange={(e) => setNpEmail(e.target.value)}
              placeholder="account@example.com"
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-200">Custody Account Password</label>
            <input
              type="password"
              value={npPassword}
              onChange={(e) => setNpPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-4 py-2.5 rounded-xl bg-[#030614] border border-cyan-500/30 text-white font-mono text-xs focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-indigo-500/20">
          <button
            type="button"
            disabled={npCheckingBal}
            onClick={async () => {
              setNpCheckingBal(true)
              setNpBalanceText(null)
              try {
                const res = await adminApi.getNowPaymentsBalance()
                if (res.success && res.data) {
                  const entries = Object.entries(res.data)
                    .filter(([, v]) => (v?.amount || 0) > 0 || (v?.pendingAmount || 0) > 0)
                    .map(([k, v]) => `${k.toUpperCase()}: ${v?.amount ?? 0}`)
                  setNpBalanceText(entries.length > 0 ? entries.join(' • ') : 'Custody Balance: 0.00 (Ready for Top-Up)')
                } else {
                  onErrorToast?.('Balance Check Failed', res.message || 'Check IP whitelist (2.25.150.87) & credentials')
                }
              } catch (err: unknown) {
                onErrorToast?.('Balance Check Failed', err instanceof Error ? err.message : 'Unable to fetch balance')
              } finally {
                setNpCheckingBal(false)
              }
            }}
            className="px-4 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/40 text-indigo-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {npCheckingBal ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Check Live Custody Balance</span>
          </button>

          <button
            type="button"
            disabled={npRunningSweep || !npEnabled}
            onClick={async () => {
              setNpRunningSweep(true)
              try {
                const res = await adminApi.runNowPaymentsAutoPayoutCycle()
                if (res.success) {
                  onSuccessToast?.('Auto-Payout Sweep Complete', res.message || 'Payout sweep executed.')
                } else {
                  onErrorToast?.('Sweep Notice', res.message || 'Could not run auto-payout sweep.')
                }
              } catch (err: unknown) {
                onErrorToast?.('Sweep Error', err instanceof Error ? err.message : 'Failed to run sweep')
              } finally {
                setNpRunningSweep(false)
              }
            }}
            className="px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {npRunningSweep ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Coins className="w-3.5 h-3.5" />}
            <span>Run Auto-Payout Sweep Now</span>
          </button>

          {npBalanceText && (
            <span className="text-xs font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 rounded-lg">
              {npBalanceText}
            </span>
          )}
        </div>
      </div>

      {/* Card 5: WithoutKYC / PayGate.to (Bridge #4) */}
      <WalletBridgeConfigCard
        provider="paygate"
        title="WithoutKYC / PayGate.to (Bridge #4 — High-Risk & Direct Stripe)"
        subtitle="No-KYC instant USDC Polygon settlement gateway (supports Stripe US/EU & multi-provider checkout)"
        accent="purple"
        state={paygateState}
        onChange={setPaygateState}
        onErrorToast={onErrorToast}
      />

      {/* Card 6: Card2Crypto.org (Bridge #5) */}
      <WalletBridgeConfigCard
        provider="card2crypto"
        title="Card2Crypto Card-to-USDC Processor (Bridge #5)"
        subtitle="Global card-to-Polygon USDC aggregator stored cleanly in MongoDB"
        accent="sky"
        state={card2cryptoState}
        onChange={setCard2cryptoState}
        onErrorToast={onErrorToast}
      />

      {/* Card 7: PGX Ultimate Combined Gateway (Bridge #6) */}
      <div className="p-6 md:p-8 rounded-3xl bg-[#070b22]/90 border border-fuchsia-500/35 shadow-[0_0_50px_-20px_rgba(217,70,239,0.28)] space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-fuchsia-500/20 pb-4">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-fuchsia-400" />
              <span>PGX Ultimate Combined Gateway (Bridge #6)</span>
              <span
                className={`ml-1 text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${
                  ultimateState.enabled
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {ultimateState.enabled ? 'ENABLED' : 'DISABLED'}
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Combines 1pay (#3 ~2% priority), WithoutKYC unique rails (#4 &le; {ultimateState.maxPaygateFeePercent}%), and Card2Crypto (#5 fallback) into one turnkey merchant checkout. Extensible for future bridges.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={ultimateState.enabled}
              onChange={(e) => setUltimateState({ ...ultimateState, enabled: e.target.checked })}
              className="accent-fuchsia-400 w-4 h-4 cursor-pointer"
            />
            <span>Enable Bridge #6</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-[#030614] border border-fuchsia-500/20 space-y-2.5 md:col-span-2">
            <span className="text-xs font-bold text-white block">
              Active Sub-Bridges (Priority &amp; Extensibility)
            </span>
            <p className="text-[11px] text-slate-400">
              Toggle which underlying processors appear inside Ultimate Checkout. Future bridges added to the platform automatically plug in here.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              {[
                { id: '1pay', title: '1pay.cx (#3)', desc: 'Priority ~2% Cards & Crypto' },
                { id: 'paygate', title: 'WithoutKYC (#4)', desc: `Unique <= ${ultimateState.maxPaygateFeePercent}% Rails` },
                { id: 'card2crypto', title: 'Card2Crypto (#5)', desc: 'Smart Card Fallback' },
              ].map((bridge) => {
                const checked = ultimateState.enabledSubBridges.includes(bridge.id)
                return (
                  <label
                    key={bridge.id}
                    className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-colors ${
                      checked
                        ? 'bg-fuchsia-500/15 border-fuchsia-400/50 text-white'
                        : 'bg-[#060b20] border-slate-800 text-slate-400'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const next = checked
                          ? ultimateState.enabledSubBridges.filter((b) => b !== bridge.id)
                          : [...ultimateState.enabledSubBridges, bridge.id]
                        setUltimateState({ ...ultimateState, enabledSubBridges: next })
                      }}
                      className="accent-fuchsia-400 mt-0.5 cursor-pointer"
                    />
                    <div>
                      <div className="text-xs font-bold">{bridge.title}</div>
                      <div className="text-[10px] text-slate-400">{bridge.desc}</div>
                    </div>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#030614] border border-fuchsia-500/20 space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-white block">Max Gate 4 Rail Fee (%)</label>
              <select
                value={ultimateState.maxPaygateFeePercent}
                onChange={(e) =>
                  setUltimateState({
                    ...ultimateState,
                    maxPaygateFeePercent: Number(e.target.value) || 3,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#060b20] border border-fuchsia-500/30 text-white text-xs focus:outline-none"
              >
                <option value={2}>Up to 2% only</option>
                <option value={3}>Up to 3% (Recommended)</option>
                <option value={5}>Up to 5%</option>
                <option value={10}>All rails (up to 10%)</option>
              </select>
            </div>

            <label className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={ultimateState.dedupeWithOnePay}
                onChange={(e) =>
                  setUltimateState({ ...ultimateState, dedupeWithOnePay: e.target.checked })
                }
                className="accent-fuchsia-400 mt-0.5 cursor-pointer"
              />
              <span>Auto-hide Gate 4 rails already covered by Gate 3 (2%)</span>
            </label>

            <label className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={ultimateState.includeCard2CryptoFallback}
                onChange={(e) =>
                  setUltimateState({
                    ...ultimateState,
                    includeCard2CryptoFallback: e.target.checked,
                  })
                }
                className="accent-fuchsia-400 mt-0.5 cursor-pointer"
              />
              <span>Show Smart Card Fallback (Gate #5)</span>
            </label>
          </div>
        </div>
      </div>

      {/* Card 8: PGX Stripe Rotator (Bridge #8) */}
      {(() => {
        const builtInCatalog: Array<{
          id: BuiltInStripeBridgeId
          title: string
          defaultDomain: string
          tag: string
        }> = [
          { id: 'leads', title: 'Bridge #2 · PGX Leads', defaultDomain: 'pgxleads.shop', tag: 'Stripe #2' },
          { id: 'zenvora', title: 'Bridge #7 · Zenvora Digital', defaultDomain: 'zenvoradigital.shop', tag: 'Stripe #3' },
          { id: 'marketplace', title: 'Bridge #1 · PGX MarketPlace', defaultDomain: 'pgxmarketplace.shop', tag: 'Stripe #1' },
        ]

        const activePoolItems = [
          ...builtInCatalog
            .filter((b) => stripeRotatorState.enabledBuiltInBridges.includes(b.id))
            .map((b) => ({
              id: b.id,
              label: b.id === 'leads' ? 'Leads #2' : b.id === 'zenvora' ? 'Zenvora #7' : 'Market #1',
              weight: Math.max(1, Math.min(10, Number(stripeRotatorState.builtInWeights[b.id] || 1))),
            })),
          ...stripeRotatorState.customBridges
            .filter((c) => c.enabled && c.name.trim() && c.url.trim())
            .map((c) => ({
              id: c.id || c.name,
              label: c.name.trim(),
              weight: Math.max(1, Math.min(10, Number(c.weight || 1))),
            })),
        ]
        const totalPoolWeight = activePoolItems.reduce((sum, item) => sum + item.weight, 0)

        const handleCheckPoolHealth = async () => {
          setCheckingRotatorHealth(true)
          try {
            const res = await fetchStripeRotatorHealth()
            setRotatorHealth(res)
            onSuccessToast?.(
              'Bridge #8 Pool Health Checked',
              `${res.healthyCount}/${res.totalCount} active Stripe bridges are online and verified.`
            )
          } catch (err: unknown) {
            onErrorToast?.(
              'Pool Health Check Failed',
              err instanceof Error ? err.message : 'Unable to reach rotator health endpoint.'
            )
          } finally {
            setCheckingRotatorHealth(false)
          }
        }

        const handleSendTestAlert = async () => {
          setSendingTestAlert(true)
          try {
            const res = await sendTestStripeBridgeAlert(stripeRotatorState.alertEmail)
            onSuccessToast?.('Test Alert Sent', res.message || `Email delivered to ${res.to}`)
          } catch (err: unknown) {
            onErrorToast?.(
              'Test Alert Failed',
              err instanceof Error ? err.message : 'Could not send test alert email.'
            )
          } finally {
            setSendingTestAlert(false)
          }
        }

        const addCustomStripeBridge = () => {
          const nextIndex = stripeRotatorState.customBridges.length + 4
          const newEntry: StripeRotatorCustomBridge = {
            id: `stripe_${nextIndex}`,
            name: `Stripe Bridge #${nextIndex}`,
            domain: '',
            url: '',
            secret: '',
            enabled: true,
            weight: 1,
            testPublishableKey: '',
            testSecretKey: '',
            testWebhookSecret: '',
            livePublishableKey: '',
            liveSecretKey: '',
            liveWebhookSecret: '',
          }
          setStripeRotatorState((prev) => ({
            ...prev,
            customBridges: [...prev.customBridges, newEntry],
          }))
        }

        const updateCustomBridge = (idx: number, patch: Partial<StripeRotatorCustomBridge>) => {
          setStripeRotatorState((prev) => ({
            ...prev,
            customBridges: prev.customBridges.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
          }))
        }

        const removeCustomBridge = (idx: number) => {
          setStripeRotatorState((prev) => ({
            ...prev,
            customBridges: prev.customBridges.filter((_, i) => i !== idx),
          }))
        }

        return (
          <div className="p-6 md:p-8 rounded-3xl bg-[#070b22]/90 border border-indigo-400/40 shadow-[0_0_50px_-20px_rgba(99,102,241,0.32)] space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-indigo-500/20 pb-4">
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-white flex items-center gap-2 flex-wrap">
                  <Repeat className="w-5 h-5 text-indigo-400" />
                  <span>PGX Stripe Rotator (Bridge #8 — Multi-Stripe Load Balancer)</span>
                  <span
                    className={`ml-1 text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${
                      stripeRotatorState.enabled
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {stripeRotatorState.enabled ? 'ENABLED' : 'DISABLED'}
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  Automatically rotates checkouts across Bridge #2, Bridge #7, and any future Stripe bridges added below to split volume and protect accounts. Includes instant failover if a Stripe bridge errors. This shared pool powers both <strong className="text-indigo-300">Bridge #8 (Strict 3DS)</strong> and <strong className="text-sky-300">Bridge #10 (Auto 3DS)</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCheckPoolHealth()}
                  disabled={checkingRotatorHealth}
                  className="px-3 py-1.5 rounded-xl bg-indigo-500/15 border border-indigo-400/40 text-indigo-200 hover:bg-indigo-500/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {checkingRotatorHealth ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Activity className="w-3.5 h-3.5" />
                  )}
                  <span>Check Pool Health</span>
                </button>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stripeRotatorState.enabled}
                    onChange={(e) =>
                      setStripeRotatorState((prev) => ({ ...prev, enabled: e.target.checked }))
                    }
                    className="accent-indigo-400 w-4 h-4 cursor-pointer"
                  />
                  <span>Enable Bridge #8</span>
                </label>
              </div>
            </div>

            {/* Live Pool Split Summary & Failover Control */}
            <div className="p-4 rounded-2xl bg-[#030614] border border-indigo-500/25 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-indigo-300 uppercase tracking-wider">
                  Live Rotation Split ({activePoolItems.length} Active {activePoolItems.length === 1 ? 'Stripe' : 'Stripes'})
                </div>
                {activePoolItems.length === 0 ? (
                  <div className="text-xs text-amber-300">
                    No active Stripe bridges selected. Enable at least one Stripe bridge below.
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {activePoolItems.map((item) => {
                      const pct = totalPoolWeight > 0 ? Math.round((item.weight / totalPoolWeight) * 1000) / 10 : 0
                      return (
                        <span
                          key={item.id}
                          className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-indigo-500/15 border border-indigo-400/40 text-indigo-200 font-bold"
                        >
                          {item.label}: {pct}% ({item.weight}x)
                        </span>
                      )
                    })}
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={stripeRotatorState.failoverEnabled}
                  onChange={(e) =>
                    setStripeRotatorState((prev) => ({ ...prev, failoverEnabled: e.target.checked }))
                  }
                  className="accent-indigo-400 w-4 h-4 cursor-pointer"
                />
                <span>Auto-failover to next healthy Stripe on error</span>
              </label>
            </div>

            {/* Instant Outage & Stripe Ban Email Alerts */}
            <div className="p-4 rounded-2xl bg-[#030614] border border-amber-500/25 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Stripe Ban, Outage &amp; Failover Email Alerts
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Instantly emails you if any Stripe bridge (#1, #2, #7, #8, or custom) gets restricted, errors, or goes offline — plus a 5-minute background health monitor.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSendTestAlert()}
                  disabled={sendingTestAlert}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/45 text-amber-200 hover:bg-amber-500/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 self-start sm:self-auto"
                >
                  {sendingTestAlert ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <BellRing className="w-3.5 h-3.5" />
                  )}
                  <span>Send Test Alert</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                <div className="space-y-1 md:col-span-2">
                  <label className="text-[10px] text-slate-400 block">
                    Alert Recipient Email(s) <span className="text-slate-500">(comma-separated for multiple)</span>
                  </label>
                  <input
                    type="text"
                    value={stripeRotatorState.alertEmail}
                    onChange={(e) =>
                      setStripeRotatorState((prev) => ({ ...prev, alertEmail: e.target.value }))
                    }
                    placeholder="Register@pgxgateway.com"
                    className="w-full px-3 py-2 rounded-xl bg-[#060b20] border border-amber-500/30 text-white text-xs font-mono focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 block">Anti-Spam Cooldown</label>
                  <select
                    value={stripeRotatorState.alertCooldownMinutes}
                    onChange={(e) =>
                      setStripeRotatorState((prev) => ({
                        ...prev,
                        alertCooldownMinutes: Number(e.target.value) || 30,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[#060b20] border border-amber-500/30 text-white text-xs focus:outline-none focus:border-amber-400"
                  >
                    <option value={10}>10 minutes</option>
                    <option value={15}>15 minutes</option>
                    <option value={30}>30 minutes (Recommended)</option>
                    <option value={60}>60 minutes</option>
                    <option value={120}>2 hours</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stripeRotatorState.alertsEnabled}
                    onChange={(e) =>
                      setStripeRotatorState((prev) => ({ ...prev, alertsEnabled: e.target.checked }))
                    }
                    className="accent-amber-400 w-4 h-4 cursor-pointer"
                  />
                  <span>Enable instant ban / error / recovery emails</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stripeRotatorState.healthMonitorEnabled}
                    onChange={(e) =>
                      setStripeRotatorState((prev) => ({ ...prev, healthMonitorEnabled: e.target.checked }))
                    }
                    className="accent-amber-400 w-4 h-4 cursor-pointer"
                  />
                  <span>Proactive 5-minute background health monitor</span>
                </label>
              </div>
            </div>

            {/* Stripe Country Geo-Block Before Checkout */}
            <div className="p-4 rounded-2xl bg-[#040819] border border-rose-500/30 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-rose-200">
                    Stripe Country Geo-Block (Pre-Checkout Fraud Protection)
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Blocks visitors from Stripe-unsupported or high-risk countries (including Ecuador EC) before they ever reach Stripe Checkout. Synced automatically to Bridge #1 &amp; Bridge #2.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs font-bold text-rose-200 cursor-pointer shrink-0 self-start sm:self-auto">
                  <input
                    type="checkbox"
                    checked={stripeRotatorState.countryBlockingEnabled ?? true}
                    onChange={(e) =>
                      setStripeRotatorState((prev) => ({
                        ...prev,
                        countryBlockingEnabled: e.target.checked,
                      }))
                    }
                    className="accent-rose-400 w-4 h-4 cursor-pointer"
                  />
                  <span>Block Enabled</span>
                </label>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 block">
                  Blocked ISO-2 Country Codes <span className="text-slate-500">(comma-separated, e.g. EC, CU, IR, RU, VE...)</span>
                </label>
                <textarea
                  rows={2}
                  value={blockedCountriesInput}
                  onChange={(e) => setBlockedCountriesInput(e.target.value)}
                  onBlur={() => {
                    const parsed = parseBlockedCountryCodes(blockedCountriesInput)
                    setStripeRotatorState((prev) => ({ ...prev, blockedCountries: parsed }))
                    setBlockedCountriesInput(parsed.join(', '))
                  }}
                  placeholder="EC, CU, IR, KP, SY, RU, BY..."
                  className="w-full px-3 py-2 rounded-xl bg-[#060b20] border border-rose-500/30 text-white text-xs font-mono focus:outline-none focus:border-rose-400"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-slate-400 block">Customer Rejection Message</label>
                <input
                  type="text"
                  value={stripeRotatorState.countryBlockMessage || DEFAULT_STRIPE_COUNTRY_BLOCK_MESSAGE}
                  onChange={(e) =>
                    setStripeRotatorState((prev) => ({ ...prev, countryBlockMessage: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#060b20] border border-rose-500/30 text-white text-xs focus:outline-none focus:border-rose-400"
                />
              </div>
            </div>

            {/* Built-in Stripe Bridges Pool */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-white">Built-in Stripe Bridges</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {builtInCatalog.map((b) => {
                  const checked = stripeRotatorState.enabledBuiltInBridges.includes(b.id)
                  const weight = stripeRotatorState.builtInWeights[b.id] ?? 1
                  const envMeta = stripeRotatorState.builtInStatus?.[b.id]
                  const healthItem = rotatorHealth?.bridges?.find((h) => h.id === b.id)

                  return (
                    <div
                      key={b.id}
                      className={`p-3.5 rounded-2xl border transition-colors space-y-2.5 ${
                        checked
                          ? 'bg-indigo-500/15 border-indigo-400/55 text-white'
                          : 'bg-[#040819] border-slate-800 text-slate-400'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setStripeRotatorState((prev) => {
                                const exists = prev.enabledBuiltInBridges.includes(b.id)
                                return {
                                  ...prev,
                                  enabledBuiltInBridges: exists
                                    ? prev.enabledBuiltInBridges.filter((id) => id !== b.id)
                                    : [...prev.enabledBuiltInBridges, b.id],
                                }
                              })
                            }}
                            className="accent-indigo-400 mt-0.5 cursor-pointer"
                          />
                          <div>
                            <div className="text-xs font-bold text-white">{b.title}</div>
                            <div className="text-[10px] font-mono text-indigo-300">
                              {envMeta?.domain || b.defaultDomain}
                            </div>
                          </div>
                        </label>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300 shrink-0">
                          {b.tag}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-indigo-500/15">
                        <span className="text-[10px] text-slate-400">
                          {envMeta
                            ? envMeta.configured && envMeta.enabledInEnv
                              ? 'Env Ready'
                              : 'Check Env Secret/URL'
                            : 'Built-in'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <label className="text-[10px] text-slate-400">Weight:</label>
                          <select
                            value={weight}
                            onChange={(e) =>
                              setStripeRotatorState((prev) => ({
                                ...prev,
                                builtInWeights: {
                                  ...prev.builtInWeights,
                                  [b.id]: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                                },
                              }))
                            }
                            className="px-2 py-0.5 rounded-lg bg-[#060b20] border border-indigo-500/35 text-white text-[11px] font-mono focus:outline-none"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((w) => (
                              <option key={w} value={w}>
                                {w}x
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {healthItem && (
                        <div
                          className={`text-[10px] font-mono px-2 py-1 rounded-lg border ${
                            healthItem.reachable && healthItem.authenticated
                              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                              : 'bg-red-500/10 border-red-500/35 text-red-300'
                          }`}
                        >
                          {healthItem.message}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Dynamic Future Stripe Bridges Pool (Zero-Code Addition) */}
            <div className="space-y-3 pt-2 border-t border-indigo-500/20">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white">
                    Additional Stripe Bridges (Join Rotation Anytime — Zero Code Deploy)
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Add future Stripe bridge storefronts (e.g. Stripe #4, #5...) directly here. They immediately join Bridge #8 rotation, settlement webhooks, and pending reconciliation once saved.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addCustomStripeBridge}
                  className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Stripe Bridge</span>
                </button>
              </div>

              {stripeRotatorState.customBridges.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[#030614] border border-dashed border-indigo-500/30 text-xs text-slate-400">
                  No additional custom Stripe bridges added yet. Click <strong className="text-indigo-300">+ Add Stripe Bridge</strong> whenever you launch a new Stripe storefront to join the Bridge #8 rotation pool.
                </div>
              ) : (
                <div className="space-y-3">
                  {stripeRotatorState.customBridges.map((cb, idx) => {
                    const healthItem = rotatorHealth?.bridges?.find((h) => h.id === cb.id)
                    const showOptionalKeys = Boolean(expandedCustomBridgeKeys[idx])
                    return (
                      <div
                        key={`custom-bridge-${idx}`}
                        className={`p-4 rounded-2xl border space-y-3 ${
                          cb.enabled
                            ? 'bg-[#040819] border-indigo-400/45'
                            : 'bg-[#030614] border-slate-800 opacity-80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cb.enabled}
                              onChange={(e) => updateCustomBridge(idx, { enabled: e.target.checked })}
                              className="accent-indigo-400 w-4 h-4 cursor-pointer"
                            />
                            <span>{cb.name || `Custom Stripe #${idx + 4}`}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-400/35 text-indigo-300">
                              {cb.id || 'slug'}
                            </span>
                          </label>

                          <div className="flex items-center gap-2">
                            <label className="text-[10px] text-slate-400">Weight:</label>
                            <select
                              value={cb.weight || 1}
                              onChange={(e) =>
                                updateCustomBridge(idx, {
                                  weight: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                                })
                              }
                              className="px-2 py-1 rounded-lg bg-[#060b20] border border-indigo-500/35 text-white text-[11px] font-mono focus:outline-none"
                            >
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((w) => (
                                <option key={w} value={w}>
                                  {w}x
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => removeCustomBridge(idx)}
                              className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 hover:bg-red-500/20 cursor-pointer"
                              title="Remove bridge from rotation"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-400 block">Display Name</label>
                            <input
                              type="text"
                              value={cb.name}
                              onChange={(e) => updateCustomBridge(idx, { name: e.target.value })}
                              placeholder="e.g. Apex Digital (Stripe #4)"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-400"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-400 block">Bridge ID (Slug)</label>
                            <input
                              type="text"
                              value={cb.id}
                              onChange={(e) =>
                                updateCustomBridge(idx, {
                                  id: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''),
                                })
                              }
                              placeholder="e.g. stripe_4"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-indigo-400"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-400 block">Bridge Base URL</label>
                            <input
                              type="url"
                              value={cb.url}
                              onChange={(e) => updateCustomBridge(idx, { url: e.target.value })}
                              placeholder="https://newbridge.shop"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-indigo-400"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] text-slate-400 block">
                              Shared Bridge Secret{' '}
                              {cb.hasSecret && <span className="text-emerald-400">· Saved</span>}
                            </label>
                            <input
                              type="text"
                              value={cb.secret}
                              onChange={(e) => updateCustomBridge(idx, { secret: e.target.value })}
                              placeholder="x-gateway-bridge-secret"
                              className="w-full px-2.5 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-indigo-400"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCustomBridgeKeys((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                            className="text-[11px] font-semibold text-indigo-300 hover:text-indigo-200 cursor-pointer"
                          >
                            {showOptionalKeys
                              ? 'Hide Optional DB Stripe Key Overrides'
                              : '+ Optional DB Stripe Key Overrides (leave blank to use bridge container env)'}
                          </button>

                          {healthItem && (
                            <span
                              className={`text-[10px] font-mono px-2 py-0.5 rounded-lg border ${
                                healthItem.reachable && healthItem.authenticated
                                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-300'
                                  : 'bg-red-500/10 border-red-500/35 text-red-300'
                              }`}
                            >
                              {healthItem.message}
                            </span>
                          )}
                        </div>

                        {showOptionalKeys && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-800">
                            <div className="space-y-1">
                              <label className="text-[10px] text-slate-400 block">
                                Live Secret Key (Optional){' '}
                                {cb.hasLiveSecretKey && <span className="text-emerald-400">· Saved</span>}
                              </label>
                              <input
                                type="text"
                                value={cb.liveSecretKey || ''}
                                onChange={(e) => updateCustomBridge(idx, { liveSecretKey: e.target.value })}
                                placeholder="sk_live_..."
                                className="w-full px-2.5 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-[11px] font-mono focus:outline-none focus:border-indigo-400"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[10px] text-slate-400 block">
                                Test Secret Key (Optional){' '}
                                {cb.hasTestSecretKey && <span className="text-emerald-400">· Saved</span>}
                              </label>
                              <input
                                type="text"
                                value={cb.testSecretKey || ''}
                                onChange={(e) => updateCustomBridge(idx, { testSecretKey: e.target.value })}
                                placeholder="sk_test_..."
                                className="w-full px-2.5 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-[11px] font-mono focus:outline-none focus:border-indigo-400"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )
      })()}

      {/* Bridge #9 — PayEasy Cash App (cashapp_m) */}
      <div className="rounded-3xl bg-[#060b20]/90 border border-emerald-500/35 p-5 sm:p-7 space-y-5 shadow-[0_0_20px_rgba(16,185,129,0.12)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-500/20">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#00D632]" />
              <span>Bridge #9 — PayEasy Cash App (`cashapp_m`)</span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                  payeasyConfigured
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40'
                    : 'bg-amber-500/15 text-amber-300 border-amber-400/40'
                }`}
              >
                {payeasyConfigured ? 'CONFIGURED' : 'NEEDS CREDENTIALS'}
              </span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Cash App only · US payers · USD currency · $20.00 – $2,000.00 limits · Live production only (no sandbox). Credentials live encrypted in MongoDB.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#040817] border border-emerald-500/30 cursor-pointer shrink-0 self-start sm:self-auto">
            <input
              type="checkbox"
              checked={payeasyEnabled}
              onChange={(e) => setPayeasyEnabled(e.target.checked)}
              className="accent-emerald-400 w-4 h-4 cursor-pointer"
            />
            <span className="text-xs font-bold text-white">Enable Bridge #9</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">
              PayEasy Site ID (`siteId` / Path)
            </label>
            <input
              type="text"
              value={payeasySiteId}
              onChange={(e) => setPayeasySiteId(e.target.value)}
              placeholder="e.g. your_site_id"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040817] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">
              Webhook Notification URL (Read in PayEasy Manager Portal)
            </label>
            <input
              type="text"
              value={payeasyWebhookUrl}
              onChange={(e) => setPayeasyWebhookUrl(e.target.value)}
              placeholder="https://api.pgxgateway.com/api/v1/webhooks/payeasy"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040817] border border-slate-700 text-emerald-300 text-xs font-mono focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">
              API Token (Bearer Token)
            </label>
            <input
              type="text"
              value={payeasyApiToken}
              onChange={(e) => setPayeasyApiToken(e.target.value)}
              placeholder="66|..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040817] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 block">
              Webhook Secret (`X-Payeasy-Signature` HMAC-SHA256)
            </label>
            <input
              type="text"
              value={payeasyWebhookSecret}
              onChange={(e) => setPayeasyWebhookSecret(e.target.value)}
              placeholder="whsec_..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#040817] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-emerald-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={testingPayeasy}
            onClick={async () => {
              setTestingPayeasy(true)
              setPayeasyTestStatus(null)
              try {
                const res = await testPayEasyConnection({
                  siteId: payeasySiteId.trim() || undefined,
                  apiToken: payeasyApiToken,
                })
                setPayeasyTestStatus({ ok: Boolean(res.success), message: res.message })
              } catch (err: unknown) {
                setPayeasyTestStatus({
                  ok: false,
                  message: err instanceof Error ? err.message : 'Connection verification failed.',
                })
              } finally {
                setTestingPayeasy(false)
              }
            }}
            className="px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 font-bold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {testingPayeasy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
            <span>Test PayEasy API Token</span>
          </button>

          {payeasyTestStatus && (
            <span
              className={`text-xs font-semibold px-3 py-1.5 rounded-xl border ${
                payeasyTestStatus.ok
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/40 text-red-300'
              }`}
            >
              {payeasyTestStatus.message}
            </span>
          )}
        </div>
      </div>

      {/* Card 9: DB-Managed Stripe Keys for Bridge #1, #2 & #7 */}
      <div className="rounded-3xl bg-[#060b20]/90 border border-cyan-500/30 p-5 sm:p-7 space-y-5 shadow-[0_0_20px_rgba(0,240,255,0.1)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-cyan-500/20">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-cyan-400" />
              E-Commerce Bridge Stripe Keys (Database Stored)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Stored in MongoDB and pulled automatically by Bridge #1 (pgxmarketplace.shop), Bridge #2 (pgxleads.shop), and Bridge #7 (zenvoradigital.shop) without editing container .env files.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {([
            { key: 'marketplace', title: 'Bridge #1 · PGX MarketPlace', domain: 'pgxmarketplace.shop' },
            { key: 'leads', title: 'Bridge #2 · PGX Leads', domain: 'pgxleads.shop' },
            { key: 'zenvora', title: 'Bridge #7 · Zenvora Digital', domain: 'zenvoradigital.shop' },
          ] as const).map((b) => {
            const entry = ecomBridgesState[b.key]
            const updateBridgeField = (field: keyof EcomBridgeStripeEntry, value: string) => {
              setEcomBridgesState((prev) => ({
                ...prev,
                [b.key]: {
                  ...prev[b.key],
                  [field]: value,
                },
              }))
            }
            return (
              <div key={b.key} className="p-4 rounded-2xl bg-[#040819] border border-cyan-500/25 space-y-3">
                <div>
                  <div className="text-xs font-bold text-white">{b.title}</div>
                  <div className="text-[10px] font-mono text-cyan-400">{b.domain}</div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-slate-400 block">Test Publishable Key</label>
                  <input
                    type="text"
                    value={entry.testPublishableKey}
                    onChange={(e) => updateBridgeField('testPublishableKey', e.target.value)}
                    placeholder="pk_test_..."
                    className="w-full px-3 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-[11px] font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-slate-400 block">
                    Test Secret Key {entry.hasTestSecretKey && <span className="text-emerald-400">· Saved</span>}
                  </label>
                  <input
                    type="text"
                    value={entry.testSecretKey}
                    onChange={(e) => updateBridgeField('testSecretKey', e.target.value)}
                    placeholder="sk_test_..."
                    className="w-full px-3 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-[11px] font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-slate-400 block">
                    Test Webhook Secret {entry.hasTestWebhookSecret && <span className="text-emerald-400">· Saved</span>}
                  </label>
                  <input
                    type="text"
                    value={entry.testWebhookSecret}
                    onChange={(e) => updateBridgeField('testWebhookSecret', e.target.value)}
                    placeholder="whsec_..."
                    className="w-full px-3 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-[11px] font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="space-y-1 pt-1 border-t border-slate-800">
                  <label className="text-[10px] font-semibold text-slate-400 block">
                    Live Secret Key (Optional DB Override) {entry.hasLiveSecretKey && <span className="text-emerald-400">· Saved</span>}
                  </label>
                  <input
                    type="text"
                    value={entry.liveSecretKey}
                    onChange={(e) => updateBridgeField('liveSecretKey', e.target.value)}
                    placeholder="sk_live_... (leave blank to keep bridge env)"
                    className="w-full px-3 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-[11px] font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-semibold text-slate-400 block">
                    Live Webhook Secret (Optional) {entry.hasLiveWebhookSecret && <span className="text-emerald-400">· Saved</span>}
                  </label>
                  <input
                    type="text"
                    value={entry.liveWebhookSecret}
                    onChange={(e) => updateBridgeField('liveWebhookSecret', e.target.value)}
                    placeholder="whsec_... (leave blank to keep bridge env)"
                    className="w-full px-3 py-1.5 rounded-lg bg-[#060b20] border border-slate-700 text-white text-[11px] font-mono focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </form>
  )
}
