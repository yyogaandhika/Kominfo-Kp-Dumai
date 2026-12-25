import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RecommendationsPage } from '@/features/recommendations/RecommendationsPage'
import { analysisApi } from '@/api/analysis'
import { recommendationsApi } from '@/api/recommendations'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { MOCK_USERS } from '@/mocks/mockData'

describe('RecommendationsPage Year Filter', () => {
  let queryClient

  beforeEach(() => {
    vi.restoreAllMocks()
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    })
    useAuthStore.setState({ user: MOCK_USERS[0], isAuthenticated: true })
    useUIStore.setState({ globalYear: '2026', availableYears: ['2027', '2026', '2025'] })
  })

  it('displays only Year filter dropdown synchronized with globalYear and reloads Top 10 Kemiskinan per selected year', async () => {
    const getAllSpy = vi.spyOn(recommendationsApi, 'getAll').mockImplementation(async () => ({
      results: [],
      available_years: [2027, 2026, 2025],
    }))

    const overviewSpy = vi
      .spyOn(analysisApi, 'getOverview')
      .mockImplementation(async ({ tahun = '2026' } = {}) => ({
        success: true,
        tahun: Number(tahun),
        tahun_tersedia: [2027, 2026, 2025],
        kelurahan_detail: [
          {
            kode_wilayah: '1472071005',
            nama_wilayah: Number(tahun) === 2027 ? 'BASILAM BARU' : 'BUMI AYU',
            kecamatan: Number(tahun) === 2027 ? 'SUNGAI SEMBILAN' : 'DUMAI SELATAN',
            peringkat_topsis: 1,
            skor_kebutuhan_multisektor: 0.92,
            skor_kebutuhan_ekonomi: 0.85,
            skor_kebutuhan_kesehatan: 1.1,
            skor_kebutuhan_pendidikan: 0.6,
            skor_kebutuhan_sosial: 0.95,
            sektor_dominan: 'Kesehatan',
          },
        ],
        dua_belas_pertanyaan: [],
      }))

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
    })

    const yearSelect = screen.getByLabelText('Filter Tahun Rekomendasi')
    fireEvent.change(yearSelect, { target: { value: '2027' } })

    await waitFor(() => {
      expect(getAllSpy).toHaveBeenCalledWith({ tahun: '2027' })
      expect(overviewSpy).toHaveBeenCalledWith(expect.objectContaining({ tahun: '2027' }))
      expect(useUIStore.getState().globalYear).toBe('2027')
      expect(screen.getByText(/Kec\. Sungai Sembilan — Kel\. Basilam Baru/i)).toBeInTheDocument()
    })

    expect(screen.queryByLabelText(/Pencarian Rekomendasi/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Daftar Kelola Rekomendasi Kebijakan/i)).not.toBeInTheDocument()
  })

  it('shows kelurahan popover on Kecamatan Masuk 10 Besar hover/focus, enlarges Bidang Paling Mendesak, and hides numeric scores for viewer while keeping them for admin', async () => {
    vi.spyOn(recommendationsApi, 'getAll').mockResolvedValue({
      results: [],
      available_years: [2026, 2025],
    })

    vi.spyOn(analysisApi, 'getOverview').mockResolvedValue({
      success: true,
      tahun: 2026,
      tahun_tersedia: [2026, 2025],
      kelurahan_detail: [
        {
          kode_wilayah: '1472071005',
          nama_wilayah: 'BUMI AYU',
          kecamatan: 'DUMAI SELATAN',
          peringkat_topsis: 1,
          skor_kebutuhan_multisektor: 0.92,
          skor_kebutuhan_ekonomi: 0.85,
          skor_kebutuhan_kesehatan: 1.1,
          skor_kebutuhan_pendidikan: 0.6,
          skor_kebutuhan_sosial: 0.95,
          sektor_dominan: 'Kesehatan',
        },
        {
          kode_wilayah: '1472071006',
          nama_wilayah: 'BUKIT TIMAH',
          kecamatan: 'DUMAI SELATAN',
          peringkat_topsis: 4,
          skor_kebutuhan_multisektor: 0.74,
          skor_kebutuhan_ekonomi: 0.9,
          skor_kebutuhan_kesehatan: 0.4,
          skor_kebutuhan_pendidikan: 0.3,
          skor_kebutuhan_sosial: 0.7,
          sektor_dominan: 'Ekonomi',
        },
      ],
      dua_belas_pertanyaan: [],
    })

    // 1. Admin mode keeps numeric scores + enlarged Bidang Paling Mendesak + hover tooltip
    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <RecommendationsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getAllByText(/Bidang Paling Mendesak/i).length).toBe(2)
      expect(screen.getAllByText(/Skor Kebutuhan/i).length).toBeGreaterThanOrEqual(2)
      expect(screen.getByText(/Kesehatan \(skor 1,10\)/i)).toBeInTheDocument()
    })

    const adminKecBtn = screen.getByRole('button', { name: /Kec\. Dumai Selatan/i })
    fireEvent.mouseEnter(adminKecBtn)
    await waitFor(() => {
      const tooltip = screen.getByRole('tooltip')
      expect(tooltip).toHaveTextContent(/#1 · Kel\. Bumi Ayu/i)
      expect(tooltip).toHaveTextContent(/#2 · Kel\. Bukit Timah/i)
      expect(tooltip).toHaveTextContent(/Kesehatan/i)
      expect(tooltip).toHaveTextContent(/Ekonomi/i)
    })
    unmount()

    // 2. Viewer mode hides numeric ML/TOPSIS scores and uses plain urgency copy
    const viewerUser = MOCK_USERS.find((u) => u.role === 'viewer') || {
      id: 3,
      name: 'Pimpinan Daerah',
      role: 'viewer',
    }
    useAuthStore.setState({ user: viewerUser, isAuthenticated: true })
    const viewerClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(
      <QueryClientProvider client={viewerClient}>
        <MemoryRouter>
          <RecommendationsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getAllByText(/Prioritas Sangat Mendesak · Segera Ditangani/i).length).toBe(2)
      expect(screen.getAllByText(/Bidang Paling Mendesak/i).length).toBe(2)
      expect(screen.getAllByText(/Tingkat Kemendesakan Penanganan/i).length).toBe(2)
    })

    const printBtn = screen.getByRole('button', { name: /Cetak Ringkasan/i })
    expect(printBtn).toHaveClass('border-primary')
    expect(printBtn).toHaveClass('text-primary')
    expect(printBtn).not.toHaveClass('border-[#0F2744]')

    expect(screen.queryByText(/Skor Kebutuhan/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/\(skor /i)).not.toBeInTheDocument()

    const viewerKecBtn = screen.getByRole('button', { name: /Kec\. Dumai Selatan/i })
    fireEvent.focus(viewerKecBtn)
    await waitFor(() => {
      const tooltip = screen.getByRole('tooltip')
      expect(tooltip).toHaveTextContent(/Prioritas 1 · Kel\. Bumi Ayu/i)
      expect(tooltip).toHaveTextContent(/Prioritas 2 · Kel\. Bukit Timah/i)
    })
  })
})
