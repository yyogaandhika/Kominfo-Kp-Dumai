import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AnalysisPage } from '@/features/analysis/AnalysisPage'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { MOCK_USERS } from '@/mocks/mockData'
import { analysisApi } from '@/api/analysis'
import { dashboardApi, geoApi } from '@/api'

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
          Mock {kind} Chart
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

const MOCK_ANALYSIS_OVERVIEW = {
  success: true,
  tahun: 2026,
  tahun_tersedia: [2026, 2025, 2024, 2023],
  skenario_bobot: 'BOBOT_SETARA',
  kelurahan_detail: [
    {
      kode_wilayah: '1472071005',
      nama_wilayah: 'BUMI AYU',
      kecamatan: 'DUMAI SELATAN',
      tahun: 2026,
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
    },
    {
      kode_wilayah: '1472031007',
      nama_wilayah: 'BUKIT KAPUR',
      kecamatan: 'BUKIT KAPUR',
      tahun: 2026,
      kode_cluster: 'C02',
      cluster: 'C2',
      peringkat_topsis: 4,
      nilai_preferensi: 0.45,
      sektor_dominan: 'Ekonomi',
      skor_kebutuhan_pendidikan: 0.4,
      skor_kebutuhan_kesehatan: 0.3,
      skor_kebutuhan_ekonomi: 0.85,
      skor_kebutuhan_sosial: 0.4,
      skor_kebutuhan_multisektor: 0.49,
    },
  ],
  dua_belas_pertanyaan: [
    {
      id: 'P1',
      nomor: 1,
      judul: 'Kaitan Multisektor',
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
          indikator: 'Warga Terlantar',
          sektor: 'Sosial',
          pearson_r: 0.19,
          spearman_rho: 0.22,
        },
      ],
      secondary_chart: {
        sector_rows: [
          { sektor: 'Ekonomi', spearman_rho: 0.23 },
          { sektor: 'Sosial', spearman_rho: 0.12 },
        ],
        matriks_indikator: {
          indicators: [
            { fitur: 'ekonomi__pendapatan_indikator_rp', indikator: 'Pendapatan per Kapita', sektor: 'Ekonomi' },
            { fitur: 'rasio_kemiskinan_aktual_pct', indikator: 'Rasio Kemiskinan Simulasi', sektor: 'Target' },
          ],
          spearman: [
            [1, -0.34],
            [-0.34, 1],
          ],
        },
      },
    },
    { id: 'P3', nomor: 2, judul: 'Pengelompokan Wilayah' },
    {
      id: 'P5',
      nomor: 3,
      judul: 'Kebutuhan Sektor',
      tabel: [
        {
          kode_wilayah: '1472071005',
          nama_wilayah: 'BUMI AYU',
          kecamatan: 'DUMAI SELATAN',
          pemicu_utama: 'Warga Belum JKN',
          pemicu_sektor: 'Kesehatan',
          pemicu_skor: 1.2,
        },
      ],
      secondary_chart: {
        pemicu_per_kecamatan: [
          { kecamatan: 'DUMAI SELATAN', pemicu_utama: 'Warga Belum JKN', pemicu_sektor: 'Kesehatan' },
          { kecamatan: 'BUKIT KAPUR', pemicu_utama: 'Pendapatan Rendah', pemicu_sektor: 'Ekonomi' },
        ],
      },
    },
    {
      id: 'P11',
      nomor: 4,
      judul: 'Perkembangan Tahunan',
      secondary_chart: {
        kecamatan_temporal_totals: {
          '2025': { DUMAI_SELATAN: { kecamatan: 'DUMAI SELATAN', total_masalah: 4200 } },
          '2026': { DUMAI_SELATAN: { kecamatan: 'DUMAI SELATAN', total_masalah: 4550 } },
        },
      },
    },
    {
      id: 'P2',
      nomor: 2,
      judul: 'Estimasi Kemiskinan',
      status_estimasi_2026: 'Evaluasi historis 2025 (estimasi 2026 ditahan).',
      secondary_chart: {
        all_models_eval: [
          { metode: 'Mean Change Baseline', skenario: 'B', rmse: 0.4125, mae: 0.3102, r2: 0.8412 },
          { metode: 'Ridge Regression', skenario: 'B', rmse: 0.521, mae: 0.402, r2: 0.785 },
          { metode: 'Linear Regression', skenario: 'B', rmse: 0.618, mae: 0.489, r2: 0.721 },
          { metode: 'Baseline Tanpa Riwayat', skenario: 'A', rmse: 3.65, mae: 2.81, r2: 0.12 },
        ],
      },
    },
    { id: 'P12', nomor: 5, judul: 'Sebaran Geografis' },
  ],
}

