import React from 'react'
import { CheckCircle2, AlertTriangle, FileCheck2, Download } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/ErrorState'
import { useUIStore } from '@/store/useUIStore'
import { humanizeText } from '@/utils/displayText'

function escapeCsvCell(value) {
  const str = String(value ?? '')
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function buildFixFilename(datasetName) {
  if (!datasetName) return 'Laporan_Perbaikan_Validasi.csv'
  const stem = String(datasetName)
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return `Perbaikan_${stem || 'Dataset'}.csv`
}

export function MatchReport({ reportData, isLoading, isError, onRetry, datasetName }) {
  const { addToast } = useUIStore()

  const rejectedRowsCount = Number(reportData?.rejectedRows || 0)
  const rejectedDetails = Array.isArray(reportData?.rejectedDetails)
    ? reportData.rejectedDetails
    : []
  const canDownloadFix = rejectedRowsCount > 0 && rejectedDetails.length > 0

  const handleDownloadFix = () => {
    if (!canDownloadFix) return

    const header = ['Nama Berkas', 'Baris', 'Penyebab Penolakan']
    const csvRows = [
      header.map(escapeCsvCell).join(','),
      ...rejectedDetails.map((item, idx) =>
        [
          datasetName || '-',
          item?.baris ?? idx + 1,
          humanizeText(item?.error || item?.message || 'Data tidak memenuhi format.'),
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ]

    const blob = new Blob([`\uFEFF${csvRows.join('\r\n')}`], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = buildFixFilename(datasetName)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)

    addToast({
      type: 'success',
      title: 'Berkas Perbaikan Diunduh',
      message:
        rejectedRowsCount > rejectedDetails.length
          ? `${rejectedDetails.length} dari ${rejectedRowsCount} baris ditolak pertama berhasil diunduh dalam format CSV.`
          : `${rejectedDetails.length} catatan baris ditolak berhasil diunduh dalam format CSV.`,
    })
  }

  return (
    <Card className="flex flex-col h-full border border-surface-border">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between space-y-0 gap-3 py-3.5 px-5 border-b border-surface-border">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-sm font-bold text-gray-900">
              Laporan Pencocokan Skema Data
            </CardTitle>
            <p className="text-[11px] text-gray-500 font-normal">
              Hasil pemeriksaan otomatis kesesuaian format data dengan standar SITUAH
            </p>
          </div>
        </div>

        {reportData && rejectedRowsCount > 0 && (
          <button
            type="button"
            onClick={handleDownloadFix}
            disabled={!canDownloadFix}
            title={
              canDownloadFix
                ? 'Unduh daftar baris ditolak dan penyebabnya dalam format CSV'
                : 'Rincian baris ditolak tidak tersedia pada laporan ini'
            }
            className="inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap self-start sm:self-auto text-xs font-semibold text-primary hover:text-primary-dark transition-colors h-8 px-3 rounded-lg border border-primary/20 hover:bg-blue-50 disabled:text-gray-400 disabled:hover:bg-transparent disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Berkas Perbaikan</span>
          </button>
        )}
      </CardHeader>

      <CardContent className="p-5 pt-5 flex-1 flex flex-col">
        {isLoading ? (
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 items-stretch">
            <Skeleton className="min-h-[96px] w-full" />
            <Skeleton className="min-h-[96px] w-full" />
            <Skeleton className="min-h-[96px] w-full" />
            <Skeleton className="min-h-[96px] w-full" />
          </div>
        ) : isError ? (
          <ErrorState message="Gagal memuat laporan pencocokan skema." onRetry={onRetry} />
        ) : !reportData ? (
          <p className="text-xs text-gray-400 text-center py-4">Laporan tidak tersedia.</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 items-stretch">
              {/* Kolom Cocok */}
              <div className="flex flex-col justify-between min-h-[96px] p-3.5 rounded-xl bg-slate-50 border border-gray-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  Kolom Cocok
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-xl font-bold text-gray-900">
                    {reportData.matchedColumns}
                  </span>
                  <span className="text-xs text-gray-400">/ {reportData.totalColumns}</span>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium mt-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>
                    {reportData.totalColumns > 0 && reportData.matchedColumns >= reportData.totalColumns
                      ? 'Seluruh kolom sesuai'
                      : 'Sebagian kolom sesuai'}
                  </span>
                </div>
              </div>

              {/* Baris Valid */}
              <div className="flex flex-col justify-between min-h-[96px] p-3.5 rounded-xl bg-slate-50 border border-gray-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  Baris Valid
                </span>
                <p className="text-xl font-bold text-gray-900 mt-1 font-mono leading-tight">
                  {reportData.validRows.toLocaleString('id-ID')}
                </p>
                <span className="text-[11px] text-gray-500 mt-1 block">Siap diproses</span>
              </div>

              {/* Baris Ditolak */}
              <div className="flex flex-col justify-between min-h-[96px] p-3.5 rounded-xl bg-slate-50 border border-gray-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  Baris Ditolak
                </span>
                <p className="text-xl font-bold text-rose-600 mt-1 font-mono">
                  {reportData.rejectedRows}
                </p>
                <div
                  className={`flex items-center gap-1 text-[11px] font-medium mt-1 ${
                    reportData.rejectedRows > 0 ? 'text-amber-600' : 'text-emerald-600'
                  }`}
                >
                  {reportData.rejectedRows > 0 ? (
                    <AlertTriangle className="w-3 h-3" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3" />
                  )}
                  <span>
                    {reportData.rejectedRows > 0 ? 'Perlu diperiksa' : 'Tidak ada penolakan'}
                  </span>
                </div>
              </div>

              {/* Skor Kecocokan */}
              <div className="flex flex-col justify-between min-h-[96px] p-3.5 rounded-xl bg-gradient-to-br from-blue-50 to-cyan-50/50 border border-blue-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                  Tingkat Akurasi
                </span>
                <p className="text-xl font-extrabold text-primary mt-1 font-mono">
                  {String(reportData.matchPercentage).replace('.', ',')}%
                </p>
                <span className="text-[11px] text-blue-700/80 mt-1 block">
                  {Number(reportData.matchPercentage) >= 95
                    ? 'Sangat baik'
                    : Number(reportData.matchPercentage) >= 80
                    ? 'Baik'
                    : 'Perlu perbaikan'}
                </span>
              </div>
            </div>

            {/* Note / Info Box */}
            <div className="p-3 rounded-lg bg-blue-50/60 border border-blue-100/80 text-[11px] text-blue-800 leading-relaxed flex flex-col gap-1.5">
              <span>
                <strong>Catatan Validasi:</strong>{' '}
                {reportData.note
                  ? humanizeText(reportData.note)
                  : rejectedRowsCount > 0
                  ? `${rejectedRowsCount} baris ditolak saat pemeriksaan format.`
                  : `Seluruh ${reportData.validRows.toLocaleString('id-ID')} baris sesuai dengan standar basis data SITUAH.`}
              </span>
              {rejectedRowsCount > 0 && rejectedDetails.length === 0 && (
                <span className="text-[10px] text-blue-700/80">
                  Rincian baris ditolak tidak tersedia pada laporan ini.
                </span>
              )}
            </div>

            {rejectedDetails.length > 0 && (
              <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 p-3 space-y-1.5">
                <p className="text-[11px] font-semibold text-amber-900">
                  Rincian Baris Ditolak
                  {rejectedRowsCount > rejectedDetails.length
                    ? ` (menampilkan ${rejectedDetails.length} dari ${rejectedRowsCount} baris pertama)`
                    : ` (${rejectedDetails.length} baris)`}
                </p>
                <ul className="space-y-1 text-[11px] text-amber-900/90 max-h-32 overflow-y-auto pr-1">
                  {rejectedDetails.slice(0, 5).map((item, idx) => (
                    <li key={idx} className="leading-snug">
                      <span className="font-semibold">Baris {item?.baris ?? idx + 1}:</span>{' '}
                      {humanizeText(item?.error || item?.message || 'Data tidak memenuhi format.')}
                    </li>
                  ))}
                </ul>
                {rejectedDetails.length > 5 && (
                  <p className="text-[10px] text-amber-800/80">
                    Unduh berkas perbaikan CSV untuk melihat seluruh {rejectedDetails.length} catatan.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
