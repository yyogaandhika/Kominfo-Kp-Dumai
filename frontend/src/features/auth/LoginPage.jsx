import { useState, useEffect } from 'react'
import { useNavigate, useLocation, Link } from 'react-router-dom'
import { Eye, EyeOff, ArrowRight, ArrowLeft, AlertCircle, ShieldAlert, Clock } from 'lucide-react'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { authApi } from '@/api/auth'
import { DumaiLogo } from '@/components/layout/DumaiBrand'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { ToastContainer } from '@/components/ui/Toast'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validateLoginForm(values) {
  const nextErrors = {}
  const email = String(values.email || '')
  const password = String(values.password || '')

  if (!email.length) {
    nextErrors.email = 'Email wajib diisi'
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    nextErrors.email = 'Format email tidak valid'
  }

  if (!password.length) {
    nextErrors.password = 'Kata sandi wajib diisi'
  }

  return nextErrors
}

function formatCountdown(totalSeconds) {
  const secs = Math.max(0, Math.floor(totalSeconds || 0))
  const hours = Math.floor(secs / 3600)
  const minutes = Math.floor((secs % 3600) / 60)
  const remSeconds = secs % 60
  if (hours > 0) {
    return `${hours}j ${String(minutes).padStart(2, '0')}m ${String(remSeconds).padStart(2, '0')}d`
  }
  return `${String(minutes).padStart(2, '0')}:${String(remSeconds).padStart(2, '0')}`
}

