import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Topbar } from '@/components/layout/Topbar'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { DataTablePage } from '@/features/data-table/DataTablePage'
import { AnalysisPage } from '@/features/analysis/AnalysisPage'
import { InsightPage } from '@/features/insight/InsightPage'
import { RecommendationsPage } from '@/features/recommendations/RecommendationsPage'
import {
  ALL_EXECUTIVE_MAP_INDICATOR_KEYS,
  EXECUTIVE_MAP_INDICATORS,
  MAP_CATEGORY_COLORS,
  computeWilayahMetrics,
  getCategoryColor,
  groupIndicatorsBySector,
} from '@/components/map/mapIndicators'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { MOCK_USERS } from '@/mocks/mockData'
import { activityApi, analysisApi, dashboardApi, geoApi, insightsApi, recommendationsApi } from '@/api'
import { dataTableApi } from '@/api/dataTable'

vi.mock('react-chartjs-2', async () => {
  const ReactMod = await import('react')
  const makeMock = (kind) =>
    ReactMod.forwardRef(function MockChart(props, ref) {
      return (
        <div
          ref={ref}
          data-testid={`mock-${kind}`}
          data-labels={JSON.stringify(props?.data?.labels || [])}
        >
          {kind}
        </div>
      )
    })
  return {
    Bar: makeMock('bar'),
    Line: makeMock('line'),
    Scatter: makeMock('scatter'),
  }
})

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="mock-map">{children}</div>,
  TileLayer: () => <div data-testid="mock-tile" />,
  GeoJSON: () => <div data-testid="mock-geojson" />,
  useMap: () => ({ fitBounds: vi.fn(), invalidateSize: vi.fn() }),
}))

const VIEWER_USER =
  MOCK_USERS.find((u) => u.role === 'viewer') || {
    id: 3,
    name: 'Pimpinan Daerah',
    role: 'viewer',
  }

const ADMIN_USER =
  MOCK_USERS.find((u) => u.role === 'admin') || {
    id: 1,
    name: 'Admin',
    role: 'admin',
  }

const MOCK_SUMMARY_PAYLOAD = {
  tahun: 2026,
  kpi: [
    { id: 'bansos', icon: 'users', color: 'rose', title: 'Penerima Bansos', value: '128.762', change: '32,3%', changeType: 'neutral', changeLabel: 'PBI-JK, PKH & Sembako' },
    { id: 'pendidikan', icon: 'book-open', color: 'blue', title: 'Pendidikan (SD–SMP–SMA)', value: '62.400', change: '169', changeType: 'neutral', changeLabel: '169 sekolah terdata' },
    { id: 'tenaga-kerja', icon: 'briefcase', color: 'emerald', title: 'Tenaga Kerja', value: '159.000', change: '91,4%', changeType: 'positive', changeLabel: '15.000 belum bekerja' },
    { id: 'kesehatan', icon: 'heart', color: 'amber', title: 'Kesehatan', value: '340', change: '7 Kec', changeType: 'neutral', changeLabel: 'Total fasilitas kesehatan aktif' },
  ],
  sector_kpi_cards: [
    {
      key: 'pendidikan',
      label: 'Pendidikan',
      color: 'blue',
      perlu_perhatian: 17,
      total_kelurahan: 36,
      persentase: 47.2,
      is_top_sector: true,
      fokus: 'anak tidak sekolah dan putus sekolah',
      contoh_wilayah: 'Bumi Ayu, Purnama',
      wilayah_tertinggi: 'Bumi Ayu',
      usulan_program: 12,
    },
    {
      key: 'kesehatan',
      label: 'Kesehatan',
      color: 'rose',
      perlu_perhatian: 12,
      total_kelurahan: 36,
      persentase: 33.3,
      is_top_sector: false,
      fokus: 'balita terlayani dan kepesertaan JKN',
      contoh_wilayah: 'Bumi Ayu, Sungai Sembilan',
      wilayah_tertinggi: 'Bumi Ayu',
      usulan_program: 9,
    },
    {
      key: 'ekonomi',
      label: 'Ekonomi',
      color: 'amber',
      perlu_perhatian: 10,
      total_kelurahan: 36,
      persentase: 27.8,
      is_top_sector: false,
      fokus: 'warga belum bekerja dan pendapatan rumah tangga',
      contoh_wilayah: 'Bukit Kapur, Dumai Selatan',
      wilayah_tertinggi: 'Bukit Kapur',
      usulan_program: 8,
    },
    {
      key: 'sosial',
      label: 'Sosial',
      color: 'emerald',
      perlu_perhatian: 9,
      total_kelurahan: 36,
      persentase: 25.0,
      is_top_sector: false,
      fokus: 'penyaluran bansos dan warga terlantar',
      contoh_wilayah: 'Gurun Panjang, Dumai Barat',
      wilayah_tertinggi: 'Gurun Panjang',
      usulan_program: 10,
    },
  ],
  sector_summary: {
    pendidikan: {
      jumlah_sekolah: 169,
      peserta_didik: 62400,
      ruang_rusak: 45,
      anak_tidak_sekolah: 420,
    },
    kesehatan: {
      fasilitas_kesehatan: 340,
      bayi_imunisasi: 5120,
      jkn_aktif: 280000,
      balita_terlayani: 18400,
    },
    ekonomi: {
      bekerja: 159000,
      belum_bekerja: 15000,
      pendapatan_rata_rp: 1850000,
    },
    sosial: {
      total_bansos: 128762,
      pbi_jk: 90000,
      pkh: 20000,
      sembako: 18762,
      kemiskinan_jiwa: 24500,
    },
  },
  total_penduduk: 340000,
  total_bansos: 128762,
  total_penerima_pbi_jk: 90000,
  total_penerima_pkh: 20000,
  total_penerima_sembako: 18762,
  total_tenaga_kerja_bekerja: 159000,
  total_tenaga_kerja_belum_bekerja: 15000,
  total_sekolah: 169,
  total_peserta_didik: 62400,
  total_ruang_rusak: 45,
  total_fasilitas_kesehatan: 340,
  total_bayi_imunisasi: 5120,
  total_kemiskinan_jiwa: 24500,
  jumlah_kecamatan: 7,
}

