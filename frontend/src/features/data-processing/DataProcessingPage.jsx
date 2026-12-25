import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Database,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Play,
  Circle,
  GraduationCap,
  HeartPulse,
  Wallet,
  Users,
  BarChart3,
  FileSpreadsheet,
} from 'lucide-react'
import { datasetsApi, categoriesApi } from '@/api'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { SegmentedControl } from '@/components/ui/SegmentedControl'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatEnumLabel, humanizeText } from '@/utils/displayText'
import { FileDropzone } from './FileDropzone'
import { ProcessingQueue } from './ProcessingQueue'
import { DatasetPreview } from './DatasetPreview'
import { MatchReport } from './MatchReport'

const WORKFLOW_TABS = [
  { value: 'all', label: 'Semua Bagian' },
  { value: 'upload', label: 'Unggah Berkas' },
  { value: 'workspace', label: 'Antrean & Pratinjau' },
  { value: 'completeness', label: 'Kelengkapan & Analisis' },
]

const ANALYSIS_MODULE_LABELS = {
  'Correlation Matrix Lengkap': 'Matriks Korelasi Lengkap',
  'K-Means Clustering': 'Pengelompokan Wilayah',
  'Cluster Profiling': 'Profil Klaster Wilayah',
  'Rule-Based Recommendation': 'Usulan Program Prioritas',
  TOPSIS: 'Pemeringkatan Prioritas (TOPSIS)',
  'Statistik Deskriptif': 'Statistik Deskriptif',
  'Korelasi Parsial': 'Korelasi Parsial',
}

const ANALYSIS_STATUS_LABELS = {
  'Kandidat siap': 'Siap sebagian',
  'Siap dijalankan': 'Siap dijalankan',
  'Menunggu data': 'Menunggu data',
}

const RELATED_INDICATOR_LABELS = {
  'Denominator Penduduk Model Multisektor': 'Jumlah penduduk pembagi indikator multisektor',
  'PBI-JK, PKH, Sembako & Target Kemiskinan': 'PBI-JK, PKH, Sembako, dan target kemiskinan',
  'Sebaran RS, Puskesmas, Klinik & Posyandu': 'Sebaran rumah sakit, puskesmas, klinik, dan posyandu',
  'Statistik Satuan Pendidikan & Peserta Didik': 'Statistik satuan pendidikan dan peserta didik',
  'Struktur Pekerjaan & Ketenagakerjaan': 'Struktur pekerjaan dan ketenagakerjaan',
  'Profil Pendidikan Penduduk Usia 15+': 'Profil pendidikan penduduk usia 15 tahun ke atas',
  'Rincian Sekolah SD–SMP–SMA Rusak': 'Rincian kerusakan sarana SD, SMP, dan SMA',
}

function formatUnitLabel(rawUnit) {
  const normalized = String(rawUnit || '').trim().toLowerCase()
  if (!normalized || normalized === 'kel.' || normalized === 'kel') return 'kelurahan'
  if (normalized === 'kec.' || normalized === 'kec') return 'kecamatan'
  if (normalized === 'kota') return 'kota'
  return formatEnumLabel(rawUnit) || rawUnit
}

function formatValidationNote(text) {
  if (!text) return ''
  return humanizeText(
    String(text)
      .replace(/kosong\s*\/\s*NULL/gi, 'kosong')
      .replace(/\bNULL\b/g, 'kosong')
      .replace(/\bSituahEngine\b/gi, 'analisis SITUAH')
      .replace(/\bkel\.(?=\s|[.,;)]|$)/gi, 'kelurahan')
      .replace(/\bkec\.(?=\s|[.,;)]|$)/gi, 'kecamatan')
      .replace(/\s*;\s*/g, ', ')
  )
}

function formatAnalysisModuleName(name) {
  const raw = String(name || '').trim()
  return ANALYSIS_MODULE_LABELS[raw] || humanizeText(raw)
}

