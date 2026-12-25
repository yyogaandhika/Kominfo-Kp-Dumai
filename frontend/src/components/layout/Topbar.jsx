import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, LogOut, Loader2, ChevronDown, Menu, CheckCheck, Clock, ArrowRight, KeyRound, Eye, EyeOff, Calendar } from 'lucide-react'
import { activityApi, analysisApi, authApi } from '@/api'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { DumaiLogo } from './DumaiBrand'
import { GlobalSearch } from './GlobalSearch'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { cn } from '@/utils/cn'
import {
  formatEnumLabel,
  getUserInitials,
  humanizeText,
  isCustomAvatarUrl,
} from '@/utils/displayText'

function getJakartaDateKey() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date())
    const y = parts.find((p) => p.type === 'year')?.value
    const m = parts.find((p) => p.type === 'month')?.value
    const d = parts.find((p) => p.type === 'day')?.value
    if (y && m && d) return `${y}-${m}-${d}`
  } catch {
    // Fallback ke tanggal lokal browser
  }
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function getStoragePrefix(userId) {
  return `si_tuah_notif_read:${userId || 'anon'}:`
}

function loadReadNotificationIds(userId, dayKey) {
  if (typeof window === 'undefined' || !window.localStorage) return []
  const prefix = getStoragePrefix(userId)
  const targetKey = `${prefix}${dayKey}`
  try {
    // Bersihkan penanda baca dari hari-hari sebelumnya agar reset harian berjalan bersih
    const staleKeys = []
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key && key.startsWith(prefix) && key !== targetKey) {
        staleKeys.push(key)
      }
    }
    staleKeys.forEach((key) => window.localStorage.removeItem(key))

    const raw = window.localStorage.getItem(targetKey)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    return []
  }
}

