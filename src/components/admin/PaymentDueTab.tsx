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
  Download,
  Maximize2,
} from 'lucide-react'
import {
  adminApi,
  type ClientsDueLedgerResponse,
  type ClientsDueMerchantItem,
  type PaymentDueLedgerResponse,
  type PaymentDueMerchantGroup,
} from '@/lib/adminApi'
import {
  downloadMerchantPayoutStatementPdf,
  resolveItemBridgeInfo,
  summarizeDueByBridge,
} from '@/lib/payoutStatementPdf'
import MerchantPayoutStatementModal from './MerchantPayoutStatementModal'

interface PaymentDueTabProps {
  onShowToast: (title: string, desc: string, type?: 'success' | 'error') => void
}

export default function PaymentDueTab({ onShowToast }: PaymentDueTabProps) {
  const [ledgerMode, setLedgerMode] = useState<'platform' | 'clients'>('platform')
  const [data, setData] = useState<PaymentDueLedgerResponse | null>(null)
  const [clientsData, setClientsData] = useState<ClientsDueLedgerResponse | null>(null)
  const [clientsFilter, setClientsFilter] = useState<'all' | 'due_now' | 'suspended' | 'upcoming' | 'waived'>('all')
  const [clientActionId, setClientActionId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [tenantFilter, setTenantFilter] = useState<string>('all')
  const [resellerOptions, setResellerOptions] = useState<{ id: string; label: string }[]>([
    { id: 'all', label: 'All Portfolios (Direct + Partners)' },
    { id: 'admin_root', label: 'Direct PGX (admin_root)' },
    { id: 'ARXO', label: 'Arxopay Partner (ARXO)' },
  ])
  const [selectedView, setSelectedView] = useState<string>('today') // 'overdue' | YYYY-MM-DD
  const [forecastDays, setForecastDays] = useState<7 | 30>(7)
  const [expandedMerchants, setExpandedMerchants] = useState<Record<string, boolean>>({})
  const [payingMerchantId, setPayingMerchantId] = useState<string | null>(null)
  const [statementTarget, setStatementTarget] = useState<{
    merchant?: PaymentDueMerchantGroup
    lookupMerchantId?: string
    lookupMerchantName?: string
    lookupMerchantRefId?: string
    scopeTitle: string
    scopeTag: 'overdue' | 'today' | 'scheduled'
  } | null>(null)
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
      const [platformRes, clientsRes] = await Promise.all([
        adminApi.getPaymentDueLedger({
          resellerId: tenantFilter,
          days: forecastDays,
        }),
        adminApi.getClientsDueLedger({
          resellerId: tenantFilter,
        }),
      ])
      if (platformRes.data) {
        setData(platformRes.data)
        setSelectedView((prev) => {
          if (
            prev === 'today' ||
            (prev !== 'overdue' && !platformRes.data!.days.some((d) => d.date === prev))
          ) {
            return platformRes.data!.todayDate
          }
          return prev
        })
      }
      if (clientsRes.data) {
        setClientsData(clientsRes.data)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load Payment Due schedule'
      onShowToast('Error', msg, 'error')
    } finally {
      setLoading(false)
    }
  }, [tenantFilter, forecastDays, onShowToast])

  const handleToggleWaive = async (item: ClientsDueMerchantItem) => {
    setClientActionId(item.merchantId)
    try {
      const nextWaived = !item.waived
      await adminApi.waiveMerchantMonthlyFee(item.merchantId, { waived: nextWaived })
      onShowToast(
        nextWaived ? 'Monthly Fee Waived' : 'Monthly Billing Resumed',
        nextWaived
          ? `Monthly maintenance fee waived for ${item.merchantName}.`
          : `Monthly maintenance billing resumed for ${item.merchantName}.`,
        'success'
      )
      await fetchSchedule()
    } catch (err: unknown) {
      onShowToast('Error', err instanceof Error ? err.message : 'Failed to update waiver', 'error')
    } finally {
      setClientActionId(null)
    }
  }

  const handleMarkMonthlyPaid = async (item: ClientsDueMerchantItem) => {
    setClientActionId(item.merchantId)
    try {
      await adminApi.markMerchantMonthlyPaid(item.merchantId)
      onShowToast(
        'Monthly Fee Marked Paid',
        `$${item.monthlyFee.toFixed(2)} recorded for ${item.merchantName}. Next cycle +30 days.`,
        'success'
      )
      await fetchSchedule()
    } catch (err: unknown) {
      onShowToast('Error', err instanceof Error ? err.message : 'Failed to mark monthly paid', 'error')
    } finally {
      setClientActionId(null)
    }
  }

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

  const filteredClients = (clientsData?.items || []).filter((item) =>
    clientsFilter === 'all' ? true : item.bucket === clientsFilter
  )

  return (
    <div className="space-y-5 w-full max-w-full min-w-0">
      {/* Platform Due (Default) vs Clients Due Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-2xl bg-[#050c26] border border-cyan-500/30">
          <button
            type="button"
            onClick={() => setLedgerMode('platform')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              ledgerMode === 'platform'
                ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-black shadow-[0_0_12px_rgba(0,240,255,0.35)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Platform Due (We Owe Merchants)
          </button>
          <button
            type="button"
            onClick={() => setLedgerMode('clients')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 ${
              ledgerMode === 'clients'
                ? 'bg-gradient-to-r from-purple-500 to-cyan-500 text-white font-black shadow-[0_0_12px_rgba(168,85,247,0.35)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <span>Clients Due (Monthly Fees Owed Us)</span>
            {((clientsData?.summary.dueNowCount ?? 0) + (clientsData?.summary.suspendedCount ?? 0)) > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black">
                {(clientsData?.summary.dueNowCount ?? 0) + (clientsData?.summary.suspendedCount ?? 0)}
              </span>
            )}
          </button>
        </div>
      </div>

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

      {ledgerMode === 'clients' ? (
        <div className="space-y-4">
          {/* Clients Due Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setClientsFilter('due_now')}
              className={`p-4 rounded-2xl border text-left cursor-pointer transition-all ${
                clientsFilter === 'due_now'
                  ? 'bg-amber-950/35 border-amber-400'
                  : 'bg-[#060b20] border-amber-500/35 hover:border-amber-400/60'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                Due Now (48h Grace)
              </div>
              <div className="text-2xl font-black font-mono text-white mt-1">
                ${(clientsData?.summary.dueNowTotal ?? 0).toFixed(2)}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {clientsData?.summary.dueNowCount ?? 0} client(s)
              </div>
            </button>

            <button
              type="button"
              onClick={() => setClientsFilter('suspended')}
              className={`p-4 rounded-2xl border text-left cursor-pointer transition-all ${
                clientsFilter === 'suspended'
                  ? 'bg-red-950/35 border-red-400'
                  : 'bg-[#060b20] border-red-500/35 hover:border-red-400/60'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-red-300">
                Paused / Suspended (Past 48h)
              </div>
              <div className="text-2xl font-black font-mono text-white mt-1">
                ${(clientsData?.summary.suspendedTotal ?? 0).toFixed(2)}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {clientsData?.summary.suspendedCount ?? 0} gateway(s) paused
              </div>
            </button>

            <button
              type="button"
              onClick={() => setClientsFilter('upcoming')}
              className={`p-4 rounded-2xl border text-left cursor-pointer transition-all ${
                clientsFilter === 'upcoming'
                  ? 'bg-cyan-950/35 border-cyan-400'
                  : 'bg-[#060b20] border-cyan-500/35 hover:border-cyan-400/60'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                Upcoming (30d From Live)
              </div>
              <div className="text-2xl font-black font-mono text-white mt-1">
                ${(clientsData?.summary.upcomingTotal ?? 0).toFixed(2)}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">
                {clientsData?.summary.upcomingCount ?? 0} active client(s)
              </div>
            </button>

            <button
              type="button"
              onClick={() => setClientsFilter(clientsFilter === 'waived' ? 'all' : 'waived')}
              className={`p-4 rounded-2xl border text-left cursor-pointer transition-all ${
                clientsFilter === 'waived'
                  ? 'bg-emerald-950/35 border-emerald-400'
                  : 'bg-[#060b20] border-emerald-500/35 hover:border-emerald-400/60'
              }`}
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Waived Monthly Fee
              </div>
              <div className="text-2xl font-black font-mono text-white mt-1">
                {clientsData?.summary.waivedCount ?? 0}
              </div>
              <div className="text-xs text-slate-400 mt-0.5">Click to filter / reset</div>
            </button>
          </div>

          <div className="rounded-3xl bg-[#060b20]/90 border-[1.5px] border-cyan-400/70 overflow-hidden">
            <div className="px-5 py-4 bg-[#050c26] border-b border-cyan-500/20 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white">
                  Clients Due — Monthly Maintenance Schedule
                </h3>
                <p className="text-xs text-slate-400">
                  Monthly billing starts 30 days after going Live. Unpaid accounts enter 48h grace before gateway auto-pause.
                </p>
              </div>
              {clientsFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setClientsFilter('all')}
                  className="px-3 py-1 rounded-lg bg-slate-800 text-xs font-bold text-cyan-300 cursor-pointer"
                >
                  Show All ({clientsData?.items.length ?? 0})
                </button>
              )}
            </div>

            {filteredClients.length === 0 ? (
              <div className="p-10 text-center text-slate-400 text-sm">
                No merchants match this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse min-w-[780px]">
                  <thead>
                    <tr className="border-b border-cyan-500/20 bg-[#09153d]/50 text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                      <th className="px-4 py-3">Merchant</th>
                      <th className="px-4 py-3">Live Since</th>
                      <th className="px-4 py-3">Next Due Date</th>
                      <th className="px-4 py-3 text-right">Monthly Fee</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cyan-500/15">
                    {filteredClients.map((item) => {
                      const busy = clientActionId === item.merchantId
                      return (
                        <tr key={item.merchantId} className="hover:bg-slate-800/30">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() =>
                                setStatementTarget({
                                  lookupMerchantId: item.merchantId,
                                  lookupMerchantName: item.merchantName,
                                  lookupMerchantRefId: item.merchantRefId,
                                  scopeTitle: 'Overdue & Upcoming Payout Statement',
                                  scopeTag: 'overdue',
                                })
                              }
                              className="text-left group cursor-pointer"
                              title="Open full-screen Payout Statement & PDF"
                            >
                              <div className="font-bold text-white group-hover:text-cyan-300 transition-colors flex items-center gap-1.5">
                                <span>{item.merchantName}</span>
                                <Maximize2 className="h-3 w-3 text-cyan-400 opacity-60 group-hover:opacity-100" />
                              </div>
                              <div className="text-[10px] font-mono text-fuchsia-300">
                                {item.merchantRefId}
                              </div>
                            </button>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-300">
                            {new Date(item.liveSince).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3 font-mono text-cyan-300">
                            <div>{new Date(item.nextDueDate).toLocaleDateString()}</div>
                            {!item.waived && item.bucket === 'upcoming' && (
                              <div className="text-[10px] text-slate-400">
                                in {item.daysUntilDue} day(s)
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-black text-white">
                            ${item.monthlyFee.toFixed(2)}
                          </td>
                          <td className="px-4 py-3">
                            {item.bucket === 'waived' ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 text-[10px] font-bold">
                                Waived
                              </span>
                            ) : item.bucket === 'suspended' ? (
                              <span className="px-2 py-0.5 rounded-full bg-red-500/15 border border-red-400/50 text-red-300 text-[10px] font-bold">
                                Gateway Paused (Overdue)
                              </span>
                            ) : item.bucket === 'due_now' ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-300 text-[10px] font-bold">
                                Due Now · {item.hoursRemainingGrace}h Grace Left
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-[10px] font-bold">
                                Upcoming
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleToggleWaive(item)}
                                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${
                                  item.waived
                                    ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                                    : 'bg-purple-500/15 border-purple-400/50 text-purple-200 hover:bg-purple-500/25'
                                }`}
                              >
                                {item.waived ? 'Resume Billing' : 'Waive Fee'}
                              </button>
                              {!item.waived && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleMarkMonthlyPaid(item)}
                                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer disabled:opacity-50"
                                >
                                  Mark Paid
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
      <>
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

        {/* 7-Day Weekly / 30-Day Monthly Forecast Total */}
        <div className="rounded-2xl p-5 bg-[#060b20]/90 border border-cyan-500/35 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
            <div className="flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              <span>{forecastDays === 30 ? '30-Day Monthly Forecast' : '7-Day Weekly Forecast'}</span>
            </div>
            <button
              type="button"
              onClick={() => setForecastDays((d) => (d === 7 ? 30 : 7))}
              className="px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-400/50 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
            >
              {forecastDays === 7 ? 'Monthly View' : 'Week View'}
            </button>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white font-mono my-1">
            ${(data?.summary.weekTotal ?? 0).toFixed(2)}
          </div>
          <div className="text-xs text-slate-400">
            Total payouts &amp; rolling reserves maturing over the next {forecastDays} days so you can prepare funds.
          </div>
        </div>
      </div>

      {/* Weekly / Monthly Calendar / Forecast Strip */}
      <div className="rounded-2xl bg-[#060b20]/90 border border-cyan-500/30 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            <CalendarDays className="h-4 w-4 text-cyan-400" />
            <span>Daily Payout Calendar (Click any day to inspect)</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center p-0.5 rounded-xl bg-[#050a20] border border-cyan-500/30 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setForecastDays(7)}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  forecastDays === 7
                    ? 'bg-cyan-500 text-slate-950 font-black'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Week View (7d)
              </button>
              <button
                type="button"
                onClick={() => setForecastDays(30)}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${
                  forecastDays === 30
                    ? 'bg-cyan-500 text-slate-950 font-black'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Monthly View (30d)
              </button>
            </div>
            <span className="text-[11px] text-slate-400">UTC Settlement Schedule</span>
          </div>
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
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation()
                              setStatementTarget({
                                merchant: m,
                                scopeTitle: activeTitle,
                                scopeTag:
                                  selectedView === 'overdue'
                                    ? 'overdue'
                                    : selectedView === data?.todayDate
                                      ? 'today'
                                      : 'scheduled',
                              })
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                e.stopPropagation()
                                setStatementTarget({
                                  merchant: m,
                                  scopeTitle: activeTitle,
                                  scopeTag:
                                    selectedView === 'overdue'
                                      ? 'overdue'
                                      : selectedView === data?.todayDate
                                        ? 'today'
                                        : 'scheduled',
                                })
                              }
                            }}
                            className="font-bold text-white hover:text-cyan-300 underline decoration-cyan-500/40 underline-offset-4 text-sm truncate cursor-pointer"
                            title="Open isolated full-screen view for clean screenshot & PDF"
                          >
                            {m.merchantName}
                          </span>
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

                    <div className="flex items-center gap-2 sm:gap-3 flex-wrap shrink-0">
                      <div className="text-right">
                        <div className="text-[10px] text-slate-400 uppercase font-bold">Total Owed</div>
                        <div className="text-base font-black font-mono text-emerald-400">
                          ${m.totalDue.toFixed(2)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() =>
                            setStatementTarget({
                              merchant: m,
                              scopeTitle: activeTitle,
                              scopeTag:
                                selectedView === 'overdue'
                                  ? 'overdue'
                                  : selectedView === data?.todayDate
                                    ? 'today'
                                    : 'scheduled',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-indigo-500/15 border border-indigo-400/50 text-indigo-200 hover:bg-indigo-500/25 text-xs font-bold cursor-pointer transition-all"
                          title="Open isolated full-screen breakdown for screenshot"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>Full View</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const filename = await downloadMerchantPayoutStatementPdf({
                              merchant: m,
                              scopeTitle: activeTitle,
                              scopeTag:
                                selectedView === 'overdue'
                                  ? 'overdue'
                                  : selectedView === data?.todayDate
                                    ? 'today'
                                    : 'scheduled',
                            })
                            onShowToast('Statement Downloaded', `Saved ${filename}`, 'success')
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/90 border border-slate-600 text-slate-200 hover:bg-slate-700 text-xs font-bold cursor-pointer transition-all"
                          title="Download PDF Invoice / Statement for this merchant"
                        >
                          <Download className="h-3.5 w-3.5 text-cyan-400" />
                          <span className="hidden sm:inline">PDF</span>
                        </button>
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
                    <div className="px-5 pb-4 pt-2 bg-[#04091b] space-y-3 overflow-x-auto">
                      {(() => {
                        const bridgeSummary = summarizeDueByBridge(m.items)
                        if (bridgeSummary.length === 0) return null
                        return (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                              By Gateway:
                            </span>
                            {bridgeSummary.map((b) => {
                              const isLegacy = b.bridgeCode === 'legacy_stripe' || b.bridgeCode === 'legacy_ecom_1'
                              return (
                                <span
                                  key={b.bridgeCode}
                                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold flex items-center gap-1.5 ${
                                    isLegacy
                                      ? 'bg-amber-500/10 border-amber-400/40 text-amber-200'
                                      : 'bg-slate-800/80 border-slate-700 text-slate-200'
                                  }`}
                                >
                                  <span>{b.bridgeLabel}:</span>
                                  <span className="font-mono text-white">${b.dueTotal.toFixed(2)}</span>
                                  <span className="opacity-70">({b.itemCount})</span>
                                </span>
                              )
                            })}
                          </div>
                        )
                      })()}
                      <table className="w-full text-left text-xs border-collapse min-w-[780px]">
                        <thead>
                          <tr className="border-b border-cyan-500/20 text-[10px] uppercase tracking-wider text-slate-400">
                            <th className="py-2 pr-3">Transaction ID</th>
                            <th className="py-2 pr-3">Order / Customer</th>
                            <th className="py-2 pr-3">Gateway / Bridge</th>
                            <th className="py-2 pr-3">Release Type</th>
                            <th className="py-2 pr-3 text-right">Gross</th>
                            <th className="py-2 pr-3 text-right">Fees</th>
                            <th className="py-2 pr-3 text-right">Reserve</th>
                            <th className="py-2 text-right text-emerald-400">Amount Due</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {m.items.map((item, idx) => {
                            const bridgeInfo = resolveItemBridgeInfo(item)
                            const isLegacy = bridgeInfo.code === 'legacy_stripe' || bridgeInfo.code === 'legacy_ecom_1'
                            return (
                            <tr key={`${item.transactionId}-${item.kind}-${idx}`}>
                              <td className="py-2 pr-3 font-mono text-cyan-300">{item.transactionId}</td>
                              <td className="py-2 pr-3 text-slate-300">
                                {item.orderId || item.customerEmail || 'Direct Payment'}
                              </td>
                              <td className="py-2 pr-3">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                                    isLegacy
                                      ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                                      : 'bg-slate-800 border-slate-600 text-slate-200'
                                  }`}
                                >
                                  {bridgeInfo.label}
                                </span>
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
                            )
                          })}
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
      </>
      )}
      {/* Full-Screen Isolated Merchant Payout Statement Modal */}
      <MerchantPayoutStatementModal
        isOpen={Boolean(statementTarget)}
        onClose={() => setStatementTarget(null)}
        initialGroup={statementTarget?.merchant || null}
        initialScopeTitle={statementTarget?.scopeTitle}
        initialScopeTag={statementTarget?.scopeTag}
        ledgerData={statementTarget?.merchant ? data : null}
        lookupMerchantId={statementTarget?.lookupMerchantId}
        lookupMerchantName={statementTarget?.lookupMerchantName}
        lookupMerchantRefId={statementTarget?.lookupMerchantRefId}
      />
    </div>
  )
}
