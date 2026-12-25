import React, { useState, useCallback, useMemo, useEffect } from 'react'
import { useDropzone } from 'react-dropzone'
import { UploadCloud, FileSpreadsheet, AlertCircle, CheckCircle2, X, Download, Eye, Copy, Check } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { cn } from '@/utils/cn'
import { humanizeText } from '@/utils/displayText'
import { useUIStore } from '@/store/useUIStore'

const MAX_FILE_SIZE = 15 * 1024 * 1024 // 15MB

const AUTO_TOTAL_COLUMNS = new Set([
  'grand_total',
  'jumlah',
  'jumlah_202302',
  'jumlah_202401',
  'total_bayi_terimunisasi',
  'jumlah_bayi',
  'total_kasus',
  'peserta_didik',
  'total_putus_sekolah',
  'total_terlantar',
  'total_terlayani',
  'total_belum_terlayani',
  'ruang_kelas_rusak_total',
  'ruang_perpus_rusak_total',
  'ruang_guru_rusak_total',
  'ruang_tu_rusak_total',
])

const FIELD_TYPE_LABELS = {
  text: 'Teks',
  decimal: 'Desimal',
  integer: 'Angka bulat',
}

function formatWilayahLevel(level) {
  const norm = String(level || '').trim().toUpperCase()
  if (norm === 'KELURAHAN') return 'Kelurahan'
  if (norm === 'KECAMATAN') return 'Kecamatan'
  if (norm === 'KOTA') return 'Kota'
  return level || 'Kelurahan'
}

