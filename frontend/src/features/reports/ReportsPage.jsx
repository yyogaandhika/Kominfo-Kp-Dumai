import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  FileText,
  Download,
  Plus,
  Search,
  Clock,
  Printer,
  FileSpreadsheet,
  ShieldCheck,
  Eye,
  X,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { useUIStore } from '@/store/useUIStore'
import { useAuthStore } from '@/store/useAuthStore'
import { reportsApi } from '@/api/reports'
import { INSTITUTION, APP } from '@/config/institution'
import { cn } from '@/utils/cn'
import { formatEnumLabel, humanizeText, toTitleCaseRegion } from '@/utils/displayText'

const FORMAT_FILTER_OPTIONS = [
  { key: 'SEMUA', label: 'Semua' },
  { key: 'PDF', label: 'PDF' },
  { key: 'EXCEL', label: 'Excel' },
  { key: 'WORD', label: 'Word' },
]

function getDownloadFormatHint(fmt) {
  if (fmt === 'Excel') return 'berkas tabel (.csv)'
  if (fmt === 'Word') return 'berkas dokumen teks (.doc)'
  return 'berkas teks ringkasan (.txt)'
}

function formatIndonesianThousands(text) {
  return String(text ?? '').replace(/\b(\d{1,3}),(?=\d{3}(?:,|\b))/g, '$1.')
}

function formatReportHighlight(line) {
  const cleaned = formatIndonesianThousands(humanizeText(line))
  if (!cleaned) return ''
  return cleaned
    .replace(/^Cakupan Wilayah:\s*/i, 'Cakupan pemantauan meliputi ')
    .replace(/^Pencatatan Bantuan Sosial:\s*/i, 'Pada bidang bantuan sosial tercatat ')
    .replace(/^Ketenagakerjaan\s*&\s*Infrastruktur:\s*/i, 'Pada bidang ketenagakerjaan dan sarana pendidikan tercatat ')
    .replace(/^Kondisi Sarana SD-SMP:\s*/i, 'Pada kondisi sarana pendidikan SD–SMP tercatat ')
}

