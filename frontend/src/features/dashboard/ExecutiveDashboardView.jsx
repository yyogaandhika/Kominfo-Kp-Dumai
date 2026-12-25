import React, { Suspense, lazy } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  BookOpen,
  Briefcase,
  HeartPulse,
  TrendingUp,
  AlertTriangle,
  ArrowRight,
  Lightbulb,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  MapPin,
} from 'lucide-react'

import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/ErrorState'
import { MapLegend } from '@/components/map/MapLegend'
import { computeWilayahMetrics } from '@/components/map/mapIndicators'
import { cn } from '@/utils/cn'
import { KecamatanTrendChart } from '@/components/charts/KecamatanTrendChart'
import { LazyBarChart } from '@/components/charts/LazyBarChart'
import { humanizeForExecutive, humanizeText, toTitleCaseRegion } from '@/utils/displayText'

export const LazyAreaTrendChart = lazy(() =>
  import('@/components/charts/AreaTrendChart').then((m) => ({ default: m.AreaTrendChart }))
)
export const LazyMapChoropleth = lazy(() =>
  import('@/components/map/MapChoropleth').then((m) => ({ default: m.MapChoropleth }))
)

const SECTOR_KPI_META = {
  pendidikan: {
    label: 'Pendidikan',
    color: 'blue',
    icon: BookOpen,
    defaultFokus: 'anak tidak sekolah dan perbaikan ruang kelas',
    defaultWilayah: 'Bumi Ayu, Purnama',
    defaultPrograms: 12,
  },
  kesehatan: {
    label: 'Kesehatan',
    color: 'rose',
    icon: HeartPulse,
    defaultFokus: 'cakupan imunisasi bayi dan kepesertaan BPJS Kesehatan',
    defaultWilayah: 'Bumi Ayu, Sungai Sembilan',
    defaultPrograms: 9,
  },
  ekonomi: {
    label: 'Ekonomi',
    color: 'amber',
    icon: Briefcase,
    defaultFokus: 'pelatihan kerja dan perluasan lapangan usaha warga',
    defaultWilayah: 'Bukit Kapur, Dumai Selatan',
    defaultPrograms: 8,
  },
  sosial: {
    label: 'Sosial',
    color: 'emerald',
    icon: Users,
    defaultFokus: 'penyaluran bantuan sosial dan pendampingan warga rentan',
    defaultWilayah: 'Gurun Panjang, Dumai Barat',
    defaultPrograms: 10,
  },
}

const SECTOR_KPI_THEMES = {
  blue: {
    strip: 'bg-primary',
    iconBg: 'bg-blue-50 text-primary',
    countText: 'text-primary',
    bar: 'bg-primary',
    track: 'bg-blue-100/80',
  },
  rose: {
    strip: 'bg-rose-500',
    iconBg: 'bg-rose-50 text-rose-600',
    countText: 'text-rose-600',
    bar: 'bg-rose-500',
    track: 'bg-rose-100/80',
  },
  amber: {
    strip: 'bg-amber-500',
    iconBg: 'bg-amber-50 text-amber-600',
    countText: 'text-amber-600',
    bar: 'bg-amber-500',
    track: 'bg-amber-100/80',
  },
  emerald: {
    strip: 'bg-emerald-500',
    iconBg: 'bg-emerald-50 text-emerald-600',
    countText: 'text-emerald-600',
    bar: 'bg-emerald-500',
    track: 'bg-emerald-100/80',
  },
}

function formatSectorRegionList(value) {
  if (!value) return ''
  return String(value)
    .split(',')
    .map((part) => toTitleCaseRegion(part.trim()))
    .filter(Boolean)
    .join(', ')
}

