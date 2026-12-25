import React, { Suspense, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Topbar } from './Topbar'
import { Sidebar } from './Sidebar'
import { ToastContainer } from '@/components/ui/Toast'
import { Footer } from './Footer'

function PageContentFallback() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat konten halaman">
      <div className="h-[164px] rounded-2xl bg-primary/15" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="h-[140px] rounded-xl bg-white border border-slate-200/90" />
        <div className="h-[140px] rounded-xl bg-white border border-slate-200/90" />
        <div className="h-[140px] rounded-xl bg-white border border-slate-200/90" />
        <div className="h-[140px] rounded-xl bg-white border border-slate-200/90" />
      </div>
    </div>
  )
}

export function AppLayout() {
  const location = useLocation()
  const mainRef = useRef(null)
  const prevPathRef = useRef(location.pathname)
  const [routeProgress, setRouteProgress] = useState(false)

  // Tampilkan indikator transisi & reset scroll hanya saat rute benar-benar berpindah
  useEffect(() => {
    if (prevPathRef.current === location.pathname) {
      return undefined
    }
    prevPathRef.current = location.pathname

    setRouteProgress(true)
    const timer = setTimeout(() => {
      setRouteProgress(false)
    }, 300)

    if (mainRef.current && typeof mainRef.current.scrollTo === 'function') {
      mainRef.current.scrollTo({ top: 0, behavior: 'instant' })
    }

    return () => clearTimeout(timer)
  }, [location.pathname])

  return (
    <div className="h-screen flex flex-col text-body-dark overflow-hidden relative bg-surface-bg">
      {/* Route landing progress bar */}
      {routeProgress && (
        <div className="absolute top-0 left-0 right-0 h-[2.5px] z-50 pointer-events-none overflow-hidden">
          <div className="h-full w-full route-progress-bar bg-gradient-to-r from-amber-400 via-cyan-400 to-primary shadow-[0_0_12px_rgba(33,96,166,0.8)]" />
        </div>
      )}

      {/* Topbar fixed at top */}
      <Topbar />

      {/* Main viewport area */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Sidebar static on the left (all roles; styled cleanly per role) */}
        <Sidebar />

        {/* Content area with native hardware-accelerated scroll */}
        <main
          ref={mainRef}
          className="flex-1 min-w-0 h-full overflow-y-auto relative select-text px-4 py-4 md:px-6 md:py-5"
        >
          <div
            className="mx-auto flex flex-col justify-between page-landing pb-8 min-h-[calc(100vh-6rem)] max-w-[1680px] w-full"
          >
            <div className="flex-1 space-y-6">
              <Suspense fallback={<PageContentFallback />}>
                <Outlet />
              </Suspense>
            </div>
            <Footer />
          </div>
        </main>
      </div>

      <ToastContainer />
    </div>
  )
}
