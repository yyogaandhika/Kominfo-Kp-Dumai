import React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BrainCircuit,
  MapPin,
  ClipboardCheck,
  AlertTriangle,
  ArrowRight,
  Info,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { mlAnalysisApi } from '@/api'
import { useUIStore } from '@/store/useUIStore'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/ErrorState'
import { toTitleCaseRegion } from '@/utils/displayText'

const formatNumber = (value) =>
  Number(value || 0).toLocaleString('id-ID')

export function MLSummaryCard({ tahun = '2026' }) {
  const { addToast } = useUIStore()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['ml-analysis-overview', tahun],
    queryFn: () => mlAnalysisApi.getOverview(tahun ? { tahun } : {}),
    staleTime: 1000 * 60 * 5,
  })

  const handleRetry = async () => {
    const result = await refetch()
    if (result.isError || !result.data?.success) {
      addToast({
        type: 'danger',
        title: 'Gagal Memuat Ringkasan',
        message: 'Ringkasan hasil analisis wilayah masih belum dapat dimuat.',
      })
      return
    }
    addToast({
      type: 'success',
      title: 'Ringkasan Dimuat',
      message: `Ringkasan analisis wilayah tahun ${result.data?.tahun || tahun} berhasil diperbarui.`,
    })
  }

  if (isLoading) {
    return (
      <Card className="p-5 space-y-3">
        <Skeleton className="h-5 w-48" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-20 w-full" />
          ))}
        </div>
      </Card>
    )
  }

  if (isError || !data?.success) {
    return (
      <Card className="p-5">
        <ErrorState
          message="Ringkasan hasil analisis wilayah belum dapat dimuat."
          onRetry={handleRetry}
        />
      </Card>
    )
  }

  const summary = data.ringkasan || {}
  const distribution = summary.distribusi_cluster || {}

  const metrics = [
    {
      label: 'Kelurahan Dianalisis',
      value: formatNumber(summary.jumlah_kelurahan),
      icon: MapPin,
      color: 'bg-blue-50 text-blue-600',
    },
    {
      label: 'Prioritas Utama',
      value: toTitleCaseRegion(summary.prioritas_pertama) || '-',
      icon: BrainCircuit,
      color: 'bg-violet-50 text-violet-600',
    },
    {
      label: 'Rekomendasi Program',
      value: formatNumber(summary.jumlah_rekomendasi_rule),
      icon: ClipboardCheck,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Indikator Ekstrem',
      value: formatNumber(summary.jumlah_kelurahan_outlier),
      icon: AlertTriangle,
      color: 'bg-amber-50 text-amber-600',
    },
  ]

  const totalCluster =
    Number(distribution.C1 || 0) + Number(distribution.C2 || 0)

  const c1Percentage = totalCluster
    ? (Number(distribution.C1 || 0) / totalCluster) * 100
    : 0

  const c2Percentage = totalCluster
    ? (Number(distribution.C2 || 0) / totalCluster) * 100
    : 0

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-gray-100">
        <div>
          <div className="flex items-center gap-2">
            <BrainCircuit className="w-4 h-4 text-primary" />
            <CardTitle>Ringkasan Analisis Wilayah</CardTitle>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Pengelompokan kelurahan, pemeringkatan prioritas, dan usulan program tahun {data.tahun || tahun}
          </p>
        </div>

        <Link
          to="/analisis-data"
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
        >
          Detail 12 Pertanyaan Analisis
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </CardHeader>

      <CardContent className="p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {metrics.map((item) => {
            const Icon = item.icon

            return (
              <div
                key={item.label}
                className="rounded-xl border border-gray-100 bg-white p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] text-gray-500 font-medium">
                    {item.label}
                  </p>
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <p
                  className={
                    String(item.value || '').length > 14
                      ? 'text-base font-bold text-gray-900 mt-2 leading-snug break-words'
                      : 'text-xl font-bold text-gray-900 mt-2 leading-snug break-words'
                  }
                >
                  {item.value}
                </p>
              </div>
            )
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-xl border border-gray-100 p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-semibold text-gray-800">
                Distribusi Klasterisasi (12 Indikator Multisektor)
              </h4>
              <span className="text-[10px] text-gray-400">
                {formatNumber(totalCluster)} kelurahan
              </span>
            </div>

            <div className="flex h-3 w-full overflow-hidden rounded-full bg-gray-100">
              <div
                className="bg-blue-500 transition-all"
                style={{ width: `${c1Percentage}%` }}
              />
              <div
                className="bg-violet-500 transition-all"
                style={{ width: `${c2Percentage}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 mt-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs text-gray-600">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                  Klaster 1
                </span>
                <strong className="text-sm text-gray-900">
                  {formatNumber(distribution.C1)}
                </strong>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs text-gray-600">
                  <span className="w-2.5 h-2.5 rounded-full bg-violet-500" />
                  Klaster 2
                </span>
                <strong className="text-sm text-gray-900">
                  {formatNumber(distribution.C2)}
                </strong>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-gray-800">
                Deteksi Indikator Ekstrem
              </h4>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>

            <p className="text-2xl font-bold text-gray-900 mt-2">
              {formatNumber(summary.jumlah_flag_outlier)}
              <span className="text-xs font-medium text-gray-500 ml-2">
                temuan menonjol
              </span>
            </p>

            <p className="text-xs text-gray-600 mt-1">
              Terdapat {formatNumber(summary.jumlah_kelurahan_outlier)} kelurahan
              dengan nilai indikator berbeda jauh dari rata-rata kota dan perlu peninjauan instansi.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-lg bg-blue-50 border border-blue-100 p-3">
          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] font-semibold text-blue-800">
              Status: Menunggu validasi instansi
            </p>
            <p className="text-[11px] text-blue-700 mt-0.5 leading-relaxed">
              Klaster 1 dan Klaster 2 mengelompokkan kemiripan karakteristik 12 indikator multisektor,
              sedangkan urutan prioritas dihitung berdasarkan metode pembobotan wilayah.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
