import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Topbar } from '@/components/layout/Topbar'
import { AppLayout } from '@/components/layout/AppLayout'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { MOCK_USERS } from '@/mocks/mockData'
import { activityApi, analysisApi, authApi, geoApi, recommendationsApi, reportsApi } from '@/api'

describe('Topbar Notification Bell (Daily Reset)', () => {
  let queryClient

  beforeEach(() => {
    localStorage.clear()
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    })
    useAuthStore.setState({
      user: MOCK_USERS[0],
      isAuthenticated: true,
    })
  })

  it('shows today-only notifications and clears unread badge when marked as read', async () => {
    vi.spyOn(activityApi, 'getLogs').mockResolvedValue({
      count: 2,
      today: '2026-12-14',
      today_count: 1,
      results: [
        {
          id: 901,
          dateGroup: 'HARI INI',
          time: '08:15',
          user: 'Admin SI TUAH',
          action: 'mengunggah dataset',
          target: 'Pendapatan 2027',
          module: 'Pengolahan Data',
        },
        {
          id: 902,
          dateGroup: 'KEMARIN',
          time: '16:00',
          user: 'Operator Bappeda',
          action: 'masuk ke sistem',
          target: 'operator@dumai.go.id',
          module: 'Autentikasi',
        },
      ],
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Topbar />
        </MemoryRouter>
      </QueryClientProvider>
    )

    // Hanya 1 item HARI INI yang dihitung sebagai belum dibaca
    const badge = await screen.findByTestId('notif-badge')
    expect(badge).toHaveTextContent('1')

    fireEvent.click(screen.getByLabelText('Notifikasi sistem'))

    await waitFor(() => {
      expect(screen.getByText(/Pendapatan 2027/i)).toBeInTheDocument()
    })
    expect(screen.queryByText(/operator@dumai\.go\.id/i)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Tandai dibaca/i }))

    await waitFor(() => {
      expect(screen.queryByTestId('notif-badge')).not.toBeInTheDocument()
    })

    const saved = localStorage.getItem(`si_tuah_notif_read:${MOCK_USERS[0].id}:2026-12-14`)
    expect(JSON.parse(saved)).toEqual(['901'])
    vi.restoreAllMocks()
  })

  it('opens Ubah Kata Sandi modal from profile dropdown and submits password change', async () => {
    vi.spyOn(activityApi, 'getLogs').mockResolvedValue({
      count: 0,
      today: '2026-12-16',
      today_count: 0,
      results: [],
    })
    const changeSpy = vi.spyOn(authApi, 'changePassword').mockResolvedValue({
      detail: 'Kata sandi Anda berhasil diperbarui.',
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Topbar />
        </MemoryRouter>
      </QueryClientProvider>
    )

    fireEvent.click(screen.getByText('Admin SI TUAH'))
    fireEvent.click(screen.getByRole('button', { name: /Ubah Kata Sandi/i }))

    expect(screen.getByText('Ubah Kata Sandi Saya')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Kata Sandi Saat Ini/i), {
      target: { value: 'OldPass1!' },
    })
    fireEvent.change(screen.getByLabelText(/^Kata Sandi Baru/i), {
      target: { value: 'NewPass1!' },
    })
    fireEvent.change(screen.getByLabelText(/Konfirmasi Kata Sandi Baru/i), {
      target: { value: 'NewPass1!' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Simpan Kata Sandi/i }))

    await waitFor(() => {
      expect(changeSpy).toHaveBeenCalledWith({
        current_password: 'OldPass1!',
        new_password: 'NewPass1!',
        confirm_password: 'NewPass1!',
      })
    })
    vi.restoreAllMocks()
  })
})

