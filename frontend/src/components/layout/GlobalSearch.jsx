import React, { useState, useRef, useEffect, useMemo, useId } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  Search,
  X,
  LayoutDashboard,
  Users,
  Database,
  FolderKanban,
  BarChart2,
  Table,
  Lightbulb,
  FileCheck2,
  FileText,
  Clock,
  Terminal,
  MapPin,
  ArrowUpRight,
  Loader2,
} from 'lucide-react'
import { geoApi, recommendationsApi, reportsApi } from '@/api'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { cn } from '@/utils/cn'
import { formatEnumLabel, humanizeText, toTitleCaseRegion } from '@/utils/displayText'

const SEARCH_PAGES = [
  {
    id: 'page-dashboard',
    label: 'Dashboard',
    subtitle: 'Ringkasan indikator dan peta wilayah',
    path: '/',
    icon: LayoutDashboard,
    roles: ['admin', 'operator', 'viewer'],
    keywords: ['dasbor', 'beranda', 'ringkasan', 'home', 'utama', 'peta', 'ikhtisar'],
  },
  {
    id: 'page-users',
    label: 'Pengguna',
    subtitle: 'Kelola akun dan peran pengguna',
    path: '/pengguna',
    icon: Users,
    roles: ['admin'],
    keywords: ['user', 'akun', 'admin', 'operator', 'akses', 'peran', 'role'],
  },
  {
    id: 'page-data-processing',
    label: 'Pengolahan Data',
    subtitle: 'Unggah dataset dan input manual',
    path: '/pengolahan-data',
    icon: Database,
    roles: ['admin', 'operator'],
    keywords: ['upload', 'unggah', 'dataset', 'csv', 'excel', 'impor', 'manual', 'proses'],
  },
  {
    id: 'page-categories',
    label: 'Kategori',
    subtitle: 'Kelola sektor dan kategori data',
    path: '/kategori',
    icon: FolderKanban,
    roles: ['admin', 'operator'],
    keywords: ['sektor', 'bidang', 'klasifikasi', 'label'],
  },
  {
    id: 'page-analysis',
    label: 'Analisis Data',
    viewerLabel: 'Analisis Wilayah',
    subtitle: 'Evaluasi 12 pertanyaan analisis wilayah',
    viewerSubtitle: 'Evaluasi indikator strategis dan wilayah prioritas',
    path: '/analisis-data',
    icon: BarChart2,
    roles: ['admin', 'operator', 'viewer'],
    keywords: ['klaster', 'peta', 'topsis', 'prioritas', 'korelasi', 'prediksi', 'statistik', 'analisis wilayah'],
  },
  {
    id: 'page-data-table',
    label: 'Data Table',
    viewerLabel: 'Data Wilayah',
    subtitle: 'Telusuri tabel data kecamatan dan kelurahan',
    viewerSubtitle: 'Telusuri data kemiskinan per kecamatan dan kelurahan',
    path: '/data-table',
    icon: Table,
    roles: ['admin', 'operator', 'viewer'],
    keywords: ['tabel', 'data', 'baris', 'kelurahan', 'kecamatan', 'wilayah', 'data wilayah'],
  },
  {
    id: 'page-insight',
    label: 'Insight',
    viewerLabel: 'Wawasan',
    subtitle: 'Ringkasan temuan multisektor',
    viewerSubtitle: 'Ringkasan wawasan dan temuan pengelompokan wilayah',
    path: '/insight',
    icon: Lightbulb,
    roles: ['admin', 'operator', 'viewer'],
    keywords: ['wawasan', 'insight', 'temuan', 'ringkasan', 'sintesis', 'sorotan', 'kesimpulan'],
  },
  {
    id: 'page-recommendations',
    label: 'Rekomendasi',
    viewerLabel: 'Rekomendasi',
    subtitle: 'Usulan kebijakan dan tindak lanjut OPD',
    viewerSubtitle: 'Rekomendasi penanganan kemiskinan dan tindak lanjut OPD',
    path: '/rekomendasi',
    icon: FileCheck2,
    roles: ['admin', 'operator', 'viewer'],
    keywords: ['rekomendasi', 'kebijakan', 'usulan', 'program', 'intervensi', 'opd', 'tindak lanjut', 'prioritas kemiskinan'],
  },
  {
    id: 'page-reports',
    label: 'Laporan',
    viewerLabel: 'Arsip Laporan',
    subtitle: 'Arsip dan unduh dokumen laporan',
    viewerSubtitle: 'Arsip resmi dan unduh dokumen eksekutif',
    path: '/laporan',
    icon: FileText,
    roles: ['admin', 'operator', 'viewer'],
    keywords: ['dokumen', 'pdf', 'excel', 'word', 'ekspor', 'cetak', 'unduh', 'arsip laporan'],
  },
  {
    id: 'page-activity',
    label: 'Riwayat',
    subtitle: 'Catatan aktivitas pengguna',
    path: '/riwayat',
    icon: Clock,
    roles: ['admin', 'operator'],
    keywords: ['aktivitas', 'audit', 'jejak', 'notifikasi', 'riwayat', 'pembaruan'],
  },
  {
    id: 'page-system-logs',
    label: 'Log Sistem',
    subtitle: 'Pemantauan aktivitas layanan server',
    path: '/log-sistem',
    icon: Terminal,
    roles: ['admin'],
    keywords: ['log', 'server', 'monitoring', 'error', 'kesalahan', 'sistem'],
  },
]

