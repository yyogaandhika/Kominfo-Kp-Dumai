import React, { useEffect, useRef, useState } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { getUserInitials, isCustomAvatarUrl } from '@/utils/displayText'

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])
const MAX_RAW_AVATAR_BYTES = 5 * 1024 * 1024
const AVATAR_OUTPUT_SIZE = 256

function resizeAvatarImage(file) {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      reject(new Error('Format foto harus PNG, JPG, atau WebP.'))
      return
    }
    if (file.size > MAX_RAW_AVATAR_BYTES) {
      reject(new Error('Ukuran berkas foto maksimal 5 MB.'))
      return
    }

    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca berkas foto.'))
    reader.onload = () => {
      const dataUrl = String(reader.result || '')
      const img = new Image()
      img.onerror = () => reject(new Error('Berkas gambar tidak valid atau rusak.'))
      img.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = AVATAR_OUTPUT_SIZE
        canvas.height = AVATAR_OUTPUT_SIZE
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(dataUrl)
          return
        }
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE)

        const side = Math.min(img.width, img.height)
        const sx = Math.max(0, (img.width - side) / 2)
        const sy = Math.max(0, (img.height - side) / 2)
        ctx.drawImage(
          img,
          sx,
          sy,
          side,
          side,
          0,
          0,
          AVATAR_OUTPUT_SIZE,
          AVATAR_OUTPUT_SIZE
        )
        const output = canvas.toDataURL('image/jpeg', 0.85)
        resolve(output)
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  })
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const VALID_ROLES = new Set(['admin', 'operator', 'viewer'])

const DEFAULT_USER_VALUES = {
  name: '',
  email: '',
  role: 'operator',
  instansi: 'Diskominfo Kota Dumai',
  jabatan: 'Staf Analis Data Sektoral',
  password: '',
}

function validateUserForm(values) {
  const nextErrors = {}
  const name = String(values.name || '')
  const email = String(values.email || '')
  const instansi = String(values.instansi || '')
  const jabatan = String(values.jabatan || '')
  const password = String(values.password || '')

  if (name.length < 3) {
    nextErrors.name = 'Nama minimal 3 karakter'
  } else if (name.length > 60) {
    nextErrors.name = 'Maksimal 60 karakter'
  }

  if (!email.length) {
    nextErrors.email = 'Email wajib diisi'
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    nextErrors.email = 'Format email tidak valid'
  }

  if (!VALID_ROLES.has(values.role)) {
    nextErrors.role = 'Role tidak valid'
  }

  if (instansi.length < 2) {
    nextErrors.instansi = 'Instansi wajib diisi'
  }

  if (jabatan.length < 2) {
    nextErrors.jabatan = 'Jabatan wajib diisi'
  }

  if (password.length > 0 && password.length < 6) {
    nextErrors.password = 'Kata sandi minimal 6 karakter'
  }

  return nextErrors
}

