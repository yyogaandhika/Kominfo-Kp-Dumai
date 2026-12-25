import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { MOCK_USERS } from '@/mocks/mockData'

describe('Sidebar Role-based Menu Filtering and Collapsibility', () => {
  beforeEach(() => {
    useUIStore.setState({ sidebarOpen: true })
  })

  it('is collapsed by default when sidebarOpen is false', () => {
    useUIStore.setState({ sidebarOpen: false })
    const { container } = render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    )

    const desktopAside = container.querySelector('aside')
    expect(desktopAside).toHaveClass('w-0')
  })

  it('renders all menu groups for admin role when open', () => {
    useAuthStore.setState({
      user: MOCK_USERS.find((u) => u.role === 'admin'),
      isAuthenticated: true,
    })

    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    )

    // Admin should see MANAJEMEN PENGGUNA and MONITORING & SISTEM
    expect(screen.getAllByText('MANAJEMEN PENGGUNA')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Pengguna')[0]).toBeInTheDocument()
    expect(screen.getAllByText('MONITORING & SISTEM')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Log Sistem')[0]).toBeInTheDocument()
    expect(screen.queryByText('Pengaturan')).not.toBeInTheDocument()
  })

  it('hides admin-only groups for operator role', () => {
    useAuthStore.setState({
      user: MOCK_USERS.find((u) => u.role === 'operator'),
      isAuthenticated: true,
    })

    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    )

    // Operator can see Pengolahan Data and Analisis Data, but NOT admin groups
    expect(screen.queryByText('MANAJEMEN PENGGUNA')).not.toBeInTheDocument()
    expect(screen.queryByText('MONITORING & SISTEM')).not.toBeInTheDocument()
    expect(screen.getAllByText('Pengolahan Data')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Analisis Data')[0]).toBeInTheDocument()
  })

  it('hides data processing and categories from viewer role while showing executive navigation', () => {
    useAuthStore.setState({
      user: MOCK_USERS.find((u) => u.role === 'viewer'),
      isAuthenticated: true,
    })

    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>
    )

    // Viewer (Pimpinan Daerah) should see non-technical executive pages, never Admin/Operator CRUD pages
    expect(screen.queryByText('Pengolahan Data')).not.toBeInTheDocument()
    expect(screen.queryByText('Kategori')).not.toBeInTheDocument()
    expect(screen.queryByText('Pengguna')).not.toBeInTheDocument()
    expect(screen.queryByText('Log Sistem')).not.toBeInTheDocument()
    expect(screen.getAllByText('Dashboard')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Analisis Daerah')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Data Wilayah')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Wawasan')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Rekomendasi')[0]).toBeInTheDocument()
    expect(screen.getAllByText('Arsip Laporan')[0]).toBeInTheDocument()
    expect(screen.queryByText(/Riwayat/i)).not.toBeInTheDocument()

    // Ensure Viewer sidebar order matches Admin order
    const orderedLabels = Array.from(document.querySelectorAll('aside a')).map((a) => a.textContent.trim())
    expect(orderedLabels).toEqual([
      'Dashboard',
      'Analisis Daerah',
      'Data Wilayah',
      'Wawasan',
      'Rekomendasi',
      'Arsip Laporan',
    ])
  })

  it('renders SI TUAH Blue/White Sidebar with 2 executive groups and soft blue active accent for viewer (without PORTAL PIMPINAN badge)', () => {
    useAuthStore.setState({
      user: MOCK_USERS.find((u) => u.role === 'viewer'),
      isAuthenticated: true,
    })

    const { container } = render(
      <MemoryRouter initialEntries={['/rekomendasi']}>
        <Sidebar />
      </MemoryRouter>
    )

    const sidebarPanel = container.querySelector('aside > div > div')
    expect(sidebarPanel).toHaveClass('bg-white')
    expect(sidebarPanel).toHaveClass('border-r')
    expect(sidebarPanel).toHaveClass('border-gray-200')
    expect(sidebarPanel).not.toHaveClass('bg-[#0F2744]')

    expect(screen.queryByText('PORTAL PIMPINAN')).not.toBeInTheDocument()

    expect(screen.getAllByText('IKHTISAR PIMPINAN')[0]).toBeInTheDocument()
    expect(screen.getAllByText('DATA & LAPORAN')[0]).toBeInTheDocument()

    const activeLink = screen.getAllByRole('link', { name: 'Rekomendasi' })[0]
    expect(activeLink).toHaveClass('bg-[#EBF3FC]')
    expect(activeLink).toHaveClass('text-primary')
    expect(activeLink).not.toHaveClass('border-amber-400')

    const inactiveLink = screen.getAllByRole('link', { name: 'Data Wilayah' })[0]
    expect(inactiveLink).toHaveClass('text-gray-600')
  })
})
