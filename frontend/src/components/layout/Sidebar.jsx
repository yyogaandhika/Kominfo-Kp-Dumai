import React from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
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
} from 'lucide-react'
import { useAuthStore } from '@/store/useAuthStore'
import { useUIStore } from '@/store/useUIStore'
import { prefetchRoute } from '@/routes/routeLoaders'
import { cn } from '@/utils/cn'

export function Sidebar() {
  const { user } = useAuthStore()
  const { sidebarOpen, setSidebarOpen } = useUIStore()
  const location = useLocation()
  const role = user?.role || 'viewer'
  const isViewer = role === 'viewer'

  const viewerNavigationGroups = [
    {
      group: 'IKHTISAR PIMPINAN',
      items: [
        {
          label: 'Dashboard',
          path: '/',
          altPaths: ['/dashboard'],
          icon: LayoutDashboard,
        },
        {
          label: 'Analisis Daerah',
          path: '/analisis-data',
          icon: BarChart2,
        },
        {
          label: 'Data Wilayah',
          path: '/data-table',
          icon: Table,
        },
      ],
    },
    {
      group: 'DATA & LAPORAN',
      items: [
        {
          label: 'Wawasan',
          path: '/insight',
          icon: Lightbulb,
        },
        {
          label: 'Rekomendasi',
          path: '/rekomendasi',
          icon: FileCheck2,
        },
        {
          label: 'Arsip Laporan',
          path: '/laporan',
          icon: FileText,
        },
      ],
    },
  ]

  const navigationGroups = [
    {
      group: null, // Top standalone items
      items: [
        {
          label: 'Dashboard',
          path: '/',
          icon: LayoutDashboard,
          roles: ['admin', 'operator', 'viewer'],
        },
      ],
    },
    {
      group: 'MANAJEMEN PENGGUNA',
      adminOnly: true,
      items: [
        {
          label: 'Pengguna',
          path: '/pengguna',
          icon: Users,
          roles: ['admin'],
        },
      ],
    },
    {
      group: 'MANAJEMEN DATA',
      items: [
        {
          label: 'Pengolahan Data',
          path: '/pengolahan-data',
          icon: Database,
          roles: ['admin', 'operator'],
        },
        {
          label: 'Kategori',
          path: '/kategori',
          icon: FolderKanban,
          roles: ['admin', 'operator'],
        },
        {
          label: 'Analisis Data',
          path: '/analisis-data',
          icon: BarChart2,
          roles: ['admin', 'operator', 'viewer'],
        },
        {
          label: 'Data Table',
          path: '/data-table',
          icon: Table,
          roles: ['admin', 'operator', 'viewer'],
        },
      ],
    },
    {
      group: 'HASIL ANALISIS',
      items: [
        {
          label: 'Insight',
          path: '/insight',
          icon: Lightbulb,
          roles: ['admin', 'operator', 'viewer'],
        },
        {
          label: 'Rekomendasi',
          path: '/rekomendasi',
          icon: FileCheck2,
          roles: ['admin', 'operator', 'viewer'],
        },
        {
          label: 'Laporan',
          path: '/laporan',
          icon: FileText,
          roles: ['admin', 'operator', 'viewer'],
        },
        {
          label: 'Riwayat',
          path: '/riwayat',
          icon: Clock,
          roles: ['admin', 'operator'],
        },
      ],
    },
    {
      group: 'MONITORING & SISTEM',
      adminOnly: true,
      items: [
        {
          label: 'Log Sistem',
          path: '/log-sistem',
          icon: Terminal,
          roles: ['admin'],
        },
      ],
    },
  ]

  const filteredGroups = isViewer
    ? viewerNavigationGroups
    : navigationGroups
        .map((grp) => {
          if (grp.adminOnly && role !== 'admin') return null
          const visibleItems = grp.items.filter((item) => item.roles.includes(role))
          if (visibleItems.length === 0) return null
          return { ...grp, items: visibleItems }
        })
        .filter(Boolean)

  const content = (
    <div className="flex flex-col h-full select-none shadow-sm bg-white border-r border-gray-200">
      {/* Navigation list */}
      <div className="flex-1 overflow-y-auto px-3.5 py-5 space-y-5">
        {filteredGroups.map((grp, gIdx) => (
          <div key={grp.group || `g-${gIdx}`}>
            {grp.group && (
              <h4
                className={cn(
                  'px-3 mb-2 font-bold uppercase tracking-wider text-gray-400',
                  isViewer ? 'text-xs' : 'text-2xs'
                )}
              >
                {grp.group}
              </h4>
            )}
            <nav
              aria-label={grp.group || 'Navigasi Utama'}
              className="space-y-1"
            >
              {grp.items.map((item) => {
                const Icon = item.icon
                const isActive = item.altPaths
                  ? location.pathname === item.path || item.altPaths.includes(location.pathname)
                  : location.pathname === item.path

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/'}
                    onMouseEnter={() => prefetchRoute(item.path)}
                    onFocus={() => prefetchRoute(item.path)}
                    onClick={() => {
                      // On smaller screens, automatically close drawer after clicking
                      if (window.innerWidth < 1024) {
                        setSidebarOpen(false)
                      }
                    }}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors rounded-lg',
                      isActive
                        ? 'bg-[#EBF3FC] text-primary font-semibold shadow-xs'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    )}
                  >
                    <Icon
                      className={cn(
                        'w-[18px] h-[18px] shrink-0 transition-colors',
                        isActive ? 'text-primary' : 'text-gray-500'
                      )}
                    />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </nav>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop collapsible sidebar (flush with topbar, stays static while main content scrolls) */}
      <aside
        aria-label="Menu Navigasi"
        className={cn(
          'hidden lg:block shrink-0 h-full transition-all duration-300 ease-in-out overflow-hidden z-20',
          sidebarOpen ? 'w-64 opacity-100' : 'w-0 opacity-0 pointer-events-none'
        )}
      >
        <div className="w-64 h-full">
          {content}
        </div>
      </aside>

      {/* Mobile drawer with backdrop */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl z-50 animate-in slide-in-from-left duration-200 bg-white">
            {content}
          </div>
        </div>
      )}
    </>
  )
}
