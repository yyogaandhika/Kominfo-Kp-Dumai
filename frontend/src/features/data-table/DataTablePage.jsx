
import React, { Suspense, lazy, useState, useMemo, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Download,
  Table as TableIcon,
  MapPin,
  Eye,
  RefreshCw,
  Trash2,
  AlertTriangle,
} from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { DataTable } from '@/components/ui/DataTable'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { dashboardApi } from '@/api'
import { dataTableApi } from '@/api/dataTable'
import { cn } from '@/utils/cn'
import { formatEnumLabel, humanizeText, toTitleCaseRegion } from '@/utils/displayText'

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

function formatColumnHeaderLabel(column) {
  const rawLabel = String(column?.label || column?.key || '').trim()
  if (COLUMN_LABEL_OVERRIDES[rawLabel]) return COLUMN_LABEL_OVERRIDES[rawLabel]
  if (/^[a-z0-9]+(?:_[a-z0-9]+)+$/i.test(rawLabel) && rawLabel === rawLabel.toLowerCase()) {
    return rawLabel
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ')
  }
  return formatEnumLabel(rawLabel) || rawLabel
}

import { DataTableKPIs } from './DataTableKPIs'
import { DataTableFilter } from './DataTableFilter'

const DistrictDetailModal = lazy(() =>
  import('./DistrictDetailModal').then((m) => ({ default: m.DistrictDetailModal }))
)