function formatColumnFallbackLabel(col) {
  if (col === 'kode_wilayah') return 'Kode Wilayah (resmi)'
  if (col === 'tahun') return 'Tahun Data'
  return String(col || '')
    .replace(/_+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

export function FileDropzone({ onUpload, isUploading, categories = [], schemas = [] }) {
  const { addToast } = useUIStore()
  const [selectedFile, setSelectedFile] = useState(null)
  const [selectedCategory, setSelectedCategory] = useState(categories[0]?.name || 'Kependudukan')
  const [selectedDataset, setSelectedDataset] = useState('')
  const [selectedYear, setSelectedYear] = useState('2026')
  const [errorMsg, setErrorMsg] = useState('')
  const [uploadPercent, setUploadPercent] = useState(0)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [copiedHeader, setCopiedHeader] = useState(false)

  const availableCategories = useMemo(() => {
    if (!schemas.length) return categories
    const schemaCats = new Set(schemas.map((s) => (s.category || '').toLowerCase()))
    const filtered = categories.filter((c) => schemaCats.has((c.name || '').toLowerCase()))
    return filtered.length > 0 ? filtered : categories
  }, [categories, schemas])

  useEffect(() => {
    if (
      availableCategories.length > 0 &&
      !availableCategories.some((c) => c.name === selectedCategory)
    ) {
      setSelectedCategory(availableCategories[0].name)
      setSelectedDataset('')
    }
  }, [availableCategories, selectedCategory])

  const filteredSchemas = useMemo(() => {
    if (!schemas.length) return []
    if (!selectedCategory) return schemas
    return schemas.filter(
      (s) => (s.category || '').toLowerCase() === selectedCategory.toLowerCase()
    )
  }, [schemas, selectedCategory])

  const activeTemplateSchema = useMemo(
    () =>
      filteredSchemas.find((s) => s.key === selectedDataset) ||
      filteredSchemas[0] ||
      schemas.find((s) => s.category === selectedCategory) ||
      schemas[0] ||
      null,
    [filteredSchemas, selectedDataset, schemas, selectedCategory]
  )

  const templateColumnDetails = useMemo(() => {
    if (!activeTemplateSchema) return []
    const cols = Array.isArray(activeTemplateSchema.template_columns)
      ? activeTemplateSchema.template_columns
      : []
    const fieldMap = new Map(
      (activeTemplateSchema.fields || []).map((f) => [f.key, f])
    )
    const keySet = new Set(activeTemplateSchema.key_fields || [])

    return cols.map((col, index) => {
      const meta = fieldMap.get(col)
      const isKode = col === 'kode_wilayah'
      const isYear = col === 'tahun'
      const type = isKode ? 'text' : isYear ? 'integer' : meta?.type || 'integer'
      const isRequired = isKode || Boolean(meta?.required)
      const isAutoTotal = AUTO_TOTAL_COLUMNS.has(col)
      const isUpsertKey = keySet.has(col)

      return {
        index: index + 1,
        key: col,
        label: meta?.label || formatColumnFallbackLabel(col),
        typeLabel: isKode ? 'Teks (Kode)' : FIELD_TYPE_LABELS[type] || 'Angka bulat',
        isRequired,
        isAutoTotal,
        isUpsertKey,
        hint: isRequired
          ? 'Wajib'
          : isAutoTotal
          ? 'Otomatis'
          : isYear
          ? 'Ikut dropdown tahun'
          : type === 'decimal'
          ? 'Desimal'
          : 'Opsional (0)',
      }
    })
  }, [activeTemplateSchema])

  const handleCategoryChange = (nextCategory) => {
    setSelectedCategory(nextCategory)
    setSelectedDataset((prev) => {
      if (!prev) return ''
      const stillValid = schemas.some(
        (s) => s.key === prev && (s.category || '').toLowerCase() === nextCategory.toLowerCase()
      )
      return stillValid ? prev : ''
    })
  }

  const onDrop = useCallback((acceptedFiles, fileRejections) => {
    setErrorMsg('')
    if (fileRejections && fileRejections.length > 0) {
      const rejection = fileRejections[0]
      if (rejection.file.size > MAX_FILE_SIZE) {
        setErrorMsg('Ukuran berkas melebihi batas maksimum 15MB.')
      } else {
        setErrorMsg('Format berkas tidak didukung. Harap unggah berkas .csv, .xls, atau .xlsx.')
      }
      setSelectedFile(null)
      return
    }

    if (acceptedFiles && acceptedFiles.length > 0) {
      setSelectedFile(acceptedFiles[0])
    }
  }, [])

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv'],
      'application/vnd.ms-excel': ['.xls'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
    },
    maxSize: MAX_FILE_SIZE,
    multiple: false,
  })

  const handleUploadSubmit = async (e) => {
    e.preventDefault()
    if (!selectedFile) return

    const formData = new FormData()
    formData.append('file', selectedFile)
    formData.append('category', selectedCategory)
    formData.append('tahun', selectedYear)
    if (selectedDataset) {
      formData.append('dataset', selectedDataset)
    }

    try {
      await onUpload(formData, (percent) => setUploadPercent(percent))
      setSelectedFile(null)
      setUploadPercent(0)
    } catch (err) {
      setErrorMsg(
        humanizeText(err?.response?.data?.detail) ||
          humanizeText(err?.response?.data?.message) ||
          'Gagal mengunggah berkas. Silakan coba kembali.'
      )
    }
  }

  const handleRemoveFile = (e) => {
    e.stopPropagation()
    setSelectedFile(null)
    setErrorMsg('')
  }

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)).toLocaleString('id-ID') + ' ' + sizes[i]
  }

  const handleDownloadTemplate = () => {
    const target = activeTemplateSchema
    if (!target) {
      addToast({
        type: 'danger',
        title: 'Templat Tidak Tersedia',
        message: 'Tidak ada skema dataset yang tersedia untuk diunduh saat ini.',
      })
      return
    }

    const csvContent = `\uFEFF${target.template_columns.join(',')}\n`
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `template_${target.key}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
    addToast({
      type: 'success',
      title: 'Templat CSV Diunduh',
      message: `Berkas template_${target.key}.csv berhasil diunduh.`,
    })
  }

  const handleCopyHeaders = async () => {
    if (!activeTemplateSchema?.template_columns?.length) return
    const text = activeTemplateSchema.template_columns.join(',')
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        throw new Error('Clipboard API unavailable')
      }
      setCopiedHeader(true)
      setTimeout(() => setCopiedHeader(false), 1800)
      addToast({
        type: 'success',
        title: 'Header CSV Disalin',
        message: `${activeTemplateSchema.template_columns.length} nama kolom disalin ke clipboard.`,
      })
    } catch {
      addToast({
        type: 'danger',
        title: 'Gagal Menyalin Header',
        message: 'Salin manual nama kolom dari tabel pratinjau.',
      })
    }
  }

  const selectClass =
    'w-full h-9 px-2.5 bg-white border border-gray-200 rounded-lg text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary disabled:opacity-60 disabled:cursor-not-allowed'
  const labelClass = 'block text-[11px] font-semibold text-gray-600 mb-1'

  return (
    <div className="bg-white rounded-card border border-surface-border p-5 shadow-card space-y-4">
      {/* Header: title (left) + template actions (right) */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-gray-900 tracking-tight">Unggah Berkas Sektoral</h3>
          <p className="text-xs text-gray-500 mt-0.5">Mendukung format .csv, .xls, .xlsx hingga 15MB</p>
        </div>
        {schemas.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={Eye}
              onClick={() => setPreviewOpen(true)}
              className="shrink-0"
              disabled={!activeTemplateSchema}
            >
              Pratinjau Templat
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={Download}
              onClick={handleDownloadTemplate}
              className="shrink-0"
            >
              Templat CSV
            </Button>
          </div>
        )}
      </div>

      {/* Metadata toolbar */}
      <div className="bg-slate-50/80 border border-gray-200/80 rounded-xl p-3.5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3 min-w-0">
            <label htmlFor="category-select" className={labelClass}>
              Kategori:
            </label>
            <select
              id="category-select"
              value={selectedCategory}
              onChange={(e) => handleCategoryChange(e.target.value)}
              disabled={isUploading}
              className={selectClass}
            >
              {availableCategories.map((c) => (
                <option key={c.id || c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-6 min-w-0">
            <label htmlFor="dataset-select" className={labelClass}>
              Target Tabel
            </label>
            {filteredSchemas.length > 0 ? (
              <select
                id="dataset-select"
                aria-label="Target Tabel Dataset"
                value={selectedDataset}
                onChange={(e) => setSelectedDataset(e.target.value)}
                disabled={isUploading}
                className={selectClass}
              >
                <option value="">Deteksi skema otomatis ({selectedCategory})</option>
                {filteredSchemas.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            ) : (
              <div className="w-full h-9 px-2.5 flex items-center bg-gray-100/70 border border-gray-200 rounded-lg text-xs text-gray-400 truncate">
                Deteksi skema otomatis ({selectedCategory})
              </div>
            )}
          </div>

          <div className="md:col-span-3 min-w-0">
            <label htmlFor="upload-year-select" className={labelClass}>
              Tahun Data
            </label>
            <select
              id="upload-year-select"
              aria-label="Tahun Data"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              disabled={isUploading}
              className={selectClass}
            >
              {['2023', '2024', '2025', '2026', '2027', '2028'].map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Drag & Drop Area */}
      <div
        {...getRootProps()}
        className={cn(
          'relative border-2 border-dashed rounded-xl min-h-[160px] p-6 flex flex-col items-center justify-center text-center transition-all cursor-pointer select-none',
          isDragActive
            ? 'border-primary bg-blue-50/60 scale-[0.99]'
            : isDragReject
            ? 'border-rose-400 bg-rose-50/50'
            : 'border-gray-200 hover:border-primary/60 hover:bg-slate-50/70',
          selectedFile && 'border-emerald-400 bg-emerald-50/30'
        )}
      >
        <input {...getInputProps()} />

        {selectedFile ? (
          <div className="flex flex-col items-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-xs">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center justify-center gap-2">
                <span className="text-xs font-bold text-gray-900">{selectedFile.name}</span>
                <button
                  type="button"
                  onClick={handleRemoveFile}
                  className="p-1 text-gray-400 hover:text-rose-600 rounded-full hover:bg-white transition-colors"
                  title="Ganti Berkas"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Ukuran: {formatFileSize(selectedFile.size)} · Sektor {selectedCategory} · Tahun {selectedYear}
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-100/70 px-2.5 py-1 rounded-full font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Berkas tervalidasi</span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center space-y-2.5">
            <div className="w-12 h-12 rounded-xl bg-blue-50 text-primary flex items-center justify-center shadow-xs">
              <UploadCloud className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-semibold text-gray-800">
                Seret dan lepas berkas data di sini, atau <span className="text-primary underline">klik untuk memilih</span>
              </p>
              <p className="text-[11px] text-gray-400 mt-1">
                Format CSV, XLS, atau XLSX (maksimal 15MB)
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Validation Error Message */}
      {errorMsg && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Progress Bar (during upload) */}
      {isUploading && (
        <div className="space-y-1.5 p-3 rounded-lg bg-blue-50 border border-blue-100">
          <div className="flex items-center justify-between text-xs font-semibold text-primary">
            <span>Mengunggah berkas...</span>
            <span>{uploadPercent}%</span>
          </div>
          <div className="w-full h-1.5 bg-blue-200/50 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-200"
              style={{ width: `${uploadPercent}%` }}
            />
          </div>
        </div>
      )}

      {/* Action Footer */}
      {selectedFile && (
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-3 pt-3 border-t border-gray-100">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSelectedFile(null)}
            disabled={isUploading}
          >
            Batalkan
          </Button>
          <Button variant="primary" size="sm" onClick={handleUploadSubmit} loading={isUploading}>
            {isUploading ? 'Mengunggah...' : 'Unggah dan Verifikasi Berkas'}
          </Button>
        </div>
      )}

      {/* Template Preview Modal */}
      {previewOpen && activeTemplateSchema && (
        <Modal
          isOpen={previewOpen}
          onClose={() => {
            setPreviewOpen(false)
            setCopiedHeader(false)
          }}
          title={`Pratinjau Templat: ${activeTemplateSchema.label}`}
          description={`Sektor ${activeTemplateSchema.category || selectedCategory} · ${templateColumnDetails.length} kolom header · Format .csv atau .xlsx (baris 1)`}
          maxWidth="max-w-4xl"
        >
          <div className="space-y-4">
            <div className="max-h-[65vh] overflow-y-auto space-y-4 pr-1">
              {/* Summary metadata */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-lg border border-surface-border bg-slate-50/80 p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                    Jumlah Kolom
                  </p>
                  <p className="text-xs font-bold text-gray-900 mt-0.5 tabular-nums">
                    {templateColumnDetails.length} kolom
                  </p>
                </div>
                <div className="rounded-lg border border-surface-border bg-slate-50/80 p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                    Level Default
                  </p>
                  <p className="text-xs font-bold text-gray-900 mt-0.5">
                    {formatWilayahLevel(activeTemplateSchema.default_wilayah_level)}
                  </p>
                </div>
                <div className="rounded-lg border border-surface-border bg-slate-50/80 p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                    Kunci Unik
                  </p>
                  <p className="text-xs font-bold text-gray-900 mt-0.5 font-mono truncate" title={(activeTemplateSchema.key_fields || []).join(', ')}>
                    {(activeTemplateSchema.key_fields || ['kode_wilayah', 'tahun']).join(', ')}
                  </p>
                </div>
                <div className="rounded-lg border border-surface-border bg-slate-50/80 p-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                    Nama Berkas
                  </p>
                  <p className="text-xs font-bold text-primary mt-0.5 font-mono truncate" title={`template_${activeTemplateSchema.key}.csv`}>
                    template_{activeTemplateSchema.key}.csv
                  </p>
                </div>
              </div>

              {/* Spreadsheet-style Row 1 header preview */}
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-gray-800">
                  Pratinjau Susunan Header (Baris 1)
                </p>
                <div className="overflow-x-auto rounded-lg border border-surface-border">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-primary text-white">
                        {templateColumnDetails.map((col) => (
                          <th
                            key={col.key}
                            className="px-3 py-2 font-mono text-[11px] font-semibold whitespace-nowrap border-r border-white/15 last:border-r-0"
                          >
                            {col.key}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="bg-slate-50/70 text-gray-500">
                        {templateColumnDetails.map((col) => (
                          <td
                            key={col.key}
                            className="px-3 py-2 text-[11px] whitespace-nowrap border-r border-gray-200/80 last:border-r-0"
                          >
                            {col.hint}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Column details table */}
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-gray-800">
                  Rincian Kolom &amp; Aturan Pengisian
                </p>
                <div className="overflow-x-auto rounded-lg border border-surface-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-gray-600 border-b border-gray-200 text-[10px] font-bold uppercase tracking-wider">
                      <tr>
                        <th className="px-3 py-2 w-10 text-center">No</th>
                        <th className="px-3 py-2">Nama Header</th>
                        <th className="px-3 py-2">Keterangan</th>
                        <th className="px-3 py-2 whitespace-nowrap">Tipe Data</th>
                        <th className="px-3 py-2 whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {templateColumnDetails.map((col) => (
                        <tr key={col.key} className="hover:bg-slate-50/60">
                          <td className="px-3 py-2 text-center text-gray-500 tabular-nums">
                            {col.index}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] font-semibold text-gray-900 whitespace-nowrap">
                            {col.key}
                          </td>
                          <td className="px-3 py-2 text-gray-700">
                            {col.label}
                          </td>
                          <td className="px-3 py-2 text-gray-600 whitespace-nowrap">
                            {col.typeLabel}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {col.isRequired ? (
                                <Badge variant="danger" size="xs">Wajib</Badge>
                              ) : col.isAutoTotal ? (
                                <Badge variant="info" size="xs">Otomatis</Badge>
                              ) : (
                                <Badge variant="neutral" size="xs">Opsional</Badge>
                              )}
                              {col.isUpsertKey && (
                                <Badge variant="warning" size="xs">Kunci</Badge>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Brief usage hint */}
              <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-3 text-[11px] text-slate-700 leading-relaxed space-y-1">
                <p>
                  <strong>Catatan:</strong> Pilihan <strong>Tahun Data</strong> ({selectedYear}) pada toolbar unggah akan otomatis mengisi atau menimpa kolom <code className="font-mono font-semibold text-primary">tahun</code> untuk seluruh baris.
                </p>
                <p>
                  Kolom bertanda <strong>Otomatis</strong> akan dihitung backend bila dikosongkan. Untuk angka bulat, tulis tanpa titik/koma pemisah ribuan (contoh: <code className="font-mono">1250</code>).
                </p>
              </div>
            </div>

            {/* Footer actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={copiedHeader ? Check : Copy}
                onClick={handleCopyHeaders}
              >
                {copiedHeader ? 'Header Disalin' : 'Salin Header CSV'}
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPreviewOpen(false)
                    setCopiedHeader(false)
                  }}
                >
                  Tutup
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  leftIcon={Download}
                  onClick={handleDownloadTemplate}
                >
                  Unduh Templat CSV
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