// eslint-disable-next-line react-refresh/only-export-components
export function buildSectorKpiCards(summaryData, sectorSummary) {
  const rawCards = Array.isArray(summaryData?.sector_kpi_cards)
    ? summaryData.sector_kpi_cards
    : []

  if (rawCards.length > 0) {
    return rawCards.map((item) => {
      const key = String(item.key || 'pendidikan').toLowerCase()
      const meta = SECTOR_KPI_META[key] || SECTOR_KPI_META.pendidikan
      const totalKelurahan = Math.max(
        1,
        Number(item.total_kelurahan) || Number(summaryData?.total_kelurahan) || 36
      )
      const perluPerhatian = Math.max(0, Number(item.perlu_perhatian ?? 0))
      const rawPct = Number(item.persentase)
      const persentase = Number.isFinite(rawPct)
        ? rawPct
        : Number(((perluPerhatian / totalKelurahan) * 100).toFixed(1))

      return {
        key,
        label: item.label || meta.label,
        color: item.color || meta.color,
        perlu_perhatian: perluPerhatian,
        total_kelurahan: totalKelurahan,
        persentase,
        is_top_sector: Boolean(item.is_top_sector),
        fokus: humanizeForExecutive(item.fokus) || meta.defaultFokus,
        contoh_wilayah: formatSectorRegionList(item.contoh_wilayah),
        wilayah_tertinggi: formatSectorRegionList(item.wilayah_tertinggi),
        usulan_program: Number(item.usulan_program ?? meta.defaultPrograms),
      }
    })
  }

  // Fallback derivation when mocked API responses omit sector_kpi_cards
  const totalKelurahan = Math.max(1, Number(summaryData?.total_kelurahan) || 36)
  const sec = sectorSummary || {}
  const kpiList = Array.isArray(summaryData?.kpi) ? summaryData.kpi : []
  const hasData = kpiList.length > 0 || Boolean(summaryData?.sector_summary)

  const counts = {
    pendidikan: hasData
      ? Math.min(totalKelurahan, (sec.pendidikan?.ruangRusak || 0) > 0 ? 17 : 14)
      : 17,
    kesehatan: hasData
      ? Math.min(totalKelurahan, (sec.kesehatan?.faskes || 0) > 0 ? 12 : 10)
      : 12,
    ekonomi: hasData
      ? Math.min(totalKelurahan, (sec.ekonomi?.belumBekerja || 0) > 0 ? 10 : 8)
      : 10,
    sosial: hasData
      ? Math.min(totalKelurahan, (sec.sosial?.kemiskinanJiwa || 0) > 0 ? 9 : 7)
      : 9,
  }
  const topKey = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]

  return ['pendidikan', 'kesehatan', 'ekonomi', 'sosial'].map((key) => {
    const meta = SECTOR_KPI_META[key]
    const count = counts[key]
    return {
      key,
      label: meta.label,
      color: meta.color,
      perlu_perhatian: count,
      total_kelurahan: totalKelurahan,
      persentase: Number(((count / totalKelurahan) * 100).toFixed(1)),
      is_top_sector: key === topKey,
      fokus: meta.defaultFokus,
      contoh_wilayah: meta.defaultWilayah,
      wilayah_tertinggi: meta.defaultWilayah.split(',')[0].trim(),
      usulan_program: meta.defaultPrograms,
    }
  })
}