function formatReportRecommendation(line) {
  const raw = String(line ?? '').trim()
  if (!raw) return ''

  let priorityText = ''
  let body = raw
  const prioMatch = body.match(/^\[([^\]]+)\]\s*(.*)$/)
  if (prioMatch) {
    priorityText = formatEnumLabel(prioMatch[1]).toLowerCase()
    body = prioMatch[2]
  }

  let schoolNote = ''
  const schoolSplit = body.split(/\s*\|\s*Sekolah prioritas:\s*/i)
  if (schoolSplit.length > 1) {
    body = schoolSplit[0]
    schoolNote = schoolSplit[1].trim()
  }

  let opdText = ''
  const opdSplit = body.split(/\s*[—-]\s*OPD:\s*/i)
  if (opdSplit.length > 1) {
    body = opdSplit[0]
    opdText = humanizeText(opdSplit[1].trim())
  }

  let kelurahan = ''
  let kecamatan = ''
  const locMatch = body.match(/\(([^)]+)\)\s*$/)
  if (locMatch) {
    body = body.slice(0, locMatch.index).trim()
    const parts = locMatch[1].split(',').map((p) => toTitleCaseRegion(p.trim())).filter(Boolean)
    if (parts.length >= 2) {
      kelurahan = parts[0]
      kecamatan = parts[1]
    } else if (parts.length === 1) {
      kelurahan = parts[0]
    }
  }

  // Hapus kode aturan internal seperti "R-E01 • " dan nama wilayah berulang di akhir judul
  body = body.replace(/^R-[A-Z]\d+\s*[•·-]\s*/i, '').trim()
  body = body.replace(/\s+-\s+[^-]+$/, '').trim()
  const programName = humanizeText(body)

  let locationClause = ''
  if (kelurahan && kecamatan && kelurahan.toLowerCase() !== kecamatan.toLowerCase()) {
    locationClause = ` di Kelurahan ${kelurahan}, Kecamatan ${kecamatan}`
  } else if (kelurahan || kecamatan) {
    locationClause = ` di wilayah ${kelurahan || kecamatan}`
  }

  const priorityClause = priorityText ? ` dengan prioritas ${priorityText}` : ''
  const opdClause = opdText ? ` melalui koordinasi bersama ${opdText}` : ''
  const schoolClause = schoolNote ? ` (fokus sekolah: ${humanizeText(schoolNote)})` : ''

  return `Pelaksanaan ${programName}${locationClause}${priorityClause}${opdClause}${schoolClause}.`
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function buildPrintableReportHtml(report) {
  const cleanTitle = humanizeText(report.title)
  const cleanCategory = formatEnumLabel(report.category)
  const cleanRegion = toTitleCaseRegion(report.region || 'Seluruh Kota Dumai')
  const docNumber = `DISKOMINFO/TUAH/${new Date().getFullYear()}/${report.id.toString().padStart(4, '0')}`
  const publishedDate =
    report.created_at ||
    new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  const highlights = (
    report.executive_summary?.highlights?.length
      ? report.executive_summary.highlights
      : [
          'Wilayah prioritas pemantauan: Dumai Barat dan Dumai Timur.',
          'Indikator sektoral terhubung dengan basis data SI TUAH Kota Dumai.',
        ]
  ).map((line, i) => `<p style="margin:4px 0;"><strong>${i + 1}.</strong> ${escapeHtml(formatReportHighlight(line))}</p>`)
  const recs = (report.executive_summary?.recommendations || []).map(
    (recLine, i) => `<p style="margin:4px 0;"><strong>${i + 1}.</strong> ${escapeHtml(formatReportRecommendation(recLine))}</p>`
  )

  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(cleanTitle)}</title>
    <style>
      @page { size: A4; margin: 18mm 20mm; }
      body { font-family: 'Times New Roman', Georgia, serif; color: #111827; margin: 0; line-height: 1.5; font-size: 11.5pt; }
      .kop { text-align: center; border-bottom: 3px double #111827; padding-bottom: 10px; margin-bottom: 16px; }
      .kop h1 { font-size: 14pt; margin: 0; letter-spacing: 0.5px; text-transform: uppercase; }
      .kop h2 { font-size: 12pt; margin: 2px 0 4px; text-transform: uppercase; }
      .kop p { font-family: Arial, sans-serif; font-size: 9pt; color: #4b5563; margin: 2px 0; }
      .meta { font-family: Arial, sans-serif; font-size: 10pt; margin-bottom: 14px; }
      .meta-row { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 4px; }
      .box { font-family: Arial, sans-serif; font-size: 10pt; border: 1px solid #d1d5db; border-radius: 6px; padding: 12px 14px; background: #f9fafb; margin: 12px 0 16px; }
      .box p { margin: 4px 0; }
      .box ul { margin: 6px 0 0; padding-left: 18px; }
      .box li { margin: 3px 0; }
      .body-text { font-family: Arial, sans-serif; font-size: 10.5pt; text-align: justify; }
      .sign { margin-top: 32px; display: flex; justify-content: flex-end; font-family: Arial, sans-serif; font-size: 10pt; }
      .sign-inner { text-align: center; min-width: 220px; }
      .sign-space { height: 56px; }
    </style>
  </head>
  <body>
    <div class="kop">
      <h1>${escapeHtml(INSTITUTION.government)}</h1>
      <h2>${escapeHtml(INSTITUTION.agency)}</h2>
      <p>${escapeHtml(INSTITUTION.address)}</p>
      <p>Laman: dumaikota.go.id &bull; Pos-el: ${escapeHtml(INSTITUTION.email)} &bull; Telp: ${escapeHtml(INSTITUTION.phone)}</p>
    </div>
    <div class="meta">
      <div class="meta-row">
        <span><strong>Nomor:</strong> ${escapeHtml(docNumber)}</span>
        <span>Dumai, ${escapeHtml(publishedDate)}</span>
      </div>
      <div><strong>Hal:</strong> ${escapeHtml(cleanTitle)}</div>
      <div><strong>Klasifikasi:</strong> Laporan Sektoral &middot; ${escapeHtml(cleanCategory)}</div>
    </div>
    <div class="body-text">
      <p>Berdasarkan pemantauan data sektoral Kota Dumai periode <strong>${escapeHtml(report.period)}</strong> untuk cakupan <strong>${escapeHtml(cleanRegion)}</strong>, bersama ini disampaikan penjelasan hasil laporan serta rekomendasi tindak lanjut sebagai berikut:</p>
      <div style="margin:12px 0 14px;">
        <p style="margin:0 0 6px;"><strong>A. Ringkasan Kondisi Data Daerah</strong></p>
        <div style="padding-left:14px;">
          ${highlights.join('')}
        </div>
      </div>
      ${recs.length ? `<div style="margin:12px 0 16px;">
        <p style="margin:0 0 6px;"><strong>B. Rekomendasi Kebijakan dan Tindak Lanjut</strong></p>
        <div style="padding-left:14px;">
          ${recs.join('')}
        </div>
      </div>` : ''}
      <p>Demikian dokumen laporan ini diterbitkan secara sah melalui sistem terintegrasi <strong>${escapeHtml(APP.name)} ${escapeHtml(INSTITUTION.agencyShort)}</strong> untuk dipergunakan sebagaimana mestinya.</p>
    </div>
    <div class="sign">
      <div class="sign-inner">
        <div>Mengetahui,</div>
        <div style="font-weight:bold;margin-top:2px;">${escapeHtml(INSTITUTION.head.title)}</div>
        <div class="sign-space"></div>
        <div style="font-weight:bold;text-decoration:underline;">${escapeHtml(INSTITUTION.head.name)}</div>
        ${INSTITUTION.head.nip ? `<div style="font-size:9pt;color:#4b5563;">NIP. ${escapeHtml(INSTITUTION.head.nip)}</div>` : ''}
      </div>
    </div>
  </body>
</html>`
}

export function ReportsPage() {
  const { user } = useAuthStore()
  const isViewer = user?.role === 'viewer'
  const { addToast } = useUIStore()
  const queryClient = useQueryClient()

  // Form State (semua field wajib diisi/dipilih sebelum terbit)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('')
  const [period, setPeriod] = useState('')
  const [format, setFormat] = useState('')
  const [region, setRegion] = useState('')
  const [includeAI, setIncludeAI] = useState(true)
  const [showValidationErrors, setShowValidationErrors] = useState(false)

  // Filter & Search State
  const [searchQuery, setSearchQuery] = useState('')
  const [formatFilter, setFormatFilter] = useState('SEMUA')
  const [previewReport, setPreviewReport] = useState(null)
  const [downloadingId, setDownloadingId] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const trimmedTitle = title.trim()
  const isTitleValid = trimmedTitle.length > 0
  const isCategoryValid = Boolean(category)
  const isPeriodValid = Boolean(period)
  const isRegionValid = Boolean(region)
  const isFormatValid = ['PDF', 'Excel', 'Word'].includes(format)
  const isFormComplete =
    isTitleValid && isCategoryValid && isPeriodValid && isRegionValid && isFormatValid

  // Fetch reports
  const { data: reportsData, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['reports'],
    queryFn: () => reportsApi.getAll(),
    staleTime: 0,
  })

  const handleRefresh = async () => {
    try {
      const result = await refetch()
      if (result.isError) throw result.error
      addToast({
        type: 'success',
        title: 'Daftar Laporan Disegarkan',
        message: 'Arsip dokumen laporan berhasil diperbarui.',
      })
    } catch (err) {
      addToast({
        type: 'danger',
        title: 'Gagal Menyegarkan Laporan',
        message:
          err?.response?.data?.detail ||
          'Terjadi kendala saat memperbarui daftar laporan.',
      })
    }
  }

  const reportsList = reportsData?.results || []
  const reportSummary = reportsData?.summary
  const computedPdfPct = reportsList.length
    ? `${Math.round(
        (reportsList.filter((r) => String(r.format).toUpperCase() === 'PDF').length /
          reportsList.length) *
          100
      )}%`
    : '0%'
  const topSectorLabel = formatEnumLabel(
    reportSummary?.top_sector || reportsList[0]?.category || 'Kemiskinan'
  )
  const topSectorCount = reportSummary?.top_sector_count ?? reportsList.length
  const readyReportsCount = reportsList.filter(
    (r) => (r.status || 'Selesai') === 'Selesai'
  ).length

  // Create report mutation
  const createMutation = useMutation({
    mutationFn: (newReport) => reportsApi.createReport(newReport),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['reports'] })
      queryClient.invalidateQueries({ queryKey: ['reports-summary'] })
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] })
      addToast({
        type: 'success',
        title: 'Laporan Berhasil Diterbitkan',
        message: `Dokumen "${humanizeText(data.title)}" siap diunduh atau dipratinjau.`,
      })
      setTitle('')
      setCategory('')
      setPeriod('')
      setFormat('')
      setRegion('')
      setShowValidationErrors(false)
    },
    onError: (err) => {
      addToast({
        type: 'danger',
        title: 'Gagal Membuat Laporan',
        message:
          err?.response?.data?.detail ||
          'Terjadi kendala saat menyusun dokumen laporan sektoral.',
      })
    },
  })

  // Delete report mutation
  const deleteMutation = useMutation({
    mutationFn: ({ id }) => reportsApi.deleteReport(id),
    onSuccess: (_data, variables) => {
      const deletedTitle = variables?.title ? humanizeText(variables.title) : 'Dokumen laporan'
      if (previewReport?.id === variables?.id) {
        setPreviewReport(null)
      }
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['reports'] })
      queryClient.invalidateQueries({ queryKey: ['reports-summary'] })
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] })
      addToast({
        type: 'success',
        title: 'Laporan Berhasil Dihapus',
        message: `Dokumen "${deletedTitle}" telah dihapus dari daftar.`,
      })
    },
    onError: (err) => {
      addToast({
        type: 'danger',
        title: 'Gagal Menghapus Laporan',
        message:
          err?.response?.data?.detail ||
          'Terjadi kendala saat menghapus dokumen laporan.',
      })
    },
  })

  const handleGenerateReport = (e) => {
    e.preventDefault()
    if (!isFormComplete) {
      setShowValidationErrors(true)
      const missingLabels = []
      if (!isTitleValid) missingLabels.push('Judul Dokumen')
      if (!isCategoryValid) missingLabels.push('Kategori Sektor')
      if (!isPeriodValid) missingLabels.push('Periode Data')
      if (!isRegionValid) missingLabels.push('Cakupan Wilayah')
      if (!isFormatValid) missingLabels.push('Format Berkas')
      addToast({
        type: 'warning',
        title: 'Data Laporan Belum Lengkap',
        message: `Lengkapi kolom wajib terlebih dahulu: ${missingLabels.join(', ')}.`,
      })
      return
    }

    createMutation.mutate({
      title: trimmedTitle,
      category,
      period,
      format,
      region,
      includeAI,
    })
  }

  // Handle Download file
  const handleDownload = async (report) => {
    if (downloadingId !== null) return
    const ext = report.format === 'Excel' ? 'csv' : report.format === 'Word' ? 'doc' : 'txt'
    const filename = `${(report.title || 'laporan').replace(/\s+/g, '_')}.${ext}`

    setDownloadingId(report.id)
    try {
      const blob = await reportsApi.downloadReport(report.id, report.format)
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
      queryClient.invalidateQueries({ queryKey: ['activity-logs'] })

      addToast({
        type: 'success',
        title: 'Unduhan Berhasil',
        message: `Berkas "${humanizeText(report.title)}" berhasil diunduh ke perangkat Anda.`,
      })
      return
    } catch (err) {
      if (import.meta.env.VITE_USE_MOCK !== 'true') {
        const detail =
          err?.response?.data?.detail ||
          'Tidak dapat mengunduh dokumen dari server saat ini. Silakan coba kembali.'
        addToast({
          type: 'danger',
          title: 'Gagal Mengunduh Laporan',
          message: typeof detail === 'string' ? humanizeText(detail) : 'Terjadi kendala saat mengunduh dokumen.',
        })
        return
      }
    } finally {
      setDownloadingId(null)
    }

    const cleanTitle = humanizeText(report.title)
    const cleanCategory = formatEnumLabel(report.category)
    const cleanRegion = toTitleCaseRegion(report.region || 'Seluruh Kota Dumai')
    const highlights = (report.executive_summary?.highlights || []).map((h) => humanizeText(h))
    const recs = (report.executive_summary?.recommendations || []).map((r) =>
      formatReportRecommendation(r)
    )

    const content = `
================================================================================
${INSTITUTION.government.toUpperCase()}
${INSTITUTION.agency.toUpperCase()}
${INSTITUTION.address}
================================================================================

DOKUMEN RINGKASAN ANALISIS KEBIJAKAN SEKTORAL KOTA DUMAI
Nomor Dokumen : DISKOMINFO/TUAH/${new Date().getFullYear()}/${report.id.toString().padStart(4, '0')}
Judul Berkas  : ${cleanTitle}
Kategori      : ${cleanCategory}
Periode Data  : ${report.period}
Wilayah       : ${cleanRegion}
Format Berkas : ${report.format} (.${ext})
Waktu Terbit  : ${report.created_at || new Date().toLocaleDateString('id-ID')}

--------------------------------------------------------------------------------
1. RINGKASAN EKSEKUTIF
--------------------------------------------------------------------------------
${highlights.length ? highlights.map((h) => `- ${h}`).join('\n') : '- Ringkasan data belum tersedia.'}

--------------------------------------------------------------------------------
2. REKOMENDASI KEBIJAKAN TERPADU
--------------------------------------------------------------------------------
${recs.length ? recs.map((r, i) => `${i + 1}. ${r}`).join('\n') : '- Belum ada rekomendasi terkait.'}

--------------------------------------------------------------------------------
PENGESAHAN DOKUMEN
--------------------------------------------------------------------------------
${INSTITUTION.head.title}
${INSTITUTION.head.name}${INSTITUTION.head.nip ? `\nNIP. ${INSTITUTION.head.nip}` : ''}
`

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)

    addToast({
      type: 'success',
      title: 'Unduhan Berhasil',
      message: `Berkas "${cleanTitle}" berhasil diunduh ke perangkat Anda.`,
    })
  }

  // Handle Print / Save as PDF via isolated iframe
  const handlePrintPreview = (report) => {
    if (!report) return
    try {
      const html = buildPrintableReportHtml(report)
      const iframe = document.createElement('iframe')
      iframe.style.position = 'fixed'
      iframe.style.right = '0'
      iframe.style.bottom = '0'
      iframe.style.width = '0'
      iframe.style.height = '0'
      iframe.style.border = '0'
      iframe.setAttribute('aria-hidden', 'true')
      document.body.appendChild(iframe)

      const doc = iframe.contentDocument || iframe.contentWindow?.document
      if (!doc || !iframe.contentWindow) {
        iframe.remove()
        throw new Error('Print frame tidak tersedia')
      }
      doc.open()
      doc.write(html)
      doc.close()

      iframe.contentWindow.focus()
      iframe.contentWindow.print()
      window.setTimeout(() => {
        iframe.remove()
      }, 1500)

      addToast({
        type: 'info',
        title: 'Siap Cetak / Simpan PDF',
        message: 'Pilih "Simpan sebagai PDF" pada dialog cetak untuk menyimpan dokumen ber-kop resmi.',
      })
    } catch {
      addToast({
        type: 'danger',
        title: 'Gagal Membuka Cetak PDF',
        message: 'Browser tidak dapat membuka dialog cetak saat ini.',
      })
    }
  }

  // Filtered reports
  const filteredReports = reportsList.filter((item) => {
    const matchSearch =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.toLowerCase())
    const matchFormat =
      formatFilter === 'SEMUA' || item.format.toUpperCase() === formatFilter.toUpperCase()
    return matchSearch && matchFormat
  })

  return (
    <div className="space-y-6">
      {/* 1. Page Header */}
      <PageHeader
        title={isViewer ? 'Arsip Laporan Resmi' : 'Laporan & Dokumen Kebijakan Sektoral'}
        subtitle={
          isViewer
            ? 'Arsip dokumen laporan eksekutif resmi Pemerintah Kota Dumai siap pratinjau dan cetak.'
            : 'Pusat penerbitan dan pengunduhan dokumen laporan eksekutif resmi Kota Dumai.'
        }
        badgeText={isViewer ? 'Mode Eksekutif' : 'Semua Peran'}
        badgeVariant={isViewer ? 'info' : 'neutral'}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={RefreshCw}
              loading={isFetching}
              disabled={isFetching}
              onClick={handleRefresh}
            >
              Segarkan
            </Button>
            <Badge variant="info" size="xs">
              <ShieldCheck className="w-3.5 h-3.5 mr-1" />
              Kop Resmi Pemko Dumai
            </Badge>
          </div>
        }
      />

      {/* 2. 4 Executive Summary KPI Cards */}
      <StatGrid cols={4}>
        <StatCard
          title="Total Laporan Terbit"
          value={reportSummary?.total ?? reportsList.length}
          hint="Seluruh kategori sektoral"
          badgeText="Aktif"
          badgeVariant="success"
          icon={FileText}
          tone="primary"
        />
        <StatCard
          title="Format PDF Eksekutif"
          value={reportSummary?.pdf_percent ?? computedPdfPct}
          hint="Berkop surat resmi pemerintah"
          badgeText="Utama"
          badgeVariant="info"
          icon={Printer}
          tone="danger"
        />
        <StatCard
          title="Sektor Terbanyak"
          value={topSectorLabel}
          hint={`${topSectorCount} dokumen`}
          badgeText="Fokus"
          badgeVariant="warning"
          icon={FileSpreadsheet}
          tone="warning"
        />
        {isViewer ? (
          <StatCard
            title="Dokumen Siap Cetak"
            value={readyReportsCount}
            hint="Terverifikasi dengan kop resmi"
            badgeText="Resmi"
            badgeVariant="success"
            icon={ShieldCheck}
            tone="success"
          />
        ) : (
          <StatCard
            title="Siklus Pembaruan"
            value="Otomatis"
            hint="Terhubung ke SIDATIN dan BPS"
            badgeText="Aktif"
            badgeVariant="success"
            icon={Clock}
            tone="success"
          />
        )}
      </StatGrid>

      {/* 3. Interactive Report Generator (disembunyikan untuk Pimpinan Daerah) */}
      {!isViewer && (
        <Card className="border border-gray-200/80 rounded-xl shadow-soft bg-white">
        <CardContent className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
            <div>
              <h2 className="text-sm font-semibold text-gray-900 tracking-tight">
                Generator Laporan Eksekutif Baru
              </h2>
              <p className="text-xs text-gray-500">
                Susun dokumen laporan sesuai sektor, periode, dan wilayah kebutuhan perangkat daerah.
              </p>
            </div>
            <Badge variant="neutral" size="xs">
              Buat Laporan
            </Badge>
          </div>

          <form onSubmit={handleGenerateReport} noValidate className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Judul Laporan */}
              <div className="lg:col-span-2">
                <label htmlFor="report-title" className="block text-xs font-medium text-gray-700 mb-1">
                  Judul Dokumen Laporan <span className="text-rose-500">*</span>
                </label>
                <input
                  id="report-title"
                  type="text"
                  required
                  placeholder="Contoh: Laporan Kemiskinan Terpadu Semester I 2026"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={cn(
                    'w-full h-8 text-xs border rounded-lg px-3 bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs',
                    showValidationErrors && !isTitleValid ? 'border-rose-400 ring-1 ring-rose-200' : 'border-gray-300'
                  )}
                />
                {showValidationErrors && !isTitleValid && (
                  <p className="text-[11px] text-rose-600 mt-1">Judul dokumen wajib diisi.</p>
                )}
              </div>

              {/* Kategori Sektor */}
              <div>
                <label htmlFor="report-category" className="block text-xs font-medium text-gray-700 mb-1">
                  Kategori Sektor <span className="text-rose-500">*</span>
                </label>
                <select
                  id="report-category"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={cn(
                    'w-full h-8 text-xs font-medium border rounded-lg px-2.5 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs cursor-pointer',
                    showValidationErrors && !isCategoryValid ? 'border-rose-400 ring-1 ring-rose-200' : 'border-gray-300'
                  )}
                >
                  <option value="">Pilih kategori sektor</option>
                  <option value="Kemiskinan">Kemiskinan</option>
                  <option value="Tenaga Kerja">Tenaga Kerja</option>
                  <option value="Pendidikan">Pendidikan</option>
                  <option value="Kesehatan">Kesehatan</option>
                  <option value="Infrastruktur">Infrastruktur</option>
                </select>
                {showValidationErrors && !isCategoryValid && (
                  <p className="text-[11px] text-rose-600 mt-1">Kategori sektor wajib dipilih.</p>
                )}
              </div>

              {/* Periode Data */}
              <div>
                <label htmlFor="report-period" className="block text-xs font-medium text-gray-700 mb-1">
                  Periode Anggaran / Data <span className="text-rose-500">*</span>
                </label>
                <select
                  id="report-period"
                  required
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className={cn(
                    'w-full h-8 text-xs font-medium font-mono border rounded-lg px-2.5 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs cursor-pointer',
                    showValidationErrors && !isPeriodValid ? 'border-rose-400 ring-1 ring-rose-200' : 'border-gray-300'
                  )}
                >
                  <option value="">Pilih periode</option>
                  <option value="2026">2026 — Terbaru</option>
                  <option value="2025">2025</option>
                  <option value="2024">2024 — Realisasi penuh</option>
                  <option value="2023">2023</option>
                  <option value="2023-2026">2023–2026 — Periode RPJMD</option>
                </select>
                {showValidationErrors && !isPeriodValid && (
                  <p className="text-[11px] text-rose-600 mt-1">Periode data wajib dipilih.</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              {/* Cakupan Wilayah */}
              <div className="lg:col-span-2">
                <label htmlFor="report-region" className="block text-xs font-medium text-gray-700 mb-1">
                  Cakupan Wilayah Analisis <span className="text-rose-500">*</span>
                </label>
                <select
                  id="report-region"
                  required
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className={cn(
                    'w-full h-8 text-xs font-medium border rounded-lg px-2.5 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs cursor-pointer',
                    showValidationErrors && !isRegionValid ? 'border-rose-400 ring-1 ring-rose-200' : 'border-gray-300'
                  )}
                >
                  <option value="">Pilih cakupan wilayah</option>
                  <option value="Seluruh Kota Dumai">Seluruh Kota Dumai (7 kecamatan)</option>
                  <option value="Dumai Barat">Dumai Barat</option>
                  <option value="Dumai Timur">Dumai Timur</option>
                  <option value="Dumai Kota">Dumai Kota</option>
                  <option value="Dumai Selatan">Dumai Selatan</option>
                  <option value="Bukit Kapur">Bukit Kapur</option>
                  <option value="Sungai Sembilan">Sungai Sembilan</option>
                  <option value="Medang Kampai">Medang Kampai</option>
                </select>
                {showValidationErrors && !isRegionValid && (
                  <p className="text-[11px] text-rose-600 mt-1">Cakupan wilayah wajib dipilih.</p>
                )}
              </div>

              {/* Format Dokumen */}
              <div>
                <span className="block text-xs font-medium text-gray-700 mb-1">
                  Format Berkas <span className="text-rose-500">*</span>
                </span>
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Format Berkas">
                  {['PDF', 'Excel', 'Word'].map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={cn(
                        'h-8 text-xs font-medium rounded-lg border transition-all cursor-pointer select-none',
                        format === fmt
                          ? 'bg-primary text-white border-primary shadow-2xs'
                          : showValidationErrors && !isFormatValid
                          ? 'bg-white text-gray-700 border-rose-400 hover:bg-gray-50'
                          : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                      )}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
                <p className={cn('text-[11px] mt-1', showValidationErrors && !isFormatValid ? 'text-rose-600' : 'text-gray-500')}>
                  {format
                    ? `Diunduh sebagai ${getDownloadFormatHint(format)}.`
                    : 'Pilih salah satu format berkas terlebih dahulu.'}
                </p>
              </div>

              {/* Tombol Eksekusi */}
              <div className="flex flex-col justify-start">
                <span
                  className="hidden lg:block text-xs font-medium mb-1 invisible select-none"
                  aria-hidden="true"
                >
                  Aksi
                </span>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={createMutation.isPending}
                  disabled={!isFormComplete || createMutation.isPending}
                  leftIcon={Plus}
                  title={!isFormComplete ? 'Lengkapi seluruh kolom bertanda * untuk menerbitkan laporan' : 'Terbitkan Laporan'}
                  className="w-full h-8 text-xs shadow-2xs active:scale-95 transition-all"
                >
                  {createMutation.isPending ? 'Menerbitkan...' : 'Terbitkan Laporan'}
                </Button>
              </div>
            </div>

            {/* Checkbox AI Options */}
            <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeAI}
                  onChange={(e) => setIncludeAI(e.target.checked)}
                  className="rounded text-primary focus:ring-primary h-3.5 w-3.5"
                />
                <span className="text-xs text-gray-700 font-medium">
                  Sertakan ringkasan analisis dan rekomendasi kebijakan perangkat daerah
                </span>
              </label>

              <span className="text-2xs text-gray-400">
                Menggunakan kop surat resmi {INSTITUTION.agencyShort}
              </span>
            </div>
          </form>
        </CardContent>
      </Card>
      )}

      {/* 4. Table of Generated Reports */}
      <Card className="border border-gray-200/80 rounded-xl shadow-soft bg-white">
        <CardContent className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
            <div>
              <h2 className="text-sm font-semibold text-gray-900 tracking-tight">
                Daftar Dokumen Laporan Terbit
              </h2>
              <p className="text-xs text-gray-500">
                Arsip dokumen laporan yang siap dipratinjau, diunduh, dan dibagikan.
              </p>
            </div>

            {/* Search & Filter Toolbar */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Cari berkas laporan..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 pr-3 text-xs border border-gray-300 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs w-48 sm:w-56"
                />
              </div>

              <div className="flex items-center gap-1 bg-gray-100 p-0.5 rounded-lg border border-gray-200/80 text-xs">
                {FORMAT_FILTER_OPTIONS.map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => setFormatFilter(key)}
                    className={cn(
                      'px-2.5 py-1 text-2xs font-semibold rounded-md transition-all cursor-pointer',
                      formatFilter === key
                        ? 'bg-white text-primary shadow-2xs'
                        : 'text-gray-600 hover:text-gray-900'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-2xs font-semibold text-gray-500 uppercase tracking-wider bg-gray-50/60">
                  <th className="py-2.5 px-3 rounded-l-lg font-medium">Judul &amp; Nomor Dokumen</th>
                  <th className="py-2.5 px-3 font-medium">Kategori</th>
                  <th className="py-2.5 px-3 font-medium">Periode</th>
                  <th className="py-2.5 px-3 font-medium">Format</th>
                  <th className="py-2.5 px-3 font-medium">Waktu Terbit</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 text-right rounded-r-lg font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {isLoading ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-gray-400 text-xs">
                      Memuat daftar dokumen laporan...
                    </td>
                  </tr>
                ) : filteredReports.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-gray-400 text-xs">
                      Tidak ada dokumen laporan yang sesuai dengan kriteria pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredReports.map((report) => {
                    const isPDF = report.format === 'PDF'
                    const isExcel = report.format === 'Excel'
                    const isWord = report.format === 'Word'

                    return (
                      <tr
                        key={report.id}
                        className="transition-colors group hover:bg-blue-50/40"
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-start gap-2.5">
                            <div
                              className={cn(
                                'w-7 h-7 rounded-lg flex items-center justify-center shrink-0 shadow-2xs mt-0.5',
                                isPDF && 'bg-rose-50 text-rose-600',
                                isExcel && 'bg-emerald-50 text-emerald-600',
                                isWord && 'bg-blue-50 text-primary'
                              )}
                            >
                              {isPDF && <Printer className="w-3.5 h-3.5" />}
                              {isExcel && <FileSpreadsheet className="w-3.5 h-3.5" />}
                              {isWord && <FileText className="w-3.5 h-3.5" />}
                            </div>
                            <div>
                              <p className="font-semibold text-gray-900 transition-colors group-hover:text-primary">
                                {humanizeText(report.title)}
                              </p>
                              <span className="text-2xs text-gray-400 font-mono">
                                No. DISKOMINFO/TUAH/{new Date().getFullYear()}/{report.id.toString().padStart(4, '0')}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <span className="text-2xs font-semibold border px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border-blue-200">
                            {formatEnumLabel(report.category)}
                          </span>
                        </td>

                        <td className="py-3 px-3 font-mono font-medium text-gray-700">
                          {report.period}
                        </td>

                        <td className="py-3 px-3 font-mono font-bold text-gray-800">
                          {report.format}
                        </td>

                        <td className="py-3 px-3 text-gray-500 font-medium">
                          {report.created_at || '-'}
                        </td>

                        <td className="py-3 px-3">
                          <Badge
                            variant={report.status === 'Selesai' ? 'success' : 'warning'}
                            size="xs"
                          >
                            {formatEnumLabel(report.status || 'Selesai')}
                          </Badge>
                        </td>

                        <td className="py-3 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="xs"
                              leftIcon={Eye}
                              onClick={() => setPreviewReport(report)}
                              className="text-xs shadow-2xs"
                              title={isViewer ? 'Pratinjau & Cetak PDF' : 'Lihat Pratinjau Dokumen'}
                            >
                              {isViewer ? 'Pratinjau (Cetak PDF)' : 'Pratinjau'}
                            </Button>
                            <Button
                              variant="primary"
                              size="xs"
                              leftIcon={Download}
                              loading={downloadingId === report.id}
                              disabled={downloadingId !== null || deleteMutation.isPending}
                              onClick={() => handleDownload(report)}
                              className="text-xs shadow-2xs"
                              title="Unduh Dokumen"
                            >
                              {downloadingId === report.id ? 'Mengunduh...' : 'Unduh'}
                            </Button>
                            {!isViewer && (
                              <Button
                                variant="danger"
                                size="xs"
                                leftIcon={Trash2}
                                disabled={deleteMutation.isPending}
                                onClick={() => setDeleteTarget(report)}
                                className="text-xs shadow-2xs"
                                title="Hapus Laporan"
                              >
                                Hapus
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* 5. Modal Pratinjau Dokumen Resmi Kop Pemkot Dumai */}
      {previewReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div
            data-lenis-prevent="true"
            className="bg-white rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-xl max-h-[90vh] overflow-y-auto space-y-5 border border-gray-200"
          >
            {/* Modal Header & Close */}
            <div className="flex items-center justify-between pb-3 border-b border-gray-200">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-primary" />
                <h3 className="text-sm font-bold text-gray-900">
                  Pratinjau Lembar Dokumen Resmi Diskominfo Dumai
                </h3>
              </div>
              <button
                onClick={() => setPreviewReport(null)}
                className="w-7 h-7 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Official Letterhead (Kop Surat Pemko Dumai) */}
            <div className="border border-gray-300 rounded-xl p-6 bg-slate-50/40 space-y-4 font-serif">
              <div className="text-center space-y-1 pb-3 border-b-2 border-double border-gray-900">
                <h2 className="text-base font-bold text-gray-900 tracking-wide uppercase">
                  {INSTITUTION.government}
                </h2>
                <h3 className="text-sm font-bold text-gray-900 uppercase">
                  {INSTITUTION.agency}
                </h3>
                <p className="text-2xs text-gray-600 font-sans">
                  {INSTITUTION.address}
                </p>
                <p className="text-2xs text-gray-500 font-sans">
                  Laman: dumaikota.go.id &bull; Pos-el: {INSTITUTION.email} &bull; Telp: {INSTITUTION.phone}
                </p>
              </div>

              {/* Document Meta */}
              <div className="space-y-1 text-xs font-sans text-gray-700">
                <div className="flex justify-between">
                  <span><strong>Nomor:</strong> DISKOMINFO/TUAH/{new Date().getFullYear()}/{previewReport.id.toString().padStart(4, '0')}</span>
                  <span>
                    Dumai,{' '}
                    {previewReport.created_at ||
                      new Date().toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                  </span>
                </div>
                <div><strong>Hal:</strong> {humanizeText(previewReport.title)}</div>
                <div><strong>Klasifikasi:</strong> Laporan Sektoral · {formatEnumLabel(previewReport.category)}</div>
              </div>

              {/* Body Text */}
              <div className="space-y-3.5 pt-2 text-xs font-sans text-gray-800 leading-relaxed text-justify">
                <p>
                  Berdasarkan pemantauan data sektoral Kota Dumai periode <strong>{previewReport.period}</strong>{previewReport.region ? ` untuk cakupan ${toTitleCaseRegion(previewReport.region)}` : ''}, bersama ini disampaikan penjelasan hasil laporan serta rekomendasi tindak lanjut sebagai berikut:
                </p>

                <div className="space-y-1.5">
                  <p className="font-bold text-gray-900">A. Ringkasan Kondisi Data Daerah</p>
                  <div className="pl-4 space-y-1.5 text-gray-700">
                    {(previewReport.executive_summary?.highlights?.length
                      ? previewReport.executive_summary.highlights
                      : [
                          'Wilayah prioritas pemantauan mencakup Kecamatan Dumai Barat dan Dumai Timur.',
                          'Seluruh indikator sektoral telah terhubung dengan basis data SI TUAH Kota Dumai.',
                        ]
                    ).map((line, i) => (
                      <p key={i}>
                        <strong>{i + 1}.</strong> {formatReportHighlight(line)}
                      </p>
                    ))}
                  </div>
                </div>

                {previewReport.executive_summary?.recommendations?.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-bold text-gray-900">B. Rekomendasi Kebijakan dan Tindak Lanjut</p>
                    <div className="pl-4 space-y-1.5 text-gray-700">
                      {previewReport.executive_summary.recommendations.map((recLine, idx) => (
                        <p key={idx}>
                          <strong>{idx + 1}.</strong> {formatReportRecommendation(recLine)}
                        </p>
                      ))}
                    </div>
                  </div>
                )}

                <p>
                  Demikian dokumen laporan ini diterbitkan secara sah melalui sistem terintegrasi <strong>{APP.name} {INSTITUTION.agencyShort}</strong> untuk dipergunakan sebagaimana mestinya.
                </p>
              </div>

              {/* Signature Block */}
              <div className="pt-6 flex justify-end font-sans">
                <div className="text-center space-y-1">
                  <p className="text-xs text-gray-600">Mengetahui,</p>
                  <p className="text-xs font-bold text-gray-900">{INSTITUTION.head.title}</p>
                  <div className="h-14 flex items-center justify-center">
                    <span className="text-2xs text-gray-400 italic border-b border-dashed border-gray-300 px-6 pb-1">
                      Ruang tanda tangan pejabat
                    </span>
                  </div>
                  <p className="text-xs font-bold text-gray-900 underline">{INSTITUTION.head.name}</p>
                  {INSTITUTION.head.nip && (
                    <p className="text-2xs text-gray-500 font-mono">NIP. {INSTITUTION.head.nip}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-gray-100">
              <span className={cn('text-gray-500 min-w-0 sm:flex-1 leading-snug', isViewer ? 'text-xs font-medium' : 'text-2xs')}>
                {isViewer
                  ? 'Siap Cetak PDF · Tersedia untuk Unduh Dokumen'
                  : `Unduhan: ${previewReport.format} (${getDownloadFormatHint(previewReport.format)})`}
              </span>
              <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-2 shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setPreviewReport(null)}
                  className="text-xs whitespace-nowrap"
                >
                  Tutup
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  leftIcon={Printer}
                  onClick={() => handlePrintPreview(previewReport)}
                  className="text-xs whitespace-nowrap"
                >
                  Cetak / Simpan PDF
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={Download}
                  loading={downloadingId === previewReport.id}
                  disabled={downloadingId !== null}
                  onClick={() => handleDownload(previewReport)}
                  className="text-xs whitespace-nowrap"
                >
                  {downloadingId === previewReport.id ? 'Mengunduh...' : 'Unduh Dokumen'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. Modal Konfirmasi Hapus Laporan */}
      {!isViewer && (
        <ConfirmDialog
          isOpen={Boolean(deleteTarget)}
          onClose={() => {
            if (!deleteMutation.isPending) setDeleteTarget(null)
          }}
          onConfirm={() => {
            if (deleteTarget) {
              deleteMutation.mutate({ id: deleteTarget.id, title: deleteTarget.title })
            }
          }}
          title="Hapus Dokumen Laporan"
          message={
            deleteTarget
              ? `Apakah Anda yakin ingin menghapus laporan "${humanizeText(deleteTarget.title)}"? Dokumen yang dihapus tidak dapat dikembalikan.`
              : ''
          }
          confirmLabel={deleteMutation.isPending ? 'Menghapus...' : 'Hapus Laporan'}
          cancelLabel="Batal"
          variant="danger"
          loading={deleteMutation.isPending}
        />
      )}
    </div>
  )
}
