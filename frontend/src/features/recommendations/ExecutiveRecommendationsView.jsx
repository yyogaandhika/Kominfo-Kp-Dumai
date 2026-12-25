import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  MapPin,
  Printer,
  RefreshCw,
} from 'lucide-react'
import { analysisApi } from '@/api/analysis'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { Skeleton } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/ErrorState'
import { EmptyState } from '@/components/ui/EmptyState'
import { humanizeForExecutive, toTitleCaseRegion } from '@/utils/displayText'

const fmtScore = (val) =>
  Number(val ?? 0).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

const SECTORS = [
  { key: 'skor_kebutuhan_ekonomi', label: 'Ekonomi', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  { key: 'skor_kebutuhan_kesehatan', label: 'Kesehatan', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { key: 'skor_kebutuhan_pendidikan', label: 'Pendidikan', badgeClass: 'bg-blue-50 text-blue-800 border-blue-200' },
  { key: 'skor_kebutuhan_sosial', label: 'Sosial', badgeClass: 'bg-purple-50 text-purple-800 border-purple-200' },
]

const getUrgentSectorCalloutStyle = (sectorName) => {
  const key = String(sectorName || '').toLowerCase()
  if (key.includes('ekonomi')) {
    return {
      box: 'bg-amber-50/90 border-amber-300 text-amber-950',
      icon: 'bg-amber-600 text-white',
    }
  }
  if (key.includes('kesehatan')) {
    return {
      box: 'bg-emerald-50/90 border-emerald-300 text-emerald-950',
      icon: 'bg-emerald-600 text-white',
    }
  }
  if (key.includes('sosial')) {
    return {
      box: 'bg-purple-50/90 border-purple-300 text-purple-950',
      icon: 'bg-purple-600 text-white',
    }
  }
  return {
    box: 'bg-blue-50/90 border-blue-300 text-blue-950',
    icon: 'bg-primary text-white',
  }
}

export function Top10PovertyPrioritySection({
  selectedYear,
  recommendations = [],
  isLoadingRecs = false,
  embedded = false,
  defaultOpen = true,
  refreshSignal = 0,
  isViewer = false,
}) {
  const [expandedRank, setExpandedRank] = useState(null)
  const [showList, setShowList] = useState(defaultOpen)
  const [hoveredKecamatan, setHoveredKecamatan] = useState(null)

  const annualQuery = useQuery({
    queryKey: ['analysisOverview', selectedYear, 'BOBOT_SETARA', refreshSignal],
    queryFn: () =>
      analysisApi.getOverview({
        tahun: selectedYear,
        skenario_bobot: 'BOBOT_SETARA',
      }),
    staleTime: 60_000,
    retry: false,
  })

  // Ambil 10 wilayah dengan skor tertinggi dari hasil analisis tahun terpilih
  const top10Items = useMemo(() => {
    const details = annualQuery.data?.kelurahan_detail || []
    const kelList = [...details].sort(
      (a, b) => Number(a.peringkat_topsis ?? 99) - Number(b.peringkat_topsis ?? 99)
    )
    const top10 = kelList.slice(0, 10)

    const questions =
      annualQuery.data?.dua_belas_pertanyaan || annualQuery.data?.questions || []
    const p7Rows = questions.find((q) => q.id === 'P7')?.tabel || []
    const p8Rows = questions.find((q) => q.id === 'P8')?.tabel || []

    return top10.map((kel, idx) => {
      const needSectors = SECTORS.map((s) => ({
        ...s,
        score: Number(kel[s.key] || 0),
      }))
        .filter((s) => s.score >= 0.5)
        .sort((a, b) => b.score - a.score)

      const fallbackSector = SECTORS.map((s) => ({
        ...s,
        score: Number(kel[s.key] || 0),
      })).sort((a, b) => b.score - a.score)[0]

      const sectorsToImprove = needSectors.length > 0 ? needSectors : [fallbackSector]

      // Kumpulkan usulan aksi yang relevan untuk kelurahan ini dari data analisis & DB rekomendasi
      const relatedRules = [...p7Rows, ...p8Rows].filter(
        (r) =>
          String(r.kode_wilayah || '') === String(kel.kode_wilayah || '') ||
          String(r.nama_wilayah || '').toUpperCase() === String(kel.nama_wilayah || '').toUpperCase()
      )

      const relatedDbRecs = recommendations.filter((rec) =>
        String(rec.lokasi || '')
          .toUpperCase()
          .includes(String(kel.nama_wilayah || '').toUpperCase())
      )

      const actionsMap = new Map()
      relatedRules.forEach((r) => {
        const title = humanizeForExecutive(r.rekomendasi_program || r.usulan_tindakan)
        if (title && !actionsMap.has(title)) {
          actionsMap.set(title, {
            title,
            sektor: r.sektor || kel.sektor_dominan,
            opd: humanizeForExecutive(r.unit_koordinasi_usulan || 'OPD Terkait'),
          })
        }
      })
      relatedDbRecs.forEach((rec) => {
        const title = humanizeForExecutive(rec.judul)
        if (title && !actionsMap.has(title)) {
          actionsMap.set(title, {
            title,
            sektor: rec.sektor || rec.kategori,
            opd: humanizeForExecutive(rec.opd || 'OPD Terkait'),
          })
        }
      })

      return {
        rank: idx + 1,
        kodeWilayah: kel.kode_wilayah,
        namaKelurahan: toTitleCaseRegion(kel.nama_wilayah),
        kecamatan: toTitleCaseRegion(kel.kecamatan),
        skorTotal: Number(kel.skor_kebutuhan_multisektor || kel.nilai_preferensi || 0),
        sektorUtama: kel.sektor_dominan || sectorsToImprove[0]?.label || 'Ekonomi',
        sectorsToImprove,
        actions: Array.from(actionsMap.values()).slice(0, 4),
      }
    })
  }, [annualQuery.data, recommendations])

  // Hitung ringkasan sektor yang paling banyak muncul di Top 10 + ringkasan per kecamatan
  const summaryStats = useMemo(() => {
    const sectorCounts = { Ekonomi: 0, Kesehatan: 0, Pendidikan: 0, Sosial: 0 }
    const kecCounts = new Map()

    top10Items.forEach((item) => {
      item.sectorsToImprove.forEach((s) => {
        if (sectorCounts[s.label] != null) sectorCounts[s.label] += 1
      })
      const cur = kecCounts.get(item.kecamatan) || {
        kecamatan: item.kecamatan,
        count: 0,
        kelurahanItems: [],
      }
      cur.count += 1
      cur.kelurahanItems.push({
        rank: item.rank,
        namaKelurahan: item.namaKelurahan,
        sektorUtama: item.sektorUtama,
      })
      kecCounts.set(item.kecamatan, cur)
    })

    return {
      sectorCounts,
      kecamatanList: Array.from(kecCounts.values())
        .map((entry) => ({
          ...entry,
          kelurahanItems: [...entry.kelurahanItems].sort((a, b) => a.rank - b.rank),
        }))
        .sort((a, b) => b.count - a.count),
      maxTopScore: Math.max(...top10Items.map((i) => Number(i.skorTotal || 0)), 0.01),
    }
  }, [top10Items])

  return (
    <div className="space-y-4">
      {/* Info Fokus Kemiskinan */}
      <div
        className={
          isViewer
            ? 'bg-blue-50 border border-blue-200 border-l-4 border-l-blue-600 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3'
            : 'bg-blue-50 border border-blue-100 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3'
        }
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-blue-100 text-primary flex items-center justify-center shrink-0">
            <Lightbulb className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-blue-900">
              Fokus Kategori: Pengentasan Kemiskinan (10 Prioritas Tertinggi Tahun {selectedYear})
            </h2>
            <p className={`text-sm mt-1 leading-relaxed ${isViewer ? 'text-slate-700' : 'text-blue-800'}`}>
              {isViewer
                ? 'Menampilkan 10 kelurahan dengan tingkat kebutuhan tertinggi yang paling mendesak ditangani, lengkap dengan bidang layanan yang perlu segera ditingkatkan.'
                : 'Menyaring 10 wilayah dengan skor kebutuhan tertinggi yang paling mendesak ditangani, lengkap dengan sektor pendukung yang perlu ditingkatkan.'}
            </p>
          </div>
        </div>

        {embedded && (
          <Button
            variant="secondary"
            size="xs"
            onClick={() => setShowList((v) => !v)}
            rightIcon={showList ? ChevronUp : ChevronDown}
            className="text-xs self-start sm:self-center shrink-0"
          >
            {showList ? 'Sembunyikan 10 Wilayah' : `Lihat 10 Wilayah (${top10Items.length})`}
          </Button>
        )}
      </div>

      {/* Ringkasan Sektor yang Perlu Ditingkatkan & Sebaran Kecamatan di Top 10 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2 border-b border-gray-100">
            <CardTitle className="text-sm">Bidang yang Perlu Ditingkatkan (dari 10 Prioritas Teratas)</CardTitle>
          </CardHeader>
          <CardContent className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {SECTORS.map((s) => (
              <div key={s.key} className="rounded-xl border border-gray-200 bg-slate-50/70 p-3 text-center">
                <p className="text-xs font-semibold text-gray-700">{s.label}</p>
                <p className={`text-xl font-extrabold tabular-nums mt-1 text-primary ${isViewer ? '' : 'font-mono'}`}>
                  {summaryStats.sectorCounts[s.label] || 0}
                </p>
                <p className="text-xs text-gray-500">
                  {isViewer ? 'kelurahan prioritas' : 'wilayah prioritas'}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 overflow-visible">
          <CardHeader className="pb-2 border-b border-gray-100">
            <CardTitle className="text-sm">Kecamatan Masuk 10 Besar</CardTitle>
            <p className="text-xs text-gray-500">
              Arahkan kursor atau pilih kecamatan untuk melihat daftar kelurahannya.
            </p>
          </CardHeader>
          <CardContent className="p-4 flex flex-wrap gap-2">
            {summaryStats.kecamatanList.length === 0 ? (
              <span className="text-xs text-gray-500">Memuat sebaran kecamatan...</span>
            ) : (
              summaryStats.kecamatanList.map((k) => {
                const isOpen = hoveredKecamatan === k.kecamatan
                return (
                  <div
                    key={k.kecamatan}
                    className="relative inline-block"
                    onMouseEnter={() => setHoveredKecamatan(k.kecamatan)}
                    onMouseLeave={() =>
                      setHoveredKecamatan((cur) => (cur === k.kecamatan ? null : cur))
                    }
                  >
                    <button
                      type="button"
                      onFocus={() => setHoveredKecamatan(k.kecamatan)}
                      onBlur={() =>
                        setHoveredKecamatan((cur) => (cur === k.kecamatan ? null : cur))
                      }
                      onClick={() =>
                        setHoveredKecamatan((cur) => (cur === k.kecamatan ? null : k.kecamatan))
                      }
                      aria-expanded={isOpen}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 hover:bg-blue-100/70 px-3 py-1.5 text-xs font-semibold text-gray-800 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                      <MapPin className="w-3.5 h-3.5 text-primary" />
                      <span>Kec. {k.kecamatan}</span>
                      <Badge variant="info" size={isViewer ? 'sm' : 'xs'}>
                        {k.count}
                      </Badge>
                    </button>

                    {isOpen && k.kelurahanItems.length > 0 && (
                      <div
                        role="tooltip"
                        className="absolute left-0 top-full mt-2 z-30 w-72 max-w-[calc(100vw-3rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-xl text-left"
                      >
                        <p className="text-xs font-bold text-primary pb-1.5 mb-2 border-b border-slate-100">
                          Kelurahan 10 Besar · Kec. {k.kecamatan}
                        </p>
                        <ul className="space-y-1.5">
                          {k.kelurahanItems.map((kel) => (
                            <li
                              key={`${kel.rank}-${kel.namaKelurahan}`}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-semibold text-gray-900">
                                {isViewer ? `Prioritas ${kel.rank}` : `#${kel.rank}`} · Kel.{' '}
                                {kel.namaKelurahan}
                              </span>
                              <span className="shrink-0 rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
                                {humanizeForExecutive(kel.sektorUtama)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Daftar Top 10 Prioritas Tertinggi */}
      {showList && (
        annualQuery.isLoading || isLoadingRecs ? (
          <div className="space-y-3">
            {Array.from({ length: embedded ? 2 : 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        ) : annualQuery.isError ? (
          <Card className="p-6">
            <ErrorState
              message="Gagal memuat daftar 10 prioritas tertinggi."
              onRetry={() => annualQuery.refetch()}
            />
          </Card>
        ) : top10Items.length === 0 ? (
          <Card className="p-6">
            <EmptyState
              title="Belum Ada Daftar Rekomendasi"
              description={`Data prioritas wilayah untuk tahun ${selectedYear} belum tersedia atau belum diproses.`}
              actionLabel="Muat Ulang Data"
              onAction={() => annualQuery.refetch()}
            />
          </Card>
        ) : (
          <div className={embedded ? 'grid grid-cols-1 xl:grid-cols-2 gap-3' : 'space-y-3'}>
            {top10Items.map((item) => {
              const isExpanded = expandedRank === item.rank
              const isUrgent = item.rank <= 3
              const scorePct = Math.min(
                100,
                Math.max(6, Math.round((Number(item.skorTotal || 0) / summaryStats.maxTopScore) * 100))
              )
              const viewerBarPct = Math.max(25, 100 - (item.rank - 1) * 7)
              const viewerUrgencyLabel =
                item.rank <= 3 ? 'Sangat Mendesak' : item.rank <= 6 ? 'Mendesak' : 'Prioritas Tinggi'
              const calloutStyle = getUrgentSectorCalloutStyle(item.sektorUtama)
              const sektorUtamaLabel = humanizeForExecutive(item.sektorUtama)
              return (
                <Card
                  key={item.kodeWilayah || item.rank}
                  className={`border transition-colors ${
                    isUrgent
                      ? 'border-rose-200/80 hover:border-rose-300'
                      : 'border-gray-200/90 hover:border-amber-200'
                  }`}
                >
                  <CardContent className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start sm:items-center gap-3">
                        <span
                          className={`w-8 h-8 rounded-full text-white text-xs font-bold tabular-nums flex items-center justify-center shrink-0 ${
                            isUrgent ? 'bg-rose-600' : 'bg-amber-600'
                          }`}
                        >
                          {item.rank}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-gray-900">
                              Kec. {item.kecamatan} — Kel. {item.namaKelurahan}
                            </h3>
                            <Badge variant={isUrgent ? 'danger' : 'warning'} size="sm">
                              {isViewer
                                ? isUrgent
                                  ? 'Prioritas Sangat Mendesak · Segera Ditangani'
                                  : 'Prioritas Tinggi · Perlu Penguatan'
                                : isUrgent
                                ? 'Prioritas Sangat Mendesak'
                                : 'Prioritas Tinggi'}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      {item.actions.length > 0 && (
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => setExpandedRank(isExpanded ? null : item.rank)}
                          rightIcon={isExpanded ? ChevronUp : ChevronDown}
                          className="text-xs self-start sm:self-center shrink-0"
                        >
                          {isExpanded ? 'Tutup Rincian Program' : `Lihat Usulan (${item.actions.length})`}
                        </Button>
                      )}
                    </div>

                    {/* Sorotan Utama: Bidang Paling Mendesak */}
                    <div
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2.5 ${calloutStyle.box}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${calloutStyle.icon}`}
                        >
                          <AlertTriangle className="w-4 h-4" />
                        </span>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
                            Bidang Paling Mendesak
                          </p>
                          <p className="text-sm sm:text-base font-extrabold leading-tight">
                            {sektorUtamaLabel}
                          </p>
                        </div>
                      </div>

                      {isViewer ? (
                        <span
                          className={`inline-flex items-center rounded-lg px-3 py-1 text-xs font-bold ${
                            isUrgent
                              ? 'bg-primary text-white'
                              : 'bg-white/90 text-primary border border-blue-200'
                          }`}
                        >
                          {isUrgent ? 'Segera Ditangani' : 'Perlu Penguatan'}
                        </span>
                      ) : (
                        <div className="text-right">
                          <p className="text-xs font-medium opacity-80">Skor Kebutuhan</p>
                          <p className="text-base font-extrabold font-mono tabular-nums text-primary">
                            {fmtScore(item.skorTotal)}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Bar Perbandingan Skor (Admin/Operator) atau Tingkat Kemendesakan (Viewer) */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs text-gray-600">
                        <span>
                          {isViewer
                            ? 'Tingkat Kemendesakan Penanganan'
                            : 'Perbandingan Skor Kebutuhan (Top 10)'}
                        </span>
                        {isViewer ? (
                          <span className="font-semibold text-primary">
                            {viewerUrgencyLabel}
                          </span>
                        ) : (
                          <span className="font-mono font-semibold text-gray-800 tabular-nums">
                            {fmtScore(item.skorTotal)} / {fmtScore(summaryStats.maxTopScore)}
                          </span>
                        )}
                      </div>
                      <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isUrgent ? 'bg-rose-500' : 'bg-amber-500'
                          }`}
                          style={{ width: `${isViewer ? viewerBarPct : scorePct}%` }}
                        />
                      </div>
                    </div>

                    {/* Sektor yang Perlu Ditingkatkan */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs font-semibold text-gray-600 flex items-center gap-1">
                        <ArrowUpRight className="w-3.5 h-3.5 text-rose-600" />
                        Perlu Ditingkatkan:
                      </span>
                      {item.sectorsToImprove.map((sec) => (
                        <span
                          key={sec.key}
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-semibold tabular-nums ${sec.badgeClass}`}
                        >
                          {isViewer ? sec.label : `${sec.label} (skor ${fmtScore(sec.score)})`}
                        </span>
                      ))}
                    </div>

                    {/* Usulan Tindakan Ringkas */}
                    {item.actions.length > 0 && (
                      <div className="rounded-lg bg-slate-50 border border-gray-100 p-3 space-y-2">
                        {(isExpanded ? item.actions : item.actions.slice(0, 1)).map((act, idx) => (
                          <div key={idx} className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm">
                            <span className="font-medium text-gray-800 flex items-start gap-1.5">
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                              <span>{act.title}</span>
                            </span>
                            <span className="text-xs text-gray-500 flex items-center gap-1 shrink-0">
                              <Building2 className="w-3.5 h-3.5" />
                              {act.opd}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )
      )}
    </div>
  )
}

export function ExecutiveRecommendationsView({
  selectedYear,
  onYearChange,
  availableYears = [],
  recommendations = [],
  isLoadingRecs,
  onRefresh,
  isRefreshing,
  roleLabel = 'Tampilan Pimpinan',
  badgeVariant = 'info',
  isViewer = true,
  canGenerate = false,
  onGenerate,
  isGenerating = false,
}) {
  const [refreshTick, setRefreshTick] = useState(0)
  const yearOptions = availableYears.length
    ? availableYears
    : ['2026', '2025', '2024', '2023']

  return (
    <div className="space-y-5">
      <PageHeader
        title="Rekomendasi Penanganan Kemiskinan"
        subtitle={
          isViewer
            ? 'Daftar 10 kelurahan prioritas tertinggi beserta bidang yang paling mendesak ditangani di Kota Dumai.'
            : 'Daftar 10 prioritas tertinggi (Top Tier) dan bidang yang paling perlu ditingkatkan di Kota Dumai.'
        }
        badge={
          isViewer ? (
            <Badge variant={badgeVariant} size="sm">
              {roleLabel}
            </Badge>
          ) : undefined
        }
        badgeText={isViewer ? undefined : roleLabel}
        badgeVariant={badgeVariant}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Tahun saja (tab status & search bar disembunyikan) */}
            <select
              aria-label="Filter Tahun Rekomendasi"
              value={selectedYear}
              onChange={(e) => onYearChange(e.target.value)}
              className="h-8 px-3 text-xs font-semibold text-gray-800 bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 cursor-pointer focus:ring-primary/20"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={String(yr)}>
                  Tahun {yr}
                </option>
              ))}
            </select>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setRefreshTick((t) => t + 1)
                onRefresh?.()
              }}
              disabled={isRefreshing || isGenerating}
              loading={isRefreshing}
              leftIcon={RefreshCw}
            >
              {isRefreshing ? 'Menyegarkan...' : 'Segarkan'}
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={() => window.print()}
              leftIcon={Printer}
              className="print:hidden"
            >
              Cetak Ringkasan
            </Button>

            {canGenerate && (
              <Button
                variant="primary"
                size="sm"
                onClick={onGenerate}
                disabled={isGenerating}
                loading={isGenerating}
                leftIcon={Lightbulb}
              >
                {isGenerating ? 'Memproses Analisis...' : 'Perbarui dari Analisis'}
              </Button>
            )}
          </div>
        }
      />

      <Top10PovertyPrioritySection
        selectedYear={selectedYear}
        recommendations={recommendations}
        isLoadingRecs={isLoadingRecs}
        refreshSignal={refreshTick}
        isViewer={isViewer}
      />
    </div>
  )
}
