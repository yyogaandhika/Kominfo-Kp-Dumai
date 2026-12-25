import React from 'react'
import { INSTITUTION, APP } from '@/config/institution'
import { useAuthStore } from '@/store/useAuthStore'

export function Footer() {
  const { user } = useAuthStore()
  const isViewer = user?.role === 'viewer'
  const currentYear = new Date().getFullYear()

  if (isViewer) {
    return (
      <footer className="mt-10 border-t border-gray-200/80 py-5 text-xs text-gray-500">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-primary">{INSTITUTION.government}</span>
            <span className="text-gray-300" aria-hidden="true">&bull;</span>
            <span className="text-gray-700">{INSTITUTION.agency}</span>
          </div>
          <div className="text-xs text-gray-500">
            &copy; {currentYear} {APP.name} &middot; Sistem Informasi Terpadu
          </div>
        </div>
      </footer>
    )
  }

  return (
    <footer className="mt-8 border-t border-gray-200/80 py-4 text-xs text-gray-500">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-700">{INSTITUTION.agencyShort}</span>
          <span className="text-gray-300">&bull;</span>
          <span>{INSTITUTION.government}</span>
        </div>
        <div className="flex items-center gap-2 text-2xs text-gray-400">
          <span>&copy; {currentYear} {APP.name}</span>
          <span>&bull;</span>
          <span className="font-mono">v{APP.version}</span>
        </div>
      </div>
    </footer>
  )
}

