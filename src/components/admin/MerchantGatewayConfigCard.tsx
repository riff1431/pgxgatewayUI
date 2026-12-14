import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'
import { CheckCircle2, Loader2, Server } from 'lucide-react'
import {
  adminApi,
  type ApplicationItem,
  type BridgeProfileType,
  type MerchantGatewayConfigs,
  type MerchantGatewayRule,
} from '@/lib/adminApi'

type ConfigKey = 'marketplace' | 'leads' | 'leads_auto' | 'onepay' | 'paygate' | 'card2crypto' | 'ultimate' | 'zenvora' | 'rotator' | 'rotator_auto' | 'payeasy'

interface GatewayMeta {
  id: BridgeProfileType
  key: ConfigKey
  title: string
  tag: string
  defaultLabel: string
  defaultFee: number
  defaultFixedDollars: number
  defaultHoldDays: number
  defaultReserveRate: number
  defaultReserveDays: number
  accent: 'cyan' | 'amber' | 'emerald' | 'purple' | 'sky' | 'fuchsia' | 'rose' | 'indigo'
}

const GATEWAYS: GatewayMeta[] = [
  {
    id: 'marketplace',
    key: 'marketplace',
    title: 'PGX MarketPlace (Bridge 1)',
    tag: 'Stripe #1',
    defaultLabel: 'Credit / Debit Card',
    defaultFee: 12.0,
    defaultFixedDollars: 0.3,
    defaultHoldDays: 14,
    defaultReserveRate: 10,
    defaultReserveDays: 60,
    accent: 'cyan',
  },
  {
    id: 'leads',
    key: 'leads',
    title: 'PGX Leads (Bridge 2)',
    tag: 'Stripe #2',
    defaultLabel: 'Credit / Debit Card',
    defaultFee: 12.0,
    defaultFixedDollars: 0.3,
    defaultHoldDays: 14,
    defaultReserveRate: 10,
    defaultReserveDays: 60,
    accent: 'amber',
  },
  {
    id: '1pay',
    key: 'onepay',
    title: '1pay.cx (Bridge 3)',
    tag: 'High-Risk #3',
    defaultLabel: 'Card & Crypto Express',
    defaultFee: 8.0,
    defaultFixedDollars: 0,
    defaultHoldDays: 3,
    defaultReserveRate: 0,
    defaultReserveDays: 0,
    accent: 'emerald',
  },
  {
    id: 'paygate',
    key: 'paygate',
    title: 'WithoutKYC / PayGate (Bridge 4)',
    tag: 'Risky / Stripe #4',
    defaultLabel: 'Direct Card & Wallet Checkout',
    defaultFee: 9.0,
    defaultFixedDollars: 0,
    defaultHoldDays: 3,
    defaultReserveRate: 0,
    defaultReserveDays: 0,
    accent: 'purple',
  },
  {
    id: 'card2crypto',
    key: 'card2crypto',
    title: 'Card2Crypto (Bridge 5)',
    tag: 'Card-to-USDC #5',
    defaultLabel: 'Global Card Checkout',
    defaultFee: 9.0,
    defaultFixedDollars: 0,
    defaultHoldDays: 3,
    defaultReserveRate: 0,
    defaultReserveDays: 0,
    accent: 'sky',
  },
  {
    id: 'ultimate',
    key: 'ultimate',
    title: 'PGX Ultimate Combined (Bridge 6)',
    tag: 'All-in-One #6',
    defaultLabel: 'Cards, Wallets & Crypto',
    defaultFee: 9.0,
    defaultFixedDollars: 0,
    defaultHoldDays: 3,
    defaultReserveRate: 0,
    defaultReserveDays: 0,
    accent: 'fuchsia',
  },
  {
    id: 'zenvora',
    key: 'zenvora',
    title: 'Zenvora Digital (Bridge 7)',
    tag: 'Stripe #3',
    defaultLabel: 'Credit / Debit Card',
    defaultFee: 12.0,
    defaultFixedDollars: 0.3,
    defaultHoldDays: 14,
    defaultReserveRate: 10,
    defaultReserveDays: 60,
    accent: 'rose',
  },
  {
    id: 'rotator',
    key: 'rotator',
    title: 'PGX Stripe Rotator (Bridge 8)',
    tag: 'Rotating Stripes #8 (Strict 3DS)',
    defaultLabel: 'Credit / Debit Card',
    defaultFee: 12.0,
    defaultFixedDollars: 0.3,
    defaultHoldDays: 14,
    defaultReserveRate: 10,
    defaultReserveDays: 60,
    accent: 'indigo',
  },
  {
    id: 'payeasy',
    key: 'payeasy',
    title: 'PayEasy Cash App (Bridge 9)',
    tag: 'Cash App #9',
    defaultLabel: 'Cash App',
    defaultFee: 9.0,
    defaultFixedDollars: 0,
    defaultHoldDays: 7,
    defaultReserveRate: 0,
    defaultReserveDays: 0,
    accent: 'emerald',
  },
  {
    id: 'rotator_auto',
    key: 'rotator_auto',
    title: 'PGX Stripe Rotator Auto 3DS (Bridge 10)',
    tag: 'Auto 3DS Rotation #10',
    defaultLabel: 'Credit / Debit Card',
    defaultFee: 12.0,
    defaultFixedDollars: 0.3,
    defaultHoldDays: 14,
    defaultReserveRate: 10,
    defaultReserveDays: 60,
    accent: 'sky',
  },
  {
    id: 'leads_auto',
    key: 'leads_auto',
    title: 'PGX Leads Auto 3DS (Bridge 11)',
    tag: 'Stripe #2 · Auto 3DS #11',
    defaultLabel: 'Credit / Debit Card',
    defaultFee: 12.0,
    defaultFixedDollars: 0.3,
    defaultHoldDays: 14,
    defaultReserveRate: 10,
    defaultReserveDays: 60,
    accent: 'amber',
  },
]

