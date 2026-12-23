// API client helper for Merchant Setup, GitHub Collaboration, Weekly Invoices, and Super Admin Integration Desk
const API_BASE =
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? 'https://api.pgxgateway.com/api/v1' : 'http://localhost:5000/api/v1')

export interface SetupStatusResponse {
  merchantId: string
  fullName: string
  businessEmail: string
  websiteDomain: string
  gitRepoUrl: string
  setupStatus:
    | 'payment_pending'
    | 'information_pending'
    | 'under_review'
    | 'in_development'
    | 'integration_testing'
    | 'completed'
    | 'delivered'
    | 'pending_payment'
    | 'crypto_pending'
    | 'paid_setup'
    | 'collab_submitted'
    | 'in_progress'
  setupFeeAmount: number
  setupPaidAt: string | null
  gitCollabStatus: 'pending' | 'invite_sent' | 'accepted'
  envConfig: string
  officialGithubHandle: string
  setupFeePriceUSD: number
  setupFeePresetAltUSD?: number
  resellerId: string
  isStripeReady: boolean
  supportWhatsapp?: string
  cryptoWallets?: {
    btcAddress: string
    usdcEthAddress: string
  }
  cryptoPayment?: {
    currency: 'BTC' | 'USDC'
    network: string
    txHash: string
    senderAddress?: string
    amount: number
    submittedAt: string
    status: 'pending' | 'verified' | 'rejected'
    verifiedAt?: string
    verifiedBy?: string
    notes?: string
  } | null
  hostingProvider?: string
  techStack?: string
  companyDescription?: string
  brandLogoUrl?: string
  primaryColor?: string
  secondaryColor?: string
  preferredDomain?: string
  altDomain?: string
  integrationNotes?: string
  subscription?: {
    status: 'active' | 'past_due' | 'canceled' | 'none'
    monthlyFee: number
    nextBillingDate?: string
    lastBilledDate?: string
    stripeCustomerId?: string
    autoRenew: boolean
    failureCount?: number
    gracePeriodEnd?: string
  }
}

export interface SetupMessageItem {
  _id: string
  merchantId: string
  senderRole: 'merchant' | 'super_admin'
  senderName: string
  message: string
  read: boolean
  deliveredAt?: string | null
  readAt?: string | null
  createdAt: string
}

export interface OnePaySettingsPayload {
  liveApiKey?: string
  testApiKey?: string
  liveWebhookSecret?: string
  testWebhookSecret?: string
  liveEndpointSecret?: string
  testEndpointSecret?: string
  webhookUrl?: string
  enabled?: boolean
  customCheckoutEnabled?: boolean
  customCheckoutApiBase?: string
  customCheckoutFrontendBase?: string
}

export interface OnePaySettingsResponse {
  liveApiKey: string
  testApiKey: string
  liveWebhookSecret: string
  testWebhookSecret: string
  liveEndpointSecret: string
  testEndpointSecret: string
  hasLiveApiKey: boolean
  hasTestApiKey: boolean
  hasLiveWebhookSecret: boolean
  hasTestWebhookSecret: boolean
  hasLiveEndpointSecret: boolean
  hasTestEndpointSecret: boolean
  webhookUrl: string
  enabled: boolean
  isConfigured: boolean
  customCheckoutEnabled?: boolean
  customCheckoutApiBase?: string
  customCheckoutFrontendBase?: string
}

export interface NowPaymentsSettingsPayload {
  apiKey?: string
  publicKey?: string
  ipnSecret?: string
  email?: string
  password?: string
  ipnCallbackUrl?: string
  defaultCurrency?: string
  autoPayoutEnabled?: boolean
  minAutoPayoutUSD?: number
  enabled?: boolean
}

export interface NowPaymentsSettingsResponse {
  apiKey: string
  publicKey: string
  ipnSecret: string
  email: string
  password: string
  hasApiKey: boolean
  hasIpnSecret: boolean
  hasPassword: boolean
  ipnCallbackUrl: string
  defaultCurrency: string
  autoPayoutEnabled: boolean
  minAutoPayoutUSD: number
  enabled: boolean
  isConfigured: boolean
}

export interface WalletBridgeSettingsPayload {
  enabled?: boolean
  payoutWallet?: string
  apiBaseUrl?: string
  checkoutBaseUrl?: string
  statusBaseUrl?: string
  whiteLabelDomain?: string
  routingMode?: 'multi' | 'provider' | 'selected'
  defaultProvider?: string
  allowedProviders?: string[]
  webhookBaseUrl?: string
}

