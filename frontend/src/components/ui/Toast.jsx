import React from 'react'
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react'
import { useUIStore } from '@/store/useUIStore'
import { cn } from '@/utils/cn'

const TYPE_ALIASES = {
  error: 'danger',
}

const TOAST_CONFIG = {
  success: {
    icon: CheckCircle2,
    card: 'border-l-emerald-500',
    iconWrap: 'bg-emerald-100 text-emerald-600',
  },
  warning: {
    icon: AlertTriangle,
    card: 'border-l-amber-500',
    iconWrap: 'bg-amber-100 text-amber-600',
  },
  danger: {
    icon: AlertCircle,
    card: 'border-l-rose-500',
    iconWrap: 'bg-rose-100 text-rose-600',
  },
  info: {
    icon: Info,
    card: 'border-l-blue-500',
    iconWrap: 'bg-blue-100 text-blue-600',
  },
}

export function ToastContainer() {
  const { toasts, removeToast } = useUIStore()

  if (toasts.length === 0) return null

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed top-20 right-5 z-[80] flex flex-col gap-3 max-w-md w-[calc(100vw-2.5rem)] sm:w-full pointer-events-none"
    >
      {toasts.map((toast) => {
        const normalizedType = TYPE_ALIASES[toast.type] || toast.type
        const config = TOAST_CONFIG[normalizedType] || TOAST_CONFIG.info
        const Icon = config.icon
        const isAlert = normalizedType === 'danger'

        return (
          <div
            key={toast.id}
            role={isAlert ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-3 p-4 rounded-xl bg-white border border-gray-100 border-l-4 shadow-2xl ring-1 ring-black/5 animate-toast-in',
              config.card
            )}
          >
            <div
              className={cn(
                'w-8 h-8 rounded-full flex items-center justify-center shrink-0',
                config.iconWrap
              )}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0 pt-0.5">
              {toast.title && (
                <h4 className="text-sm font-semibold text-gray-900 leading-snug">
                  {toast.title}
                </h4>
              )}
              {toast.message && (
                <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                  {toast.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Tutup notifikasi"
              className="text-gray-400 hover:text-gray-700 p-1 rounded-md hover:bg-gray-100 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
