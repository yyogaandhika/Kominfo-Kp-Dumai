import { create } from 'zustand'

export const useUIStore = create((set, get) => ({
  sidebarOpen: false,
  globalSearchQuery: '',
  globalYear: '2026',
  availableYears: ['2026', '2025', '2024', '2023'],
  toasts: [],
  isAppLoaded: true,
  isNavigating: false,

  setAppLoaded: (isLoaded) => set({ isAppLoaded: isLoaded }),
  setIsNavigating: (isNavigating) => set({ isNavigating }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  setSidebarOpen: (isOpen) => set({ sidebarOpen: isOpen }),
  setGlobalSearchQuery: (query) => set({ globalSearchQuery: query }),
  setGlobalYear: (year) => {
    const normalized = year ? String(year) : '2026'
    set((state) => ({
      globalYear: normalized,
      availableYears: state.availableYears.includes(normalized)
        ? state.availableYears
        : [normalized, ...state.availableYears].sort((a, b) => Number(b) - Number(a)),
    }))
  },
  setAvailableYears: (years) => {
    const normalized = Array.from(
      new Set((years || []).map((y) => String(y)).filter((y) => /^\d{4}$/.test(y)))
    ).sort((a, b) => Number(b) - Number(a))
    if (normalized.length === 0) return
    set((state) => ({
      availableYears: normalized,
      globalYear: normalized.includes(state.globalYear) ? state.globalYear : normalized[0],
    }))
  },

  addToast: ({ type = 'info', title, message, duration = 4000 }) => {
    const id = Date.now() + Math.random().toString(36).substring(2, 6)
    const newToast = { id, type, title, message }

    set((state) => ({ toasts: [...state.toasts, newToast] }))

    if (duration > 0) {
      setTimeout(() => {
        get().removeToast(id)
      }, duration)
    }

    return id
  },

  removeToast: (id) => {
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    }))
  },
}))