export interface WalletBridgeSettingsResponse {
  enabled: boolean
  isConfigured: boolean
  payoutWallet: string
  apiBaseUrl: string
  checkoutBaseUrl: string
  statusBaseUrl: string
  whiteLabelDomain: string
  routingMode: 'multi' | 'provider' | 'selected'
  defaultProvider: string
  allowedProviders: string[]
  webhookBaseUrl: string
}

export function createDefaultWalletBridgeState(
  provider: 'paygate' | 'card2crypto'
): WalletBridgeSettingsResponse {
  if (provider === 'paygate') {
    return {
      enabled: false,
      isConfigured: false,
      payoutWallet: '',
      apiBaseUrl: 'https://api.withoutkyc.to',
      checkoutBaseUrl: 'https://checkout.withoutkyc.to',
      statusBaseUrl: 'https://api.withoutkyc.to',
      whiteLabelDomain: '',
      routingMode: 'selected',
      defaultProvider: 'stripe',
      allowedProviders: ['stripe', 'paypal', 'revolut', 'venmo', 'coinbase', 'alchemypay', 'sardine', 'interac', 'binance', 'particle'],
      webhookBaseUrl: 'https://api.pgxgateway.com/api/v1/webhooks/wallet-bridge',
    }
  }
  return {
    enabled: false,
    isConfigured: false,
    payoutWallet: '',
    apiBaseUrl: 'https://api.card2crypto.org',
    checkoutBaseUrl: 'https://pay.card2crypto.org',
    statusBaseUrl: 'https://api.card2crypto.org',
    whiteLabelDomain: '',
    routingMode: 'multi',
    defaultProvider: 'stripe',
    allowedProviders: [],
    webhookBaseUrl: 'https://api.pgxgateway.com/api/v1/webhooks/wallet-bridge',
  }
}

export function mapWalletBridgeResponseToState(
  provider: 'paygate' | 'card2crypto',
  res?: WalletBridgeSettingsResponse
): WalletBridgeSettingsResponse {
  const def = createDefaultWalletBridgeState(provider)
  if (!res) return def
  const routingMode: 'multi' | 'provider' | 'selected' =
    provider === 'paygate' && res.routingMode === 'selected'
      ? 'selected'
      : res.routingMode === 'provider'
        ? 'provider'
        : 'multi'
  return {
    enabled: Boolean(res.enabled),
    isConfigured: Boolean(res.isConfigured),
    payoutWallet: res.payoutWallet || '',
    apiBaseUrl: res.apiBaseUrl || def.apiBaseUrl,
    checkoutBaseUrl: res.checkoutBaseUrl || def.checkoutBaseUrl,
    statusBaseUrl: res.statusBaseUrl || def.statusBaseUrl,
    whiteLabelDomain: res.whiteLabelDomain || '',
    routingMode,
    defaultProvider: res.defaultProvider || 'stripe',
    allowedProviders: Array.isArray(res.allowedProviders) ? res.allowedProviders : def.allowedProviders,
    webhookBaseUrl: res.webhookBaseUrl || def.webhookBaseUrl,
  }
}

export interface UltimateSettingsPayload {
  enabled?: boolean
  dedupeWithOnePay?: boolean
  maxPaygateFeePercent?: number
  includeCard2CryptoFallback?: boolean
  enabledSubBridges?: string[]
}

export interface UltimateSettingsResponse {
  enabled: boolean
  dedupeWithOnePay: boolean
  maxPaygateFeePercent: number
  includeCard2CryptoFallback: boolean
  enabledSubBridges: string[]
}

export function createDefaultUltimateState(
  res?: UltimateSettingsResponse
): UltimateSettingsResponse {
  return {
    enabled: res?.enabled ?? true,
    dedupeWithOnePay: res?.dedupeWithOnePay ?? true,
    maxPaygateFeePercent: res?.maxPaygateFeePercent ?? 3,
    includeCard2CryptoFallback: res?.includeCard2CryptoFallback ?? true,
    enabledSubBridges: Array.isArray(res?.enabledSubBridges) && res.enabledSubBridges.length > 0
      ? res.enabledSubBridges
      : ['1pay', 'paygate', 'card2crypto'],
  }
}

export type BuiltInStripeBridgeId = 'marketplace' | 'leads' | 'zenvora'

