import React from 'react'
import { Eye, Trash2, CheckCheck, FileText } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/ErrorState'
import { formatEnumLabel, toTitleCaseRegion } from '@/utils/displayText'

const COLUMN_ACRONYMS = new Set([
  'SD',
  'SMP',
  'SMA',
  'SMK',
  'PKH',
  'PBI',
  'JK',
  'JKN',
  'BPJS',
  'NPSN',
  'NIK',
  'KK',
  'ID',
  'RT',
  'RW',
  'ANC6',
  'IDL',
  'RS',
])

const COLUMN_WORD_MAP = {
  jml: 'Jumlah',
  kec: 'Kecamatan',
  kel: 'Kelurahan',
  thn: 'Tahun',
  no: 'No.',
  pend: 'Penduduk',
  tu: 'TU',
}

function formatPreviewColumnLabel(col) {
  const raw = String(col || '').trim()
  if (!raw) return '-'
  if (!raw.includes('_') && raw !== raw.toUpperCase()) return raw
  return raw
    .replace(/_+/g, ' ')
    .split(/\s+/)
    .map((part) => {
      const lower = part.toLowerCase()
      const upper = part.toUpperCase()
      if (COLUMN_WORD_MAP[lower]) return COLUMN_WORD_MAP[lower]
      if (COLUMN_ACRONYMS.has(upper)) return upper
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')
}

const REGION_OR_STATUS_COLS = new Set([
  'kecamatan',
  'kelurahan',
  'nama_wilayah',
  'wilayah',
  'tingkat_wilayah',
  'status_sekolah',
])

const MOCK_COLUMN_ALIASES = {
  no: ['no'],
  kecamatan: ['kecamatan'],
  jumlah_penduduk: ['jml_penduduk', 'jumlah_penduduk'],
  jumlah_miskin: ['jml_miskin', 'jumlah_miskin'],
  tahun: ['tahun'],
}

function normalizeColKey(col) {
  return String(col || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function isIdentifierOrYearCol(normCol) {
  return (
    normCol.includes('tahun') ||
    normCol.includes('kode') ||
    normCol.includes('npsn') ||
    normCol.includes('nik') ||
    normCol === 'no' ||
    normCol === 'id'
  )
}

function resolveCellValue(row, col) {
  if (!row || typeof row !== 'object') return undefined
  if (Object.prototype.hasOwnProperty.call(row, col)) return row[col]

  const normCol = normalizeColKey(col)
  const matchedKey = Object.keys(row).find((k) => normalizeColKey(k) === normCol)
  if (matchedKey !== undefined) return row[matchedKey]

  const aliases = MOCK_COLUMN_ALIASES[normCol]
  if (aliases) {
    for (const alias of aliases) {
      if (Object.prototype.hasOwnProperty.call(row, alias)) return row[alias]
    }
  }
  return undefined
}

function formatPreviewCellValue(value, col) {
  if (value === null || value === undefined || value === '') return '-'

  const normCol = normalizeColKey(col)
  if (typeof value === 'number') {
    if (isIdentifierOrYearCol(normCol)) return String(value)
    return value.toLocaleString('id-ID', { maximumFractionDigits: 2 })
  }

  const str = String(value)
  if (REGION_OR_STATUS_COLS.has(normCol)) {
    return toTitleCaseRegion(str)
  }
  if (/^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(str.trim())) {
    return formatEnumLabel(str)
  }
  return str
}

export function DatasetPreview({
  previewData,
  isLoading,
  isError,
  onRetry,
  onProcess,
  onDelete,
  isProcessing,
  datasetName,
  datasetStatus,
}) {
  const rows = Array.isArray(previewData?.rows) ? previewData.rows : []
  const columns = previewData?.columns?.length
    ? previewData.columns
    : rows[0] && typeof rows[0] === 'object'
    ? Object.keys(rows[0])
    : []
  const hasValidRows = rows.length > 0
  const isProcessDisabled =
    datasetStatus === 'success' || datasetStatus === 'error' || !hasValidRows

  return (
    <Card className="flex flex-col h-full border border-surface-border">
      <CardHeader className="flex flex-col lg:flex-row lg:items-center justify-between space-y-0 gap-3 py-3.5 px-5 border-b border-surface-border">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-50 text-primary flex items-center justify-center shrink-0">
            <Eye className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <CardTitle className="text-sm font-bold text-gray-900">
              Pratinjau Data Sampel (5 Baris Pertama)
            </CardTitle>
            <p
              className="text-[11px] text-gray-500 font-normal truncate"
              title={datasetName || undefined}
            >
              {datasetName ? `Berkas: ${datasetName}` : 'Pilih berkas dari antrean di samping'}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        {previewData && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="danger"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              leftIcon={Trash2}
              onClick={onDelete}
              disabled={isProcessing}
            >
              Hapus Berkas
            </Button>
            <Button
              variant="primary"
              size="sm"
              className="shrink-0 whitespace-nowrap"
              leftIcon={CheckCheck}
              onClick={onProcess}
              loading={isProcessing}
              disabled={isProcessDisabled}
            >
              {isProcessing
                ? 'Memproses...'
                : datasetStatus === 'success'
                ? 'Sudah Diproses'
                : datasetStatus === 'error' || !hasValidRows
                ? 'Tidak Dapat Diproses'
                : 'Proses & Simpan Data'}
            </Button>
          </div>
        )}
      </CardHeader>

      <CardContent className="p-0 pt-0 flex-1 flex flex-col">
        {isLoading ? (
          <div className="min-h-[200px] p-5 space-y-3">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : isError ? (
          <div className="min-h-[200px] p-6 flex flex-col items-center justify-center">
            <ErrorState message="Gagal memuat pratinjau data sampel." onRetry={onRetry} />
          </div>
        ) : !previewData ? (
          <div className="min-h-[200px] flex-1 p-8 text-center text-gray-400 flex flex-col items-center justify-center">
            <FileText className="w-10 h-10 mb-2 stroke-[1.5]" />
            <p className="text-xs">Tidak ada data pratinjau yang dipilih.</p>
          </div>
        ) : !hasValidRows ? (
          <div className="min-h-[200px] flex-1 p-8 text-center text-gray-400 flex flex-col items-center justify-center">
            <FileText className="w-10 h-10 mb-2 stroke-[1.5]" />
            <p className="text-xs">Tidak ada baris sampel untuk ditampilkan.</p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-gray-600 font-semibold border-b border-gray-100 uppercase tracking-wider text-[10px]">
                <tr>
                  {columns.map((col, idx) => {
                    const label = formatPreviewColumnLabel(col)
                    const lower = label.toLowerCase()
                    const isRightAligned =
                      lower.includes('jumlah') ||
                      lower.includes('total') ||
                      lower.includes('no.') ||
                      lower === 'no'
                    return (
                      <th
                        key={idx}
                        className={`px-4 py-3 whitespace-nowrap ${
                          isRightAligned ? 'text-right' : ''
                        }`}
                      >
                        {label}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                {rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-blue-50/30 transition-colors">
                    {columns.map((col, cIdx) => {
                      const normCol = normalizeColKey(col)
                      const rawValue = resolveCellValue(row, col)
                      const displayValue = formatPreviewCellValue(rawValue, col)
                      const isNumericLike =
                        typeof rawValue === 'number' ||
                        normCol.includes('jumlah') ||
                        normCol.includes('jml') ||
                        normCol.includes('total') ||
                        normCol === 'no'
                      const isRegionCol =
                        normCol === 'kecamatan' ||
                        normCol === 'kelurahan' ||
                        normCol === 'nama_wilayah' ||
                        normCol === 'wilayah'
                      const isMiskinCol = normCol.includes('miskin')
                      const isYearCol = normCol.includes('tahun')

                      return (
                        <td
                          key={cIdx}
                          className={`px-4 py-2.5 whitespace-nowrap ${
                            isRegionCol
                              ? 'font-semibold text-gray-900'
                              : isMiskinCol
                              ? 'text-right tabular-nums text-rose-600 font-semibold'
                              : isNumericLike
                              ? 'text-right tabular-nums text-gray-800'
                              : isYearCol
                              ? 'tabular-nums text-gray-600'
                              : 'text-gray-700'
                          }`}
                        >
                          {displayValue}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
