import React, { Suspense, lazy } from 'react'
import {
  BrowserRouter,
  HashRouter,
  Routes,
  Route,
  Navigate,
} from 'react-router-dom'

import { ProtectedRoute } from './ProtectedRoute'
import {
  loadAppLayout,
  loadAccessDeniedPage,
  loadLoginPage,
  loadDashboardPage,
  loadDataProcessingPage,
  loadCategoriesPage,
  loadAnalysisPage,
  loadDataTablePage,
  loadInsightPage,
  loadRecommendationsPage,
  loadReportsPage,
  loadActivityPage,
  loadUsersPage,
  loadSystemLogsPage,
} from './routeLoaders'

// Lazy-loaded layout & pages (halaman /login tidak memuat shell/sidebar/topbar sebelum login)
const AppLayout = lazy(loadAppLayout)
const AccessDeniedPage = lazy(loadAccessDeniedPage)
const LoginPage = lazy(loadLoginPage)

// Lazy-loaded feature pages (route-level code splitting)
const DashboardPage = lazy(loadDashboardPage)
const DataProcessingPage = lazy(loadDataProcessingPage)
const CategoriesPage = lazy(loadCategoriesPage)
const AnalysisPage = lazy(loadAnalysisPage)
const DataTablePage = lazy(loadDataTablePage)
const InsightPage = lazy(loadInsightPage)
const RecommendationsPage = lazy(loadRecommendationsPage)
const ReportsPage = lazy(loadReportsPage)
const ActivityPage = lazy(loadActivityPage)

// Lazy-loaded admin pages
const UsersPage = lazy(loadUsersPage)
const SystemLogsPage = lazy(loadSystemLogsPage)

function RouteFallback() {
  return (
    <div className="flex items-center justify-center py-20 text-xs text-gray-500">
      Memuat halaman...
    </div>
  )
}

const routerMode = import.meta.env.VITE_ROUTER_MODE || 'browser'
const RouterComponent = routerMode === 'hash' ? HashRouter : BrowserRouter

export function AppRoutes() {
  return (
    <RouterComponent>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
            {/* Public Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/akses-ditolak" element={<AccessDeniedPage />} />

            {/* Protected Application Routes wrapped in AppLayout */}
            <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
              {/* Semua Role */}
              <Route path="/" element={<DashboardPage />} />
              <Route path="/analisis-data" element={<AnalysisPage />} />
              <Route path="/data-table" element={<DataTablePage />} />
              <Route path="/insight" element={<InsightPage />} />
              <Route path="/rekomendasi" element={<RecommendationsPage />} />
              <Route path="/laporan" element={<ReportsPage />} />

              {/* Admin & Operator Only */}
              <Route
                path="/riwayat"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'operator']}>
                    <ActivityPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/pengolahan-data"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'operator']}>
                    <DataProcessingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/kategori"
                element={
                  <ProtectedRoute allowedRoles={['admin', 'operator']}>
                    <CategoriesPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin Only */}
              <Route
                path="/pengguna"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <UsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/log-sistem"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <SystemLogsPage />
                  </ProtectedRoute>
                }
              />
            </Route>

            {/* Catch-all redirect to / */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </RouterComponent>
  )
}
