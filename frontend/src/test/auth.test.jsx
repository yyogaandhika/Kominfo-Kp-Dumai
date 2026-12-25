import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { LoginPage } from '@/features/auth/LoginPage'
import { useAuthStore } from '@/store/useAuthStore'

describe('LoginPage and Auth flow', () => {
  beforeEach(() => {
    localStorage.clear()
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      error: null,
      loginMeta: null,
      isLoading: false,
    })
  })

  it('renders login form cleanly with empty inputs and no mock credentials box', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    )

    expect(screen.getByText('Login SI TUAH')).toBeInTheDocument()
    expect(screen.getByText('Sistem Informasi Terpadu untuk Analitik dan Hasil')).toBeInTheDocument()

    const emailInput = screen.getByLabelText(/^EMAIL$/i)
    const passwordInput = screen.getByLabelText(/^PASSWORD$/i)
    expect(emailInput.value).toBe('')
    expect(passwordInput.value).toBe('')
    expect(screen.getByRole('button', { name: /LOGIN/i })).toBeInTheDocument()
    expect(screen.queryByText(/Akun Mock untuk Pengujian/i)).not.toBeInTheDocument()
  })

  it('toggles password visibility with eye icon', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    )

    const passwordInput = screen.getByLabelText(/^PASSWORD$/i)
    expect(passwordInput).toHaveAttribute('type', 'password')

    const toggleButton = screen.getByLabelText(/Lihat password/i)
    fireEvent.click(toggleButton)

    expect(passwordInput).toHaveAttribute('type', 'text')
  })

  it('displays account lock banner when store reports 24h freeze', () => {
    useAuthStore.setState({
      user: null,
      isAuthenticated: false,
      error: 'Password salah ke-3 kalinya. Akun dibekukan selama 1 hari (24 jam).',
      loginMeta: {
        code: 'account_locked',
        locked: true,
        cooldown: false,
        failedAttempts: 3,
        maxAttempts: 3,
        remainingAttempts: 0,
        retryAfterSeconds: 86400,
      },
      isLoading: false,
    })

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    )

    expect(
      screen.getByText(/Password salah ke-3 kalinya\. Akun dibekukan selama 1 hari \(24 jam\)\./i)
    ).toBeInTheDocument()
  })

  it('opens admin-assisted forgot password modal and submits request', async () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: /Lupa Kata Sandi\?/i }))
    expect(screen.getByText('Ajukan Pemulihan Kata Sandi')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/Email Terdaftar/i), {
      target: { value: 'operator@dumai.go.id' },
    })
    fireEvent.change(screen.getByLabelText(/Catatan untuk Admin/i), {
      target: { value: 'Lupa password laptop baru' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Kirim Permintaan ke Admin/i }))

    await waitFor(() => {
      expect(
        screen.getAllByText(
          /Permintaan pemulihan kata sandi telah dicatat dan diteruskan ke Administrator/i
        ).length
      ).toBeGreaterThanOrEqual(1)
    })
  })
})