describe('SI TUAH Blue Topbar & White Sidebar Shell (viewer / Pimpinan Daerah)', () => {
  let queryClient

  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    })
    useUIStore.setState({ sidebarOpen: true, globalSearchQuery: '' })
    useAuthStore.setState({
      user: MOCK_USERS.find((u) => u.role === 'viewer'),
      isAuthenticated: true,
    })
    vi.spyOn(analysisApi, 'getMetadataV1').mockResolvedValue({
      tahun_tersedia: [2026, 2025, 2024, 2023],
    })
  })

  it('renders SI TUAH Blue Topbar, visible sidebar toggle, translucent controls, fallback name, and quiet bell for viewer', async () => {
    const logsSpy = vi.spyOn(activityApi, 'getLogs').mockResolvedValue({
      count: 1,
      today: '2026-12-17',
      results: [
        {
          id: 999,
          dateGroup: 'HARI INI',
          time: '09:00',
          user: 'Admin SI TUAH',
          action: 'mengunggah dataset',
          target: 'Data Teknis',
          module: 'Pengolahan Data',
        },
      ],
    })

    useAuthStore.setState({
      user: { id: 3, email: 'viewer@dumai.go.id', role: 'viewer', name: '' },
      isAuthenticated: true,
    })
    useUIStore.setState({ sidebarOpen: false })

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Topbar />
        </MemoryRouter>
      </QueryClientProvider>
    )

    const header = container.querySelector('header')
    expect(header).toHaveClass('bg-primary')
    expect(header).toHaveClass('text-white')
    expect(header).not.toHaveClass('bg-white')
    expect(header).not.toHaveClass('border-amber-400/80')

    const toggleBtn = screen.getByLabelText(/menu navigasi/i)
    expect(toggleBtn).toBeInTheDocument()
    expect(toggleBtn).toHaveClass('text-white')

    expect(screen.queryByText('Portal Pimpinan Daerah')).not.toBeInTheDocument()
    expect(screen.getByText('Kota Dumai · Sistem Informasi Terpadu')).toBeInTheDocument()
    expect(screen.getAllByText('Pimpinan Daerah').length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByText('Admin SI TUAH')).not.toBeInTheDocument()

    const yearSelect = screen.getByLabelText('Pilih Tahun Global')
    expect(yearSelect).toHaveClass('text-white')

    const searchInput = screen.getByRole('combobox', { name: 'Pencarian cepat' })
    expect(searchInput).toHaveClass('bg-white/15')
    expect(searchInput).toHaveClass('border-white/20')
    expect(searchInput).toHaveClass('text-white')

    expect(logsSpy).not.toHaveBeenCalled()
    expect(screen.queryByTestId('notif-badge')).not.toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Notifikasi sistem'))
    expect(screen.getByText('Ringkasan Pembaruan')).toBeInTheDocument()
    expect(screen.getByText('Ringkasan Pembaruan')).toHaveClass('text-primary')
    expect(screen.queryByText('Data Teknis')).not.toBeInTheDocument()
    expect(screen.queryByText(/Riwayat/i)).not.toBeInTheDocument()
  })

  it('renders White Sidebar with #EBF3FC active state (without horizontal nav bar) and SI TUAH Blue Footer for viewer in AppLayout', () => {
    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/insight']}>
          <AppLayout />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(container.firstChild).toHaveClass('bg-surface-bg')
    expect(screen.queryByRole('navigation', { name: 'Navigasi Portal Eksekutif' })).not.toBeInTheDocument()

    const aside = container.querySelector('aside')
    expect(aside).toBeInTheDocument()
    expect(aside.querySelector('.bg-white')).toBeInTheDocument()
    expect(aside.querySelector('.bg-\\[\\#0F2744\\]')).not.toBeInTheDocument()

    expect(screen.queryByText('PORTAL PIMPINAN')).not.toBeInTheDocument()
    expect(screen.getAllByText('IKHTISAR PIMPINAN')[0]).toBeInTheDocument()
    expect(screen.getAllByText('DATA & LAPORAN')[0]).toBeInTheDocument()

    expect(screen.getAllByRole('link', { name: 'Dashboard' })[0]).toHaveAttribute('href', '/')
    expect(screen.getAllByRole('link', { name: 'Analisis Daerah' })[0]).toHaveAttribute('href', '/analisis-data')
    expect(screen.getAllByRole('link', { name: 'Data Wilayah' })[0]).toHaveAttribute('href', '/data-table')
    const insightLink = screen.getAllByRole('link', { name: 'Wawasan' })[0]
    expect(insightLink).toHaveAttribute('href', '/insight')
    expect(insightLink).toHaveClass('bg-[#EBF3FC]')
    expect(insightLink).toHaveClass('text-primary')
    expect(insightLink).not.toHaveClass('border-amber-400')
    expect(screen.getAllByRole('link', { name: 'Rekomendasi' })[0]).toHaveAttribute('href', '/rekomendasi')
    expect(screen.getAllByRole('link', { name: 'Arsip Laporan' })[0]).toHaveAttribute('href', '/laporan')
    expect(screen.queryByRole('link', { name: /Riwayat/i })).not.toBeInTheDocument()

    expect(screen.getByText(/SI TUAH · Sistem Informasi Terpadu/i)).toBeInTheDocument()
    expect(screen.getByText('Pemerintah Kota Dumai')).toHaveClass('text-primary')
    expect(screen.queryByText(/Portal Pimpinan Daerah/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/^v\d+\.\d+\.\d+$/)).not.toBeInTheDocument()
  })

  it('keeps Admin blue Topbar, white Sidebar, and version Footer intact in AppLayout for admin role', () => {
    vi.spyOn(activityApi, 'getLogs').mockResolvedValue({ results: [], today: '2026-12-17' })
    useAuthStore.setState({
      user: MOCK_USERS.find((u) => u.role === 'admin'),
      isAuthenticated: true,
    })

    const { container } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/']}>
          <AppLayout />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(container.querySelector('header')).toHaveClass('bg-primary')
    const aside = container.querySelector('aside')
    expect(aside).toBeInTheDocument()
    expect(aside.querySelector('.bg-white')).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Navigasi Portal Eksekutif' })).not.toBeInTheDocument()
    expect(screen.getByText(/^v\d+\.\d+\.\d+$/)).toBeInTheDocument()
  })

  it('uses executive labels Data Wilayah and Wawasan in GlobalSearch for viewer', async () => {
    vi.spyOn(geoApi, 'getKecamatanGeoJson').mockResolvedValue({
      type: 'FeatureCollection',
      features: [{ properties: { id: 'dumai-kota', name: 'DUMAI KOTA', ibukota: 'Dumai Kota' } }],
    })
    vi.spyOn(recommendationsApi, 'getAll').mockResolvedValue({ results: [] })
    vi.spyOn(reportsApi, 'getAll').mockResolvedValue({ results: [] })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <Topbar />
        </MemoryRouter>
      </QueryClientProvider>
    )

    const searchInput = screen.getByRole('combobox', { name: 'Pencarian cepat' })
    fireEvent.focus(searchInput)
    fireEvent.change(searchInput, { target: { value: 'wawasan' } })

    expect(await screen.findByText('Wawasan')).toBeInTheDocument()
    expect(screen.queryByText('Insight')).not.toBeInTheDocument()

    fireEvent.change(searchInput, { target: { value: 'dumai kota' } })
    await waitFor(() => {
      expect(screen.getByText(/Lihat di Data Wilayah/i)).toBeInTheDocument()
    })
    expect(screen.queryByText(/Lihat di Data Table/i)).not.toBeInTheDocument()
  })
})
