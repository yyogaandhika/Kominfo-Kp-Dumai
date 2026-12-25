import React, { Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Users,
  BookOpen,
  TrendingUp,
  AlertTriangle,
  ArrowRight,
  HeartPulse,
  Lightbulb,
  CheckCircle2,
  Share2,
} from 'lucide-react'

import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { dashboardApi, geoApi } from '@/api'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/ErrorState'
import { MapLegend } from '@/components/map/MapLegend'
import {
  ALL_EXECUTIVE_MAP_INDICATOR_KEYS,
  EXECUTIVE_MAP_INDICATORS,
  computeWilayahMetrics,
} from '@/components/map/mapIndicators'
import { cn } from '@/utils/cn'
import { KecamatanTrendChart } from '@/components/charts/KecamatanTrendChart'
import { useNearViewport } from '@/hooks/useNearViewport'
import { humanizeForExecutive, humanizeText, toTitleCaseRegion } from '@/utils/displayText'
import { normalizeSectorSummary } from '@/features/data-table/DataTableKPIs'
import {
  DashboardSectorKpiGrid,
  ExecutiveDashboardView,
  LazyAreaTrendChart,
  LazyMapChoropleth,
  SectorSummaryOverview,
} from './ExecutiveDashboardView'

const recIcons = [Users, BookOpen, HeartPulse]

const getPriorityBadgeClasses = (kategori, rank) => {
  const kat = String(kategori || '').toLowerCase()
  if (kat === 'tinggi' || rank === 1 || rank === 2) {
    return 'border-rose-200 bg-rose-50 text-rose-700'
  }
  if (kat === 'sedang' || (rank >= 3 && rank <= 5)) {
    return 'border-amber-200 bg-amber-50 text-amber-800'
  }
  return 'border-emerald-200 bg-emerald-50 text-emerald-700'
}