export interface StripeRotatorCustomBridge {
  id: string
  name: string
  domain: string
  url: string
  secret: string
  hasSecret?: boolean
  enabled: boolean
  weight: number
  testPublishableKey?: string
  testSecretKey?: string
  testWebhookSecret?: string
  livePublishableKey?: string
  liveSecretKey?: string
  liveWebhookSecret?: string
  hasTestSecretKey?: boolean
  hasTestWebhookSecret?: boolean
  hasLiveSecretKey?: boolean
  hasLiveWebhookSecret?: boolean
}

export interface StripeRotatorSettingsPayload {
  enabled?: boolean
  failoverEnabled?: boolean
  alertsEnabled?: boolean
  healthMonitorEnabled?: boolean
  alertEmail?: string
  alertCooldownMinutes?: number
  countryBlockingEnabled?: boolean
  blockedCountries?: string[]
  countryBlockMessage?: string
  enabledBuiltInBridges?: BuiltInStripeBridgeId[]
  builtInWeights?: Partial<Record<BuiltInStripeBridgeId, number>>
  customBridges?: StripeRotatorCustomBridge[]
}

export interface StripeRotatorSettingsResponse {
  enabled: boolean
  failoverEnabled: boolean
  alertsEnabled: boolean
  healthMonitorEnabled: boolean
  alertEmail: string
  alertCooldownMinutes: number
  countryBlockingEnabled?: boolean
  blockedCountries?: string[]
  countryBlockMessage?: string
  enabledBuiltInBridges: BuiltInStripeBridgeId[]
  builtInWeights: Record<BuiltInStripeBridgeId, number>
  builtInStatus?: Record<
    BuiltInStripeBridgeId,
    {
      configured: boolean
      enabledInEnv: boolean
      domain: string
      name: string
      shortLabel: string
    }
  >
  customBridges: StripeRotatorCustomBridge[]
  activePoolSummary?: Array<{
    id: string
    label: string
    domain: string
    weight: number
    sharePercent: number
    isCustom: boolean
  }>
}

export interface StripeRotatorHealthResponse {
  success: boolean
  enabled: boolean
  failoverEnabled: boolean
  healthyCount: number
  totalCount: number
  bridges: Array<{
    id: string
    label: string
    domain: string
    isCustom: boolean
    weight: number
    reachable: boolean
    authenticated: boolean
    statusCode?: number
    latencyMs: number
    message: string
  }>
}

export const DEFAULT_STRIPE_BLOCKED_COUNTRIES = [
  'EC', 'CU', 'IR', 'KP', 'SY', 'RU', 'BY', 'AF', 'IQ', 'YE', 'LY', 'SD', 'SS', 'SO',
  'MM', 'ZW', 'CF', 'CD', 'CG', 'ER', 'ML', 'NE', 'BF', 'BI', 'TD', 'GN', 'GW', 'LR',
  'SL', 'VE', 'BO', 'PY', 'GT', 'HN', 'NI', 'SV', 'HT', 'GY', 'SR', 'BZ', 'JM', 'DO',
  'NG', 'GH', 'CM', 'CI', 'SN', 'TG', 'BJ', 'PK', 'BD', 'NP', 'LK', 'UZ', 'TM', 'TJ',
  'KG', 'KH', 'LA', 'MV',
]

export const DEFAULT_STRIPE_COUNTRY_BLOCK_MESSAGE =
  'Your country is not approved to use Stripe for credit card payments. Please ask host for another payment method.'

export function createDefaultStripeRotatorState(
  res?: StripeRotatorSettingsResponse
): StripeRotatorSettingsResponse {
  return {
    enabled: res?.enabled ?? true,
    failoverEnabled: res?.failoverEnabled ?? true,
    alertsEnabled: res?.alertsEnabled ?? true,
    healthMonitorEnabled: res?.healthMonitorEnabled ?? true,
    alertEmail: res?.alertEmail?.trim() || 'Register@pgxgateway.com',
    alertCooldownMinutes: res?.alertCooldownMinutes ?? 30,
    countryBlockingEnabled: res?.countryBlockingEnabled ?? true,
    blockedCountries: Array.isArray(res?.blockedCountries)
      ? res.blockedCountries
      : DEFAULT_STRIPE_BLOCKED_COUNTRIES,
    countryBlockMessage: res?.countryBlockMessage?.trim() || DEFAULT_STRIPE_COUNTRY_BLOCK_MESSAGE,
    enabledBuiltInBridges: Array.isArray(res?.enabledBuiltInBridges)
      ? res.enabledBuiltInBridges
      : ['marketplace', 'leads'],
    builtInWeights: {
      marketplace: res?.builtInWeights?.marketplace ?? 1,
      leads: res?.builtInWeights?.leads ?? 1,
      zenvora: res?.builtInWeights?.zenvora ?? 1,
    },
    builtInStatus: res?.builtInStatus,
    customBridges: Array.isArray(res?.customBridges) ? res.customBridges : [],
    activePoolSummary: res?.activePoolSummary,
  }
}

