import React, { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Download, ChevronDown, ChevronUp, AlertTriangle, Layers, Printer } from 'lucide-react'
import { LazyBarChart } from '@/components/charts/LazyBarChart'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardContent } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { insightsApi } from '@/api/insights'
import { InsightSectorBreakdown } from './InsightSectorBreakdown'
import {
  formatModelBadge,
  humanizeForExecutive,
  humanizeText,
  toTitleCaseRegion,
} from '@/utils/displayText'

const formatDec = (value, digits = 3) =>
  Number(value ?? 0).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })

export function InsightPage() {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const { addToast, globalYear, setGlobalYear } = useUIStore()
  const isViewer = user?.role === 'viewer'
  const roleBadgeLabel = isViewer
    ? 'Tampilan Pimpinan'
    : user?.role === 'admin'
    ? 'Admin'
    : 'Operator'
  const [selectedCategory, setSelectedCategory] = useState('Semua Kategori')
  const selectedYear = globalYear
  const setSelectedYear = setGlobalYear
  const [clusterFilter, setClusterFilter] = useState('SEMUA')
  const [showDetails, setShowDetails] = useState(() => !isViewer)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  const {
    data: insightsData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['insights', selectedCategory, selectedYear],
    queryFn: () =>
      insightsApi.getInsights({
        kategori: selectedCategory,
        tahun: selectedYear,
      }),
    retry: false,
    refetchOnWindowFocus: false,
  })

  const availableYears = insightsData?.tahun_tersedia?.length
    ? [...insightsData.tahun_tersedia].sort((a, b) => Number(b) - Number(a))
    : [2026, 2025, 2024, 2023]

  const isC1Row = (row) => row?.cluster === 'C1' || row?.kode_cluster === 'C01'

  const filteredKelurahan = useMemo(() => {
    const list = insightsData?.daftar_kelurahan || []
    if (clusterFilter === 'OUTLIER') return list.filter((item) => item.is_outlier)
    if (clusterFilter === 'TOP10') return list.filter((item) => item.masuk_top_10)
    if (clusterFilter === 'C1') return list.filter((item) => isC1Row(item))
    if (clusterFilter === 'C2') return list.filter((item) => !isC1Row(item))
    return list
  }, [insightsData, clusterFilter])

  const getKecamatanPriorityMeta = (row) => {
    const val = Number(row?.avgRataRata ?? 0)
    const rank = Number(row?.priorityRank ?? 99)
    if (rank <= 2 || val >= 0.39) {
      return { label: 'Perhatian Sangat Tinggi', variant: 'danger' }
    }
    if (rank === 3 || val >= 0.33) {
      return { label: 'Perlu Perhatian', variant: 'warning' }
    }
    return { label: 'Kondisi Stabil', variant: 'success' }
  }

  const getKelurahanPriorityMeta = (row, isC1 = false, isTop10 = false) => {
    const val = Number(row?.indikator?.skor_kebutuhan_multisektor ?? 0)
    const rank = Number(row?.peringkat_topsis ?? 99)
    if ((isTop10 && rank <= 3) || val >= 0.6) {
      return { label: 'Perhatian Sangat Tinggi', variant: 'danger' }
    }
    if (isTop10 || isC1 || val >= 0.45) {
      return { label: 'Perlu Perhatian', variant: 'warning' }
    }
    return { label: 'Kondisi Stabil', variant: 'success' }
  }

  // Rincian Cluster 1 & 2 dan ringkasan per Kecamatan untuk mode Pimpinan & Admin
  const executiveClusterDetails = useMemo(() => {
    const profiles = insightsData?.profil_cluster || []
    const list = insightsData?.daftar_kelurahan || []
    const c1Prof = profiles.find((p) => p.cluster === 'C1') || {}
    const c2Prof = profiles.find((p) => p.cluster === 'C2') || {}

    const kecMap = new Map()
    list.forEach((row) => {
      const kec = row.kecamatan || 'LAINNYA'
      if (!kecMap.has(kec)) {
        kecMap.set(kec, {
          kecamatan: kec,
          c1: 0,
          c2: 0,
          sectors: {},
          pendSum: 0,
          kesSum: 0,
          ekoSum: 0,
          sosSum: 0,
          multiSum: 0,
          scoreCount: 0,
          multiCount: 0,
        })
      }
      const entry = kecMap.get(kec)
      if (isC1Row(row)) entry.c1 += 1
      else entry.c2 += 1
      if (row.sektor_dominan) {
        entry.sectors[row.sektor_dominan] = (entry.sectors[row.sektor_dominan] || 0) + 1
      }

      const ind = row.indikator || {}
      const pend = Number(ind.skor_kebutuhan_pendidikan)
      const kes = Number(ind.skor_kebutuhan_kesehatan)
      const eko = Number(ind.skor_kebutuhan_ekonomi)
      const sos = Number(ind.skor_kebutuhan_sosial)
      const multi = Number(ind.skor_kebutuhan_multisektor)

      const hasSectorScores =
        Number.isFinite(pend) ||
        Number.isFinite(kes) ||
        Number.isFinite(eko) ||
        Number.isFinite(sos)

      if (hasSectorScores) {
        const pVal = Number.isFinite(pend) ? pend : 0
        const kVal = Number.isFinite(kes) ? kes : 0
        const eVal = Number.isFinite(eko) ? eko : 0
        const sVal = Number.isFinite(sos) ? sos : 0
        entry.pendSum += pVal
        entry.kesSum += kVal
        entry.ekoSum += eVal
        entry.sosSum += sVal
        entry.scoreCount += 1
        entry.multiSum += Number.isFinite(multi) ? multi : (pVal + kVal + eVal + sVal) / 4
        entry.multiCount += 1
      } else if (Number.isFinite(multi)) {
        entry.multiSum += multi
        entry.multiCount += 1
      }
    })

    const kecamatanRows = Array.from(kecMap.values())
      .map((entry) => {
        const avgPendidikan = entry.scoreCount > 0 ? entry.pendSum / entry.scoreCount : 0
        const avgKesehatan = entry.scoreCount > 0 ? entry.kesSum / entry.scoreCount : 0
        const avgEkonomi = entry.scoreCount > 0 ? entry.ekoSum / entry.scoreCount : 0
        const avgSosial = entry.scoreCount > 0 ? entry.sosSum / entry.scoreCount : 0
        const avgRataRata =
          entry.multiCount > 0
            ? entry.multiSum / entry.multiCount
            : (avgPendidikan + avgKesehatan + avgEkonomi + avgSosial) / 4

        const topSecFromCount = Object.entries(entry.sectors).sort((a, b) => b[1] - a[1])[0]?.[0]
        const topSecFromScore = [
          ['Pendidikan', avgPendidikan],
          ['Kesehatan', avgKesehatan],
          ['Ekonomi', avgEkonomi],
          ['Sosial', avgSosial],
        ].sort((a, b) => b[1] - a[1])[0]?.[0]

        return {
          kecamatan: entry.kecamatan,
          c1: entry.c1,
          c2: entry.c2,
          avgPendidikan,
          avgKesehatan,
          avgEkonomi,
          avgSosial,
          avgRataRata,
          topSector: topSecFromCount || topSecFromScore || '-',
        }
      })
      .sort((a, b) => {
        const diffAvg = b.avgRataRata - a.avgRataRata
        if (Math.abs(diffAvg) > 1e-6) return diffAvg
        return b.c1 - a.c1
      })
      .map((entry, idx) => ({
        ...entry,
        priorityRank: idx + 1,
        isTop3: idx < 3,
      }))

    const sectors = ['Pendidikan', 'Kesehatan', 'Ekonomi', 'Sosial']
    const sectorScoreFields = [
      'skor_kebutuhan_pendidikan',
      'skor_kebutuhan_kesehatan',
      'skor_kebutuhan_ekonomi',
      'skor_kebutuhan_sosial',
    ]
    const getScore = (prof, name) =>
      Number((prof?.indikator || []).find((i) => i.nama === name)?.rata_rata ?? 0)

    const c1List = list.filter((row) => isC1Row(row))
    const c2List = list.filter((row) => !isC1Row(row))
    const c1GroupTotal = c1List.length || Number(c1Prof?.jumlah_kelurahan ?? 0)
    const c2GroupTotal = c2List.length || Number(c2Prof?.jumlah_kelurahan ?? 0)
    const c1SectorCounts = sectorScoreFields.map(
      (field) => c1List.filter((row) => Number(row?.indikator?.[field] ?? 0) >= 0.5).length
    )
    const c2SectorCounts = sectorScoreFields.map(
      (field) => c2List.filter((row) => Number(row?.indikator?.[field] ?? 0) >= 0.5).length
    )

    const totalC1 = kecamatanRows.reduce((sum, r) => sum + r.c1, 0)
    const totalC2 = kecamatanRows.reduce((sum, r) => sum + r.c2, 0)

    return {
      c1Prof,
      c2Prof,
      sectors,
      c1Values: sectors.map((s) => getScore(c1Prof, s)),
      c2Values: sectors.map((s) => getScore(c2Prof, s)),
      c1GroupTotal,
      c2GroupTotal,
      c1SectorCounts,
      c2SectorCounts,
      kecamatanRows,
      totalC1,
      totalC2,
    }
  }, [insightsData])

  const handleRefresh = async () => {
    if (isRefreshing) return
    setIsRefreshing(true)
    const startTime = Date.now()
    try {
      const fresh = await insightsApi.getInsights({
        kategori: selectedCategory,
        tahun: selectedYear,
        refresh: 1,
      })
      queryClient.setQueryData(['insights', selectedCategory, selectedYear], fresh)

      const elapsed = Date.now() - startTime
      if (elapsed < 650) {
        await new Promise((resolve) => setTimeout(resolve, 650 - elapsed))
      }
      addToast({
        type: 'success',
        title: 'Insight Berhasil Disegarkan',
        message: `Data insight SITUAH tahun ${selectedYear} telah diperbarui.`,
      })
    } catch {
      addToast({
        type: 'danger',
        title: 'Gagal Menyegarkan',
        message: 'Terjadi kendala saat memperbarui data insight.',
      })
    } finally {
      setIsRefreshing(false)
    }
  }

  const handleExportSummary = () => {
    if (!insightsData) return
    setIsExporting(true)
    setTimeout(() => {
      try {
        const c1 = insightsData?.distribusi_cluster?.C1 || {}
        const c2 = insightsData?.distribusi_cluster?.C2 || {}
        const outlier = insightsData?.ringkasan_outlier || {}
        const sd = insightsData?.ringkasan_sektoral?.pendidikan_sd || {}
        const tk = insightsData?.ringkasan_sektoral?.tenaga_kerja || {}
        const findings = insightsData?.temuanSektor || []

        const summaryText = [
          `Ringkasan Eksekutif Insight Kota Dumai (${insightsData.tahun || selectedYear})`,
          '--------------------------------------------------',
          `Kategori Filter: ${selectedCategory}`,
          `Metode: ${formatModelBadge(insightsData.model)}`,
          '',
          `1. Sebaran Kelompok & Prioritas (${insightsData?.jumlah_kelurahan || 36} Kelurahan):`,
          `   - Kelompok 1 - Dominan Ekonomi (${c1.jumlah ?? 0} kelurahan; ${c1.persentase ?? 0}%)`,
          `   - Kelompok 2 - Dominan Sosial (${c2.jumlah ?? 0} kelurahan; ${c2.persentase ?? 0}%)`,
          `   - Prioritas utama: ${toTitleCaseRegion(humanizeText(insightsData?.kpis?.topsisPrioritas?.nilai || '-'))}`,
          '',
          '2. Tenaga Kerja & Sarana Pendidikan SD–SMP:',
          tk.tersedia
            ? `   - Tenaga Kerja: ${tk.persen_bekerja}% bekerja, ${tk.persen_belum_bekerja}% belum/tidak bekerja`
            : '   - Tenaga Kerja: belum tersedia',
          sd.tersedia
            ? `   - Kerusakan Ruang Kelas SD–SMP Kota: ${sd.persen_rusak_kota}% (${sd.total_ruang_rusak}/${sd.total_ruang_kelas} ruang)`
            : '   - Kerusakan Ruang Kelas SD–SMP: belum tersedia',
          `   - Indikator ekstrem: ${outlier.jumlah_kelurahan ?? 0} kelurahan (${outlier.jumlah_flag ?? 0} temuan)`,
          '',
          '3. Temuan Sektor:',
          ...findings.map((f, idx) => `   ${idx + 1}. [${humanizeText(f.kategori)}] ${humanizeText(f.judul)} — ${humanizeText(f.deskripsi)}`),
        ].join('\n')

        const blob = new Blob([summaryText], { type: 'text/plain;charset=utf-8' })
        const url = window.URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = `Ringkasan_Insight_Dumai_${insightsData.tahun || selectedYear}.txt`
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.URL.revokeObjectURL(url)

        addToast({
          type: 'success',
          title: 'Ekspor Berhasil',
          message: 'Ringkasan insight berhasil diunduh.',
        })
      } catch {
        addToast({
          type: 'danger',
          title: 'Gagal Mengekspor Insight',
          message: 'Terjadi kendala saat menyiapkan berkas ringkasan.',
        })
      } finally {
        setIsExporting(false)
      }
    }, 250)
  }

  return (
    <div className="space-y-5">
      {/* 1. Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-gray-900 tracking-tight">
              {isViewer ? 'Wawasan Pengelompokan Wilayah' : 'Insight Pengelompokan Wilayah'}
            </h1>
            <Badge variant={isViewer ? 'info' : 'neutral'} size={isViewer ? 'sm' : 'xs'}>
              {roleBadgeLabel}
            </Badge>
          </div>
          <p className={isViewer ? 'text-xs sm:text-sm text-gray-500 mt-1' : 'text-xs text-gray-500 mt-1'}>
            Ringkasan pengelompokan Kelompok 1 dan Kelompok 2 beserta karakteristik wilayah Kota Dumai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isViewer ? (
            <span className="text-xs font-semibold text-primary bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-lg">
              Tahun {selectedYear}
            </span>
          ) : (
            <>
              <select
                aria-label="Filter Tahun Insight"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="h-8 text-xs font-medium border border-gray-300 rounded-lg px-2.5 bg-white text-gray-700"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    Tahun {yr}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter Kategori Sektor"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="h-8 text-xs font-medium border border-gray-300 rounded-lg px-2.5 bg-white text-gray-700"
              >
                <option value="Semua Kategori">Semua Kategori</option>
                <option value="Pendidikan">Pendidikan</option>
                <option value="Kesehatan">Kesehatan</option>
                <option value="Kemiskinan">Ekonomi & Kemiskinan</option>
                <option value="Sosial">Sosial & Kelompok</option>
                <option value="Tenaga Kerja">Tenaga Kerja</option>
              </select>
            </>
          )}

          <Button
            variant="secondary"
            size="sm"
            leftIcon={RefreshCw}
            loading={isRefreshing}
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="text-xs print:hidden"
          >
            {isRefreshing ? 'Menyegarkan...' : 'Segarkan'}
          </Button>

          {isViewer ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon={Printer}
              onClick={() => window.print()}
              disabled={!insightsData}
              className="text-xs print:hidden"
            >
              Cetak Ringkasan
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              leftIcon={Download}
              onClick={handleExportSummary}
              loading={isExporting}
              disabled={!insightsData}
              className="text-xs"
            >
              Ekspor Insight
            </Button>
          )}
        </div>
      </div>

      {isError ? (
        <Card className="p-6">
          <ErrorState
            message={
              humanizeText(error?.response?.data?.message) ||
              'Gagal memuat ringkasan insight dari server. Silakan coba kembali.'
            }
            onRetry={() => refetch()}
          />
        </Card>
      ) : isLoading && !insightsData ? (
        <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
          <RefreshCw className="w-7 h-7 animate-spin mx-auto mb-3 text-primary" />
          <p className="text-sm font-semibold text-gray-700">Memuat ringkasan insight...</p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Rincian Cluster 1 dan Cluster 2 (Kesimpulan Sintetis disembunyikan untuk semua peran) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-l-4 border-l-blue-600">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-gray-900">
                      Kelompok 1 (Prioritas Utama)
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Wilayah dengan kecenderungan dominan masalah Ekonomi
                    </p>
                  </div>
                  <Badge variant="info" size={isViewer ? 'sm' : 'xs'}>
                    {executiveClusterDetails.c1Prof?.jumlah_kelurahan ?? 0} kelurahan
                    {!isViewer && ` (${formatDec(executiveClusterDetails.c1Prof?.persentase ?? 0, 1)}%)`}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  {executiveClusterDetails.sectors.map((sec, idx) => {
                    const scoreVal = executiveClusterDetails.c1Values[idx]
                    const attentionCount = executiveClusterDetails.c1SectorCounts[idx] ?? 0
                    return (
                      <div key={sec} className="rounded-lg bg-slate-50 border border-gray-100 p-2.5 space-y-1">
                        <p className="text-xs font-medium text-gray-700">{sec}</p>
                        {isViewer ? (
                          <div>
                            <div className="flex items-baseline gap-1">
                              <span className="text-base font-extrabold text-primary tabular-nums">
                                {attentionCount}
                              </span>
                              <span className="text-xs font-medium text-gray-500 tabular-nums">
                                / {executiveClusterDetails.c1GroupTotal} kelurahan
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500">Memerlukan perhatian</p>
                          </div>
                        ) : (
                          <p className="text-sm font-bold text-gray-900 font-mono tabular-nums">
                            {formatDec(scoreVal, 2)}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div
                  className={`rounded-lg p-3 text-gray-700 leading-relaxed bg-blue-50/70 border border-blue-100 ${
                    isViewer ? 'text-xs sm:text-sm' : 'text-xs'
                  }`}
                >
                  <strong>Apa itu Kelompok 1?</strong> Kumpulan kelurahan yang memiliki kecenderungan dominan masalah <strong>Ekonomi</strong> (seperti tekanan pendapatan rumah tangga, daya beli, dan kebutuhan lapangan kerja), sehingga perlu diprioritaskan dalam program penguatan ekonomi dan bantuan tepat sasaran.
                </div>
              </CardContent>
            </Card>

            <Card className="border-l-4 border-l-emerald-600">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-gray-900">
                      Kelompok 2 (Kondisi Lebih Stabil)
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Wilayah dengan kecenderungan dominan kondisi Sosial
                    </p>
                  </div>
                  <Badge variant="success" size={isViewer ? 'sm' : 'xs'}>
                    {executiveClusterDetails.c2Prof?.jumlah_kelurahan ?? 0} kelurahan
                    {!isViewer && ` (${formatDec(executiveClusterDetails.c2Prof?.persentase ?? 0, 1)}%)`}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  {executiveClusterDetails.sectors.map((sec, idx) => {
                    const scoreVal = executiveClusterDetails.c2Values[idx]
                    const attentionCount = executiveClusterDetails.c2SectorCounts[idx] ?? 0
                    return (
                      <div key={sec} className="rounded-lg bg-slate-50 border border-gray-100 p-2.5 space-y-1">
                        <p className="text-xs font-medium text-gray-700">{sec}</p>
                        {isViewer ? (
                          <div>
                            <div className="flex items-baseline gap-1">
                              <span className="text-base font-extrabold text-emerald-700 tabular-nums">
                                {attentionCount}
                              </span>
                              <span className="text-xs font-medium text-gray-500 tabular-nums">
                                / {executiveClusterDetails.c2GroupTotal} kelurahan
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500">Memerlukan perhatian</p>
                          </div>
                        ) : (
                          <p className="text-sm font-bold text-gray-900 font-mono tabular-nums">
                            {formatDec(scoreVal, 2)}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className={`rounded-lg bg-emerald-50/70 border border-emerald-100 p-3 text-gray-700 leading-relaxed ${isViewer ? 'text-xs sm:text-sm' : 'text-xs'}`}>
                  <strong>Apa itu Kelompok 2?</strong> Kumpulan kelurahan yang memiliki kecenderungan dominan kondisi <strong>Sosial</strong> (kebutuhan perlindungan sosial, kelompok rentan, dan pemeliharaan layanan dasar masyarakat), dengan kondisi ekonomi yang relatif lebih stabil dibanding Kelompok 1.
                </div>
              </CardContent>
            </Card>
          </div>

          {isViewer && (
            <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-xs sm:text-sm text-gray-700 leading-relaxed">
              <span className="font-semibold text-primary">Panduan Membaca Kategori Prioritas:</span>{' '}
              <strong className="text-rose-700">Perhatian Sangat Tinggi</strong> berarti bidang ini perlu penanganan segera dan prioritas anggaran;{' '}
              <strong className="text-amber-700">Perlu Perhatian</strong> berarti masih membutuhkan penguatan program; dan{' '}
              <strong className="text-emerald-700">Kondisi Stabil</strong> berarti relatif terjaga serta cukup dipantau berkala.
            </div>
          )}

          {/* Grafik Visual Perbandingan Cluster 1 vs Cluster 2 */}
          <Card>
            <CardContent className="p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary" />
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    {isViewer
                      ? `Perbandingan Perhatian Sektor: Kelompok 1 dan Kelompok 2 (${selectedYear})`
                      : `Perbandingan Kondisi Kelompok 1 dan Kelompok 2 (${selectedYear})`}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {isViewer
                      ? 'Menunjukkan jumlah kelurahan pada Kelompok 1 (dominan Ekonomi) dan Kelompok 2 (dominan Sosial) yang memerlukan perhatian di tiap sektor.'
                      : 'Semakin tinggi batang grafik, semakin besar kebutuhan perhatian di bidang tersebut.'}
                  </p>
                </div>
              </div>
              <div className="h-[240px]">
                {isViewer ? (
                  <LazyBarChart
                    deferUntilVisible
                    rootMargin="250px"
                    data={{
                      labels: executiveClusterDetails.sectors,
                      datasets: [
                        {
                          label: 'Kelompok 1 (Dominan Ekonomi)',
                          data: executiveClusterDetails.c1SectorCounts,
                          backgroundColor: '#2160A6',
                          borderRadius: 6,
                        },
                        {
                          label: 'Kelompok 2 (Dominan Sosial)',
                          data: executiveClusterDetails.c2SectorCounts,
                          backgroundColor: '#10B981',
                          borderRadius: 6,
                        },
                      ],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: {
                        legend: { position: 'top', labels: { font: { size: 12 } } },
                        tooltip: {
                          callbacks: {
                            label: (ctx) =>
                              ` ${ctx.dataset.label}: ${Number(ctx.parsed.y || 0)} kelurahan perlu perhatian`,
                          },
                        },
                      },
                      scales: {
                        y: {
                          beginAtZero: true,
                          ticks: { stepSize: 1, precision: 0 },
                        },
                      },
                    }}
                  />
                ) : (
                  <LazyBarChart
                    deferUntilVisible
                    rootMargin="250px"
                    data={{
                      labels: executiveClusterDetails.sectors,
                      datasets: [
                        {
                          label: 'Kelompok 1 (Prioritas Utama · Dominan Ekonomi)',
                          data: executiveClusterDetails.c1Values,
                          backgroundColor: '#2563EB',
                          borderRadius: 6,
                        },
                        {
                          label: 'Kelompok 2 (Lebih Stabil · Dominan Sosial)',
                          data: executiveClusterDetails.c2Values,
                          backgroundColor: '#10B981',
                          borderRadius: 6,
                        },
                      ],
                    }}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { position: 'top', labels: { font: { size: 11 } } } },
                      scales: { y: { beginAtZero: true } },
                    }}
                  />
                )}
              </div>
            </CardContent>
          </Card>

          {/* Ringkasan per Kecamatan + Rincian Kelurahan Opsional */}
          <Card>
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-gray-100">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    Sebaran Kelompok 1 &amp; 2 per Kecamatan
                  </h3>
                  <p className="text-xs text-gray-500">
                    {isViewer
                      ? 'Menampilkan jumlah kelurahan tiap kelompok dan tingkat perhatian di 7 kecamatan Kota Dumai (3 kecamatan teratas disorot).'
                      : 'Ringkasan jumlah kelurahan tiap kelompok beserta rata-rata skor kebutuhan per sektor (3 kecamatan prioritas tertinggi disorot).'}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowDetails((prev) => !prev)}
                  rightIcon={showDetails ? ChevronUp : ChevronDown}
                  className="text-xs self-start sm:self-center"
                >
                  {showDetails ? 'Sembunyikan Kelurahan' : 'Lihat Rincian Kelurahan'}
                </Button>
              </div>

              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className={`w-full text-left ${isViewer ? 'text-xs sm:text-sm' : 'text-xs'}`}>
                  <thead className="bg-gray-50 text-gray-700">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Kecamatan</th>
                      <th className="px-3.5 py-2.5 font-semibold text-right">Kelompok 1</th>
                      <th className="px-3.5 py-2.5 font-semibold text-right">Kelompok 2</th>
                      {isViewer ? (
                        <th className="px-3.5 py-2.5 font-semibold">Tingkat Perhatian</th>
                      ) : (
                        <>
                          <th className="px-3.5 py-2.5 font-semibold text-right">
                            <span>Pendidikan</span>
                            <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                          </th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">
                            <span>Kesehatan</span>
                            <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                          </th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">
                            <span>Ekonomi</span>
                            <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                          </th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">
                            <span>Sosial</span>
                            <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                          </th>
                          <th className="px-3.5 py-2.5 font-semibold text-right">Rata-rata</th>
                        </>
                      )}
                      <th className="px-3.5 py-2.5 font-semibold">Bidang Paling Butuh Perhatian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {executiveClusterDetails.kecamatanRows.map((row) => {
                      const kecLevel = getKecamatanPriorityMeta(row)
                      return (
                        <tr
                          key={row.kecamatan}
                          className={
                            row.isTop3
                              ? isViewer
                                ? 'bg-amber-50/70 hover:bg-amber-50'
                                : 'bg-amber-50/50 hover:bg-amber-50/80'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="px-3.5 py-2.5 font-semibold text-gray-900">
                            <div className="flex flex-wrap items-center gap-2">
                              <span>Kec. {toTitleCaseRegion(row.kecamatan)}</span>
                              {row.isTop3 && (
                                <Badge variant="warning" size={isViewer ? 'sm' : 'xs'}>
                                  {isViewer ? `Prioritas ${row.priorityRank}` : `Top ${row.priorityRank}`}
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className={`px-3.5 py-2.5 text-right tabular-nums font-semibold text-blue-700 ${!isViewer ? 'font-mono' : ''}`}>
                            {row.c1} kelurahan
                          </td>
                          <td className={`px-3.5 py-2.5 text-right tabular-nums font-semibold text-emerald-700 ${!isViewer ? 'font-mono' : ''}`}>
                            {row.c2} kelurahan
                          </td>
                          {isViewer ? (
                            <td className="px-3.5 py-2.5">
                              <Badge variant={kecLevel.variant} size="sm">
                                {kecLevel.label}
                              </Badge>
                            </td>
                          ) : (
                            <>
                              <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-gray-700">
                                {formatDec(row.avgPendidikan, 2)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-gray-700">
                                {formatDec(row.avgKesehatan, 2)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-gray-700">
                                {formatDec(row.avgEkonomi, 2)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-gray-700">
                                {formatDec(row.avgSosial, 2)}
                              </td>
                              <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-bold text-primary">
                                {formatDec(row.avgRataRata, 2)}
                              </td>
                            </>
                          )}
                          <td className="px-3.5 py-2.5 text-gray-700">
                            {humanizeForExecutive(row.topSector)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  {executiveClusterDetails.kecamatanRows.length > 0 && (
                    <tfoot className="bg-slate-100/90 border-t-2 border-gray-200 font-bold text-gray-900">
                      <tr>
                        <td className="px-3.5 py-2.5">Total</td>
                        <td className={`px-3.5 py-2.5 text-right tabular-nums text-blue-700 ${!isViewer ? 'font-mono' : ''}`}>
                          {executiveClusterDetails.totalC1} kelurahan
                        </td>
                        <td className={`px-3.5 py-2.5 text-right tabular-nums text-emerald-700 ${!isViewer ? 'font-mono' : ''}`}>
                          {executiveClusterDetails.totalC2} kelurahan
                        </td>
                        <td
                          colSpan={isViewer ? 2 : 6}
                          className="px-3.5 py-2.5 text-gray-700 font-semibold"
                        >
                          {executiveClusterDetails.totalC1 + executiveClusterDetails.totalC2} kelurahan terdata
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {showDetails && (
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-gray-800">
                      Daftar Wilayah per Kelompok ({filteredKelurahan.length} kelurahan)
                    </p>
                    <select
                      aria-label="Filter Kelompok Kelurahan"
                      value={clusterFilter}
                      onChange={(e) => setClusterFilter(e.target.value)}
                      className="h-8 text-xs font-medium border border-gray-300 rounded-lg px-2.5 bg-white text-gray-700"
                    >
                      <option value="SEMUA">Semua Wilayah</option>
                      {!isViewer && <option value="TOP10">10 Prioritas Teratas</option>}
                      <option value="C1">Kelompok 1 saja</option>
                      <option value="C2">Kelompok 2 saja</option>
                      {!isViewer && <option value="OUTLIER">Hanya Indikator Menonjol</option>}
                    </select>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-gray-200 max-h-[360px]">
                    <table className={`w-full text-left ${isViewer ? 'text-xs sm:text-sm' : 'text-xs'}`}>
                      <thead className="bg-gray-50 text-gray-600 sticky top-0">
                        <tr>
                          {!isViewer && <th className="px-3 py-2 font-semibold">Peringkat</th>}
                          <th className="px-3 py-2 font-semibold">Kelurahan</th>
                          <th className="px-3 py-2 font-semibold">Kecamatan</th>
                          <th className="px-3 py-2 font-semibold">Kelompok</th>
                          {isViewer && <th className="px-3 py-2 font-semibold">Tingkat Perhatian</th>}
                          {!isViewer && <th className="px-3 py-2 font-semibold text-right">Skor</th>}
                          <th className="px-3 py-2 font-semibold">Bidang Utama</th>
                          {!isViewer && (
                            <>
                              <th className="px-3 py-2 font-semibold text-right">
                                <span>Pendidikan</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                              </th>
                              <th className="px-3 py-2 font-semibold text-right">
                                <span>Kesehatan</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                              </th>
                              <th className="px-3 py-2 font-semibold text-right">
                                <span>Ekonomi</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                              </th>
                              <th className="px-3 py-2 font-semibold text-right">
                                <span>Sosial</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                              </th>
                              <th className="px-3 py-2 font-semibold">Indikator Menonjol</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {filteredKelurahan.map((row) => {
                          const isC1 = isC1Row(row)
                          const isTop10Kel =
                            Boolean(row.masuk_top_10) ||
                            (Number.isFinite(Number(row.peringkat_topsis)) &&
                              Number(row.peringkat_topsis) >= 1 &&
                              Number(row.peringkat_topsis) <= 10)
                          const kelLevel = getKelurahanPriorityMeta(row, isC1, isTop10Kel)
                          return (
                            <tr
                              key={row.kode_wilayah}
                              className={
                                isTop10Kel
                                  ? 'bg-amber-50/50 hover:bg-amber-50/80'
                                  : 'hover:bg-slate-50/70'
                              }
                            >
                              {!isViewer && (
                                <td className="px-3 py-2 font-mono font-semibold text-gray-700">
                                  <div className="flex items-center gap-1.5">
                                    <span>{row.peringkat_topsis ?? '-'}</span>
                                    {isTop10Kel && (
                                      <Badge variant="warning" size="xs">
                                        Top 10
                                      </Badge>
                                    )}
                                  </div>
                                </td>
                              )}
                              <td className="px-3 py-2 font-medium text-gray-900">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span>{toTitleCaseRegion(row.nama_kelurahan)}</span>
                                  {isViewer && isTop10Kel && (
                                    <Badge variant="warning" size="sm">
                                      Prioritas Utama
                                    </Badge>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2 text-gray-600">
                                {toTitleCaseRegion(row.kecamatan)}
                              </td>
                              <td className="px-3 py-2">
                                <Badge
                                  variant={isC1 ? 'info' : 'success'}
                                  size={isViewer ? 'sm' : 'xs'}
                                >
                                  {isC1 ? 'Kelompok 1' : 'Kelompok 2'}
                                </Badge>
                              </td>
                              {isViewer && (
                                <td className="px-3 py-2">
                                  <Badge variant={kelLevel.variant} size="sm">
                                    {kelLevel.label}
                                  </Badge>
                                </td>
                              )}
                              {!isViewer && (
                                <td className="px-3 py-2 text-right font-mono font-semibold text-primary">
                                  {formatDec(row.nilai_preferensi, 3)}
                                </td>
                              )}
                              <td className="px-3 py-2 text-gray-700">
                                {humanizeForExecutive(row.sektor_dominan) || '-'}
                              </td>
                              {!isViewer && (
                                <>
                                  <td className="px-3 py-2 text-right font-mono">
                                    {formatDec(row.indikator?.skor_kebutuhan_pendidikan, 2)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono">
                                    {formatDec(row.indikator?.skor_kebutuhan_kesehatan, 2)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono">
                                    {formatDec(row.indikator?.skor_kebutuhan_ekonomi, 2)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono">
                                    {formatDec(row.indikator?.skor_kebutuhan_sosial, 2)}
                                  </td>
                                  <td className="px-3 py-2">
                                    {row.is_outlier ? (
                                      <span className="inline-flex items-center gap-1 text-2xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                        <AlertTriangle className="w-3 h-3 shrink-0" />
                                        <span className="truncate max-w-[180px]" title={humanizeText(row.indikator_outlier)}>
                                          {humanizeText(row.indikator_outlier)}
                                        </span>
                                      </span>
                                    ) : (
                                      <span className="text-2xs text-gray-400">Terkendali</span>
                                    )}
                                  </td>
                                </>
                              )}
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {!isViewer && insightsData?.temuanSektor?.length > 0 && (
            <InsightSectorBreakdown temuanSektor={insightsData?.temuanSektor} />
          )}
        </div>
      )}
    </div>
  )
}