export function DashboardPage() {
  const { user } = useAuthStore()
  const { addToast, globalYear } = useUIStore()
  const isViewer = user?.role === 'viewer'
  const selectedYear = globalYear
  const activeMapCatalog = EXECUTIVE_MAP_INDICATORS
  const allActiveMapKeys = ALL_EXECUTIVE_MAP_INDICATOR_KEYS

  const [selectedKecamatanId, setSelectedKecamatanId] = useState(null)
  const [selectedMapIndicators, setSelectedMapIndicators] = useState(ALL_EXECUTIVE_MAP_INDICATOR_KEYS)
  const [showExecutiveMapDetails, setShowExecutiveMapDetails] = useState(false)
  const [mapSectionRef, shouldLoadMap] = useNearViewport('250px')

  const isAllMapIndicators = selectedMapIndicators.length === allActiveMapKeys.length

  const handleToggleAllMapIndicators = () => {
    setSelectedMapIndicators((prev) =>
      prev.length === allActiveMapKeys.length ? [] : allActiveMapKeys
    )
  }

  const handleToggleMapIndicator = (key) => {
    setSelectedMapIndicators((prev) => {
      if (prev.includes(key)) {
        return prev.filter((k) => k !== key)
      }
      return allActiveMapKeys.filter((k) => k === key || prev.includes(k))
    })
  }

  // Queries (terhubung ke Tahun Global)
  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary', selectedYear],
    queryFn: () => dashboardApi.getSummary({ tahun: selectedYear }),
  })

  const trendQuery = useQuery({
    queryKey: ['dashboard-trend', selectedYear],
    queryFn: () => dashboardApi.getTrend({ tahun: selectedYear }),
  })

  const correlationQuery = useQuery({
    queryKey: ['dashboard-correlation', selectedYear],
    queryFn: () => dashboardApi.getCorrelation({ tahun: selectedYear }),
    enabled: !isViewer,
  })

  const topInsightQuery = useQuery({
    queryKey: ['dashboard-top-insight', selectedYear],
    queryFn: () => dashboardApi.getTopInsight({ tahun: selectedYear }),
  })

  const recommendationsQuery = useQuery({
    queryKey: ['dashboard-recommendations', selectedYear],
    queryFn: () => dashboardApi.getRecommendations({ tahun: selectedYear }),
  })

  const mapDataQuery = useQuery({
    queryKey: ['dashboard-map', selectedYear],
    queryFn: () => dashboardApi.getMapData({ tahun: selectedYear }),
    enabled: shouldLoadMap,
  })

  const geoQuery = useQuery({
    queryKey: ['geo-kecamatan'],
    queryFn: geoApi.getKecamatanGeoJson,
    staleTime: Infinity,
    enabled: shouldLoadMap,
  })

  const povertyTrendData = useMemo(() => {
    const pData = trendQuery.data?.poverty_by_kecamatan
    const years = pData?.years || []
    const kecList = pData?.kecamatan || []
    if (years.length === 0 || kecList.length === 0) return null

    const targetIdx = years.includes(String(selectedYear))
      ? years.indexOf(String(selectedYear))
      : years.length - 1
    const activeYr = years[targetIdx]
    const prevIdx = targetIdx > 0 ? targetIdx - 1 : null

    const sidebarRows = kecList
      .map((k) => {
        const currVal = Number(k.data?.[targetIdx] ?? 0)
        const prevVal = prevIdx !== null ? Number(k.data?.[prevIdx] ?? 0) : null
        return {
          nama: toTitleCaseRegion(k.nama),
          color: k.color,
          count: currVal,
          diff: prevVal !== null ? currVal - prevVal : null,
        }
      })
      .sort((a, b) => b.count - a.count)

    const totalActive = sidebarRows.reduce((s, r) => s + r.count, 0)

    return {
      chartData: {
        years,
        series: kecList.map((k) => ({
          name: `Kec. ${toTitleCaseRegion(k.nama)}`,
          data: k.data,
          color: k.color,
        })),
      },
      activeYr,
      prevYr: prevIdx !== null ? years[prevIdx] : null,
      sidebarRows,
      totalActive,
    }
  }, [trendQuery.data, selectedYear])

  const existingDataSummary = useMemo(
    () => normalizeSectorSummary(summaryQuery.data),
    [summaryQuery.data]
  )

  const handleRetryQuery = async (refetchFn, label) => {
    const result = await refetchFn()
    if (result?.isError) {
      addToast({
        type: 'danger',
        title: `Gagal Memuat ${label}`,
        message: 'Terjadi kendala saat mengambil data dari server.',
      })
      return
    }
    addToast({
      type: 'success',
      title: `${label} Berhasil Dimuat`,
      message: `Data ${label.toLowerCase()} telah diperbarui.`,
    })
  }

  const handleRetryMap = async () => {
    const [geoResult, mapResult] = await Promise.all([
      geoQuery.refetch(),
      mapDataQuery.refetch(),
    ])
    if (geoResult?.isError || mapResult?.isError) {
      addToast({
        type: 'danger',
        title: 'Gagal Memuat Peta',
        message: 'Batas wilayah atau data spasial Kota Dumai belum dapat dimuat.',
      })
      return
    }
    addToast({
      type: 'success',
      title: 'Peta Berhasil Dimuat',
      message: `Peta sebaran indikator tahun ${selectedYear} telah diperbarui.`,
    })
  }

  if (isViewer) {
    return (
      <ExecutiveDashboardView
        user={user}
        selectedYear={selectedYear}
        summaryQuery={summaryQuery}
        trendQuery={trendQuery}
        topInsightQuery={topInsightQuery}
        recommendationsQuery={recommendationsQuery}
        mapDataQuery={mapDataQuery}
        geoQuery={geoQuery}
        povertyTrendData={povertyTrendData}
        existingDataSummary={existingDataSummary}
        activeMapCatalog={activeMapCatalog}
        selectedMapIndicators={selectedMapIndicators}
        isAllMapIndicators={isAllMapIndicators}
        selectedKecamatanId={selectedKecamatanId}
        setSelectedKecamatanId={setSelectedKecamatanId}
        showExecutiveMapDetails={showExecutiveMapDetails}
        setShowExecutiveMapDetails={setShowExecutiveMapDetails}
        mapSectionRef={mapSectionRef}
        shouldLoadMap={shouldLoadMap}
        recIcons={recIcons}
        getPriorityBadgeClasses={getPriorityBadgeClasses}
        onToggleMapIndicator={handleToggleMapIndicator}
        onToggleAllMapIndicators={handleToggleAllMapIndicators}
        onRetryQuery={handleRetryQuery}
        onRetryMap={handleRetryMap}
      />
    )
  }

  return (
    <div className="space-y-6">
      {/* 1. Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#2160A6] via-[#1B4F8B] to-[#163F70] text-white p-6 sm:p-8 shadow-lg">
        <div
          aria-hidden="true"
          className="absolute right-0 top-0 -mt-8 -mr-8 w-64 h-64 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(255,255,255,0.14) 0%, transparent 70%)' }}
        />
        <div
          aria-hidden="true"
          className="absolute left-1/3 bottom-0 -mb-10 w-48 h-48 rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(147,197,253,0.14) 0%, transparent 70%)' }}
        />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/15 text-white text-xs font-medium mb-3 backdrop-blur-xs">
              <span>
                Pemerintah Kota Dumai
                {summaryQuery.data?.tahun ? ` · Periode ${summaryQuery.data.tahun}` : ''}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mb-2">
              Selamat Datang, {user?.name || 'Admin'}
            </h1>
            <p className="text-sm text-blue-100/95 leading-relaxed">
              Dasbor SI TUAH menyajikan ringkasan kondisi kemiskinan, penyaluran bantuan sosial, pendidikan, tenaga kerja, dan fasilitas kesehatan di Kota Dumai.
            </p>
          </div>

          <div className="shrink-0 bg-white/10 backdrop-blur-md px-5 py-3.5 rounded-xl border border-white/15 self-start md:self-center">
            <p className="text-xs font-semibold text-white tracking-wide">
              Data akurat, kebijakan tepat
            </p>
            <p className="text-xs text-blue-100/80 mt-0.5">
              Diskominfo dan Bappeda Kota Dumai
            </p>
          </div>
        </div>
      </div>

      {/* 2. 4 Kartu KPI per Sektor */}
      <DashboardSectorKpiGrid
        summaryQuery={summaryQuery}
        sectorSummary={existingDataSummary}
        onRetryQuery={handleRetryQuery}
      />

      {/* 3. Baris Grafik Tren per Kecamatan, Korelasi Indikator (khusus Admin & Operator), dan Rangkuman Data Eksisting */}
      <div className="space-y-6">
        {/* Grafik Tren Kemiskinan per Kecamatan Lebar Penuh */}
        <Card className="w-full flex flex-col">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-rose-600" />
                <CardTitle>Tren Kemiskinan per Kecamatan Kota Dumai</CardTitle>
              </div>
              <p className="text-xs text-gray-600 mt-0.5">
                Jumlah warga kurang mampu per kecamatan dari tahun ke tahun berdasarkan data resmi Kota Dumai.
              </p>
            </div>
            <span className="text-xs font-medium text-gray-600 bg-gray-100 px-2.5 py-1 rounded-md self-start sm:self-center tabular-nums">
              {povertyTrendData?.chartData?.years?.length
                ? `${povertyTrendData.chartData.years[0]}–${povertyTrendData.chartData.years[povertyTrendData.chartData.years.length - 1]} • 7 Kecamatan`
                : `Periode ${selectedYear} • Kota Dumai`}
            </span>
          </CardHeader>
          <CardContent className="p-5 flex flex-col md:flex-row gap-6 items-stretch">
            {trendQuery.isLoading ? (
              <div className="flex-1 py-6">
                <Skeleton className="h-56 w-full" />
              </div>
            ) : (
              <>
                <div className="flex-1 min-w-0">
                  {trendQuery.data?.poverty_by_kecamatan ? (
                    <KecamatanTrendChart
                      data={trendQuery.data.poverty_by_kecamatan}
                      activeYear={povertyTrendData?.activeYr || selectedYear}
                    />
                  ) : (
                    <Suspense fallback={<Skeleton className="h-[280px] w-full rounded-xl" />}>
                      <LazyAreaTrendChart data={trendQuery.data} height={280} />
                    </Suspense>
                  )}
                </div>

                {/* Ringkasan per Kecamatan (di Samping Grafik) */}
                <div className="w-full md:w-80 shrink-0 rounded-xl bg-[#f3f6fc] p-4 flex flex-col justify-between space-y-3 border border-blue-100/70">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                        <TrendingUp className="w-3.5 h-3.5 text-primary" />
                        Per Kecamatan ({povertyTrendData?.activeYr || selectedYear})
                      </h4>
                      {povertyTrendData && (
                        <span className="text-xs font-bold text-primary font-mono tabular-nums">
                          {povertyTrendData.totalActive.toLocaleString('id-ID')} jiwa
                        </span>
                      )}
                    </div>
                    {povertyTrendData?.sidebarRows?.length ? (
                      <div className="space-y-1.5 pt-1">
                        {povertyTrendData.sidebarRows.map((row) => (
                          <div
                            key={row.nama}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-gray-100 text-sm"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: row.color }}
                              />
                              <span className="font-semibold text-gray-700 truncate text-xs sm:text-sm">
                                Kec. {row.nama}
                              </span>
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              <span className="font-bold text-gray-900 font-mono text-xs sm:text-sm">
                                {row.count.toLocaleString('id-ID')} jiwa
                              </span>
                              {row.diff !== null && (
                                <span
                                  className={`ml-1.5 text-xs font-semibold font-mono tabular-nums ${
                                    row.diff < 0
                                      ? 'text-emerald-600'
                                      : row.diff > 0
                                      ? 'text-rose-600'
                                      : 'text-gray-400'
                                  }`}
                                >
                                  {row.diff < 0
                                    ? `↓${Math.abs(row.diff).toLocaleString('id-ID')}`
                                    : row.diff > 0
                                    ? `↑${row.diff.toLocaleString('id-ID')}`
                                    : '0'}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-gray-600 leading-relaxed">
                        Grafik di samping merangkum perkembangan data utama per wilayah Kota Dumai.
                      </p>
                    )}
                  </div>
                  <p className="text-xs text-gray-600 border-t border-blue-100 pt-2">
                    {povertyTrendData?.prevYr
                      ? `Angka panah menunjukkan selisih jiwa dibanding tahun ${povertyTrendData.prevYr}.`
                      : 'Satuan pada grafik menunjukkan jumlah warga (jiwa).'}
                  </p>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Tabel Korelasi Indikator (Khusus Admin & Operator; disembunyikan pada Viewer) */}
        {!isViewer && (
          <Card className="w-full flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-primary" />
                <CardTitle>Korelasi Indikator</CardTitle>
              </div>
              <span className="text-xs text-gray-500">Kaitan terhadap Kemiskinan</span>
            </CardHeader>
            <CardContent className="p-5">
              {correlationQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : correlationQuery.isError ? (
                <ErrorState onRetry={() => handleRetryQuery(correlationQuery.refetch, 'Korelasi Indikator')} />
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  <div className="lg:col-span-8 overflow-hidden rounded-lg border border-gray-100">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#f3f6fc] text-gray-700 font-semibold border-b border-gray-100 text-xs">
                        <tr>
                          <th className="px-3.5 py-2.5">Indikator</th>
                          <th className="px-3.5 py-2.5 text-right">Nilai Kaitan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50 font-medium">
                        {correlationQuery.data?.matrix?.map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/50">
                            <td className="px-3.5 py-2.5 text-gray-700">{humanizeForExecutive(row.variable)}</td>
                            <td
                              className={`px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold ${
                                String(row.score).startsWith('+')
                                  ? 'text-rose-600'
                                  : 'text-blue-600'
                              }`}
                            >
                              {row.score}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {correlationQuery.data?.highest && (
                    <div className="lg:col-span-4 p-4 rounded-xl bg-[#f3f6fc] border border-blue-100/70 flex flex-col justify-center text-center">
                      <span className="text-xs font-medium text-gray-600">
                        Kaitan paling menonjol
                      </span>
                      <span className="font-bold text-gray-900 text-sm mt-2 leading-tight">
                        {humanizeForExecutive(correlationQuery.data.highest.variable)}
                      </span>
                      <span className="text-lg font-extrabold text-[#cd3537] font-mono tabular-nums mt-1">
                        {correlationQuery.data.highest.score}
                      </span>
                      <p className="text-xs text-gray-600 leading-relaxed mt-2">
                        {humanizeForExecutive(correlationQuery.data.highest.description)}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Grafik & Rangkuman Data Eksisting per Sektor */}
        <SectorSummaryOverview
          selectedYear={selectedYear}
          isLoading={summaryQuery.isLoading}
          sectorSummary={existingDataSummary}
        />
      </div>

      {/* 4. Top Insight Card */}
      {topInsightQuery.isLoading ? (
        <Skeleton className="h-24 w-full rounded-card" />
      ) : topInsightQuery.data ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-primary" />
              <CardTitle>
                {humanizeForExecutive(topInsightQuery.data.title) || 'Sorotan Utama'}
              </CardTitle>
            </div>
            <Link
              to="/insight"
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 shrink-0"
            >
              <span>Lihat Rincian Kelompok</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-5">
            <div className="p-4 rounded-xl bg-[#f3f6fc] flex items-start sm:items-center gap-4">
              <div className="w-11 h-11 rounded-xl bg-primary text-white flex items-center justify-center shrink-0 shadow-sm">
                <AlertTriangle className="w-5 h-5 text-white" />
              </div>
              <p className="text-sm font-medium text-gray-900 leading-relaxed">
                {humanizeForExecutive(topInsightQuery.data.text)}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* 5. Rekomendasi (3 Kartu Bernomor dalam Card) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <CardTitle>Rekomendasi Utama</CardTitle>
          </div>
          <Link
            to="/rekomendasi"
            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
          >
            <span>Lihat Semua Rekomendasi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </CardHeader>
        <CardContent className="p-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {recommendationsQuery.isLoading
              ? Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="p-4 rounded-xl bg-[#f3f6fc]">
                    <Skeleton className="h-6 w-8 mb-3" />
                    <Skeleton className="h-5 w-3/4 mb-2" />
                    <Skeleton className="h-12 w-full" />
                  </div>
                ))
              : recommendationsQuery.data?.map((rec, idx) => {
                  const Icon = recIcons[idx % recIcons.length] || Users
                  const rankNum = rec.number || idx + 1
                  const priorityLabel = rec.prioritas || (idx === 0 ? 'Prioritas Utama' : `Prioritas #${rankNum}`)
                  const sectorLabel = rec.sektor || rec.kategori || ['Ekonomi & Sosial', 'Pendidikan', 'Kesehatan'][idx % 3]
                  return (
                    <Link
                      key={rec.number || idx}
                      to="/rekomendasi"
                      className="group focus:outline-none"
                    >
                      <div className="p-5 h-full rounded-xl bg-[#f3f6fc] hover:bg-blue-50/90 border border-blue-100/60 flex flex-col justify-between transition-all duration-200">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2.5">
                              <span className="w-7 h-7 rounded-full bg-white text-gray-900 text-xs font-bold tabular-nums flex items-center justify-center shadow-2xs">
                                {rankNum}
                              </span>
                              <div className="w-8 h-8 rounded-lg bg-white text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors">
                                <Icon className="w-4 h-4" />
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${
                                  idx === 0
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {priorityLabel}
                              </span>
                              <span className="inline-flex items-center rounded-full border border-blue-200 bg-white px-2 py-0.5 text-xs font-medium text-gray-700">
                                {humanizeForExecutive(sectorLabel)}
                              </span>
                            </div>
                          </div>
                          <h4 className="text-sm font-semibold text-gray-900 group-hover:text-primary transition-colors leading-snug">
                            {humanizeForExecutive(rec.title)}
                          </h4>
                          <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                            {humanizeForExecutive(rec.description)}
                          </p>
                        </div>
                      </div>
                    </Link>
                  )
                })}
          </div>
        </CardContent>
      </Card>

      {/* 6. Peta Wilayah */}
      <div ref={mapSectionRef}>
        <Card className="overflow-hidden">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-gray-100 gap-3">
          <div>
            <CardTitle className="text-base sm:text-lg">
              Peta Sebaran Data Utama per Kecamatan
            </CardTitle>
            <p className="text-xs text-gray-600 mt-0.5">
              Sebaran jumlah penerima bansos, warga belum bekerja, sekolah, dan fasilitas kesehatan di 7 kecamatan Kota Dumai.
            </p>
          </div>

          <span className="text-xs font-semibold text-primary bg-blue-50 border border-blue-100 px-3 py-1 rounded-lg self-start sm:self-center">
            Tahun {selectedYear}
          </span>
        </CardHeader>

        <CardContent className="p-4 sm:p-5 space-y-4">
          {!shouldLoadMap || mapDataQuery.isLoading || geoQuery.isLoading ? (
            <div className="h-[460px] w-full flex flex-col items-center justify-center bg-slate-50 rounded-xl space-y-3">
              <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
              <p className="text-xs text-gray-500 font-medium">Memuat peta wilayah Kota Dumai...</p>
            </div>
          ) : mapDataQuery.isError || geoQuery.isError ? (
            <div className="h-[460px] flex items-center justify-center">
              <ErrorState
                message="Gagal memuat batas wilayah atau data spasial Kota Dumai."
                onRetry={handleRetryMap}
              />
            </div>
          ) : (
            (() => {
              const rawWilayah = mapDataQuery.data?.wilayah || []
              const enrichedWilayah = computeWilayahMetrics(
                rawWilayah,
                selectedMapIndicators,
                activeMapCatalog
              )
              const sortedWilayah = [...enrichedWilayah].sort(
                (a, b) => (a.computedRank ?? 99) - (b.computedRank ?? 99)
              )
              const detailWilayah =
                (selectedKecamatanId &&
                  enrichedWilayah.find(
                    (w) =>
                      (w.id || w.nama || '').toLowerCase().replace(/\s+/g, '-') ===
                      selectedKecamatanId
                  )) ||
                sortedWilayah[0] ||
                null

              return (
                <>
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                    <div className="lg:col-span-8 flex flex-col">
                      <Suspense fallback={<Skeleton className="h-[460px] flex-1 w-full rounded-xl" />}>
                        <LazyMapChoropleth
                          geojson={geoQuery.data}
                          wilayahData={rawWilayah}
                          selectedYear={selectedYear}
                          selectedId={selectedKecamatanId}
                          selectedIndicators={selectedMapIndicators}
                          indicators={activeMapCatalog}
                          onToggleIndicator={handleToggleMapIndicator}
                          onToggleAllIndicators={handleToggleAllMapIndicators}
                          onSelectKecamatan={(wil) =>
                            setSelectedKecamatanId(wil ? wil.id : null)
                          }
                          height="460px"
                        />
                      </Suspense>
                    </div>
                    <div className="lg:col-span-4 flex flex-col">
                      <MapLegend
                        wilayahList={rawWilayah}
                        selectedId={selectedKecamatanId}
                        selectedIndicators={selectedMapIndicators}
                        indicators={activeMapCatalog}
                        onSelectKecamatan={(wil) =>
                          setSelectedKecamatanId(wil ? wil.id : null)
                        }
                      />
                    </div>
                  </div>

                  {/* Detail Peta untuk Wilayah Terpilih (dapat diperluas untuk Pimpinan) */}
                  {detailWilayah && (
                    <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-gray-900">
                              Ringkasan Data: Kecamatan {toTitleCaseRegion(detailWilayah.nama)}
                            </h4>
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${getPriorityBadgeClasses(
                                detailWilayah.computedKategori ?? detailWilayah.kategori,
                                detailWilayah.computedRank ?? detailWilayah.prioritas
                              )}`}
                            >
                              Peringkat {detailWilayah.computedRank ?? detailWilayah.prioritas} ·{' '}
                              {humanizeText(detailWilayah.computedKategori ?? detailWilayah.kategori)}
                            </span>
                          </div>
                          <p className="text-xs text-gray-600 mt-0.5">
                            {selectedKecamatanId
                              ? 'Menampilkan data untuk kecamatan yang dipilih.'
                              : 'Menampilkan kecamatan urutan pertama. Klik kecamatan lain di peta untuk mengganti.'}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          {selectedKecamatanId && (
                            <button
                              type="button"
                              onClick={() => setSelectedKecamatanId(null)}
                              className="text-xs font-medium text-primary hover:underline"
                            >
                              Reset Pilihan Wilayah
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          {activeMapCatalog.map((ind) => {
                            const isHighlighted =
                              !isAllMapIndicators && selectedMapIndicators.includes(ind.key)
                            const rows = ind.getDetails(detailWilayah)
                            return (
                              <div
                                key={ind.key}
                                className={cn(
                                  'rounded-lg border p-3 bg-white transition-colors',
                                  isHighlighted
                                    ? 'border-blue-300 ring-1 ring-blue-100'
                                    : 'border-slate-200/80'
                                )}
                              >
                                {ind.sectorLabel && (
                                  <div className="text-[10px] font-bold uppercase tracking-wide text-primary/80 mb-0.5">
                                    {ind.sectorLabel}
                                  </div>
                                )}
                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                  <span
                                    className={cn(
                                      'text-xs font-bold',
                                      isHighlighted ? 'text-primary' : 'text-gray-900'
                                    )}
                                  >
                                    {ind.label}
                                  </span>
                                  {isHighlighted && (
                                    <span className="text-xs font-semibold text-primary bg-blue-50 px-2 py-0.5 rounded">
                                      Aktif
                                    </span>
                                  )}
                                </div>
                                <div className="space-y-1">
                                  {rows.map((row) => (
                                    <div
                                      key={row.label}
                                      className="flex items-baseline justify-between gap-2 text-xs"
                                    >
                                      <span className="text-gray-500 shrink-0">
                                        {row.label}:
                                      </span>
                                      <span className="font-semibold text-gray-800 text-right tabular-nums">
                                        {row.value}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                    </div>
                  )}
                </>
              )
            })()
          )}
        </CardContent>
      </Card>
      </div>

      {/* 7. Ringkasan Analisis Wilayah (Disembunyikan untuk semua peran) */}
    </div>
  )
}
