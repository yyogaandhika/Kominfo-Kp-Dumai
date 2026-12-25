
import React from 'react'
import {
  MapPin,
  Clock,
  Building2,
  TrendingUp,
  Bookmark,
  CheckCircle2,
  Archive,
  RotateCcw,
  Eye,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/utils/cn'
import {
  formatConfidenceDisplay,
  humanizeText,
  toTitleCaseRegion,
} from '@/utils/displayText'

function summarizeCardDescription(rawText = '') {
  const raw = String(rawText || '').trim()
  if (!raw) return ''

  const alasanMatch = raw.match(
    /(?:^|[\r\n]|\s)(?:Alasan|Hasil analisis):\s*(.+?)(?=\s*(?:[\r\n]+|\bIndikator(?:\s*\([^)]+\)|\s+pemicu)?:|\bPeringkat TOPSIS|\bUsulan Tindakan:|\bRekomendasi tindak lanjut:|\bStatus rekomendasi|\bDaftar sekolah\b|$))/i
  )
  const indikatorMatch = raw.match(
    /(?:^|[\r\n]|\s)Indikator(?:\s*\([^)]+\)|\s+pemicu)?:\s*([0-9.,]+\s*%?)/i
  )

  if (alasanMatch) {
    const alasanLine = alasanMatch[1].trim()
    const skorMatch = alasanLine.match(/skor kebutuhan\s+([0-9.,]+)/i)
    const leadSentence = alasanLine
      .replace(/\s*Skor kebutuhan\s+[0-9.,]+(?:\s+memenuhi ambang\s+[0-9.,]+)?\.?/i, '')
      .trim()
      .replace(/\.+$/, '')

    const parts = []
    if (indikatorMatch) {
      parts.push(`capaian ${indikatorMatch[1].trim()}`)
    }
    if (skorMatch) {
      parts.push(`skor kebutuhan ${skorMatch[1].trim()}`)
    }

    const base = leadSentence || alasanLine.replace(/\.+$/, '')
    const summary = parts.length > 0 ? `${base} (${parts.join(', ')}).` : `${base}.`
    return humanizeText(summary)
  }

  return humanizeText(
    raw
      .replace(/^ID Rekomendasi:.*$/gim, '')
      .replace(/^ID Temuan:.*$/gim, '')
      .replace(/^Peringkat TOPSIS.*$/gim, '')
      .replace(/^Status rekomendasi analisis:.*$/gim, '')
      .replace(/^Usulan Tindakan:.*$/gim, '')
      .replace(/^Rekomendasi tindak lanjut:.*$/gim, '')
      .replace(/\s+/g, ' ')
      .trim()
  )
}

function formatCardTarget(targetWaktu, tahun) {
  const raw = humanizeText(targetWaktu || '')
  const stripped = raw
    .replace(/\s*\((?:perlu verifikasi(?: instansi)?|menunggu validasi instansi|simulasi teknis)\)/gi, '')
    .replace(/^Tahun\s+(\d{4})$/i, '$1')
    .trim()
  return stripped || (tahun ? String(tahun) : '')
}