export interface UpstreamWalletProviderItem {
  id: string
  provider_name: string
  status: string
  fees?: string
  minimum_currency?: string
  minimum_amount?: number
}

export interface EcomBridgeStripeEntry {
  testPublishableKey: string
  testSecretKey: string
  testWebhookSecret: string
  livePublishableKey: string
  liveSecretKey: string
  liveWebhookSecret: string
  hasTestSecretKey?: boolean
  hasTestWebhookSecret?: boolean
  hasLiveSecretKey?: boolean
  hasLiveWebhookSecret?: boolean
}

export interface EcomBridgesSettingsMap {
  marketplace: EcomBridgeStripeEntry
  leads: EcomBridgeStripeEntry
  zenvora: EcomBridgeStripeEntry
}

export interface PayEasySettingsPayload {
  enabled?: boolean
  siteId?: string
  apiToken?: string
  webhookSecret?: string
  webhookUrl?: string
}

export interface PayEasySettingsResponse {
  enabled: boolean
  isConfigured: boolean
  siteId: string
  apiToken: string
  webhookSecret: string
  hasApiToken: boolean
  hasWebhookSecret: boolean
  webhookUrl: string
}

export interface UpdatePlatformSettingsPayload {
  siteName?: string
  setupFeePriceUSD?: number
  setupFeePresetAltUSD?: number
  officialGithubHandle?: string
  affiliateCommissionRate?: number
  supportWhatsapp?: string
  stripe?: {
    publishableKey?: string
    secretKey?: string
    webhookSecret?: string
    mode?: 'test' | 'live'
  }
  onePay?: OnePaySettingsPayload
  paygate?: WalletBridgeSettingsPayload
  card2crypto?: WalletBridgeSettingsPayload
  ultimate?: UltimateSettingsPayload
  stripeRotator?: StripeRotatorSettingsPayload
  payeasy?: PayEasySettingsPayload
  ecomBridges?: Partial<Record<'marketplace' | 'leads' | 'zenvora', Partial<EcomBridgeStripeEntry>>>
  nowPayments?: NowPaymentsSettingsPayload
}

export interface PlatformSettingsResponse {
  siteName: string
  setupFeePriceUSD: number
  setupFeePresetAltUSD?: number
  officialGithubHandle: string
  affiliateCommissionRate: number
  supportWhatsapp?: string
  stripe: {
    publishableKey: string
    secretKey: string
    hasSecretKey: boolean
    webhookSecret: string
    isConfigured: boolean
    mode: 'test' | 'live'
  }
  onePay?: OnePaySettingsResponse
  paygate?: WalletBridgeSettingsResponse
  card2crypto?: WalletBridgeSettingsResponse
  ultimate?: UltimateSettingsResponse
  stripeRotator?: StripeRotatorSettingsResponse
  payeasy?: PayEasySettingsResponse
  ecomBridges?: EcomBridgesSettingsMap
  nowPayments?: NowPaymentsSettingsResponse
}

export interface AdminIntegrationMerchant {
  _id: string
  fullName: string
  businessEmail: string
  phone?: string
  website?: string
  websiteDomain?: string
  gitRepoUrl?: string
  setupStatus: string
  setupFeeAmount?: number
  setupPaidAt?: string
  gitCollabStatus: 'pending' | 'invite_sent' | 'accepted'
  envConfig?: string
  resellerId?: string
  hostingProvider?: string
  techStack?: string
  companyDescription?: string
  preferredDomain?: string
  altDomain?: string
  integrationNotes?: string
  createdAt: string
}

export interface InvoiceItem {
  _id: string
  invoiceNumber: string
  merchantId: string
  merchantName: string
  merchantEmail: string
  resellerId: string
  billingCycleStart: string
  billingCycleEnd: string
  eligibleVolume: number
  feeRate: number
  payableAmount: number
  surchargeAmount?: number
  invoiceType?: 'weekly_volume' | 'monthly_maintenance'
  resellerShareRate: number
  resellerShareAmount: number
  platformRetainedAmount: number
  status: 'draft' | 'issued' | 'pending' | 'under_review' | 'paid' | 'overdue' | 'disputed' | 'adjusted'
  dueDate: string
  paidAt?: string
  paymentMethod?: 'stripe' | 'bank_transfer'
  proofDocUrl?: string
  stripeSessionId?: string
  adminNotes?: string
  createdAt: string
}

