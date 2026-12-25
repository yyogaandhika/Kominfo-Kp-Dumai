import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { MOCK_USERS } from '@/mocks/mockData'
import { dashboardApi, geoApi } from '@/api'
import {
  EXECUTIVE_MAP_INDICATORS,
  MAP_CATEGORY_COLORS,
  groupIndicatorsBySector,
} from '@/components/map/mapIndicators'

// Mock react-chartjs-2 to avoid canvas issues in JSDOM
vi.mock('react-chartjs-2', () => ({
  Line: () => <div data-testid="mock-line-chart">Line Chart Mock</div>,
  Bar: () => <div data-testid="mock-bar-chart">Bar Chart Mock</div>,
}))

// Mock react-leaflet to avoid leaflet container issues in JSDOM
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="mock-map">{children}</div>,
  TileLayer: () => <div data-testid="mock-tile" />,
  GeoJSON: () => <div data-testid="mock-geojson" />,
  useMap: () => ({
    fitBounds: vi.fn(),
  }),
}))

describe('Executive Dashboard Page', () => {
  let queryClient

  beforeEach(() => {
    vi.restoreAllMocks()
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    })
    useAuthStore.setState({
      user: MOCK_USERS[0],
      isAuthenticated: true,
    })
    useUIStore.setState({
      globalYear: '2026',
      availableYears: ['2026', '2025', '2024', '2023'],
    })

    vi.spyOn(dashboardApi, 'getSummary').mockResolvedValue({
      tahun: 2026,
      jumlah_kecamatan: 7,
      total_penduduk: 340000,
      kpi: [
        { id: 'bansos', icon: 'users', color: 'rose', title: 'Penerima Bansos', value: '128.762', change: '37,9%', changeType: 'neutral', changeLabel: 'PBI-JK, PKH & Sembako' },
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
        pendidikan: { jumlah_sekolah: 169, peserta_didik: 62400, ruang_rusak: 45, anak_tidak_sekolah: 420 },
        kesehatan: { fasilitas_kesehatan: 340, bayi_imunisasi: 5120, jkn_aktif: 280000, balita_terlayani: 18400 },
        ekonomi: { bekerja: 159000, belum_bekerja: 15000, pendapatan_rata_rp: 1850000 },
        sosial: { total_bansos: 128762, pbi_jk: 90000, pkh: 20000, sembako: 18762, kemiskinan_jiwa: 24500 },
      },
    })
    vi.spyOn(dashboardApi, 'getTrend').mockResolvedValue({
      years: ['2023', '2024', '2025', '2026'],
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
      title: 'Sorotan Utama 2026',
      text: 'Kecamatan Dumai Selatan menjadi prioritas penanganan.',
    })
    vi.spyOn(dashboardApi, 'getRecommendations').mockResolvedValue([
      { number: 1, title: 'Perluas pelatihan kerja', description: 'Fokus peningkatan ekonomi di wilayah prioritas.' },
    ])
    vi.spyOn(dashboardApi, 'getMapData').mockResolvedValue({
      tahun: 2026,
      wilayah: [
        { id: 'dumai-selatan', nama: 'DUMAI SELATAN', total_bansos: 24500, belum_bekerja: 3200, jumlah_sekolah_sd_smp: 32, jumlah_fasilitas_kesehatan: 55 },
      ],
    })
    vi.spyOn(geoApi, 'getKecamatanGeoJson').mockResolvedValue({ type: 'FeatureCollection', features: [] })
  })

  it('renders welcome banner and quotes properly', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(screen.getByText(/Selamat Datang/i)).toBeInTheDocument()
    expect(screen.getByText(/Data akurat, kebijakan tepat/i)).toBeInTheDocument()
  })

  it('renders section headers, 4 sector KPI cards in compact 4-col horizontal grid, 4-sector summary, and map component for Admin', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(screen.getByText('Tren Kemiskinan per Kecamatan Kota Dumai')).toBeInTheDocument()
    expect(screen.getByText('Korelasi Indikator')).toBeInTheDocument()
    expect(screen.getByText(/Rangkuman Data yang Sudah Masuk \(2026\)/i)).toBeInTheDocument()
    expect(screen.getByText('Rekomendasi Utama')).toBeInTheDocument()
    expect(screen.getByText('Peta Sebaran Data Utama per Kecamatan')).toBeInTheDocument()

    await waitFor(() => {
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
    })

    expect(MAP_CATEGORY_COLORS.tinggi).toBe('#DC2626')
    expect(MAP_CATEGORY_COLORS.sedang).toBe('#F59E0B')
    expect(MAP_CATEGORY_COLORS.rendah).toBe('#16A34A')
    expect(groupIndicatorsBySector(EXECUTIVE_MAP_INDICATORS).map((g) => g.sectorLabel)).toEqual([
      'Sektor Sosial',
      'Sektor Ketenagakerjaan',
      'Sektor Pendidikan',
      'Sektor Kesehatan',
    ])
  })

  it('renders 4 sector KPI cards for Operator and derives fallback cards when sector_kpi_cards is omitted', async () => {
    useAuthStore.setState({
      user: MOCK_USERS[1],
      isAuthenticated: true,
    })

    vi.spyOn(dashboardApi, 'getSummary').mockResolvedValueOnce({
      tahun: 2026,
      jumlah_kecamatan: 7,
      total_penduduk: 340000,
      kpi: [
        { id: 'bansos', icon: 'users', color: 'rose', title: 'Penerima Bansos', value: '128.762' },
      ],
      sector_summary: {
        pendidikan: { jumlah_sekolah: 169, peserta_didik: 62400, ruang_rusak: 45 },
        kesehatan: { fasilitas_kesehatan: 340 },
        ekonomi: { bekerja: 159000, belum_bekerja: 15000 },
        sosial: { total_bansos: 128762, kemiskinan_jiwa: 24500 },
      },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText(/Selamat Datang, Operator Bappeda/i)).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Pendidikan' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Kesehatan' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Ekonomi' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Sosial' })).toBeInTheDocument()
      expect(screen.getAllByText('Memerlukan perhatian')).toHaveLength(4)
      expect(screen.getByText('Sektor paling membutuhkan perhatian')).toBeInTheDocument()
      expect(screen.getByText('17 perlu perhatian · 19 stabil')).toBeInTheDocument()
      expect(screen.queryByText(/% dari seluruh kelurahan/i)).not.toBeInTheDocument()
    })
  })
})
