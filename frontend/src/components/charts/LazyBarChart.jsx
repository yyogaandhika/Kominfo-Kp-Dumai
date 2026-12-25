import React, { Suspense, lazy } from 'react'
import { Skeleton } from '@/components/ui/Skeleton'
import { useNearViewport } from '@/hooks/useNearViewport'

const BarChartRenderer = lazy(() => import('./BarChartRenderer'))

/**
 * Lazy-loaded Chart.js Bar wrapper so charts-vendor (~175 kB) is excluded
 * from initial route bundles and optionally deferred until near the viewport.
 */
export function LazyBarChart({
  deferUntilVisible = false,
  rootMargin = '250px',
  fallbackClassName = 'h-full w-full rounded-xl',
  ...chartProps
}) {
  const [containerRef, isNear] = useNearViewport(rootMargin)
  const shouldRender = !deferUntilVisible || isNear

  if (!deferUntilVisible) {
    return (
      <Suspense fallback={<Skeleton className={fallbackClassName} />}>
        <BarChartRenderer {...chartProps} />
      </Suspense>
    )
  }

  return (
    <div ref={containerRef} className="h-full w-full">
      {shouldRender ? (
        <Suspense fallback={<Skeleton className={fallbackClassName} />}>
          <BarChartRenderer {...chartProps} />
        </Suspense>
      ) : (
        <Skeleton className={fallbackClassName} />
      )}
    </div>
  )
}
