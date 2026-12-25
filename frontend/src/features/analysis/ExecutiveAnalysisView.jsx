import React, { Suspense, lazy, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BarChart2,
  ChevronDown,
  ChevronUp,
  Download,
  HelpCircle,
  Info,
  MapPin,
  RefreshCw,
  RotateCcw,
} from 'lucide-react'
import { dashboardApi, geoApi } from '@/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Skeleton'
import { ErrorState } from '@/components/ui/ErrorState'
import { MapLegend } from '@/components/map/MapLegend'
import {
  ALL_EXECUTIVE_MAP_INDICATOR_KEYS,
  EXECUTIVE_MAP_INDICATORS,
  computeWilayahMetrics,
} from '@/components/map/mapIndicators'
import { humanizeForExecutive, toTitleCaseRegion } from '@/utils/displayText'
import { LazyBarChart } from '@/components/charts/LazyBarChart'

const KecamatanTrendChart = lazy(() =>
  import('@/components/charts/KecamatanTrendChart').then((m) => ({
    default: m.KecamatanTrendChart,
  }))
)
const MapChoropleth = lazy(() =>
  import('@/components/map/MapChoropleth').then((m) => ({ default: m.MapChoropleth }))
)

const EXECUTIVE_QUESTIONS = [
  {
    id: 'P1',
    nomor: 1,
    label: '1. Sektor apa yang paling berkaitan dengan kemiskinan?',
  },
  {
    id: 'P3',
    nomor: 2,
    label: '2. Bagaimana pengelompokan dan ciri tiap kelompok wilayah?',
  },
  {
    id: 'P5',
    nomor: 3,
    label: '3. Wilayah yang paling membutuhkan perhatian',
  },
  {
    id: 'P11',
    nomor: 4,
    label: '4. Bagaimana perkembangan tren tiap kecamatan dari tahun ke tahun?',
  },
  {
    id: 'P12',
    nomor: 5,
    label: '5. Bagaimana sebaran data utama di peta wilayah?',
  },
]

const KECAMATAN_COLORS = [
  '#1D4ED8',
  '#DC2626',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#BE185D',
]

const SECTOR_KEY_MAP = {
  multisektor: { label: 'Gabungan Semua Sektor', field: 'multisektor', kelField: 'skor_kebutuhan_multisektor' },
  pendidikan: { label: 'Pendidikan', field: 'pendidikan', kelField: 'skor_kebutuhan_pendidikan' },
  kesehatan: { label: 'Kesehatan', field: 'kesehatan', kelField: 'skor_kebutuhan_kesehatan' },
  ekonomi: { label: 'Ekonomi', field: 'ekonomi', kelField: 'skor_kebutuhan_ekonomi' },
  sosial: { label: 'Sosial', field: 'sosial', kelField: 'skor_kebutuhan_sosial' },
}

const SECTOR_FALLBACK_TRIGGER = {
  Pendidikan: 'Anak Tidak Sekolah / Putus Sekolah',
  Kesehatan: 'Cakupan Layanan Kesehatan & JKN',
  Ekonomi: 'Pendapatan & Warga Belum Bekerja',
  Sosial: 'Warga Terlantar & Penyandang Disabilitas',
}

const fmtNum = (v, digits = 2) =>
  Number(v ?? 0).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })

const fmtSignedCorr = (v) => {
  const num = Number(v ?? 0)
  const rounded = Math.round(num * 100) / 100
  if (Object.is(rounded, -0) || rounded === 0) return fmtNum(0, 2)
  return rounded > 0 ? `+${fmtNum(rounded, 2)}` : fmtNum(rounded, 2)
}

const fmtInt = (v) => Math.round(Number(v ?? 0)).toLocaleString('id-ID')

const getCorrLevelLabel = (val) => {
  const abs = Math.abs(Number(val ?? 0))
  if (abs < 0.05) return 'Hampir Tidak Berkaitan'
  if (abs >= 0.3) return 'Kaitan Erat'
  if (abs >= 0.15) return 'Kaitan Sedang'
  return 'Kaitan Ringan'
}

const describeCorrPlain = (val) => {
  const num = Number(val ?? 0)
  const abs = Math.abs(num)
  if (abs < 0.05) return 'Hampir tidak ada kaitan langsung'
  const strength = abs >= 0.3 ? 'Kaitan erat' : abs >= 0.15 ? 'Kaitan sedang' : 'Kaitan ringan'
  if (num > 0) {
    return `${strength} & searah (beban bidang ini naik, kemiskinan ikut naik)`
  }
  return `${strength} & berlawanan arah (kondisi bidang ini membaik, kemiskinan cenderung turun)`
}

const getPlainPriorityInfo = (score, rank) => {
  const num = Number(score ?? 0)
  if (num >= 0.9 || rank === 1) {
    return {
      label: 'Sangat Tinggi',
      badgeClass: 'bg-rose-50 text-rose-800 border border-rose-200',
    }
  }
  if (num >= 0.6 || (rank != null && rank <= 3)) {
    return {
      label: 'Tinggi',
      badgeClass: 'bg-amber-50 text-amber-900 border border-amber-200',
    }
  }
  return {
    label: 'Sedang',
    badgeClass: 'bg-slate-100 text-slate-800 border border-slate-200',
  }
}

const getRealTotalFromItem = (item, sectorKey) => {
  if (!item) return 0
  if (sectorKey === 'multisektor') {
    if (item.total_masalah !== undefined && item.total_masalah !== null) {
      return Math.round(Number(item.total_masalah))
    }
    return Math.round(Number(item.kemiskinan_jiwa ?? item.multisektor ?? 0))
  }
  if (item.sector_totals && item.sector_totals[sectorKey] !== undefined) {
    return Math.round(Number(item.sector_totals[sectorKey]))
  }
  return Math.round(Number(item[sectorKey] ?? 0))
}

const toKecSlug = (val) => String(val || '').trim().toLowerCase().replace(/\s+/g, '-')

const getHeatmapStyle = (val) => {
  const num = Number(val ?? 0)
  const abs = Math.abs(num)
  if (abs < 0.03) return { backgroundColor: '#f8fafc', color: '#475569' }
  const alpha = Math.min(0.85, Math.max(0.12, abs * 1.6))
  if (num > 0) {
    return {
      backgroundColor: `rgba(220, 38, 38, ${alpha})`,
      color: alpha >= 0.45 ? '#ffffff' : '#991b1b',
    }
  }
  return {
    backgroundColor: `rgba(37, 99, 235, ${alpha})`,
    color: alpha >= 0.45 ? '#ffffff' : '#1e3a8a',
  }
}