function cleanRecommendationTitle(rawTitle = '') {
  return humanizeText(String(rawTitle || '').replace(/^R-[A-Z0-9-]+\s*[•-]\s*/i, ''))
}

export function GlobalSearch() {
  const { user } = useAuthStore()
  const { globalSearchQuery, setGlobalSearchQuery } = useUIStore()
  const [searchOpen, setSearchOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const containerRef = useRef(null)
  const inputRef = useRef(null)
  const itemRefs = useRef({})
  const navigate = useNavigate()
  const listboxId = useId()

  const role = user?.role || 'viewer'
  const isViewer = role === 'viewer'
  const trimmedQuery = globalSearchQuery.trim()
  const lowerQuery = trimmedQuery.toLowerCase()
  const shouldFetchRemote = Boolean(user && searchOpen && trimmedQuery.length >= 2)
  const shouldFetchRecommendations = Boolean(
    user && searchOpen && debouncedQuery.length >= 2
  )

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmedQuery)
    }, 200)
    return () => window.clearTimeout(timer)
  }, [trimmedQuery])

  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setSearchOpen(false)
        setActiveIndex(-1)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const geoQuery = useQuery({
    queryKey: ['geo-kecamatan'],
    queryFn: geoApi.getKecamatanGeoJson,
    enabled: shouldFetchRemote,
    staleTime: Infinity,
    retry: false,
  })

  const recommendationsQuery = useQuery({
    queryKey: ['global-search-recommendations', debouncedQuery],
    queryFn: () => recommendationsApi.getAll({ q: debouncedQuery }),
    enabled: shouldFetchRecommendations,
    staleTime: 60_000,
    retry: false,
  })

  const reportsQuery = useQuery({
    queryKey: ['reports'],
    queryFn: () => reportsApi.getAll(),
    enabled: shouldFetchRemote,
    staleTime: 60_000,
    retry: false,
  })

  const pageMatches = useMemo(() => {
    const allowed = SEARCH_PAGES.filter((p) => p.roles.includes(role)).map((p) => ({
      ...p,
      label: isViewer && p.viewerLabel ? p.viewerLabel : p.label,
      subtitle: isViewer && p.viewerSubtitle ? p.viewerSubtitle : p.subtitle,
      rawLabel: p.label,
    }))
    if (!lowerQuery) return allowed.slice(0, 5)
    return allowed.filter(
      (p) =>
        p.label.toLowerCase().includes(lowerQuery) ||
        p.rawLabel.toLowerCase().includes(lowerQuery) ||
        p.subtitle.toLowerCase().includes(lowerQuery) ||
        p.keywords.some((kw) => kw.includes(lowerQuery))
    )
  }, [role, isViewer, lowerQuery])

  const kecamatanMatches = useMemo(() => {
    if (lowerQuery.length < 2) return []
    const features = geoQuery.data?.features || []
    const seen = new Set()
    const results = []
    const targetLabel = isViewer ? 'Data Wilayah' : 'Data Table'
    for (const feature of features) {
      const props = feature?.properties || {}
      const rawName = props.name || props.nama || ''
      const name = toTitleCaseRegion(rawName)
      const ibukota = toTitleCaseRegion(props.ibukota || '')
      if (!name || seen.has(name.toLowerCase())) continue
      const haystack = `${rawName} ${name} ${ibukota}`.toLowerCase()
      if (haystack.includes(lowerQuery)) {
        seen.add(name.toLowerCase())
        results.push({
          id: `kec-${props.id || name.toLowerCase().replace(/\s+/g, '-')}`,
          label: `Kecamatan ${name}`,
          subtitle: ibukota ? `Ibu kota: ${ibukota} · Lihat di ${targetLabel}` : `Lihat di ${targetLabel}`,
          path: '/data-table',
          icon: MapPin,
        })
      }
      if (results.length >= 7) break
    }
    return results
  }, [geoQuery.data, lowerQuery, isViewer])

  const recommendationMatches = useMemo(() => {
    if (debouncedQuery.length < 2) return []
    const list = recommendationsQuery.data?.results || []
    return list.slice(0, 5).map((item) => {
      const category = humanizeText(item.kategori || item.sektor || 'Sektoral')
      const priority = item.prioritas ? `Prioritas ${formatEnumLabel(item.prioritas)}` : ''
      const location = toTitleCaseRegion(item.lokasi || '')
      const meta = [category, priority, location].filter(Boolean).join(' · ')
      return {
        id: `rec-${item.id}`,
        label: cleanRecommendationTitle(item.judul) || 'Rekomendasi kebijakan',
        subtitle: meta || 'Lihat di Rekomendasi',
        path: '/rekomendasi',
        icon: FileCheck2,
      }
    })
  }, [recommendationsQuery.data, debouncedQuery])

  const reportMatches = useMemo(() => {
    if (lowerQuery.length < 2) return []
    const list = reportsQuery.data?.results || []
    const filtered = list.filter((item) => {
      const haystack = [
        item.title,
        humanizeText(item.title),
        item.category,
        item.period,
        item.format,
        item.region,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(lowerQuery)
    })
    return filtered.slice(0, 5).map((item) => {
      const category = formatEnumLabel(item.category || '')
      const period = item.period ? `Periode ${item.period}` : ''
      const format = item.format ? String(item.format).toUpperCase() : ''
      const meta = [category, period, format].filter(Boolean).join(' · ')
      return {
        id: `rep-${item.id}`,
        label: humanizeText(item.title) || 'Dokumen laporan',
        subtitle: meta || (isViewer ? 'Lihat di Arsip Laporan' : 'Lihat di Laporan'),
        path: '/laporan',
        icon: FileText,
      }
    })
  }, [reportsQuery.data, lowerQuery, isViewer])

  const groups = useMemo(() => {
    const next = []
    if (pageMatches.length > 0) {
      next.push({ key: 'pages', title: 'Halaman', items: pageMatches })
    }
    if (lowerQuery.length >= 2) {
      if (kecamatanMatches.length > 0 || geoQuery.isError) {
        next.push({
          key: 'kecamatan',
          title: 'Kecamatan',
          items: kecamatanMatches,
          error: geoQuery.isError ? 'Data kecamatan belum dapat dimuat.' : '',
        })
      }
      if (recommendationMatches.length > 0 || recommendationsQuery.isError) {
        next.push({
          key: 'recommendations',
          title: 'Rekomendasi',
          items: recommendationMatches,
          error: recommendationsQuery.isError ? 'Data rekomendasi belum dapat dimuat.' : '',
        })
      }
      if (reportMatches.length > 0 || reportsQuery.isError) {
        next.push({
          key: 'reports',
          title: 'Laporan',
          items: reportMatches,
          error: reportsQuery.isError ? 'Data laporan belum dapat dimuat.' : '',
        })
      }
    }
    return next
  }, [
    pageMatches,
    kecamatanMatches,
    recommendationMatches,
    reportMatches,
    lowerQuery,
    geoQuery.isError,
    recommendationsQuery.isError,
    reportsQuery.isError,
  ])

  const flatItems = useMemo(
    () => groups.flatMap((group) => group.items),
    [groups]
  )

  const isSearchingRemote =
    lowerQuery.length >= 2 &&
    (geoQuery.isFetching ||
      reportsQuery.isFetching ||
      recommendationsQuery.isFetching ||
      trimmedQuery !== debouncedQuery)

  useEffect(() => {
    setActiveIndex(-1)
  }, [lowerQuery])

  useEffect(() => {
    if (activeIndex >= 0 && flatItems[activeIndex]) {
      const el = itemRefs.current[flatItems[activeIndex].id]
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'nearest' })
      }
    }
  }, [activeIndex, flatItems])

  const handleSelectItem = (item) => {
    if (!item) return
    setSearchOpen(false)
    setActiveIndex(-1)
    setGlobalSearchQuery('')
    inputRef.current?.blur()
    navigate(item.path)
  }

  const handleClear = () => {
    setGlobalSearchQuery('')
    setActiveIndex(-1)
    inputRef.current?.focus()
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setSearchOpen(false)
      setActiveIndex(-1)
      inputRef.current?.blur()
      return
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!searchOpen) {
        setSearchOpen(true)
        return
      }
      if (flatItems.length === 0) return
      setActiveIndex((prev) => (prev + 1) % flatItems.length)
      return
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (!searchOpen || flatItems.length === 0) return
      setActiveIndex((prev) => (prev <= 0 ? flatItems.length - 1 : prev - 1))
      return
    }

    if (e.key === 'Enter' && searchOpen && flatItems.length > 0) {
      e.preventDefault()
      const target = activeIndex >= 0 ? flatItems[activeIndex] : flatItems[0]
      handleSelectItem(target)
    }
  }

  const activeOptionId =
    searchOpen && activeIndex >= 0 && flatItems[activeIndex]
      ? `${listboxId}-${flatItems[activeIndex].id}`
      : undefined

  let runningIndex = -1

  return (
    <div ref={containerRef} className="relative flex-1 max-w-md mx-4 hidden md:block">
      <div className="relative">
        <Search
          className={cn(
            'w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors pointer-events-none',
            searchOpen ? 'text-gray-500' : 'text-white/80'
          )}
        />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Pencarian cepat"
          aria-expanded={searchOpen}
          aria-controls={searchOpen ? listboxId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={activeOptionId}
          value={globalSearchQuery}
          onFocus={() => setSearchOpen(true)}
          onChange={(e) => {
            setGlobalSearchQuery(e.target.value)
            if (!searchOpen) setSearchOpen(true)
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            isViewer
              ? 'Cari wilayah, rekomendasi, atau laporan…'
              : 'Cari data, laporan, atau kecamatan…'
          }
          className={cn(
            'w-full pl-9 pr-8 py-2 rounded-full text-xs transition-all duration-200 outline-none border shadow-inner',
            searchOpen
              ? 'bg-white text-gray-900 placeholder:text-gray-400 border-white shadow-sm'
              : 'bg-white/15 hover:bg-white/20 text-white placeholder:text-white/80 border-white/20'
          )}
        />
        {globalSearchQuery && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Hapus pencarian"
            className={cn(
              'absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full transition-colors',
              searchOpen
                ? 'text-gray-400 hover:text-gray-700 hover:bg-gray-100'
                : 'text-white/80 hover:text-white hover:bg-white/15'
            )}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {searchOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Hasil pencarian cepat"
          className="absolute left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-50 text-gray-800 animate-in fade-in slide-in-from-top-1"
        >
          <div className="max-h-96 overflow-y-auto py-1.5">
            {lowerQuery.length < 2 && (
              <p className={cn('px-3.5 py-2 text-gray-500 border-b border-gray-100', isViewer ? 'text-xs' : 'text-[11px]')}>
                Ketik minimal 2 huruf untuk mencari kecamatan, rekomendasi, atau laporan.
              </p>
            )}

            {isSearchingRemote && (
              <div className={cn('px-3.5 py-2 flex items-center gap-2 text-gray-500 border-b border-gray-100', isViewer ? 'text-xs' : 'text-[11px]')}>
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-primary" />
                <span>Mencari kecamatan, rekomendasi, dan laporan…</span>
              </div>
            )}

            {groups.map((group) => (
              <div key={group.key} className="py-1 first:pt-1">
                <div className={cn('px-3.5 py-1 font-semibold text-gray-500 uppercase tracking-wider', isViewer ? 'text-xs' : 'text-[10px]')}>
                  {group.title}
                </div>

                {group.error && group.items.length === 0 ? (
                  <p className={cn('px-3.5 py-2 text-gray-500', isViewer ? 'text-xs' : 'text-[11px]')}>{group.error}</p>
                ) : (
                  group.items.map((item) => {
                    runningIndex += 1
                    const currentIdx = runningIndex
                    const isActive = currentIdx === activeIndex
                    const Icon = item.icon
                    const optionId = `${listboxId}-${item.id}`

                    return (
                      <button
                        key={item.id}
                        id={optionId}
                        ref={(el) => {
                          itemRefs.current[item.id] = el
                        }}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        onMouseEnter={() => setActiveIndex(currentIdx)}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handleSelectItem(item)}
                        className={cn(
                          'w-full px-3.5 py-2 text-left flex items-center gap-2.5 transition-colors',
                          isActive
                            ? 'bg-blue-50/80 text-primary'
                            : 'hover:bg-slate-50 text-gray-800'
                        )}
                      >
                        <span
                          className={cn(
                            'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                            isActive
                              ? 'bg-primary/10 text-primary'
                              : 'bg-gray-100 text-gray-500'
                          )}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium leading-snug truncate">
                            {item.label}
                          </p>
                          <p className={cn('text-gray-500 truncate mt-0.5', isViewer ? 'text-xs' : 'text-[11px]')}>
                            {item.subtitle}
                          </p>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-gray-300 shrink-0" />
                      </button>
                    )
                  })
                )}
              </div>
            ))}

            {lowerQuery.length >= 2 &&
              !isSearchingRemote &&
              flatItems.length === 0 &&
              groups.every((g) => !g.error) && (
                <div className="px-4 py-6 text-center text-xs text-gray-500">
                  <p className="font-medium text-gray-700">
                    Tidak ada hasil untuk &ldquo;{trimmedQuery}&rdquo;
                  </p>
                  <p className={cn('text-gray-400 mt-1', isViewer ? 'text-xs' : 'text-[11px]')}>
                    Coba kata kunci lain seperti nama halaman, kecamatan, atau topik laporan.
                  </p>
                </div>
              )}
          </div>

          <div className={cn('px-3.5 py-2 border-t border-gray-100 bg-slate-50/70 flex items-center justify-between text-gray-500', isViewer ? 'text-xs' : 'text-[10px]')}>
            <span>Panah atas/bawah untuk memilih · Enter untuk membuka</span>
            <span>Esc untuk menutup</span>
          </div>
        </div>
      )}
    </div>
  )
}
