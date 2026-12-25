import React, { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Server,
  Activity,
  Cpu,
  HardDrive,
  Search,
  Download,
  Pause,
  Play,
  Trash2,
  RefreshCw,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatCard, StatGrid } from '@/components/ui/StatCard'
import { useUIStore } from '@/store/useUIStore'
import { systemLogsApi } from '@/api/activity'
import { cn } from '@/utils/cn'
import { humanizeText } from '@/utils/displayText'

const LOG_LEVEL_OPTIONS = [
  { key: 'ALL', label: 'Semua' },
  { key: 'INFO', label: 'Info' },
  { key: 'SUCCESS', label: 'Berhasil' },
  { key: 'WARN', label: 'Peringatan' },
  { key: 'ERROR', label: 'Galat' },
]

const LOG_LEVEL_LABELS = {
  INFO: 'Info',
  SUCCESS: 'Berhasil',
  WARN: 'Peringatan',
  ERROR: 'Galat',
}

const LOG_SOURCE_LABELS = {
  'Database-PG': 'Basis Data',
  'Policy-Engine': 'Layanan Analisis',
  'Django-Core': 'Layanan Utama',
  'ML-Engine': 'Layanan Analisis',
  'Auth-Service': 'Layanan Autentikasi',
  'API-Gateway': 'Layanan API',
}

function formatLogSource(source) {
  const raw = String(source || '').trim()
  if (!raw) return 'Sistem'
  return LOG_SOURCE_LABELS[raw] || humanizeText(raw.replace(/[-_]+/g, ' '))
}

function formatGatewayStatus(value) {
  const raw = String(value || '').trim()
  if (!raw || /^200\s*OK$/i.test(raw)) return 'Normal'
  const errMatch = raw.match(/^(\d+)\s*Err$/i)
  if (errMatch) return `${errMatch[1]} Galat`
  return humanizeText(raw)
}

function formatTelemetryHint(value, fallback) {
  const raw = String(value || '').trim()
  if (!raw) return fallback
  return humanizeText(raw)
    .replace(/^Rata-rata Latensi\s+(\d+)\s*ms$/i, 'Rata-rata respons $1 ms')
    .replace(/^Pool Koneksi PostgreSQL$/i, 'Koneksi basis data aktif')
    .replace(/^(\d+)\s*vCPU\s*Aktif$/i, '$1 inti CPU aktif')
    .replace(/^OS Host:\s*/i, 'Memori server: ')
    .replace(/^Memori Sistem Host$/i, 'Memori server')
    .replace(/^Proses Backend Django$/i, 'Memori layanan utama')
}

function formatTelemetryBadge(value, fallback) {
  const raw = String(value || '').trim()
  if (!raw) return fallback
  if (/^Online$/i.test(raw)) return 'Aktif'
  return humanizeText(raw)
}