interface DraftRule {
  enabled: boolean
  label: string
  feeRate: string
  fixedFeeDollars: string
  holdDays: string
  reserveRate: string
  reserveDays: string
}

function buildInitialDrafts(
  assignedBridge: BridgeProfileType,
  existing?: MerchantGatewayConfigs
): Record<ConfigKey, DraftRule> {
  const hasExplicit = GATEWAYS.some((gw) => Boolean(existing?.[gw.key]?.enabled))

  const out = {} as Record<ConfigKey, DraftRule>
  for (const gw of GATEWAYS) {
    const saved: MerchantGatewayRule | undefined = existing?.[gw.key]
    const enabled = hasExplicit ? Boolean(saved?.enabled) : gw.id === assignedBridge
    out[gw.key] = {
      enabled,
      label: saved?.label || '',
      feeRate: saved?.feeRate !== undefined ? String(saved.feeRate) : String(gw.defaultFee),
      fixedFeeDollars:
        saved?.fixedFeeCents !== undefined
          ? (saved.fixedFeeCents / 100).toFixed(2)
          : gw.defaultFixedDollars.toFixed(2),
      holdDays: saved?.holdDays !== undefined ? String(saved.holdDays) : String(gw.defaultHoldDays),
      reserveRate:
        saved?.reserveRate !== undefined ? String(saved.reserveRate) : String(gw.defaultReserveRate),
      reserveDays:
        saved?.reserveDays !== undefined ? String(saved.reserveDays) : String(gw.defaultReserveDays),
    }
  }
  return out
}

export interface MerchantGatewayConfigCardHandle {
  hasDirtyChanges: () => boolean
  saveIfDirty: () => Promise<{ ok: boolean; saved: boolean }>
}