const MOCK_ANNUAL_PAYLOAD = {
  success: true,
  tahun: 2026,
  tahun_tersedia: [2026, 2025, 2024, 2023],
  kelurahan_detail: [
    {
      kode_wilayah: '1472071005',
      nama_wilayah: 'BUMI AYU',
      kecamatan: 'DUMAI SELATAN',
      kode_cluster: 'C01',
      cluster: 'C1',
      peringkat_topsis: 1,
      nilai_preferensi: 0.67,
      sektor_dominan: 'Kesehatan',
      skor_kebutuhan_pendidikan: 0.69,
      skor_kebutuhan_kesehatan: 1.2,
      skor_kebutuhan_ekonomi: 0.74,
      skor_kebutuhan_sosial: 1.05,
      skor_kebutuhan_multisektor: 0.92,
      ekonomi__pendapatan_indikator_rp: 1650000,
      pendidikan__rasio_anak_tidak_sekolah_pct: 5.2,
      kesehatan__cakupan_balita_terlayani_pct: 71.0,
      sosial__total_terlantar_per_1000_penduduk: 6.4,
    },
    {
      kode_wilayah: '1472031007',
      nama_wilayah: 'BUKIT KAPUR',
      kecamatan: 'BUKIT KAPUR',
      kode_cluster: 'C02',
      cluster: 'C2',
      peringkat_topsis: 2,
      nilai_preferensi: 0.58,
      sektor_dominan: 'Ekonomi',
      skor_kebutuhan_pendidikan: 0.4,
      skor_kebutuhan_kesehatan: 0.3,
      skor_kebutuhan_ekonomi: 1.1,
      skor_kebutuhan_sosial: 0.4,
      skor_kebutuhan_multisektor: 0.55,
      ekonomi__pendapatan_indikator_rp: 1450000,
      pendidikan__rasio_anak_tidak_sekolah_pct: 4.1,
      kesehatan__cakupan_balita_terlayani_pct: 85.0,
      sosial__total_terlantar_per_1000_penduduk: 3.1,
    },
    {
      kode_wilayah: '1472031008',
      nama_wilayah: 'GURUN PANJANG',
      kecamatan: 'BUKIT KAPUR',
      kode_cluster: 'C01_ALT',
      cluster: 'C1',
      peringkat_topsis: 3,
      nilai_preferensi: 0.61,
      sektor_dominan: 'Sosial',
      skor_kebutuhan_pendidikan: 0.65,
      skor_kebutuhan_kesehatan: 0.7,
      skor_kebutuhan_ekonomi: 0.9,
      skor_kebutuhan_sosial: 1.15,
      skor_kebutuhan_multisektor: 0.85,
      ekonomi__pendapatan_indikator_rp: 1520000,
      pendidikan__rasio_anak_tidak_sekolah_pct: 4.8,
      kesehatan__cakupan_balita_terlayani_pct: 76.0,
      sosial__total_terlantar_per_1000_penduduk: 5.7,
    },
  ],
  dua_belas_pertanyaan: [
    {
      id: 'P1',
      nomor: 1,
      judul: 'Kaitan Multisektor',
      insight_dinas: 'Pendapatan paling berkaitan.',
      tabel_indikator: [
        { fitur: 'ekonomi__pendapatan', indikator: 'Pendapatan Rata-Rata', sektor: 'Ekonomi', spearman_rho: -0.45, pearson_r: -0.41 },
        { fitur: 'sosial__terlantar', indikator: 'Warga Terlantar', sektor: 'Sosial', spearman_rho: 0.34, pearson_r: 0.30 },
        { fitur: 'kesehatan__jkn', indikator: 'Cakupan JKN', sektor: 'Kesehatan', spearman_rho: -0.19, pearson_r: -0.18 },
        { fitur: 'pendidikan__ats', indikator: 'Anak Tidak Sekolah', sektor: 'Pendidikan', spearman_rho: 0.11, pearson_r: 0.10 },
      ],
      secondary_chart: {
        sector_rows: [
          { sektor: 'Ekonomi', spearman_rho: 0.35 },
          { sektor: 'Sosial', spearman_rho: 0.18 },
          { sektor: 'Kesehatan', spearman_rho: -0.08 },
          { sektor: 'Pendidikan', spearman_rho: -0.02 },
        ],
        matriks_indikator: {
          indicators: [
            { fitur: 'ekonomi__pendapatan', nama: 'Indikator Pendapatan', sektor: 'Ekonomi' },
            { fitur: 'ekonomi__pengeluaran', nama: 'Indikator Pengeluaran', sektor: 'Ekonomi' },
            { fitur: 'sosial__terlantar', nama: 'Indikator Terlantar', sektor: 'Sosial' },
            { fitur: 'rasio_kemiskinan_aktual_pct', nama: 'Rasio Kemiskinan', sektor: 'Target' },
          ],
          spearman: [
            [1, 0.2, 0.6, -0.45],
            [0.2, 1, -0.6, -0.25],
            [0.6, -0.6, 1, 0.34],
            [-0.45, -0.25, 0.34, 1],
          ],
        },
      },
    },
    { id: 'P3', nomor: 3, judul: 'Pengelompokan Wilayah' },
    { id: 'P4', nomor: 4, judul: 'Profil Kelompok', insight_dinas: 'Kelompok 1 butuh perhatian lebih.' },
    {
      id: 'P5',
      nomor: 5,
      judul: 'Kebutuhan Sektor',
      tabel: [
        { kode_wilayah: '1472071005', nama_wilayah: 'BUMI AYU', pemicu_utama: 'Warga Belum JKN', pemicu_sektor: 'Kesehatan', pemicu_skor: 1.2 },
        { kode_wilayah: '1472031008', nama_wilayah: 'GURUN PANJANG', pemicu_utama: 'Warga Terlantar & Disabilitas', pemicu_sektor: 'Sosial', pemicu_skor: 1.15 },
        { kode_wilayah: '1472031007', nama_wilayah: 'BUKIT KAPUR', pemicu_utama: 'Warga Belum Bekerja', pemicu_sektor: 'Ekonomi', pemicu_skor: 1.1 },
      ],
      secondary_chart: {
        pemicu_per_kecamatan: [
          { kecamatan: 'DUMAI SELATAN', pemicu_utama: 'Warga Belum JKN', pemicu_sektor: 'Kesehatan' },
          { kecamatan: 'BUKIT KAPUR', pemicu_utama: 'Warga Terlantar & Disabilitas', pemicu_sektor: 'Sosial' },
        ],
      },
    },
    { id: 'P7', nomor: 7, tabel: [{ kode_wilayah: '1472071005', nama_wilayah: 'BUMI AYU', rekomendasi_program: 'Penguatan Posyandu', sektor: 'Kesehatan', unit_koordinasi_usulan: 'Dinas Kesehatan' }] },
    { id: 'P8', nomor: 8, tabel: [] },
    {
      id: 'P11',
      nomor: 11,
      judul: 'Perkembangan Tahunan',
      secondary_chart: {
        yearly_summary: [
          { tahun: 2025, total_masalah: 6100 },
          { tahun: 2026, total_masalah: 5550 },
        ],
        kecamatan_temporal_totals: {
          '2025': {
            'DUMAI SELATAN': { kecamatan: 'DUMAI SELATAN', total_masalah: 3200, sector_totals: { pendidikan: 200, kesehatan: 900, ekonomi: 1100, sosial: 1000 } },
            'BUKIT KAPUR': { kecamatan: 'BUKIT KAPUR', total_masalah: 2900, sector_totals: { pendidikan: 180, kesehatan: 720, ekonomi: 1200, sosial: 800 } },
          },
          '2026': {
            'DUMAI SELATAN': { kecamatan: 'DUMAI SELATAN', total_masalah: 3450, sector_totals: { pendidikan: 210, kesehatan: 940, ekonomi: 1200, sosial: 1100 } },
            'BUKIT KAPUR': { kecamatan: 'BUKIT KAPUR', total_masalah: 2100, sector_totals: { pendidikan: 150, kesehatan: 500, ekonomi: 850, sosial: 600 } },
          },
        },
        temporal_matrix: {
          '2025': {
            '1472071005': { kode_wilayah: '1472071005', nama_wilayah: 'BUMI AYU', kecamatan: 'DUMAI SELATAN', total_masalah: 3200, sector_totals: { pendidikan: 200, kesehatan: 900, ekonomi: 1100, sosial: 1000 } },
            '1472031007': { kode_wilayah: '1472031007', nama_wilayah: 'BUKIT KAPUR', kecamatan: 'BUKIT KAPUR', total_masalah: 1500, sector_totals: { pendidikan: 90, kesehatan: 380, ekonomi: 630, sosial: 400 } },
            '1472031008': { kode_wilayah: '1472031008', nama_wilayah: 'GURUN PANJANG', kecamatan: 'BUKIT KAPUR', total_masalah: 1400, sector_totals: { pendidikan: 90, kesehatan: 340, ekonomi: 570, sosial: 400 } },
          },
          '2026': {
            '1472071005': { kode_wilayah: '1472071005', nama_wilayah: 'BUMI AYU', kecamatan: 'DUMAI SELATAN', total_masalah: 3450, sector_totals: { pendidikan: 210, kesehatan: 940, ekonomi: 1200, sosial: 1100 } },
            '1472031007': { kode_wilayah: '1472031007', nama_wilayah: 'BUKIT KAPUR', kecamatan: 'BUKIT KAPUR', total_masalah: 1100, sector_totals: { pendidikan: 80, kesehatan: 260, ekonomi: 460, sosial: 300 } },
            '1472031008': { kode_wilayah: '1472031008', nama_wilayah: 'GURUN PANJANG', kecamatan: 'BUKIT KAPUR', total_masalah: 1000, sector_totals: { pendidikan: 70, kesehatan: 240, ekonomi: 390, sosial: 300 } },
          },
        },
      },
    },
    { id: 'P12', nomor: 12, judul: 'Sebaran Geografis' },
  ],
}

