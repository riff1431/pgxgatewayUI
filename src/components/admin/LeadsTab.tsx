import { useState, useEffect, useCallback } from 'react'
import {
  Users,
  Download,
  Search,
  RefreshCw,
  CheckCircle2,
  ShieldAlert,
  Loader2,
  Building2,
} from 'lucide-react'
import { adminApi, type LeadItem } from '@/lib/adminApi'

interface LeadsTabProps {
  onShowToast: (title: string, desc: string, type?: 'success' | 'error') => void
}

export default function LeadsTab({ onShowToast }: LeadsTabProps) {
  const [leads, setLeads] = useState<LeadItem[]>([])
  const [total, setTotal] = useState(0)
  const [consentedCount, setConsentedCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [consentedOnly, setConsentedOnly] = useState(true)
  const [search, setSearch] = useState('')
  const [resellerFilter, setResellerFilter] = useState('all')
  const [resellerOptions, setResellerOptions] = useState<{ id: string; label: string }[]>([
    { id: 'all', label: 'All Portfolios' },
    { id: 'admin_root', label: 'Direct PGX (admin_root)' },
  ])

  useEffect(() => {
    adminApi
      .getSuperAdminResellersList()
      .then((res) => {
        if (res.data && Array.isArray(res.data)) {
          const opts = [
            { id: 'all', label: 'All Portfolios' },
            { id: 'admin_root', label: 'Direct PGX (admin_root)' },
          ]
          res.data.forEach((r) => {
            if (r.resellerId && r.resellerId !== 'admin_root') {
              opts.push({ id: r.resellerId, label: `${r.name || r.resellerId} (${r.resellerId})` })
            }
          })
          setResellerOptions(opts)
        }
      })
      .catch(() => {})
  }, [])

  const fetchLeads = useCallback(async () => {
    setLoading(true)
    try {
      const res = await adminApi.getAdminLeads({
        resellerId: resellerFilter,
        consentedOnly,
        search,
      })
      if (res.data) {
        setLeads(res.data.leads || [])
        setTotal(res.data.total || 0)
        setConsentedCount(res.data.consentedCount || 0)
      }
    } catch (err: unknown) {
      onShowToast('Error', err instanceof Error ? err.message : 'Failed to load leads', 'error')
    } finally {
      setLoading(false)
    }
  }, [resellerFilter, consentedOnly, search, onShowToast])

  useEffect(() => {
    fetchLeads()
  }, [fetchLeads])

  const handleExportCsv = () => {
    if (leads.length === 0) {
      onShowToast('Nothing to Export', 'No leads match your current filter.', 'error')
      return
    }
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const header = ['Name', 'Email', 'Phone', 'ConsentMarketing', 'ConsentVersion', 'ResellerId', 'MerchantRefId', 'TransactionsCount', 'LastActivity'].join(',')
    const rows = leads.map((l) =>
      [
        esc(l.name),
        esc(l.email),
        esc(l.phone),
        l.consentMarketing ? 'YES' : 'NO',
        esc(l.consentTextVersion),
        esc(l.resellerId),
        esc(l.merchantRefId),
        l.transactionIds?.length || 0,
        esc(l.lastTransactionAt ? new Date(l.lastTransactionAt).toISOString() : ''),
      ].join(',')
    )
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = consentedOnly ? 'pgx-consented-leads.csv' : 'pgx-all-contacts.csv'
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5 w-full max-w-full min-w-0">
      <div className="rounded-3xl bg-[#060b20]/90 border-[1.5px] border-cyan-400/70 shadow-[0_0_25px_rgba(0,240,255,0.2)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-cyan-500/20 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Users className="h-5 w-5 text-cyan-400 shrink-0" />
            <h3 className="text-base font-bold text-white">Checkout Leads &amp; Marketing Contacts</h3>
            <span className="text-xs font-mono text-emerald-300 bg-emerald-950/60 border border-emerald-500/40 px-2.5 py-0.5 rounded-full">
              {consentedCount} Consented / {total} Shown
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, phone..."
                className="w-full bg-[#060c24] border border-cyan-500/40 rounded-full pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
            </div>

            <div className="inline-flex items-center gap-1.5 bg-[#050a20] border border-cyan-500/30 rounded-xl px-2.5 py-1.5">
              <Building2 className="h-3.5 w-3.5 text-cyan-400" />
              <select
                value={resellerFilter}
                onChange={(e) => setResellerFilter(e.target.value)}
                className="bg-transparent text-xs text-white focus:outline-none cursor-pointer"
              >
                {resellerOptions.map((o) => (
                  <option key={o.id} value={o.id} className="bg-[#060b20] text-white">
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setConsentedOnly((p) => !p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                consentedOnly
                  ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-300'
                  : 'bg-[#091332] border-amber-500/40 text-amber-300'
              }`}
              title="Toggle between marketing-opted-in leads only and all transaction contacts"
            >
              {consentedOnly ? 'Opted-In Only' : 'Including Non-Consented'}
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-400/60 text-cyan-300 hover:bg-cyan-500/25 text-xs font-bold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={fetchLeads}
              disabled={loading}
              className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-400/50 text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-cyan-500/20 bg-[#09153d]/50 text-slate-300 font-bold uppercase tracking-wider text-[10px]">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Merchant / Reseller</th>
                <th className="px-4 py-3 text-center">Marketing Consent</th>
                <th className="px-4 py-3 text-right">Last Checkout</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cyan-500/15">
              {loading && leads.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-slate-400">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-cyan-400 mb-2" />
                    Loading captured leads...
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-slate-400">
                    No leads found matching current filters.
                  </td>
                </tr>
              ) : (
                leads.map((l) => (
                  <tr key={l._id} className="hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-semibold text-white">{l.name || '—'}</td>
                    <td className="px-4 py-3 font-mono text-cyan-300">{l.email}</td>
                    <td className="px-4 py-3 font-mono text-slate-300">{l.phone || '—'}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono px-2 py-0.5 rounded bg-purple-500/10 border border-fuchsia-400/40 text-fuchsia-300 text-[10px] font-semibold">
                        {l.merchantRefId}
                      </span>
                      <span className="ml-2 text-[10px] font-mono text-slate-400">{l.resellerId}</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {l.consentMarketing ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 text-[10px] font-bold">
                          <CheckCircle2 className="h-3 w-3" />
                          Opted In
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-600 text-slate-400 text-[10px] font-semibold">
                          <ShieldAlert className="h-3 w-3" />
                          Txn Only
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-400">
                      {l.lastTransactionAt ? new Date(l.lastTransactionAt).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
