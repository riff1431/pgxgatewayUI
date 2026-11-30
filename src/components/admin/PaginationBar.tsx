import { ChevronLeft, ChevronRight } from 'lucide-react'

export type PageSizeOption = number | 'all'

interface PaginationBarProps {
  page: number
  pageSize: PageSizeOption
  total: number
  totalPages: number
  loading?: boolean
  itemLabel?: string
  pageSizeOptions?: readonly PageSizeOption[]
  onPageChange: (nextPage: number) => void
  onPageSizeChange: (nextSize: PageSizeOption) => void
}

function getPageNumbers(current: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }

  const pages: Array<number | 'ellipsis'> = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(totalPages - 1, current + 1)

  if (start > 2) pages.push('ellipsis')
  for (let p = start; p <= end; p++) pages.push(p)
  if (end < totalPages - 1) pages.push('ellipsis')
  pages.push(totalPages)

  return pages
}

export default function PaginationBar({
  page,
  pageSize,
  total,
  totalPages,
  loading = false,
  itemLabel = 'items',
  pageSizeOptions = [10, 25, 50, 100, 'all'],
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  if (total === 0) return null

  const numericLimit = pageSize === 'all' ? total : pageSize
  const safeTotalPages = Math.max(1, totalPages)
  const safePage = Math.min(Math.max(1, page), safeTotalPages)
  const startItem = pageSize === 'all' ? 1 : (safePage - 1) * numericLimit + 1
  const endItem = pageSize === 'all' ? total : Math.min(safePage * numericLimit, total)
  const pageNumbers = pageSize !== 'all' && safeTotalPages > 1 ? getPageNumbers(safePage, safeTotalPages) : []

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#060b20]/90 border border-slate-800/80 text-xs text-slate-400">
      <div className="flex items-center gap-2">
        <span>
          {pageSize === 'all' ? (
            <>
              Showing all <span className="font-bold text-white">{total}</span> {itemLabel}
            </>
          ) : (
            <>
              Showing <span className="font-bold text-white">{startItem}</span>–
              <span className="font-bold text-white">{endItem}</span> of{' '}
              <span className="font-bold text-white">{total}</span> {itemLabel}
            </>
          )}
        </span>
      </div>

      <div className="flex items-center gap-3 flex-wrap justify-center">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] text-slate-500">Rows:</span>
          {pageSizeOptions.map((size) => {
            const active = pageSize === size
            return (
              <button
                key={String(size)}
                type="button"
                onClick={() => onPageSizeChange(size)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-purple-600/30 text-fuchsia-300 border border-fuchsia-400/60'
                    : 'bg-[#091332] text-slate-400 hover:text-white border border-slate-700/60'
                }`}
              >
                {size === 'all' ? 'All' : size}
              </button>
            )
          })}
        </div>

        {pageSize !== 'all' && safeTotalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1 || loading}
              onClick={() => onPageChange(Math.max(1, safePage - 1))}
              className="p-1.5 rounded-lg bg-[#091332] border border-slate-700/60 text-slate-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all"
              title="Previous Page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>

            {pageNumbers.map((item, idx) =>
              item === 'ellipsis' ? (
                <span key={`ellipsis-${idx}`} className="px-1.5 text-slate-500 select-none">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  disabled={loading}
                  onClick={() => onPageChange(item)}
                  className={`min-w-[28px] h-7 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    item === safePage
                      ? 'bg-gradient-to-r from-purple-700 to-fuchsia-600 text-white border border-fuchsia-400/80 shadow-[0_0_10px_rgba(217,70,239,0.4)]'
                      : 'bg-[#091332] text-slate-400 hover:text-white border border-slate-700/60'
                  }`}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              disabled={safePage >= safeTotalPages || loading}
              onClick={() => onPageChange(Math.min(safeTotalPages, safePage + 1))}
              className="p-1.5 rounded-lg bg-[#091332] border border-slate-700/60 text-slate-300 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all"
              title="Next Page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
