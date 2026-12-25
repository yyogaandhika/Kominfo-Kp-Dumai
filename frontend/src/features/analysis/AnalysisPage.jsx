import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { analysisApi } from '@/api/analysis'
import { humanizeText } from '@/utils/displayText'
import { ExecutiveAnalysisView } from './ExecutiveAnalysisView'

const DEFAULT_ANALYSIS_FILTERS = {
  questionId: 'P1',
  year: '2026',
  kecamatan: 'SEMUA',
  kelurahan: 'SEMUA',
  temporalSector: 'multisektor',
}

export function AnalysisPage() {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const { addToast, globalYear, setGlobalYear } = useUIStore()
  const isViewer = user?.role === 'viewer'
  const roleLabel =
    isViewer ? 'Tampilan Pimpinan' : user?.role === 'admin' ? 'Admin' : 'Operator'

  const [appliedFilters, setAppliedFilters] = useState(() => ({
    ...DEFAULT_ANALYSIS_FILTERS,
    year: globalYear || DEFAULT_ANALYSIS_FILTERS.year,
  }))
  const [isManualRefreshing, setIsManualRefreshing] = useState(false)

  // Sinkronkan dengan Tahun Global saat diganti di Topbar atau halaman lain
  useEffect(() => {
    if (!globalYear) return
    setAppliedFilters((prev) =>
      prev.year === globalYear ? prev : { ...prev, year: globalYear }
    )
  }, [globalYear])

  const { year: selectedYear } = appliedFilters

  const {
    data,
    isLoading,
    isFetching,
    isError,
    error,
  } = useQuery({
    queryKey: ['analysisOverview', selectedYear, 'BOBOT_SETARA'],
    queryFn: () =>
      analysisApi.getOverview({
        tahun: selectedYear,
        skenario_bobot: 'BOBOT_SETARA',
      }),
    placeholderData: (previousData) => previousData,
    staleTime: 60000,
    retry: false,
    refetchOnWindowFocus: false,
  })

  const isBusyAnalyzing = isLoading || isFetching || isManualRefreshing

  const availableYears = useMemo(() => {
    const raw = data?.tahun_tersedia
    if (Array.isArray(raw) && raw.length > 0) {
      return [...raw].map(String).sort((a, b) => Number(b) - Number(a))
    }
    return ['2026', '2025', '2024', '2023']
  }, [data?.tahun_tersedia])

  const updateViewFilters = useCallback(
    (patchOrUpdater) => {
      setAppliedFilters((prev) => {
        const next =
          typeof patchOrUpdater === 'function'
            ? patchOrUpdater(prev)
            : { ...prev, ...patchOrUpdater }
        if (next.year && next.year !== globalYear) {
          setGlobalYear(next.year)
        }
        return next
      })
    },
    [globalYear, setGlobalYear]
  )

  const handleResetFilters = useCallback(() => {
    setAppliedFilters((prev) => ({
      ...prev,
      kecamatan: 'SEMUA',
      kelurahan: 'SEMUA',
      temporalSector: 'multisektor',
    }))
    addToast({
      type: 'info',
      title: 'Filter Diatur Ulang',
      message: 'Filter wilayah telah dikembalikan ke semua wilayah.',
    })
  }, [addToast])

  const handleReloadCurrent = async () => {
    if (isManualRefreshing) return
    setIsManualRefreshing(true)
    try {
      const fresh = await analysisApi.getOverview({
        tahun: selectedYear,
        skenario_bobot: 'BOBOT_SETARA',
        refresh: 1,
      })
      queryClient.setQueryData(
        ['analysisOverview', selectedYear, 'BOBOT_SETARA'],
        fresh
      )
      addToast({
        type: 'success',
        title: 'Data Analisis Dimuat Ulang',
        message: `Hasil analisis tahun ${selectedYear} telah diperbarui.`,
      })
    } catch (err) {
      const msg = humanizeText(
        err?.response?.data?.detail ||
          err?.response?.data?.message ||
          err?.message ||
          'Terjadi kendala saat memuat ulang hasil analisis.'
      )
      addToast({
        type: 'danger',
        title: 'Gagal Memuat Ulang Analisis',
        message: msg,
      })
    } finally {
      setIsManualRefreshing(false)
    }
  }

  return (
    <ExecutiveAnalysisView
      data={data}
      isLoading={isLoading}
      isError={isError}
      error={error}
      selectedYear={selectedYear}
      onRefresh={handleReloadCurrent}
      isRefreshing={isBusyAnalyzing}
      allowManagementControls={!isViewer}
      roleLabel={roleLabel}
      availableYears={availableYears}
      appliedFilters={appliedFilters}
      onUpdateViewFilters={updateViewFilters}
      onResetFilters={handleResetFilters}
      onExportSuccess={(filename) =>
        addToast({
          type: 'success',
          title: 'Tabel Berhasil Diunduh',
          message: `Berkas ${filename} telah diunduh.`,
        })
      }
    />
  )
}
