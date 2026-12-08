import { useState, useEffect, useCallback } from 'react'
import {
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Building2,
  DollarSign,
  Send,
  Wallet,
} from 'lucide-react'
import {
  adminApi,
  type PaymentDueLedgerResponse,
  type PaymentDueMerchantGroup,
} from '@/lib/adminApi'

interface PaymentDueTabProps {
  onShowToast: (title: string, desc: string, type?: 'success' | 'error') => void
}

export default function PaymentDueTab({ onShowToast }: PaymentDueTabProps) {
  const [data, setData] = useState<PaymentDueLedgerResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [tenantFilter, setTenantFilter] = useState<string>('all')
  const [resellerOptions, setResellerOptions] = useState<{ id: string; label: string }[]>([
    { id: 'all', label: 'All Portfolios (Direct + Partners)' },
    { id: 'admin_root', label: 'Direct PGX (admin_root)' },
    { id: 'ARXO', label: 'Arxopay Partner (ARXO)' },
  ])
  const [selectedView, setSelectedView] = useState<string>('today') // 'overdue' | YYYY-MM-DD
  const [expandedMerchants, setExpandedMerchants] = useState<Record<string, boolean>>({})
  const [payingMerchantId, setPayingMerchantId] = useState<string | null>(null)
  const [pending2FABatch, setPending2FABatch] = useState<{
    merchantId: string
    batchId: string
    code: string
  } | null>(null)

  useEffect(() => {
    adminApi
      .getSuperAdminResellersList()
      .then((res) => {
        if (res.data && Array.isArray(res.data) && res.data.length > 0) {
          const options = [
            { id: 'all', label: 'All Portfolios (Direct + Partners)' },
            { id: 'admin_root', label: 'Direct PGX (admin_root)' },
          ]
          res.data.forEach((r) => {
            if (r.resellerId && r.resellerId !== 'admin_root') {
              options.push({
                id: r.resellerId,
                label: `${r.name || r.resellerId} (${r.resellerId})`,
              })
            }
          })
          setResellerOptions(options)
        }
      })
      .catch(() => {})
  }, [])

  const fetchSchedule = useCallback(async () => {
    setLoading(true)
    try {
      const res = await adminApi.getPaymentDueLedger({
        resellerId: tenantFilter,
        days: 7,
      })
      if (res.data) {
        setData(res.data)
        setSelectedView((prev) => {
          if (prev === 'today' || (prev !== 'overdue' && !res.data!.days.some((d) => d.date === prev))) {
            return res.data!.todayDate
          }
          return prev
        })
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load Payment Due schedule'
      onShowToast('Error', msg, 'error')
    } finally {
      setLoading(false)
    }
  }, [tenantFilter, onShowToast])

  useEffect(() => {
    fetchSchedule()
  }, [fetchSchedule])

  const toggleMerchant = (merchantId: string) => {
    setExpandedMerchants((prev) => ({
      ...prev,
      [merchantId]: !prev[merchantId],
    }))
  }

  const handleMarkPaid = async (
    merchant: PaymentDueMerchantGroup,
    dateLabel: string,
    useNowPayments = false
  ) => {
    if (!merchant.merchantId || merchant.totalDue <= 0) return
    if (useNowPayments && !merchant.payoutDestination) {
      onShowToast(
        'Missing Wallet Address',
        `${merchant.merchantName} has no saved crypto wallet address for NOWPayments.`,
        'error'
      )
      return
    }
    setPayingMerchantId(merchant.merchantId)
    try {
      const res = await adminApi.recordMerchantPayout(merchant.merchantId, {
        amount: merchant.totalDue,
        method: useNowPayments ? 'crypto_usdc' : merchant.preferredMethod,
        destination: merchant.payoutDestination || undefined,
        reference: `Payment Due (${dateLabel})`,
        notes: `Disbursed ${merchant.itemCount} maturing item(s) via Payment Due ledger.`,
        useNowPayments,
      })
      const respMeta = res as { requires2FAVerification?: boolean; batchId?: string; message?: string }
      if (useNowPayments && respMeta.requires2FAVerification && respMeta.batchId) {
        setPending2FABatch({
          merchantId: merchant.merchantId,
          batchId: respMeta.batchId,
          code: '',
        })
        onShowToast(
          '2FA Verification Required',
          `NOWPayments batch ${respMeta.batchId} created. Enter 2FA code to dispatch.`,
          'success'
        )
      } else {
        onShowToast(
          useNowPayments ? 'NOWPayments Dispatched' : 'Payout Recorded',
          `$${merchant.totalDue.toFixed(2)} ${useNowPayments ? 'sent via NOWPayments' : 'marked as paid'} to ${merchant.merchantName}.`,
          'success'
        )
      }
      await fetchSchedule()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to record payout'
      onShowToast('Error', msg, 'error')
    } finally {
      setPayingMerchantId(null)
    }
  }

  const handleVerify2FA = async () => {
    if (!pending2FABatch || !pending2FABatch.code.trim()) return
    setPayingMerchantId(pending2FABatch.merchantId)
    try {
      await adminApi.verifyNowPaymentsPayout(pending2FABatch.batchId, pending2FABatch.code.trim())
      onShowToast(
        'NOWPayments Verified',
        `Batch ${pending2FABatch.batchId} verified and dispatched!`,
        'success'
      )
      setPending2FABatch(null)
      await fetchSchedule()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to verify 2FA code'
      onShowToast('Error', msg, 'error')
    } finally {
      setPayingMerchantId(null)
    }
  }

  const activeDayBucket =
    selectedView === 'overdue'
      ? null
      : data?.days.find((d) => d.date === selectedView) || data?.days[0] || null

  const activeMerchants: PaymentDueMerchantGroup[] =
    selectedView === 'overdue' ? data?.overdue || [] : activeDayBucket?.merchants || []

  const activeTitle =
    selectedView === 'overdue'
      ? 'Overdue / Unpaid Past Due'
      : activeDayBucket
        ? `${activeDayBucket.label} (${activeDayBucket.date})`
        : 'Today'

  const activeTotal =
    selectedView === 'overdue'
      ? data?.summary.overdueTotal ?? 0
      : activeDayBucket?.totalDue ?? 0

  return (
    <div className="space-y-5 w-full max-w-full min-w-0">
      {/* Portfolio Filter & Refresh */}
      <div className="rounded-2xl bg-[#050c26] border border-cyan-500/25 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-cyan-400" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">Portfolio Filter:</span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {resellerOptions.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTenantFilter(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                tenantFilter === t.id
                  ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-black shadow-[0_0_12px_rgba(0,240,255,0.4)]'
                  : 'bg-[#091332] text-slate-400 hover:text-white border border-cyan-500/20'
              }`}
            >
              {t.label}
            </button>
          ))}
          <button
            type="button"
            onClick={fetchSchedule}
            disabled={loading}
            className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-400/50 text-cyan-300 hover:bg-cyan-500/20 cursor-pointer transition-all shrink-0"
            title="Refresh Payment Due Ledger"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Today's Status Banner & Weekly Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div
          className={`lg:col-span-2 rounded-2xl p-5 border ${
            (data?.summary.todayTotal ?? 0) === 0
              ? 'bg-emerald-950/25 border-emerald-500/40'
              : 'bg-amber-950/25 border-amber-500/50'
          }`}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                <CalendarClock className="h-4 w-4 text-cyan-400" />
                <span>Due Today ({data?.todayDate || '...'})</span>
              </div>
              {loading && !data ? (
                <div className="text-slate-400 text-sm flex items-center gap-2 pt-1">
                  <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
                  Calculating today&apos;s maturing settlements &amp; reserves...
                </div>
              ) : (data?.summary.todayTotal ?? 0) === 0 ? (
                <div className="pt-1">
                  <div className="flex items-center gap-2 text-lg font-black text-emerald-300">
                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                    <span>Nothing is due today — you don&apos;t owe anyone today.</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    No 14-day/custom hold payouts or 10% rolling reserves mature today.
                  </p>
                </div>
              ) : (
                <div className="pt-1">
                  <div className="text-2xl sm:text-3xl font-black text-amber-300 font-mono">
                    ${data!.summary.todayTotal.toFixed(2)}
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    Owed today across{' '}
                    <span className="font-bold text-white">{data!.summary.todayMerchantCount}</span> merchant(s) and{' '}
                    <span className="font-bold text-white">{data!.summary.todayItemCount}</span> maturing item(s).
                  </p>
                </div>
              )}
            </div>

            {(data?.summary.overdueTotal ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => setSelectedView('overdue')}
                className={`px-3 py-2 rounded-xl border text-left transition-all cursor-pointer shrink-0 ${
                  selectedView === 'overdue'
                    ? 'bg-red-500/20 border-red-400 text-red-200'
                    : 'bg-red-950/30 border-red-500/40 text-red-300 hover:bg-red-950/50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Overdue Unpaid
                </div>
                <div className="text-base font-black font-mono mt-0.5">
                  ${data!.summary.overdueTotal.toFixed(2)}
                </div>
                <div className="text-[10px] text-red-300/80">
                  {data!.summary.overdueMerchantCount} merchant(s)
                </div>
              </button>
            )}
          </div>
        </div>

        {/* 7-Day Weekly Forecast Total */}
        <div className="rounded-2xl p-5 bg-[#060b20]/90 border border-cyan-500/35 flex flex-col justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
            <DollarSign className="h-4 w-4" />
            <span>7-Day Weekly Forecast</span>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white font-mono my-1">
            ${(data?.summary.weekTotal ?? 0).toFixed(2)}
          </div>
          <div className="text-xs text-slate-400">
            Total payouts &amp; rolling reserves maturing over the next 7 days so you can prepare funds.
          </div>
        </div>
      </div>

      {/* 7-Day Calendar / Forecast Strip */}
      <div className="rounded-2xl bg-[#060b20]/90 border border-cyan-500/30 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <CalendarDays className="h-4 w-4 text-cyan-400" />
            <span>Daily Payout Calendar (Click any day to inspect)</span>
          </div>
          <span className="text-[11px] text-slate-400">UTC Settlement Schedule</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {(data?.days || []).map((day) => {
            const isSelected = selectedView === day.date
            const hasDue = day.totalDue > 0
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedView(day.date)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-cyan-500/20 border-cyan-400 shadow-[0_0_16px_rgba(0,240,255,0.25)]'
                    : hasDue
                      ? 'bg-[#091332] border-amber-500/35 hover:border-cyan-400/60'
                      : 'bg-[#050a20] border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[11px] font-bold ${
                      day.isToday ? 'text-cyan-300' : 'text-slate-300'
                    }`}
                  >
                    {day.label}
                  </span>
                  {day.isToday && (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[9px] font-bold">
                      TODAY
                    </span>
                  )}
                </div>
                <div className="text-[10px] font-mono text-slate-500 mt-0.5">{day.date}</div>
                <div
                  className={`text-base font-black font-mono mt-2 ${
                    hasDue ? 'text-amber-300' : 'text-slate-500'
                  }`}
                >
                  ${day.totalDue.toFixed(2)}
                </div>
                <div className="text-[10px] text-slate-400 mt-0.5">
                  {hasDue
                    ? `${day.merchantCount} merch · ${day.itemCount} item${day.itemCount === 1 ? '' : 's'}`
                    : 'No payout due'}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Selected Day Merchant Breakdown */}
      <div className="rounded-3xl bg-[#060b20]/90 border-[1.5px] border-cyan-400/70 shadow-[0_0_25px_rgba(0,240,255,0.2)] overflow-hidden">
        <div className="px-5 py-4 bg-[#050c26] border-b border-cyan-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-white">{activeTitle}</h3>
            <p className="text-xs text-slate-400">
              Click a merchant row to view exact hold settlement &amp; rolling reserve breakdown.
            </p>
          </div>
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
              Selected Total Due
            </div>
            <div className="text-lg font-black font-mono text-emerald-400">
              ${activeTotal.toFixed(2)}
            </div>
          </div>
        </div>

        {loading && !data ? (
          <div className="p-10 text-center text-slate-400">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-cyan-400 mb-2" />
            Loading breakdown...
          </div>
        ) : activeMerchants.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 className="h-9 w-9 text-emerald-400 mx-auto" />
            <div className="text-sm font-bold text-white">Nothing due for {activeTitle}</div>
            <div className="text-xs text-slate-400">
              Zero settlements or rolling reserve releases are owed on this date.
            </div>
          </div>
        ) : (
          <div className="divide-y divide-cyan-500/15">
            {activeMerchants.map((m) => {
              const isExpanded = !!expandedMerchants[m.merchantId]
              const isPaying = payingMerchantId === m.merchantId
              return (
                <div key={m.merchantId} className="bg-[#060b20]">
                  <div className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-900/40 transition-colors">
                    <button
                      type="button"
                      onClick={() => toggleMerchant(m.merchantId)}
                      className="flex items-center gap-3 text-left cursor-pointer flex-1 min-w-0"
                    >
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-cyan-400 shrink-0" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-white text-sm truncate">{m.merchantName}</span>
                          <span className="font-mono px-2 py-0.5 rounded bg-purple-500/10 border border-fuchsia-400/40 text-fuchsia-300 text-[10px] font-semibold">
                            {m.merchantRefId}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-semibold flex items-center gap-1">
                            <Wallet className="h-3 w-3 text-cyan-400" />
                            {m.preferredMethod === 'bank_swift' ? 'Bank SWIFT' : 'Crypto USDC'}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-1 flex flex-wrap gap-3">
                          <span>{m.itemCount} item(s)</span>
                          {m.holdDue > 0 && (
                            <span className="text-cyan-300">Hold Payout: ${m.holdDue.toFixed(2)}</span>
                          )}
                          {m.reserveDue > 0 && (
                            <span className="text-fuchsia-300">
                              Rolling Reserve Release: ${m.reserveDue.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="text-[10px] text-slate-400 uppercase font-bold">Total Owed</div>
                        <div className="text-base font-black font-mono text-emerald-400">
                          ${m.totalDue.toFixed(2)}
                        </div>
                      </div>
                      {(selectedView === data?.todayDate || selectedView === 'overdue') && (
                        <div className="flex items-center gap-2 flex-wrap">
                          {m.preferredMethod === 'crypto_usdc' && m.payoutDestination && (
                            <button
                              type="button"
                              onClick={() => handleMarkPaid(m, activeTitle, true)}
                              disabled={isPaying}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/15 border border-cyan-400/60 text-cyan-300 hover:bg-cyan-500/25 text-xs font-bold cursor-pointer transition-all disabled:opacity-50"
                              title={`Send $${m.totalDue.toFixed(2)} directly via NOWPayments`}
                            >
                              {isPaying ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Wallet className="h-3.5 w-3.5" />
                              )}
                              <span>NOWPayments</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleMarkPaid(m, activeTitle, false)}
                            disabled={isPaying}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/60 text-emerald-300 hover:bg-emerald-500/25 text-xs font-bold cursor-pointer transition-all disabled:opacity-50"
                          >
                            {isPaying ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            <span>{isPaying ? 'Saving...' : 'Mark Paid'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {pending2FABatch?.merchantId === m.merchantId && (
                    <div className="mx-5 mb-3 p-3 rounded-xl bg-cyan-950/30 border border-cyan-400/50 flex flex-col sm:flex-row sm:items-center gap-2">
                      <span className="text-xs text-cyan-200 font-semibold">
                        NOWPayments 2FA Code (Batch {pending2FABatch.batchId}):
                      </span>
                      <input
                        type="text"
                        value={pending2FABatch.code}
                        onChange={(e) =>
                          setPending2FABatch((prev) => (prev ? { ...prev, code: e.target.value } : null))
                        }
                        placeholder="Enter 2FA code"
                        className="px-3 py-1.5 rounded-lg bg-[#060c24] border border-cyan-500/40 text-xs text-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleVerify2FA}
                        disabled={isPaying || !pending2FABatch.code.trim()}
                        className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Verify &amp; Dispatch
                      </button>
                    </div>
                  )}

                  {isExpanded && (
                    <div className="px-5 pb-4 pt-1 bg-[#04091b] overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                        <thead>
                          <tr className="border-b border-cyan-500/20 text-[10px] uppercase tracking-wider text-slate-400">
                            <th className="py-2 pr-3">Transaction ID</th>
                            <th className="py-2 pr-3">Order / Customer</th>
                            <th className="py-2 pr-3">Release Type</th>
                            <th className="py-2 pr-3 text-right">Gross</th>
                            <th className="py-2 pr-3 text-right">Fees</th>
                            <th className="py-2 pr-3 text-right">Reserve</th>
                            <th className="py-2 text-right text-emerald-400">Amount Due</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {m.items.map((item, idx) => (
                            <tr key={`${item.transactionId}-${item.kind}-${idx}`}>
                              <td className="py-2 pr-3 font-mono text-cyan-300">{item.transactionId}</td>
                              <td className="py-2 pr-3 text-slate-300">
                                {item.orderId || item.customerEmail || 'Direct Payment'}
                              </td>
                              <td className="py-2 pr-3">
                                {item.kind === 'hold_release' ? (
                                  <span className="px-2 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-[10px] font-bold">
                                    {item.holdDays ?? 14}d Hold Release
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-fuchsia-500/15 border border-fuchsia-500/35 text-fuchsia-300 text-[10px] font-bold">
                                    {item.reserveRate ?? 10}% Reserve Release
                                  </span>
                                )}
                              </td>
                              <td className="py-2 pr-3 text-right font-mono text-slate-300">
                                ${item.grossAmount.toFixed(2)}
                              </td>
                              <td className="py-2 pr-3 text-right font-mono text-amber-300">
                                -${item.feeAmount.toFixed(2)}
                              </td>
                              <td className="py-2 pr-3 text-right font-mono text-fuchsia-300">
                                ${item.reserveAmount.toFixed(2)}
                              </td>
                              <td className="py-2 text-right font-mono font-black text-emerald-400">
                                ${item.remainingDueAmount.toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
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
}