describe('Executive Viewer Mode (Revisi Pasca-Presentasi)', () => {
  let queryClient

  beforeEach(() => {
    vi.restoreAllMocks()
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    useAuthStore.setState({ user: VIEWER_USER, isAuthenticated: true })
    useUIStore.setState({
      globalYear: '2026',
      availableYears: ['2026', '2025', '2024', '2023'],
    })

    vi.spyOn(activityApi, 'getLogs').mockResolvedValue({ results: [], today: '2026-12-17' })
    vi.spyOn(analysisApi, 'getMetadataV1').mockResolvedValue({ tahun_tersedia: [2026, 2025, 2024, 2023] })
    vi.spyOn(analysisApi, 'getOverview').mockResolvedValue(MOCK_ANNUAL_PAYLOAD)
    vi.spyOn(dashboardApi, 'getSummary').mockResolvedValue(MOCK_SUMMARY_PAYLOAD)
    vi.spyOn(dashboardApi, 'getTrend').mockResolvedValue({
      years: ['2023', '2024', '2025', '2026'],
      series: [],
      summary: [],
      poverty_by_kecamatan: {
        years: ['2023', '2024', '2025', '2026'],
        kecamatan: [
          { nama: 'SUNGAI SEMBILAN', color: '#DC2626', data: [8811, 9057, 8752, 8610] },
          { nama: 'DUMAI TIMUR', color: '#2563EB', data: [6839, 6592, 6525, 6400] },
        ],
      },
    })
    vi.spyOn(dashboardApi, 'getCorrelation').mockResolvedValue({
      matrix: [{ variable: 'Pendapatan Per Kapita (Ekonomi)', score: '-0.313' }],
      highest: {
        variable: 'Pendapatan Per Kapita (Ekonomi)',
        score: '-0.313',
        description: 'Kaitan ekonomi terhadap kemiskinan.',
      },
    })
    vi.spyOn(dashboardApi, 'getTopInsight').mockResolvedValue({
      title: 'Top Insight 2026 • Prioritas #1 TOPSIS: BUMI AYU',
      text: 'BUMI AYU menempati peringkat #1 prioritas kebutuhan multisektor (nilai preferensi TOPSIS 0.6700, sektor dominan Kesehatan).',
    })
    vi.spyOn(dashboardApi, 'getRecommendations').mockResolvedValue([
      { number: 1, title: 'Perluas pelatihan kerja', description: 'Fokus peningkatan ekonomi di wilayah prioritas.' },
    ])
    vi.spyOn(dashboardApi, 'getMapData').mockResolvedValue({
      tahun: 2026,
      wilayah: [
        { id: 'dumai-selatan', nama: 'DUMAI SELATAN', total_bansos: 24500, belum_bekerja: 3200, jumlah_sekolah_sd_smp: 32, jumlah_fasilitas_kesehatan: 55 },
        { id: 'bukit-kapur', nama: 'BUKIT KAPUR', total_bansos: 12000, belum_bekerja: 1500, jumlah_sekolah_sd_smp: 60, jumlah_fasilitas_kesehatan: 90 },
      ],
    })
    vi.spyOn(geoApi, 'getKecamatanGeoJson').mockResolvedValue({ type: 'FeatureCollection', features: [] })
    vi.spyOn(dataTableApi, 'getDatasets').mockResolvedValue({ datasets: [] })
    vi.spyOn(dataTableApi, 'getTableData').mockResolvedValue({ rows: [], columns: [], total: 0 })
    vi.spyOn(insightsApi, 'getInsights').mockResolvedValue({
      tahun: 2026,
      tahun_tersedia: [2026, 2025, 2024, 2023],
      jumlah_kelurahan: 2,
      profil_cluster: [
        { cluster: 'C1', jumlah_kelurahan: 1, persentase: 50, indikator: [{ nama: 'Ekonomi', rata_rata: 0.74 }, { nama: 'Kesehatan', rata_rata: 1.2 }, { nama: 'Pendidikan', rata_rata: 0.69 }, { nama: 'Sosial', rata_rata: 1.05 }] },
        { cluster: 'C2', jumlah_kelurahan: 1, persentase: 50, indikator: [{ nama: 'Ekonomi', rata_rata: 1.1 }, { nama: 'Kesehatan', rata_rata: 0.3 }, { nama: 'Pendidikan', rata_rata: 0.4 }, { nama: 'Sosial', rata_rata: 0.4 }] },
      ],
      daftar_kelurahan: [
        {
          kode_wilayah: '1472071005',
          nama_kelurahan: 'BUMI AYU',
          kecamatan: 'DUMAI SELATAN',
          cluster: 'C1',
          peringkat_topsis: 1,
          masuk_top_10: true,
          nilai_preferensi: 0.67,
          sektor_dominan: 'Kesehatan',
          indikator: {
            skor_kebutuhan_pendidikan: 0.69,
            skor_kebutuhan_kesehatan: 1.2,
            skor_kebutuhan_ekonomi: 0.74,
            skor_kebutuhan_sosial: 1.05,
            skor_kebutuhan_multisektor: 0.92,
          },
        },
        {
          kode_wilayah: '1472031007',
          nama_kelurahan: 'BUKIT KAPUR',
          kecamatan: 'BUKIT KAPUR',
          cluster: 'C2',
          peringkat_topsis: 12,
          masuk_top_10: false,
          nilai_preferensi: 0.45,
          sektor_dominan: 'Ekonomi',
          indikator: {
            skor_kebutuhan_pendidikan: 0.4,
            skor_kebutuhan_kesehatan: 0.3,
            skor_kebutuhan_ekonomi: 0.85,
            skor_kebutuhan_sosial: 0.4,
            skor_kebutuhan_multisektor: 0.49,
          },
        },
      ],
      sintesisKebijakan: { judul: 'Kesimpulan & Rekomendasi Utama', ringkasan: 'Ringkasan sintetis.' },
    })
    vi.spyOn(recommendationsApi, 'getAll').mockResolvedValue({
      results: [{ id: 1, judul: 'Penguatan Posyandu - Bumi Ayu', lokasi: 'Bumi Ayu, Dumai Selatan', sektor: 'Kesehatan', opd: 'Dinas Kesehatan', tahun: 2026 }],
      available_years: [2026, 2025],
    })
  })

  it('Topbar global year updates globalYear store once', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Topbar />
        </MemoryRouter>
      </QueryClientProvider>
    )

    const yearSelect = screen.getByLabelText('Pilih Tahun Global')
    fireEvent.change(yearSelect, { target: { value: '2025' } })
    expect(useUIStore.getState().globalYear).toBe('2025')
  })

  it('Map color scale distinguishes Tinggi (#DC2626), Sedang (#F59E0B), and Rendah (#16A34A) and groups indicators per sector', () => {
    expect(MAP_CATEGORY_COLORS.tinggi).toBe('#DC2626')
    expect(MAP_CATEGORY_COLORS.sedang).toBe('#F59E0B')
    expect(MAP_CATEGORY_COLORS.rendah).toBe('#16A34A')
    expect(getCategoryColor('Tinggi', 1)).toBe('#DC2626')
    expect(getCategoryColor('Sedang', 3)).toBe('#F59E0B')
    expect(getCategoryColor('Rendah', 6)).toBe('#16A34A')
    expect(new Set([MAP_CATEGORY_COLORS.tinggi, MAP_CATEGORY_COLORS.sedang, MAP_CATEGORY_COLORS.rendah]).size).toBe(3)

    const sectorGroups = groupIndicatorsBySector(EXECUTIVE_MAP_INDICATORS)
    expect(sectorGroups.map((g) => g.sectorLabel)).toEqual([
      'Sektor Sosial',
      'Sektor Ketenagakerjaan',
      'Sektor Pendidikan',
      'Sektor Kesehatan',
    ])
  })

  it('Dashboard for viewer renders Executive Brief Hero, 4 per-sektor KPIs, Decision-First cards, Tren Kemiskinan & 4-sektor Data Eksisting, hides Korelasi & Ringkasan Analisis Wilayah', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      // Executive Brief Hero & quick-action buttons
      expect(screen.getByText('PEMERINTAH KOTA DUMAI')).toBeInTheDocument()
      expect(screen.queryByText(/PORTAL PIMPINAN DAERAH/i)).not.toBeInTheDocument()
      expect(screen.getByText(/Periode 2026/i)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Lihat 10 Rekomendasi/i })).toHaveAttribute('href', '/rekomendasi')
      expect(screen.getByRole('link', { name: /Buka Arsip Laporan/i })).toHaveAttribute('href', '/laporan')

      // 4 Kartu KPI per Sektor dalam grid horizontal 4 kolom
      const kpiGrid = screen.getByLabelText('Ringkasan KPI per Sektor')
      expect(kpiGrid).toHaveClass('grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-4')
      expect(screen.getByRole('heading', { name: 'Pendidikan' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Kesehatan' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Ekonomi' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Sosial' })).toBeInTheDocument()
      expect(screen.getAllByText('Memerlukan perhatian')).toHaveLength(4)
      expect(
        screen.getAllByText('17').some((el) => el.classList.contains('text-primary'))
      ).toBe(true)
      expect(
        screen.getAllByText('12').some((el) => el.classList.contains('text-rose-600'))
      ).toBe(true)
      expect(
        screen.getAllByText('10').some((el) => el.classList.contains('text-amber-600'))
      ).toBe(true)
      expect(
        screen.getAllByText('9').some((el) => el.classList.contains('text-emerald-600'))
      ).toBe(true)
      expect(screen.getAllByText(/\/ 36 kelurahan/)).toHaveLength(4)
      expect(screen.getByText('17 perlu perhatian · 19 stabil')).toBeInTheDocument()
      expect(screen.queryByText(/% dari seluruh kelurahan/i)).not.toBeInTheDocument()
      expect(screen.getByText('Sektor paling membutuhkan perhatian')).toBeInTheDocument()
      expect(screen.getByText(/anak tidak sekolah dan putus sekolah/i)).toBeInTheDocument()
      expect(screen.getByText(/Bumi Ayu, Sungai Sembilan/i)).toBeInTheDocument()
      expect(screen.getAllByText(/Usulan program:/i)).toHaveLength(3)

      // Decision-First Row: Sorotan Utama Wilayah & Rekomendasi Utama
      expect(screen.getByText('Sorotan Utama Wilayah')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Lihat Rincian Kelompok/i })).toHaveAttribute('href', '/insight')
      expect(screen.getByText('Rekomendasi Utama')).toBeInTheDocument()
      expect(screen.getByText('3 Prioritas Kebijakan Utama')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Lihat Semua Rekomendasi/i })).toHaveAttribute('href', '/rekomendasi')
      expect(screen.getByText('Perluas pelatihan kerja')).toBeInTheDocument()

      // Tren Kemiskinan, Rangkuman Data Eksisting 4 Sektor, lalu Peta di paling bawah
      const trendHeading = screen.getByText('Tren Kemiskinan per Kecamatan Kota Dumai')
      const existingHeading = screen.getByText(/Rangkuman Data yang Sudah Masuk/i)
      const mapHeading = screen.getByText('Peta Sebaran Data Utama per Kecamatan')
      expect(trendHeading).toBeInTheDocument()
      expect(existingHeading).toBeInTheDocument()
      expect(mapHeading).toBeInTheDocument()
      expect(
        Boolean(trendHeading.compareDocumentPosition(existingHeading) & Node.DOCUMENT_POSITION_FOLLOWING)
      ).toBe(true)
      expect(
        Boolean(existingHeading.compareDocumentPosition(mapHeading) & Node.DOCUMENT_POSITION_FOLLOWING)
      ).toBe(true)

      // 4 sektor rangkuman data masuk + rincian per data tiap sektor
      expect(screen.getByText('Grafik Rangkuman per Sektor')).toBeInTheDocument()
      expect(screen.getByText('Rincian per Data Tiap Sektor')).toBeInTheDocument()
      expect(screen.getByText('1. Pendidikan')).toBeInTheDocument()
      expect(screen.getByText('2. Kesehatan')).toBeInTheDocument()
      expect(screen.getByText('3. Ekonomi & Tenaga Kerja')).toBeInTheDocument()
      expect(screen.getByText('4. Sosial & Kemiskinan')).toBeInTheDocument()
      expect(screen.getByText('169 sekolah')).toBeInTheDocument()
      expect(screen.getByText('62.400 siswa')).toBeInTheDocument()
      expect(screen.getByText('340 unit')).toBeInTheDocument()
      expect(screen.getByText('280.000 jiwa')).toBeInTheDocument()
      expect(screen.getByText('159.000 orang')).toBeInTheDocument()
      expect(screen.getByText('24.500 jiwa')).toBeInTheDocument()

      expect(screen.getByText(/2023–2026 • 7 Kecamatan/i)).toBeInTheDocument()
      expect(screen.getByText(/Per Kecamatan \(2026\)/i)).toBeInTheDocument()
      expect(screen.getAllByText(/Kec\. Sungai Sembilan/i).length).toBeGreaterThanOrEqual(2)
      expect(screen.getByText(/8\.610 jiwa/i)).toBeInTheDocument()
      expect(screen.getByText('Keseluruhan Indikator').closest('.grid')).toHaveClass('items-stretch')
    })
    expect(await screen.findByText('4 dari 4 aktif', {}, { timeout: 3000 })).toHaveClass('text-primary')
    expect(screen.getByText('4 dari 4 aktif')).toHaveClass('bg-blue-100/80')
    expect(screen.getByText('Indikator Peta (Per Sektor)')).toBeInTheDocument()
    expect(screen.getByText('Sektor Ketenagakerjaan')).toBeInTheDocument()
    expect(screen.getByText('Bantuan Sosial (Warga Penerima)').closest('label')).toHaveClass('bg-blue-50')
    expect(screen.getByText('Bantuan Sosial (Warga Penerima)').closest('label')).toHaveClass('text-primary')
    expect(screen.queryByText('Korelasi Indikator')).not.toBeInTheDocument()
    expect(screen.queryByText(/Ringkasan Analisis Wilayah/i)).not.toBeInTheDocument()
    // Istilah TOPSIS tidak muncul di Sorotan Utama Pimpinan
    expect(screen.queryByText(/TOPSIS/i)).not.toBeInTheDocument()
  })

  it('Dashboard for admin matches executive layout, keeps Korelasi Indikator table, shows per-sektor KPIs & 4-sektor overview, and hides Ringkasan Analisis Wilayah', async () => {
    useAuthStore.setState({ user: ADMIN_USER, isAuthenticated: true })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      const kpiGrid = screen.getByLabelText('Ringkasan KPI per Sektor')
      expect(kpiGrid).toHaveClass('grid-cols-1', 'sm:grid-cols-2', 'lg:grid-cols-4')
      expect(screen.getByRole('heading', { name: 'Pendidikan' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Kesehatan' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Ekonomi' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Sosial' })).toBeInTheDocument()
      expect(screen.getAllByText('Memerlukan perhatian')).toHaveLength(4)
      expect(screen.getByText('17 perlu perhatian · 19 stabil')).toBeInTheDocument()
      expect(screen.queryByText(/% dari seluruh kelurahan/i)).not.toBeInTheDocument()
      expect(screen.getByText('Sektor paling membutuhkan perhatian')).toBeInTheDocument()
      expect(screen.getByText('Tren Kemiskinan per Kecamatan Kota Dumai')).toBeInTheDocument()
      expect(screen.getByText('Korelasi Indikator')).toBeInTheDocument()
      expect(screen.getAllByText('-0.313').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText(/Rangkuman Data yang Sudah Masuk/i)).toBeInTheDocument()
      expect(screen.getByText('Grafik Rangkuman per Sektor')).toBeInTheDocument()
      expect(screen.getByText('Rincian per Data Tiap Sektor')).toBeInTheDocument()
      expect(screen.getByText('1. Pendidikan')).toBeInTheDocument()
      expect(screen.getByText('4. Sosial & Kemiskinan')).toBeInTheDocument()
      expect(screen.getByText('Peta Sebaran Data Utama per Kecamatan')).toBeInTheDocument()
      expect(screen.getAllByText('24.500 orang').length).toBeGreaterThanOrEqual(1)
    })
    expect(screen.queryByText(/Ringkasan Analisis Wilayah/i)).not.toBeInTheDocument()
  })

  it('DataTablePage for viewer displays 4 Kartu Data Eksisting per Sektor with SI TUAH Blue palette', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DataTablePage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      const sectorSection = screen.getByLabelText('Data Eksisting per Sektor')
      expect(sectorSection).toBeInTheDocument()
      expect(screen.getByText('Sektor Pendidikan')).toBeInTheDocument()
      expect(screen.getByText('Sektor Kesehatan')).toBeInTheDocument()
      expect(screen.getByText('Sektor Ekonomi & Tenaga Kerja')).toBeInTheDocument()
      expect(screen.getByText('Sektor Sosial & Bantuan')).toBeInTheDocument()
      expect(screen.getByText('62.400')).toBeInTheDocument()
      expect(screen.getByText('128.762')).toBeInTheDocument()
      expect(screen.getByText('159.000')).toBeInTheDocument()
      expect(screen.getByText('340')).toBeInTheDocument()
    })
    expect(screen.queryByText('Kolom Data')).not.toBeInTheDocument()
    expect(screen.queryByText('Dataset Aktif')).not.toBeInTheDocument()
  })

  it('AnalysisPage for viewer uses top horizontal filter bar, removes 4x4 sector matrix, shows indicator correlation matrix (-1..+1) without ML jargon, and keeps P3/P5/P11/P12 behavior', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AnalysisPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText('Analisis Data Daerah')).toBeInTheDocument()
      expect(screen.getByText(/Panduan Membaca Arah Hubungan \(-1 \/ 0 \/ \+1\)/i)).toBeInTheDocument()
      expect(screen.getByText('Tampilan Pimpinan')).toHaveClass('bg-blue-50')
      expect(screen.getByText('Tampilan Pimpinan')).toHaveClass('text-blue-700')
      expect(screen.getByText('Tahun 2026')).toHaveClass('text-primary')
      expect(screen.getByText('Tahun 2026')).toHaveClass('bg-blue-50')
    })

    // Top horizontal filter bar replaces lg:col-span-4 sidebar
    expect(document.querySelector('.lg\\:col-span-4')).toBeNull()
    const select = screen.getByLabelText(/Topik Pertanyaan/i)
    expect(select.closest('.grid')).toHaveClass('lg:grid-cols-4')
    expect(select.options).toHaveLength(5)
    expect(screen.queryByText(/Estimasi Kemiskinan/i)).not.toBeInTheDocument()

    // P1 Viewer: Matriks Hubungan Antar Sektor & Tabel Penjelasan per Sektor removed;
    // shows Matriks Korelasi Antar Indikator + Tabel Korelasi per Indikator with -1..+1 values, without Spearman/Pearson/sederhana jargon
    expect(screen.queryByText('Matriks Hubungan Antar Sektor')).not.toBeInTheDocument()
    expect(screen.queryByText(/Tabel Penjelasan per Sektor/i)).not.toBeInTheDocument()
    expect(screen.getByText('Matriks Korelasi Antar Indikator')).toBeInTheDocument()
    expect(screen.queryByText(/Matriks Korelasi Antar Indikator \(Spearman\)/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Spearman/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Pearson/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Sederhana/i)).not.toBeInTheDocument()
    expect(screen.getByText(/Tabel Korelasi per Indikator terhadap Kemiskinan/i)).toBeInTheDocument()
    expect(screen.getByText('Angka Hubungan (-1 s.d. +1)')).toBeInTheDocument()
    expect(screen.getByText('Tingkat Kaitan')).toBeInTheDocument()
    expect(screen.getByText('Penjelasan Hubungan')).toBeInTheDocument()
    expect(screen.getByText('Prioritas #1')).toBeInTheDocument()
    expect(screen.getAllByText('-0,45').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('+0,34').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('1,00').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText(/Sektor Ekonomi paling berkaitan/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Kaitan Erat/i).length).toBeGreaterThanOrEqual(1)

    // P3+P4 Viewer: Ekonomi vs Sosial explanations, full "kelurahan" word, Top 3 Kecamatan & Top 10 Kelurahan highlights
    fireEvent.change(select, { target: { value: 'P3' } })
    await waitFor(() => {
      expect(screen.getByText(/Sebaran Kelompok per Kecamatan/i)).toBeInTheDocument()
      expect(screen.getByText(/Kelompok 1 \(Dominan Masalah Ekonomi\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Kelompok 2 \(Dominan Kondisi Sosial\)/i)).toBeInTheDocument()
      expect(screen.getByText(/kecenderungan tantangan dominan Ekonomi/i)).toBeInTheDocument()
      expect(screen.getByText(/kecenderungan tantangan dominan Sosial/i)).toBeInTheDocument()
      expect(screen.getByText('Total')).toBeInTheDocument()
    })
    expect(screen.queryByText(/\bkel\./i)).not.toBeInTheDocument()
    expect(screen.queryByText(/cluster/i)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Lihat Rincian Kelurahan/i }))
    await waitFor(() => {
      expect(screen.getAllByText('Kelompok 1').length).toBeGreaterThanOrEqual(2)
      expect(screen.getAllByText(/Prioritas #1/i).length).toBeGreaterThanOrEqual(1)
    })

    // P5 Viewer: Q3 title, score-free table with Tingkat Perhatian, Bidang Paling Menonjol, Pemicu Utama
    fireEvent.change(select, { target: { value: 'P5' } })
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: '3. Wilayah yang paling membutuhkan perhatian' })
      ).toBeInTheDocument()
      expect(screen.getByText(/Tabel Kondisi Bidang & Pemicu Utama per Kecamatan/i)).toBeInTheDocument()
      expect(screen.getByText('Tingkat Perhatian')).toBeInTheDocument()
      expect(screen.getByText('Bidang Paling Menonjol')).toBeInTheDocument()
      expect(screen.getByText('Pemicu Utama')).toBeInTheDocument()
      expect(screen.getByText('Warga Belum JKN')).toBeInTheDocument()
    })
    expect(screen.queryByText('Skor Rata-rata')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Lihat Rincian per Kelurahan/i }))
    await waitFor(() => {
      const kelTables = screen.getAllByRole('table')
      const detailRows = kelTables[1].querySelectorAll('tbody tr')
      expect(detailRows[0].textContent).toContain('Bumi Ayu')
      expect(detailRows[1].textContent).toContain('Gurun Panjang')
      expect(detailRows[2].textContent).toContain('Bukit Kapur')
    })

    // P11 Viewer: real jiwa totals & Perubahan (2025–2026) picking Bukit Kapur (|-800| > |+250|)
    fireEvent.change(select, { target: { value: 'P11' } })
    await waitFor(() => {
      expect(screen.getByText('Perubahan (2025–2026)')).toBeInTheDocument()
      expect(screen.getByText(/Kecamatan Bukit Kapur menunjukkan perubahan paling menonjol/i)).toBeInTheDocument()
      expect(screen.getByText('-800 jiwa')).toBeInTheDocument()
    })

    // P12 Viewer: Total Kota Dumai row uses full "orang" + dropdown <-> map legend sync
    fireEvent.change(select, { target: { value: 'P12' } })
    await waitFor(() => {
      expect(screen.getByText('Total Kota Dumai')).toBeInTheDocument()
      expect(screen.getByText('36.500 orang')).toBeInTheDocument()
    })

    const kecSelect = screen.getByLabelText('Filter Kecamatan')
    fireEvent.change(kecSelect, { target: { value: 'BUKIT KAPUR' } })
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Semua' })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /1\.\s*Kec\. Dumai Selatan/i }))
    await waitFor(() => {
      expect(kecSelect.value).toBe('DUMAI SELATAN')
    })
  })

  it('AnalysisPage for admin uses top horizontal filter bar, removes 4x4 sector matrix, keeps indicator correlation matrix & Top 3 table on P1, and keeps Ekonomi vs Sosial on P3 & scores on P5', async () => {
    useAuthStore.setState({ user: ADMIN_USER, isAuthenticated: true })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AnalysisPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.queryByText('Matriks Hubungan Antar Sektor')).not.toBeInTheDocument()
      expect(screen.queryByText(/Tabel Penjelasan per Sektor/i)).not.toBeInTheDocument()
      expect(screen.getByText('Matriks Korelasi Antar Indikator (Spearman)')).toBeInTheDocument()
      expect(screen.getByText(/Tabel Korelasi per Indikator terhadap Kemiskinan/i)).toBeInTheDocument()
      expect(screen.getByText('Spearman (ρ)')).toBeInTheDocument()
      expect(screen.getByText('Pearson (r)')).toBeInTheDocument()
      expect(screen.getByText('Penjelasan Hubungan')).toBeInTheDocument()
      expect(screen.getByText('Top #1')).toBeInTheDocument()
      expect(screen.getAllByText('-0,45').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText('+0,34').length).toBeGreaterThanOrEqual(1)
    })
    expect(document.querySelector('.lg\\:col-span-4')).toBeNull()
    expect(screen.queryByText(/korelasi sederhana/i)).not.toBeInTheDocument()

    const select = screen.getByLabelText(/Topik Pertanyaan/i)
    expect(select.closest('.grid')).toHaveClass('lg:grid-cols-4')

    // P3 Admin: unified Ekonomi vs Sosial without 'cluster', preserves Top 3/Top 10
    fireEvent.change(select, { target: { value: 'P3' } })
    await waitFor(() => {
      expect(screen.getByText(/Kelompok 1 \(Dominan Masalah Ekonomi\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Kelompok 2 \(Dominan Kondisi Sosial\)/i)).toBeInTheDocument()
      expect(screen.getAllByText('Top 1').length).toBeGreaterThanOrEqual(1)
    })
    expect(screen.queryByText(/cluster/i)).not.toBeInTheDocument()

    fireEvent.change(select, { target: { value: 'P5' } })
    await waitFor(() => {
      expect(screen.getByText(/Skor Kebutuhan per Sektor & Pemicu Utamanya per Kecamatan/i)).toBeInTheDocument()
      expect(screen.getAllByText('Skor Rata-rata').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText('Rentang Skor').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText('Pemicu Utama').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText('Warga Belum JKN').length).toBeGreaterThanOrEqual(1)
    })
  })

  it('computeWilayahMetrics prioritizes bansos & belum_bekerja when all executive indicators active, without inverting positive-only selection', () => {
    const sampleWilayah = [
      {
        id: 'wil-rawan',
        nama: 'WILAYAH RAWAN',
        total_bansos: 30000,
        belum_bekerja: 5000,
        jumlah_sekolah_sd_smp: 10,
        jumlah_fasilitas_kesehatan: 8,
      },
      {
        id: 'wil-fasilitas-lengkap',
        nama: 'WILAYAH FASILITAS LENGKAP',
        total_bansos: 5000,
        belum_bekerja: 800,
        jumlah_sekolah_sd_smp: 80,
        jumlah_fasilitas_kesehatan: 75,
      },
    ]

    const allActive = computeWilayahMetrics(
      sampleWilayah,
      ALL_EXECUTIVE_MAP_INDICATOR_KEYS,
      EXECUTIVE_MAP_INDICATORS
    )
    const rawanAll = allActive.find((w) => w.id === 'wil-rawan')
    const lengkapAll = allActive.find((w) => w.id === 'wil-fasilitas-lengkap')
    expect(rawanAll.computedRank).toBe(1)
    expect(lengkapAll.computedRank).toBe(2)

    const positiveOnly = computeWilayahMetrics(
      sampleWilayah,
      ['pendidikan', 'kesehatan'],
      EXECUTIVE_MAP_INDICATORS
    )
    const rawanPos = positiveOnly.find((w) => w.id === 'wil-rawan')
    const lengkapPos = positiveOnly.find((w) => w.id === 'wil-fasilitas-lengkap')
    expect(lengkapPos.computedRank).toBe(1)
    expect(rawanPos.computedRank).toBe(2)
  })

  it('InsightPage for viewer hides Kesimpulan Sintetis and numeric ML scores, uses total sector counts & per-sektor chart, spells kelurahan in full, and highlights Top 3 Kecamatan', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <InsightPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText(/Kelompok 1 \(Prioritas Utama\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Kelompok 2 \(Kondisi Lebih Stabil\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Wilayah dengan kecenderungan dominan masalah Ekonomi/i)).toBeInTheDocument()
      expect(screen.getByText(/Wilayah dengan kecenderungan dominan kondisi Sosial/i)).toBeInTheDocument()
      expect(screen.getByText(/Perbandingan Perhatian Sektor: Kelompok 1 dan Kelompok 2/i)).toBeInTheDocument()
      expect(screen.getByTestId('mock-bar')).toHaveAttribute(
        'data-labels',
        JSON.stringify(['Pendidikan', 'Kesehatan', 'Ekonomi', 'Sosial'])
      )
      expect(screen.getAllByText('Memerlukan perhatian').length).toBe(8)
      expect(screen.getAllByText('/ 1 kelurahan').length).toBe(8)
      expect(screen.getByRole('button', { name: /Cetak Ringkasan/i })).toHaveClass('bg-primary')
      expect(screen.getByRole('button', { name: /Cetak Ringkasan/i })).not.toHaveClass('bg-[#0F2744]')
      expect(screen.getByText('Tahun 2026')).toHaveClass('text-primary')
      expect(screen.getByText('Tampilan Pimpinan')).toHaveClass('text-blue-700')
      expect(screen.getAllByText(/1 kelurahan/i).length).toBeGreaterThanOrEqual(2)
      expect(screen.getAllByText('Perhatian Sangat Tinggi').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('Prioritas 1')).toBeInTheDocument()
    })
    expect(screen.queryByText(/Kesimpulan & Rekomendasi Utama/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/\bkel\./i)).not.toBeInTheDocument()
    expect(screen.queryByText('0,74')).not.toBeInTheDocument()
    expect(screen.queryByText('0,670')).not.toBeInTheDocument()
  })

  it('RecommendationsPage for viewer shows hover kelurahan tooltip, enlarged Bidang Paling Mendesak, hides numeric ML scores, and keeps Year filter only', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <RecommendationsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText(/Fokus Kategori: Pengentasan Kemiskinan/i)).toBeInTheDocument()
      expect(screen.getByText(/Kec\. Dumai Selatan — Kel\. Bumi Ayu/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Cetak Ringkasan/i })).toHaveClass('border-primary')
      expect(screen.getByRole('button', { name: /Cetak Ringkasan/i })).toHaveClass('text-primary')
      expect(screen.getAllByText('Bidang Paling Mendesak').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText('Prioritas Sangat Mendesak · Segera Ditangani').length).toBeGreaterThanOrEqual(1)
    })
    expect(screen.queryByText('Skor Kebutuhan')).not.toBeInTheDocument()
    expect(screen.queryByText(/\(skor /i)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Filter Tahun Rekomendasi')).toBeInTheDocument()
    expect(screen.queryByLabelText('Pencarian Rekomendasi')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Semua Status/i })).not.toBeInTheDocument()

    // Hover/focus on Kecamatan Masuk 10 Besar chip shows exact Top 10 kelurahan popover
    const kecChip = screen.getByRole('button', { name: /Kec\. Dumai Selatan/i })
    fireEvent.mouseEnter(kecChip.parentElement)
    await waitFor(() => {
      const tooltip = screen.getByRole('tooltip')
      expect(tooltip).toHaveTextContent('Kel. Bumi Ayu')
      expect(tooltip).toHaveTextContent('Prioritas 1')
    })
  })

  it('InsightPage for admin shows Need Score per Sektor columns, Top 3 Kecamatan & Top 10 Kelurahan highlights, and preserves category filter & export', async () => {
    useAuthStore.setState({ user: ADMIN_USER, isAuthenticated: true })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <InsightPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText(/Kelompok 1 \(Prioritas Utama\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Kelompok 2 \(Kondisi Lebih Stabil\)/i)).toBeInTheDocument()
      expect(screen.getByText('Bumi Ayu')).toBeInTheDocument()
      expect(screen.getAllByText('Rata-rata').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('Top 1')).toBeInTheDocument()
      expect(screen.getByText('Top 10')).toBeInTheDocument()
      expect(screen.getByText('0,92')).toBeInTheDocument()
    })
    expect(screen.queryByText(/Kesimpulan & Rekomendasi Utama/i)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Filter Kategori Sektor')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ekspor Insight/i })).toBeInTheDocument()
  })

  it('RecommendationsPage for admin shows Top 10 Kemiskinan focus + numeric scores + Year filter + Perbarui dari Analisis without legacy clutter', async () => {
    useAuthStore.setState({ user: ADMIN_USER, isAuthenticated: true })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <RecommendationsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText(/Fokus Kategori: Pengentasan Kemiskinan/i)).toBeInTheDocument()
      expect(screen.getByText(/Kec\. Dumai Selatan — Kel\. Bumi Ayu/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Cetak Ringkasan/i })).toHaveClass('border-primary')
      expect(screen.getAllByText('Skor Kebutuhan').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText('Bidang Paling Mendesak').length).toBeGreaterThanOrEqual(1)
    })
    expect(screen.getByRole('button', { name: /Perbarui dari Analisis/i })).toBeInTheDocument()
    expect(screen.getByLabelText('Filter Tahun Rekomendasi')).toBeInTheDocument()
    expect(screen.queryByText(/Daftar Kelola Rekomendasi Kebijakan/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Pencarian Rekomendasi/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Semua Status/i })).not.toBeInTheDocument()
  })
})
