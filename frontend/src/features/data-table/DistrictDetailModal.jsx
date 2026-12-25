
import React from 'react'
import { MapPin, Database } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { formatEnumLabel, toTitleCaseRegion } from '@/utils/displayText'

const TITLE_CASE_COLUMNS = new Set([
  'nama_wilayah',
  'tingkat_wilayah',
  'status_sekolah',
  'kecamatan',
  'kelurahan',
])

const COLUMN_LABEL_OVERRIDES = {
  'Grand Total': 'Total Keseluruhan',
}

export function DistrictDetailModal({
  isOpen,
  onClose,
  district,
  columns = [],
  datasetLabel = 'Data Sektoral',
  isViewer = false,
}) {
  if (!district) return null

  const visibleColumns = isViewer
    ? columns.filter((col) => col.key !== 'kode_wilayah')
    : columns

  const rawTitle =
    district.nama_wilayah ||
    district.nama_satuan_pendidikan ||
    district.nama_penyakit ||
    'Detail Data'
  const title = district.nama_wilayah ? toTitleCaseRegion(rawTitle) : rawTitle

  const formatValue = (value, columnKey) => {
    if (value === null || value === undefined || value === '') {
      return '-'
    }

    if (typeof value === 'number') {
      return value.toLocaleString('id-ID', {
        maximumFractionDigits: 2,
      })
    }

    const str = String(value)
    if (TITLE_CASE_COLUMNS.has(columnKey)) {
      return toTitleCaseRegion(str)
    }
    if (/^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(str.trim())) {
      return formatEnumLabel(str)
    }
    return str
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Detail Data: ${title}`}
      description={
        isViewer
          ? `Informasi lengkap untuk topik ${datasetLabel}`
          : `Informasi lengkap dari dataset ${datasetLabel}`
      }
      maxWidth="max-w-2xl"
    >
      <div className="space-y-5">
        {/* Identitas Data */}
        <div className="flex items-center gap-3 p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 bg-blue-100/70 text-primary">
            {district.nama_wilayah ? (
              <MapPin className="w-5 h-5" />
            ) : (
              <Database className="w-5 h-5" />
            )}
          </div>

          <div className="min-w-0">
            <h4 className="text-sm font-bold text-gray-900">
              {title}
            </h4>

            <p className={isViewer ? 'text-xs text-gray-500' : 'text-2xs text-gray-500'}>
              {datasetLabel}
            </p>

            {!isViewer && district.kode_wilayah && (
              <p className="text-2xs text-gray-500 mt-0.5">
                Kode Wilayah: {district.kode_wilayah}
              </p>
            )}
          </div>
        </div>

        {/* Seluruh Atribut Dataset */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-gray-700">
              Rincian Data
            </span>

            <span className={isViewer ? 'text-xs text-gray-500' : 'text-2xs text-gray-400'}>
              {isViewer ? `${visibleColumns.length} indikator` : `${visibleColumns.length} kolom`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[50vh] overflow-y-auto pr-1">
            {visibleColumns.map((column) => (
              <div
                key={column.key}
                className="p-3 bg-white border border-gray-200 rounded-lg min-w-0"
              >
                <span className={isViewer ? 'text-xs font-semibold text-gray-500 block mb-1' : 'text-2xs font-semibold text-gray-500 block mb-1'}>
                  {COLUMN_LABEL_OVERRIDES[column.label] || column.label}
                </span>

                <span className="text-sm font-semibold text-gray-900 break-words">
                  {formatValue(district[column.key], column.key)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Modal Actions */}
        <div className="flex items-center justify-end pt-2 border-t border-gray-100">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </Modal>
  )
}
