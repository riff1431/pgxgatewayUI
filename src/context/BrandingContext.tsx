import React, { createContext, useContext, useState, useEffect } from 'react'
import { adminApi, type SystemConfigData } from '@/lib/adminApi'

interface BrandingContextType {
  branding: SystemConfigData
  isBrandingReady: boolean
  updateLocalBranding: (newConfig: Partial<SystemConfigData>) => void
  refreshBranding: () => Promise<void>
}

const PRIMARY_PGX_HOSTS = new Set(['pgxgateway.com', 'www.pgxgateway.com', 'localhost', '127.0.0.1'])

function getHostnameLower(): string {
  if (typeof window === 'undefined') return ''
  return window.location.hostname.toLowerCase()
}

function isCustomWhiteLabelHost(): boolean {
  const host = getHostnameLower()
  return Boolean(host && !PRIMARY_PGX_HOSTS.has(host))
}

const defaultBranding: SystemConfigData = {
  siteName: 'PGX Gateway',
  logoUrl: '',
  faviconUrl: '/favicon.svg',
  supportEmail: 'Register@pgxgateway.com',
  supportPhone: '+1 (437) 577-8785',
  supportTelegram: '@pgxsupport',
  supportWhatsapp: '+1 (437) 577-8785',
}

function getInitialBranding(): SystemConfigData {
  if (!isCustomWhiteLabelHost()) return defaultBranding
  const host = getHostnameLower()
  return {
    siteName: host.includes('sgx') ? 'SGX Gateway' : '',
    logoUrl: '',
    faviconUrl: '',
    supportEmail: '',
    supportPhone: '',
    supportTelegram: '',
    supportWhatsapp: '',
    isWhiteLabelDomain: true,
  }
}

const BrandingContext = createContext<BrandingContextType>({
  branding: defaultBranding,
  isBrandingReady: true,
  updateLocalBranding: () => {},
  refreshBranding: async () => {},
})

export const BrandingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [branding, setBranding] = useState<SystemConfigData>(getInitialBranding)
  const [isBrandingReady, setIsBrandingReady] = useState<boolean>(() => !isCustomWhiteLabelHost())

  const refreshBranding = async () => {
    try {
      const data = await adminApi.getPublicConfig()
      if (data) {
        setBranding((prev) => ({ ...prev, ...data }))
      }
    } catch {
      // Use defaults on network fallback
    }
  }

  useEffect(() => {
    let isSubscribed = true
    const load = async () => {
      try {
        const data = await adminApi.getPublicConfig()
        if (isSubscribed && data) {
          setBranding((prev) => ({ ...prev, ...data }))
        }
      } catch {
        // Fallback
      } finally {
        if (isSubscribed) {
          setIsBrandingReady(true)
        }
      }
    }
    void load()
    return () => {
      isSubscribed = false
    }
  }, [])

  // Sync document title, favicon, and primary accent CSS var dynamically
  useEffect(() => {
    if (branding.siteName) {
      document.title = branding.isWhiteLabelDomain
        ? `${branding.siteName} - Merchant & Partner Portal`
        : `${branding.siteName} - Institutional Payment Gateway`
    }
    if (branding.primaryColor) {
      document.documentElement.style.setProperty('--brand-primary', branding.primaryColor)
    } else {
      document.documentElement.style.removeProperty('--brand-primary')
    }
    if (branding.faviconUrl) {
      const link: HTMLLinkElement | null = document.querySelector("link[rel*='icon']")
      if (link) {
        link.href = branding.faviconUrl
      } else {
        const newLink = document.createElement('link')
        newLink.rel = 'shortcut icon'
        newLink.href = branding.faviconUrl
        document.head.appendChild(newLink)
      }
    }
  }, [branding.siteName, branding.faviconUrl, branding.primaryColor, branding.isWhiteLabelDomain])

  const updateLocalBranding = (newConfig: Partial<SystemConfigData>) => {
    setBranding((prev) => ({ ...prev, ...newConfig }))
  }

  return (
    <BrandingContext.Provider value={{ branding, isBrandingReady, updateLocalBranding, refreshBranding }}>
      {children}
    </BrandingContext.Provider>
  )
}

export function useBranding() {
  return useContext(BrandingContext)
}
