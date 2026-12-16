import { useState, useEffect, useCallback, useRef } from 'react'
import {
  Receipt,
  Search,
  RefreshCw,
  Copy,
  Check,
  CheckCircle2,
  Clock,
  XCircle,
  DollarSign,
  TrendingUp,
  Coins,
  Loader2,
  Building2,
  ChevronDown,
  ChevronUp,
  Wallet,
} from 'lucide-react'
import {
  adminApi,
  type OnePayManualPayoutQueueItem,
  type PaginationMeta,
  type TransactionItem,
} from '@/lib/adminApi'
import PaginationBar, { type PageSizeOption } from './PaginationBar'
import { classifyFailedTransaction } from '@/lib/transactionStatus'

interface TransactionsTabProps {
  onShowToast: (title: string, desc: string, type?: 'success' | 'error') => void
  isSuperAdmin?: boolean
}

export default function TransactionsTab({ onShowToast, isSuperAdmin = false }: TransactionsTabProps) {
  const onShowToastRef = useRef(onShowToast)
  onShowToastRef.current = onShowToast
  const [transactions, setTransactions] = useState<TransactionItem[]>([])
  const [loading, setLoading] = useState(false)
  const [statusFilter, setStatusFilter] = useState<'all' | 'succeeded' | 'pending' | 'failed'>('all')
  const [hideIncomplete, setHideIncomplete] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [tenantFilter, setTenantFilter] = useState<string>('all')
  const [merchantFilter, setMerchantFilter] = useState<string>('all')
  const [merchantOptions, setMerchantOptions] = useState<{ refId: string; label: string }[]>([])
  const [resellerOptions, setResellerOptions] = useState<{ id: string; label: string }[]>([
    { id: 'all', label: 'All Portfolios (Direct + Partners)' },
    { id: 'admin_root', label: 'Direct PGX (admin_root)' },
    { id: 'ARXO', label: 'Arxopay Partner (ARXO)' },
  ])
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [onePayQueue, setOnePayQueue] = useState<OnePayManualPayoutQueueItem[]>([])
  const [loadingQueue, setLoadingQueue] = useState(false)
  const [showOnePayQueue, setShowOnePayQueue] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<PageSizeOption>(25)
  const [pagination, setPagination] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 25,
    totalPages: 1,
  })

  useEffect(() => {
    if (!isSuperAdmin) return
    adminApi.getSuperAdminResellersList().then((res) => {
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
    }).catch(() => {})
  }, [isSuperAdmin])

  useEffect(() => {
    setMerchantFilter('all')
    let active = true
    adminApi
      .getApplications({
        resellerId: isSuperAdmin ? tenantFilter : undefined,
        limit: 'all',
      })
      .then((res) => {
        if (!active || !res.data || !Array.isArray(res.data)) return
        const byRef = new Map<string, string>()
        for (const app of res.data) {
          const ref = String(app.refId || '').trim().toUpperCase()
          if (!ref) continue
          const name = (app.legalName || app.fullName || ref).trim()
          if (!byRef.has(ref)) {
            byRef.set(ref, `${name} (${ref})`)
          }
        }
        const sorted = Array.from(byRef.entries())
          .map(([refId, label]) => ({ refId, label }))
          .sort((a, b) => a.label.localeCompare(b.label))
        setMerchantOptions(sorted)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isSuperAdmin, tenantFilter])

  useEffect(() => {
    setPage(1)
  }, [statusFilter, searchQuery, tenantFilter, merchantFilter, pageSize, hideIncomplete])

  const fetchTransactions = useCallback(async () => {
    setLoading(true)
    try {
      const res = await adminApi.getTransactions({
        status: statusFilter,
        search: searchQuery,
        refId: merchantFilter !== 'all' ? merchantFilter : undefined,
        resellerId: tenantFilter,
        page: pageSize === 'all' ? 1 : page,
        limit: pageSize,
        hideIncomplete,
      })
      if (res.data) {
        setTransactions(res.data)
        if (res.pagination) {
          setPagination(res.pagination)
        } else {
          setPagination({
            total: res.data.length,
            page: 1,
            limit: res.data.length,
            totalPages: 1,
          })
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch transactions'
      onShowToastRef.current('Error', msg, 'error')
    } finally {
      setLoading(false)
    }
  }, [statusFilter, searchQuery, tenantFilter, merchantFilter, page, pageSize, hideIncomplete])

  const fetchOnePayQueue = useCallback(async () => {
    if (!isSuperAdmin) return
    setLoadingQueue(true)
    try {
      const res = await adminApi.getOnePayManualPayoutQueue()
      if (res.data && Array.isArray(res.data)) {
        setOnePayQueue(res.data)
      }
    } catch {
      // Non-fatal; ledger remains functional
    } finally {
      setLoadingQueue(false)
    }
  }, [isSuperAdmin])

  useEffect(() => {
    fetchTransactions()
  }, [fetchTransactions])

  useEffect(() => {
    if (!isSuperAdmin) return
    let active = true
    adminApi
      .getOnePayManualPayoutQueue()
      .then((res) => {
        if (active && res.data && Array.isArray(res.data)) {
          setOnePayQueue(res.data)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isSuperAdmin])

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
    onShowToast('Copied', 'ID copied to clipboard.', 'success')
  }

  // Summary Metrics
  const totalGross = transactions.reduce((acc, t) => acc + (t.status === 'succeeded' ? t.grossAmount : 0), 0)
  const totalPlatformFees = transactions.reduce((acc, t) => acc + (t.status === 'succeeded' ? t.platformFeeAmount : 0), 0)
  const totalResellerProfit = transactions.reduce((acc, t) => acc + (t.status === 'succeeded' ? t.resellerProfitAmount : 0), 0)
  const totalMerchantNet = transactions.reduce((acc, t) => acc + (t.status === 'succeeded' ? t.merchantNetAmount : 0), 0)
  const succeededCount = transactions.filter((t) => t.status === 'succeeded').length

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in w-full max-w-full min-w-0">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 w-full min-w-0">
        {/* Gross Volume */}
        <div className="p-3 sm:p-5 rounded-2xl bg-[#060b20]/90 border border-cyan-400/50 shadow-[0_0_15px_rgba(0,240,255,0.25)] flex items-center justify-between gap-2 min-w-0 overflow-hidden">
          <div className="min-w-0 flex-1">
            <div className="text-[9px] sm:text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">
              {isSuperAdmin ? 'Global Gross Volume' : 'Gateway Volume'}
            </div>
            <div className="text-base sm:text-xl lg:text-2xl font-black text-white mt-0.5 sm:mt-1 truncate">
              ${totalGross.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[10px] text-slate-400 mt-0.5 truncate">{transactions.length} records</div>
          </div>
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-cyan-500/10 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
            <DollarSign className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
        </div>

        {/* Card 2: Conditional between Super Admin 9% Fee vs Succeeded Txn Count */}
        {isSuperAdmin ? (
          <div className="p-3 sm:p-5 rounded-2xl bg-gradient-to-b from-amber-950/40 to-[#060b20]/90 border border-amber-400/70 shadow-[0_0_18px_rgba(251,191,36,0.25)] flex items-center justify-between gap-2 min-w-0 overflow-hidden">
            <div className="min-w-0 flex-1">
              <div className="text-[9px] sm:text-[10px] font-semibold text-amber-300 uppercase tracking-wider truncate">Super Admin 9% Cut</div>
              <div className="text-base sm:text-xl lg:text-2xl font-black text-amber-300 mt-0.5 sm:mt-1 truncate">
                ${totalPlatformFees.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] text-amber-300/80 mt-0.5 truncate">Hardwired Platform Fee</div>
            </div>
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-amber-500/10 border border-amber-400/60 flex items-center justify-center text-amber-300 shrink-0">
              <TrendingUp className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </div>
        ) : (
          <div className="p-3 sm:p-5 rounded-2xl bg-[#060b20]/90 border border-emerald-500/40 shadow-[0_0_15px_rgba(16,185,129,0.2)] flex items-center justify-between gap-2 min-w-0 overflow-hidden">
            <div className="min-w-0 flex-1">
              <div className="text-[9px] sm:text-[10px] font-semibold text-emerald-300 uppercase tracking-wider truncate">Succeeded Sales</div>
              <div className="text-base sm:text-xl lg:text-2xl font-black text-emerald-300 mt-0.5 sm:mt-1 truncate">
                {succeededCount}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5 truncate">Completed Payments</div>
            </div>
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-emerald-500/10 border border-emerald-400/50 flex items-center justify-center text-emerald-300 shrink-0">
              <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </div>
        )}

        {/* Reseller Profit Margin */}
        <div className="p-3 sm:p-5 rounded-2xl bg-[#060b20]/90 border border-fuchsia-400/60 shadow-[0_0_18px_rgba(217,70,239,0.25)] flex items-center justify-between gap-2 min-w-0 overflow-hidden">
          <div className="min-w-0 flex-1">
            <div className="text-[9px] sm:text-[10px] font-semibold text-fuchsia-300 uppercase tracking-wider truncate">
              {isSuperAdmin ? 'Resellers Total Margin' : 'Your Profit Margin'}
            </div>
            <div className="text-base sm:text-xl lg:text-2xl font-black text-fuchsia-300 mt-0.5 sm:mt-1 truncate">
              ${totalResellerProfit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[10px] text-fuchsia-400/80 mt-0.5 truncate">Spread Income</div>
          </div>
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-purple-500/10 border border-fuchsia-400/60 flex items-center justify-center text-fuchsia-300 shrink-0">
            <Coins className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
        </div>

        {/* Merchant Net Payout */}
        <div className="p-3 sm:p-5 rounded-2xl bg-[#060b20]/90 border border-emerald-400/70 shadow-[0_0_18px_rgba(16,185,129,0.25)] flex items-center justify-between gap-2 min-w-0 overflow-hidden">
          <div className="min-w-0 flex-1">
            <div className="text-[9px] sm:text-[10px] font-semibold text-emerald-300 uppercase tracking-wider truncate">Merchant Net Pool</div>
            <div className="text-base sm:text-xl lg:text-2xl font-black text-emerald-300 mt-0.5 sm:mt-1 truncate">
              ${totalMerchantNet.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[10px] text-emerald-400/80 mt-0.5 truncate">Net Owed to Merchants</div>
          </div>
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-emerald-500/10 border border-emerald-400/60 flex items-center justify-center text-emerald-300 shrink-0">
            <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
        </div>
      </div>

      {/* 1pay.cx Manual Payout Queue (Super Admin Only) */}
      {isSuperAdmin && (
        <div className="rounded-3xl bg-[#060b20]/90 border border-emerald-500/45 shadow-[0_0_24px_rgba(16,185,129,0.2)] overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 bg-emerald-950/25 border-b border-emerald-500/20 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowOnePayQueue((v) => !v)}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <Wallet className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="text-sm font-bold text-white">1pay.cx Manual Payout Queue</span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300">
                {onePayQueue.filter((q) => q.onePayRemainingToPayUSD > 0).length} owed · $
                {onePayQueue
                  .reduce((sum, q) => sum + (q.onePayRemainingToPayUSD || 0), 0)
                  .toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              {showOnePayQueue ? (
                <ChevronUp className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => void fetchOnePayQueue()}
              disabled={loadingQueue}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loadingQueue ? 'animate-spin' : ''}`} />
              <span>Sync 1pay Queue</span>
            </button>
          </div>

          {showOnePayQueue && (
            <div className="p-4">
              {loadingQueue && onePayQueue.length === 0 ? (
                <div className="text-xs text-slate-400 py-4 text-center flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                  <span>Calculating per-merchant 1pay.cx settlement balances...</span>
                </div>
              ) : onePayQueue.length === 0 ? (
                <div className="text-xs text-slate-400 py-2">
                  No 1pay.cx settled transactions queued yet. When orders settle through Bridge #3 or Bridge #6 (1pay rail), each merchant&apos;s manual payout balance appears here.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[760px]">
                    <thead>
                      <tr className="text-[10px] uppercase tracking-wider text-slate-400 border-b border-emerald-500/15">
                        <th className="py-2 pr-3">Merchant</th>
                        <th className="py-2 px-3 text-right">1pay Txns</th>
                        <th className="py-2 px-3 text-right">1pay Gross</th>
                        <th className="py-2 px-3 text-right">Earned Net</th>
                        <th className="py-2 px-3 text-right">Paid (1pay Dash)</th>
                        <th className="py-2 px-3 text-right text-emerald-300">Remaining Owed</th>
                        <th className="py-2 pl-3">Payout Wallet</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-500/10">
                      {onePayQueue.map((item) => (
                        <tr key={item.merchantId} className="hover:bg-emerald-950/15">
                          <td className="py-2.5 pr-3">
                            <div className="font-bold text-white">{item.businessName}</div>
                            <div className="text-[10px] font-mono text-fuchsia-300">{item.refId}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-300">
                            {item.onePayTxnCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-300">
                            ${item.onePayGrossUSD.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-cyan-300">
                            ${item.onePayEarnedNetUSD.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono text-slate-400">
                            ${item.onePayPaidOutUSD.toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-black text-emerald-400">
                            ${item.onePayRemainingToPayUSD.toFixed(2)}
                          </td>
                          <td className="py-2.5 pl-3">
                            {item.payoutWallet ? (
                              <button
                                type="button"
                                onClick={() => handleCopy(item.payoutWallet, `wallet-${item.merchantId}`)}
                                className="inline-flex items-center gap-1.5 font-mono text-[11px] px-2 py-1 rounded-lg bg-[#030614] border border-emerald-500/30 text-emerald-200 hover:border-emerald-400 cursor-pointer"
                                title={`Copy ${item.payoutNetwork} wallet`}
                              >
                                <span className="truncate max-w-[140px]">{item.payoutWallet}</span>
                                {copiedId === `wallet-${item.merchantId}` ? (
                                  <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                                ) : (
                                  <Copy className="w-3 h-3 text-slate-400 shrink-0" />
                                )}
                              </button>
                            ) : (
                              <span className="text-[11px] text-amber-400">No wallet saved</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Main Ledger Table Card */}
      <div className="rounded-3xl bg-[#060b20]/90 border-[1.5px] border-cyan-400/80 shadow-[0_0_25px_rgba(0,240,255,0.3)] backdrop-blur-xl overflow-hidden w-full max-w-full min-w-0">
        {/* Partner Portfolio Selector Filter Bar (Super Admin Only) */}
        {isSuperAdmin && (
        <div className="px-4 py-3 bg-[#050c26] border-b border-cyan-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-cyan-400" />
            <span className="text-xs font-bold text-white uppercase tracking-wider">Partner Portfolio:</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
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
          </div>
        </div>
        )}

        {/* Header Strip with Search & Filters */}
        <div className="p-4 sm:p-5 border-b border-cyan-500/20 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 w-full min-w-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <Receipt className="h-5 w-5 text-cyan-400 shrink-0" />
            <h3 className="text-base font-bold text-white tracking-tight break-words">
              {isSuperAdmin ? 'Master Platform Transaction Ledger' : 'Reseller Transaction Ledger'}
            </h3>
            <span className="text-xs font-mono text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 px-2 py-0.5 rounded-full shrink-0">
              {transactions.length} Records
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto">
            {/* Merchant / Project Filter Dropdown */}
            <div className="relative w-full sm:w-56 min-w-0">
              <Building2 className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-cyan-400 pointer-events-none" />
              <select
                value={merchantFilter}
                onChange={(e) => setMerchantFilter(e.target.value)}
                aria-label="Filter by merchant or project"
                className="w-full min-h-[38px] bg-[#060c24] border border-cyan-500/40 rounded-xl pl-8 pr-8 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-cyan-400 appearance-none cursor-pointer touch-manipulation truncate"
              >
                <option value="all">All Merchants / Projects</option>
                {merchantOptions.map((m) => (
                  <option key={m.refId} value={m.refId}>
                    {m.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="h-3.5 w-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-64 min-w-0">
              <Search className="h-3.5 w-3.5 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Txn ID, Ref ID, Email..."
                className="w-full bg-[#060c24] border border-cyan-500/40 rounded-full pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1 bg-[#050a20] p-1 rounded-xl border border-cyan-500/30 text-xs font-semibold overflow-x-auto max-w-full">
              {(['all', 'succeeded', 'pending', 'failed'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1 rounded-lg capitalize transition-all cursor-pointer ${
                    statusFilter === s
                      ? 'bg-cyan-500 text-black font-bold shadow-[0_0_8px_rgba(0,240,255,0.4)]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {s === 'failed' ? 'Declined / Failed' : s}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setHideIncomplete((prev) => !prev)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer shrink-0 ${
                hideIncomplete
                  ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                  : 'bg-[#091332] border-cyan-500/20 text-slate-400 hover:text-white'
              }`}
              title="Hide abandoned/expired incomplete checkout sessions"
            >
              {hideIncomplete ? 'Incomplete Hidden' : 'Showing Incomplete'}
            </button>

            <button
              type="button"
              onClick={fetchTransactions}
              disabled={loading}
              className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-400/50 text-cyan-300 hover:bg-cyan-500/20 cursor-pointer transition-all shrink-0"
              title="Refresh Transactions"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Transactions Table with Horizontal Scrolling */}
        <div className="overflow-x-auto scrollbar-thin scrollbar-thumb-cyan-500/30 scrollbar-track-transparent w-full max-w-full min-w-0">
          <table className="w-full text-left border-collapse text-xs min-w-[950px]">
            <thead>
              <tr className="border-b border-cyan-500/20 bg-[#09153d]/50 text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                <th className="px-4 py-3.5 whitespace-nowrap">Date / Time</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Transaction ID</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Merchant & Ref ID</th>
                <th className="px-4 py-3.5 whitespace-nowrap">Customer / Order</th>
                <th className="px-4 py-3.5 whitespace-nowrap text-right">Gross Sale</th>
                {isSuperAdmin && (
                  <th className="px-4 py-3.5 whitespace-nowrap text-right text-amber-300">Platform Fee</th>
                )}
                <th className="px-4 py-3.5 whitespace-nowrap text-right text-sky-300">Transaction Fee</th>
                <th className="px-4 py-3.5 whitespace-nowrap text-right text-emerald-400">Merchant Net</th>
                <th className="px-4 py-3.5 whitespace-nowrap text-right text-fuchsia-300">
                  {isSuperAdmin ? 'Reseller Profit' : 'Your Profit'}
                </th>
                <th className="px-4 py-3.5 whitespace-nowrap text-cyan-300">Hold & Reserve Schedule</th>
                <th className="px-4 py-3.5 whitespace-nowrap text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-500/15">
              {loading && transactions.length === 0 ? (
                <tr>
                  <td colSpan={isSuperAdmin ? 11 : 10} className="p-8 text-center text-slate-400">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-cyan-400 mb-2" />
                    <span>Loading transaction ledger...</span>
                  </td>
                </tr>
              ) : (() => {
                const visibleTransactions = hideIncomplete
                  ? transactions.filter(
                      (t) => !(t.status === 'failed' && classifyFailedTransaction(t).kind === 'incomplete')
                    )
                  : transactions
                if (visibleTransactions.length === 0) {
                  return (
                    <tr>
                      <td colSpan={isSuperAdmin ? 11 : 10} className="p-12 text-center space-y-2">
                        <Receipt className="h-10 w-10 text-slate-600 mx-auto" />
                        <div className="text-slate-300 font-bold text-sm">No transactions found</div>
                        <div className="text-slate-500 text-xs max-w-sm mx-auto">
                          Transactions processed via connected Stripe gateways will automatically appear here.
                        </div>
                      </td>
                    </tr>
                  )
                }
                return visibleTransactions.map((txn) => {
                  const isSucceeded = txn.status === 'succeeded'
                  const isPending = txn.status === 'pending'
                  const isFailed = txn.status === 'failed'
                  const failureInfo = isFailed ? classifyFailedTransaction(txn) : null

                  return (
                    <tr key={txn._id} className="hover:bg-slate-800/30 transition-colors">
                      {/* Date */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-400 font-mono text-[11px]">
                        <div>{new Date(txn.createdAt).toLocaleDateString()}</div>
                        <div className="text-[10px] text-slate-500">
                          {new Date(txn.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>

                      {/* Transaction ID */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleCopy(txn.transactionId, txn.transactionId)}
                          className="flex items-center gap-1 font-mono text-cyan-300 hover:text-white transition-colors cursor-pointer group"
                          title="Click to copy Transaction ID"
                        >
                          <span className="truncate max-w-[120px]">{txn.transactionId}</span>
                          {copiedId === txn.transactionId ? (
                            <Check className="h-3 w-3 text-emerald-400 shrink-0" />
                          ) : (
                            <Copy className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 shrink-0" />
                          )}
                        </button>
                        {isSuperAdmin && (() => {
                          const proc = String(txn.metadata?.settledProcessor || '').toLowerCase()
                          const bp = txn.bridgeProfile || 'marketplace'
                          let badge = 'Market #1'
                          let cls = 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                          if (bp === 'rotator' || bp === 'rotator_auto') {
                            const subProc = String(
                              txn.metadata?.settledProcessor || txn.metadata?.routedBridge || ''
                            ).toLowerCase()
                            const customLbl = String(
                              txn.metadata?.settledProcessorLabel || txn.metadata?.routedBridgeLabel || ''
                            ).trim()
                            const procLabel =
                              subProc === 'leads'
                                ? 'Leads'
                                : subProc === 'zenvora'
                                  ? 'Zenvora'
                                  : subProc === 'marketplace'
                                    ? 'Market'
                                    : customLbl ||
                                      (subProc && subProc !== 'rotator' && subProc !== 'rotator_auto'
                                        ? subProc
                                        : 'Pending')
                            if (bp === 'rotator_auto') {
                              badge = `Rotate #10 Auto → ${procLabel}`
                              cls = 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                            } else {
                              badge = `Rotate #8 → ${procLabel}`
                              cls = 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35'
                            }
                          } else if (bp === 'ultimate') {
                            const procLabel =
                              proc === '1pay'
                                ? '1pay'
                                : proc === 'paygate'
                                  ? 'PayGate'
                                  : proc === 'card2crypto'
                                    ? 'C2C'
                                    : 'Pending'
                            badge = `Ultimate → ${procLabel}`
                            cls = 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/35'
                          } else if (bp === '1pay' || proc === '1pay') {
                            badge = '1pay #3'
                            cls = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                          } else if (bp === 'paygate' || proc === 'paygate') {
                            badge = 'PayGate #4'
                            cls = 'bg-purple-500/15 text-purple-300 border-purple-500/35'
                          } else if (bp === 'card2crypto' || proc === 'card2crypto') {
                            badge = 'C2C #5'
                            cls = 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                          } else if (bp === 'leads') {
                            badge = 'Leads #2'
                            cls = 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                          } else if (bp === 'leads_auto') {
                            badge = 'Leads #11 Auto'
                            cls = 'bg-amber-500/15 text-amber-200 border-amber-400/40'
                          } else if (bp === 'payeasy' || proc === 'payeasy') {
                            badge = 'CashApp #9'
                            cls = 'bg-emerald-500/15 text-[#00D632] border-emerald-500/35'
                          } else if (bp === 'zenvora') {
                            badge = 'Zenvora #7'
                            cls = 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                          }
                          return (
                            <div className="mt-1">
                              <span
                                className={`inline-block font-mono px-1.5 py-0.5 rounded border text-[9px] font-bold ${cls}`}
                              >
                                {badge}
                              </span>
                            </div>
                          )
                        })()}
                      </td>

                      {/* Merchant & Ref ID */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-bold text-white text-xs truncate max-w-[170px]" title={txn.merchantName || 'Direct Merchant'}>
                          {txn.merchantName || 'Direct Merchant'}
                        </div>
                        <div className="mt-0.5">
                          <span className="font-mono px-2 py-0.5 rounded-md bg-purple-500/10 border border-fuchsia-400/40 text-fuchsia-300 font-semibold text-[10px]">
                            {txn.merchantRefId}
                          </span>
                        </div>
                      </td>

                      {/* Customer / Order */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-white font-medium truncate max-w-[160px]">{txn.customerEmail || 'Guest'}</div>
                        {txn.customerPhone && (
                          <div className="text-[10px] text-cyan-300 font-mono truncate max-w-[160px]">
                            {txn.customerPhone}
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400 truncate max-w-[160px]">
                          {txn.orderId || 'Direct Payment'}
                        </div>
                      </td>

                      {/* Gross Sale */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-right font-black text-white font-mono">
                        ${txn.grossAmount.toFixed(2)}
                      </td>

                      {/* Platform Fee (% based on merchant agreement) */}
                      {isSuperAdmin && (() => {
                        const feeAmt = txn.resolvedPlatformFeeAmount ?? (isSucceeded ? txn.platformFeeAmount : 0)
                        const feeRate = txn.resolvedPlatformFeeRate ?? txn.platformFeeRate
                        return (
                          <td className="px-4 py-3.5 whitespace-nowrap text-right font-mono">
                            <div className="font-black text-amber-300">${feeAmt.toFixed(2)}</div>
                            {isSucceeded && feeRate > 0 && (
                              <div className="text-[10px] text-amber-300/70">{feeRate}%</div>
                            )}
                          </td>
                        )
                      })()}

                      {/* Per-Transaction Flat Fee (e.g. $0.30 / $0.85) */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-right font-black text-sky-300 font-mono">
                        ${(txn.resolvedTransactionFeeAmount ?? (isSucceeded ? (txn.transactionFeeAmount ?? (txn.fixedFeeCents || 0) / 100) : 0)).toFixed(2)}
                      </td>

                      {/* Merchant Net */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-right font-black text-emerald-400 font-mono">
                        ${(txn.resolvedMerchantNetAmount ?? (isSucceeded ? txn.merchantNetAmount : 0)).toFixed(2)}
                      </td>

                      {/* Reseller Profit Spread (Last among fee columns) */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-right font-black text-fuchsia-300 font-mono">
                        +${(txn.resolvedResellerProfitAmount ?? (isSucceeded ? txn.resellerProfitAmount : 0)).toFixed(2)}
                      </td>

                      {/* Hold & Reserve Schedule */}
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {isFailed && failureInfo ? (
                          <span className="text-[11px] text-slate-400">
                            No settlement ({failureInfo.label})
                          </span>
                        ) : (
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span className="font-semibold text-slate-300">
                              {txn.settlementHoldDays ?? 14}d Hold:
                            </span>
                            <span className="text-cyan-400 font-mono">
                              {txn.settlementEligibleAt ? new Date(txn.settlementEligibleAt).toLocaleDateString() : 'Pending'}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[9px] uppercase font-bold border ${
                              txn.settlementStatus === 'available' ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                            }`}>
                              {txn.settlementStatus === 'available' ? 'Available' : 'On Hold'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                            <span>Reserve ({txn.rollingReserveRate ?? 10}%):</span>
                            <span className="text-fuchsia-300 font-mono font-semibold">
                              ${(txn.rollingReserveAmount ?? (txn.grossAmount * 0.1)).toFixed(2)}
                            </span>
                            <span className="text-slate-500">
                              (Matures {txn.rollingReserveReleaseAt ? new Date(txn.rollingReserveReleaseAt).toLocaleDateString() : '60d'})
                            </span>
                          </div>
                        </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-4 py-3.5 whitespace-nowrap text-center">
                        <div className="inline-flex flex-col items-center gap-0.5">
                          <span
                            title={failureInfo?.reason || txn.status}
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              isSucceeded
                                ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-400/80'
                                : isPending
                                  ? 'bg-amber-500/10 text-amber-300 border border-amber-400/50'
                                  : failureInfo?.kind === 'incomplete'
                                    ? 'bg-orange-500/10 text-orange-300 border border-orange-400/50'
                                    : failureInfo?.kind === 'blocked'
                                      ? 'bg-fuchsia-500/10 text-fuchsia-300 border border-fuchsia-400/50'
                                      : 'bg-red-500/10 text-red-300 border border-red-400/50'
                            }`}
                          >
                            {isSucceeded && <CheckCircle2 className="h-3 w-3" />}
                            {isPending && <Clock className="h-3 w-3" />}
                            {isFailed && <XCircle className="h-3 w-3" />}
                            <span className="capitalize">{failureInfo ? failureInfo.label : txn.status}</span>
                          </span>
                          {failureInfo?.reason && (
                            <span
                              className="text-[10px] text-slate-400 max-w-[170px] truncate"
                              title={failureInfo.reason}
                            >
                              {failureInfo.reason}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              })()}
            </tbody>
          </table>
        </div>
      </div>

      <PaginationBar
        page={pagination.page}
        pageSize={pageSize}
        total={pagination.total}
        totalPages={pagination.totalPages}
        loading={loading}
        itemLabel="transactions"
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  )
}
