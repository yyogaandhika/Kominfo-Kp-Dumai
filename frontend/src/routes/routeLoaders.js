export const loadAppLayout = () =>
  import('@/components/layout/AppLayout').then((m) => ({ default: m.AppLayout }))
export const loadAccessDeniedPage = () =>
  import('./AccessDeniedPage').then((m) => ({ default: m.AccessDeniedPage }))
export const loadLoginPage = () =>
  import('@/features/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
export const loadDashboardPage = () =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
export const loadDataProcessingPage = () =>
  import('@/features/data-processing/DataProcessingPage').then((m) => ({ default: m.DataProcessingPage }))
export const loadCategoriesPage = () =>
  import('@/features/categories/CategoriesPage').then((m) => ({ default: m.CategoriesPage }))
export const loadAnalysisPage = () =>
  import('@/features/analysis/AnalysisPage').then((m) => ({ default: m.AnalysisPage }))
export const loadDataTablePage = () =>
  import('@/features/data-table/DataTablePage').then((m) => ({ default: m.DataTablePage }))
export const loadInsightPage = () =>
  import('@/features/insight/InsightPage').then((m) => ({ default: m.InsightPage }))
export const loadRecommendationsPage = () =>
  import('@/features/recommendations/RecommendationsPage').then((m) => ({ default: m.RecommendationsPage }))
export const loadReportsPage = () =>
  import('@/features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage }))
export const loadActivityPage = () =>
  import('@/features/activity/ActivityPage').then((m) => ({ default: m.ActivityPage }))
export const loadUsersPage = () =>
  import('@/features/admin/UsersPage').then((m) => ({ default: m.UsersPage }))
export const loadSystemLogsPage = () =>
  import('@/features/admin/SystemLogsPage').then((m) => ({ default: m.SystemLogsPage }))

const ROUTE_LOADERS = {
  '/': loadDashboardPage,
  '/dashboard': loadDashboardPage,
  '/login': loadLoginPage,
  '/pengolahan-data': loadDataProcessingPage,
  '/kategori': loadCategoriesPage,
  '/analisis-data': loadAnalysisPage,
  '/data-table': loadDataTablePage,
  '/insight': loadInsightPage,
  '/rekomendasi': loadRecommendationsPage,
  '/laporan': loadReportsPage,
  '/riwayat': loadActivityPage,
  '/pengguna': loadUsersPage,
  '/log-sistem': loadSystemLogsPage,
}

/** Preloads shell & route chunks in parallel with auth check or on link hover. */
export function prefetchRoute(pathname) {
  const normalized = String(pathname || '/').split('?')[0] || '/'
  if (normalized === '/login' || normalized === '/akses-ditolak') {
    loadLoginPage()
    return
  }
  loadAppLayout()
  const loader = ROUTE_LOADERS[normalized]
  if (loader) loader()
}