export function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [forgotModalOpen, setForgotModalOpen] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotNote, setForgotNote] = useState('')
  const [forgotSubmitting, setForgotSubmitting] = useState(false)
  const [forgotMessage, setForgotMessage] = useState('')
  const [forgotError, setForgotError] = useState('')
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [blockedEmail, setBlockedEmail] = useState('')

  const { user, isAuthenticated, login, isLoggingIn, error, loginMeta, clearError } = useAuthStore()
  const { addToast } = useUIStore()
  const navigate = useNavigate()
  const location = useLocation()

  const from = location.state?.from?.pathname || '/'

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(from, { replace: true })
    }
  }, [isAuthenticated, user, navigate, from])

  useEffect(() => {
    if (!loginMeta?.retryAfterSeconds) {
      setRemainingSeconds(0)
      return undefined
    }
    const initial = Math.max(0, Math.ceil(loginMeta.retryAfterSeconds))
    setRemainingSeconds(initial)

    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [loginMeta])

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})

  const watchedEmail = email.trim().toLowerCase()
  const isSameBlockedEmail = Boolean(blockedEmail && watchedEmail === blockedEmail)
  const isAccountLocked = Boolean(isSameBlockedEmail && loginMeta?.locked && remainingSeconds > 0)
  const isInCooldown = Boolean(isSameBlockedEmail && loginMeta?.cooldown && remainingSeconds > 0)
  const isLoginTemporarilyBlocked = isAccountLocked || isInCooldown

  const handleFormSubmit = async (e) => {
    e.preventDefault()
    const validationErrors = validateLoginForm({ email, password })
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length > 0) return

    const normalizedEmail = email.trim().toLowerCase()
    clearError()
    const result = await login(email, password)
    if (result.success) {
      setBlockedEmail('')
      setRemainingSeconds(0)
      addToast({
        type: 'success',
        title: 'Login Berhasil',
        message: `Selamat datang, ${result.user?.name || 'Pengguna'}.`,
      })
      navigate(from, { replace: true })
    } else {
      if (result.meta?.locked || result.meta?.cooldown) {
        setBlockedEmail(normalizedEmail)
      }
      addToast({
        type: 'danger',
        title: 'Login Gagal',
        message: result.error || 'Periksa kembali email dan kata sandi Anda.',
      })
    }
  }

  const handleCloseForgotModal = () => {
    setForgotModalOpen(false)
    setForgotNote('')
    setForgotMessage('')
    setForgotError('')
    setForgotSubmitting(false)
  }

  const handleForgotPassword = async (e) => {
    e.preventDefault()
    const trimmedEmail = forgotEmail.trim()
    setForgotMessage('')
    setForgotError('')
    if (!trimmedEmail) {
      setForgotError('Email dinas wajib diisi.')
      return
    }
    setForgotSubmitting(true)
    try {
      const res = await authApi.forgotPassword({
        email: trimmedEmail,
        note: forgotNote.trim(),
      })
      const successText =
        res?.detail ||
        'Permintaan pemulihan kata sandi telah dicatat dan diteruskan ke Administrator Diskominfo Kota Dumai.'
      setForgotMessage(successText)
      setForgotNote('')
      addToast({
        type: 'success',
        title: 'Permintaan Terkirim ke Admin',
        message: successText,
      })
    } catch (err) {
      const errText =
        err?.response?.data?.detail ||
        'Gagal mengirim permintaan pemulihan kata sandi. Silakan coba beberapa saat lagi.'
      setForgotError(errText)
      addToast({
        type: 'danger',
        title: 'Gagal Mengirim Permintaan',
        message: errText,
      })
    } finally {
      setForgotSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-surface-bg flex flex-col justify-center items-center p-4 relative">
      {/* Background soft ambient accents */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-4xl h-72 bg-gradient-to-b from-blue-100/50 to-transparent pointer-events-none" />

      {/* Main Login Card */}
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-gray-100 p-8 sm:p-10 relative z-10">
        {/* Top Logo & Title */}
        <div className="flex flex-col items-center text-center mb-8">
          <DumaiLogo className="w-16 h-16 mb-4" />
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Login SI TUAH</h1>
          <p className="text-xs text-gray-500 mt-1 max-w-xs leading-relaxed">
            Sistem Informasi Terpadu untuk Analitik dan Hasil
          </p>
          <div className="mt-1 text-xs font-medium text-primary">
            Pemerintah Kota Dumai
          </div>
        </div>

        {/* Global Error / Lockout Banner */}
        {error && (
          <div
            className={`mb-6 p-3.5 rounded-xl border text-xs flex items-start gap-2.5 animate-in fade-in ${
              loginMeta?.locked
                ? 'bg-red-50 border-red-300 text-red-800'
                : isInCooldown
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
            }`}
          >
            {loginMeta?.locked ? (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            ) : isInCooldown ? (
              <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 space-y-1">
              <p className="leading-snug font-medium">{error}</p>
              {isSameBlockedEmail && remainingSeconds > 0 && (
                <p className="text-[11px] font-semibold">
                  {loginMeta?.locked
                    ? `Pembekuan berakhir dalam: ${formatCountdown(remainingSeconds)}`
                    : `Coba kembali dalam: ${formatCountdown(remainingSeconds)}`}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleFormSubmit} noValidate className="space-y-5">
          {/* Email Field */}
          <div>
            <label className="form-label" htmlFor="email-input">
              Email
            </label>
            <input
              id="email-input"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="nama@dumai.go.id"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (errors.email) setErrors((prev) => ({ ...prev, email: '' }))
              }}
              className={`form-input ${errors.email ? 'border-rose-400 focus:ring-rose-200 focus:border-rose-500' : ''}`}
            />
            {errors.email && (
              <p className="text-[11px] text-rose-600 mt-1 font-medium">{errors.email}</p>
            )}
          </div>

          {/* Password Field */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="form-label mb-0" htmlFor="password-input">
                Password
              </label>
              <button
                type="button"
                onClick={() => setForgotModalOpen(true)}
                className="text-xs text-primary hover:underline font-medium"
              >
                Lupa Kata Sandi?
              </button>
            </div>
            <div className="relative">
              <input
                id="password-input"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (errors.password) setErrors((prev) => ({ ...prev, password: '' }))
                }}
                className={`form-input pr-11 ${errors.password ? 'border-rose-400 focus:ring-rose-200 focus:border-rose-500' : ''}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-md text-gray-500 hover:text-gray-700 hover:bg-gray-100/70 transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {errors.password && (
              <p className="text-[11px] text-rose-600 mt-1 font-medium">{errors.password}</p>
            )}
          </div>

          {/* Submit Button */}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={isLoggingIn}
            disabled={isLoginTemporarilyBlocked}
            rightIcon={ArrowRight}
            className="py-3 mt-2 text-sm font-semibold rounded-xl bg-primary hover:bg-primary-600 shadow-md shadow-primary/20 disabled:opacity-60"
          >
            {isAccountLocked
              ? `Akun Dibekukan (${formatCountdown(remainingSeconds)})`
              : isInCooldown
                ? `Tunggu ${formatCountdown(remainingSeconds)}`
                : 'Login'}
          </Button>
        </form>

        {/* Back Link */}
        <div className="mt-6 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Beranda</span>
          </Link>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {forgotModalOpen && (
      <Modal
        isOpen={forgotModalOpen}
        onClose={handleCloseForgotModal}
        title="Ajukan Pemulihan Kata Sandi"
        description="Masukkan email dinas Anda untuk mengirim permintaan pengaturan ulang kata sandi ke Administrator Diskominfo Kota Dumai."
      >
        <form onSubmit={handleForgotPassword} className="space-y-4">
          <div>
            <label className="form-label" htmlFor="forgot-email">
              Email Terdaftar <span className="text-rose-500">*</span>
            </label>
            <input
              id="forgot-email"
              type="email"
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="nama@dumai.go.id"
              required
              disabled={forgotSubmitting}
              className="form-input"
            />
          </div>

          <div>
            <label className="form-label" htmlFor="forgot-note">
              Catatan untuk Admin <span className="font-normal text-gray-400">(opsional)</span>
            </label>
            <input
              id="forgot-note"
              type="text"
              maxLength={255}
              value={forgotNote}
              onChange={(e) => setForgotNote(e.target.value)}
              placeholder="Contoh: Lupa kata sandi saat login di perangkat baru"
              disabled={forgotSubmitting}
              className="form-input"
            />
          </div>

          {forgotError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
              {forgotError}
            </div>
          )}

          {forgotMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg space-y-1">
              <p className="font-medium">{forgotMessage}</p>
              <p className="text-[11px] text-emerald-700">
                Administrator akan meninjau pengajuan Anda di menu Manajemen Pengguna dan menetapkan kata sandi sementara baru.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCloseForgotModal}
              disabled={forgotSubmitting}
            >
              Tutup
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={forgotSubmitting}
              disabled={forgotSubmitting}
            >
              Kirim Permintaan ke Admin
            </Button>
          </div>
        </form>
      </Modal>
      )}

      {/* Footer info */}
      <p className="mt-8 text-xs text-gray-600 text-center relative z-10">
        © {new Date().getFullYear()} Dinas Komunikasi, Informatika, Statistik dan Persandian Kota Dumai
      </p>

      <ToastContainer />
    </main>
  )
}
