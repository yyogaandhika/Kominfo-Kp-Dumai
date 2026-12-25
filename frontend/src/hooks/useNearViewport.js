import { useEffect, useRef, useState } from 'react'

/**
 * Tracks when an element enters (or approaches) the viewport so heavy
 * below-the-fold widgets (maps, Chart.js canvases) only load when needed.
 * Falls back to immediate load when IntersectionObserver is unavailable (e.g. jsdom).
 */
export function useNearViewport(rootMargin = '250px') {
  const ref = useRef(null)
  const [isNear, setIsNear] = useState(
    () => typeof IntersectionObserver === 'undefined'
  )

  useEffect(() => {
    if (isNear || !ref.current || typeof IntersectionObserver === 'undefined') {
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsNear(true)
          observer.disconnect()
        }
      },
      { rootMargin }
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [isNear, rootMargin])

  return [ref, isNear]
}
