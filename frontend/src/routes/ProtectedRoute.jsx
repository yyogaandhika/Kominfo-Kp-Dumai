import React, { Suspense, lazy } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/store/useAuthStore'
import { loadAccessDeniedPage } from './routeLoaders'

const AccessDeniedPage = lazy(loadAccessDeniedPage)

export function ProtectedRoute({ allowedRoles, children }) {
  const { isAuthenticated, user, isLoading } = useAuthStore()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col bg-surface-bg" aria-busy="true" aria-label="Memuat sesi">
        <div className="h-16 bg-primary shadow-md shrink-0" />
        <div className="flex-1 max-w-[1680px] w-full mx-auto px-4 py-4 md:px-6 md:py-5 space-y-6">
          <div className="h-[164px] rounded-2xl bg-primary/15" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="h-[140px] rounded-xl bg-white border border-slate-200/90" />
            <div className="h-[140px] rounded-xl bg-white border border-slate-200/90" />
            <div className="h-[140px] rounded-xl bg-white border border-slate-200/90" />
            <div className="h-[140px] rounded-xl bg-white border border-slate-200/90" />
          </div>
        </div>
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <Suspense fallback={<div className="min-h-[70vh]" />}>
        <AccessDeniedPage />
      </Suspense>
    )
  }

  return children ? children : <Outlet />
}
