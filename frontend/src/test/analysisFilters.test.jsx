import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AnalysisPage } from '@/features/analysis/AnalysisPage'
import { analysisApi } from '@/api/analysis'
import { geoApi } from '@/api/geo'
import { dashboardApi } from '@/api/dashboard'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { MOCK_USERS } from '@/mocks/mockData'

vi.mock('react-chartjs-2', async () => {
  const ReactMod = await import('react')
  const makeMock = (kind) =>
    ReactMod.forwardRef(function MockChart(props, ref) {
      return (
        <div
          ref={ref}
          data-testid={`mock-chart-${kind}`}
          data-labels={JSON.stringify(props?.data?.labels || [])}
        >
          Mock {kind}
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

const buildMockOverview = (tahun = 2026, skenario = 'BOBOT_SETARA') => ({
  success: true,
  tahun,
  tahun_tersedia: [2026, 2025, 2024, 2023],
  skenario_bobot: skenario,
  skenario_tersedia: [
    'BOBOT_SETARA',
    'FOKUS_PENDIDIKAN',
    'FOKUS_KESEHATAN',
    'FOKUS_EKONOMI',
    'FOKUS_SOSIAL',
  ],
  kelurahan_detail: [
    {
      kode_wilayah: '1472071005',
      nama_wilayah: 'BUMI AYU',
      kecamatan: 'DUMAI SELATAN',
      tahun,
      kode_cluster: 'C01',
      cluster: 'C1',
      peringkat_topsis: skenario === 'FOKUS_EKONOMI' ? 2 : 1,
      nilai_preferensi: 0.6708,
      sektor_dominan: 'Kesehatan',
      skor_kebutuhan_pendidikan: 0.6914,
      skor_kebutuhan_kesehatan: 1.1996,
      skor_kebutuhan_ekonomi: 0.7364,
      skor_kebutuhan_sosial: 1.0465,
      skor_kebutuhan_multisektor: 0.9185,
      ekonomi__pendapatan_indikator_rp: 1650000,
      pendidikan__rasio_anak_tidak_sekolah_pct: 5.2,
      kesehatan__cakupan_balita_terlayani_pct: 71.0,
      kesehatan__cakupan_jkn_aktif_pct: 84.0,
      sosial__total_terlantar_per_1000_penduduk: 6.4,
      sosial__disabilitas_tercatat_per_1000_penduduk: 2.1,
    },
    {
      kode_wilayah: '1472031007',
      nama_wilayah: 'BUKIT KAPUR',
      kecamatan: 'BUKIT KAPUR',
      tahun,
      kode_cluster: 'C02',
      cluster: 'C2',
      peringkat_topsis: skenario === 'FOKUS_EKONOMI' ? 1 : 4,
      nilai_preferensi: 0.5861,
      sektor_dominan: 'Ekonomi',
      skor_kebutuhan_pendidikan: 0.4,
      skor_kebutuhan_kesehatan: 0.2,
      skor_kebutuhan_ekonomi: 1.1,
      skor_kebutuhan_sosial: 0.3,
      skor_kebutuhan_multisektor: 0.5,
      ekonomi__pendapatan_indikator_rp: 1450000,
      pendidikan__rasio_anak_tidak_sekolah_pct: 3.1,
      kesehatan__cakupan_balita_terlayani_pct: 88.0,
      kesehatan__cakupan_jkn_aktif_pct: 91.0,
      sosial__total_terlantar_per_1000_penduduk: 3.1,
      sosial__disabilitas_tercatat_per_1000_penduduk: 1.4,
    },
    {
      kode_wilayah: '1472011003',
      nama_wilayah: 'PANGKALAN SESAI',
      kecamatan: 'DUMAI BARAT',
      tahun,
      kode_cluster: 'C01',
      cluster: 'C1',
      peringkat_topsis: 10,
      nilai_preferensi: 0.3333,
      sektor_dominan: 'Sosial',
      skor_kebutuhan_pendidikan: 0.5,
      skor_kebutuhan_kesehatan: 0.5,
      skor_kebutuhan_ekonomi: 0.6,
      skor_kebutuhan_sosial: 0.9,
      skor_kebutuhan_multisektor: 0.625,
      ekonomi__pendapatan_indikator_rp: 1950000,
      pendidikan__rasio_anak_tidak_sekolah_pct: 4.0,
      kesehatan__cakupan_balita_terlayani_pct: 80.0,
      kesehatan__cakupan_jkn_aktif_pct: 86.5,
      sosial__total_terlantar_per_1000_penduduk: 4.5,
      sosial__disabilitas_tercatat_per_1000_penduduk: 1.8,
    },
  ],
  dua_belas_pertanyaan: [
    {
      id: 'P1',
      nomor: 1,
      judul: 'Kaitan Multisektor',
      insight_dinas: 'Sektor ekonomi paling berkaitan.',
      tabel_indikator: [
        {
          fitur: 'ekonomi__pendapatan_indikator_rp',
          indikator: 'Pendapatan per Kapita',
          sektor: 'Ekonomi',
          pearson_r: -0.31,
          spearman_rho: -0.34,
        },
        {
          fitur: 'sosial__total_terlantar_per_1000_penduduk',
          indikator: 'Warga Terlantar per 1.000 Penduduk',
          sektor: 'Sosial',
          pearson_r: 0.19,
          spearman_rho: 0.22,
        },
        {
          fitur: 'pendidikan__rasio_anak_tidak_sekolah_pct',
          indikator: 'Rasio Anak Tidak Sekolah',
          sektor: 'Pendidikan',
          pearson_r: 0.14,
          spearman_rho: 0.16,
        },
        {
          fitur: 'kesehatan__cakupan_balita_terlayani_pct',
          indikator: 'Cakupan Balita Terlayani',
          sektor: 'Kesehatan',
          pearson_r: -0.04,
          spearman_rho: -0.03,
        },
      ],
      secondary_chart: {
        sector_rows: [
          { sektor: 'Ekonomi', spearman_rho: 0.2251 },
          { sektor: 'Sosial', spearman_rho: 0.1235 },
          { sektor: 'Kesehatan', spearman_rho: -0.0355 },
          { sektor_dominan: 'Pendidikan', sektor: 'Pendidikan', spearman_rho: -0.0221 },
        ],
        matriks_indikator: {
          indicators: [
            { fitur: 'ekonomi__pendapatan_indikator_rp', indikator: 'Pendapatan per Kapita', sektor: 'Ekonomi' },
            { fitur: 'sosial__total_terlantar_per_1000_penduduk', indikator: 'Warga Terlantar', sektor: 'Sosial' },
            { fitur: 'rasio_kemiskinan_aktual_pct', indikator: 'Rasio Kemiskinan Simulasi', sektor: 'Target' },
          ],
          spearman: [
            [1, -0.45, -0.34],
            [-0.45, 1, 0.22],
            [-0.34, 0.22, 1],
          ],
        },
      },
    },
    { id: 'P3', nomor: 3, judul: 'Pengelompokan Wilayah' },
    { id: 'P4', nomor: 4, judul: 'Profil Kelompok', insight_dinas: 'Kelompok 1 dominan masalah ekonomi.' },
    {
      id: 'P5',
      nomor: 5,
      judul: 'Kebutuhan Sektor',
      tabel: [
        {
          kode_wilayah: '1472071005',
          nama_wilayah: 'BUMI AYU',
          kecamatan: 'DUMAI SELATAN',
          pemicu_utama: 'Cakupan Balita Terlayani Rendah',
          pemicu_sektor: 'Kesehatan',
          pemicu_skor: 1.2,
        },
        {
          kode_wilayah: '1472031007',
          nama_wilayah: 'BUKIT KAPUR',
          kecamatan: 'BUKIT KAPUR',
          pemicu_utama: 'Pendapatan per Kapita Rendah',
          pemicu_sektor: 'Ekonomi',
          pemicu_skor: 1.1,
        },
        {
          kode_wilayah: '1472011003',
          nama_wilayah: 'PANGKALAN SESAI',
          kecamatan: 'DUMAI BARAT',
          pemicu_utama: 'Warga Terlantar Tinggi',
          pemicu_sektor: 'Sosial',
          pemicu_skor: 0.9,
        },
      ],
      secondary_chart: {
        pemicu_per_kecamatan: [
          { kecamatan: 'DUMAI SELATAN', pemicu_utama: 'Cakupan Balita Terlayani Rendah', pemicu_sektor: 'Kesehatan' },
          { kecamatan: 'DUMAI BARAT', pemicu_utama: 'Warga Terlantar Tinggi', pemicu_sektor: 'Sosial' },
          { kecamatan: 'BUKIT KAPUR', pemicu_utama: 'Pendapatan per Kapita Rendah', pemicu_sektor: 'Ekonomi' },
        ],
      },
    },
    {
      id: 'P11',
      nomor: 11,
      judul: 'Perkembangan Tahunan',
      secondary_chart: {
        temporal_matrix: {
          '2025': {
            '1472071005': {
              kode_wilayah: '1472071005',
              nama_wilayah: 'BUMI AYU',
              kecamatan: 'DUMAI SELATAN',
              total_masalah: 4200,
              sector_totals: { pendidikan: 210, kesehatan: 1450, ekonomi: 890, sosial: 1650 },
            },
            '1472031007': {
              kode_wilayah: '1472031007',
              nama_wilayah: 'BUKIT KAPUR',
              kecamatan: 'BUKIT KAPUR',
              total_masalah: 2100,
              sector_totals: { pendidikan: 120, kesehatan: 700, ekonomi: 480, sosial: 800 },
            },
            '1472011003': {
              kode_wilayah: '1472011003',
              nama_wilayah: 'PANGKALAN SESAI',
              kecamatan: 'DUMAI BARAT',
              total_masalah: 3000,
              sector_totals: { pendidikan: 180, kesehatan: 1000, ekonomi: 620, sosial: 1200 },
            },
          },
          '2026': {
            '1472071005': {
              kode_wilayah: '1472071005',
              nama_wilayah: 'BUMI AYU',
              kecamatan: 'DUMAI SELATAN',
              total_masalah: 4550,
              sector_totals: { pendidikan: 225, kesehatan: 1580, ekonomi: 945, sosial: 1800 },
            },
            '1472031007': {
              kode_wilayah: '1472031007',
              nama_wilayah: 'BUKIT KAPUR',
              kecamatan: 'BUKIT KAPUR',
              total_masalah: 1950,
              sector_totals: { pendidikan: 110, kesehatan: 650, ekonomi: 440, sosial: 750 },
            },
            '1472011003': {
              kode_wilayah: '1472011003',
              nama_wilayah: 'PANGKALAN SESAI',
              kecamatan: 'DUMAI BARAT',
              total_masalah: 3250,
              sector_totals: { pendidikan: 190, kesehatan: 1120, ekonomi: 690, sosial: 1250 },
            },
          },
        },
        kecamatan_temporal_totals: {
          '2025': {
            'DUMAI SELATAN': { kecamatan: 'DUMAI SELATAN', total_masalah: 4200, sector_totals: { pendidikan: 210, kesehatan: 1450, ekonomi: 890, sosial: 1650 } },
            'BUKIT KAPUR': { kecamatan: 'BUKIT KAPUR', total_masalah: 2100, sector_totals: { pendidikan: 120, kesehatan: 700, ekonomi: 480, sosial: 800 } },
            'DUMAI BARAT': { kecamatan: 'DUMAI BARAT', total_masalah: 3000, sector_totals: { pendidikan: 180, kesehatan: 1000, ekonomi: 620, sosial: 1200 } },
          },
          '2026': {
            'DUMAI SELATAN': { kecamatan: 'DUMAI SELATAN', total_masalah: 4550, sector_totals: { pendidikan: 225, kesehatan: 1580, ekonomi: 945, sosial: 1800 } },
            'BUKIT KAPUR': { kecamatan: 'BUKIT KAPUR', total_masalah: 1950, sector_totals: { pendidikan: 110, kesehatan: 650, ekonomi: 440, sosial: 750 } },
            'DUMAI BARAT': { kecamatan: 'DUMAI BARAT', total_masalah: 3250, sector_totals: { pendidikan: 190, kesehatan: 1120, ekonomi: 690, sosial: 1250 } },
          },
        },
      },
    },
    { id: 'P12', nomor: 12, judul: 'Sebaran Geografis' },
  ],
})

describe('AnalysisPage Admin, Operator & Viewer (Revisi P1–P5)', () => {
  let queryClient

  beforeEach(() => {
    vi.restoreAllMocks()
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    useAuthStore.setState({ user: MOCK_USERS[0], isAuthenticated: true })
    useUIStore.setState({ globalYear: '2026', availableYears: ['2026', '2025', '2024', '2023'] })
    vi.spyOn(analysisApi, 'getOverview').mockImplementation(
      async ({ tahun = '2026', skenario_bobot = 'BOBOT_SETARA' } = {}) =>
        buildMockOverview(Number(tahun), skenario_bobot)
    )
    vi.spyOn(geoApi, 'getKecamatanGeoJson').mockResolvedValue({ type: 'FeatureCollection', features: [] })
    vi.spyOn(dashboardApi, 'getMapData').mockResolvedValue({
      tahun: 2026,
      wilayah: [
        { id: 'bukit-kapur', nama: 'BUKIT KAPUR', total_bansos: 8200, belum_bekerja: 900, jumlah_sekolah_sd_smp: 18, jumlah_fasilitas_kesehatan: 12 },
        { id: 'dumai-selatan', nama: 'DUMAI SELATAN', total_bansos: 24500, belum_bekerja: 3200, jumlah_sekolah_sd_smp: 32, jumlah_fasilitas_kesehatan: 55 },
        { id: 'dumai-barat', nama: 'DUMAI BARAT', total_bansos: 15100, belum_bekerja: 1800, jumlah_sekolah_sd_smp: 24, jumlah_fasilitas_kesehatan: 30 },
      ],
    })
  })

  it('Admin & Operator: renders Indicator-to-Indicator Correlation Matrix, Top 3 highlights, sector P5 table with Pemicu Utama & Rentang Skor, real P11 jiwa totals sorted desc, and sorted P12 table', async () => {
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
      expect(screen.getByText('Penjelasan Hubungan')).toBeInTheDocument()
      expect(screen.queryByText(/Bahasa Sederhana/i)).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Unduh Tabel \(CSV\)/i })).toBeInTheDocument()
    })
    expect(document.querySelector('.lg\\:col-span-4')).toBeNull()

    // Question dropdown has 5 revised questions including updated Q3 label
    const questionSelect = screen.getByLabelText(/Topik Pertanyaan \(1–5\)/i)
    expect(questionSelect.options.length).toBe(5)
    expect(Array.from(questionSelect.options).map((o) => o.value)).toEqual(['P1', 'P3', 'P5', 'P11', 'P12'])
    expect(questionSelect.options[2].textContent).toBe('3. Wilayah yang paling membutuhkan perhatian')

    const yearSelect = screen.getByLabelText('Tahun')
    const initialCalls = analysisApi.getOverview.mock.calls.length

    // Question 2 (P3): Kelompok 1 Ekonomi vs Kelompok 2 Sosial + full 'kelurahan' + Top 3/Top 10 highlights
    fireEvent.change(questionSelect, { target: { value: 'P3' } })
    await waitFor(() => {
      expect(screen.getByText(/Kelompok 1 \(Dominan Masalah Ekonomi\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Kelompok 2 \(Dominan Kondisi Sosial\)/i)).toBeInTheDocument()
      expect(screen.getAllByText(/1 kelurahan/i).length).toBeGreaterThanOrEqual(2)
      expect(screen.getAllByText(/Top 1/i).length).toBeGreaterThanOrEqual(1)
    })
    expect(analysisApi.getOverview.mock.calls.length).toBe(initialCalls)

    // Question 3 (P5): Need score per sektor + Skor Rata-rata + Rentang Skor + Pemicu Utama (no extra raw variable cols)
    fireEvent.change(questionSelect, { target: { value: 'P5' } })
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: '3. Wilayah yang paling membutuhkan perhatian' })
      ).toBeInTheDocument()
      expect(screen.getAllByText('Rentang Skor').length).toBeGreaterThanOrEqual(2)
      expect(screen.getAllByText('Pemicu Utama').length).toBeGreaterThanOrEqual(2)
      expect(screen.queryByText('Pendapatan/Bln')).not.toBeInTheDocument()
      expect(screen.getAllByText('Cakupan Balita Terlayani Rendah').length).toBeGreaterThanOrEqual(1)
    })

    // Question 4 (P11): Real totals in jiwa, sorted descending by latest year (Dumai Selatan 4.550 > Dumai Barat 3.250 > Bukit Kapur 1.950)
    fireEvent.change(questionSelect, { target: { value: 'P11' } })
    await waitFor(() => {
      const rows = screen.getAllByRole('table')[0].querySelectorAll('tbody tr')
      expect(rows[0].textContent).toContain('Kec. Dumai Selatan')
      expect(rows[0].textContent).toContain('4.550 jiwa')
      expect(rows[1].textContent).toContain('Kec. Dumai Barat')
      expect(rows[2].textContent).toContain('Kec. Bukit Kapur')
    })

    // Filtering Kecamatan & Kelurahan filters P11 trend immediately
    const kecSelect = screen.getByLabelText('Filter Kecamatan')
    const kelSelect = screen.getByLabelText('Filter Kelurahan')
    fireEvent.change(kecSelect, { target: { value: 'DUMAI SELATAN' } })
    expect(kelSelect.options[0].textContent).toContain('(1)')
    fireEvent.change(kelSelect, { target: { value: '1472071005' } })
    await waitFor(() => {
      expect(screen.getAllByText('Kel. Bumi Ayu').length).toBeGreaterThanOrEqual(1)
    })

    // Question 5 (P12): hides Filter Kelurahan, sorts table descending from highest, shows 'orang'
    fireEvent.change(kecSelect, { target: { value: 'SEMUA' } })
    fireEvent.change(questionSelect, { target: { value: 'P12' } })
    await waitFor(() => {
      expect(screen.queryByLabelText('Filter Kelurahan')).not.toBeInTheDocument()
      const rows = screen.getAllByRole('table')[0].querySelectorAll('tbody tr')
      expect(rows[0].textContent).toContain('Kec. Dumai Selatan')
      expect(rows[0].textContent).toContain('24.500 orang')
      expect(rows[1].textContent).toContain('Kec. Dumai Barat')
      expect(rows[2].textContent).toContain('Kec. Bukit Kapur')
    })

    // Changing Tahun triggers API & syncs globalYear
    fireEvent.change(yearSelect, { target: { value: '2025' } })
    await waitFor(() => {
      expect(analysisApi.getOverview).toHaveBeenLastCalledWith(
        expect.objectContaining({ tahun: '2025', skenario_bobot: 'BOBOT_SETARA' })
      )
      expect(useUIStore.getState().globalYear).toBe('2025')
    })
  })

  it('Viewer: hides numeric correlation & ML scores on P1/P3/P5, uses plain labels, spells kelurahan & orang in full, and sorts P11/P12 with Top 3 highlighted', async () => {
    const viewerUser = MOCK_USERS.find((u) => u.role === 'viewer') || { id: 3, name: 'Pimpinan', role: 'viewer' }
    useAuthStore.setState({ user: viewerUser, isAuthenticated: true })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AnalysisPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    // P1 Viewer: removes 4x4 sector matrix, shows indicator correlation matrix & table with -1..+1 without Spearman/Pearson/Sederhana
    await waitFor(() => {
      expect(screen.getByText('Analisis Data Daerah')).toBeInTheDocument()
      expect(screen.queryByText('Matriks Hubungan Antar Sektor')).not.toBeInTheDocument()
      expect(screen.queryByText(/Tabel Penjelasan per Sektor/i)).not.toBeInTheDocument()
      expect(screen.getByText('Matriks Korelasi Antar Indikator')).toBeInTheDocument()
      expect(screen.queryByText('Matriks Korelasi Antar Indikator (Spearman)')).not.toBeInTheDocument()
      expect(screen.queryByText(/Spearman/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/Pearson/i)).not.toBeInTheDocument()
      expect(screen.queryByText(/Sederhana/i)).not.toBeInTheDocument()
      expect(screen.getByText('Angka Hubungan (-1 s.d. +1)')).toBeInTheDocument()
      expect(screen.getByText('Tingkat Kaitan')).toBeInTheDocument()
      expect(screen.getByText('Penjelasan Hubungan')).toBeInTheDocument()
      expect(screen.getByText('Prioritas #1')).toBeInTheDocument()
      expect(screen.getAllByText('-0,34').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText('+0,22').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText('1,00').length).toBeGreaterThanOrEqual(1)
      expect(screen.getAllByText(/Kaitan Sedang|Kaitan Ringan|Hampir Tidak Berkaitan/i).length).toBeGreaterThanOrEqual(1)
    })

    const questionSelect = screen.getByLabelText(/Topik Pertanyaan \(1–5\)/i)

    // P3 Viewer: full 'kelurahan' (never 'kel.'), Kelompok 1 Ekonomi & Kelompok 2 Sosial
    fireEvent.change(questionSelect, { target: { value: 'P3' } })
    await waitFor(() => {
      expect(screen.getByText(/Kelompok 1 \(Dominan Masalah Ekonomi\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Kelompok 2 \(Dominan Kondisi Sosial\)/i)).toBeInTheDocument()
      expect(screen.queryByText(/\bkel\./i)).not.toBeInTheDocument()
    })

    // P5 Viewer: plain priority labels & Bidang Paling Menonjol + Pemicu Utama, no decimal scores
    fireEvent.change(questionSelect, { target: { value: 'P5' } })
    await waitFor(() => {
      expect(screen.getByText('Tingkat Perhatian')).toBeInTheDocument()
      expect(screen.getByText('Bidang Paling Menonjol')).toBeInTheDocument()
      expect(screen.getByText('Pemicu Utama')).toBeInTheDocument()
      expect(screen.getAllByText(/Sangat Tinggi|Tinggi|Sedang/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.queryByText('0,92')).not.toBeInTheDocument()
    })

    // P11 Viewer: real totals in jiwa sorted desc
    fireEvent.change(questionSelect, { target: { value: 'P11' } })
    await waitFor(() => {
      const rows = screen.getAllByRole('table')[0].querySelectorAll('tbody tr')
      expect(rows[0].textContent).toContain('Kec. Dumai Selatan')
      expect(rows[0].textContent).toContain('4.550 jiwa')
    })

    // P12 Viewer: 'orang' instead of 'org', sorted descending
    fireEvent.change(questionSelect, { target: { value: 'P12' } })
    await waitFor(() => {
      expect(screen.getByText('Total Kota Dumai')).toBeInTheDocument()
      expect(screen.getAllByText(/24\.500 orang/i).length).toBeGreaterThanOrEqual(1)
      expect(screen.queryByText(/\borg\b/i)).not.toBeInTheDocument()
    })
  })
})