export function UserModal({
  isOpen,
  onClose,
  onSubmit,
  initialData = null,
  isLoading = false,
}) {
  const isEditing = Boolean(initialData?.id)
  const fileInputRef = useRef(null)
  const [formValues, setFormValues] = useState(DEFAULT_USER_VALUES)
  const [errors, setErrors] = useState({})
  const [avatarData, setAvatarData] = useState('')
  const [avatarError, setAvatarError] = useState('')
  const [isProcessingAvatar, setIsProcessingAvatar] = useState(false)

  const watchedName = formValues.name
  const watchedRole = formValues.role
  const hasAvatar = isCustomAvatarUrl(avatarData)
  const initials = getUserInitials(watchedName || initialData?.name, watchedRole)

  useEffect(() => {
    setAvatarError('')
    setErrors({})
    if (initialData) {
      setFormValues({
        name: initialData.name || '',
        email: initialData.email || '',
        role: initialData.role || 'operator',
        instansi: initialData.instansi || '',
        jabatan: initialData.jabatan || '',
        password: '',
      })
      setAvatarData(isCustomAvatarUrl(initialData.avatar) ? initialData.avatar : '')
    } else {
      setFormValues(DEFAULT_USER_VALUES)
      setAvatarData('')
    }
  }, [initialData, isOpen])

  const handleFieldChange = (field) => (e) => {
    const val = e.target.value
    setFormValues((prev) => ({ ...prev, [field]: val }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }))
    }
  }

  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setAvatarError('')
    setIsProcessingAvatar(true)
    try {
      const processed = await resizeAvatarImage(file)
      setAvatarData(processed)
    } catch (err) {
      setAvatarError(err?.message || 'Gagal memproses foto profil.')
    } finally {
      setIsProcessingAvatar(false)
    }
  }

  const handleFormSubmit = (e) => {
    e.preventDefault()
    const validationErrors = validateUserForm(formValues)
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length > 0) return

    // If editing and password is empty, omit password
    const payload = { ...formValues, avatar: avatarData || '' }
    if (isEditing && !payload.password) {
      delete payload.password
    }
    onSubmit(payload)
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!isLoading) onClose()
      }}
      title={isEditing ? 'Ubah Informasi Pengguna' : 'Tambah Pengguna Baru'}
      description="Kelola data akun aparatur atau pimpinan untuk mengakses SI TUAH."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
        {/* Foto Profil */}
        <div className="flex items-center gap-4 p-3.5 rounded-xl border border-gray-200 bg-slate-50/70">
          <div className="shrink-0">
            {hasAvatar ? (
              <img
                src={avatarData}
                alt={watchedName || 'Pratinjau foto profil'}
                className="w-16 h-16 rounded-full object-cover border border-gray-200 bg-white shadow-xs"
              />
            ) : (
              <div
                aria-hidden="true"
                className="w-16 h-16 rounded-full bg-primary-50 border border-primary-200 text-primary text-lg font-bold flex items-center justify-center select-none"
              >
                {initials}
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            <p className="text-xs font-semibold text-gray-800">
              Foto Profil <span className="font-normal text-gray-400">(opsional)</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                id="user-avatar-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Unggah Foto Profil"
                onChange={handleAvatarFileChange}
                className="hidden"
              />
              <Button
                type="button"
                variant="secondary"
                size="xs"
                leftIcon={Camera}
                loading={isProcessingAvatar}
                disabled={isLoading || isProcessingAvatar}
                onClick={() => fileInputRef.current?.click()}
              >
                {hasAvatar ? 'Ganti Foto' : 'Unggah Foto'}
              </Button>
              {hasAvatar && (
                <Button
                  type="button"
                  variant="danger"
                  size="xs"
                  leftIcon={Trash2}
                  disabled={isLoading || isProcessingAvatar}
                  onClick={() => {
                    setAvatarData('')
                    setAvatarError('')
                  }}
                >
                  Hapus Foto
                </Button>
              )}
            </div>
            <p className="text-[11px] text-gray-500">
              Format PNG, JPG, atau WebP (maks. 5 MB). Jika kosong, inisial nama akan ditampilkan.
            </p>
            {avatarError && (
              <p className="text-xs text-rose-600 font-medium">{avatarError}</p>
            )}
          </div>
        </div>
        {/* Nama Lengkap */}
        <div>
          <label className="form-label" htmlFor="user-name">
            Nama Lengkap & Gelar <span className="text-rose-500">*</span>
          </label>
          <input
            id="user-name"
            name="name"
            type="text"
            placeholder="Contoh: Rian Pratama, S.Kom"
            className="form-input"
            value={formValues.name}
            onChange={handleFieldChange('name')}
          />
          {errors.name && (
            <p className="text-xs text-rose-600 mt-1 font-medium">{errors.name}</p>
          )}
        </div>

        {/* Email Instansi */}
        <div>
          <label className="form-label" htmlFor="user-email">
            Email Instansi Kedinasan <span className="text-rose-500">*</span>
          </label>
          <input
            id="user-email"
            name="email"
            type="email"
            placeholder="nama@dumai.go.id"
            className="form-input"
            value={formValues.email}
            onChange={handleFieldChange('email')}
          />
          {errors.email && (
            <p className="text-xs text-rose-600 mt-1 font-medium">{errors.email}</p>
          )}
        </div>

        {/* Role & Instansi Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="form-label" htmlFor="user-role">
              Hak Akses (Role) <span className="text-rose-500">*</span>
            </label>
            <select
              id="user-role"
              name="role"
              className="form-input"
              value={formValues.role}
              onChange={handleFieldChange('role')}
            >
              <option value="admin">Admin — Akses penuh</option>
              <option value="operator">Operator — Kelola dan olah data</option>
              <option value="viewer">Viewer — Lihat dasbor dan laporan</option>
            </select>
          </div>

          <div>
            <label className="form-label" htmlFor="user-instansi">
              Instansi / OPD <span className="text-rose-500">*</span>
            </label>
            <input
              id="user-instansi"
              name="instansi"
              type="text"
              placeholder="Contoh: Bappeda Dumai"
              className="form-input"
              value={formValues.instansi}
              onChange={handleFieldChange('instansi')}
            />
            {errors.instansi && (
              <p className="text-xs text-rose-600 mt-1 font-medium">{errors.instansi}</p>
            )}
          </div>
        </div>

        {/* Jabatan */}
        <div>
          <label className="form-label" htmlFor="user-jabatan">
            Jabatan Kedinasan <span className="text-rose-500">*</span>
          </label>
          <input
            id="user-jabatan"
            name="jabatan"
            type="text"
            placeholder="Contoh: Kepala Bidang Statistik Sektoral"
            className="form-input"
            value={formValues.jabatan}
            onChange={handleFieldChange('jabatan')}
          />
          {errors.jabatan && (
            <p className="text-xs text-rose-600 mt-1 font-medium">{errors.jabatan}</p>
          )}
        </div>

        {/* Password */}
        <div>
          {isEditing && initialData?.password_reset_requested && (
            <div className="mb-2.5 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
              Akun ini mengajukan pemulihan kata sandi
              {initialData.password_reset_note ? ` (“${initialData.password_reset_note}”)` : ''}.
              Isi kata sandi sementara baru di bawah lalu simpan untuk menyelesaikan permintaan.
            </div>
          )}
          <label className="form-label" htmlFor="user-password">
            Kata Sandi {isEditing ? '(kosongkan jika tidak diubah)' : '*'}
          </label>
          <input
            id="user-password"
            name="password"
            type="password"
            placeholder={isEditing ? '••••••••' : 'Minimal 6 karakter'}
            className="form-input"
            value={formValues.password}
            onChange={handleFieldChange('password')}
          />
          {errors.password && (
            <p className="text-xs text-rose-600 mt-1 font-medium">{errors.password}</p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-gray-100">
          <Button variant="secondary" size="sm" type="button" onClick={onClose} disabled={isLoading}>
            Batal
          </Button>
          <Button variant="primary" size="sm" type="submit" loading={isLoading} disabled={isLoading}>
            {isEditing ? 'Simpan Perubahan' : 'Tambah Pengguna'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