export function Topbar() {
  const { user, logout } = useAuthStore()
  const { sidebarOpen, toggleSidebar, addToast, globalYear, setGlobalYear, availableYears, setAvailableYears } = useUIStore()
  const queryClient = useQueryClient()
  const role = user?.role || 'viewer'
  const isViewer = role === 'viewer'
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [passwordModalOpen, setPasswordModalOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [isSavingPassword, setIsSavingPassword] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [todayKey, setTodayKey] = useState(() => getJakartaDateKey())
  const [readIds, setReadIds] = useState(() => loadReadNotificationIds(user?.id, getJakartaDateKey()))
  const [idleReady, setIdleReady] = useState(
    () => typeof window === 'undefined' || typeof window.requestIdleCallback !== 'function'
  )
  const dropdownRef = useRef(null)
  const notifRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => {
    if (idleReady || typeof window === 'undefined' || typeof window.requestIdleCallback !== 'function') {
      return undefined
    }
    const handle = window.requestIdleCallback(() => setIdleReady(true), { timeout: 1500 })
    return () => {
      if (typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(handle)
      }
    }
  }, [idleReady])

  useEffect(() => {
    setAvatarFailed(false)
  }, [user?.avatar])

  const notificationsQuery = useQuery({
    queryKey: ['activity-logs', 'HARI INI', todayKey],
    queryFn: () => activityApi.getLogs({ dateGroup: 'HARI INI' }),
    enabled: Boolean((idleReady || notifOpen) && user && !isViewer),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  })

  const metadataQuery = useQuery({
    queryKey: ['global-year-metadata'],
    queryFn: () => analysisApi?.getMetadataV1?.(),
    enabled: Boolean(idleReady && user && typeof analysisApi?.getMetadataV1 === 'function'),
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnMount: false,
    retry: false,
  })

  useEffect(() => {
    const yrs = metadataQuery.data?.tahun_tersedia
    if (Array.isArray(yrs) && yrs.length > 0) {
      setAvailableYears(yrs)
    }
  }, [metadataQuery.data, setAvailableYears])

  const activeDayKey = notificationsQuery.data?.today || todayKey

  // Deteksi pergantian hari otomatis tanpa perlu refresh halaman
  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentDay = getJakartaDateKey()
      if (currentDay !== todayKey) {
        setTodayKey(currentDay)
      }
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [todayKey])

  // Sinkronkan status dibaca saat user atau tanggal aktif berubah
  useEffect(() => {
    setReadIds(loadReadNotificationIds(user?.id, activeDayKey))
  }, [user?.id, activeDayKey])

  const todayNotifications = useMemo(() => {
    const items = notificationsQuery.data?.results || []
    return items.filter((item) => item.dateGroup === 'HARI INI')
  }, [notificationsQuery.data?.results])

  const readIdSet = useMemo(() => new Set(readIds), [readIds])

  const unreadCount = useMemo(
    () => todayNotifications.filter((item) => !readIdSet.has(String(item.id))).length,
    [todayNotifications, readIdSet]
  )

  const persistReadIds = useCallback(
    (nextSet) => {
      const list = Array.from(nextSet)
      setReadIds(list)
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(`${getStoragePrefix(user?.id)}${activeDayKey}`, JSON.stringify(list))
        } catch {
          // Abaikan kegagalan kuota penyimpanan browser
        }
      }
    },
    [user?.id, activeDayKey]
  )

  const handleMarkAllRead = () => {
    if (todayNotifications.length === 0) return
    const next = new Set(readIdSet)
    todayNotifications.forEach((item) => next.add(String(item.id)))
    persistReadIds(next)
    addToast({
      type: 'success',
      title: 'Notifikasi Ditandai Dibaca',
      message: `${todayNotifications.length} notifikasi hari ini telah ditandai sudah dibaca.`,
    })
  }

  const handleNotificationClick = (item) => {
    const next = new Set(readIdSet)
    next.add(String(item.id))
    persistReadIds(next)
    setNotifOpen(false)
    navigate('/riwayat')
  }

  const handleToggleNotif = () => {
    const latestDay = getJakartaDateKey()
    if (latestDay !== todayKey) {
      setTodayKey(latestDay)
    }
    const nextOpen = !notifOpen
    setNotifOpen(nextOpen)
    if (nextOpen && user && !isViewer) {
      notificationsQuery.refetch()
    }
  }

  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false)
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = async () => {
    if (isLoggingOut) return
    setIsLoggingOut(true)
    try {
      await logout()
      setDropdownOpen(false)
      addToast({
        type: 'success',
        title: 'Berhasil Keluar',
        message: 'Sesi Anda telah diakhiri dengan aman.',
      })
      navigate('/login')
    } catch {
      addToast({
        type: 'danger',
        title: 'Gagal Keluar',
        message: 'Terjadi kendala saat mengakhiri sesi. Silakan coba kembali.',
      })
    } finally {
      setIsLoggingOut(false)
    }
  }

  const roleLabels = {
    admin: 'Administrator',
    operator: 'Operator Bappeda',
    viewer: 'Pimpinan Daerah',
  }

  const hasCustomAvatar = isCustomAvatarUrl(user?.avatar) && !avatarFailed
  const userInitials = getUserInitials(user?.name, user?.role)

  const handleOpenPasswordModal = () => {
    setDropdownOpen(false)
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setShowPasswords(false)
    setPasswordError('')
    setPasswordModalOpen(true)
  }

  const handleClosePasswordModal = () => {
    if (isSavingPassword) return
    setPasswordModalOpen(false)
    setPasswordError('')
  }

  const handleSubmitPasswordChange = async (e) => {
    e.preventDefault()
    setPasswordError('')
    if (!currentPassword) {
      setPasswordError('Kata sandi saat ini wajib diisi.')
      return
    }
    if (newPassword.length < 6) {
      setPasswordError('Kata sandi baru minimal 6 karakter.')
      return
    }
    if (newPassword === currentPassword) {
      setPasswordError('Kata sandi baru harus berbeda dari kata sandi saat ini.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Konfirmasi kata sandi baru tidak cocok.')
      return
    }

    setIsSavingPassword(true)
    try {
      const res = await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      })
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] })
      setPasswordModalOpen(false)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      addToast({
        type: 'success',
        title: 'Kata Sandi Diperbarui',
        message: res?.detail || 'Kata sandi akun Anda berhasil diperbarui.',
      })
    } catch (err) {
      const msg =
        err?.response?.data?.detail ||
        'Gagal memperbarui kata sandi. Periksa kembali kata sandi saat ini.'
      setPasswordError(msg)
      addToast({
        type: 'danger',
        title: 'Gagal Mengubah Kata Sandi',
        message: msg,
      })
    } finally {
      setIsSavingPassword(false)
    }
  }

  return (
    <header className="sticky top-0 z-30 h-16 flex items-center justify-between px-4 lg:px-6 bg-primary text-white shadow-md">
      {/* Left: Sidebar toggle button & Brand Logo */}
      <div className="flex items-center gap-3 lg:gap-4">
        <button
          onClick={toggleSidebar}
          aria-label={sidebarOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
          title={sidebarOpen ? 'Tutup Menu Navigasi' : 'Buka Menu Navigasi'}
          className={cn(
            'p-2 rounded-xl transition-all duration-200 select-none flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40',
            sidebarOpen
              ? 'bg-white/20 text-white shadow-inner ring-1 ring-white/25'
              : 'bg-white/10 text-white hover:bg-white/20 hover:scale-105 active:scale-95'
          )}
        >
          <Menu className="w-5 h-5 transition-transform duration-200" />
        </button>

        {/* SI TUAH Brand */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <DumaiLogo
            variant="white"
            className="w-9 h-9 transition-transform duration-200 group-hover:scale-105"
          />
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-bold tracking-tight text-base sm:text-lg leading-none text-white">
                SI TUAH
              </span>
            </div>
            <span
              className={cn(
                'font-normal leading-tight hidden md:inline-block mt-0.5 text-white/85',
                isViewer ? 'text-xs' : 'text-[11px]'
              )}
            >
              Kota Dumai · Sistem Informasi Terpadu
            </span>
          </div>
        </Link>
      </div>

      {/* Center: Global Search Bar */}
      <GlobalSearch />

      {/* Right: Global Year, Notifications & User Profile Menu */}
      <div className="flex items-center gap-2 lg:gap-3">
        {/* Global Year Selector */}
        <div
          className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 transition-colors border bg-white/15 hover:bg-white/20 border-white/20"
          title="Pilih tahun data untuk seluruh halaman"
        >
          <Calendar className="w-3.5 h-3.5 shrink-0 text-white/90" />
          <label
            htmlFor="global-year-select"
            className={cn(
              'font-medium hidden md:inline text-white/85',
              isViewer ? 'text-xs' : 'text-[11px]'
            )}
          >
            Tahun:
          </label>
          <select
            id="global-year-select"
            aria-label="Pilih Tahun Global"
            value={globalYear}
            onChange={(e) => setGlobalYear(e.target.value)}
            className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer pr-0.5 text-white [&>option]:text-gray-900 [&>option]:bg-white"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        {/* Notification Bell */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={handleToggleNotif}
            aria-label="Notifikasi sistem"
            aria-expanded={notifOpen}
            className="relative p-2 rounded-full transition-colors text-white/90 hover:text-white hover:bg-white/10"
          >
            <Bell className="w-5 h-5" />
            {!isViewer && unreadCount > 0 && (
              <span
                data-testid="notif-badge"
                className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-bold border-2 border-primary rounded-full flex items-center justify-center leading-none"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && isViewer && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-50 text-gray-800 animate-in fade-in slide-in-from-top-1">
              <div className="px-4 py-3 border-b border-gray-100 bg-slate-50/80">
                <span className="text-xs font-semibold text-primary block">
                  Ringkasan Pembaruan
                </span>
                <span className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  Ringkasan resmi Pemerintah Kota Dumai
                </span>
              </div>
              <div className="p-4 text-xs text-slate-600 leading-relaxed space-y-2">
                <p>
                  Log aktivitas teknis operasional tidak ditampilkan pada tampilan ini.
                </p>
                <p className="text-slate-500">
                  Pembaruan indikator kemiskinan dan dokumen resmi tersedia langsung pada menu Arsip Laporan dan Rekomendasi.
                </p>
              </div>
              <div className="px-4 py-2.5 border-t border-gray-100 bg-slate-50/80 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false)
                    navigate('/laporan')
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  Arsip Laporan <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false)
                    navigate('/rekomendasi')
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  Rekomendasi <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {notifOpen && !isViewer && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-50 text-gray-800 animate-in fade-in slide-in-from-top-1">
              <div className="px-4 py-2.5 border-b border-gray-100 flex items-center justify-between gap-2 bg-slate-50/70">
                <div>
                  <span className="text-xs font-semibold text-gray-900 block">Notifikasi Terkini</span>
                  <span className="text-[10px] text-gray-500 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-gray-400" />
                    Hari ini · Diperbarui otomatis setiap hari
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={unreadCount === 0}
                  className={`inline-flex items-center gap-1 text-[10px] font-medium transition-colors ${
                    unreadCount > 0
                      ? 'text-primary hover:underline cursor-pointer'
                      : 'text-gray-400 cursor-default'
                  }`}
                >
                  <CheckCheck className="w-3 h-3" />
                  Tandai dibaca
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-gray-100">
                {notificationsQuery.isLoading ? (
                  <div className="p-4 text-center text-xs text-gray-500">
                    Memuat aktivitas hari ini...
                  </div>
                ) : notificationsQuery.isError ? (
                  <div className="p-4 text-center text-xs text-rose-600">
                    Gagal memuat notifikasi hari ini.
                  </div>
                ) : todayNotifications.length === 0 ? (
                  <div className="p-5 text-center text-xs text-gray-500">
                    <p className="font-medium text-gray-700">Belum ada aktivitas hari ini</p>
                    <p className="text-[11px] text-gray-400 mt-1">
                      Riwayat notifikasi direset otomatis setiap pergantian hari.
                    </p>
                  </div>
                ) : (
                  todayNotifications.map((item) => {
                    const isUnread = !readIdSet.has(String(item.id))
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNotificationClick(item)}
                        className={`w-full text-left p-3 hover:bg-slate-50 transition-colors text-xs flex items-start gap-2.5 ${
                          isUnread ? 'bg-blue-50/40' : 'bg-white'
                        }`}
                      >
                        <span
                          className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                            isUnread ? 'bg-primary' : 'bg-gray-200'
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="text-[10px] font-semibold tracking-wide text-primary bg-primary/10 px-1.5 py-0.5 rounded">
                              {formatEnumLabel(item.module || 'Sistem')}
                            </span>
                            <span className="text-[10px] text-gray-400 shrink-0">
                              {item.time || 'Hari ini'}
                            </span>
                          </div>
                          <p className="font-medium text-gray-800 leading-snug">
                            <span className="font-semibold">{item.user}</span> {humanizeText(item.action)}
                          </p>
                          {item.target && (
                            <p className="text-[11px] text-gray-500 mt-0.5 truncate">
                              {humanizeText(item.target)}
                            </p>
                          )}
                        </div>
                      </button>
                    )
                  })
                )}
              </div>

              <div className="px-4 py-2 border-t border-gray-100 bg-slate-50/70 flex items-center justify-between">
                <span className="text-[10px] text-gray-500">
                  {todayNotifications.length} aktivitas hari ini
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false)
                    navigate('/riwayat')
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                >
                  Lihat Semua Riwayat <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* User Profile Pill & Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(!dropdownOpen)}
            className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full transition-colors text-left hover:bg-white/10"
          >
            {hasCustomAvatar ? (
              <img
                src={user.avatar}
                alt={user?.name || 'Foto Profil Pengguna'}
                width={32}
                height={32}
                decoding="async"
                onError={() => setAvatarFailed(true)}
                className="w-8 h-8 rounded-full border border-white/30 object-cover bg-white shrink-0"
              />
            ) : (
              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-full border text-xs font-bold flex items-center justify-center shrink-0 select-none bg-white/20 border-white/30 text-white"
              >
                {userInitials}
              </span>
            )}
            <div className="hidden md:flex flex-col">
              <span className="text-xs font-semibold leading-tight text-white">
                {user?.name || (isViewer ? 'Pimpinan Daerah' : 'Admin SI TUAH')}
              </span>
              <span
                className={cn(
                  'leading-tight',
                  isViewer
                    ? 'text-xs text-white/80'
                    : 'text-[10px] text-white/70 capitalize leading-none'
                )}
              >
                {roleLabels[user?.role] || user?.role || 'Pengguna'}
              </span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 ml-0.5 hidden sm:block text-white/70" />
          </button>

          {dropdownOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-gray-100 py-2 z-50 text-gray-800 animate-in fade-in slide-in-from-top-1">
              <div className="px-4 py-3 border-b border-gray-100">
                <p className="text-xs font-semibold text-gray-900">
                  {user?.name || (isViewer ? 'Pimpinan Daerah' : 'Admin SI TUAH')}
                </p>
                <p className={cn('text-gray-500 truncate', isViewer ? 'text-xs' : 'text-[11px]')}>
                  {user?.email}
                </p>
                <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                  {isViewer ? (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                      {roleLabels[user?.role] || 'Pimpinan Daerah'}
                    </span>
                  ) : (
                    <Badge variant="info" size="sm">
                      {roleLabels[user?.role] || formatEnumLabel(user?.role) || 'Pengguna'}
                    </Badge>
                  )}
                  <span className={cn('text-gray-500', isViewer ? 'text-xs' : 'text-[10px] text-gray-400')}>
                    {user?.instansi || 'Kota Dumai'}
                  </span>
                </div>
              </div>

              <div className="p-1 space-y-0.5">
                <button
                  type="button"
                  onClick={handleOpenPasswordModal}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 hover:text-primary rounded-lg transition-colors"
                >
                  <KeyRound className="w-4 h-4 text-gray-500" />
                  Ubah Kata Sandi
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-60 disabled:cursor-not-allowed rounded-lg transition-colors"
                >
                  {isLoggingOut ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <LogOut className="w-4 h-4" />
                  )}
                  {isLoggingOut ? 'Mengakhiri Sesi...' : 'Keluar dari Sistem'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Ubah Kata Sandi Mandiri */}
      {passwordModalOpen && (
      <Modal
        isOpen={passwordModalOpen}
        onClose={handleClosePasswordModal}
        title="Ubah Kata Sandi Saya"
        description="Perbarui kata sandi akun Anda tanpa perlu menghubungi administrator."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmitPasswordChange} className="space-y-4">
          <div className="flex items-center justify-between text-xs text-gray-500 bg-slate-50 border border-gray-200 rounded-lg px-3 py-2">
            <span className="truncate font-medium text-gray-700">{user?.email || user?.name}</span>
            <button
              type="button"
              onClick={() => setShowPasswords((prev) => !prev)}
              className="inline-flex items-center gap-1 hover:underline font-medium shrink-0 ml-2 text-primary"
            >
              {showPasswords ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  Sembunyikan
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  Lihat sandi
                </>
              )}
            </button>
          </div>

          <div>
            <label className="form-label" htmlFor="self-current-password">
              Kata Sandi Saat Ini <span className="text-rose-500">*</span>
            </label>
            <input
              id="self-current-password"
              type={showPasswords ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Masukkan kata sandi saat ini"
              disabled={isSavingPassword}
              className="form-input"
              required
            />
          </div>

          <div>
            <label className="form-label" htmlFor="self-new-password">
              Kata Sandi Baru <span className="text-rose-500">*</span>
            </label>
            <input
              id="self-new-password"
              type={showPasswords ? 'text' : 'password'}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              disabled={isSavingPassword}
              className="form-input"
              required
            />
          </div>

          <div>
            <label className="form-label" htmlFor="self-confirm-password">
              Konfirmasi Kata Sandi Baru <span className="text-rose-500">*</span>
            </label>
            <input
              id="self-confirm-password"
              type={showPasswords ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Ulangi kata sandi baru"
              disabled={isSavingPassword}
              className="form-input"
              required
            />
          </div>

          {passwordError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
              {passwordError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleClosePasswordModal}
              disabled={isSavingPassword}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={isSavingPassword}
              disabled={isSavingPassword}
            >
              {isSavingPassword ? 'Menyimpan...' : 'Simpan Kata Sandi'}
            </Button>
          </div>
        </form>
      </Modal>
      )}
    </header>
  )
}