export function ExecutiveAnalysisView({
  data,
  isLoading,
  isError,
  error,
  selectedYear,
  onRefresh,
  isRefreshing,
  allowManagementControls = false,
  roleLabel = 'Tampilan Pimpinan',
  availableYears = ['2026', '2025', '2024', '2023'],
  appliedFilters,
  onUpdateViewFilters,
  onResetFilters,
  onExportSuccess,
}) {
  const isExecutive = !allowManagementControls
  const [localQuestionId, setLocalQuestionId] = useState('P1')
  const [localKecamatan, setLocalKecamatan] = useState('SEMUA')
  const [localTrendSector, setLocalTrendSector] = useState('multisektor')
  const [showKelurahanDetails, setShowKelurahanDetails] = useState(() => allowManagementControls)
  const [selectedMapKecId, setSelectedMapKecId] = useState(null)
  const [selectedMapIndicators, setSelectedMapIndicators] = useState(
    ALL_EXECUTIVE_MAP_INDICATOR_KEYS
  )

  const questionId = allowManagementControls
    ? appliedFilters?.questionId || 'P1'
    : localQuestionId
  const selectedKecamatan = allowManagementControls
    ? appliedFilters?.kecamatan || 'SEMUA'
    : localKecamatan
  const selectedKelurahan = allowManagementControls
    ? appliedFilters?.kelurahan || 'SEMUA'
    : 'SEMUA'
  const trendSector = allowManagementControls
    ? appliedFilters?.temporalSector || 'multisektor'
    : localTrendSector

  const questions = useMemo(
    () => data?.dua_belas_pertanyaan || data?.questions || [],
    [data?.dua_belas_pertanyaan, data?.questions]
  )
  const kelurahanDetail = useMemo(() => data?.kelurahan_detail || [], [data?.kelurahan_detail])

  const kecamatanOptions = useMemo(
    () => Array.from(new Set(kelurahanDetail.map((k) => k.kecamatan).filter(Boolean))).sort(),
    [kelurahanDetail]
  )

  const draftKelurahanOptions = useMemo(() => {
    const base =
      selectedKecamatan === 'SEMUA'
        ? kelurahanDetail
        : kelurahanDetail.filter((k) => k.kecamatan === selectedKecamatan)
    return [...base].sort((a, b) =>
      String(a.nama_wilayah || '').localeCompare(String(b.nama_wilayah || ''))
    )
  }, [kelurahanDetail, selectedKecamatan])

  const filteredKel = useMemo(() => {
    return kelurahanDetail.filter((k) => {
      if (selectedKecamatan !== 'SEMUA' && k.kecamatan !== selectedKecamatan) return false
      if (selectedKelurahan !== 'SEMUA' && String(k.kode_wilayah) !== String(selectedKelurahan)) {
        return false
      }
      return true
    })
  }, [kelurahanDetail, selectedKecamatan, selectedKelurahan])

  const sortedKelByMultisektor = useMemo(
    () =>
      [...filteredKel].sort(
        (a, b) => Number(b.skor_kebutuhan_multisektor ?? 0) - Number(a.skor_kebutuhan_multisektor ?? 0)
      ),
    [filteredKel]
  )

  // P5 trigger lookups (Pemicu Utama per kelurahan & per kecamatan)
  const p5Meta = useMemo(() => {
    const p5 = questions.find((q) => q.id === 'P5')
    const kelByKode = new Map()
    ;(p5?.tabel || []).forEach((row) => {
      if (row?.kode_wilayah) {
        kelByKode.set(String(row.kode_wilayah), row)
      }
    })
    const kecMap = new Map()
    ;(p5?.secondary_chart?.pemicu_per_kecamatan || []).forEach((row) => {
      if (row?.kecamatan) {
        kecMap.set(String(row.kecamatan).toUpperCase(), row)
      }
    })
    return { p5, kelByKode, kecMap }
  }, [questions])

  // Global Top 3 Kecamatan & Top 10 Kelurahan ranks (across full city dataset)
  const citywideRankMaps = useMemo(() => {
    const kecTotals = new Map()
    kelurahanDetail.forEach((k) => {
      const kec = String(k.kecamatan || 'LAINNYA').toUpperCase()
      const cur = kecTotals.get(kec) || { sum: 0, count: 0 }
      cur.sum += Number(k.skor_kebutuhan_multisektor ?? 0)
      cur.count += 1
      kecTotals.set(kec, cur)
    })
    const kecRank = new Map()
    Array.from(kecTotals.entries())
      .map(([kec, st]) => ({ kec, avg: st.count ? st.sum / st.count : 0 }))
      .sort((a, b) => b.avg - a.avg)
      .forEach((item, idx) => {
        kecRank.set(item.kec, idx + 1)
      })

    const kelRank = new Map()
    ;[...kelurahanDetail]
      .sort((a, b) => {
        const ra = Number(a.peringkat_topsis)
        const rb = Number(b.peringkat_topsis)
        if (Number.isFinite(ra) && Number.isFinite(rb) && ra !== rb) return ra - rb
        return Number(b.skor_kebutuhan_multisektor ?? 0) - Number(a.skor_kebutuhan_multisektor ?? 0)
      })
      .forEach((item, idx) => {
        kelRank.set(String(item.kode_wilayah), idx + 1)
      })

    return { kecRank, kelRank }
  }, [kelurahanDetail])

  const activeRawQuestion = useMemo(() => {
    return questions.find((q) => q.id === questionId) || questions[0] || null
  }, [questions, questionId])

  const mapDataQuery = useQuery({
    queryKey: ['dashboard-map', selectedYear],
    queryFn: () => dashboardApi.getMapData({ tahun: selectedYear }),
    enabled: questionId === 'P12',
  })

  const geoQuery = useQuery({
    queryKey: ['geo-kecamatan'],
    queryFn: () => geoApi.getKecamatanGeoJson(),
    staleTime: Infinity,
    enabled: questionId === 'P12',
  })

  // Aggregated stats per Kecamatan
  const kecamatanSummary = useMemo(() => {
    const groups = new Map()
    filteredKel.forEach((k) => {
      const kec = k.kecamatan || 'LAINNYA'
      if (!groups.has(kec)) {
        groups.set(kec, {
          kecamatan: kec,
          rows: [],
          c1: 0,
          c2: 0,
        })
      }
      const g = groups.get(kec)
      g.rows.push(k)
      if (k.kode_cluster === 'C01' || k.cluster === 'C1') g.c1 += 1
      else g.c2 += 1
    })

    const avg = (rows, key) =>
      rows.length ? rows.reduce((s, r) => s + Number(r[key] || 0), 0) / rows.length : 0

    return Array.from(groups.values())
      .map((g) => {
        const pend = avg(g.rows, 'skor_kebutuhan_pendidikan')
        const kes = avg(g.rows, 'skor_kebutuhan_kesehatan')
        const eko = avg(g.rows, 'skor_kebutuhan_ekonomi')
        const sos = avg(g.rows, 'skor_kebutuhan_sosial')
        const multi = avg(g.rows, 'skor_kebutuhan_multisektor')
        const sektorPairs = [
          ['Pendidikan', pend],
          ['Kesehatan', kes],
          ['Ekonomi', eko],
          ['Sosial', sos],
        ].sort((a, b) => b[1] - a[1])

        const kelMultiScores = g.rows.map((r) => Number(r.skor_kebutuhan_multisektor ?? 0))
        const minSkor = kelMultiScores.length ? Math.min(...kelMultiScores) : 0
        const maxSkor = kelMultiScores.length ? Math.max(...kelMultiScores) : 0

        let pemicuUtama = ''
        let pemicuSektor = sektorPairs[0][0]
        if (selectedKelurahan === 'SEMUA') {
          const kecPemicu = p5Meta.kecMap.get(String(g.kecamatan).toUpperCase())
          if (kecPemicu?.pemicu_utama && kecPemicu.pemicu_utama !== '-') {
            pemicuUtama = kecPemicu.pemicu_utama
            pemicuSektor = kecPemicu.pemicu_sektor || sektorPairs[0][0]
          }
        }
        if (!pemicuUtama) {
          let bestScore = -Infinity
          g.rows.forEach((r) => {
            const p5Row = p5Meta.kelByKode.get(String(r.kode_wilayah))
            const sc = Number(p5Row?.pemicu_skor ?? r.skor_kebutuhan_multisektor ?? 0)
            if (sc > bestScore) {
              bestScore = sc
              if (p5Row?.pemicu_utama && p5Row.pemicu_utama !== '-') {
                pemicuUtama = p5Row.pemicu_utama
                pemicuSektor = p5Row.pemicu_sektor || r.sektor_dominan || sektorPairs[0][0]
              } else if (p5Row?.indikator_pemicu && p5Row.indikator_pemicu !== '-') {
                pemicuUtama = p5Row.indikator_pemicu
              }
            }
          })
        }
        if (!pemicuUtama) {
          pemicuUtama = SECTOR_FALLBACK_TRIGGER[sektorPairs[0][0]] || 'Kebutuhan Lintas Bidang'
        }

        return {
          kecamatan: g.kecamatan,
          jumlahKelurahan: g.rows.length,
          c1: g.c1,
          c2: g.c2,
          pendidikan: pend,
          kesehatan: kes,
          ekonomi: eko,
          sosial: sos,
          multisektor: multi,
          minSkor,
          maxSkor,
          sektorDominan: sektorPairs[0][0],
          pemicuUtama,
          pemicuSektor,
          kelurahanRows: g.rows,
        }
      })
      .sort((a, b) => b.multisektor - a.multisektor)
  }, [filteredKel, p5Meta, selectedKelurahan])

  // P1: Indicator-to-Indicator correlation matrix + Indicator table (with sector rows fallback for summary)
  const p1Summary = useMemo(() => {
    const p1 = questions.find((q) => q.id === 'P1')
    const rows = p1?.secondary_chart?.sector_rows || []
    const mat =
      p1?.secondary_chart?.matriks_indikator ||
      p1?.secondary_chart?.indicator_matrix ||
      p1?.detail_teknis?.matriks_korelasi_indikator ||
      null
    const rawIndRows = p1?.tabel_indikator || p1?.tabel || []
    const indRows = [...rawIndRows].sort(
      (a, b) => Math.abs(Number(b.spearman_rho ?? 0)) - Math.abs(Number(a.spearman_rho ?? 0))
    )

    return {
      rows,
      indicatorMatrix: mat,
      indicatorRows: indRows,
    }
  }, [questions])

  // P3+P4: Cluster 1 vs Cluster 2 profile
  const clusterSummary = useMemo(() => {
    const c1Rows = filteredKel.filter((r) => r.kode_cluster === 'C01' || r.cluster === 'C1')
    const c2Rows = filteredKel.filter((r) => r.kode_cluster === 'C02' || r.cluster === 'C2')
    const avgOf = (arr, field) =>
      arr.length ? arr.reduce((s, r) => s + Number(r[field] || 0), 0) / arr.length : 0

    return {
      c1Count: c1Rows.length,
      c2Count: c2Rows.length,
      c1Scores: [
        avgOf(c1Rows, 'skor_kebutuhan_pendidikan'),
        avgOf(c1Rows, 'skor_kebutuhan_kesehatan'),
        avgOf(c1Rows, 'skor_kebutuhan_ekonomi'),
        avgOf(c1Rows, 'skor_kebutuhan_sosial'),
      ],
      c2Scores: [
        avgOf(c2Rows, 'skor_kebutuhan_pendidikan'),
        avgOf(c2Rows, 'skor_kebutuhan_kesehatan'),
        avgOf(c2Rows, 'skor_kebutuhan_ekonomi'),
        avgOf(c2Rows, 'skor_kebutuhan_sosial'),
      ],
    }
  }, [filteredKel])

  // P11: Yearly real totals per Kecamatan (or Kelurahan when filtered)
  const kecamatanTrends = useMemo(() => {
    const p11 = questions.find((q) => q.id === 'P11')
    const matrix = p11?.secondary_chart?.temporal_matrix || {}
    const kecTotalsMatrix = p11?.secondary_chart?.kecamatan_temporal_totals || {}
    const years = Array.from(
      new Set([...Object.keys(matrix), ...Object.keys(kecTotalsMatrix)])
    ).sort((a, b) => Number(a) - Number(b))
    const sectorMeta = SECTOR_KEY_MAP[trendSector] || SECTOR_KEY_MAP.multisektor
    const latestYear = years[years.length - 1]

    // Citywide latest-year ranks for Top 3 Kecamatan & Top 10 Kelurahan
    const cityKecRank = new Map()
    if (latestYear) {
      const kecLatestList = kecamatanOptions.map((kec) => {
        const kecObj = Object.values(kecTotalsMatrix[latestYear] || {}).find(
          (e) => String(e.kecamatan || '').toUpperCase() === kec.toUpperCase()
        )
        let val = 0
        if (kecObj) {
          val = getRealTotalFromItem(kecObj, trendSector)
        } else {
          const entries = Object.values(matrix[latestYear] || {}).filter(
            (item) => String(item.kecamatan || '').toUpperCase() === kec.toUpperCase()
          )
          val = entries.reduce((s, item) => s + getRealTotalFromItem(item, trendSector), 0)
        }
        return { kec: kec.toUpperCase(), val }
      })
      kecLatestList
        .sort((a, b) => b.val - a.val)
        .forEach((item, idx) => cityKecRank.set(item.kec, idx + 1))
    }

    const cityKelRank = new Map()
    if (latestYear && matrix[latestYear]) {
      Object.entries(matrix[latestYear])
        .map(([kode, item]) => ({
          kode: String(item.kode_wilayah || kode),
          val: getRealTotalFromItem(item, trendSector),
        }))
        .sort((a, b) => b.val - a.val)
        .forEach((item, idx) => cityKelRank.set(item.kode, idx + 1))
    }

    // Case 1: Specific Kelurahan selected
    if (selectedKelurahan !== 'SEMUA') {
      const kelObj = kelurahanDetail.find(
        (k) => String(k.kode_wilayah) === String(selectedKelurahan)
      )
      const series = years.map((yr) => {
        const yearMap = matrix[yr] || {}
        const item =
          yearMap[String(selectedKelurahan)] ||
          Object.values(yearMap).find(
            (e) => String(e.kode_wilayah) === String(selectedKelurahan)
          )
        return getRealTotalFromItem(item, trendSector)
      })
      const first = series[0] ?? 0
      const last = series[series.length - 1] ?? 0
      const rawKelName =
        kelObj?.nama_wilayah ||
        years.map((yr) => matrix[yr]?.[String(selectedKelurahan)]?.nama_wilayah).find(Boolean) ||
        String(selectedKelurahan)
      const displayLabel = isExecutive
        ? `Kelurahan ${toTitleCaseRegion(rawKelName)}`
        : `Kel. ${toTitleCaseRegion(rawKelName)}`
      const rank = cityKelRank.get(String(selectedKelurahan)) ?? null
      return {
        years,
        byKec: years.length
          ? [
              {
                id: String(selectedKelurahan),
                kecamatan: rawKelName,
                displayLabel,
                color: KECAMATAN_COLORS[0],
                series,
                latestTotal: last,
                delta: last - first,
                cityRank: rank,
                isTopHighlight: rank !== null && rank <= 10,
              },
            ]
          : [],
        sectorLabel: sectorMeta.label,
        isKelurahanMode: true,
      }
    }

    // Case 2: Specific Kecamatan selected -> show its Kelurahan (Top 10 kelurahan highlight)
    if (selectedKecamatan !== 'SEMUA') {
      const kelCodesInKec = new Map()
      kelurahanDetail
        .filter((k) => String(k.kecamatan || '').toUpperCase() === selectedKecamatan.toUpperCase())
        .forEach((k) => {
          kelCodesInKec.set(String(k.kode_wilayah), k.nama_wilayah)
        })
      years.forEach((yr) => {
        Object.entries(matrix[yr] || {}).forEach(([kode, item]) => {
          if (String(item.kecamatan || '').toUpperCase() === selectedKecamatan.toUpperCase()) {
            const kw = String(item.kode_wilayah || kode)
            if (!kelCodesInKec.has(kw)) {
              kelCodesInKec.set(kw, item.nama_wilayah || kw)
            }
          }
        })
      })

      const rows = Array.from(kelCodesInKec.entries())
        .map(([kw, rawName]) => {
          const series = years.map((yr) => {
            const yearMap = matrix[yr] || {}
            const item =
              yearMap[kw] ||
              Object.values(yearMap).find((e) => String(e.kode_wilayah) === kw)
            return getRealTotalFromItem(item, trendSector)
          })
          const first = series[0] ?? 0
          const last = series[series.length - 1] ?? 0
          const rank = cityKelRank.get(kw) ?? null
          return {
            id: kw,
            kecamatan: rawName || kw,
            displayLabel: isExecutive
              ? `Kelurahan ${toTitleCaseRegion(rawName || kw)}`
              : `Kel. ${toTitleCaseRegion(rawName || kw)}`,
            series,
            latestTotal: last,
            delta: last - first,
            cityRank: rank,
            isTopHighlight: rank !== null && rank <= 10,
          }
        })
        .sort((a, b) => b.latestTotal - a.latestTotal)
        .map((item, idx) => ({
          ...item,
          color: KECAMATAN_COLORS[idx % KECAMATAN_COLORS.length],
        }))

      return {
        years,
        byKec: rows,
        sectorLabel: sectorMeta.label,
        isKelurahanMode: true,
      }
    }

    // Case 3: All Kecamatan -> sorted descending by latest year's total, Top 3 Kecamatan highlighted
    const byKec = kecamatanOptions
      .map((kec) => {
        const series = years.map((yr) => {
          const kecEntry = Object.values(kecTotalsMatrix[yr] || {}).find(
            (item) => String(item.kecamatan || '').toUpperCase() === kec.toUpperCase()
          )
          if (kecEntry) {
            return getRealTotalFromItem(kecEntry, trendSector)
          }
          const yearEntries = Object.values(matrix[yr] || {}).filter(
            (item) => String(item.kecamatan || '').toUpperCase() === kec.toUpperCase()
          )
          if (yearEntries.length === 0) return 0
          return yearEntries.reduce(
            (s, item) => s + getRealTotalFromItem(item, trendSector),
            0
          )
        })
        const first = series[0] ?? 0
        const last = series[series.length - 1] ?? 0
        const rank = cityKecRank.get(kec.toUpperCase()) ?? null
        return {
          id: kec,
          kecamatan: kec,
          displayLabel: `Kec. ${toTitleCaseRegion(kec)}`,
          series,
          latestTotal: last,
          delta: last - first,
          cityRank: rank,
          isTopHighlight: rank !== null && rank <= 3,
        }
      })
      .sort((a, b) => b.latestTotal - a.latestTotal)
      .map((item, idx) => ({
        ...item,
        color: KECAMATAN_COLORS[idx % KECAMATAN_COLORS.length],
      }))

    return { years, byKec, sectorLabel: sectorMeta.label, isKelurahanMode: false }
  }, [
    questions,
    trendSector,
    selectedKecamatan,
    selectedKelurahan,
    kecamatanOptions,
    kelurahanDetail,
    isExecutive,
  ])

  const p5ExecutiveTotalBars = useMemo(() => {
    const p11 = questions.find((q) => q.id === 'P11')
    const matrix = p11?.secondary_chart?.temporal_matrix || {}
    const kecTotalsMatrix = p11?.secondary_chart?.kecamatan_temporal_totals || {}
    const allYrKeys = Array.from(
      new Set([...Object.keys(kecTotalsMatrix), ...Object.keys(matrix)])
    ).sort((a, b) => Number(a) - Number(b))
    const yrKey = allYrKeys.includes(String(selectedYear))
      ? String(selectedYear)
      : allYrKeys[allYrKeys.length - 1]

    const rows = kecamatanSummary.map((k) => {
      let totalAngka = null
      if (yrKey) {
        const kecEntry = Object.values(kecTotalsMatrix[yrKey] || {}).find(
          (item) => String(item.kecamatan || '').toUpperCase() === String(k.kecamatan).toUpperCase()
        )
        if (kecEntry) {
          totalAngka = getRealTotalFromItem(kecEntry, 'multisektor')
        } else {
          const yearEntries = Object.values(matrix[yrKey] || {}).filter(
            (item) => String(item.kecamatan || '').toUpperCase() === String(k.kecamatan).toUpperCase()
          )
          if (yearEntries.length > 0) {
            totalAngka = yearEntries.reduce(
              (s, item) => s + getRealTotalFromItem(item, 'multisektor'),
              0
            )
          }
        }
      }
      const hasRealTotal = totalAngka !== null && totalAngka > 0
      return {
        ...k,
        totalAngka: hasRealTotal ? totalAngka : Number(k.jumlahKelurahan || 0),
        unitLabel: hasRealTotal ? 'jiwa' : 'kelurahan',
      }
    })

    return rows.sort((a, b) => Number(b.totalAngka ?? 0) - Number(a.totalAngka ?? 0))
  }, [questions, selectedYear, kecamatanSummary])

  const activeQuestionMeta = EXECUTIVE_QUESTIONS.find((q) => q.id === questionId) || EXECUTIVE_QUESTIONS[0]

  const conciseConclusion = useMemo(() => {
    if (questionId === 'P1') {
      const topInd = p1Summary.indicatorRows?.[0]
      const sortedSectors = [...(p1Summary.rows || [])].sort(
        (a, b) => Math.abs(Number(b.spearman_rho ?? 0)) - Math.abs(Number(a.spearman_rho ?? 0))
      )
      const topSec = sortedSectors[0]
      if (topInd) {
        const indName = topInd.indikator || topInd.nama || topInd.fitur || 'indikator utama'
        const sectorName = topSec?.sektor || topInd.sektor || 'utama'
        return `Sektor ${sectorName} paling berkaitan dengan naik-turunnya angka kemiskinan di Kota Dumai, terutama pada indikator ${indName} (${describeCorrPlain(topInd.spearman_rho).toLowerCase()}).`
      }
      if (topSec) {
        return `Sektor ${topSec.sektor} paling berkaitan dengan naik-turunnya angka kemiskinan di Kota Dumai (${describeCorrPlain(topSec.spearman_rho).toLowerCase()}).`
      }
      return 'Menampilkan hubungan antar indikator tiap bidang dan angka kemiskinan Kota Dumai.'
    }
    if (questionId === 'P3') {
      return `Wilayah Kota Dumai terbagi menjadi Kelompok 1 (${clusterSummary.c1Count} kelurahan dengan kecenderungan tantangan dominan Ekonomi) dan Kelompok 2 (${clusterSummary.c2Count} kelurahan dengan kecenderungan tantangan dominan Sosial).`
    }
    if (questionId === 'P5') {
      const topKec = kecamatanSummary[0]
      if (!topKec) return 'Menampilkan tingkat kebutuhan per bidang beserta indikator pemicu utamanya.'
      return `Kecamatan ${toTitleCaseRegion(topKec.kecamatan)} membutuhkan perhatian terbesar, terutama pada bidang ${topKec.sektorDominan} (pemicu utama: ${topKec.pemicuUtama}).`
    }
    if (questionId === 'P11') {
      const mostChanged = [...kecamatanTrends.byKec].sort(
        (a, b) => Math.abs(b.delta) - Math.abs(a.delta)
      )[0]
      if (!mostChanged) return 'Grafik menampilkan perkembangan jumlah warga terdampak tiap kecamatan dari tahun ke tahun.'
      if (kecamatanTrends.isKelurahanMode) {
        return `${mostChanged.displayLabel} mencatat perubahan sebesar ${mostChanged.delta > 0 ? `+${fmtInt(mostChanged.delta)}` : fmtInt(mostChanged.delta)} jiwa pada bidang ${kecamatanTrends.sectorLabel}.`
      }
      return `Kecamatan ${toTitleCaseRegion(mostChanged.kecamatan)} menunjukkan perubahan paling menonjol pada bidang ${kecamatanTrends.sectorLabel} dibanding kecamatan lain (${mostChanged.delta > 0 ? `+${fmtInt(mostChanged.delta)}` : fmtInt(mostChanged.delta)} jiwa).`
    }
    if (questionId === 'P12') {
      return `Peta di atas memperlihatkan jumlah data nyata (penerima bansos, warga belum bekerja, sekolah, dan fasilitas kesehatan) per kecamatan untuk tahun ${selectedYear}.`
    }
    return humanizeForExecutive(activeRawQuestion?.insight_dinas || '')
  }, [questionId, p1Summary, clusterSummary, kecamatanSummary, kecamatanTrends, selectedYear, activeRawQuestion])

  const handleKecamatanFilterChange = (val) => {
    if (allowManagementControls) {
      onUpdateViewFilters?.({ kecamatan: val, kelurahan: 'SEMUA' })
    } else {
      setLocalKecamatan(val)
    }
    if (val === 'SEMUA') {
      setSelectedMapKecId(null)
      return
    }
    const matchedWil = (mapDataQuery.data?.wilayah || []).find(
      (w) =>
        String(w.nama || '').toUpperCase() === val.toUpperCase() ||
        toKecSlug(w.nama) === toKecSlug(val)
    )
    setSelectedMapKecId(
      matchedWil ? toKecSlug(matchedWil.id || matchedWil.nama) : toKecSlug(val)
    )
  }

  const handleMapSelectKecamatan = (wil) => {
    if (!wil) {
      setSelectedMapKecId(null)
      if (allowManagementControls) {
        onUpdateViewFilters?.({ kecamatan: 'SEMUA', kelurahan: 'SEMUA' })
      } else {
        setLocalKecamatan('SEMUA')
      }
      return
    }
    const nextId = toKecSlug(wil.id || wil.nama || wil.name)
    setSelectedMapKecId(nextId || null)
    const matchedKec = kecamatanOptions.find(
      (k) =>
        k.toUpperCase() === String(wil.nama || wil.name || '').toUpperCase() ||
        toKecSlug(k) === nextId
    )
    const nextKec = matchedKec || (wil.nama || wil.name ? String(wil.nama || wil.name).toUpperCase() : null)
    if (nextKec) {
      if (allowManagementControls) {
        onUpdateViewFilters?.({ kecamatan: nextKec, kelurahan: 'SEMUA' })
      } else {
        setLocalKecamatan(nextKec)
      }
    }
  }

  const handleExportCsv = () => {
    if (!filteredKel.length) return
    const escapeCsv = (val) => {
      const s = String(val ?? '')
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const header = [
      'No.',
      'Kelurahan',
      'Kecamatan',
      'Kelompok',
      'Bidang Utama',
      'Pemicu Utama',
      'Skor Rata-rata (4 Sektor)',
      'Skor Pendidikan',
      'Skor Kesehatan',
      'Skor Ekonomi',
      'Skor Sosial',
    ]
      .map(escapeCsv)
      .join(',')

    const body = filteredKel.map((row, idx) => {
      const isC1 = row.kode_cluster === 'C01' || row.cluster === 'C1'
      const p5Row = p5Meta.kelByKode.get(String(row.kode_wilayah))
      const pemicu =
        p5Row?.pemicu_utama ||
        p5Row?.indikator_pemicu ||
        SECTOR_FALLBACK_TRIGGER[row.sektor_dominan] ||
        '-'
      return [
        idx + 1,
        toTitleCaseRegion(row.nama_wilayah),
        toTitleCaseRegion(row.kecamatan),
        isC1 ? 'Kelompok 1' : 'Kelompok 2',
        row.sektor_dominan || '-',
        pemicu,
        fmtNum(row.skor_kebutuhan_multisektor, 2),
        fmtNum(row.skor_kebutuhan_pendidikan, 2),
        fmtNum(row.skor_kebutuhan_kesehatan, 2),
        fmtNum(row.skor_kebutuhan_ekonomi, 2),
        fmtNum(row.skor_kebutuhan_sosial, 2),
      ]
        .map(escapeCsv)
        .join(',')
    })

    const csv = '\uFEFF' + [header, ...body].join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    const filename = `Analisis_${questionId}_${selectedYear}_SITUAH.csv`
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
    onExportSuccess?.(filename)
  }

  const handleToggleAllMapIndicators = () => {
    setSelectedMapIndicators((prev) =>
      prev.length === ALL_EXECUTIVE_MAP_INDICATOR_KEYS.length ? [] : ALL_EXECUTIVE_MAP_INDICATOR_KEYS
    )
  }

  const handleToggleMapIndicator = (key) => {
    setSelectedMapIndicators((prev) =>
      prev.includes(key)
        ? prev.filter((k) => k !== key)
        : ALL_EXECUTIVE_MAP_INDICATOR_KEYS.filter((k) => k === key || prev.includes(k))
    )
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-gray-200">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 bg-blue-50 text-primary">
              <BarChart2 className="w-4 h-4" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
              {allowManagementControls ? 'Analisis Data' : 'Analisis Data Daerah'}
            </h1>
            <Badge variant={isExecutive ? 'info' : 'neutral'} size="xs">
              {roleLabel}
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Ringkasan analisis lintas bidang Kota Dumai dalam tampilan visual yang ringkas dan mudah dibaca.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold px-3 py-1.5 rounded-lg border text-primary bg-blue-50 border-blue-100">
            Tahun {selectedYear}
          </span>
          {allowManagementControls && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={Download}
              onClick={handleExportCsv}
              disabled={!filteredKel.length}
              className="text-xs"
            >
              Unduh Tabel (CSV)
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            leftIcon={RefreshCw}
            loading={isRefreshing}
            onClick={onRefresh}
            className="text-xs"
          >
            {isRefreshing ? 'Memuat...' : 'Segarkan'}
          </Button>
        </div>
      </div>

      {isLoading && !data ? (
        <Card className="p-8">
          <div className="space-y-3">
            <Skeleton className="h-7 w-72" />
            <Skeleton className="h-64 w-full" />
          </div>
        </Card>
      ) : isError ? (
        <Card className="p-6">
          <ErrorState
            message={humanizeForExecutive(error?.message) || 'Gagal memuat hasil analisis.'}
            onRetry={onRefresh}
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Panel Filter & Pertanyaan Analisis (Full Width Top Bar) */}
          <Card className="w-full">
            <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-gray-100">
              <CardTitle className="text-sm">
                {allowManagementControls ? 'Filter & Pertanyaan Analisis' : 'Pilih Pertanyaan Analisis'}
              </CardTitle>
              {allowManagementControls && onResetFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-primary"
                >
                  <RotateCcw className="w-3 h-3" />
                  Atur ulang filter
                </button>
              )}
            </CardHeader>
            <CardContent className="p-4 space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 items-end">
                <div className="space-y-1 md:col-span-2">
                  <label htmlFor="exec-question-select" className="block text-xs font-semibold text-gray-700">
                    Topik Pertanyaan (1–5)
                  </label>
                  <select
                    id="exec-question-select"
                    value={questionId}
                    onChange={(e) => {
                      const nextQ = e.target.value
                      if (allowManagementControls) {
                        onUpdateViewFilters?.({ questionId: nextQ })
                      } else {
                        setLocalQuestionId(nextQ)
                        setShowKelurahanDetails(false)
                      }
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {EXECUTIVE_QUESTIONS.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.label}
                      </option>
                    ))}
                  </select>
                </div>

                {allowManagementControls && (
                  <div className="space-y-1">
                    <label htmlFor="exec-year-select" className="block text-xs font-semibold text-gray-700">
                      Tahun
                    </label>
                    <select
                      id="exec-year-select"
                      value={String(selectedYear)}
                      onChange={(e) => onUpdateViewFilters?.({ year: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      {availableYears.map((yr) => (
                        <option key={yr} value={String(yr)}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {questionId !== 'P1' && (
                  <>
                    <div className="space-y-1">
                      <label htmlFor="exec-kec-select" className="block text-xs font-semibold text-gray-700">
                        Filter Kecamatan
                      </label>
                      <select
                        id="exec-kec-select"
                        value={selectedKecamatan}
                        onChange={(e) => handleKecamatanFilterChange(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                      >
                        <option value="SEMUA">Semua Kecamatan ({kecamatanOptions.length})</option>
                        {kecamatanOptions.map((k) => (
                          <option key={k} value={k}>
                            Kec. {toTitleCaseRegion(k)}
                          </option>
                        ))}
                      </select>
                    </div>

                    {allowManagementControls && questionId !== 'P12' && (
                      <div className="space-y-1">
                        <label htmlFor="exec-kel-select" className="block text-xs font-semibold text-gray-700">
                          Filter Kelurahan
                        </label>
                        <select
                          id="exec-kel-select"
                          value={selectedKelurahan}
                          onChange={(e) => onUpdateViewFilters?.({ kelurahan: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                        >
                          <option value="SEMUA">Semua Kelurahan ({draftKelurahanOptions.length})</option>
                          {draftKelurahanOptions.map((kel) => (
                            <option key={kel.kode_wilayah} value={kel.kode_wilayah}>
                              {toTitleCaseRegion(kel.nama_wilayah)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </>
                )}

                {questionId === 'P11' && (
                  <div className="space-y-1">
                    <label htmlFor="exec-trend-sector" className="block text-xs font-semibold text-gray-700">
                      Bidang yang Dipantau
                    </label>
                    <select
                      id="exec-trend-sector"
                      value={trendSector}
                      onChange={(e) =>
                        allowManagementControls
                          ? onUpdateViewFilters?.({ temporalSector: e.target.value })
                          : setLocalTrendSector(e.target.value)
                      }
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-medium text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      {Object.entries(SECTOR_KEY_MAP).map(([key, meta]) => (
                        <option key={key} value={key}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Kesimpulan Ringkas */}
              <div className="w-full rounded-xl border p-3.5 space-y-1.5 bg-[#f3f6fc] border-blue-100">
                <p className="text-xs font-bold flex items-center gap-1.5 text-primary">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  Kesimpulan Singkat
                </p>
                <p className="text-xs text-gray-700 leading-relaxed">{conciseConclusion}</p>
              </div>
            </CardContent>
          </Card>

          {/* Area Visualisasi & Ringkasan Utama (Full Width) */}
          <div className="w-full space-y-5">
            {/* P1: Kaitan Multisektor */}
            {questionId === 'P1' && (
              <Card>
                <CardHeader className="pb-3 border-b border-gray-100">
                  <CardTitle className="text-base">{activeQuestionMeta.label}</CardTitle>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {isExecutive
                      ? 'Hubungan antar indikator lintas bidang (Pendidikan, Kesehatan, Ekonomi, Sosial) serta keterkaitannya terhadap angka kemiskinan Kota Dumai.'
                      : 'Matriks korelasi antar indikator (Pendidikan, Kesehatan, Ekonomi, Sosial) serta keterkaitan masing-masing indikator terhadap kemiskinan.'}
                  </p>
                </CardHeader>
                <CardContent className="p-5 space-y-5">
                  {/* Matriks Korelasi Antar Indikator (Semua Peran) */}
                  {p1Summary.indicatorMatrix?.indicators?.length > 0 ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-gray-800">
                          {allowManagementControls
                            ? 'Matriks Korelasi Antar Indikator (Spearman)'
                            : 'Matriks Korelasi Antar Indikator'}
                        </h3>
                        <span className="text-xs text-gray-500">
                          {p1Summary.indicatorMatrix.indicators.length}{' '}
                          {isExecutive
                            ? 'indikator lintas bidang & kemiskinan'
                            : 'variabel lintas sektor & kemiskinan'}
                        </span>
                      </div>
                      <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="w-full text-xs text-center">
                          <thead className="bg-gray-50 text-gray-700">
                            <tr>
                              <th className="px-3 py-2 text-left font-semibold sticky left-0 bg-gray-50 z-10 min-w-[230px]">
                                {isExecutive ? 'Indikator (Bidang)' : 'Indikator (Sektor)'}
                              </th>
                              {p1Summary.indicatorMatrix.indicators.map((ind, cIdx) => {
                                const indTitle = ind.indikator || ind.nama || ind.fitur || `Indikator ${cIdx + 1}`
                                const isTarget = ind.sektor === 'Target' || ind.fitur === 'rasio_kemiskinan_aktual_pct'
                                return (
                                  <th
                                    key={ind.fitur || indTitle || cIdx}
                                    title={`${indTitle} (${ind.sektor || '-'})`}
                                    className={`px-2 py-2 font-semibold whitespace-nowrap ${
                                      isTarget ? 'bg-rose-50 text-rose-800' : ''
                                    }`}
                                  >
                                    {isTarget ? 'Kemiskinan' : `#${cIdx + 1}`}
                                  </th>
                                )
                              })}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {p1Summary.indicatorMatrix.indicators.map((rowInd, rIdx) => {
                              const indTitle = rowInd.indikator || rowInd.nama || rowInd.fitur || `Indikator ${rIdx + 1}`
                              const isTarget = rowInd.sektor === 'Target' || rowInd.fitur === 'rasio_kemiskinan_aktual_pct'
                              const rowVals = p1Summary.indicatorMatrix.spearman?.[rIdx] || []
                              return (
                                <tr key={rowInd.fitur || indTitle || rIdx}>
                                  <td
                                    className={`px-3 py-2 text-left sticky left-0 z-10 border-r border-gray-200 ${
                                      isTarget ? 'bg-rose-50 font-bold text-rose-900' : 'bg-slate-50 font-medium text-gray-900'
                                    }`}
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono text-gray-500">
                                        {isTarget ? 'Target' : `#${rIdx + 1}`}
                                      </span>
                                      <span className="truncate max-w-[220px]" title={indTitle}>
                                        {indTitle}
                                      </span>
                                      <Badge variant={isTarget ? 'danger' : 'neutral'} size="xs">
                                        {rowInd.sektor}
                                      </Badge>
                                    </div>
                                  </td>
                                  {p1Summary.indicatorMatrix.indicators.map((_, cIdx) => {
                                    const val = Number(rowVals[cIdx] ?? (rIdx === cIdx ? 1 : 0))
                                    return (
                                      <td
                                        key={cIdx}
                                        style={
                                          rIdx === cIdx
                                            ? { backgroundColor: isExecutive ? '#2160A6' : '#1e3a8a', color: '#ffffff' }
                                            : getHeatmapStyle(val)
                                        }
                                        className="px-2 py-2 font-mono font-semibold border-l border-white"
                                      >
                                        {rIdx === cIdx ? fmtNum(val, 2) : fmtSignedCorr(val)}
                                      </td>
                                    )
                                  })}
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : p1Summary.indicatorRows.length > 0 ? (
                    <div className="rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-3 text-xs text-gray-700">
                      Matriks korelasi silang antar indikator belum tersedia pada ringkasan ini. Rincian hubungan tiap indikator terhadap kemiskinan ditampilkan pada tabel di bawah.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-xs text-gray-600">
                      Data korelasi antar indikator belum tersedia untuk tahun {selectedYear}.
                    </div>
                  )}

                  {/* Tabel Korelasi per Indikator terhadap Kemiskinan (Top 3 Disorot — Semua Peran) */}
                  {p1Summary.indicatorRows.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold text-gray-800">
                        Tabel Korelasi per Indikator terhadap Kemiskinan (Top 3 Disorot)
                      </h3>
                      <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-gray-50 text-gray-700">
                            {allowManagementControls ? (
                              <tr>
                                <th className="px-3 py-2.5 font-semibold">Peringkat</th>
                                <th className="px-3 py-2.5 font-semibold">Indikator</th>
                                <th className="px-3 py-2.5 font-semibold">Sektor</th>
                                <th className="px-3 py-2.5 font-semibold text-right">Spearman (ρ)</th>
                                <th className="px-3 py-2.5 font-semibold text-right">Pearson (r)</th>
                                <th className="px-3 py-2.5 font-semibold">Penjelasan Hubungan</th>
                              </tr>
                            ) : (
                              <tr>
                                <th className="px-3 py-2.5 font-semibold">Peringkat</th>
                                <th className="px-3 py-2.5 font-semibold">Indikator</th>
                                <th className="px-3 py-2.5 font-semibold">Bidang</th>
                                <th className="px-3 py-2.5 font-semibold text-right">Angka Hubungan (-1 s.d. +1)</th>
                                <th className="px-3 py-2.5 font-semibold">Tingkat Kaitan</th>
                                <th className="px-3 py-2.5 font-semibold">Penjelasan Hubungan</th>
                              </tr>
                            )}
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {p1Summary.indicatorRows.map((row, idx) => {
                              const isTop3 = idx < 3
                              const sp = Number(row.spearman_rho ?? 0)
                              const pr = Number(row.pearson_r ?? 0)
                              const levelLabel = getCorrLevelLabel(sp)
                              return (
                                <tr
                                  key={row.fitur || row.indikator || idx}
                                  className={isTop3 ? 'bg-amber-50/70 font-medium' : 'hover:bg-slate-50/70'}
                                >
                                  <td className="px-3 py-2.5 whitespace-nowrap">
                                    {isTop3 ? (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                        {isExecutive ? `Prioritas #${idx + 1}` : `Top #${idx + 1}`}
                                      </span>
                                    ) : (
                                      <span className="text-gray-500 font-mono">#{idx + 1}</span>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 font-semibold text-gray-900">
                                    {row.indikator || row.nama || row.fitur}
                                  </td>
                                  <td className="px-3 py-2.5 text-gray-700">{row.sektor}</td>
                                  <td
                                    className={`px-3 py-2.5 text-right font-mono font-bold ${
                                      sp >= 0 ? 'text-rose-600' : 'text-blue-600'
                                    }`}
                                  >
                                    {fmtSignedCorr(sp)}
                                  </td>
                                  {allowManagementControls ? (
                                    <td className="px-3 py-2.5 text-right font-mono text-gray-700">
                                      {fmtSignedCorr(pr)}
                                    </td>
                                  ) : (
                                    <td className="px-3 py-2.5 whitespace-nowrap">
                                      <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                                          Math.abs(sp) >= 0.3
                                            ? 'bg-amber-50 text-amber-900 border border-amber-200'
                                            : Math.abs(sp) >= 0.15
                                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                            : 'bg-gray-100 text-gray-700 border border-gray-200'
                                        }`}
                                      >
                                        {levelLabel}
                                      </span>
                                    </td>
                                  )}
                                  <td className="px-3 py-2.5 text-gray-700">
                                    {describeCorrPlain(sp)}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Penjelasan Arti -1, 0, +1 */}
                  <div className="rounded-xl border p-4 space-y-2 border-blue-100 bg-blue-50/60">
                    <h4 className="text-xs font-bold flex items-center gap-1.5 text-blue-900">
                      <HelpCircle className="w-4 h-4 text-primary" />
                      Panduan Membaca Arah Hubungan (-1 / 0 / +1)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="rounded-lg bg-white border p-3 border-blue-100">
                        <span className="inline-block font-mono font-bold px-2 py-0.5 rounded mb-1 text-blue-700 bg-blue-50">
                          {isExecutive ? 'Arah -1 (Berlawanan)' : 'Mendekati -1'}
                        </span>
                        <p className="text-gray-700 leading-snug">
                          <strong>Berlawanan arah:</strong> jika sektor ini membaik/naik, angka kemiskinan cenderung ikut turun.
                        </p>
                      </div>
                      <div className="rounded-lg bg-white border border-gray-200 p-3">
                        <span className="inline-block font-mono font-bold text-gray-700 bg-gray-100 px-2 py-0.5 rounded mb-1">
                          {isExecutive ? 'Nilai 0 (Netral)' : 'Sekitar 0'}
                        </span>
                        <p className="text-gray-700 leading-snug">
                          <strong>Tidak ada kaitan:</strong> naik atau turunnya sektor ini tidak langsung mengubah kemiskinan.
                        </p>
                      </div>
                      <div className="rounded-lg bg-white border border-rose-100 p-3">
                        <span className="inline-block font-mono font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded mb-1">
                          {isExecutive ? 'Arah +1 (Searah)' : 'Mendekati +1'}
                        </span>
                        <p className="text-gray-700 leading-snug">
                          <strong>Searah:</strong> jika masalah di sektor ini meningkat, kemiskinan juga cenderung ikut meningkat.
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* P3+P4 Gabungan: Pengelompokan & Profil Kelompok Wilayah */}
            {questionId === 'P3' && (
              <Card>
                <CardHeader className="pb-3 border-b border-gray-100">
                  <CardTitle className="text-base">{activeQuestionMeta.label}</CardTitle>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Perbandingan ciri dua kelompok wilayah di Kota Dumai: dominan masalah ekonomi (Kelompok 1) vs dominan kondisi sosial (Kelompok 2).
                  </p>
                </CardHeader>
                <CardContent className="p-5 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border p-4 space-y-1.5 border-blue-200 bg-blue-50/50">
                      <p className="text-xs font-bold text-blue-900">
                        Kelompok 1 (Dominan Masalah Ekonomi)
                      </p>
                      <p className="text-xl font-extrabold text-primary">
                        {clusterSummary.c1Count} kelurahan
                      </p>
                      <p className="text-xs text-gray-700 leading-relaxed">
                        <strong>Apa itu Kelompok 1?</strong> Kumpulan kelurahan dengan kecenderungan tantangan dominan <strong>Ekonomi</strong> (seperti tekanan pendapatan rumah tangga, warga belum bekerja, dan ketergantungan bantuan ekonomi), sehingga menjadi prioritas utama penanganan.
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1.5">
                      <p className="text-xs font-bold text-emerald-900">
                        Kelompok 2 (Dominan Kondisi Sosial)
                      </p>
                      <p className="text-xl font-extrabold text-emerald-700">
                        {clusterSummary.c2Count} kelurahan
                      </p>
                      <p className="text-xs text-gray-700 leading-relaxed">
                        <strong>Apa itu Kelompok 2?</strong> Kumpulan kelurahan dengan kecenderungan tantangan dominan <strong>Sosial</strong> (kebutuhan penguatan layanan sosial dan pemeliharaan kesejahteraan dasar masyarakat yang relatif lebih stabil), sehingga dijaga dengan program sosial rutin dan pemantauan berkala.
                      </p>
                    </div>
                  </div>

                  {/* Grafik Perbandingan 2 Kelompok */}
                  <div className="rounded-xl border border-gray-200 p-4">
                    <p className="text-xs font-bold text-gray-800 mb-3">
                      {isExecutive
                        ? 'Sebaran Jumlah Kelurahan Kelompok 1 vs Kelompok 2 per Kecamatan'
                        : 'Perbandingan Tingkat Kebutuhan Kelompok 1 vs Kelompok 2 per Sektor'}
                    </p>
                    <div className="h-[230px]">
                      {isExecutive ? (
                        <LazyBarChart
                          data={{
                            labels: kecamatanSummary.map((k) => toTitleCaseRegion(k.kecamatan)),
                            datasets: [
                              {
                                label: 'Kelompok 1 (Dominan Masalah Ekonomi)',
                                data: kecamatanSummary.map((k) => k.c1),
                                backgroundColor: '#2160A6',
                                borderRadius: 6,
                              },
                              {
                                label: 'Kelompok 2 (Dominan Kondisi Sosial)',
                                data: kecamatanSummary.map((k) => k.c2),
                                backgroundColor: '#10B981',
                                borderRadius: 6,
                              },
                            ],
                          }}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: { legend: { position: 'top', labels: { font: { size: 12 } } } },
                            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
                          }}
                        />
                      ) : (
                        <LazyBarChart
                          data={{
                            labels: ['Pendidikan', 'Kesehatan', 'Ekonomi', 'Sosial'],
                            datasets: [
                              {
                                label: 'Kelompok 1 (Dominan Masalah Ekonomi)',
                                data: clusterSummary.c1Scores.map((v) => Number(v.toFixed(2))),
                                backgroundColor: '#2563EB',
                                borderRadius: 6,
                              },
                              {
                                label: 'Kelompok 2 (Dominan Kondisi Sosial)',
                                data: clusterSummary.c2Scores.map((v) => Number(v.toFixed(2))),
                                backgroundColor: '#10B981',
                                borderRadius: 6,
                              },
                            ],
                          }}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: { legend: { position: 'top', labels: { font: { size: 12 } } } },
                            scales: { y: { beginAtZero: true } },
                          }}
                        />
                      )}
                    </div>
                  </div>

                  {/* Tabel Ringkas per Kecamatan + Toggle Rincian Kelurahan */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-gray-800">
                        Sebaran Kelompok per Kecamatan (Top 3 Disorot)
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowKelurahanDetails((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <span>
                          {showKelurahanDetails
                            ? 'Tutup Rincian Kelurahan'
                            : `Lihat Rincian Kelurahan (${filteredKel.length})`}
                        </span>
                        {showKelurahanDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-gray-200">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-gray-50 text-gray-700">
                          <tr>
                            <th className="px-3.5 py-2.5 font-semibold">Kecamatan</th>
                            <th className="px-3.5 py-2.5 font-semibold text-right">Kelompok 1</th>
                            <th className="px-3.5 py-2.5 font-semibold text-right">Kelompok 2</th>
                            <th className="px-3.5 py-2.5 font-semibold">Bidang Paling Menonjol</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {kecamatanSummary.map((k) => {
                            const cityRank = citywideRankMaps.kecRank.get(String(k.kecamatan).toUpperCase())
                            const isTop3 = cityRank != null && cityRank <= 3
                            return (
                              <tr
                                key={k.kecamatan}
                                className={isTop3 ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}
                              >
                                <td className="px-3.5 py-2.5 font-semibold text-gray-900">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span>Kec. {toTitleCaseRegion(k.kecamatan)}</span>
                                    {isTop3 && (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                        {isExecutive ? `Prioritas #${cityRank}` : `Top ${cityRank}`}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td
                                  className={`px-3.5 py-2.5 text-right font-semibold text-blue-700 ${
                                    isExecutive ? '' : 'font-mono'
                                  }`}
                                >
                                  {k.c1} kelurahan
                                </td>
                                <td
                                  className={`px-3.5 py-2.5 text-right font-semibold text-emerald-700 ${
                                    isExecutive ? '' : 'font-mono'
                                  }`}
                                >
                                  {k.c2} kelurahan
                                </td>
                                <td className="px-3.5 py-2.5 text-gray-700 font-medium">
                                  {k.sektorDominan}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                        {kecamatanSummary.length > 0 && (
                          <tfoot className="bg-slate-50 border-t border-gray-200 font-bold text-gray-900">
                            <tr>
                              <td className="px-3.5 py-2.5">Total</td>
                              <td
                                className={`px-3.5 py-2.5 text-right text-blue-700 ${
                                  isExecutive ? '' : 'font-mono'
                                }`}
                              >
                                {clusterSummary.c1Count} kelurahan
                              </td>
                              <td
                                className={`px-3.5 py-2.5 text-right text-emerald-700 ${
                                  isExecutive ? '' : 'font-mono'
                                }`}
                              >
                                {clusterSummary.c2Count} kelurahan
                              </td>
                              <td className="px-3.5 py-2.5 text-gray-600 font-semibold">
                                {filteredKel.length} kelurahan
                              </td>
                            </tr>
                          </tfoot>
                        )}
                      </table>
                    </div>

                    {showKelurahanDetails && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-gray-600">
                          Rincian Kelurahan (Top 10 Disorot)
                        </p>
                        <div className="overflow-x-auto rounded-xl border border-gray-200 max-h-[320px]">
                          <table className="w-full text-xs text-left">
                            <thead className="bg-gray-50 text-gray-600 sticky top-0">
                              <tr>
                                <th className="px-3 py-2 font-semibold">Kelurahan</th>
                                <th className="px-3 py-2 font-semibold">Kecamatan</th>
                                <th className="px-3 py-2 font-semibold">Kelompok</th>
                                <th className="px-3 py-2 font-semibold">Bidang Utama</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {sortedKelByMultisektor.map((row) => {
                                const isC1 = row.kode_cluster === 'C01' || row.cluster === 'C1'
                                const kelRank = citywideRankMaps.kelRank.get(String(row.kode_wilayah))
                                const isTop10 = kelRank != null && kelRank <= 10
                                return (
                                  <tr
                                    key={row.kode_wilayah}
                                    className={isTop10 ? 'bg-amber-50/70' : ''}
                                  >
                                    <td className="px-3 py-2 font-medium text-gray-900">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span>{toTitleCaseRegion(row.nama_wilayah)}</span>
                                        {isTop10 && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                            {isExecutive ? `Prioritas #${kelRank}` : `Top ${kelRank}`}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="px-3 py-2 text-gray-600">{toTitleCaseRegion(row.kecamatan)}</td>
                                    <td className="px-3 py-2">
                                      <Badge variant={isC1 ? 'info' : 'success'} size="xs">
                                        {isC1 ? 'Kelompok 1' : 'Kelompok 2'}
                                      </Badge>
                                    </td>
                                    <td className="px-3 py-2 text-gray-700">{row.sektor_dominan}</td>
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* P5 (No. 3): Wilayah mana yang paling membutuhkan perhatian? */}
            {questionId === 'P5' && (
              <Card>
                <CardHeader className="pb-3 border-b border-gray-100">
                  <CardTitle className="text-base">{activeQuestionMeta.label}</CardTitle>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {isExecutive
                      ? 'Menampilkan kondisi bidang yang paling membutuhkan perhatian di tiap kecamatan beserta penyebab utamanya.'
                      : 'Menilai Skor Kebutuhan per Sektor (Pendidikan, Kesehatan, Ekonomi, Sosial), Rentang Skor, dan indikator Pemicu Utamanya pada tiap wilayah.'}
                  </p>
                </CardHeader>
                <CardContent className="p-5 space-y-5">
                  <div className="rounded-xl border border-gray-200 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-gray-800">
                        {isExecutive
                          ? `Urutan Wilayah Berdasarkan Angka Total (${selectedYear})`
                          : `Grafik Skor Kebutuhan per Sektor per Kecamatan (${selectedYear})`}
                      </p>
                      {isExecutive && (
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-gray-600">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-sm bg-[#DC2626]" />
                            Sangat Tinggi
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]" />
                            Tinggi
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-sm bg-[#2160A6]" />
                            Sedang
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="h-[240px]">
                      {isExecutive ? (
                        <LazyBarChart
                          data={{
                            labels: p5ExecutiveTotalBars.map(
                              (k, idx) => `#${idx + 1} Kec. ${toTitleCaseRegion(k.kecamatan)}`
                            ),
                            datasets: [
                              {
                                label: 'Total Data Permasalahan (Tertinggi ke Terendah)',
                                data: p5ExecutiveTotalBars.map((k) => Number(k.totalAngka ?? 0)),
                                backgroundColor: p5ExecutiveTotalBars.map((k) => {
                                  const cityRank = citywideRankMaps.kecRank.get(String(k.kecamatan).toUpperCase())
                                  const prio = getPlainPriorityInfo(k.multisektor, cityRank)
                                  if (prio.label === 'Sangat Tinggi') return '#DC2626'
                                  if (prio.label === 'Tinggi') return '#F59E0B'
                                  return '#2160A6'
                                }),
                                borderRadius: 6,
                              },
                            ],
                          }}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: {
                              legend: { display: false },
                              tooltip: {
                                callbacks: {
                                  label: (ctx) => {
                                    const row = p5ExecutiveTotalBars[ctx.dataIndex]
                                    if (!row) return 'Total wilayah'
                                    const cityRank = citywideRankMaps.kecRank.get(String(row.kecamatan).toUpperCase())
                                    const prio = getPlainPriorityInfo(row.multisektor, cityRank)
                                    return `Total: ${fmtInt(row.totalAngka)} ${row.unitLabel} • Perhatian: ${prio.label}`
                                  },
                                  afterLabel: (ctx) => {
                                    const row = p5ExecutiveTotalBars[ctx.dataIndex]
                                    return row
                                      ? `Bidang Utama: ${row.sektorDominan} • Pemicu: ${row.pemicuUtama}`
                                      : ''
                                  },
                                },
                              },
                            },
                            scales: {
                              x: {
                                grid: { display: false },
                                ticks: { font: { size: 11, weight: '600' } },
                              },
                              y: {
                                beginAtZero: true,
                                ticks: {
                                  font: { size: 11 },
                                  callback: (v) => fmtInt(v),
                                },
                                grid: { color: '#f1f5f9' },
                              },
                            },
                          }}
                        />
                      ) : (
                        <LazyBarChart
                          data={{
                            labels: kecamatanSummary.map((k) => toTitleCaseRegion(k.kecamatan)),
                            datasets: [
                              {
                                label: 'Pendidikan',
                                data: kecamatanSummary.map((k) => Number(k.pendidikan.toFixed(2))),
                                backgroundColor: '#2563EB',
                              },
                              {
                                label: 'Kesehatan',
                                data: kecamatanSummary.map((k) => Number(k.kesehatan.toFixed(2))),
                                backgroundColor: '#10B981',
                              },
                              {
                                label: 'Ekonomi',
                                data: kecamatanSummary.map((k) => Number(k.ekonomi.toFixed(2))),
                                backgroundColor: '#F59E0B',
                              },
                              {
                                label: 'Sosial',
                                data: kecamatanSummary.map((k) => Number(k.sosial.toFixed(2))),
                                backgroundColor: '#8B5CF6',
                              },
                            ],
                          }}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: { legend: { position: 'top', labels: { font: { size: 12 } } } },
                            scales: { y: { beginAtZero: true } },
                          }}
                        />
                      )}
                    </div>
                  </div>

                  {/* Tabel Skor Kebutuhan per Sektor & Pemicu Utamanya */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-gray-800">
                          {isExecutive
                            ? 'Tabel Kondisi Bidang & Pemicu Utama per Kecamatan (Top 3 Disorot)'
                            : 'Skor Kebutuhan per Sektor & Pemicu Utamanya per Kecamatan (Top 3 Disorot)'}
                        </h3>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {isExecutive
                            ? 'Bidang Paling Menonjol dihitung per sektor, sedangkan Pemicu Utama menunjukkan masalah pendorong utamanya per indikator.'
                            : 'Kolom Pendidikan, Kesehatan, Ekonomi, dan Sosial menampilkan Need Score per sektor (2 desimal, sel tertinggi disorot); Pemicu Utama menampilkan indikator pendorong tertingginya.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowKelurahanDetails((v) => !v)}
                        className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                      >
                        <span>
                          {showKelurahanDetails
                            ? 'Sembunyikan Kelurahan'
                            : isExecutive
                            ? `Lihat Rincian per Kelurahan (${filteredKel.length})`
                            : `Lihat Skor per Kelurahan (${filteredKel.length})`}
                        </span>
                        {showKelurahanDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {isExecutive ? (
                      <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-gray-50 text-gray-700">
                            <tr>
                              <th className="px-3.5 py-2.5 font-semibold">Kecamatan</th>
                              <th className="px-3.5 py-2.5 font-semibold">Tingkat Perhatian</th>
                              <th className="px-3.5 py-2.5 font-semibold">
                                <span>Bidang Paling Menonjol</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                              </th>
                              <th className="px-3.5 py-2.5 font-semibold">
                                <span>Pemicu Utama</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Indikator)</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {kecamatanSummary.map((k) => {
                              const cityRank = citywideRankMaps.kecRank.get(String(k.kecamatan).toUpperCase())
                              const isTop3 = cityRank != null && cityRank <= 3
                              const prio = getPlainPriorityInfo(k.multisektor, cityRank)
                              return (
                                <tr
                                  key={k.kecamatan}
                                  className={isTop3 ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}
                                >
                                  <td className="px-3.5 py-2.5 font-semibold text-gray-900">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span>Kec. {toTitleCaseRegion(k.kecamatan)}</span>
                                      {isTop3 && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                          Prioritas #{cityRank}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-3.5 py-2.5">
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${prio.badgeClass}`}>
                                      {prio.label}
                                    </span>
                                  </td>
                                  <td className="px-3.5 py-2.5">
                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold bg-primary text-white">
                                      {k.sektorDominan}
                                    </span>
                                  </td>
                                  <td className="px-3.5 py-2.5 text-gray-800 font-medium">
                                    {k.pemicuUtama}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-gray-50 text-gray-700">
                            <tr>
                              <th className="px-3 py-2.5 font-semibold">Kecamatan</th>
                              <th className="px-3 py-2.5 font-semibold text-right">
                                <span>Pendidikan</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                              </th>
                              <th className="px-3 py-2.5 font-semibold text-right">
                                <span>Kesehatan</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                              </th>
                              <th className="px-3 py-2.5 font-semibold text-right">
                                <span>Ekonomi</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                              </th>
                              <th className="px-3 py-2.5 font-semibold text-right">
                                <span>Sosial</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                              </th>
                              <th className="px-3 py-2.5 font-semibold text-right">Skor Rata-rata</th>
                              <th className="px-3 py-2.5 font-semibold text-right">Rentang Skor</th>
                              <th className="px-3 py-2.5 font-semibold">
                                <span>Pemicu Utama</span>
                                <span className="block text-[10px] font-normal text-gray-500">(Per Indikator)</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {kecamatanSummary.map((k) => {
                              const cityRank = citywideRankMaps.kecRank.get(String(k.kecamatan).toUpperCase())
                              const isTop3 = cityRank != null && cityRank <= 3
                              const maxSecVal = Math.max(k.pendidikan, k.kesehatan, k.ekonomi, k.sosial)
                              const sectorCells = [
                                { key: 'pendidikan', val: k.pendidikan },
                                { key: 'kesehatan', val: k.kesehatan },
                                { key: 'ekonomi', val: k.ekonomi },
                                { key: 'sosial', val: k.sosial },
                              ]
                              return (
                                <tr
                                  key={k.kecamatan}
                                  className={isTop3 ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}
                                >
                                  <td className="px-3 py-2.5 font-semibold text-gray-900">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span>Kec. {toTitleCaseRegion(k.kecamatan)}</span>
                                      {isTop3 && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                          Top {cityRank}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  {sectorCells.map((sc) => {
                                    const isHighest = Math.abs(sc.val - maxSecVal) < 1e-6
                                    return (
                                      <td
                                        key={sc.key}
                                        className={`px-3 py-2.5 text-right font-mono ${
                                          isHighest
                                            ? 'bg-amber-100/90 text-amber-950 font-bold ring-1 ring-inset ring-amber-300'
                                            : 'text-gray-800'
                                        }`}
                                      >
                                        {fmtNum(sc.val, 2)}
                                      </td>
                                    )
                                  })}
                                  <td className="px-3 py-2.5 text-right font-mono font-bold text-primary">
                                    {fmtNum(k.multisektor, 2)}
                                  </td>
                                  <td className="px-3 py-2.5 text-right font-mono text-gray-700 whitespace-nowrap">
                                    {fmtNum(k.minSkor, 2)} – {fmtNum(k.maxSkor, 2)}
                                  </td>
                                  <td className="px-3 py-2.5 text-gray-800 font-medium">
                                    {k.pemicuUtama}
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {showKelurahanDetails && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-gray-600">
                          {isExecutive
                            ? 'Rincian Kondisi Bidang & Pemicu Utama per Kelurahan (Top 10 Disorot)'
                            : 'Skor Kebutuhan per Sektor & Pemicu Utamanya per Kelurahan (Top 10 Disorot)'}
                        </p>
                        <div className="overflow-x-auto rounded-xl border border-gray-200 max-h-[340px]">
                          {isExecutive ? (
                            <table className="w-full text-xs text-left">
                              <thead className="bg-gray-50 text-gray-600 sticky top-0">
                                <tr>
                                  <th className="px-3 py-2 font-semibold">Kelurahan</th>
                                  <th className="px-3 py-2 font-semibold">Kecamatan</th>
                                  <th className="px-3 py-2 font-semibold">Tingkat Perhatian</th>
                                  <th className="px-3 py-2 font-semibold">
                                    <span>Bidang Paling Menonjol</span>
                                    <span className="block text-[10px] font-normal text-gray-500">(Per Sektor)</span>
                                  </th>
                                  <th className="px-3 py-2 font-semibold">
                                    <span>Pemicu Utama</span>
                                    <span className="block text-[10px] font-normal text-gray-500">(Per Indikator)</span>
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {sortedKelByMultisektor.map((row) => {
                                  const kelRank = citywideRankMaps.kelRank.get(String(row.kode_wilayah))
                                  const isTop10 = kelRank != null && kelRank <= 10
                                  const prio = getPlainPriorityInfo(row.skor_kebutuhan_multisektor, kelRank)
                                  const p5Row = p5Meta.kelByKode.get(String(row.kode_wilayah))
                                  const pemicu =
                                    p5Row?.pemicu_utama ||
                                    p5Row?.indikator_pemicu ||
                                    SECTOR_FALLBACK_TRIGGER[row.sektor_dominan] ||
                                    '-'
                                  return (
                                    <tr
                                      key={row.kode_wilayah}
                                      className={isTop10 ? 'bg-amber-50/70' : ''}
                                    >
                                      <td className="px-3 py-2 font-medium text-gray-900">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span>{toTitleCaseRegion(row.nama_wilayah)}</span>
                                          {isTop10 && (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                              Prioritas #{kelRank}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="px-3 py-2 text-gray-600">
                                        {toTitleCaseRegion(row.kecamatan)}
                                      </td>
                                      <td className="px-3 py-2">
                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${prio.badgeClass}`}>
                                          {prio.label}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2">
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-bold bg-primary text-white">
                                          {row.sektor_dominan}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2 text-gray-800">{pemicu}</td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          ) : (
                            <table className="w-full text-xs text-left">
                              <thead className="bg-gray-50 text-gray-600 sticky top-0">
                                <tr>
                                  <th className="px-3 py-2 font-semibold">Kelurahan</th>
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
                                  <th className="px-3 py-2 font-semibold text-right">Skor Rata-rata</th>
                                  <th className="px-3 py-2 font-semibold text-right">Rentang Skor</th>
                                  <th className="px-3 py-2 font-semibold">
                                    <span>Pemicu Utama</span>
                                    <span className="block text-[10px] font-normal text-gray-500">(Per Indikator)</span>
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                {sortedKelByMultisektor.map((row) => {
                                  const kelRank = citywideRankMaps.kelRank.get(String(row.kode_wilayah))
                                  const isTop10 = kelRank != null && kelRank <= 10
                                  const pend = Number(row.skor_kebutuhan_pendidikan ?? 0)
                                  const kes = Number(row.skor_kebutuhan_kesehatan ?? 0)
                                  const eko = Number(row.skor_kebutuhan_ekonomi ?? 0)
                                  const sos = Number(row.skor_kebutuhan_sosial ?? 0)
                                  const max4 = Math.max(pend, kes, eko, sos)
                                  const min4 = Math.min(pend, kes, eko, sos)
                                  const p5Row = p5Meta.kelByKode.get(String(row.kode_wilayah))
                                  const pemicu =
                                    p5Row?.pemicu_utama ||
                                    p5Row?.indikator_pemicu ||
                                    SECTOR_FALLBACK_TRIGGER[row.sektor_dominan] ||
                                    '-'
                                  const sectorCells = [
                                    { key: 'pendidikan', val: pend },
                                    { key: 'kesehatan', val: kes },
                                    { key: 'ekonomi', val: eko },
                                    { key: 'sosial', val: sos },
                                  ]
                                  return (
                                    <tr
                                      key={row.kode_wilayah}
                                      className={isTop10 ? 'bg-amber-50/70' : ''}
                                    >
                                      <td className="px-3 py-2 font-medium text-gray-900">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span>{toTitleCaseRegion(row.nama_wilayah)}</span>
                                          {isTop10 && (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                              Top {kelRank}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      {sectorCells.map((sc) => {
                                        const isHighest = Math.abs(sc.val - max4) < 1e-6
                                        return (
                                          <td
                                            key={sc.key}
                                            className={`px-3 py-2 text-right font-mono ${
                                              isHighest
                                                ? 'bg-amber-100/90 text-amber-950 font-bold ring-1 ring-inset ring-amber-300'
                                                : 'text-gray-800'
                                            }`}
                                          >
                                            {fmtNum(sc.val, 2)}
                                          </td>
                                        )
                                      })}
                                      <td className="px-3 py-2 text-right font-mono font-bold text-primary">
                                        {fmtNum(row.skor_kebutuhan_multisektor, 2)}
                                      </td>
                                      <td className="px-3 py-2 text-right font-mono text-gray-700 whitespace-nowrap">
                                        {fmtNum(min4, 2)} – {fmtNum(max4, 2)}
                                      </td>
                                      <td className="px-3 py-2 text-gray-800 font-medium">
                                        {pemicu}
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* P11 (No. 4): Tren Perkembangan per Kecamatan (Angka Total Riil dalam Jiwa) */}
            {questionId === 'P11' && (
              <Card>
                <CardHeader className="pb-3 border-b border-gray-100">
                  <CardTitle className="text-base">{activeQuestionMeta.label}</CardTitle>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {isExecutive
                      ? `Membandingkan jumlah warga terdampak pada bidang ${kecamatanTrends.sectorLabel} dari tahun ke tahun, diurutkan dari yang tertinggi.`
                      : `Membandingkan angka total riil (jumlah jiwa terdampak) pada bidang ${kecamatanTrends.sectorLabel} per tahun, diurutkan dari total tahun terakhir tertinggi.`}
                  </p>
                </CardHeader>
                <CardContent className="p-5 space-y-5">
                  <div className="rounded-xl border border-gray-200 p-4">
                    <Suspense fallback={<Skeleton className="h-[460px] w-full rounded-xl" />}>
                      <KecamatanTrendChart
                        data={{
                          years: kecamatanTrends.years,
                          kecamatan: kecamatanTrends.byKec.map((k) => ({
                            nama: k.kecamatan,
                            displayLabel: k.displayLabel,
                            color: k.color,
                            data: k.series,
                          })),
                        }}
                        activeYear={selectedYear}
                        unitLabel="jiwa"
                        fractionDigits={0}
                        defaultHint={
                          isExecutive
                            ? `Garis menunjukkan perkembangan jumlah warga pada bidang ${kecamatanTrends.sectorLabel} dari tahun ke tahun (dalam satuan jiwa).`
                            : `Garis menunjukkan angka total riil ${kecamatanTrends.isKelurahanMode ? 'kelurahan terpilih' : 'tiap kecamatan'} pada bidang ${kecamatanTrends.sectorLabel} dari tahun ke tahun (satuan jiwa).`
                        }
                        emptyMessage="Data perkembangan tren per kecamatan belum tersedia."
                        executiveMode={isExecutive}
                      />
                    </Suspense>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-gray-200">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-gray-50 text-gray-700">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">
                            {kecamatanTrends.isKelurahanMode ? 'Kelurahan' : 'Kecamatan'}
                          </th>
                          {kecamatanTrends.years.map((yr) => (
                            <th key={yr} className="px-3 py-2.5 font-semibold text-right">{yr}</th>
                          ))}
                          <th className="px-3.5 py-2.5 font-semibold text-right">
                            {kecamatanTrends.years.length >= 2
                              ? `Perubahan (${kecamatanTrends.years[0]}–${kecamatanTrends.years[kecamatanTrends.years.length - 1]})`
                              : 'Perubahan'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {kecamatanTrends.byKec.map((k) => (
                          <tr
                            key={k.id || k.kecamatan}
                            className={k.isTopHighlight ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}
                          >
                            <td className="px-3.5 py-2.5 font-semibold text-gray-900">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>{k.displayLabel || `Kec. ${toTitleCaseRegion(k.kecamatan)}`}</span>
                                {k.isTopHighlight && k.cityRank != null && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                    {isExecutive ? `Prioritas #${k.cityRank}` : `Top ${k.cityRank}`}
                                  </span>
                                )}
                              </div>
                            </td>
                            {k.series.map((val, idx) => (
                              <td
                                key={kecamatanTrends.years[idx]}
                                className={`px-3.5 py-2.5 text-right text-gray-700 tabular-nums ${
                                  isExecutive ? '' : 'font-mono'
                                }`}
                              >
                                {fmtInt(val)} jiwa
                              </td>
                            ))}
                            <td
                              className={`px-3.5 py-2.5 text-right font-bold tabular-nums ${
                                isExecutive ? '' : 'font-mono'
                              } ${
                                k.delta > 0 ? 'text-rose-600' : k.delta < 0 ? 'text-emerald-600' : 'text-gray-600'
                              }`}
                            >
                              {k.delta > 0 ? `+${fmtInt(k.delta)}` : fmtInt(k.delta)} jiwa
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* P12 (No. 5): Peta Wilayah dengan Angka Asli (Diurutkan dari Tertinggi & Top 3 Disorot) */}
            {questionId === 'P12' && (
              <Card>
                <CardHeader className="pb-3 border-b border-gray-100">
                  <CardTitle className="text-base">{activeQuestionMeta.label}</CardTitle>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Menampilkan jumlah angka asli per sektor dan per indikator (penerima bansos, warga belum bekerja, sekolah, dan fasilitas kesehatan) per kecamatan.
                  </p>
                </CardHeader>
                <CardContent className="p-5 space-y-5">
                  {mapDataQuery.isLoading || geoQuery.isLoading ? (
                    <Skeleton className="h-[380px] w-full rounded-xl" />
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                      <div className="lg:col-span-7">
                        <Suspense fallback={<Skeleton className="h-[360px] w-full rounded-xl" />}>
                          <MapChoropleth
                            geojson={geoQuery.data}
                            wilayahData={mapDataQuery.data?.wilayah || []}
                            selectedYear={selectedYear}
                            selectedId={selectedMapKecId}
                            selectedIndicators={selectedMapIndicators}
                            indicators={EXECUTIVE_MAP_INDICATORS}
                            onToggleIndicator={handleToggleMapIndicator}
                            onToggleAllIndicators={handleToggleAllMapIndicators}
                            onSelectKecamatan={handleMapSelectKecamatan}
                            height="360px"
                            executiveMode={isExecutive}
                          />
                        </Suspense>
                      </div>
                      <div className="lg:col-span-5">
                        <MapLegend
                          wilayahList={mapDataQuery.data?.wilayah || []}
                          selectedId={selectedMapKecId}
                          selectedIndicators={selectedMapIndicators}
                          indicators={EXECUTIVE_MAP_INDICATORS}
                          onSelectKecamatan={handleMapSelectKecamatan}
                          executiveMode={isExecutive}
                        />
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-gray-600">
                    {isExecutive
                      ? 'Catatan peta: ketika seluruh bidang aktif, urutan perhatian dihitung dari jumlah penerima bansos dan warga belum bekerja agar kecamatan dengan banyak sekolah atau puskesmas tidak otomatis masuk kategori tinggi.'
                      : 'Catatan peringkat peta: saat semua indikator aktif, tingkat prioritas dihitung dari indikator kerawanan (Penerima Bansos & Belum Bekerja) agar wilayah dengan banyak sekolah/faskes tidak otomatis tergolong tinggi; jika hanya Sekolah/Faskes yang dipilih, peringkat menunjukkan wilayah dengan jumlah fasilitas terbanyak.'}
                  </p>

                  {/* Tabel Ringkas Angka Asli per Kecamatan (Terurut Descending + Top 3 Disorot) */}
                  {(mapDataQuery.data?.wilayah || []).length > 0 && (() => {
                    const allWilayah = mapDataQuery.data?.wilayah || []
                    const rankedWilayah = computeWilayahMetrics(
                      allWilayah,
                      selectedMapIndicators,
                      EXECUTIVE_MAP_INDICATORS
                    )
                    const sortedAll = [...rankedWilayah]
                      .sort((a, b) => {
                        const ra = a.computedRank ?? 999
                        const rb = b.computedRank ?? 999
                        if (ra !== rb) return ra - rb
                        return Number(b.total_bansos || 0) - Number(a.total_bansos || 0)
                      })
                      .map((w, idx) => ({
                        ...w,
                        _cityRank: w.computedRank ?? idx + 1,
                      }))
                    const visibleWilayah = sortedAll.filter(
                      (w) =>
                        selectedKecamatan === 'SEMUA' ||
                        String(w.nama || '').toUpperCase() === selectedKecamatan.toUpperCase()
                    )
                    const totalKota = allWilayah.reduce(
                      (acc, w) => ({
                        bansos: acc.bansos + Number(w.total_bansos || 0),
                        belumBekerja: acc.belumBekerja + Number(w.belum_bekerja || 0),
                        sekolah: acc.sekolah + Number(w.jumlah_sekolah_sd_smp || w.jumlah_sekolah || 0),
                        faskes: acc.faskes + Number(w.jumlah_fasilitas_kesehatan || 0),
                      }),
                      { bansos: 0, belumBekerja: 0, sekolah: 0, faskes: 0 }
                    )
                    return (
                      <div className="overflow-x-auto rounded-xl border border-gray-200">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-gray-50 text-gray-700">
                            <tr>
                              <th className="px-3.5 py-2.5 font-semibold">Kecamatan</th>
                              <th className="px-3.5 py-2.5 font-semibold text-right">Penerima Bansos</th>
                              <th className="px-3.5 py-2.5 font-semibold text-right">
                                {isExecutive ? 'Warga Belum Bekerja' : 'Belum Bekerja'}
                              </th>
                              <th className="px-3.5 py-2.5 font-semibold text-right">Sekolah</th>
                              <th className="px-3.5 py-2.5 font-semibold text-right">
                                {isExecutive ? 'Puskesmas & Klinik' : 'Faskes'}
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {visibleWilayah.map((w) => {
                              const rank = w._cityRank
                              const isTop3 = rank <= 3
                              return (
                                <tr
                                  key={w.id || w.nama}
                                  className={isTop3 ? 'bg-amber-50/70' : 'hover:bg-slate-50/70'}
                                >
                                  <td className="px-3.5 py-2.5 font-semibold text-gray-900">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <MapPin className="w-3.5 h-3.5 shrink-0 text-primary" />
                                      <span>Kec. {toTitleCaseRegion(w.nama)}</span>
                                      {isTop3 && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                          {isExecutive ? `Prioritas #${rank}` : `Top ${rank}`}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className={`px-3.5 py-2.5 text-right tabular-nums ${isExecutive ? '' : 'font-mono'}`}>
                                    {fmtInt(w.total_bansos)} orang
                                  </td>
                                  <td className={`px-3.5 py-2.5 text-right tabular-nums ${isExecutive ? '' : 'font-mono'}`}>
                                    {fmtInt(w.belum_bekerja)} orang
                                  </td>
                                  <td className={`px-3.5 py-2.5 text-right tabular-nums ${isExecutive ? '' : 'font-mono'}`}>
                                    {fmtInt(w.jumlah_sekolah_sd_smp || w.jumlah_sekolah)} sekolah
                                  </td>
                                  <td className={`px-3.5 py-2.5 text-right tabular-nums ${isExecutive ? '' : 'font-mono'}`}>
                                    {fmtInt(w.jumlah_fasilitas_kesehatan)} unit
                                  </td>
                                </tr>
                              )
                            })}
                          </tbody>
                          <tfoot className="bg-slate-50 border-t border-gray-200 font-bold text-gray-900">
                            <tr>
                              <td className="px-3.5 py-2.5">Total Kota Dumai</td>
                              <td className={`px-3.5 py-2.5 text-right tabular-nums ${isExecutive ? '' : 'font-mono'}`}>
                                {fmtInt(totalKota.bansos)} orang
                              </td>
                              <td className={`px-3.5 py-2.5 text-right tabular-nums ${isExecutive ? '' : 'font-mono'}`}>
                                {fmtInt(totalKota.belumBekerja)} orang
                              </td>
                              <td className={`px-3.5 py-2.5 text-right tabular-nums ${isExecutive ? '' : 'font-mono'}`}>
                                {fmtInt(totalKota.sekolah)} sekolah
                              </td>
                              <td className={`px-3.5 py-2.5 text-right tabular-nums ${isExecutive ? '' : 'font-mono'}`}>
                                {fmtInt(totalKota.faskes)} unit
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )
                  })()}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