export function SystemLogsPage() {
  const { addToast } = useUIStore()
  const queryClient = useQueryClient()
  const [logFilter, setLogFilter] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [isStreaming, setIsStreaming] = useState(true)
  const [isExporting, setIsExporting] = useState(false)

  const { data: systemData, isFetching, refetch } = useQuery({
    queryKey: ['system-logs'],
    queryFn: () => systemLogsApi.getLogs(),
    refetchInterval: isStreaming ? 15000 : false,
    refetchIntervalInBackground: false,
    staleTime: 10000,
  })

  const logs = useMemo(() => systemData?.logs || [], [systemData?.logs])
  const telemetry = systemData?.telemetry || {}

  const handleRefresh = async () => {
    try {
      const result = await refetch()
      if (result.isError) throw result.error
      addToast({
        type: 'success',
        title: 'Log Sistem Disegarkan',
        message: 'Catatan log dan telemetri server berhasil diperbarui.',
      })
    } catch (err) {
      addToast({
        type: 'danger',
        title: 'Gagal Menyegarkan Log',
        message:
          err?.response?.data?.detail ||
          'Terjadi kendala saat memperbarui log sistem.',
      })
    }
  }

  const clearMutation = useMutation({
    mutationFn: () => systemLogsApi.clearLogs(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['system-logs'] })
      addToast({
        type: 'success',
        title: 'Log Dibersihkan',
        message: 'Tampilan catatan log server telah dikosongkan.',
      })
    },
    onError: (err) => {
      addToast({
        type: 'danger',
        title: 'Gagal Membersihkan Log',
        message:
          err?.response?.data?.detail ||
          'Terjadi kendala saat membersihkan log sistem.',
      })
    },
  })

  // Clear logs handler
  const handleClear = () => {
    clearMutation.mutate()
  }

  // Filter logs
  const filteredLogs = useMemo(() => {
    const query = searchQuery.toLowerCase()
    return logs.filter((log) => {
      const matchFilter = logFilter === 'ALL' || log.level.toUpperCase() === logFilter.toUpperCase()
      const levelLabel = (LOG_LEVEL_LABELS[log.level?.toUpperCase()] || log.level).toLowerCase()
      const sourceLabel = formatLogSource(log.source).toLowerCase()
      const matchSearch =
        log.msg.toLowerCase().includes(query) ||
        log.source.toLowerCase().includes(query) ||
        sourceLabel.includes(query) ||
        log.level.toLowerCase().includes(query) ||
        levelLabel.includes(query)

      return matchFilter && matchSearch
    })
  }, [logs, logFilter, searchQuery])

  // Export logs handler
  const handleExport = () => {
    if (isExporting) return
    if (filteredLogs.length === 0) {
      addToast({
        type: 'info',
        title: 'Tidak Ada Log untuk Diekspor',
        message: 'Tidak ada catatan log yang sesuai dengan filter saat ini.',
      })
      return
    }

    setIsExporting(true)
    try {
      const textContent = filteredLogs
        .map(
          (l) =>
            `[${l.time}] [${(LOG_LEVEL_LABELS[l.level?.toUpperCase()] || l.level).padEnd(10)}] [${formatLogSource(l.source).padEnd(18)}] ${humanizeText(l.msg)}`
        )
        .join('\n')

      const blob = new Blob([textContent], { type: 'text/plain;charset=utf-8' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `Server_Logs_Dumai_${new Date().toISOString().slice(0, 10)}.log`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)

      addToast({
        type: 'success',
        title: 'Ekspor Log Berhasil',
        message: `${filteredLogs.length} baris log server (.log) berhasil diunduh.`,
      })
    } catch {
      addToast({
        type: 'danger',
        title: 'Gagal Mengekspor Log',
        message: 'Terjadi kendala saat membuat berkas log server.',
      })
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Page Header */}
      <PageHeader
        title="Log Sistem Server"
        subtitle="Pantau kinerja server, waktu respons layanan, dan catatan aktivitas sistem."
        badgeText="Khusus Admin"
        badgeVariant="danger"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleRefresh}
              loading={isFetching}
              disabled={isFetching}
              leftIcon={RefreshCw}
            >
              Segarkan
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const next = !isStreaming
                setIsStreaming(next)
                addToast({
                  type: 'info',
                  title: next ? 'Pembaruan Otomatis Aktif' : 'Pembaruan Otomatis Dijeda',
                  message: next
                    ? 'Log server akan diperbarui otomatis setiap 15 detik.'
                    : 'Pembaruan otomatis dihentikan sementara.',
                })
              }}
              leftIcon={isStreaming ? Pause : Play}
            >
              {isStreaming ? 'Jeda Pembaruan' : 'Lanjutkan Pembaruan'}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              onClick={handleClear}
              loading={clearMutation.isPending}
              disabled={clearMutation.isPending}
              leftIcon={Trash2}
            >
              {clearMutation.isPending ? 'Membersihkan...' : 'Bersihkan'}
            </Button>

            <Button
              variant="primary"
              size="sm"
              leftIcon={Download}
              loading={isExporting}
              disabled={isExporting}
              onClick={handleExport}
            >
              Ekspor Log
            </Button>
          </div>
        }
      />

      {/* 2. 4 Telemetry Health KPI Cards */}
      <StatGrid cols={4}>
        <StatCard
          title="Layanan API"
          value={formatGatewayStatus(telemetry.gateway_status)}
          hint={formatTelemetryHint(telemetry.gateway_hint, 'Memantau waktu respons')}
          badgeText={formatTelemetryBadge(telemetry.gateway_badge, 'Aktif')}
          badgeVariant="success"
          icon={Server}
          tone="success"
        />
        <StatCard
          title="Basis Data"
          value={telemetry.db_connections || '- / 50'}
          hint={formatTelemetryHint(telemetry.db_hint, 'Koneksi basis data aktif')}
          badgeText={formatTelemetryBadge(telemetry.db_badge, 'Normal')}
          badgeVariant="info"
          icon={HardDrive}
          tone="primary"
        />
        <StatCard
          title="Prosesor Server"
          value={telemetry.cpu_value || '-'}
          hint={formatTelemetryHint(telemetry.cpu_hint, 'Kapasitas CPU aktif')}
          badgeText={formatTelemetryBadge(telemetry.cpu_badge, 'Stabil')}
          badgeVariant="success"
          icon={Cpu}
          tone="success"
        />
        <StatCard
          title="Penggunaan Memori"
          value={telemetry.ram_display || '-'}
          hint={formatTelemetryHint(telemetry.ram_hint, 'Memori layanan utama')}
          badgeText={telemetry.ram_percent || '-'}
          badgeVariant="neutral"
          icon={Activity}
          tone="warning"
        />
      </StatGrid>

      {/* 3. Filter & Search Toolbar */}
      <Card className="border border-gray-200/80 rounded-xl shadow-soft bg-white">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Cari pesan log, layanan, atau status..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-8 pl-9 pr-3 text-xs border border-gray-300 rounded-lg bg-white text-gray-700 focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-lg border border-gray-200/80 text-xs">
              {LOG_LEVEL_OPTIONS.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setLogFilter(key)}
                  className={cn(
                    'px-2.5 py-1 text-2xs font-medium rounded-md transition-all cursor-pointer select-none',
                    logFilter === key
                      ? 'bg-white text-gray-900 shadow-2xs font-semibold'
                      : 'text-gray-500 hover:text-gray-900'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 4. Server Log Viewer */}
      <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 sm:p-5 shadow-xl text-xs text-slate-200 space-y-3">
        {/* Header Bar */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800 text-slate-400 text-2xs">
          <div className="flex items-center gap-2">
            <Server className="w-3.5 h-3.5 text-slate-300" />
            <span className="font-semibold text-slate-200">
              Log Sistem Server
            </span>
            <span className="hidden sm:inline text-slate-500">
              · Catatan aktivitas layanan SI TUAH
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={cn(
                'w-2 h-2 rounded-full',
                isStreaming ? 'bg-emerald-400' : 'bg-amber-400'
              )}
            ></span>
            <span className={cn('font-medium', isStreaming ? 'text-emerald-400' : 'text-amber-400')}>
              {isStreaming ? 'Pembaruan otomatis' : 'Dijeda'}
            </span>
          </div>
        </div>

        {/* Log Entries */}
        <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-2 select-text font-mono">
          {filteredLogs.length === 0 ? (
            <div className="py-8 text-center text-slate-500 text-xs font-sans">
              Tidak ada catatan log yang sesuai dengan filter.
            </div>
          ) : (
            filteredLogs.map((log) => {
              const levelKey = String(log.level || '').toUpperCase()
              const isInfo = levelKey === 'INFO'
              const isSuccess = levelKey === 'SUCCESS'
              const isWarn = levelKey === 'WARN'
              const isError = levelKey === 'ERROR'
              const levelLabel = LOG_LEVEL_LABELS[levelKey] || humanizeText(log.level)
              const sourceLabel = formatLogSource(log.source)

              return (
                <div
                  key={log.id}
                  className="flex items-start gap-2.5 hover:bg-slate-900/80 p-1.5 rounded transition-colors"
                >
                  <span className="text-slate-500 shrink-0 font-medium select-none">
                    [{log.time}]
                  </span>

                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded text-3xs font-sans font-semibold shrink-0',
                      isInfo && 'bg-blue-950 text-blue-300 border border-blue-800',
                      isSuccess && 'bg-emerald-950 text-emerald-300 border border-emerald-800',
                      isWarn && 'bg-amber-950 text-amber-300 border border-amber-800',
                      isError && 'bg-rose-950 text-rose-300 border border-rose-800'
                    )}
                  >
                    {levelLabel}
                  </span>

                  <span className="text-indigo-300 font-sans font-medium shrink-0">
                    {sourceLabel}
                  </span>

                  <span className="text-slate-200 font-sans break-words flex-1">
                    {humanizeText(log.msg)}
                  </span>
                </div>
              )
            })
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-2xs text-slate-500">
          <span>Menampilkan {filteredLogs.length} dari {logs.length} entri log</span>
          <span>Koneksi terenkripsi TLS 1.3 · Standar Keamanan SPBE</span>
        </div>
      </div>
    </div>
  )
}
