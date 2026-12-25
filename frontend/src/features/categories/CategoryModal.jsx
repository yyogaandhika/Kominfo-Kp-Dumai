import React, { useEffect, useState } from 'react'
import {
  Users,
  CreditCard,
  Activity,
  BookOpen,
  MapPin,
  Globe,
  Shield,
  Database,
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { cn } from '@/utils/cn'

const AVAILABLE_ICONS = [
  { id: 'users', label: 'Kependudukan', shortLabel: 'Penduduk', icon: Users },
  { id: 'credit-card', label: 'Ekonomi dan Keuangan', shortLabel: 'Ekonomi', icon: CreditCard },
  { id: 'activity', label: 'Kesehatan', shortLabel: 'Kesehatan', icon: Activity },
  { id: 'book-open', label: 'Pendidikan', shortLabel: 'Pendidikan', icon: BookOpen },
  { id: 'map-pin', label: 'Infrastruktur dan Wilayah', shortLabel: 'Wilayah', icon: MapPin },
  { id: 'globe', label: 'Lingkungan dan Pesisir', shortLabel: 'Lingkungan', icon: Globe },
  { id: 'shield', label: 'Keamanan dan Tata Kelola', shortLabel: 'Tata Kelola', icon: Shield },
  { id: 'database', label: 'Data Umum', shortLabel: 'Umum', icon: Database },
]

const VALID_STATUSES = new Set(['Aktif', 'Perbaikan', 'Draft'])

const DEFAULT_CATEGORY_VALUES = {
  name: '',
  description: '',
  icon: 'users',
  status: 'Aktif',
}

function validateCategoryForm(values) {
  const nextErrors = {}
  const name = String(values.name || '')
  const description = String(values.description || '')

  if (name.length < 3) {
    nextErrors.name = 'Nama kategori minimal 3 karakter'
  } else if (name.length > 50) {
    nextErrors.name = 'Maksimal 50 karakter'
  }

  if (description.length > 255) {
    nextErrors.description = 'Maksimal 255 karakter'
  }

  if (!values.icon) {
    nextErrors.icon = 'Pilih ikon kategori'
  }

  if (!VALID_STATUSES.has(values.status)) {
    nextErrors.status = 'Status tidak valid'
  }

  return nextErrors
}

export function CategoryModal({ isOpen, onClose, onSubmit, initialData = null, isLoading = false }) {
  const isEditing = Boolean(initialData?.id)
  const [formValues, setFormValues] = useState(DEFAULT_CATEGORY_VALUES)
  const [errors, setErrors] = useState({})

  const selectedIcon = formValues.icon

  useEffect(() => {
    setErrors({})
    if (initialData) {
      setFormValues({
        name: initialData.name || '',
        description: initialData.description || '',
        icon: initialData.icon || 'users',
        status: initialData.status || 'Aktif',
      })
    } else {
      setFormValues(DEFAULT_CATEGORY_VALUES)
    }
  }, [initialData, isOpen])

  const handleFieldChange = (field) => (e) => {
    const val = e.target.value
    setFormValues((prev) => ({ ...prev, [field]: val }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }))
    }
  }

  const handleFormSubmit = (e) => {
    e.preventDefault()
    const validationErrors = validateCategoryForm(formValues)
    setErrors(validationErrors)
    if (Object.keys(validationErrors).length > 0) return
    onSubmit({ ...formValues })
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? 'Ubah Kategori Sektoral' : 'Tambah Kategori Sektoral Baru'}
      description="Kelompokkan dataset analitik ke dalam klasifikasi sektor pemerintahan yang terstruktur."
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
        {/* Nama Kategori */}
        <div>
          <label className="form-label" htmlFor="name">
            Nama Kategori Sektor <span className="text-rose-500">*</span>
          </label>
          <input
            id="name"
            name="name"
            type="text"
            placeholder="Contoh: Kependudukan & Catatan Sipil"
            className="form-input"
            value={formValues.name}
            onChange={handleFieldChange('name')}
          />
          {errors.name && (
            <p className="text-xs text-rose-600 mt-1 font-medium">{errors.name}</p>
          )}
        </div>

        {/* Deskripsi */}
        <div>
          <label className="form-label" htmlFor="description">
            Deskripsi Kategori
          </label>
          <textarea
            id="description"
            name="description"
            rows={3}
            placeholder="Jelaskan cakupan data yang masuk ke dalam kategori ini..."
            className="form-input resize-none"
            value={formValues.description}
            onChange={handleFieldChange('description')}
          />
          {errors.description && (
            <p className="text-xs text-rose-600 mt-1 font-medium">{errors.description}</p>
          )}
        </div>

        {/* Pilihan Ikon */}
        <div>
          <label className="form-label">Pilih Simbol Sektor</label>
          <div className="grid grid-cols-4 gap-2">
            {AVAILABLE_ICONS.map((item) => {
              const Icon = item.icon
              const isSelected = selectedIcon === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFormValues((prev) => ({ ...prev, icon: item.id }))}
                  className={cn(
                    'p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all text-center',
                    isSelected
                      ? 'border-primary bg-blue-50 text-primary ring-2 ring-primary/20 shadow-xs'
                      : 'border-gray-200 hover:border-gray-300 hover:bg-slate-50 text-gray-600'
                  )}
                  title={item.label}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="text-[10px] font-medium leading-tight truncate w-full">
                    {item.shortLabel}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Status Kategori */}
        <div>
          <label className="form-label" htmlFor="status">
            Status Operasional
          </label>
          <select
            id="status"
            name="status"
            className="form-input"
            value={formValues.status}
            onChange={handleFieldChange('status')}
          >
            <option value="Aktif">Aktif — dapat digunakan dalam dataset</option>
            <option value="Perbaikan">Perbaikan — dalam peninjauan</option>
            <option value="Draft">Draf — belum dipublikasikan</option>
          </select>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-gray-100">
          <Button variant="secondary" size="sm" type="button" onClick={onClose} disabled={isLoading}>
            Batal
          </Button>
          <Button variant="primary" size="sm" type="submit" loading={isLoading}>
            {isEditing ? 'Simpan Perubahan' : 'Tambahkan Kategori'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