function formatAnalysisStatus(status) {
  const raw = String(status || '').trim()
  return ANALYSIS_STATUS_LABELS[raw] || formatEnumLabel(raw) || humanizeText(raw)
}

function formatRelatedIndicators(text) {
  const raw = String(text || '').trim()
  return RELATED_INDICATOR_LABELS[raw] || humanizeText(raw)
}

export function DataProcessingPage() {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const { addToast } = useUIStore()

  const [activeTab, setActiveTab] = useState('all')
  const [selectedDataset, setSelectedDataset] = useState(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [itemToDelete, setItemToDelete] = useState(null)
  const [pipelineResult, setPipelineResult] = useState(null)
  const [completenessYear, setCompletenessYear] = useState('')
  const [isRefreshingQueue, setIsRefreshingQueue] = useState(false)
  const [expandedSectors, setExpandedSectors] = useState({
    Pendidikan: true,
    Kesehatan: true,
    Sosial: true,
    Kemiskinan: true,
    Kependudukan: false,
  })

  const invalidateDownstreamPipeline = () => {
    const keys = [
      'datasets',
      'dataset-completeness',
      'dataTable',
      'dataTableDatasets',
      'analysisOverview',
      'ml-analysis-overview',
      'insights',
      'recommendations',
      'dashboard-summary',
      'dashboard-trend',
      'dashboard-correlation',
      'dashboard-top-insight',
      'dashboard-recommendations',
      'dashboard-map',
    ]
    keys.forEach((key) => {
      queryClient.invalidateQueries({ queryKey: [key] })
    })
  }

  const completenessQuery = useQuery({
    queryKey: ['dataset-completeness', completenessYear || 'latest'],
    queryFn: () => datasetsApi.getCompleteness(completenessYear || undefined),
    retry: false,
  })

  useEffect(() => {
    if (!completenessYear && completenessQuery.data?.tahun) {
      setCompletenessYear(String(completenessQuery.data.tahun))
    }
  }, [completenessYear, completenessQuery.data?.tahun])

  // 1. Fetch Categories & Dataset Schemas
  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: categoriesApi.getAll,
  })

  const schemasQuery = useQuery({
    queryKey: ['dataset-schemas'],
    queryFn: datasetsApi.getSchemas,
    retry: false,
  })

  // 2. Fetch Datasets queue with polling if any dataset is processing
  const datasetsQuery = useQuery({
    queryKey: ['datasets'],
    queryFn: datasetsApi.getAll,
    refetchInterval: (query) => {
      const data = query.state.data
      const hasProcessing = data?.results?.some((item) => item.status === 'processing')
      return hasProcessing ? 2500 : false
    },
  })

  const datasets = datasetsQuery.data?.results || []
  const activeDataset = selectedDataset || datasets[0] || null

  // 3. Fetch Preview for Active Dataset
  const previewQuery = useQuery({
    queryKey: ['dataset-preview', activeDataset?.id],
    queryFn: () => datasetsApi.getPreview(activeDataset?.id),
    enabled: Boolean(activeDataset?.id),
  })

  // 4. Fetch Match Report for Active Dataset
  const matchReportQuery = useQuery({
    queryKey: ['dataset-match-report', activeDataset?.id],
    queryFn: () => datasetsApi.getMatchReport(activeDataset?.id),
    enabled: Boolean(activeDataset?.id),
  })

  // Mutations
  const uploadMutation = useMutation({
    mutationFn: ({ formData, onProgress }) => datasetsApi.upload(formData, onProgress),
    onSuccess: (newDataset) => {
      queryClient.invalidateQueries({ queryKey: ['datasets'] })
      setSelectedDataset(newDataset)
      addToast({
        type: 'success',
        title: 'Berkas Berhasil Diunggah',
        message: 'Berkas telah diperiksa. Klik "Proses & Simpan Data" untuk menyimpan ke basis data.',
      })
    },
    onError: (err) => {
      addToast({
        type: 'danger',
        title: 'Gagal Mengunggah',
        message: humanizeText(err?.response?.data?.detail) || 'Terjadi kesalahan saat mengunggah berkas.',
      })
    },
  })

  const processMutation = useMutation({
    mutationFn: (id) => datasetsApi.processDataset(id),
    onSuccess: (res) => {
      invalidateDownstreamPipeline()
      if (res?.dataset) {
        setSelectedDataset(res.dataset)
      }
      queryClient.invalidateQueries({ queryKey: ['dataset-preview', activeDataset?.id] })
      setPipelineResult({
        rowsSaved: res?.rows_saved || 0,
        recommendations: res?.recommendations || {},
      })
      const isReadyNow = res?.recommendations?.status_analisis === 'siap_dijalankan'
      addToast({
        type: 'success',
        title: 'Data Berhasil Disimpan',
        message: isReadyNow
          ? `${res?.rows_saved || 0} baris disimpan. Seluruh 12 indikator utama siap dijalankan pada bagian Manajemen Dataset.`
          : `${res?.rows_saved || 0} baris disimpan ke basis data. Analisis menunggu kelengkapan indikator sektor lainnya.`,
      })
    },
    onError: (err) => {
      addToast({
        type: 'danger',
        title: 'Gagal Memproses Data',
        message:
          humanizeText(err?.response?.data?.detail) ||
          (err?.code === 'ECONNABORTED'
            ? 'Waktu tunggu server habis. Periksa Tabel Data karena proses di server mungkin telah selesai.'
            : humanizeText(err?.message) || 'Terjadi kesalahan sistem saat memproses data.'),
      })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id) => datasetsApi.deleteDataset(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['datasets'] })
      if (selectedDataset?.id === itemToDelete?.id) {
        setSelectedDataset(null)
      }
      setDeleteDialogOpen(false)
      setItemToDelete(null)
      addToast({
        type: 'success',
        title: 'Berkas Dihapus',
        message: 'Berkas telah dihapus dari daftar pengolahan data.',
      })
    },
    onError: (err) => {
      addToast({
        type: 'danger',
        title: 'Gagal Menghapus Berkas',
        message: humanizeText(err?.response?.data?.detail) || 'Terjadi kesalahan saat menghapus berkas dari antrean.',
      })
    },
  })

  const syncSidatinMutation = useMutation({
    mutationFn: datasetsApi.syncSidatin,
    onSuccess: (res) => {
      invalidateDownstreamPipeline()
      addToast({
        type: 'success',
        title: 'Sinkronisasi SIDATIN Berhasil',
        message: `${res.syncedRecords || 0} rekomendasi tersinkronisasi dari basis data.`,
      })
    },
    onError: () => {
      addToast({
        type: 'danger',
        title: 'Sinkronisasi Gagal',
        message: 'Tidak dapat menjalankan sinkronisasi basis data saat ini.',
      })
    },
  })

  const runAnalysisMutation = useMutation({
    mutationFn: (tahun) => datasetsApi.runAnalysis({ tahun }),
    onSuccess: (res) => {
      invalidateDownstreamPipeline()
      setPipelineResult({
        rowsSaved: res?.jumlah_kelurahan || 36,
        recommendations: res?.recommendations || { jumlah_rekomendasi: res?.jumlah_rekomendasi || 0 },
      })
      addToast({
        type: 'success',
        title: `Analisis Tahun ${res?.tahun} Selesai`,
        message: humanizeText(res?.message) || 'Pemrosesan analisis multisektor berhasil dijalankan.',
      })
    },
    onError: (err) => {
      const detail =
        humanizeText(err?.response?.data?.detail) ||
        humanizeText(err?.response?.data?.message) ||
        (err?.code === 'ECONNABORTED'
          ? 'Waktu pemrosesan server habis. Silakan coba jalankan kembali.'
          : humanizeText(err?.message)) ||
        'Terjadi kesalahan saat menjalankan analisis multisektor.'
      addToast({
        type: 'danger',
        title: 'Gagal Menjalankan Analisis',
        message: detail,
      })
    },
  })

  const handleUpload = (formData, onProgress) => {
    return uploadMutation.mutateAsync({ formData, onProgress })
  }

  const handlePromptDelete = (dataset) => {
    setItemToDelete(dataset)
    setDeleteDialogOpen(true)
  }

  const handleConfirmDelete = () => {
    if (itemToDelete) {
      deleteMutation.mutate(itemToDelete.id)
    }
  }

  const handleRefreshQueue = async () => {
    if (isRefreshingQueue) return
    setIsRefreshingQueue(true)
    try {
      const result = await datasetsQuery.refetch()
      if (result.isError) throw result.error
      const total = result.data?.results?.length ?? datasets.length
      addToast({
        type: 'success',
        title: 'Antrean Diperbarui',
        message: `Daftar antrean berhasil disegarkan (${total} berkas).`,
      })
    } catch (err) {
      addToast({
        type: 'danger',
        title: 'Gagal Menyegarkan Antrean',
        message: humanizeText(err?.response?.data?.detail) || 'Tidak dapat memuat ulang antrean pemrosesan saat ini.',
      })
    } finally {
      setIsRefreshingQueue(false)
    }
  }

  const completeness = completenessQuery.data
  const hasCompleteness = Boolean(completeness?.dataset_progress || completeness?.sektor_progress)

  const uploadSection = (
    <FileDropzone
      categories={categoriesQuery.data?.results || []}
      schemas={(schemasQuery.data?.schemas || []).filter((s) => s.key !== 'penyakit')}
      onUpload={handleUpload}
      isUploading={uploadMutation.isPending}
    />
  )

  const workspaceSection = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-5 flex flex-col [&>*]:flex-1">
        <ProcessingQueue
          datasets={datasets}
          selectedDatasetId={activeDataset?.id}
          onSelectDataset={(d) => setSelectedDataset(d)}
          onDeleteDataset={handlePromptDelete}
          isLoading={datasetsQuery.isLoading}
          isError={datasetsQuery.isError}
          onRetry={() => datasetsQuery.refetch()}
        />
      </div>

      <div className="lg:col-span-7 flex flex-col gap-6">
        <DatasetPreview
          previewData={previewQuery.data}
          isLoading={previewQuery.isLoading}
          isError={previewQuery.isError}
          onRetry={() => previewQuery.refetch()}
          datasetName={activeDataset?.name}
          datasetStatus={activeDataset?.status}
          isProcessing={processMutation.isPending}
          onProcess={() => processMutation.mutate(activeDataset?.id)}
          onDelete={() => handlePromptDelete(activeDataset)}
        />

        <MatchReport
          reportData={matchReportQuery.data}
          isLoading={matchReportQuery.isLoading}
          isError={matchReportQuery.isError}
          onRetry={() => matchReportQuery.refetch()}
          datasetName={activeDataset?.name}
        />
      </div>
    </div>
  )

  const renderCompleteness = () => {
    if (!hasCompleteness) return null
    const comp = completeness
    const dataYears = comp.available_data_years || []
    const yearChoices = Array.from(new Set([...dataYears, 2027, 2028].map((y) => Number(y)))).sort(
      (a, b) => b - a
    )
    const sectorIconMap = {
      Pendidikan: GraduationCap,
      Kesehatan: HeartPulse,
      'Ekonomi & Kependudukan': Wallet,
      Ekonomi: Wallet,
      Sosial: Users,
      Kemiskinan: BarChart3,
      Kependudukan: Database,
    }
    const canRunMultisector = Boolean(comp.readiness?.feature_ready)
    const sectorList = comp.dataset_progress || comp.sektor_progress || []
    const totalFiles = comp.jumlah_dataset_total ?? comp.jumlah_indikator_total ?? 16
    const availFiles = comp.jumlah_dataset_tersedia ?? comp.jumlah_indikator_tersedia ?? 0
    const pctComplete = comp.persentase_kelengkapan_dataset ?? comp.persentase_kelengkapan ?? 0
    const missingPrimaryDatasets = comp.jumlah_dataset_utama_kurang ?? comp.jumlah_fitur_utama_kurang ?? 0
    const availPrimaryDatasets = comp.jumlah_dataset_utama_tersedia ?? 0

    return (
      <section className="space-y-4">
        {/* Header Manajemen Dataset */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-gray-900">Manajemen Dataset</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Kelengkapan keseluruhan {totalFiles} dataset tahunan per kategori
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <label htmlFor="completeness-year" className="text-xs font-semibold text-gray-600">
                Tahun Dataset
              </label>
              <select
                id="completeness-year"
                value={String(comp.tahun || completenessYear || '')}
                onChange={(e) => setCompletenessYear(e.target.value)}
                className="h-8 px-3 rounded-lg border border-surface-border bg-white text-xs font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                {yearChoices.map((yr) => (
                  <option key={yr} value={String(yr)}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
            <span className="inline-flex h-8 items-center rounded-full bg-primary-light px-3 text-xs font-bold tabular-nums text-primary">
              {Number(pctComplete).toFixed(1)}%
            </span>
            <span className="text-xs font-semibold text-gray-700">
              {availFiles} dari {totalFiles} file dataset
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Kiri: Progres Kelengkapan File Dataset per Sektor */}
          <Card className="lg:col-span-7 h-full flex flex-col p-5 gap-4">
            <div className="rounded-xl border border-surface-border bg-slate-50/80 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-gray-600">
                  Kelengkapan keseluruhan dataset ({availPrimaryDatasets} dari 8 dataset utama siap)
                </span>
                <Badge variant={canRunMultisector ? 'success' : 'warning'} size="xs">
                  {comp.readiness?.status === 'READY'
                    ? 'Seluruh dataset dan target siap'
                    : comp.readiness?.status === 'TARGET_INCOMPLETE'
                    ? 'Dataset utama siap, target kemiskinan tertahan'
                    : comp.readiness?.status === 'INVALID'
                    ? 'Perlu perbaikan nilai data'
                    : 'Menunggu kelengkapan dataset'}
                </Badge>
              </div>
              <div className="w-full h-2.5 rounded-full bg-gray-200 overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-all duration-300"
                  style={{ width: `${Math.min(100, Number(pctComplete))}%` }}
                />
              </div>
            </div>

            <div className="flex-1 space-y-2">
              {sectorList.map((sec) => {
                const IconComp = sectorIconMap[sec.sektor] || Database
                const isOpen = Boolean(expandedSectors[sec.sektor])
                const fileItems = sec.datasets || sec.indikator || []
                return (
                  <div key={sec.sektor} className="rounded-xl border border-surface-border bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSectors((prev) => ({ ...prev, [sec.sektor]: !prev[sec.sektor] }))
                      }
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 transition text-left"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-lg bg-primary-light text-primary flex items-center justify-center shrink-0">
                          <IconComp className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <p className="text-xs font-bold text-gray-900">{sec.sektor}</p>
                          <p className="text-[11px] text-gray-500">
                            {sec.tersedia} dari {sec.total} berkas tersedia
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={sec.lengkap ? 'success' : 'warning'} size="xs">
                          {sec.lengkap ? 'Lengkap' : 'Belum lengkap'}
                        </Badge>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-gray-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-gray-400" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-gray-100 p-3 grid grid-cols-1 md:grid-cols-2 gap-2.5 bg-slate-50/40">
                        {fileItems.map((ds) => {
                          const unitLabel = formatUnitLabel(ds.unit_label)
                          const unitFilled = ds.unit_terisi ?? ds.kelurahan_terisi ?? 0
                          const unitTarget = ds.target_unit ?? ds.target_kelurahan ?? 36
                          return (
                            <div
                              key={ds.key || ds.fitur}
                              className="flex flex-col gap-1.5 rounded-lg border border-gray-100 bg-white p-2.5 text-xs"
                            >
                              <div className="flex items-start gap-2 min-w-0">
                                {ds.tersedia ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                ) : (
                                  <Circle className="w-4 h-4 text-gray-300 shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span
                                      className={`truncate ${ds.tersedia ? 'text-gray-900 font-semibold' : 'text-gray-700 font-medium'}`}
                                    >
                                      {ds.label}
                                    </span>
                                    {ds.is_model_primary ? (
                                      <span className="px-1.5 py-0.5 rounded bg-primary-light text-primary text-[9px] font-semibold shrink-0">
                                        Dataset Utama
                                      </span>
                                    ) : ds.is_target ? (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 text-[9px] font-semibold shrink-0">
                                        Target Kemiskinan
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 text-[9px] font-medium shrink-0">
                                        Pendukung
                                      </span>
                                    )}
                                  </div>
                                  {ds.indikator_terkait && (
                                    <p className="text-[10px] text-gray-500 truncate mt-0.5">
                                      {formatRelatedIndicators(ds.indikator_terkait)}
                                    </p>
                                  )}
                                  {ds.catatan_validasi && (
                                    <p className="text-[10px] text-rose-600 font-medium mt-0.5">
                                      {formatValidationNote(ds.catatan_validasi)}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span className="pl-6 text-[10px] tabular-nums">
                                {ds.tersedia ? (
                                  <span className="text-emerald-700 font-semibold">
                                    Tersedia ({unitFilled}/{unitTarget} {unitLabel}
                                    {ds.ditahan ? ' · target ditahan' : ''})
                                  </span>
                                ) : ds.has_invalid_values ? (
                                  <span className="text-rose-700 font-semibold">
                                    Perlu unggah ulang ({unitFilled}/{unitTarget} {unitLabel})
                                  </span>
                                ) : ds.ditahan ? (
                                  <span className="text-amber-700 font-semibold">
                                    Target ditahan ({unitFilled}/{unitTarget} {unitLabel})
                                  </span>
                                ) : (
                                  <span className="text-gray-500">
                                    Belum lengkap ({unitFilled}/{unitTarget} {unitLabel})
                                  </span>
                                )}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </Card>

          {/* Kanan: Kesiapan Analisis per Metode & Tombol Eksekusi Model */}
          <Card className="lg:col-span-5 h-full flex flex-col p-5 gap-4">
            <div>
              <h3 className="text-sm font-bold text-gray-900">Kesiapan Analisis Tahun {comp.tahun}</h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Setiap modul menentukan kecukupan dataset secara mandiri tanpa mengganggu analisis tahun sebelumnya.
              </p>
            </div>

            <div className="divide-y divide-gray-100 rounded-xl border border-surface-border bg-slate-50/50">
              {(comp.kesiapan_analisis || []).map((mod) => (
                <div key={mod.key} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-gray-800">{formatAnalysisModuleName(mod.nama)}</span>
                  <Badge variant={mod.siap ? 'success' : 'neutral'} size="xs">
                    {formatAnalysisStatus(mod.status)}
                  </Badge>
                </div>
              ))}
            </div>

            <div className="mt-auto pt-3 border-t border-gray-100 space-y-2">
              <Button
                variant="primary"
                size="sm"
                leftIcon={Play}
                disabled={!canRunMultisector}
                loading={runAnalysisMutation.isPending}
                onClick={() => runAnalysisMutation.mutate(comp.tahun)}
                className="w-full font-bold py-2.5"
              >
                {runAnalysisMutation.isPending ? 'Memproses Analisis...' : 'Jalankan Analisis Multisektor'}
              </Button>
              <p className="text-[11px] text-center text-gray-500">
                {canRunMultisector
                  ? `Seluruh 8 berkas dataset utama tahun ${comp.tahun} lengkap (36 dari 36 kelurahan) dan siap dianalisis.`
                  : missingPrimaryDatasets > 0
                  ? `Lengkapi ${missingPrimaryDatasets} berkas dataset utama yang belum tersedia untuk mengaktifkan analisis penuh.`
                  : formatValidationNote(comp.readiness?.pesan) || 'Periksa validasi nilai indikator pada dataset tahun ini.'}
              </p>
            </div>
          </Card>
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-6">
      {/* 1. Page Header */}
      <PageHeader
        title="Pengolahan Data Sektoral"
        description="Unggah berkas data sektoral sesuai tahun data untuk diteruskan ke Tabel Data, Analisis Data, Insight, dan Rekomendasi"
        badgeText="Admin dan Operator"
        badgeVariant="info"
        actions={
          <>
            {user?.role === 'admin' && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={RefreshCw}
                onClick={() => syncSidatinMutation.mutate()}
                loading={syncSidatinMutation.isPending}
                className="border-primary/20 text-primary hover:bg-primary-light"
              >
                {syncSidatinMutation.isPending ? 'Menyinkronkan...' : 'Sinkronisasi SIDATIN'}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              leftIcon={Database}
              onClick={handleRefreshQueue}
              loading={isRefreshingQueue || datasetsQuery.isFetching}
            >
              {isRefreshingQueue || datasetsQuery.isFetching ? 'Menyegarkan...' : 'Segarkan Antrean'}
            </Button>
          </>
        }
      />

      {/* Pipeline Sync Banner */}
      {pipelineResult && (
        <div className="p-4 rounded-xl bg-emerald-50/80 border border-emerald-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="text-xs text-emerald-900">
              <p className="font-semibold">
                {pipelineResult.rowsSaved} baris data baru berhasil disimpan ke basis data dan seluruh modul telah diperbarui.
              </p>
              <p className="text-[11px] text-emerald-700 mt-0.5">
                Total rekomendasi: {pipelineResult.recommendations?.jumlah_rekomendasi ?? 0} (
                {pipelineResult.recommendations?.dibuat ?? 0} baru,{' '}
                {pipelineResult.recommendations?.diperbarui ?? 0} diperbarui).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/data-table"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs font-medium text-emerald-800 hover:bg-emerald-100/60"
            >
              <span>Tabel Data</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
            <Link
              to="/analisis-data"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs font-medium text-emerald-800 hover:bg-emerald-100/60"
            >
              <span>Analisis Data</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
            <Link
              to="/insight"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-200 text-xs font-medium text-emerald-800 hover:bg-emerald-100/60"
            >
              <span>Insight</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
            <Link
              to="/rekomendasi"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <span>Rekomendasi</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>
      )}

      {/* 2. Navigasi Tab Workflow */}
      <div className="overflow-x-auto pb-0.5">
        <SegmentedControl
          ariaLabel="Bagian pengolahan data"
          options={WORKFLOW_TABS}
          value={activeTab}
          onChange={setActiveTab}
        />
      </div>

      {/* 3. Area kerja */}
      {activeTab === 'all' ? (
        <div className="space-y-6">
          {uploadSection}
          {workspaceSection}
          {renderCompleteness()}
        </div>
      ) : activeTab === 'upload' ? (
        uploadSection
      ) : activeTab === 'workspace' ? (
        workspaceSection
      ) : (
        renderCompleteness() || (
          <Card className="p-8 text-center text-xs text-gray-500">
            {completenessQuery.isLoading
              ? 'Memuat kelengkapan dataset...'
              : 'Data kelengkapan dataset belum tersedia.'}
          </Card>
        )
      )}

      {/* Confirmation Dialog for Deleting Dataset */}
      <ConfirmDialog
        isOpen={deleteDialogOpen}
        onClose={() => {
          setDeleteDialogOpen(false)
          setItemToDelete(null)
        }}
        onConfirm={handleConfirmDelete}
        title="Hapus Berkas Dataset"
        message={`Apakah Anda yakin ingin menghapus "${itemToDelete?.name}"? Berkas yang dihapus tidak dapat dipulihkan kembali.`}
        confirmLabel="Hapus Berkas"
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  )
}