export function formatOfferTermsFromDraft(rule: {
  feeRate: string
  fixedFeeDollars: string
  holdDays: string
  reserveRate: string
  reserveDays: string
}): { rate?: string; settlement?: string; reserve?: string } {
  const out: { rate?: string; settlement?: string; reserve?: string } = {}
  const pctNum = parseFloat(rule.feeRate)
  if (!isNaN(pctNum) && pctNum >= 0) {
    const pctStr = Number.isInteger(pctNum) ? `${pctNum}.0%` : `${pctNum}%`
    const flatNum = parseFloat(rule.fixedFeeDollars)
    const fixedCents = !isNaN(flatNum) && flatNum >= 0 ? Math.round(flatNum * 100) : 0
    out.rate = fixedCents > 0 ? `${pctStr} + $${(fixedCents / 100).toFixed(2)}` : `${pctStr} + $0.00`
  }

  const hdRaw = parseInt(rule.holdDays, 10)
  if (!isNaN(hdRaw) && hdRaw >= 0) {
    if (hdRaw === 0) out.settlement = 'Instant (Same Day)'
    else if (hdRaw === 1) out.settlement = 'Daily (Next Day)'
    else if (hdRaw === 7) out.settlement = 'Weekly (7 Days Hold)'
    else if (hdRaw === 14) out.settlement = 'Weekly (14 Days Hold)'
    else out.settlement = `Custom (${hdRaw} Days Hold)`
  }

  const rrNum = parseFloat(rule.reserveRate)
  if (!isNaN(rrNum) && rrNum >= 0) {
    const rdRaw = parseInt(rule.reserveDays, 10)
    const rd = !isNaN(rdRaw) && rdRaw >= 0 ? rdRaw : 60
    out.reserve = rrNum === 0 ? '0% (No Reserve)' : `${rrNum}% (${rd} Days)`
  }

  return out
}

interface MerchantGatewayConfigCardProps {
  merchantId: string
  assignedBridge: BridgeProfileType
  gatewayConfigs?: MerchantGatewayConfigs
  onPrimaryRuleChange?: (terms: { rate?: string; settlement?: string; reserve?: string }) => void
  onSaved?: (data: {
    assignedBridge: BridgeProfileType
    gatewayConfigs?: MerchantGatewayConfigs
    offer?: ApplicationItem['offer']
  }) => void
}

const MerchantGatewayConfigCard = forwardRef<
  MerchantGatewayConfigCardHandle,
  MerchantGatewayConfigCardProps
