import React, { useState } from 'react'
import { CheckCircle2, Bookmark, ArrowRight } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { useUIStore } from '@/store/useUIStore'
import { recommendationsApi } from '@/api/recommendations'
import {
  formatEnumLabel,
  formatModelBadge,
  humanizeText,
  parsePriorityBreakdown,
} from '@/utils/displayText'

export function InsightSintesisCard({ sintesis }) {
  const { addToast } = useUIStore()
  const [isSending, setIsSending] = useState(false)
  const [isSent, setIsSent] = useState(false)

  const metrikUtama = Array.isArray(sintesis?.metrikUtama) ? sintesis.metrikUtama : []
  const tacticalSteps = Array.isArray(sintesis?.rekomendasiTaktis)
    ? sintesis.rekomendasiTaktis
    : []

  const handleSendToRecommendations = async () => {
    if (!sintesis?.ringkasan) return

    try {
      setIsSending(true)
      await recommendationsApi.create({
        prioritas: 'Tinggi',
        kategori: 'Sosial',
        sektor: 'Lintas Sektor (Pengelompokan & Statistik)',
        lokasi: sintesis?.lokasiUtama || 'Kota Dumai',
        judul: sintesis?.judul || 'Kesimpulan & Rekomendasi Utama Insight',
        deskripsi: sintesis.ringkasan,
        dampak: metrikUtama.map((item) => `${humanizeText(item.label)}: ${humanizeText(item.nilai)}`).join(' · '),
        targetWaktu: 'Triwulan Berjalan',
        opd: 'Bappeda & OPD Terkait Kota Dumai',
        confidence: sintesis?.statusModel || 'ANALITIS_BERSYARAT',
        sumberAnalisis: 'INSIGHT_KMEANS_SEKTORAL',
      })

      setIsSent(true)
      addToast({
        type: 'success',
        title: 'Sintesis Diteruskan ke Rekomendasi',
        message: 'Kesimpulan insight berhasil disimpan ke modul Rekomendasi.',
      })
    } catch {
      addToast({
        type: 'danger',
        title: 'Gagal Meneruskan',
        message: 'Terjadi kendala saat menyimpan ke daftar rekomendasi.',
      })
    } finally {
      setIsSending(false)
    }
  }

  return (
    <Card className="border border-gray-200/90 rounded-2xl bg-white shadow-2xs">
      <CardContent className="p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-gray-100">
          <h2 className="text-sm sm:text-base font-bold text-gray-900">
            {humanizeText(sintesis?.judul) || 'Kesimpulan & Rekomendasi Utama'}
          </h2>
          <Badge variant="neutral" size="xs" className="shrink-0">
            {formatModelBadge(sintesis?.model)}
          </Badge>
        </div>

        <p className="text-xs text-gray-600 leading-relaxed">
          {humanizeText(sintesis?.ringkasan) || 'Memuat ringkasan analisis...'}
        </p>

        {tacticalSteps.length > 0 && (
          <ul className="space-y-2.5 text-xs text-gray-700 pt-1">
            {tacticalSteps.map((step, idx) => {
              const breakdown = parsePriorityBreakdown(step)
              if (breakdown) {
                return (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-primary font-bold mt-0.5">•</span>
                    <div className="space-y-1.5 flex-1">
                      <span className="font-medium text-gray-800">
                        {breakdown.header.replace(/:+$/, '')}:
                      </span>
                      <ol className="space-y-1 pl-1">
                        {breakdown.items.map((item, i) => (
                          <li key={item.name} className="flex flex-wrap items-center gap-x-2 text-xs text-gray-700">
                            <span className="font-semibold text-gray-900">
                              {i + 1}. {item.name}
                            </span>
                            <span className="text-gray-400">·</span>
                            <span>Sektor {formatEnumLabel(item.sector)}</span>
                            <span className="text-gray-400">·</span>
                            <span className="font-mono text-gray-600">skor {item.score}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </li>
                )
              }

              return (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-primary font-bold mt-0.5">•</span>
                  <span className="leading-relaxed">{humanizeText(step)}</span>
                </li>
              )
            })}
          </ul>
        )}

        <div className="pt-3 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-[11px] text-gray-500">
            Status: <span className="font-medium text-gray-700">{formatEnumLabel(sintesis?.statusAnalisis || 'USULAN_BELUM_DIVALIDASI_INSTANSI')}</span>
          </span>

          <Button
            variant={isSent ? 'secondary' : 'primary'}
            size="sm"
            onClick={handleSendToRecommendations}
            loading={isSending}
            disabled={isSent || !sintesis?.ringkasan}
            className="text-xs shrink-0"
            leftIcon={isSent ? CheckCircle2 : Bookmark}
            rightIcon={!isSent ? ArrowRight : null}
          >
            {isSent ? 'Tersimpan di Rekomendasi' : 'Kirim Temuan ke Rekomendasi'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