export function RecommendationCard({
  item,
  onView,
  onApply,
  onToggleSave,
  onIgnore,
  onRestore,
  isUpdating = false,
  updatingAction = null,
  canManage = false,
}) {
  const getPriorityVariant = (p) => {
    switch (p?.toLowerCase()) {
      case 'tinggi':
        return 'danger'
      case 'sedang':
        return 'warning'
      case 'rendah':
      default:
        return 'success'
    }
  }

  const getStatusBadge = (s) => {
    switch (s?.toLowerCase()) {
      case 'diterapkan':
        return <Badge variant="success">Diterapkan</Badge>
      case 'tersimpan':
        return <Badge variant="info">Tersimpan</Badge>
      case 'diabaikan':
        return <Badge variant="danger">Diabaikan</Badge>
      case 'baru':
      default:
        return <Badge variant="neutral">Baru</Badge>
    }
  }

  const isApplied = item.status === 'diterapkan'
  const isSaved = item.status === 'tersimpan'
  const isIgnored = item.status === 'diabaikan'
  const confidenceDisplay = formatConfidenceDisplay(item.confidence)
  const displayTitle = humanizeText(item.judul)
  const displayDescription = summarizeCardDescription(item.deskripsi)
  const displayImpact = humanizeText(item.dampak)
  const displayLocation = toTitleCaseRegion(item.lokasi)
  const displayTarget = formatCardTarget(item.targetWaktu, item.tahun)
  const displayOpd = humanizeText(item.opd)

  return (
    <Card
      className={cn(
        'border transition-all duration-200 bg-white flex flex-col justify-between',
        isApplied
          ? 'border-emerald-200 shadow-xs ring-1 ring-emerald-500/20'
          : isIgnored
          ? 'border-gray-200 opacity-60 bg-gray-50/50'
          : 'border-gray-200 hover:border-gray-300 hover:shadow-md'
      )}
    >
      <CardContent className="p-5 space-y-4 flex-1 flex flex-col justify-between">
        <div className="space-y-3">
          {/* Header Badges */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-2xs font-semibold text-blue-700 bg-blue-50/80 border border-blue-100 px-2.5 py-0.5 rounded-full">
                {humanizeText(item.kategori || item.sektor || 'Sektoral')}
              </span>
              <Badge variant={getPriorityVariant(item.prioritas)} size="xs">
                Prioritas {item.prioritas}
              </Badge>
            </div>

            <div className="flex items-center gap-2">
              {confidenceDisplay ? (
                <span className="text-2xs text-gray-500 font-medium tabular-nums">
                  {confidenceDisplay.isRank
                    ? confidenceDisplay.value
                    : `${confidenceDisplay.label}: ${confidenceDisplay.value}`}
                </span>
              ) : null}
              {getStatusBadge(item.status)}
            </div>
          </div>

          {/* Title & Description */}
          <div>
            <h3 className="text-sm font-bold text-gray-900 leading-snug tracking-tight mb-1.5">
              {displayTitle}
            </h3>
            <p className="text-xs text-gray-600 leading-relaxed line-clamp-2">
              {displayDescription}
            </p>
          </div>  

          {/* Applied Notice Banner if status is diterapkan */}
          {isApplied && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-xs text-emerald-900 space-y-0.5">
              <div className="flex items-center gap-1.5 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Diterapkan ke Program OPD</span>
              </div>
              {item.catatanAksi && (
                <p className="text-2xs text-emerald-800 leading-relaxed pl-5">
                  {humanizeText(item.catatanAksi)}
                </p>
              )}
            </div>
          )}

          {/* School-level damage preview for Infrastructure recommendations */}
          {Array.isArray(item.detailSekolah) && item.detailSekolah.length > 0 && (
            <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 space-y-1">
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span>{item.detailSekolah.length} sekolah memiliki ruang kelas rusak</span>
                <span className="shrink-0 text-amber-700">
                  Maks {Number(item.detailSekolah[0]?.persen_rusak ?? 0).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%
                </span>
              </div>
              <p className="text-2xs text-amber-800 truncate">
                {item.detailSekolah
                  .slice(0, 3)
                  .map((s) => `${toTitleCaseRegion(s.nama_sekolah)} (${Number(s.persen_rusak ?? 0).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%)`)
                  .join(', ')}
                {item.detailSekolah.length > 3
                  ? ` dan ${item.detailSekolah.length - 3} lainnya`
                  : ''}
              </p>
            </div>
          )}

          {/* Metadata Strip */}
          <div className="pt-3 border-t border-gray-100 space-y-1.5 text-xs text-gray-500">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {item.lokasi && (
                <div className="flex items-center gap-1.5 min-w-0" title={`Wilayah: ${displayLocation}`}>
                  <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span className="truncate">
                    Wilayah: <span className="font-medium text-gray-700">{displayLocation}</span>
                  </span>
                </div>
              )}

              {displayTarget && (
                <div className="flex items-center gap-1.5 shrink-0" title={`Target: ${displayTarget}`}>
                  <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span>
                    Target: <span className="font-medium text-gray-700">{displayTarget}</span>
                  </span>
                </div>
              )}
            </div>

            {displayOpd && (
              <div className="flex items-center gap-1.5 min-w-0" title={`OPD: ${displayOpd}`}>
                <Building2 className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                <span className="truncate">
                  OPD: <span className="font-medium text-gray-700">{displayOpd}</span>
                </span>
              </div>
            )}

            {item.dampak && (
              <div className="flex items-center gap-1.5 min-w-0" title={`Dampak: ${displayImpact}`}>
                <TrendingUp className="w-3.5 h-3.5 text-primary shrink-0" />
                <span className="truncate">
                  Dampak: <span className="font-medium text-gray-700">{displayImpact}</span>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons Footer */}
        <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
          {isIgnored ? (
            <div className="flex items-center justify-between w-full gap-2">
              <span className="text-2xs text-gray-400 italic">
                Kebijakan ini diabaikan
              </span>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={Eye}
                  onClick={() => onView?.(item)}
                  className="text-xs text-gray-600 hover:text-primary rounded-md"
                >
                  Detail
                </Button>

                {canManage && (
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={RotateCcw}
                    onClick={() => onRestore(item)}
                    loading={updatingAction === 'restore'}
                    disabled={isUpdating}
                    className="text-xs text-gray-600 hover:text-gray-900 rounded-md"
                  >
                    Pulihkan
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                {canManage && (
                  <>
                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={Bookmark}
                      onClick={() => onToggleSave(item)}
                      loading={updatingAction === 'save'}
                      disabled={isUpdating || isApplied}
                      className={cn(
                        'text-xs text-gray-600 hover:text-gray-900 rounded-md transition-colors',
                        isSaved && 'text-primary font-semibold bg-blue-50 hover:bg-blue-100'
                      )}
                      title={isSaved ? 'Hapus dari daftar tersimpan' : 'Simpan untuk dipantau'}
                    >
                      {isSaved ? 'Tersimpan' : 'Simpan'}
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      leftIcon={Archive}
                      onClick={() => onIgnore(item)}
                      loading={updatingAction === 'ignore'}
                      disabled={isUpdating || isApplied}
                      className="text-xs text-gray-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                      title="Abaikan rekomendasi ini"
                    >
                      Abaikan
                    </Button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5 ml-auto">
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={Eye}
                  onClick={() => onView?.(item)}
                  className="text-xs text-gray-600 hover:text-primary rounded-md"
                >
                  Detail
                </Button>

                {canManage && (
                  <Button
                    variant={isApplied ? 'secondary' : 'primary'}
                    size="sm"
                    leftIcon={CheckCircle2}
                    onClick={() => onApply(item)}
                    disabled={isUpdating || isApplied}
                    className={cn(
                      'text-xs font-semibold px-3 py-1.5 rounded-lg transition-all duration-150 active:scale-95 shadow-2xs hover:shadow-xs',
                      isApplied
                        ? 'text-emerald-700 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100'
                        : 'bg-primary hover:bg-primary-600 active:bg-primary-700 text-white'
                    )}
                  >
                    {isApplied ? 'Sudah Diterapkan' : 'Terapkan Kebijakan'}
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </CardContent>  
    </Card>
  )
}
