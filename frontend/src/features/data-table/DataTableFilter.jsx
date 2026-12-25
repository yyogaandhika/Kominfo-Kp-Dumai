
import React from 'react'
import { Search, X, RotateCcw, Filter, Trash2 } from 'lucide-react'

export function DataTableFilter({
  searchQuery = '',
  onSearchChange,
  selectedCategory = 'Semua Kategori',
  onCategoryChange,
  selectedDataset = '',
  onDatasetChange,
  datasetOptions = [],
  selectedYear = '2026',
  onYearChange,
  yearOptions = ['2028', '2027', '2026', '2025', '2024', '2023'],
  hasYear = false,
  pageSize = 10,
  onPageSizeChange,
  onReset,
  canDelete = false,
  hasRecords = false,
  onDeleteDataset,
  isViewer = false,
  categoryOptions = [
    'Semua Kategori',
    'Pendidikan',
    'Kesehatan',
    'Sosial',
    'Kemiskinan',
    'Kependudukan',
  ],
}) {
  const hasFilter =
    Boolean(searchQuery) ||
    selectedCategory !== 'Semua Kategori' ||
    (!isViewer && selectedDataset !== '') ||
    (hasYear && selectedYear !== '2026')

  const labelClass = isViewer
    ? 'block text-xs font-semibold text-gray-700 mb-1'
    : 'block text-2xs font-semibold text-gray-600 mb-1'

  return (
    <div className="bg-white p-4 rounded-card border border-gray-200 shadow-soft space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100">
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-700">
          <Filter className="w-3.5 h-3.5 text-primary" />
          <span>Filter Data</span>
        </div>

        <div className="flex items-center gap-2">
          {canDelete && selectedDataset && hasRecords && (
            <button
              type="button"
              onClick={onDeleteDataset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer"
              title={
                hasYear && selectedYear
                  ? `Hapus 1 tabel data tahun ${selectedYear} pada dataset terpilih`
                  : 'Hapus seluruh data pada dataset terpilih'
              }
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{hasYear && selectedYear ? `Hapus Data (${selectedYear})` : 'Hapus Data'}</span>
            </button>
          )}

          {hasFilter && (
            <button
              type="button"
              onClick={onReset}
              className={`inline-flex items-center gap-1 text-gray-500 transition-colors font-medium cursor-pointer hover:text-primary ${
                isViewer ? 'text-xs' : 'text-2xs'
              }`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Atur Ulang Filter</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        {/* Pencarian */}
        <div
          className={`relative ${
            isViewer && !hasYear ? 'lg:col-span-5' : 'lg:col-span-4'
          }`}
        >
          <label
            htmlFor="table-search"
            className={labelClass}
          >
            Pencarian Data
          </label>

          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />

            <input
              id="table-search"
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari wilayah atau kata kunci..."
              className="w-full pl-9 pr-8 py-2 text-xs text-gray-800 bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 transition-all placeholder:text-gray-400 focus:ring-primary/20 focus:border-primary"
            />

            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5"
                title="Hapus pencarian"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Kategori */}
        <div className="lg:col-span-3">
          <label
            htmlFor="table-category"
            className={labelClass}
          >
            Kategori Sektor
          </label>

          <select
            id="table-category"
            value={selectedCategory}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="w-full px-3 py-2 text-xs text-gray-800 bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 transition-all focus:ring-primary/20 focus:border-primary"
          >
            {categoryOptions.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        {/* Dataset */}
        <div
          className={
            isViewer ? (hasYear ? 'lg:col-span-3' : 'lg:col-span-4') : 'lg:col-span-3'
          }
        >
          <label
            htmlFor="table-dataset"
            className={labelClass}
          >
            {isViewer ? 'Topik Data' : 'Dataset'}
          </label>

          <select
            id="table-dataset"
            value={selectedDataset}
            onChange={(e) => onDatasetChange(e.target.value)}
            disabled={datasetOptions.length === 0}
            className="w-full px-3 py-2 text-xs text-gray-800 bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 transition-all disabled:bg-gray-100 disabled:text-gray-400 focus:ring-primary/20 focus:border-primary"
          >
            {datasetOptions.length === 0 ? (
              <option value="">
                {isViewer ? 'Tidak ada topik data tersedia' : 'Tidak ada dataset tersedia'}
              </option>
            ) : (
              <>
                {!isViewer && <option value="">Pilih Dataset</option>}
                {datasetOptions.map((dataset) => (
                  <option key={dataset.key} value={dataset.key}>
                    {dataset.label}
                  </option>
                ))}
              </>
            )}
          </select>
        </div>

        {/* Tahun: hanya untuk dataset yang memiliki kolom tahun */}
        {hasYear && (
          <div className={isViewer ? 'lg:col-span-2' : 'lg:col-span-1'}>
            <label
              htmlFor="table-year"
              className={labelClass}
            >
              Tahun
            </label>

            <select
              id="table-year"
              value={selectedYear}
              onChange={(e) => onYearChange(e.target.value)}
              className="w-full px-2 py-2 text-xs text-gray-800 bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 transition-all focus:ring-primary/20 focus:border-primary"
            >
              {yearOptions.map((year) => (
                <option key={year} value={String(year)}>
                  {year}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Jumlah baris (disembunyikan untuk Pimpinan agar filter tetap ringkas) */}
        {!isViewer && (
          <div className={hasYear ? 'lg:col-span-1' : 'lg:col-span-2'}>
            <label
              htmlFor="table-page-size"
              className="block text-2xs font-semibold text-gray-600 mb-1"
            >
              Baris
            </label>

            <select
              id="table-page-size"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="w-full px-3 py-2 text-xs text-gray-800 bg-white border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            >
              <option value={5}>5</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
            </select>
          </div>
        )}
      </div>
    </div>
  )
}
