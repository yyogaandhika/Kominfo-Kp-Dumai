import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Clock,
  Search,
  RefreshCw,
  Download,
  ShieldCheck,
  User,
  Database,
  BarChart2,
  FileCheck2,
  FileText,
  FolderKanban,
  Calendar,
} from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { useUIStore } from '@/store/useUIStore'
import { useAuthStore } from '@/store/useAuthStore'
import { activityApi } from '@/api/activity'
import { INSTITUTION, APP } from '@/config/institution'
import { cn } from '@/utils/cn'
import { formatEnumLabel, humanizeText } from '@/utils/displayText'

export function ActivityPage() {
  const { user } = useAuthStore()
  const isViewer = user?.role === 'viewer'
  const { addToast } = useUIStore()
  const [searchQuery, setSearchQuery] = useState('')
  const [moduleFilter, setModuleFilter] = useState('Semua Modul')
  const [dateFilter, setDateFilter] = useState('Semua Waktu')
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  // Fetch activity logs
  const { data: logsData, refetch, isLoading } = useQuery({
    queryKey: ['activity-logs'],
    queryFn: () => activityApi.getLogs(),
    staleTime: 0,
  })

  const logsList =
    (Array.isArray(logsData) ? logsData : logsData?.results) || []
  const auditSummary = logsData?.summary || {}

  // Refresh handler
  const handleRefresh = async () => {
    if (isRefreshing) return
    setIsRefreshing(true)
    const start = Date.now()
    try {
      const result = await refetch()
      if (result.isError) throw result.error
      const elapsed = Date.now() - start
      if (elapsed < 600) {
        await new Promise((r) => setTimeout(r, 600 - elapsed))
      }
      addToast({
        type: 'success',
        title: 'Riwayat Disegarkan',
        message: 'Catatan aktivitas sistem telah diperbarui.',
      })
    } catch (err) {
      addToast({
        type: 'danger',
        title: 'Gagal Menyegarkan Riwayat',
        message:
          err?.response?.data?.detail ||
          'Terjadi kendala saat memuat ulang catatan aktivitas.',
      })
    } finally {
      setIsRefreshing(false)
    }
  }

  // Filter logs
  const filteredLogs = logsList.filter((log) => {
    const query = searchQuery.toLowerCase()
    const matchSearch =
      log.user.toLowerCase().includes(query) ||
      log.action.toLowerCase().includes(query) ||
      log.target.toLowerCase().includes(query)

    const matchModule = moduleFilter === 'Semua Modul' || log.module === moduleFilter
    const matchDate = dateFilter === 'Semua Waktu' || log.dateGroup === dateFilter

    return matchSearch && matchModule && matchDate
  })

  // Export audit logs
  const handleExportLogs = () => {
    if (isExporting) return
    if (filteredLogs.length === 0) {
      addToast({
        type: 'info',
        title: 'Tidak Ada Aktivitas untuk Diekspor',
        message: 'Tidak ada riwayat aktivitas yang sesuai dengan filter saat ini.',
      })
      return
    }

    setIsExporting(true)
    try {
      const textHeader = isViewer
        ? `
RINGKASAN RIWAYAT PEMBARUAN DATA & LAPORAN ${APP.name}
${INSTITUTION.government.toUpperCase()} - ${INSTITUTION.agency.toUpperCase()}
Tanggal Unduh: ${new Date().toLocaleString('id-ID')}
======================================================================
Waktu     | Unit             | Topik           | Pembaruan dan Target
----------------------------------------------------------------------
`.trim()
        : `
LOG AUDIT SISTEM ${APP.name}
${INSTITUTION.government.toUpperCase()} - ${INSTITUTION.agency.toUpperCase()}
Tanggal Ekspor: ${new Date().toLocaleString('id-ID')}
======================================================================
Waktu     | Pengguna         | Modul           | Aktivitas dan Target
----------------------------------------------------------------------
`.trim()

      const formatModuleName = (mod) => {
        if (isViewer) {
          if (mod === 'Pengolahan Data') return 'Data Wilayah'
          if (mod === 'Kategori') return 'Topik Sektor'
        }
        return formatEnumLabel(mod) || '-'
      }

      const rows = filteredLogs.map(
        (log) =>
          `${formatEnumLabel(log.dateGroup)} ${log.time.padEnd(6)} | ${log.user.padEnd(16)} | ${formatModuleName(log.module).padEnd(15)} | ${humanizeText(log.action)}: ${humanizeText(log.target)}`
      )

      const footerNote = isViewer
        ? `Dokumen resmi ringkasan pembaruan ${INSTITUTION.agencyShort}.`
        : `Dokumen resmi log audit SPBE ${INSTITUTION.agencyShort}.`

      const content = `${textHeader}\n${rows.join('\n')}\n======================================================================\n${footerNote}`
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = isViewer
        ? `Ringkasan_Pembaruan_SITUAH_Dumai_${new Date().toISOString().slice(0, 10)}.txt`
        : `Log_Audit_SITUAH_Dumai_${new Date().toISOString().slice(0, 10)}.txt`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)

      addToast({
        type: 'success',
        title: isViewer ? 'Ringkasan Berhasil Diunduh' : 'Ekspor Log Audit Berhasil',
        message: `${filteredLogs.length} catatan pembaruan berhasil tersimpan di komputer Anda.`,
      })
    } catch {
      addToast({
        type: 'danger',
        title: isViewer ? 'Gagal Mengunduh Ringkasan' : 'Gagal Mengekspor Log Audit',
        message: 'Terjadi kendala saat membuat berkas riwayat.',
      })
    } finally {
      setIsExporting(false)
    }
  }

  // Group logs by dateGroup
  const groupedLogs = filteredLogs.reduce((acc, log) => {
    const group = log.dateGroup || 'LAINNYA'
    if (!acc[group]) acc[group] = []
    acc[group].push(log)
    return acc
  }, {})

  // Module Icon mapper & theme
  const getModuleMeta = (mod) => {
    switch (mod) {
      case 'Pengolahan Data':
        return { icon: Database, color: 'text-blue-600 bg-blue-50 border-blue-100' }
      case 'Analisis Data':
        return { icon: BarChart2, color: 'text-indigo-600 bg-indigo-50 border-indigo-100' }
      case 'Rekomendasi':
        return { icon: FileCheck2, color: 'text-amber-600 bg-amber-50 border-amber-100' }
      case 'Laporan':
        return { icon: FileText, color: 'text-rose-600 bg-rose-50 border-rose-100' }
      case 'Kategori':
        return { icon: FolderKanban, color: 'text-teal-600 bg-teal-50 border-teal-100' }
      default:
        return { icon: Clock, color: 'text-gray-600 bg-gray-50 border-gray-100' }
    }
  }

  // Ringkasan proporsi pembaruan untuk Mode Eksekutif
  const updateCounts = [
    {
      key: 'data',
      label: 'Data Wilayah',
      count: logsList.filter(
        (l) => l.module === 'Pengolahan Data' || l.module === 'Kategori'
      ).length,
      barColor: 'bg-blue-600',
      dotColor: 'bg-blue-600',
    },
    {
      key: 'analisis',
      label: 'Analisis Data',
      count: logsList.filter((l) => l.module === 'Analisis Data').length,
      barColor: 'bg-indigo-500',
      dotColor: 'bg-indigo-500',
    },
    {
      key: 'rekomendasi',
      label: 'Rekomendasi',
      count: logsList.filter((l) => l.module === 'Rekomendasi').length,
      barColor: 'bg-amber-500',
      dotColor: 'bg-amber-500',
    },
    {
      key: 'laporan',
      label: 'Laporan Resmi',
      count: logsList.filter((l) => l.module === 'Laporan').length,
      barColor: 'bg-rose-500',
      dotColor: 'bg-rose-500',
    },
  ]
  const totalSummaryCount = updateCounts.reduce((sum, item) => sum + item.count, 0)

  return (
    <div className="space-y-6">
      {/* 1. Page Header */}
      <PageHeader
        title={isViewer ? 'Riwayat Pembaruan Data & Laporan' : 'Riwayat Aktivitas & Log Audit Sistem'}
        subtitle={
          isViewer
            ? 'Catatan pembaruan data wilayah, analisis kebijakan, dan penerbitan laporan Kota Dumai.'
            : 'Catatan aktivitas pengguna dan pembaruan analisis kebijakan Kota Dumai.'
        }
        badgeText={isViewer ? 'Mode Eksekutif' : 'Semua Peran'}
        badgeVariant={isViewer ? 'info' : 'neutral'}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
              loading={isRefreshing}
              leftIcon={RefreshCw}
              title="Segarkan Riwayat"
            >
              {isRefreshing ? 'Menyegarkan...' : 'Segarkan'}
            </Button>

            <Button
              variant="primary"
              size="sm"
              leftIcon={Download}
              loading={isExporting}
              disabled={isExporting}
              onClick={handleExportLogs}
            >
              {isViewer ? 'Unduh Ringkasan' : 'Ekspor Log Audit'}
            </Button>
          </div>
        }
      />

      {/* 2. 4 KPI Cards */}
      <StatGrid cols={4}>
        <StatCard
          title={isViewer ? 'Total Pembaruan' : 'Total Aktivitas'}
          value={auditSummary.total ?? logsList.length}
          hint={isViewer ? 'Pembaruan data & laporan' : 'Jejak audit SPBE'}
          badgeText={isViewer ? 'Tercatat' : 'Terekam'}
          badgeVariant="success"
          icon={Clock}
          tone="primary"
        />
        <StatCard
          title={isViewer ? 'Pembaruan Data Wilayah' : 'Modifikasi Data'}
          value={
            auditSummary.data_modifications ??
            logsList.filter((l) => l.module === 'Pengolahan Data').length
          }
          hint={isViewer ? 'Pembaruan data sektoral daerah' : 'Berkas sektoral dan SIDATIN'}
          badgeText={isViewer ? 'Terkini' : 'Sinkron'}
          badgeVariant="info"
          icon={Database}
          tone="success"
        />
        <StatCard
          title={isViewer ? 'Tindak Lanjut Kebijakan' : 'Kebijakan Diterapkan'}
          value={
            auditSummary.policies_applied ??
            logsList.filter((l) => l.module === 'Rekomendasi').length
          }
          hint="Rekomendasi ditindaklanjuti"
          badgeText="Aktif"
          badgeVariant="warning"
          icon={FileCheck2}
          tone="warning"
        />
        <StatCard
          title={isViewer ? 'Unit Kontributor' : 'Pengguna Aktif'}
          value={`${auditSummary.active_users ?? new Set(logsList.map((l) => l.user)).size} ${
            isViewer ? 'Unit' : 'Akun'
          }`}
          hint={isViewer ? 'Perangkat daerah pengelola data' : 'Admin, operator, dan OPD'}
          badgeText={isViewer ? 'Aktif' : 'Terdaftar'}
          badgeVariant="neutral"
          icon={User}
          tone="neutral"
        />
      </StatGrid>

      {/* Visual Summary Bar of Update Counts (Mode Eksekutif) */}
      {isViewer && (
        <Card className="border border-gray-200/80 rounded-xl p-4 sm:p-5 bg-white shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">
                Ringkasan Sebaran Pembaruan
              </h2>
              <p className="text-xs text-gray-500">
                Proporsi pembaruan data, analisis, rekomendasi, dan laporan resmi yang tercatat.
              </p>
            </div>
            <span className="text-xs font-semibold text-gray-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-full tabular-nums">
              {totalSummaryCount} pembaruan tercatat
            </span>
          </div>

          <div
            className="h-3 w-full rounded-full overflow-hidden flex bg-gray-100"
            role="img"
            aria-label="Grafik proporsi jumlah pembaruan berdasarkan topik"
          >
            {totalSummaryCount > 0 ? (
              updateCounts.map((item) => {
                if (item.count === 0) return null
                const pct = (item.count / totalSummaryCount) * 100
                return (
                  <div
                    key={item.key}
                    style={{ width: `${pct}%` }}
                    className={cn('h-full transition-all duration-300', item.barColor)}
                    title={`${item.label}: ${item.count} (${Math.round(pct)}%)`}
                  />
                )
              })
            ) : (
              <div className="h-full w-full bg-gray-200" />
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
            {updateCounts.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-gray-100 text-xs"
              >
                <span className="inline-flex items-center gap-2 text-gray-700 font-medium truncate">
                  <span className={cn('w-2.5 h-2.5 rounded-full shrink-0', item.dotColor)} />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="font-bold font-mono tabular-nums text-gray-900 shrink-0">
                  {item.count}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* 3. Filter Toolbar & Search */}
      <div className="bg-white border border-gray-200/80 rounded-xl p-3.5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={
                isViewer
                  ? 'Cari pembaruan, dokumen, atau topik...'
                  : 'Cari pengguna, aktivitas, atau target...'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-9 pl-9 pr-3 text-xs border border-gray-300 rounded-lg bg-white text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <select
                aria-label="Filter Berdasarkan Modul"
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                className="h-9 text-xs font-medium border border-gray-300 rounded-lg px-3 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs cursor-pointer"
              >
                <option value="Semua Modul">
                  {isViewer ? 'Semua Topik' : 'Semua Modul'}
                </option>
                {!isViewer && <option value="Pengolahan Data">Pengolahan Data</option>}
                <option value="Analisis Data">Analisis Data</option>
                <option value="Rekomendasi">Rekomendasi</option>
                <option value="Laporan">Laporan</option>
                {!isViewer && <option value="Kategori">Kategori</option>}
              </select>
            </div>

            <div className="relative">
              <select
                aria-label="Filter Berdasarkan Waktu"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="h-9 text-xs font-medium border border-gray-300 rounded-lg px-3 bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs cursor-pointer"
              >
                <option value="Semua Waktu">Semua Waktu</option>
                <option value="HARI INI">Hari Ini</option>
                <option value="KEMARIN">Kemarin</option>
                <option value="MINGGU LALU">Minggu Lalu</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Cohesive Fluid Timeline Audit Feed */}
      <div className="space-y-6">
        {isLoading && logsList.length === 0 ? (
          <Card className="border border-gray-200/80 rounded-xl bg-white p-12 text-center text-gray-400 text-xs">
            Memuat riwayat aktivitas sistem...
          </Card>
        ) : Object.keys(groupedLogs).length === 0 ? (
          <Card className="border border-gray-200/80 rounded-xl bg-white p-12 text-center text-gray-400 text-xs">
            Tidak ada riwayat aktivitas yang sesuai dengan kriteria filter.
          </Card>
        ) : (
          Object.entries(groupedLogs).map(([groupTitle, logs]) => (
            <div key={groupTitle} className="space-y-3">
              {/* Date Group Marker Pill */}
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold tracking-wider uppercase bg-slate-100 text-slate-700 border border-slate-200/80 shadow-2xs',
                    isViewer ? 'text-xs' : 'text-2xs'
                  )}
                >
                  <Calendar className="w-3 h-3 text-primary" />
                  <span>{groupTitle}</span>
                </span>
                <span className={cn('text-gray-500', isViewer ? 'text-xs' : 'text-2xs')}>
                  {logs.length} catatan
                </span>
                <div className="flex-1 border-b border-gray-200/80 ml-2"></div>
              </div>

              {/* Group Timeline Card */}
              <Card className="border border-gray-200/90 rounded-xl bg-white shadow-2xs overflow-hidden">
                <div className="divide-y divide-gray-100">
                  {logs.map((log) => {
                    const modMeta = getModuleMeta(log.module)
                    const ModIcon = modMeta.icon

                    return (
                      <div
                        key={log.id}
                        className="p-4 sm:p-4.5 hover:bg-slate-50/70 transition-colors duration-150 flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                      >
                        {/* Left Side: Avatar + Verb + Target + Badges */}
                        <div className="flex items-start gap-3.5 min-w-0">
                          {/* User Avatar with subtle ring */}
                          <div className="relative shrink-0">
                            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center font-bold text-xs shadow-xs overflow-hidden ring-2 ring-blue-100">
                              {log.avatar ? (
                                <img
                                  src={log.avatar}
                                  alt={log.user}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                log.user.slice(0, 2).toUpperCase()
                              )}
                            </div>
                            {/* Tiny status indicator */}
                            <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-white flex items-center justify-center shadow-2xs">
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                            </div>
                          </div>

                          {/* Text & Meta details */}
                          <div className="space-y-1.5 min-w-0">
                            {/* Main action phrase */}
                            <div className="text-xs text-gray-700 leading-snug">
                              <span className="font-semibold text-gray-900 mr-1.5">
                                {log.user}
                              </span>
                              <span className="text-gray-600 mr-1.5">
                                {humanizeText(log.action)}
                              </span>
                              <span className="font-semibold text-primary inline-block">
                                &ldquo;{humanizeText(log.target)}&rdquo;
                              </span>
                            </div>

                            {/* Tags row */}
                            <div className={cn('flex flex-wrap items-center gap-2', isViewer ? 'text-xs' : 'text-2xs')}>
                              {/* Module Tag */}
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 font-medium px-2 py-0.5 rounded-md border',
                                  modMeta.color
                                )}
                              >
                                <ModIcon className="w-3 h-3" />
                                {isViewer && log.module === 'Pengolahan Data'
                                  ? 'Data Wilayah'
                                  : isViewer && log.module === 'Kategori'
                                  ? 'Topik Sektor'
                                  : formatEnumLabel(log.module) || 'Sistem'}
                              </span>

                              {/* Verification Tag */}
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium bg-emerald-50/80 border border-emerald-200/60 px-2 py-0.5 rounded-md">
                                <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                                {isViewer ? 'Pembaruan Terverifikasi' : 'Audit Log Terverifikasi SPBE'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right Side: Timestamp Badge */}
                        <div className="shrink-0 flex items-center sm:justify-end">
                          <span
                            className={cn(
                              'font-mono font-medium text-gray-500 bg-slate-50 border border-slate-200/70 px-2.5 py-1 rounded-md group-hover:border-slate-300 transition-colors',
                              isViewer ? 'text-xs' : 'text-2xs'
                            )}
                          >
                            {log.time} WIB
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Card>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