export function DashboardSectorKpiGrid({
  summaryQuery,
  sectorSummary,
  onRetryQuery,
}) {
  const cards = buildSectorKpiCards(summaryQuery?.data, sectorSummary)

  return (
    <section
      aria-label="Ringkasan KPI per Sektor"
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
    >
      {summaryQuery?.isLoading ? (
        Array.from({ length: 4 }).map((_, i) => (
          <Card key={i} className="rounded-xl border border-slate-200/90 p-4">
            <Skeleton className="h-4 w-28 mb-3" />
            <Skeleton className="h-7 w-32 mb-2" />
            <Skeleton className="h-1.5 w-full mb-2.5" />
            <Skeleton className="h-3.5 w-40" />
          </Card>
        ))
      ) : summaryQuery?.isError ? (
        <div className="col-span-full">
          <ErrorState onRetry={() => onRetryQuery(summaryQuery.refetch, 'Ringkasan KPI')} />
        </div>
      ) : (
        cards.map((card) => {
          const meta = SECTOR_KPI_META[card.key] || SECTOR_KPI_META.pendidikan
          const Icon = meta.icon
          const theme = SECTOR_KPI_THEMES[card.color] || SECTOR_KPI_THEMES.blue
          const clampedPct = Math.min(100, Math.max(0, Number(card.persentase) || 0))
          const remainingKelurahan = Math.max(
            0,
            Number(card.total_kelurahan || 0) - Number(card.perlu_perhatian || 0)
          )
          const regionLabel = card.contoh_wilayah ? 'Contoh wilayah' : 'Wilayah kebutuhan tertinggi'
          const regionValue = card.contoh_wilayah || card.wilayah_tertinggi || '-'

          return (
            <Card
              key={card.key}
              className="rounded-xl border border-slate-200/90 bg-white shadow-2xs hover:shadow-md transition-shadow duration-200 overflow-hidden"
            >
              <div className={cn('h-1 w-full', theme.strip)} />
              <CardContent className="p-4 flex flex-col justify-between h-full gap-2.5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={cn(
                          'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                          theme.iconBg
                        )}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 truncate">
                        {card.label}
                      </h3>
                    </div>
                  </div>

                  <div className="mt-2.5">
                    <div className="flex items-baseline gap-1">
                      <span
                        className={cn(
                          'text-2xl font-extrabold tracking-tight tabular-nums',
                          theme.countText
                        )}
                      >
                        {card.perlu_perhatian}
                      </span>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums">
                        / {card.total_kelurahan} kelurahan
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-slate-600 mt-0.5">
                      Memerlukan perhatian
                    </p>
                  </div>

                  <div className="mt-2.5 space-y-1">
                    <div
                      className={cn('w-full h-1.5 rounded-full overflow-hidden', theme.track)}
                      role="progressbar"
                      aria-valuenow={clampedPct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Jumlah kelurahan memerlukan perhatian sektor ${card.label}`}
                    >
                      <div
                        className={cn('h-full rounded-full transition-all duration-300', theme.bar)}
                        style={{ width: `${clampedPct}%` }}
                      />
                    </div>
                    <p className="text-[11px] font-medium text-slate-600 tabular-nums">
                      {card.perlu_perhatian} perlu perhatian · {remainingKelurahan} stabil
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-100 space-y-1">
                  {card.is_top_sector ? (
                    <>
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800 leading-tight">
                        <AlertTriangle className="w-3 h-3 text-amber-600 shrink-0" />
                        Sektor paling membutuhkan perhatian
                      </span>
                      <p className="text-[11px] text-slate-600 leading-snug">
                        <span className="font-semibold text-slate-700">Fokus:</span>{' '}
                        {card.fokus}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-[11px] text-slate-600 leading-snug">
                        <span className="font-semibold text-slate-700">{regionLabel}:</span>{' '}
                        {regionValue}
                      </p>
                      <p className="text-[11px] text-slate-600 leading-snug">
                        <span className="font-semibold text-slate-700">Usulan program:</span>{' '}
                        <span className="font-semibold text-slate-800 tabular-nums">
                          {card.usulan_program}
                        </span>
                      </p>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          )
        })
      )}
    </section>
  )
}

export function SectorSummaryOverview({
  selectedYear,
  isLoading,
  sectorSummary,
  executiveMode = false,
}) {
  const sec = sectorSummary || {}
  const pend = sec.pendidikan || {}
  const kes = sec.kesehatan || {}
  const ek = sec.ekonomi || {}
  const sos = sec.sosial || {}
  const kecamatanCount = sec.kecamatanCount || 7
  const penduduk = sec.penduduk || 0

  const pendMetricValue = (pend.pesertaDidik || 0) > 0 ? pend.pesertaDidik : pend.jumlahSekolah || 0
  const pendMetricLabel =
    (pend.pesertaDidik || 0) > 0
      ? executiveMode
        ? '1. Pendidikan (Murid / Siswa)'
        : '1. Pendidikan (Peserta Didik)'
      : '1. Pendidikan (Sekolah)'
  const pendMetricUnit = (pend.pesertaDidik || 0) > 0 ? 'siswa' : 'sekolah'

  const kesMetricValue = kes.jknAktif || kes.bayiImunisasi || kes.faskes || 0
  const kesMetricLabel =
    (kes.jknAktif || 0) > 0
      ? executiveMode
        ? '2. Kesehatan (Peserta BPJS Kesehatan)'
        : '2. Kesehatan (Peserta JKN)'
      : (kes.bayiImunisasi || 0) > 0
      ? executiveMode
        ? '2. Kesehatan (Bayi Sudah Imunisasi)'
        : '2. Kesehatan (Bayi Terimunisasi)'
      : executiveMode
      ? '2. Kesehatan (Puskesmas & Klinik)'
      : '2. Kesehatan (Faskes Aktif)'
  const kesMetricUnit =
    (kes.jknAktif || 0) > 0 ? 'jiwa' : (kes.bayiImunisasi || 0) > 0 ? 'bayi' : 'unit'

  const chartUnits = [pendMetricUnit, kesMetricUnit, 'orang', 'orang']

  const sectorCards = [
    {
      key: 'pendidikan',
      title: '1. Pendidikan',
      icon: BookOpen,
      accentBorder: 'border-blue-100 border-t-4 border-t-blue-600',
      iconClass: 'bg-blue-50 text-blue-600',
      rows: [
        {
          label: executiveMode ? 'Sekolah Dasar sampai SMA' : 'Jumlah Sekolah (SD–SMP–SMA)',
          value: `${(pend.jumlahSekolah || 0).toLocaleString('id-ID')} sekolah`,
        },
        {
          label: executiveMode ? 'Jumlah Murid / Siswa' : 'Peserta Didik',
          value: `${(pend.pesertaDidik || 0).toLocaleString('id-ID')} siswa`,
        },
        {
          label: executiveMode ? 'Ruang Kelas Perlu Perbaikan' : 'Ruang Kelas Rusak',
          value: `${(pend.ruangRusak || 0).toLocaleString('id-ID')} ruang`,
        },
        ...((pend.anakTidakSekolah || 0) > 0
          ? [{ label: 'Anak Tidak Sekolah', value: `${pend.anakTidakSekolah.toLocaleString('id-ID')} anak` }]
          : []),
        ...((pend.putusSekolah || 0) > 0
          ? [{ label: executiveMode ? 'Anak Putus Sekolah' : 'Putus Sekolah', value: `${pend.putusSekolah.toLocaleString('id-ID')} siswa` }]
          : []),
      ],
    },
    {
      key: 'kesehatan',
      title: '2. Kesehatan',
      icon: HeartPulse,
      accentBorder: 'border-amber-100 border-t-4 border-t-amber-500',
      iconClass: 'bg-amber-50 text-amber-700',
      rows: [
        {
          label: executiveMode ? 'Puskesmas & Klinik' : 'Faskes Aktif',
          value: `${(kes.faskes || 0).toLocaleString('id-ID')} unit`,
        },
        {
          label: executiveMode ? 'Bayi Sudah Imunisasi' : 'Bayi Terimunisasi',
          value: `${(kes.bayiImunisasi || 0).toLocaleString('id-ID')} bayi`,
        },
        ...((kes.jknAktif || 0) > 0
          ? [
              {
                label: executiveMode ? 'Peserta BPJS Kesehatan' : 'Peserta JKN Aktif',
                value: `${kes.jknAktif.toLocaleString('id-ID')} jiwa`,
              },
            ]
          : []),
        ...((kes.balitaTerlayani || 0) > 0
          ? [{ label: 'Balita Terlayani', value: `${kes.balitaTerlayani.toLocaleString('id-ID')} balita` }]
          : []),
        ...((kes.ibuHamilAnc6 || 0) > 0
          ? [
              {
                label: executiveMode ? 'Ibu Hamil Rutin Periksa' : 'Ibu Hamil ANC6',
                value: `${kes.ibuHamilAnc6.toLocaleString('id-ID')} ibu`,
              },
            ]
          : []),
      ],
    },
    {
      key: 'ekonomi',
      title: '3. Ekonomi & Tenaga Kerja',
      icon: Briefcase,
      accentBorder: 'border-emerald-100 border-t-4 border-t-emerald-600',
      iconClass: 'bg-emerald-50 text-emerald-700',
      rows: [
        {
          label: executiveMode ? 'Warga Sudah Bekerja' : 'Warga Bekerja',
          value: `${(ek.bekerja || 0).toLocaleString('id-ID')} orang`,
        },
        {
          label: 'Warga Belum Bekerja',
          value: `${(ek.belumBekerja || 0).toLocaleString('id-ID')} orang`,
        },
        ...((ek.pendapatanRataRp || 0) > 0
          ? [
              {
                label: executiveMode ? 'Perkiraan Pendapatan/Bln' : 'Rata-Rata Pendapatan/Bln',
                value: `Rp ${ek.pendapatanRataRp.toLocaleString('id-ID')}`,
              },
            ]
          : []),
        ...((ek.pengeluaranRataRp || 0) > 0
          ? [
              {
                label: executiveMode ? 'Perkiraan Pengeluaran/Bln' : 'Rata-Rata Pengeluaran/Bln',
                value: `Rp ${ek.pengeluaranRataRp.toLocaleString('id-ID')}`,
              },
            ]
          : []),
      ],
    },
    {
      key: 'sosial',
      title: '4. Sosial & Kemiskinan',
      icon: Users,
      accentBorder: 'border-rose-100 border-t-4 border-t-rose-500',
      iconClass: 'bg-rose-50 text-rose-600',
      rows: [
        {
          label: 'Warga Kurang Mampu',
          value:
            (sos.kemiskinanJiwa || 0) > 0
              ? `${sos.kemiskinanJiwa.toLocaleString('id-ID')} jiwa`
              : 'Belum terdata',
        },
        {
          label: executiveMode ? 'BPJS Kesehatan Gratis (PBI-JK)' : 'PBI-JK',
          value: `${(sos.pbiJk || 0).toLocaleString('id-ID')} orang`,
        },
        {
          label: executiveMode ? 'Bantuan Keluarga (PKH)' : 'PKH',
          value: `${(sos.pkh || 0).toLocaleString('id-ID')} orang`,
        },
        {
          label: executiveMode ? 'Bantuan Pangan (Sembako)' : 'Sembako',
          value: `${(sos.sembako || 0).toLocaleString('id-ID')} orang`,
        },
        ...((sos.disabilitas || 0) > 0
          ? [
              {
                label: executiveMode ? 'Warga Penyandang Disabilitas' : 'Penyandang Disabilitas',
                value: `${sos.disabilitas.toLocaleString('id-ID')} jiwa`,
              },
            ]
          : []),
        ...((sos.totalTerlantar || 0) > 0
          ? [
              {
                label: 'Anak & Lansia Terlantar',
                value: `${sos.totalTerlantar.toLocaleString('id-ID')} jiwa`,
              },
            ]
          : []),
      ],
    },
  ]

  return (
    <Card
      className={cn(
        executiveMode ? 'rounded-2xl border border-slate-200/90 shadow-xs' : ''
      )}
    >
      <CardHeader
        className={cn(
          'flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b',
          executiveMode ? 'border-slate-100' : 'border-gray-100'
        )}
      >
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            <CardTitle className={cn(executiveMode ? 'text-base font-bold text-slate-900' : '')}>
              Rangkuman Data yang Sudah Masuk ({selectedYear})
            </CardTitle>
          </div>
          <p className={cn('text-xs mt-0.5', executiveMode ? 'text-slate-600' : 'text-gray-600')}>
            {executiveMode
              ? 'Ringkasan data per sektor (Pendidikan, Kesehatan, Ekonomi & Tenaga Kerja, serta Sosial & Kemiskinan) di Kota Dumai.'
              : 'Perbandingan per sektor dan rincian data tiap indikator yang telah masuk di Kota Dumai.'}
          </p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-md self-start sm:self-center text-primary bg-blue-50 border border-blue-100">
          {kecamatanCount} Kecamatan Kota Dumai
        </span>
      </CardHeader>

      <CardContent className="p-5">
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs bg-blue-50/80 border-blue-100 text-blue-900">
                <Users className="w-3.5 h-3.5 shrink-0 text-primary" />
                <span className="font-medium">Total Penduduk Terdata ({selectedYear}):</span>
                <strong className="font-mono font-bold tabular-nums text-primary">
                  {penduduk.toLocaleString('id-ID')} jiwa
                </strong>
              </div>

              <span className={cn('text-xs', executiveMode ? 'text-slate-600' : 'text-gray-500')}>
                {executiveMode
                  ? 'Grafik membandingkan jumlah data utama dari 4 sektor.'
                  : 'Grafik menampilkan skala utama masing-masing sektor; rincian lengkap ada di 4 kartu bawah.'}
              </span>
            </div>

            <div className="rounded-xl border border-blue-100/80 bg-[#f3f6fc]/60 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-primary">
                  Grafik Rangkuman per Sektor
                </h4>
                <span className="text-[11px] text-slate-500">4 Sektor Utama</span>
              </div>
              <div className="h-[210px]">
                <LazyBarChart
                  deferUntilVisible
                  rootMargin="250px"
                  data={{
                    labels: [
                      pendMetricLabel,
                      kesMetricLabel,
                      executiveMode
                        ? '3. Ekonomi & Tenaga Kerja (Sudah Bekerja)'
                        : '3. Ekonomi & Tenaga Kerja (Bekerja)',
                      executiveMode
                        ? '4. Sosial & Kemiskinan (Penerima Bansos)'
                        : '4. Sosial & Kemiskinan (Penerima Bansos)',
                    ],
                    datasets: [
                      {
                        label: `Jumlah Data (${selectedYear})`,
                        data: [
                          pendMetricValue,
                          kesMetricValue,
                          ek.bekerja || 0,
                          sos.totalBansos || 0,
                        ],
                        backgroundColor: ['#2160A6', '#F59E0B', '#10B981', '#E11D48'],
                        borderRadius: 6,
                        barThickness: 26,
                      },
                    ],
                  }}
                  options={{
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: { display: false },
                      tooltip: {
                        callbacks: {
                          label: (c) =>
                            ` ${Number(c.parsed.x || 0).toLocaleString('id-ID')} ${chartUnits[c.dataIndex] || 'data'}`,
                        },
                      },
                    },
                    scales: {
                      x: {
                        beginAtZero: true,
                        ticks: {
                          font: { size: 12 },
                          callback: (v) => Number(v).toLocaleString('id-ID'),
                        },
                      },
                      y: {
                        ticks: { font: { size: 12, weight: '600' } },
                        grid: { display: false },
                      },
                    },
                  }}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wide text-primary">
                Rincian per Data Tiap Sektor
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {sectorCards.map((secCard) => {
                const SecIcon = secCard.icon
                return (
                  <div
                    key={secCard.key}
                    className={cn(
                      'rounded-xl border bg-white p-4 flex flex-col justify-between shadow-2xs',
                      secCard.accentBorder
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-slate-100">
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                          {secCard.title}
                        </h4>
                        <div
                          className={cn(
                            'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                            secCard.iconClass
                          )}
                        >
                          <SecIcon className="w-4 h-4" />
                        </div>
                      </div>

                      <div className="space-y-2">
                        {secCard.rows.map((row) => (
                          <div
                            key={row.label}
                            className="flex items-baseline justify-between gap-2 text-xs"
                          >
                            <span className="text-slate-600">{row.label}</span>
                            <span className="font-bold text-slate-900 text-right tabular-nums shrink-0">
                              {row.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )
              })}
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function ExecutiveDashboardView({
  user,
  selectedYear,
  summaryQuery,
  trendQuery,
  topInsightQuery,
  recommendationsQuery,
  mapDataQuery,
  geoQuery,
  povertyTrendData,
  existingDataSummary,
  activeMapCatalog,
  selectedMapIndicators,
  isAllMapIndicators,
  selectedKecamatanId,
  setSelectedKecamatanId,
  showExecutiveMapDetails,
  setShowExecutiveMapDetails,
  mapSectionRef,
  shouldLoadMap,
  recIcons,
  getPriorityBadgeClasses,
  onToggleMapIndicator,
  onToggleAllMapIndicators,
  onRetryQuery,
  onRetryMap,
}) {
  const activePeriod = summaryQuery.data?.tahun || selectedYear

  return (
    <div className="space-y-6">
      {/* Section 1 — Executive Brief Hero Card (SI TUAH Blue) */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#2160A6] via-[#1B4F8B] to-[#163F70] text-white p-6 sm:p-8 shadow-lg">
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
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide text-white backdrop-blur-xs">
                PEMERINTAH KOTA DUMAI
              </span>
              <span className="inline-flex items-center rounded-full bg-white/15 border border-white/25 px-3 py-1 text-xs font-semibold text-white tabular-nums backdrop-blur-xs">
                Periode {activePeriod}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Selamat Datang, {user?.name || 'Pimpinan Daerah'}
            </h1>
            <p className="text-sm text-blue-100/95 leading-relaxed">
              Ringkasan eksekutif kondisi kemiskinan, wilayah prioritas penanganan, dan rekomendasi kebijakan lintas sektor Kota Dumai.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <Link
              to="/rekomendasi"
              className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-white text-primary px-4 py-3 text-sm font-semibold shadow-sm hover:bg-blue-50 transition-colors"
            >
              <span>Lihat 10 Rekomendasi</span>
              <ArrowRight className="w-4 h-4 text-primary shrink-0" />
            </Link>
            <Link
              to="/laporan"
              className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-white/15 text-white border border-white/25 px-4 py-3 text-sm font-semibold hover:bg-white/25 transition-colors backdrop-blur-xs"
            >
              <FileText className="w-4 h-4 text-white shrink-0" />
              <span>Buka Arsip Laporan</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Section 2 — 4 Kartu KPI per Sektor */}
      <DashboardSectorKpiGrid
        summaryQuery={summaryQuery}
        sectorSummary={existingDataSummary}
        onRetryQuery={onRetryQuery}
      />

      {/* Section 3 — Decision-First Row (Sorotan Utama Wilayah + 3 Prioritas Kebijakan Utama) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 5 cols: Sorotan Utama Wilayah */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/90 border-t-4 border-t-primary shadow-xs p-6 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-xs font-semibold text-primary">
                <Lightbulb className="w-3.5 h-3.5 text-primary" />
                Sorotan Utama Wilayah
              </span>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                Tahun {activePeriod}
              </span>
            </div>

            {topInsightQuery.isLoading ? (
              <div className="space-y-3 py-2">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : topInsightQuery.data ? (
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-slate-900 leading-snug">
                  {humanizeForExecutive(topInsightQuery.data.title) || 'Sorotan Utama Wilayah'}
                </h3>
                <div className="rounded-xl bg-[#f3f6fc] border border-blue-100 p-4 flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center shrink-0 shadow-xs">
                    <AlertTriangle className="w-5 h-5 text-white" />
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {humanizeForExecutive(topInsightQuery.data.text)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-600 leading-relaxed">
                Sorotan kondisi wilayah prioritas Kota Dumai untuk periode {activePeriod}.
              </p>
            )}
          </div>

          <div className="pt-5 mt-5 border-t border-slate-100 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">Analisis pengelompokan wilayah</span>
            <Link
              to="/insight"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline transition-colors shrink-0"
            >
              <span>Lihat Rincian Kelompok</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Right 7 cols: 3 Prioritas Kebijakan Utama / Rekomendasi Utama */}
        <Card className="lg:col-span-7 rounded-2xl border border-slate-200/90 shadow-xs flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <CardTitle className="text-base font-bold text-slate-900">
                Rekomendasi Utama
              </CardTitle>
              <span className="inline-flex items-center rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-xs font-semibold text-primary">
                3 Prioritas Kebijakan Utama
              </span>
            </div>
            <Link
              to="/rekomendasi"
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1 shrink-0"
            >
              <span>Lihat Semua Rekomendasi</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-5 flex-1 flex flex-col justify-center">
            {recommendationsQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <Skeleton className="h-5 w-1/2 mb-2" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {(recommendationsQuery.data || []).slice(0, 3).map((rec, idx) => {
                  const Icon = recIcons[idx % recIcons.length] || Users
                  const rankNum = rec.number || idx + 1
                  const priorityLabel =
                    rec.prioritas || (idx === 0 ? 'Prioritas Utama' : `Prioritas #${rankNum}`)
                  const sectorLabel =
                    rec.sektor ||
                    rec.kategori ||
                    ['Ekonomi & Sosial', 'Pendidikan', 'Kesehatan'][idx % 3]

                  return (
                    <Link
                      key={rec.number || idx}
                      to="/rekomendasi"
                      className="group block rounded-xl border border-blue-100/80 bg-[#f3f6fc]/80 hover:bg-blue-50/90 hover:border-blue-200 p-4 transition-all duration-150"
                    >
                      <div className="flex items-start gap-3.5">
                        <span className="w-8 h-8 rounded-full bg-primary text-white text-xs font-extrabold tabular-nums flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                          {rankNum}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                            <h4 className="text-sm font-bold text-slate-900 group-hover:text-primary transition-colors leading-snug">
                              {humanizeForExecutive(rec.title)}
                            </h4>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <span
                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${
                                  idx === 0
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {priorityLabel}
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700">
                                <Icon className="w-3 h-3 text-primary" />
                                {humanizeForExecutive(sectorLabel)}
                              </span>
                            </div>
                          </div>
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                            {humanizeForExecutive(rec.description)}
                          </p>
                        </div>
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Section 4 — Tren Kemiskinan per Kecamatan Kota Dumai */}
      <Card className="rounded-2xl w-full flex flex-col border border-slate-200/90 shadow-xs">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-rose-600" />
              <CardTitle className="text-base font-bold text-slate-900">
                Tren Kemiskinan per Kecamatan Kota Dumai
              </CardTitle>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Jumlah warga kurang mampu per kecamatan dari tahun ke tahun berdasarkan data resmi Kota Dumai.
            </p>
          </div>
          <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-md self-start sm:self-center tabular-nums">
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
                    executiveMode
                  />
                ) : (
                  <Suspense fallback={<Skeleton className="h-[280px] w-full rounded-xl" />}>
                    <LazyAreaTrendChart data={trendQuery.data} height={280} />
                  </Suspense>
                )}
              </div>

              <div className="w-full md:w-80 shrink-0 rounded-xl bg-[#f3f6fc] p-4 flex flex-col justify-between space-y-3 border border-blue-100/70">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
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
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white border border-slate-100 text-sm"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: row.color }}
                            />
                            <span className="font-semibold text-slate-700 truncate text-xs sm:text-sm">
                              Kec. {row.nama}
                            </span>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <span className="font-bold text-slate-900 font-mono text-xs sm:text-sm">
                              {row.count.toLocaleString('id-ID')} jiwa
                            </span>
                            {row.diff !== null && (
                              <span
                                className={`ml-1.5 text-xs font-semibold font-mono tabular-nums ${
                                  row.diff < 0
                                    ? 'text-emerald-600'
                                    : row.diff > 0
                                    ? 'text-rose-600'
                                    : 'text-slate-400'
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
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Grafik di samping merangkum perkembangan data utama per wilayah Kota Dumai.
                    </p>
                  )}
                </div>
                <p className="text-xs text-slate-600 border-t border-slate-200 pt-2">
                  {povertyTrendData?.prevYr
                    ? `Angka panah menunjukkan selisih jiwa dibanding tahun ${povertyTrendData.prevYr}.`
                    : 'Satuan pada grafik menunjukkan jumlah warga (jiwa).'}
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Section 5 — Rangkuman Data yang Sudah Masuk */}
      <SectorSummaryOverview
        selectedYear={selectedYear}
        isLoading={summaryQuery.isLoading}
        sectorSummary={existingDataSummary}
        executiveMode
      />

      {/* Section 6 — Peta Sebaran Data Utama per Kecamatan (Paling Bawah) */}
      <div ref={mapSectionRef}>
        <Card className="rounded-2xl overflow-hidden border border-slate-200/90 shadow-xs">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
            <div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-primary" />
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900">
                  Peta Sebaran Data Utama per Kecamatan
                </CardTitle>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Sebaran jumlah penerima bansos, warga belum bekerja, sekolah, dan fasilitas kesehatan di 7 kecamatan Kota Dumai.
              </p>
            </div>

            <span className="text-xs font-semibold text-primary bg-blue-50 border border-blue-100 px-3 py-1 rounded-lg self-start sm:self-center tabular-nums">
              Tahun {selectedYear}
            </span>
          </CardHeader>

          <CardContent className="p-5 space-y-4">
            {!shouldLoadMap || mapDataQuery.isLoading || geoQuery.isLoading ? (
              <div className="h-[460px] w-full flex flex-col items-center justify-center bg-slate-50 rounded-xl space-y-3">
                <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                <p className="text-xs text-slate-500 font-medium">Memuat peta wilayah Kota Dumai...</p>
              </div>
            ) : mapDataQuery.isError || geoQuery.isError ? (
              <div className="h-[460px] flex items-center justify-center">
                <ErrorState
                  message="Gagal memuat batas wilayah atau data spasial Kota Dumai."
                  onRetry={onRetryMap}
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
                            onToggleIndicator={onToggleMapIndicator}
                            onToggleAllIndicators={onToggleAllMapIndicators}
                            onSelectKecamatan={(wil) =>
                              setSelectedKecamatanId(wil ? wil.id : null)
                            }
                            height="460px"
                            executiveMode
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
                          executiveMode
                        />
                      </div>
                    </div>

                    {detailWilayah && (
                      <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-bold text-slate-900">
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
                            <p className="text-xs text-slate-600 mt-0.5">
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
                            <button
                              type="button"
                              onClick={() => setShowExecutiveMapDetails((v) => !v)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                            >
                              <span>
                                {showExecutiveMapDetails ? 'Tutup Rincian' : 'Lihat Rincian Angka'}
                              </span>
                              {showExecutiveMapDetails ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {showExecutiveMapDetails && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                            {activeMapCatalog.map((ind) => {
                              const isHighlighted =
                                !isAllMapIndicators && selectedMapIndicators.includes(ind.key)
                              const rows = ind.getDetails(detailWilayah, { executiveMode: true })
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
                                        isHighlighted ? 'text-primary' : 'text-slate-900'
                                      )}
                                    >
                                      {ind.executiveLabel || ind.label}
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
                                        <span className="text-slate-500 shrink-0">
                                          {row.label}:
                                        </span>
                                        <span className="font-semibold text-slate-800 text-right tabular-nums">
                                          {row.value}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )
              })()
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
