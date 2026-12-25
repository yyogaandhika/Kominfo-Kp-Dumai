import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { useAuthStore } from '@/store/useAuthStore'
import { MOCK_USERS } from '@/mocks/mockData'

describe('ReportsPage (Tahap 8)', () => {
  let queryClient

  beforeEach(() => {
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

    if (!window.URL.createObjectURL) {
      window.URL.createObjectURL = vi.fn(() => 'blob:mock-report-url')
      window.URL.revokeObjectURL = vi.fn()
    }
  })

  it('renders header, 4 executive KPI cards, and report generator form', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(screen.getByText('Laporan & Dokumen Kebijakan Sektoral')).toBeInTheDocument()
    expect(screen.getByText('Semua Peran')).toBeInTheDocument()
    expect(screen.getByText('Generator Laporan Eksekutif Baru')).toBeInTheDocument()
    expect(screen.getByText('Total Laporan Terbit')).toBeInTheDocument()
    expect(screen.getByText('Format PDF Eksekutif')).toBeInTheDocument()
  })

  it('loads and displays list of reports with preview and download actions', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText('Laporan Kemiskinan Kota Dumai 2025')).toBeInTheDocument()
      expect(screen.getByText('Rekap Pendidikan Tahunan Dumai Barat')).toBeInTheDocument()
    })

    const previewButtons = screen.getAllByRole('button', { name: /Pratinjau/i })
    expect(previewButtons.length).toBeGreaterThan(0)
    fireEvent.click(previewButtons[0])

    await waitFor(() => {
      expect(screen.getByText(/Pratinjau Lembar Dokumen Resmi Diskominfo Dumai/i)).toBeInTheDocument()
      expect(screen.getByText(/Hasan Basri, S\.Kom/i)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Cetak \/ Simpan PDF/i })).toBeInTheDocument()
    })
  })

  it('disables publish button until all required fields are completed and publishes when complete', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    const submitButton = screen.getByRole('button', { name: /Terbitkan Laporan/i })
    expect(submitButton).toBeDisabled()

    // Filling only title should still keep submit disabled until category, period, region, format are selected
    fireEvent.change(screen.getByLabelText(/Judul Dokumen Laporan/i), {
      target: { value: 'Laporan Uji Lengkap 2026' },
    })
    expect(submitButton).toBeDisabled()

    fireEvent.change(screen.getByLabelText(/Kategori Sektor/i), {
      target: { value: 'Kemiskinan' },
    })
    fireEvent.change(screen.getByLabelText(/Periode Anggaran/i), {
      target: { value: '2026' },
    })
    fireEvent.change(screen.getByLabelText(/Cakupan Wilayah Analisis/i), {
      target: { value: 'Seluruh Kota Dumai' },
    })
    expect(submitButton).toBeDisabled()

    const formatGroup = screen.getByRole('group', { name: /Format Berkas/i })
    fireEvent.click(within(formatGroup).getByRole('button', { name: 'PDF' }))
    expect(submitButton).not.toBeDisabled()

    fireEvent.click(submitButton)
    await waitFor(() => {
      expect(screen.getByText('Laporan Uji Lengkap 2026')).toBeInTheDocument()
    })
  })

  it('deletes a report after confirming in the delete dialog', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText('Laporan Kemiskinan Kota Dumai 2025')).toBeInTheDocument()
    })

    const deleteButtons = screen.getAllByRole('button', { name: /^Hapus$/i })
    expect(deleteButtons.length).toBeGreaterThan(0)
    fireEvent.click(deleteButtons[0])

    expect(screen.getByText('Hapus Dokumen Laporan')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Hapus Laporan/i }))

    await waitFor(() => {
      expect(screen.queryByText('Laporan Kemiskinan Kota Dumai 2025')).not.toBeInTheDocument()
    })
  })

  it('hides generator form, delete actions, and technical KPIs in viewer mode while keeping preview and download', async () => {
    const viewerUser = MOCK_USERS.find((u) => u.role === 'viewer') || {
      id: 3,
      email: 'viewer@dumai.go.id',
      name: 'Pimpinan Daerah',
      role: 'viewer',
    }
    useAuthStore.setState({
      user: viewerUser,
      isAuthenticated: true,
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(screen.getByText('Arsip Laporan Resmi')).toBeInTheDocument()
    const execBadge = screen.getByText('Mode Eksekutif').closest('span')
    expect(execBadge).toHaveClass('bg-blue-50')
    expect(execBadge).toHaveClass('text-blue-700')
    expect(execBadge).not.toHaveClass('text-[#0F2744]')
    expect(screen.getByText('Kop Resmi Pemko Dumai').closest('span')).toHaveClass('text-blue-700')
    expect(screen.getByText('Kop Resmi Pemko Dumai').closest('span')).toHaveClass('bg-blue-50')
    expect(screen.queryByText('Semua Peran')).not.toBeInTheDocument()
    expect(screen.queryByText('Generator Laporan Eksekutif Baru')).not.toBeInTheDocument()
    expect(screen.queryByText(/SIDATIN/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Siklus Pembaruan')).not.toBeInTheDocument()
    expect(screen.getByText('Dokumen Siap Cetak')).toBeInTheDocument()

    await waitFor(() => {
      expect(screen.getByText('Laporan Kemiskinan Kota Dumai 2025')).toBeInTheDocument()
    })

    const downloadButtons = screen.getAllByRole('button', { name: /^Unduh$/i })
    expect(downloadButtons.length).toBeGreaterThan(0)
    expect(downloadButtons[0]).toHaveClass('bg-primary')
    expect(downloadButtons[0]).not.toHaveClass('bg-[#0F2744]')

    expect(screen.queryByRole('button', { name: /^Hapus$/i })).not.toBeInTheDocument()
    expect(screen.queryByText('Hapus Dokumen Laporan')).not.toBeInTheDocument()

    const previewButtons = screen.getAllByRole('button', { name: /Pratinjau/i })
    expect(previewButtons.length).toBeGreaterThan(0)
    fireEvent.click(previewButtons[0])

    await waitFor(() => {
      expect(screen.getByText(/Siap Cetak PDF/i)).toBeInTheDocument()
      expect(screen.queryByText(/berkas teks ringkasan/i)).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Cetak \/ Simpan PDF/i })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Unduh Dokumen/i })).toHaveClass('bg-primary')
      expect(screen.getByRole('button', { name: /Unduh Dokumen/i })).not.toHaveClass('bg-[#0F2744]')
    })
  })
})