export function DataTablePage() {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const { addToast, globalYear, setGlobalYear } = useUIStore()
  const isViewer = user?.role === 'viewer'
  const canDelete = user?.role === 'admin' || user?.role === 'operator'

  // =====================================================
  // FILTER STATES
  // =====================================================

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('Semua Kategori')
  const [selectedDataset, setSelectedDataset] = useState('')
  const selectedYear = globalYear
  const setSelectedYear = setGlobalYear

  const [pageSize, setPageSize] = useState(10)
  const [currentPage, setCurrentPage] = useState(1)

  // =====================================================
  // MODAL & ACTION STATES
  // =====================================================

  const [selectedDistrict, setSelectedDistrict] = useState(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleteStep, setDeleteStep] = useState(1)
  const [deleteConfirmChecked, setDeleteConfirmChecked] = useState(false)

  // =====================================================
  // FETCH RINGKASAN SEKTORAL (KHUSUS VIEWER)
  // =====================================================

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary', selectedYear],
    queryFn: async () => {
      if (typeof dashboardApi?.getSummary !== 'function') return null
      try {
        return await dashboardApi.getSummary({ tahun: selectedYear })
      } catch {
        return null
      }
    },
    enabled: isViewer,
    retry: false,
  })

  // =====================================================
  // FETCH DATASET OPTIONS
  // =====================================================

  const datasetsQuery = useQuery({
    queryKey: ['dataTableDatasets'],
    queryFn: () => dataTableApi.getDatasets(),
    staleTime: 0,
  })

  const allDatasets = useMemo(
    () => datasetsQuery.data?.datasets || [],
    [datasetsQuery.data?.datasets]
  )

  const categoryOptions = [
    'Semua Kategori',
    ...(datasetsQuery.data?.categories || [
      'Pendidikan',
      'Kesehatan',
      'Sosial',
      'Kemiskinan',
      'Kependudukan',
    ]),
  ]

  const datasetOptions = useMemo(() => {
    if (selectedCategory === 'Semua Kategori') {
      return allDatasets
    }

    return allDatasets.filter(
      (dataset) => dataset.category === selectedCategory
    )
  }, [allDatasets, selectedCategory])

  // Mode Eksekutif: pilih topik data pertama otomatis agar Pimpinan tidak melihat layar kosong
  useEffect(() => {
    if (!isViewer) return
    if (
      datasetOptions.length > 0 &&
      (!selectedDataset || !datasetOptions.some((d) => d.key === selectedDataset))
    ) {
      setSelectedDataset(datasetOptions[0].key)
      setCurrentPage(1)
    }
  }, [isViewer, datasetOptions, selectedDataset])

  const selectedDatasetConfig = allDatasets.find(
    (dataset) => dataset.key === selectedDataset
  )

  const selectedDatasetLabel =
    selectedDatasetConfig?.label || '-'

  const activeCategoryLabel =
    selectedDatasetConfig?.category ||
    (selectedCategory !== 'Semua Kategori' ? selectedCategory : 'Sektoral')

  const hasYear = Boolean(selectedDatasetConfig?.has_year)

  // =====================================================
  // FETCH TABLE DATA
  // =====================================================

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      'dataTable',
      selectedCategory,
      selectedDataset,
      selectedYear,
      searchQuery,
    ],

    queryFn: () =>
      dataTableApi.getTableData({
        dataset: selectedDataset,
        category:
          selectedCategory !== 'Semua Kategori'
            ? selectedCategory
            : undefined,
        tahun: hasYear ? selectedYear : undefined,
        q: searchQuery,
      }),

    enabled: Boolean(selectedDataset && selectedDatasetConfig),
  })

  const rawResults = useMemo(
    () => data?.results || [],
    [data?.results]
  )

  const serverColumns = useMemo(() => data?.columns || [], [data?.columns])

  // =====================================================
  // HANDLE CATEGORY CHANGE
  // =====================================================

  const handleCategoryChange = (category) => {
    setSelectedCategory(category)
    if (isViewer) {
      const nextDatasets =
        category === 'Semua Kategori'
          ? allDatasets
          : allDatasets.filter((d) => d.category === category)
      setSelectedDataset(nextDatasets[0]?.key || '')
    } else {
      setSelectedDataset('')
    }
    setCurrentPage(1)
    setSelectedDistrict(null)
    setIsModalOpen(false)
  }

  // =====================================================
  // HANDLE RESET FILTER
  // =====================================================

  const handleResetFilters = () => {
    setSearchQuery('')
    setSelectedCategory('Semua Kategori')
    setSelectedDataset(isViewer ? allDatasets[0]?.key || '' : '')
    setSelectedYear('2026')
    setPageSize(10)
    setCurrentPage(1)
  }

  // =====================================================
  // HANDLE REFRESH
  // =====================================================

  const handleRefresh = async () => {
    if (isRefreshing || !selectedDataset) return

    setIsRefreshing(true)

    try {
      const result = await refetch()

      if (result.isError) {
        throw result.error
      }

      addToast({
        type: 'success',
        title: 'Data Berhasil Disegarkan',
        message: `Data ${selectedDatasetLabel} berhasil diperbarui.`,
      })
    } catch {
      addToast({
        type: 'danger',
        title: 'Gagal Menyegarkan',
        message: 'Terjadi kendala saat memperbarui data.',
      })
    } finally {
      setIsRefreshing(false)
    }
  }

  // =====================================================
  // HANDLE EXPORT EXCEL
  // =====================================================

  const handleExportExcel = async () => {
    if (!selectedDataset) return

    try {
      setIsExporting(true)

      const blob = await dataTableApi.exportExcel({
        dataset: selectedDataset,
        category:
          selectedCategory !== 'Semua Kategori'
            ? selectedCategory
            : undefined,
        tahun: hasYear ? selectedYear : undefined,
        q: searchQuery,
      })

      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')

      link.href = url
      link.download = `Data_${selectedDataset}${
        hasYear ? `_${selectedYear}` : ''
      }.xlsx`

      document.body.appendChild(link)
      link.click()
      link.remove()

      window.URL.revokeObjectURL(url)

      addToast({
        type: 'success',
        title: 'Ekspor Berhasil',
        message: `Data ${selectedDatasetLabel} berhasil diunduh.`,
      })
    } catch {
      addToast({
        type: 'danger',
        title: 'Gagal Mengunduh',
        message: 'Terjadi kesalahan saat memproses ekspor Excel.',
      })
    } finally {
      setIsExporting(false)
    }
  }

  // =====================================================
  // HANDLE DETAIL
  // =====================================================

  const handleViewDetail = (row) => {
    setSelectedDistrict(row)
    setIsModalOpen(true)
  }

  const deleteMutation = useMutation({
    mutationFn: (payload) => dataTableApi.deleteData(payload),
    onSuccess: (res) => {
      ;[
        'datasets',
        'dataset-completeness',
        'dataTable',
        'dataTableDatasets',
        'analysisOverview',
        'insights',
        'recommendations',
        'dashboard-summary',
        'dashboard-trend',
        'dashboard-correlation',
        'dashboard-top-insight',
        'dashboard-recommendations',
        'dashboard-map',
      ].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }))
      setDeleteTarget(null)
      setDeleteStep(1)
      setDeleteConfirmChecked(false)
      addToast({
        type: 'success',
        title: 'Data Berhasil Dihapus',
        message: humanizeText(res?.message) || 'Data telah dihapus dari basis data.',
      })
    },
    onError: (err) => {
      addToast({
        type: 'danger',
        title: 'Gagal Menghapus Data',
        message: humanizeText(err?.response?.data?.detail) || 'Terjadi kesalahan saat menghapus data.',
      })
    },
  })

  const openDeleteDialog = (target) => {
    setDeleteTarget(target)
    setDeleteStep(1)
    setDeleteConfirmChecked(false)
  }

  const closeDeleteDialog = () => {
    if (deleteMutation.isPending) return
    setDeleteTarget(null)
    setDeleteStep(1)
    setDeleteConfirmChecked(false)
  }

  const executeFinalDelete = () => {
    if (!deleteTarget || !deleteConfirmChecked) return
    if (deleteTarget.mode === 'row') {
      deleteMutation.mutate({
        dataset: selectedDataset,
        row_id: deleteTarget.row.id,
      })
    } else if (deleteTarget.mode === 'dataset') {
      if (hasYear && selectedYear) {
        deleteMutation.mutate({
          dataset: selectedDataset,
          tahun: Number(selectedYear),
        })
      } else {
        deleteMutation.mutate({
          dataset: selectedDataset,
          scope: 'dataset',
          confirm_all_years: true,
        })
      }
    }
  }

  // =====================================================
  // KPI FROM API
  // =====================================================

  const aggregates = {
    totalRecords: data?.summary?.total_records || 0,
    totalRegions: data?.summary?.wilayah_terdata || 0,
    columnCount: serverColumns.length,
    datasetLabel: selectedDatasetConfig?.label || '-',
  }

  // =====================================================
  // PAGINATION
  // =====================================================

  const totalItems = rawResults.length

  const totalPages = Math.max(
    1,
    Math.ceil(totalItems / pageSize)
  )

  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize

    return rawResults
      .slice(start, start + pageSize)
      .map((row, index) => ({
        ...row,
        no: start + index + 1,
      }))
  }, [rawResults, currentPage, pageSize])

  // =====================================================
  // DYNAMIC TABLE COLUMNS
  // =====================================================

  const visibleServerColumns = useMemo(
    () =>
      isViewer
        ? serverColumns.filter((column) => column.key !== 'kode_wilayah')
        : serverColumns,
    [isViewer, serverColumns]
  )

  const columns = [
    ...(!isViewer
      ? [
          {
            key: 'no',
            label: 'No',
            className: 'w-14 text-center',
          },
        ]
      : []),

    ...visibleServerColumns.map((column) => ({
      key: column.key,
      label: formatColumnHeaderLabel(column),
      sortable: true,

      className:
        column.key === 'nama_wilayah'
          ? 'min-w-44'
          : 'min-w-32',

      render: (value) => {
        if (value === null || value === undefined || value === '') {
          return '-'
        }

        if (column.key === 'nama_wilayah') {
          return (
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 bg-blue-50 text-primary">
                <MapPin className="w-3.5 h-3.5" />
              </div>

              <span className="font-semibold text-gray-900">
                {toTitleCaseRegion(value)}
              </span>
            </div>
          )
        }

        if (typeof value === 'number') {
          return value.toLocaleString('id-ID', {
            maximumFractionDigits: 2,
          })
        }

        if (typeof value === 'string') {
          if (TITLE_CASE_COLUMNS.has(column.key)) {
            return toTitleCaseRegion(value)
          }
          if (/^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(value.trim())) {
            return formatEnumLabel(value)
          }
        }

        return value
      },
    })),

    ...(!isViewer
      ? [
          {
            key: 'aksi',
            label: 'Aksi',
            className: canDelete ? 'text-center w-40' : 'text-center w-24',

            render: (_, row) => (
              <div className="inline-flex items-center justify-center gap-1.5">
                <Button
                  variant="secondary"
                  size="xs"
                  leftIcon={Eye}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleViewDetail(row)
                  }}
                  className="text-2xs px-2 py-1"
                >
                  Detail
                </Button>
                {canDelete && row?.id && (
                  <Button
                    variant="danger"
                    size="xs"
                    leftIcon={Trash2}
                    onClick={(e) => {
                      e.stopPropagation()
                      openDeleteDialog({ mode: 'row', row })
                    }}
                    className="text-2xs px-2 py-1"
                    title="Hapus baris ini"
                  >
                    Hapus
                  </Button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ]

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-2xs bg-blue-50 text-primary">
              <TableIcon className="w-4 h-4" />
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
              {isViewer ? 'Data Wilayah Kota Dumai' : 'Tabel Informasi Sektoral'}
            </h1>

            <Badge variant={isViewer ? 'info' : 'neutral'} size="xs">
              {isViewer ? 'Tampilan Pimpinan' : 'Semua Peran'}
            </Badge>
          </div>

          <p className={cn('text-gray-500 mt-1', isViewer ? 'text-xs sm:text-sm' : 'text-xs')}>
            {isViewer
              ? 'Telusuri data sektoral per wilayah Kota Dumai berdasarkan kategori dan topik data'
              : 'Telusuri basis data terintegrasi Kota Dumai berdasarkan kategori dan dataset sektoral'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing || !selectedDataset}
            className="group text-xs transition-all duration-200 active:scale-95 hover:border-gray-400 hover:bg-gray-50 cursor-pointer"
            title="Segarkan data tabel"
          >
            <RefreshCw
              className={cn(
                'w-3.5 h-3.5 text-gray-500 transition-transform duration-500',
                isRefreshing
                  ? 'animate-spin text-primary'
                  : 'group-hover:rotate-180 text-gray-600'
              )}
            />

            <span>
              {isRefreshing ? 'Menyegarkan...' : 'Segarkan'}
            </span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            leftIcon={Download}
            onClick={handleExportExcel}
            loading={isExporting}
            disabled={!selectedDataset}
            className="text-xs transition-all duration-200 active:scale-95"
          >
            {isExporting ? 'Mengunduh...' : 'Ekspor Excel'}
          </Button>
        </div>
      </div>

      {/* KPI */}
      <DataTableKPIs
        totalRecords={aggregates.totalRecords}
        totalRegions={aggregates.totalRegions}
        columnCount={visibleServerColumns.length}
        datasetLabel={aggregates.datasetLabel}
        isViewer={isViewer}
        summaryData={summaryQuery.data}
        summaryLoading={isViewer && summaryQuery.isLoading}
        selectedYear={selectedYear}
      />

      {/* FILTER */}
      <DataTableFilter
        searchQuery={searchQuery}
        onSearchChange={(value) => {
          setSearchQuery(value)
          setCurrentPage(1)
        }}
        selectedCategory={selectedCategory}
        onCategoryChange={handleCategoryChange}
        categoryOptions={categoryOptions}
        selectedDataset={selectedDataset}
        onDatasetChange={(value) => {
          setSelectedDataset(value)
          setCurrentPage(1)
          setSelectedDistrict(null)
          setIsModalOpen(false)
        }}
        datasetOptions={datasetOptions}
        selectedYear={selectedYear}
        onYearChange={(year) => {
          setSelectedYear(year)
          setCurrentPage(1)
        }}
        yearOptions={
          datasetsQuery.data?.available_years?.length
            ? datasetsQuery.data.available_years.map((y) => String(y))
            : ['2028', '2027', '2026', '2025', '2024', '2023']
        }
        hasYear={hasYear}
        pageSize={pageSize}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setCurrentPage(1)
        }}
        onReset={handleResetFilters}
        canDelete={canDelete}
        hasRecords={rawResults.length > 0 || aggregates.totalRecords > 0}
        isViewer={isViewer}
        onDeleteDataset={() =>
          openDeleteDialog({
            mode: 'dataset',
            count: aggregates.totalRecords,
          })
        }
      />

      {/* TABLE */}
      <div className="space-y-3">
        {isError && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            Gagal mengambil data dari server.{' '}
            {humanizeText(error?.response?.data?.detail) ||
              humanizeText(error?.message) ||
              'Periksa koneksi jaringan atau coba muat ulang beberapa saat lagi.'}
          </div>
        )}

        {isViewer && !isLoading && paginatedRows.length > 0 && (
          <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Eye className="w-3.5 h-3.5 text-primary shrink-0" />
              Klik baris untuk melihat rincian lengkap wilayah.
            </span>
            <span className="text-xs text-slate-600 font-medium hidden sm:inline">
              Menampilkan {paginatedRows.length} dari {totalItems.toLocaleString('id-ID')} data
            </span>
          </div>
        )}

        <DataTable
          columns={columns}
          data={paginatedRows}
          executiveMode={isViewer}
          loading={
            isLoading ||
            datasetsQuery.isLoading ||
            (isViewer && datasetOptions.length > 0 && !selectedDataset)
          }
          onRowClick={handleViewDetail}
          emptyTitle={
            !selectedDataset
              ? isViewer
                ? 'Topik Data Belum Tersedia'
                : 'Pilih Dataset Terlebih Dahulu'
              : 'Data Tidak Ditemukan'
          }
          emptyDescription={
            !selectedDataset
              ? isViewer
                ? 'Belum ada topik data yang tersedia pada kategori ini.'
                : 'Silakan pilih Kategori Sektor dan Dataset pada filter di atas untuk menampilkan data tabel.'
              : `Tidak ada data ${selectedDatasetLabel} yang sesuai dengan pencarian.`
          }
        />

        {/* PAGINATION */}
        {!isLoading && totalItems > 0 && (
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            executiveMode={isViewer}
          />
        )}
      </div>

      {/* DETAIL MODAL */}
      {isModalOpen && selectedDistrict && (
        <Suspense fallback={null}>
          <DistrictDetailModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            district={selectedDistrict}
            columns={serverColumns}
            datasetLabel={selectedDatasetLabel}
            isViewer={isViewer}
          />
        </Suspense>
      )}

      {/* MODAL KONFIRMASI HAPUS DATA 2 LANGKAH */}
      {canDelete && (
        <Modal
          isOpen={Boolean(deleteTarget)}
        onClose={closeDeleteDialog}
        title={
          deleteStep === 1
            ? 'Konfirmasi Hapus Data (Langkah 1/2)'
            : 'Verifikasi Akhir Hapus Permanen (Langkah 2/2)'
        }
        maxWidth="max-w-md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div
              className={cn(
                'p-3.5 rounded-xl border flex items-start gap-3',
                deleteStep === 1
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              )}
            >
              <AlertTriangle
                className={cn(
                  'w-5 h-5 shrink-0 mt-0.5',
                  deleteStep === 1 ? 'text-amber-600' : 'text-rose-600'
                )}
              />
              <div className="text-xs space-y-1">
                {deleteStep === 1 ? (
                  <>
                    <p className="font-bold">
                      Langkah 1: Periksa Data yang Akan Dihapus
                    </p>
                    <p className="leading-relaxed">
                      {deleteTarget.mode === 'row'
                        ? `Anda memilih untuk menghapus 1 baris data (${
                            deleteTarget.row.nama_wilayah
                              ? toTitleCaseRegion(deleteTarget.row.nama_wilayah)
                              : deleteTarget.row.nama_satuan_pendidikan ||
                                `nomor ${deleteTarget.row.id}`
                          }) pada tabel ${selectedDatasetLabel}${
                            deleteTarget.row.tahun ? ` tahun ${deleteTarget.row.tahun}` : ''
                          }.`
                        : hasYear && selectedYear
                        ? `Anda memilih untuk menghapus 1 tabel data ${selectedDatasetLabel} khusus Tahun ${selectedYear} (Kategori ${activeCategoryLabel}, ${deleteTarget.count ?? aggregates.totalRecords} baris). Data tahun lainnya tetap aman dan tidak akan terhapus.`
                        : `Anda memilih untuk menghapus seluruh data pada dataset ${selectedDatasetLabel} (Kategori ${activeCategoryLabel}).`}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-bold">
                      Langkah 2: Peringatan Penghapusan Permanen
                    </p>
                    <p className="leading-relaxed">
                      Tindakan ini akan menghapus data langsung dari basis data dan memengaruhi hasil Analisis, Insight, serta Rekomendasi. Data yang sudah dihapus tidak dapat dikembalikan.
                    </p>
                  </>
                )}
              </div>
            </div>

            {deleteStep === 2 && (
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-gray-200 bg-gray-50 cursor-pointer text-xs text-gray-800 select-none">
                <input
                  type="checkbox"
                  checked={deleteConfirmChecked}
                  onChange={(e) => setDeleteConfirmChecked(e.target.checked)}
                  className="mt-0.5 rounded border-gray-300 text-rose-600 focus:ring-rose-500"
                />
                <span>
                  Saya yakin dan memahami bahwa penghapusan data{' '}
                  <strong>
                    {deleteTarget.mode === 'row'
                      ? `${selectedDatasetLabel} (nomor ${deleteTarget.row.id})`
                      : hasYear && selectedYear
                      ? `${selectedDatasetLabel} Tahun ${selectedYear} (${activeCategoryLabel})`
                      : `${selectedDatasetLabel} (${activeCategoryLabel})`}
                  </strong>{' '}
                  bersifat permanen.
                </span>
              </label>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <Button
                variant="secondary"
                size="sm"
                onClick={closeDeleteDialog}
                disabled={deleteMutation.isPending}
              >
                Batal
              </Button>
              {deleteStep === 1 ? (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setDeleteStep(2)}
                >
                  Lanjutkan ke Verifikasi (1/2)
                </Button>
              ) : (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={executeFinalDelete}
                  disabled={!deleteConfirmChecked || deleteMutation.isPending}
                  loading={deleteMutation.isPending}
                >
                  Hapus Permanen (2/2)
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>
      )}
    </div>
  )
}
