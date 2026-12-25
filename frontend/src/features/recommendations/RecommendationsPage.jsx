import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { recommendationsApi } from '@/api/recommendations'
import { ExecutiveRecommendationsView } from './ExecutiveRecommendationsView'

export function RecommendationsPage() {
  const queryClient = useQueryClient()
  const { user } = useAuthStore()
  const {
    addToast,
    globalYear,
    setGlobalYear,
    availableYears: globalAvailableYears,
  } = useUIStore()
  const isViewer = user?.role === 'viewer'
  const canManage = user?.role === 'admin' || user?.role === 'operator'
  const roleLabel = isViewer
    ? 'Tampilan Pimpinan'
    : user?.role === 'admin'
    ? 'Admin'
    : user?.role === 'operator'
    ? 'Operator'
    : 'Mode Baca'

  const [selectedYear, setSelectedYear] = useState(() => globalYear || '2026')
  const prevGlobalYearRef = useRef(globalYear)
  const [isRefreshing, setIsRefreshing] = useState(false)

  useEffect(() => {
    if (globalYear && prevGlobalYearRef.current !== globalYear) {
      prevGlobalYearRef.current = globalYear
      setSelectedYear(globalYear)
    }
  }, [globalYear])

  const handleYearChange = (yr) => {
    setSelectedYear(yr)
    if (yr) {
      prevGlobalYearRef.current = yr
      setGlobalYear(yr)
    }
  }

  const { data, refetch, isLoading, isFetching } = useQuery({
    queryKey: ['recommendations', selectedYear],
    queryFn: () => recommendationsApi.getAll({ tahun: selectedYear }),
    staleTime: 0,
  })

  const generateMutation = useMutation({
    mutationFn: recommendationsApi.generate,
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['recommendations'] }),
        queryClient.invalidateQueries({ queryKey: ['analysisOverview'] }),
      ])

      const jumlahDibuat = result?.dibuat || 0
      const jumlahDiperbarui = result?.diperbarui || 0
      const jumlahGagal = result?.kesalahan?.length || 0

      addToast({
        type: result?.success === false ? 'info' : 'success',
        title:
          result?.success === false
            ? 'Pembaruan Selesai dengan Kendala'
            : 'Pembaruan Rekomendasi Berhasil',
        message:
          `${result?.jumlah_rekomendasi || 0} rekomendasi diproses. ` +
          `${jumlahDibuat} baru, ${jumlahDiperbarui} diperbarui. ` +
          `${jumlahGagal} sektor mengalami kendala.`,
      })
    },
    onError: (err) => {
      addToast({
        type: 'danger',
        title: 'Gagal Memperbarui Rekomendasi',
        message:
          err?.response?.data?.detail ||
          err?.message ||
          'Terjadi kendala saat menjalankan pembaruan rekomendasi dari analisis.',
      })
    },
  })

  const results = data?.results || []
  const availableYears = useMemo(() => {
    const raw = data?.available_years || []
    if (raw.length > 0) return raw.map(String)
    return globalAvailableYears
  }, [data?.available_years, globalAvailableYears])

  const handleGenerate = () => {
    generateMutation.mutate({ tahun: Number(selectedYear) })
  }

  const handleRefresh = async () => {
    if (isRefreshing || isFetching) return
    setIsRefreshing(true)
    try {
      const result = await refetch()
      if (result.isError) throw result.error
      addToast({
        type: 'success',
        title: 'Rekomendasi Disegarkan',
        message: `Daftar 10 prioritas tertinggi tahun ${selectedYear} berhasil diperbarui.`,
      })
    } catch (err) {
      addToast({
        type: 'danger',
        title: 'Gagal Menyegarkan',
        message:
          err?.response?.data?.detail ||
          err?.message ||
          'Terjadi kendala saat memperbarui daftar rekomendasi.',
      })
    } finally {
      setIsRefreshing(false)
    }
  }

  return (
    <ExecutiveRecommendationsView
      selectedYear={selectedYear}
      onYearChange={handleYearChange}
      availableYears={availableYears}
      recommendations={results}
      isLoadingRecs={isLoading}
      onRefresh={handleRefresh}
      isRefreshing={isRefreshing}
      roleLabel={roleLabel}
      badgeVariant={isViewer ? 'info' : 'neutral'}
      isViewer={isViewer}
      canGenerate={canManage}
      onGenerate={handleGenerate}
      isGenerating={generateMutation.isPending}
    />
  )
}