// ----------------------------------------------------
// MERCHANT API CALLS (uses pgx_auth_token)
// ----------------------------------------------------
export async function fetchMerchantSetupStatus(): Promise<SetupStatusResponse> {
  const token = localStorage.getItem('pgx_auth_token')
  const res = await fetch(`${API_BASE}/setup/status`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to fetch setup status')
  return json.setup
}

export async function createSetupCheckout(data: {
  websiteDomain?: string
  gitRepoUrl?: string
}): Promise<{ checkoutUrl: string; sessionId: string; amount: number }> {
  const token = localStorage.getItem('pgx_auth_token')
  const res = await fetch(`${API_BASE}/setup/checkout`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to create setup checkout session')
  return json
}

export async function submitCryptoPayment(data: {
  currency: 'BTC' | 'USDC'
  txHash: string
  senderAddress?: string
  websiteDomain?: string
  gitRepoUrl?: string
}): Promise<{ success: boolean; message: string; cryptoPayment: any }> {
  const token = localStorage.getItem('pgx_auth_token')
  const res = await fetch(`${API_BASE}/setup/crypto-payment`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to submit crypto payment proof')
  return json
}

export async function verifyCryptoPayment(
  merchantId: string,
  data: { action: 'approve' | 'reject'; notes?: string; activateLive?: boolean }
): Promise<{ success: boolean; message: string; merchant: any }> {
  const token = localStorage.getItem('pgx_admin_token')
  const res = await fetch(`${API_BASE}/setup/admin/verify-crypto/${merchantId}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to verify crypto payment')
  return json
}

export async function submitCollabData(data: {
  websiteDomain?: string
  gitRepoUrl?: string
  envConfig?: string
  inviteSent?: boolean
  hostingProvider?: string
  techStack?: string
  companyDescription?: string
  preferredDomain?: string
  integrationNotes?: string
}): Promise<SetupStatusResponse> {
  const token = localStorage.getItem('pgx_auth_token')
  const res = await fetch(`${API_BASE}/setup/collab`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to submit collaboration info')
  return json.setup
}

// ----------------------------------------------------
// INVOICES API CALLS
// ----------------------------------------------------
export async function fetchMerchantInvoices(): Promise<{
  summary: { totalInvoiced: number; totalPaid: number; totalOutstanding: number; invoiceCount: number }
  invoices: InvoiceItem[]
}> {
  const token = localStorage.getItem('pgx_auth_token')
  const res = await fetch(`${API_BASE}/invoices`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to fetch invoices')
  return json
}

export async function downloadInvoicePdf(invoiceId: string, invoiceNumber: string): Promise<void> {
  const token = localStorage.getItem('pgx_auth_token')
  const res = await fetch(`${API_BASE}/invoices/${invoiceId}/pdf`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
  if (!res.ok) {
    const json = await res.json().catch(() => ({}))
    throw new Error(json.message || 'Failed to download invoice PDF')
  }
  const blob = await res.blob()
  const url = window.URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${invoiceNumber || 'invoice'}.pdf`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  window.URL.revokeObjectURL(url)
}

export async function payInvoiceViaStripe(invoiceId: string): Promise<{
  checkoutUrl: string
  sessionId: string
  invoiceNumber: string
  amount: number
}> {
  const token = localStorage.getItem('pgx_auth_token')
  const res = await fetch(`${API_BASE}/invoices/${invoiceId}/pay-stripe`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to initiate invoice payment')
  return json
}

export async function uploadInvoiceProof(
  invoiceId: string,
  payload: { proofDocUrl: string; notes?: string }
): Promise<{ success: boolean; message?: string }> {
  const token = localStorage.getItem('pgx_auth_token')
  const res = await fetch(`${API_BASE}/invoices/${invoiceId}/upload-proof`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to upload invoice proof')
  return json
}

// ----------------------------------------------------
// MESSAGING API CALLS
// ----------------------------------------------------
export async function fetchSetupMessages(
  merchantId: string,
  viewer?: 'merchant' | 'super_admin'
): Promise<SetupMessageItem[]> {
  const qs = viewer ? `?viewer=${encodeURIComponent(viewer)}` : ''
  const res = await fetch(`${API_BASE}/setup/chat/${merchantId}${qs}`)
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to load messages')
  return json.messages || []
}

export async function sendSetupChatMessage(
  merchantId: string,
  payload: { message: string; senderRole: 'merchant' | 'super_admin'; senderName?: string }
): Promise<SetupMessageItem> {
  const res = await fetch(`${API_BASE}/setup/chat/${merchantId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to send message')
  return json.message
}

// ----------------------------------------------------
// SUPER ADMIN API CALLS (uses pgx_superadmin_auth_token)
// ----------------------------------------------------
export async function fetchPlatformSettings(): Promise<PlatformSettingsResponse> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const res = await fetch(`${API_BASE}/setup/admin/settings`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to load platform settings')
  return json.settings
}

export async function updatePlatformSettings(data: UpdatePlatformSettingsPayload): Promise<PlatformSettingsResponse> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const res = await fetch(`${API_BASE}/setup/admin/settings`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to update platform settings')
  return json.settings
}

export async function testStripeConnection(secretKey?: string): Promise<{
  success: boolean
  livemode?: boolean
  currencies?: string[]
  message: string
}> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const res = await fetch(`${API_BASE}/setup/admin/test-stripe`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ secretKey }),
  })
  const json = await res.json()
  return json
}

export async function fetchAdminIntegrations(params?: {
  status?: string
  search?: string
}): Promise<{ stats: Record<string, number>; merchants: AdminIntegrationMerchant[] }> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const query = new URLSearchParams()
  if (params?.status) query.set('status', params.status)
  if (params?.search) query.set('search', params.search)

  const res = await fetch(`${API_BASE}/setup/admin/desk?${query.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to load integration merchants')
  return json
}

export async function updateAdminIntegrationStatus(
  merchantId: string,
  data: { setupStatus?: string; gitCollabStatus?: string }
): Promise<{ success: boolean; merchant: AdminIntegrationMerchant }> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const res = await fetch(`${API_BASE}/setup/admin/desk/${merchantId}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to update status')
  return json
}

export async function fetchAdminInvoices(params?: {
  status?: string
  search?: string
}): Promise<{ summary: Record<string, unknown>; invoices: InvoiceItem[] }> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const query = new URLSearchParams()
  if (params?.status) query.set('status', params.status)
  if (params?.search) query.set('search', params.search)

  const res = await fetch(`${API_BASE}/invoices/admin?${query.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to fetch admin invoices')
  return json
}

export async function generateWeeklyAdminInvoice(data: {
  merchantId: string
  eligibleVolume: number
  billingCycleStart?: string
  billingCycleEnd?: string
}): Promise<{ success: boolean; invoice?: InvoiceItem }> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const res = await fetch(`${API_BASE}/invoices/admin/generate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to generate weekly invoice')
  return json
}

export async function updateAdminInvoiceStatus(
  invoiceId: string,
  data: { status: string; adminNotes?: string }
): Promise<{ success: boolean; invoice?: InvoiceItem }> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const res = await fetch(`${API_BASE}/invoices/admin/${invoiceId}/status`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(data),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to update invoice status')
  return json
}

export async function fetchWalletBridgeProviders(
  provider: 'paygate' | 'card2crypto'
): Promise<{
  success: boolean
  provider: string
  source: 'live' | 'fallback'
  providers: UpstreamWalletProviderItem[]
}> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const res = await fetch(`${API_BASE}/setup/admin/wallet-bridge/${provider}/providers`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to fetch upstream providers')
  return json
}

export async function fetchStripeRotatorHealth(): Promise<StripeRotatorHealthResponse> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const res = await fetch(`${API_BASE}/setup/admin/stripe-rotator/health`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to check Stripe rotator pool health')
  return json
}

export async function sendTestStripeBridgeAlert(
  alertEmail?: string
): Promise<{ success: boolean; to: string; message: string }> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const res = await fetch(`${API_BASE}/setup/admin/stripe-rotator/test-alert`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ alertEmail }),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json.message || 'Failed to send test alert email')
  return json
}

export async function testPayEasyConnection(payload?: {
  siteId?: string
  apiToken?: string
}): Promise<{ success: boolean; message: string }> {
  const token = localStorage.getItem('pgx_superadmin_auth_token')
  const res = await fetch(`${API_BASE}/setup/admin/payeasy/test`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload || {}),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.message || 'Failed to test PayEasy Cash App connection')
  return json
}
