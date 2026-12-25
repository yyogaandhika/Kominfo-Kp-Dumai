import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { InsightPage } from '@/features/insight/InsightPage'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { MOCK_USERS } from '@/mocks/mockData'
import { insightsApi } from '@/api/insights'

vi.mock('react-chartjs-2', async () => {
  const ReactMod = await import('react')
  const makeMock = (kind) =>
    ReactMod.forwardRef(function MockChart(props, ref) {
      return (
        <div
          ref={ref}
          data-testid={`mock-insight-${kind}-chart`}
          data-labels={JSON.stringify(props?.data?.labels || [])}
        >
          Mock {kind} Chart
        </div>
      )
    })
  return {
    Bar: makeMock('bar'),
    Line: makeMock('line'),
  }
})

const MOCK_INSIGHTS_RESPONSE = {
  tahun: 2026,
  tahun_tersedia: [2026, 2025, 2024, 2023],
  jumlah_kelurahan: 3,
  model: 'KMeans+TOPSIS',
  distribusi_cluster: {
    C1: { jumlah: 2, persentase: 66.7 },
    C2: { jumlah: 1, persentase: 33.3 },
  },
  profil_cluster: [
    {
      cluster: 'C1',
      jumlah_kelurahan: 2,
      persentase: 66.7,
      indikator: [
        { nama: 'Pendidikan', rata_rata: 0.72 },
        { nama: 'Kesehatan', rata_rata: 1.15 },
        { nama: 'Ekonomi', rata_rata: 0.88 },
        { nama: 'Sosial', rata_rata: 0.96 },
      ],
    },
    {
      cluster: 'C2',
      jumlah_kelurahan: 1,
      persentase: 33.3,
      indikator: [
        { nama: 'Pendidikan', rata_rata: 0.41 },
        { nama: 'Kesehatan', rata_rata: 0.35 },
        { nama: 'Ekonomi', rata_rata: 0.48 },
        { nama: 'Sosial', rata_rata: 0.62 },
      ],
    },
  ],
  daftar_kelurahan: [
    {
      kode_wilayah: '1472071005',
      nama_kelurahan: 'BUMI AYU',
      kecamatan: 'DUMAI SELATAN',
      cluster: 'C1',
      peringkat_topsis: 1,
      masuk_top_10: true,
      nilai_preferensi: 0.742,
      sektor_dominan: 'Kesehatan',
      is_outlier: true,
      indikator_outlier: 'Warga Belum JKN Tinggi',
      indikator: {
        skor_kebutuhan_pendidikan: 0.69,
        skor_kebutuhan_kesehatan: 1.2,
        skor_kebutuhan_ekonomi: 0.74,
        skor_kebutuhan_sosial: 1.05,
        skor_kebutuhan_multisektor: 0.92,
      },
    },
    {
      kode_wilayah: '1472011003',
      nama_kelurahan: 'PANGKALAN SESAI',
      kecamatan: 'DUMAI BARAT',
      cluster: 'C1',
      peringkat_topsis: 4,
      masuk_top_10: true,
      nilai_preferensi: 0.615,
      sektor_dominan: 'Ekonomi',
      is_outlier: false,
      indikator: {
        skor_kebutuhan_pendidikan: 0.55,
        skor_kebutuhan_kesehatan: 0.48,
        skor_kebutuhan_ekonomi: 0.91,
        skor_kebutuhan_sosial: 0.64,
        skor_kebutuhan_multisektor: 0.65,
      },
    },
    {
      kode_wilayah: '1472031007',
      nama_kelurahan: 'BUKIT KAPUR',
      kecamatan: 'BUKIT KAPUR',
      cluster: 'C2',
      peringkat_topsis: 18,
      masuk_top_10: false,
      nilai_preferensi: 0.34,
      sektor_dominan: 'Sosial',
      is_outlier: false,
      indikator: {
        skor_kebutuhan_pendidikan: 0.35,
        skor_kebutuhan_kesehatan: 0.32,
        skor_kebutuhan_ekonomi: 0.42,
        skor_kebutuhan_sosial: 0.62,
        skor_kebutuhan_multisektor: 0.43,
      },
    },
  ],
  temuanSektor: [
    { kategori: 'Kesehatan', judul: 'Akses JKN perlu penguatan', deskripsi: 'Fokus layanan dasar.' },
  ],
}

describe('InsightPage (Sesi 5 — Kelompok Ekonomi/Sosial & Per Sektor)', () => {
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
    if (!window.URL.createObjectURL) {
      window.URL.createObjectURL = vi.fn(() => 'blob:mock-insight-url')
      window.URL.revokeObjectURL = vi.fn()
    }
    vi.spyOn(insightsApi, 'getInsights').mockResolvedValue(MOCK_INSIGHTS_RESPONSE)
  })

  it('renders header, filters without Klaster wording, Kelompok 1/2 cards, and Need Score columns for Admin', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <InsightPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(screen.getByText('Insight Pengelompokan Wilayah')).toBeInTheDocument()
    expect(screen.getByText('Admin')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ekspor Insight/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Segarkan/i })).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText(/Kelompok 1 \(Prioritas Utama\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Kelompok 2 \(Kondisi Lebih Stabil\)/i)).toBeInTheDocument()
      expect(screen.getByText(/Sebaran Kelompok 1 & 2 per Kecamatan/i)).toBeInTheDocument()
      expect(screen.getAllByText('(Per Sektor)').length).toBeGreaterThanOrEqual(4)
      expect(screen.getByText('Bumi Ayu')).toBeInTheDocument()
    })

    const catSelect = screen.getByLabelText('Filter Kategori Sektor')
    expect(catSelect.textContent).not.toMatch(/Klaster/i)
    expect(catSelect.textContent).toContain('Sosial & Kelompok')
    expect(screen.queryByText(/Kesimpulan & Rekomendasi Utama/i)).not.toBeInTheDocument()
  })

  it('toggles Sembunyikan Kelurahan and filters rows cleanly', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <InsightPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Sembunyikan Kelurahan/i })).toBeInTheDocument()
      expect(screen.getByText('Bumi Ayu')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText('Filter Kelompok Kelurahan'), {
      target: { value: 'C2' },
    })
    await waitFor(() => {
      expect(screen.queryByText('Bumi Ayu')).not.toBeInTheDocument()
      expect(screen.getAllByText('Bukit Kapur').length).toBeGreaterThanOrEqual(1)
    })

    fireEvent.click(screen.getByRole('button', { name: /Sembunyikan Kelurahan/i }))
    expect(screen.getByRole('button', { name: /Lihat Rincian Kelurahan/i })).toBeInTheDocument()
    expect(screen.queryByText('Bukit Kapur')).not.toBeInTheDocument()
  })

  it('triggers animated refresh when clicking Segarkan button', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <InsightPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText(/Kelompok 1 \(Prioritas Utama\)/i)).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Segarkan/i }))

    await waitFor(() => {
      expect(screen.getByText(/Menyegarkan\.\.\./i)).toBeInTheDocument()
    })

    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: /Segarkan/i })).toBeInTheDocument()
      },
      { timeout: 2000 }
    )
  })
})