>(function MerchantGatewayConfigCard(
  { merchantId, assignedBridge, gatewayConfigs, onPrimaryRuleChange, onSaved },
  ref
) {
  const [primaryBridge, setPrimaryBridge] = useState<BridgeProfileType>(assignedBridge)
  const [drafts, setDrafts] = useState<Record<ConfigKey, DraftRule>>(() =>
    buildInitialDrafts(assignedBridge, gatewayConfigs)
  )
  const [isDirty, setIsDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!isDirty) {
      setPrimaryBridge(assignedBridge)
      setDrafts(buildInitialDrafts(assignedBridge, gatewayConfigs))
    }
  }, [merchantId, assignedBridge, gatewayConfigs, isDirty])

  const enabledGateways = GATEWAYS.filter((g) => drafts[g.key].enabled)

  const updateField = (key: ConfigKey, field: keyof DraftRule, value: string | boolean) => {
    const nextDrafts = {
      ...drafts,
      [key]: { ...drafts[key], [field]: value },
    }
    let nextPrimary = primaryBridge
    if (field === 'enabled' && value === false) {
      const stillEnabled = GATEWAYS.filter((g) => nextDrafts[g.key].enabled)
      if (stillEnabled.length > 0 && !stillEnabled.some((g) => g.id === primaryBridge)) {
        nextPrimary = stillEnabled[0].id
        setPrimaryBridge(nextPrimary)
      }
    }
    setDrafts(nextDrafts)
    setIsDirty(true)
    setErrorMsg(null)
    setStatusMsg(null)

    const activeGateway =
      GATEWAYS.find((g) => g.id === nextPrimary && nextDrafts[g.key]?.enabled) ||
      GATEWAYS.find((g) => nextDrafts[g.key]?.enabled)
    if (activeGateway && (key === activeGateway.key || nextPrimary !== primaryBridge || field === 'enabled')) {
      onPrimaryRuleChange?.(formatOfferTermsFromDraft(nextDrafts[activeGateway.key]))
    }
  }

  const handleSave = async (): Promise<boolean> => {
    if (enabledGateways.length === 0) {
      setErrorMsg('Enable at least one payment gateway.')
      return false
    }

    setSaving(true)
    setErrorMsg(null)
    setStatusMsg(null)

    try {
      const payloadConfigs: MerchantGatewayConfigs = {}
      for (const gw of GATEWAYS) {
        const d = drafts[gw.key]
        const parsedFeeRate = d.feeRate !== '' ? Number(d.feeRate) : undefined
        const parsedFixedDollars = d.fixedFeeDollars !== '' ? Number(d.fixedFeeDollars) : undefined
        const parsedHoldDays = d.holdDays !== '' ? Number(d.holdDays) : undefined
        const parsedReserveRate = d.reserveRate !== '' ? Number(d.reserveRate) : undefined
        const parsedReserveDays = d.reserveDays !== '' ? Number(d.reserveDays) : undefined

        payloadConfigs[gw.key] = {
          enabled: d.enabled,
          label: d.label.trim() || undefined,
          feeRate: parsedFeeRate !== undefined && !isNaN(parsedFeeRate) ? parsedFeeRate : undefined,
          fixedFeeCents:
            parsedFixedDollars !== undefined && !isNaN(parsedFixedDollars)
              ? Math.round(Math.max(0, parsedFixedDollars) * 100)
              : undefined,
          holdDays:
            parsedHoldDays !== undefined && !isNaN(parsedHoldDays)
              ? Math.round(Math.max(0, parsedHoldDays))
              : undefined,
          reserveRate:
            parsedReserveRate !== undefined && !isNaN(parsedReserveRate) ? parsedReserveRate : undefined,
          reserveDays:
            parsedReserveDays !== undefined && !isNaN(parsedReserveDays)
              ? Math.round(Math.max(0, parsedReserveDays))
              : undefined,
        }
      }

      const resolvedPrimary = enabledGateways.some((g) => g.id === primaryBridge)
        ? primaryBridge
        : enabledGateways[0].id

      const res = await adminApi.updateMerchantBridge(merchantId, {
        assignedBridge: resolvedPrimary,
        gatewayConfigs: payloadConfigs,
      })

      if (res.success && res.data) {
        setPrimaryBridge(res.data.assignedBridge)
        setDrafts(buildInitialDrafts(res.data.assignedBridge, res.data.gatewayConfigs))
        setIsDirty(false)
        onSaved?.({
          assignedBridge: res.data.assignedBridge,
          gatewayConfigs: res.data.gatewayConfigs,
          offer: res.data.offer,
        })
        setStatusMsg(
          `Saved (${enabledGateways.length} active ${enabledGateways.length > 1 ? 'gateways' : 'gateway'})`
        )
        window.setTimeout(() => setStatusMsg(null), 3500)
        return true
      } else {
        setErrorMsg(res.message || 'Failed to update gateway rules.')
        return false
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save gateway configuration.')
      return false
    } finally {
      setSaving(false)
    }
  }

  useImperativeHandle(ref, () => ({
    hasDirtyChanges: () => isDirty,
    saveIfDirty: async () => {
      if (!isDirty) return { ok: true, saved: false }
      const ok = await handleSave()
      return { ok, saved: ok }
    },
  }))

  return (
    <div className="p-3.5 sm:p-4 rounded-2xl bg-[#081232] border border-cyan-500/30 space-y-3 shadow-[0_0_15px_rgba(0,240,255,0.1)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-cyan-500/15">
        <div>
          <span className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
            <Server className="h-4 w-4 text-cyan-400" />
            <span>Multi-Gateway Routing &amp; Per-Processor Rules</span>
          </span>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Enable one or multiple processors simultaneously with independent fees, hold days, and reserves.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 self-start sm:self-auto"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          <span>Save Gateway Rules</span>
        </button>
      </div>

      {statusMsg && (
        <div className="text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="text-[11px] font-semibold text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">
          {errorMsg}
        </div>
      )}

      <div className="space-y-2.5">
        {GATEWAYS.map((gw) => {
          const d = drafts[gw.key]
          const isPrimary = primaryBridge === gw.id && d.enabled
          const accentBorderMap: Record<GatewayMeta['accent'], string> = {
            emerald: 'border-emerald-400/60 bg-emerald-500/10',
            amber: 'border-amber-400/60 bg-amber-500/10',
            purple: 'border-purple-400/60 bg-purple-500/10',
            sky: 'border-sky-400/60 bg-sky-500/10',
            fuchsia: 'border-fuchsia-400/60 bg-fuchsia-500/10',
            rose: 'border-rose-400/60 bg-rose-500/10',
            indigo: 'border-indigo-400/60 bg-indigo-500/10',
            cyan: 'border-cyan-400/60 bg-cyan-500/10',
          }
          const borderCls = d.enabled ? accentBorderMap[gw.accent] : 'border-slate-800 bg-[#040817]'

          return (
            <div key={gw.id} className={`p-3 rounded-xl border transition-all space-y-3 ${borderCls}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={d.enabled}
                    onChange={(e) => updateField(gw.key, 'enabled', e.target.checked)}
                    className="accent-cyan-400 w-4 h-4 cursor-pointer"
                  />
                  <span className="text-xs font-bold text-white">{gw.title}</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900/80 text-slate-300 border border-slate-700">
                    {gw.tag}
                  </span>
                </label>

                {d.enabled && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrimaryBridge(gw.id)
                      setIsDirty(true)
                      setErrorMsg(null)
                      setStatusMsg(null)
                      onPrimaryRuleChange?.(formatOfferTermsFromDraft(drafts[gw.key]))
                    }}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border cursor-pointer transition-colors ${
                      isPrimary
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-400/60'
                        : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-white'
                    }`}
                  >
                    {isPrimary ? 'Primary Default' : 'Set Primary'}
                  </button>
                )}
              </div>

              {d.enabled && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 pt-1">
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 block">Fee (%)</label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        value={d.feeRate}
                        onChange={(e) => updateField(gw.key, 'feeRate', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#040817] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 block">Flat Fee ($)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={d.fixedFeeDollars}
                        onChange={(e) => updateField(gw.key, 'fixedFeeDollars', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#040817] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 block">Hold Days</label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="365"
                        value={d.holdDays}
                        onChange={(e) => updateField(gw.key, 'holdDays', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#040817] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 block">Reserve (%)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        value={d.reserveRate}
                        onChange={(e) => updateField(gw.key, 'reserveRate', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#040817] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-slate-400 block">Res. Days</label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="365"
                        value={d.reserveDays}
                        onChange={(e) => updateField(gw.key, 'reserveDays', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#040817] border border-slate-700 text-white text-xs font-mono focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                    <div className="space-y-1 col-span-2 sm:col-span-1">
                      <label className="text-[10px] text-slate-400 block">Buyer Label</label>
                      <input
                        type="text"
                        placeholder={gw.defaultLabel}
                        value={d.label}
                        onChange={(e) => updateField(gw.key, 'label', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#040817] border border-slate-700 text-white text-xs focus:outline-none focus:border-cyan-400"
                      />
                    </div>
                  </div>
                  {(() => {
                    const pct = Math.max(0, Number(d.feeRate) || 0)
                    const flat = Math.max(0, Number(d.fixedFeeDollars) || 0)
                    const feeOn100 = (100 * (pct / 100)) + flat
                    const feeOn1 = Math.min(1, (1 * (pct / 100)) + flat)
                    return (
                      <div className="text-[10px] text-slate-400 font-mono flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5">
                        <span>
                          On $100: <strong className="text-cyan-300">${feeOn100.toFixed(2)}</strong> fee ({feeOn100.toFixed(1)}%)
                        </span>
                        <span>
                          On $1 test: <strong className="text-amber-300">${feeOn1.toFixed(2)}</strong> fee ({(feeOn1 * 100).toFixed(0)}%)
                        </span>
                      </div>
                    )
                  })()}
                </>
              )}
            </div>
          )
        })}
      </div>

      <div className="pt-2 border-t border-cyan-500/15 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">
          {isDirty ? (
            <span className="text-amber-300 font-semibold">Unsaved gateway edits — save or click Offer / Approve below to apply.</span>
          ) : (
            <span>Gateway rules are synced ({enabledGateways.length} active).</span>
          )}
        </span>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
          <span>Save Gateway Rules</span>
        </button>
      </div>
    </div>
  )
})

export default MerchantGatewayConfigCard