describe('AnalysisPage (Sesi 2–4 & 6 QA)', () => {
  let queryClient

  beforeEach(() => {
    vi.restoreAllMocks()
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    useAuthStore.setState({
      user: MOCK_USERS[0],
      isAuthenticated: true,
    })
    useUIStore.setState({
      globalYear: '2026',
      availableYears: ['2026', '2025', '2024', '2023'],
    })
    vi.spyOn(analysisApi, 'getOverview').mockResolvedValue(MOCK_ANALYSIS_OVERVIEW)
    vi.spyOn(dashboardApi, 'getMapData').mockResolvedValue({ tahun: 2026, wilayah: [] })
    vi.spyOn(geoApi, 'getKecamatanGeoJson').mockResolvedValue({ type: 'FeatureCollection', features: [] })
  })

  it('renders header, Admin role badge, top filter card, and indicator correlation matrix on P1', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AnalysisPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(screen.getByText('Analisis Data')).toBeInTheDocument()
    expect(screen.getByText('Admin')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('Filter & Pertanyaan Analisis')).toBeInTheDocument()
      expect(screen.getByText('Matriks Korelasi Antar Indikator (Spearman)')).toBeInTheDocument()
      expect(screen.getAllByText('Pendapatan per Kapita').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByRole('button', { name: /Unduh Tabel \(CSV\)/i })).toBeEnabled()
    })
    expect(screen.queryByText('Matriks Hubungan Antar Sektor')).not.toBeInTheDocument()
  })

  it('switches across P2 (Ekonomi vs Sosial) and P3 (Sembunyikan Kelurahan + Per Sektor/Indikator)', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AnalysisPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    const select = await screen.findByLabelText(/Topik Pertanyaan/i)
    fireEvent.change(select, { target: { value: 'P3' } })
    await waitFor(() => {
      expect(screen.getByText(/Kelompok 1 \(Dominan Masalah Ekonomi\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Kelompok 2 \(Dominan Kondisi Sosial\)/i)).toBeInTheDocument()
    })

    fireEvent.change(select, { target: { value: 'P5' } })
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '3. Wilayah yang paling membutuhkan perhatian' })).toBeInTheDocument()
      expect(screen.getAllByText('(Per Sektor)').length).toBeGreaterThanOrEqual(4)
      expect(screen.getAllByText('(Per Indikator)').length).toBeGreaterThanOrEqual(1)
    })

    expect(screen.getByRole('button', { name: /Sembunyikan Kelurahan/i })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Sembunyikan Kelurahan/i }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Lihat Skor per Kelurahan/i })).toBeInTheDocument()
    })
  })

  it('reloads current year analysis when clicking Segarkan', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AnalysisPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Segarkan/i })).toBeEnabled()
    })

    fireEvent.click(screen.getByRole('button', { name: /Segarkan/i }))
    await waitFor(() => {
      expect(analysisApi.getOverview).toHaveBeenCalledWith(
        expect.objectContaining({ tahun: '2026', refresh: 1 })
      )
    })
    expect(screen.queryByText(/Evaluasi Akurasi Model/i)).not.toBeInTheDocument()
  })
})
