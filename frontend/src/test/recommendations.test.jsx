import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RecommendationsPage } from '@/features/recommendations/RecommendationsPage'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { MOCK_USERS } from '@/mocks/mockData'
import { recommendationsApi } from '@/api/recommendations'
import { analysisApi } from '@/api/analysis'

const MOCK_ANNUAL_RECS = {
  success: true,
  tahun: 2026,
  tahun_tersedia: [2026, 2025, 2024],
  kelurahan_detail: [
    {
      kode_wilayah: '1472071005',
      nama_wilayah: 'BUMI AYU',
      kecamatan: 'DUMAI SELATAN',
      peringkat_topsis: 1,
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
      peringkat_topsis: 2,
      sektor_dominan: 'Ekonomi',
      skor_kebutuhan_pendidikan: 0.4,
      skor_kebutuhan_kesehatan: 0.3,
      skor_kebutuhan_ekonomi: 0.95,
      skor_kebutuhan_sosial: 0.45,
      skor_kebutuhan_multisektor: 0.68,
    },
  ],
  dua_belas_pertanyaan: [
    {
      id: 'P7',
      tabel: [
        {
          kode_wilayah: '1472071005',
          nama_wilayah: 'BUMI AYU',
          sektor: 'Kesehatan',
          rekomendasi_program: 'Penguatan Posyandu & JKN Bumi Ayu',
          unit_koordinasi_usulan: 'Dinas Kesehatan',
        },
      ],
    },
  ],
}

describe('RecommendationsPage (Sesi 6 — Prioritas Kemiskinan Top 10)', () => {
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
      availableYears: ['2026', '2025', '2024'],
    })
    vi.spyOn(analysisApi, 'getOverview').mockResolvedValue(MOCK_ANNUAL_RECS)
    vi.spyOn(recommendationsApi, 'getAll').mockResolvedValue({
      results: [
        {
          id: 1,
          judul: 'Perluasan Kepesertaan JKN',
          lokasi: 'Bumi Ayu, Dumai Selatan',
          sektor: 'Kesehatan',
          opd: 'Dinas Kesehatan',
          tahun: 2026,
        },
      ],
      available_years: [2026, 2025, 2024],
    })
    vi.spyOn(recommendationsApi, 'generate').mockResolvedValue({
      success: true,
      jumlah_rekomendasi: 12,
      dibuat: 2,
      diperbarui: 10,
      kesalahan: [],
    })
  })

  it('renders header, Admin Perbarui dari Analisis button, Year-only filter, and Top 10 priority cards with Bidang Paling Mendesak', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <RecommendationsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(screen.getByText('Rekomendasi Penanganan Kemiskinan')).toBeInTheDocument()
    expect(screen.getByText('Admin')).toBeInTheDocument()
    expect(screen.getByLabelText('Filter Tahun Rekomendasi')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Pencarian Rekomendasi/i)).not.toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText(/Fokus Kategori: Pengentasan Kemiskinan/i)).toBeInTheDocument()
      expect(screen.getByText('Kecamatan Masuk 10 Besar')).toBeInTheDocument()
      expect(screen.getByText(/Kec\. Dumai Selatan — Kel\. Bumi Ayu/i)).toBeInTheDocument()
      expect(screen.getAllByText('Bidang Paling Mendesak').length).toBeGreaterThanOrEqual(2)
      expect(screen.getAllByText('Skor Kebutuhan').length).toBeGreaterThanOrEqual(2)
    })

    fireEvent.click(screen.getByRole('button', { name: /Perbarui dari Analisis/i }))
    await waitFor(() => {
      expect(recommendationsApi.generate).toHaveBeenCalled()
      expect(recommendationsApi.generate.mock.calls[0][0]).toEqual({ tahun: 2026 })
    })
  })

  it('shows kelurahan popover on Kecamatan Masuk 10 Besar hover and hides scores for Viewer', async () => {
    const viewerUser = MOCK_USERS.find((u) => u.role === 'viewer') || {
      id: 3,
      name: 'Pimpinan Daerah',
      role: 'viewer',
    }
    useAuthStore.setState({ user: viewerUser, isAuthenticated: true })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <RecommendationsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText('Tampilan Pimpinan')).toHaveClass('text-blue-700')
      expect(screen.getByText(/Kec\. Dumai Selatan — Kel\. Bumi Ayu/i)).toBeInTheDocument()
      expect(screen.getAllByText('Bidang Paling Mendesak').length).toBeGreaterThanOrEqual(1)
    })
    expect(screen.queryByText('Skor Kebutuhan')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Perbarui dari Analisis/i })).not.toBeInTheDocument()

    const kecBtn = screen.getByRole('button', { name: /Kec\. Dumai Selatan/i })
    fireEvent.mouseEnter(kecBtn.parentElement)
    await waitFor(() => {
      const tooltip = screen.getByRole('tooltip')
      expect(tooltip).toHaveTextContent('Prioritas 1')
      expect(tooltip).toHaveTextContent('Kel. Bumi Ayu')
    })

    // Year selector updates globalYear cleanly
    fireEvent.change(screen.getByLabelText('Filter Tahun Rekomendasi'), {
      target: { value: '2025' },
    })
    await waitFor(() => {
      expect(useUIStore.getState().globalYear).toBe('2025')
    })
  })

  it('expands action proposals when clicking Lihat Usulan', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <RecommendationsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Lihat Usulan/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Lihat Usulan/i }))
    await waitFor(() => {
      expect(screen.getByText('Perluasan Kepesertaan JKN')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Tutup Rincian Program/i })).toBeInTheDocument()
    })
  })
})
