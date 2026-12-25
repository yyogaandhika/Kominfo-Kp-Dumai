import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { UsersPage } from '@/features/admin/UsersPage'
import { useAuthStore } from '@/store/useAuthStore'
import { MOCK_USERS } from '@/mocks/mockData'
import { usersApi } from '@/api'

describe('UsersPage (Admin User Management)', () => {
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
  })

  it('renders header, add user button, search input, and role tabs', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <UsersPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    expect(screen.getByText('Manajemen Pengguna')).toBeInTheDocument()
    expect(screen.getByText('Tambah Pengguna')).toBeInTheDocument()
    expect(
      screen.getByPlaceholderText('Cari nama, email, atau instansi...')
    ).toBeInTheDocument()
    expect(screen.getByText('Semua')).toBeInTheDocument()
    expect(screen.getByText('Admin')).toBeInTheDocument()
    expect(screen.getByText('Operator')).toBeInTheDocument()
    expect(screen.getByText('Viewer')).toBeInTheDocument()
  })

  it('loads and displays user cards from API', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <UsersPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText('Admin SI TUAH')).toBeInTheDocument()
      expect(screen.getByText('Operator Bappeda')).toBeInTheDocument()
      expect(screen.getByText('Pimpinan Daerah')).toBeInTheDocument()
    })
  })

  it('opens add user modal when clicking Tambah Pengguna', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <UsersPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    const addButton = screen.getByText('Tambah Pengguna')
    fireEvent.click(addButton)

    expect(screen.getByText('Tambah Pengguna Baru')).toBeInTheDocument()
    expect(screen.getByLabelText(/Unggah Foto Profil/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Nama Lengkap & Gelar/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Email Instansi Kedinasan/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Hak Akses \(Role\)/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Instansi \/ OPD/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Jabatan Kedinasan/i)).toBeInTheDocument()
  })

  it('displays uploaded custom photo or formal initials instead of dicebear cartoon', async () => {
    const dataImg =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII='
    vi.spyOn(usersApi, 'getAll').mockResolvedValue({
      count: 2,
      results: [
        { ...MOCK_USERS[0], avatar: dataImg },
        { ...MOCK_USERS[1], avatar: '' },
      ],
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <UsersPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      const uploadedImg = screen.getByAltText('Admin SI TUAH')
      expect(uploadedImg).toHaveAttribute('src', dataImg)
      expect(screen.getByLabelText('Inisial Operator Bappeda')).toHaveTextContent('OB')
    })
    vi.restoreAllMocks()
  })

  it('shows locked status badge and recovers locked user when Admin clicks Pulihkan Akun', async () => {
    const lockedOperator = {
      ...MOCK_USERS[1],
      is_locked: true,
      failed_login_attempts: 3,
      max_login_attempts: 3,
    }
    vi.spyOn(usersApi, 'getAll').mockResolvedValue({
      count: 2,
      results: [MOCK_USERS[0], lockedOperator],
    })
    const unlockSpy = vi.spyOn(usersApi, 'unlock').mockResolvedValue({
      ...lockedOperator,
      is_locked: false,
      failed_login_attempts: 0,
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <UsersPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText('Dibekukan 24 Jam')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Pulihkan Akun/i }))

    await waitFor(() => {
      expect(unlockSpy).toHaveBeenCalledWith(lockedOperator.id)
    })
    vi.restoreAllMocks()
  })

  it('highlights password reset requests and opens UserModal with reset guidance', async () => {
    vi.spyOn(usersApi, 'getAll').mockResolvedValue({
      count: 2,
      results: [
        MOCK_USERS[0],
        {
          ...MOCK_USERS[1],
          password_reset_requested: true,
          password_reset_note: 'Lupa kata sandi saat login',
        },
      ],
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <UsersPage />
        </MemoryRouter>
      </QueryClientProvider>
    )

    await waitFor(() => {
      expect(screen.getByText('Minta Reset Sandi')).toBeInTheDocument()
      expect(screen.getByText(/Catatan: Lupa kata sandi saat login/i)).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /Reset Kata Sandi/i }))
    expect(screen.getByText(/Akun ini mengajukan pemulihan kata sandi/i)).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})
