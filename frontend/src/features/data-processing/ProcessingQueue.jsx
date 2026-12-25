import React from 'react'
import {
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  FileSpreadsheet,
  Trash2,
  ChevronRight,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/ErrorState'
import { cn } from '@/utils/cn'
import { formatEnumLabel } from '@/utils/displayText'

export function ProcessingQueue({
  datasets = [],
  selectedDatasetId,
  onSelectDataset,
  onDeleteDataset,
  isLoading,
  isError,
  onRetry,
}) {
  return (
    <Card className="flex flex-col h-full border border-surface-border">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 gap-3 py-3.5 px-5 pb-3.5 border-b border-surface-border">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-primary shrink-0" />
          <CardTitle className="text-sm font-bold text-gray-900 truncate">
            Riwayat & Antrean Pemrosesan
          </CardTitle>
        </div>
        <span className="shrink-0 text-[11px] font-semibold text-gray-600 bg-gray-100 px-2.5 py-0.5 rounded-full tabular-nums">
          {datasets.length} berkas
        </span>
      </CardHeader>

      <CardContent className="p-0 pt-0 flex-1 min-h-[380px] lg:max-h-[640px] overflow-y-auto divide-y divide-gray-100">
        {isLoading ? (
          <div className="p-4 space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : isError ? (
          <div className="p-5">
            <ErrorState message="Gagal memuat antrean pemrosesan." onRetry={onRetry} />
          </div>
        ) : datasets.length === 0 ? (
          <div className="h-full min-h-[320px] p-8 flex flex-col items-center justify-center text-center text-gray-400">
            <FileSpreadsheet className="w-8 h-8 mb-2 opacity-50" />
            <p className="text-xs">Belum ada berkas dalam antrean pengolahan.</p>
          </div>
        ) : (
          datasets.map((item) => {
            const isSelected = item.id === selectedDatasetId
            const isProcessing = item.status === 'processing'
            const isSuccess = item.status === 'success'
            const isReady = item.status === 'ready'

            return (
              <div
                key={item.id}
                onClick={() => onSelectDataset(item)}
                className={cn(
                  'px-4 py-3.5 border-l-4 border-l-transparent transition-all cursor-pointer flex flex-col gap-2.5 hover:bg-slate-50 relative group',
                  isSelected && 'bg-blue-50/50 border-l-primary'
                )}
              >
                {/* Top row: icon + title/meta (left) | status + delete (right) */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={cn(
                        'w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-[11px] font-bold',
                        isSuccess
                          ? 'bg-emerald-100 text-emerald-700'
                          : isProcessing
                          ? 'bg-amber-100 text-amber-700'
                          : isReady
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-rose-100 text-rose-700'
                      )}
                    >
                      {item.type === 'csv'
                        ? 'CSV'
                        : item.type === 'manual'
                        ? 'DATA'
                        : 'XLS'}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className="text-xs font-bold text-gray-900 truncate leading-5 group-hover:text-primary transition-colors"
                        title={item.name}
                      >
                        {item.name}
                      </p>
                      <p className="text-[11px] text-gray-500 truncate leading-4">
                        {item.size} · {item.uploader} · {item.timeAgo}
                      </p>
                    </div>
                  </div>

                  {/* Status badge + delete */}
                  <div className="flex items-center gap-1 shrink-0 h-9">
                    {isProcessing ? (
                      <Badge variant="warning" className="flex items-center gap-1 text-[10px] whitespace-nowrap">
                        <Loader2 className="w-3 h-3 animate-spin text-amber-600" />
                        <span>Memproses ({item.progress}%)</span>
                      </Badge>
                    ) : isSuccess ? (
                      <Badge variant="success" className="flex items-center gap-1 text-[10px] whitespace-nowrap">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Selesai</span>
                      </Badge>
                    ) : isReady ? (
                      <Badge variant="info" className="flex items-center gap-1 text-[10px] whitespace-nowrap">
                        <Clock className="w-3 h-3 text-blue-600" />
                        <span>Siap diproses</span>
                      </Badge>
                    ) : (
                      <Badge variant="danger" className="flex items-center gap-1 text-[10px] whitespace-nowrap">
                        <XCircle className="w-3 h-3 text-rose-600" />
                        <span>Gagal</span>
                      </Badge>
                    )}

                    {/* Delete button */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onDeleteDataset(item)
                      }}
                      className="w-7 h-7 inline-flex items-center justify-center shrink-0 opacity-0 group-hover:opacity-100 focus:opacity-100 text-gray-400 hover:text-rose-600 transition-all rounded-md hover:bg-white"
                      title="Hapus berkas"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>

                    <ChevronRight
                      className={cn(
                        'w-4 h-4 shrink-0 text-gray-400 transition-transform',
                        isSelected && 'text-primary transform translate-x-0.5'
                      )}
                    />
                  </div>
                </div>

                {/* Progress bar if processing */}
                {isProcessing && (
                  <div className="w-full bg-amber-100 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-amber-500 h-1.5 rounded-full transition-all duration-300"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}

                {/* Category & Rows footer */}
                <div className="flex items-baseline justify-between gap-3 text-[11px] text-gray-500">
                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 font-medium text-gray-700 truncate max-w-[60%]">
                    {formatEnumLabel(item.category)}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {item.rows?.toLocaleString('id-ID')} baris data
                  </span>
                </div>
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}
