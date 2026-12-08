// Checkout API Client for PGX Gateway Hosted & Embedded Payment Flows
import type { BridgeProfileType } from './adminApi'

const API_BASE =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? 'https://api.pgxgateway.com/api/v1' : 'http://localhost:5000/api/v1')

export interface PublicGatewayOption {
  id: BridgeProfileType
  label: string
  description: string
}

export interface PublicMerchantProfile {
  refId: string
  businessName: string
  industry?: string
  website?: string
  isVerified: boolean
  avatarUrl?: string
  availableGateways?: PublicGatewayOption[]
  defaultGateway?: BridgeProfileType
}

export interface CheckoutSessionResult {
  success: boolean
  sessionId?: string
  checkoutUrl?: string
  publishableKey?: string
  message?: string
}

export interface PublicPaymentLinkData {
  paymentLink: {
    slug: string
    title: string
    description?: string
    amount: number
    currency: string
    reusable: boolean
    status: 'active' | 'disabled' | 'completed'
  }
  merchant: PublicMerchantProfile | null
}

export interface CheckoutSessionStatus {
  success: boolean
  status?: 'pending' | 'succeeded' | 'failed' | 'refunded'
  transaction?: {
    transactionId: string
    grossAmount: number
    currency: string
    status: string
    merchantRefId: string
    createdAt: string
  }
  message?: string
}

export interface WalletBridgeRailOption {
  id: string
  label: string
  subtitle: string
  minAmount?: number
  minCurrency?: string
}

export interface WalletBridgeSessionInfo {
  sessionId: string
  status: string
  amount: number
  currency: string
  productName: string
  paymentRef: string
  merchantName: string
  rails: WalletBridgeRailOption[]
}

export interface UltimatePaygateRailOption {
  id: string
  source: 'paygate'
  label: string
  subtitle: string
  minAmount?: number
  minCurrency?: string
}

export interface UltimateCheckoutSessionInfo {
  sessionId: string
  status: string
  amount: number
  currency: string
  productName: string
  paymentRef: string
  merchantName: string
  testMode: boolean
  onePay: {
    paymentId: string
    apiBase: string
  } | null
  paygateRails: UltimatePaygateRailOption[]
  dedupeOverlapIds: string[]
  card2cryptoFallback: {
    id: 'smart'
    label: string
    subtitle: string
  } | null
}

export const checkoutApi = {
  getPublicMerchant: async (refId: string): Promise<PublicMerchantProfile | null> => {
    try {
      const res = await fetch(`${API_BASE}/checkout/public-merchant/${encodeURIComponent(refId.trim())}`)
      const data = await res.json()
      if (data.success && data.merchant) {
        return data.merchant as PublicMerchantProfile
      }
      return null
    } catch {
      return null
    }
  },

  createCheckoutSession: async (payload: {
    refId: string
    amount: number
    currency?: string
    orderId?: string
    customerEmail?: string
    customerName?: string
    customerPhone?: string
    marketingConsent?: boolean
    consentTextVersion?: string
    productName?: string
    successUrl?: string
    cancelUrl?: string
    bridge?: BridgeProfileType
  }): Promise<CheckoutSessionResult> => {
    const res = await fetch(`${API_BASE}/checkout/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(json.message || `Checkout initiation failed with status ${res.status}`)
    }

    return json
  },

  getSessionStatus: async (sessionId: string): Promise<CheckoutSessionStatus> => {
    try {
      const res = await fetch(`${API_BASE}/checkout/session/${encodeURIComponent(sessionId.trim())}`)
      return await res.json()
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Failed to retrieve session status',
      }
    }
  },

  getPublicPaymentLink: async (slug: string): Promise<PublicPaymentLinkData | null> => {
    const res = await fetch(`${API_BASE}/payment-links/public/${encodeURIComponent(slug.trim())}`)
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.success || !json.paymentLink) {
      return null
    }
    return {
      paymentLink: json.paymentLink,
      merchant: json.merchant || null,
    }
  },

  createPaymentLinkCheckout: async (
    slug: string,
    payload: {
      customerEmail?: string
      customerName?: string
      customerPhone?: string
      marketingConsent?: boolean
      bridge?: BridgeProfileType
    } = {}
  ): Promise<CheckoutSessionResult> => {
    const res = await fetch(`${API_BASE}/payment-links/public/${encodeURIComponent(slug.trim())}/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(json.message || `Checkout initiation failed with status ${res.status}`)
    }
    return json
  },

  getWalletBridgeSession: async (sessionId: string): Promise<WalletBridgeSessionInfo> => {
    const res = await fetch(`${API_BASE}/checkout/wallet-session/${encodeURIComponent(sessionId.trim())}`)
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.success || !json.session) {
      throw new Error(json.message || 'Unable to load checkout session.')
    }
    return json.session as WalletBridgeSessionInfo
  },

  resolveWalletBridgeRail: async (
    sessionId: string,
    providerId: string,
    email?: string
  ): Promise<{ url: string; providerId: string }> => {
    const query = new URLSearchParams({ provider: providerId })
    if (email?.trim()) {
      query.set('email', email.trim())
    }
    const res = await fetch(
      `${API_BASE}/checkout/wallet-session/${encodeURIComponent(sessionId.trim())}/resolve?${query.toString()}`,
      { signal: AbortSignal.timeout(15000) }
    )
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.url) {
      throw new Error(json.message || 'Unable to connect to the selected card rail.')
    }
    return { url: json.url as string, providerId: (json.providerId as string) || providerId }
  },

  getUltimateCheckoutSession: async (sessionId: string): Promise<UltimateCheckoutSessionInfo> => {
    const res = await fetch(
      `${API_BASE}/checkout/ultimate/${encodeURIComponent(sessionId.trim())}`,
      { signal: AbortSignal.timeout(15000) }
    )
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.success || !json.session) {
      throw new Error(json.message || 'Unable to load checkout session.')
    }
    return json.session as UltimateCheckoutSessionInfo
  },

  resolveUltimateRail: async (
    sessionId: string,
    bridge: 'paygate' | 'card2crypto',
    providerId: string,
    email?: string
  ): Promise<{ url: string; providerId: string }> => {
    const query = new URLSearchParams({ bridge, provider: providerId })
    if (email?.trim()) {
      query.set('email', email.trim())
    }
    const res = await fetch(
      `${API_BASE}/checkout/ultimate/${encodeURIComponent(sessionId.trim())}/resolve?${query.toString()}`,
      { signal: AbortSignal.timeout(15000) }
    )
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.url) {
      throw new Error(json.message || 'Unable to connect to the selected payment method.')
    }
    return { url: json.url as string, providerId: (json.providerId as string) || providerId }
  },
}
