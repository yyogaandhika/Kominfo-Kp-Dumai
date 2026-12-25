import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { DataTablePage } from '@/features/data-table/DataTablePage'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { MOCK_USERS } from '@/mocks/mockData'
import { dataTableApi } from '@/api/dataTable'
import { dashboardApi } from '@/api'

const MOCK_DATASETS_META = {
  categories: ['Pendidikan', 'Kesehatan', 'Sosial', 'Kemiskinan', 'Kependudukan'],
  available_years: [2026, 2025, 2024],
  datasets: [
    {
      key: 'kemiskinan_kecamatan',
      label: 'Data Kemiskinan per Kecamatan',
      category: 'Kemiskinan',
      has_year: true,
    },
    {
      key: 'faskes_kecamatan',
      label: 'Fasilitas Kesehatan Kota Dumai',
      category: 'Kesehatan',
      has_year: true,
    },
  ],
}

const MOCK_TABLE_ROWS = {
  columns: [
    { key: 'nama_wilayah', label: 'Kecamatan', type: 'text' },
    { key: 'jumlah_penduduk_miskin', label: 'Jumlah Warga Kurang Mampu', type: 'number' },
    { key: 'tahun', label: 'Tahun', type: 'text' },
  ],
  results: [
    {
      id: 1,
      nama_wilayah: 'DUMAI BARAT',
      jumlah_penduduk_miskin: 3250,
      tahun: 2026,
    },
    {
      id: 2,
      nama_wilayah: 'MEDANG KAMPAI',
      jumlah_penduduk_miskin: 1840,
      tahun: 2026,
    },
  ],
  summary: {
    total_records: 2,
    wilayah_terdata: 2,
  },
}

describe('DataTablePage (Sesi 5 — Admin/Operator & Viewer Data Wilayah)', () => {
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
    if (!window.URL.createObjectURL) {
      window.URL.createObjectURL = vi.fn(() => 'blob:mock-url')
      window.URL.revokeObjectURL = vi.fn()
    }
    vi.spyOn(dataTableApi, 'getDatasets').mockResolvedValue(MOCK_DATASETS_META)
    vi.spyOn(dataTableApi, 'getTableData').mockImplementation(({ q = '' }) => {
      const needle = String(q).trim().toLowerCase()
      const filtered = needle
        ? MOCK_TABLE_ROWS.results.filter((r) =>
            r.nama_wilayah.toLowerCase().includes(needle)
          )
        : MOCK_TABLE_ROWS.results
      return Promise.resolve({
        ...MOCK_TABLE_ROWS,
        results: filtered,
        summary: {
          total_records: filtered.length,
          wilayah_terdata: filtered.length,
        },
      })
    })
    vi.spyOn(dashboardApi, 'getSummary').mockResolvedValue({
      tahun: 2026,
      sector_summary: {
        tahun: 2026,
        jumlah_kecamatan: 7,
        pendidikan: { jumlah_sekolah: 169, peserta_didik: 62400, ruang_rusak: 45 },
        kesehatan: { fasilitas_kesehatan: 340, bayi_imunisasi: 11200 },
        ekonomi: { bekerja: 159000, belum_bekerja: 24100 },
        sosial: { total_bansos: 24500, kemiskinan_jiwa: 18400 },
      },
    })
  })

  it('renders header, KPIs, filter controls, loads rows after selecting dataset, and opens Detail modal for Admin', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DataTablePage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(screen.getByText('Tabel Informasi Sektoral')).toBeInTheDocument()
    expect(screen.getByText('Semua Peran')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ekspor Excel/i })).toBeInTheDocument()
    expect(screen.getByLabelText(/Pencarian Data/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Kategori Sektor/i)).toBeInTheDocument()
    expect(screen.getByLabelText('Dataset')).toBeInTheDocument()
    expect(screen.getByLabelText('Baris')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('Pilih Dataset Terlebih Dahulu')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText('Dataset'), {
      target: { value: 'kemiskinan_kecamatan' },
    })

    await waitFor(() => {
      expect(screen.getByText('Dumai Barat')).toBeInTheDocument()
      expect(screen.getByText('Medang Kampai')).toBeInTheDocument()
    })

    // Filter search narrows results
    fireEvent.change(screen.getByLabelText(/Pencarian Data/i), {
      target: { value: 'Medang' },
    })
    await waitFor(() => {
      expect(screen.getByText('Medang Kampai')).toBeInTheDocument()
      expect(screen.queryByText('Dumai Barat')).not.toBeInTheDocument()
    })

    // Open Detail modal
    const detailBtn = screen.getByRole('button', { name: /Detail/i })
    fireEvent.click(detailBtn)
    await waitFor(() => {
      expect(screen.getByText(/Detail Data: Medang Kampai/i)).toBeInTheDocument()
      expect(screen.getByText('Rincian Data')).toBeInTheDocument()
    })
  })

  it('triggers refresh feedback when clicking Segarkan after selecting a dataset', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DataTablePage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Dataset').options.length).toBeGreaterThan(1)
    })

    fireEvent.change(screen.getByLabelText('Dataset'), {
      target: { value: 'kemiskinan_kecamatan' },
    })

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Segarkan/i })).toBeEnabled()
    })

    fireEvent.click(screen.getByRole('button', { name: /Segarkan/i }))

    await waitFor(() => {
      const toasts = useUIStore.getState().toasts || []
      expect(toasts.some((t) => /Data Berhasil Disegarkan/i.test(t.title))).toBe(true)
    })
  })

  it('renders Data Wilayah with 4 existing-data per-sector KPI cards and Tampilan Pimpinan badge for Viewer', async () => {
    const viewerUser = MOCK_USERS.find((u) => u.role === 'viewer') || {
      id: 3,
      name: 'Pimpinan Daerah',
      role: 'viewer',
    }
    useAuthStore.setState({ user: viewerUser, isAuthenticated: true })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <DataTablePage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText('Data Wilayah Kota Dumai')).toBeInTheDocument()
      expect(screen.getByText('Tampilan Pimpinan')).toHaveClass('text-blue-700')
      const kpiSection = screen.getByLabelText('Data Eksisting per Sektor')
      expect(kpiSection).toBeInTheDocument()
      expect(screen.getByText('Sektor Pendidikan')).toBeInTheDocument()
      expect(screen.getByText('Sektor Kesehatan')).toBeInTheDocument()
      expect(screen.getByText('Sektor Ekonomi & Tenaga Kerja')).toBeInTheDocument()
      expect(screen.getByText('Sektor Sosial & Bantuan')).toBeInTheDocument()
      expect(screen.getByText('62.400')).toBeInTheDocument()
      expect(screen.getByText('340')).toBeInTheDocument()
      expect(screen.getByText('159.000')).toBeInTheDocument()
      expect(screen.getByText('24.500')).toBeInTheDocument()
    })
    expect(screen.queryByLabelText('Baris')).not.toBeInTheDocument()
  })
})
