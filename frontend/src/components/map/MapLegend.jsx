import React, { useMemo } from 'react'
import { MapPin } from 'lucide-react'
import {
  ALL_MAP_INDICATOR_KEYS,
  MAP_CATEGORY_COLORS,
  MAP_INDICATORS,
  computeWilayahMetrics,
  getActiveIndicators,
  getCategoryColor,
} from './mapIndicators'
import { toTitleCaseRegion } from '@/utils/displayText'

export function MapLegend({
  wilayahList = [],
  selectedId = null,
  selectedIndicators = ALL_MAP_INDICATOR_KEYS,
  indicators = MAP_INDICATORS,
  onSelectKecamatan,
  executiveMode = false,
}) {
  const activeIndicators = useMemo(
    () => getActiveIndicators(selectedIndicators, indicators),
    [selectedIndicators, indicators]
  )

  const sorted = useMemo(() => {
    const computed = computeWilayahMetrics(wilayahList, selectedIndicators, indicators)
    return [...computed].sort(
      (a, b) => (a.computedRank ?? a.prioritas ?? 99) - (b.computedRank ?? b.prioritas ?? 99)
    )
  }, [wilayahList, selectedIndicators, indicators])

  const legendTitle =
    activeIndicators.length === indicators.length
      ? 'Keseluruhan Indikator'
      : activeIndicators.length === 0
      ? 'Batas Kecamatan'
      : activeIndicators.length === 1
      ? executiveMode
        ? activeIndicators[0].executiveLabel || activeIndicators[0].label
        : activeIndicators[0].label
      : `${activeIndicators.length} Indikator Terpilih`

  return (
    <div className="bg-white/95 backdrop-blur-sm p-4 rounded-xl border border-gray-200/80 shadow-md text-xs space-y-2.5 w-full h-full flex flex-col justify-between">
      <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-gray-800 text-sm tracking-tight min-w-0">
          <MapPin className="w-4 h-4 shrink-0 text-primary" />
          <span className="truncate">{legendTitle}</span>
        </div>
        {selectedId && onSelectKecamatan && (
          <button
            type="button"
            onClick={() => onSelectKecamatan(null)}
            className="text-xs font-semibold text-primary hover:underline shrink-0"
          >
            Semua
          </button>
        )}
      </div>

      {/* Color scale gradient bar */}
      <div>
        <div className="h-2.5 rounded-full w-full bg-gradient-to-r from-[#DC2626] via-[#F59E0B] to-[#16A34A] shadow-inner" />
        <div className="flex justify-between text-xs text-gray-600 mt-1.5 font-medium">
          <span className="inline-flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: MAP_CATEGORY_COLORS.tinggi }}
            />
            Tinggi
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: MAP_CATEGORY_COLORS.sedang }}
            />
            Sedang
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: MAP_CATEGORY_COLORS.rendah }}
            />
            Rendah
          </span>
        </div>
      </div>

      {/* Priority list */}
      <div className="space-y-1 pt-2 border-t border-gray-100">
        {sorted.map((item, idx) => {
          const rank = item.computedRank ?? item.prioritas ?? idx + 1
          const itemId = (item.id || item.nama || item.name || '')
            .toLowerCase()
            .replace(/\s+/g, '-')
          const isSelected = Boolean(selectedId && selectedId === itemId)

          const dotColor =
            activeIndicators.length === 0
              ? MAP_CATEGORY_COLORS.fallback
              : getCategoryColor(item.computedKategori ?? item.kategori, rank)

          const summaryRight =
            activeIndicators.length === 0
              ? 'Batas wilayah'
              : activeIndicators.length === 1
              ? activeIndicators[0].formatShort(item)
              : item.computedKategori || '-'

          return (
            <button
              key={item.id || idx}
              type="button"
              onClick={() =>
                onSelectKecamatan?.(isSelected ? null : { ...item, id: itemId })
              }
              className={`w-full flex flex-col gap-0.5 py-1.5 px-2.5 rounded-lg text-left text-xs transition-colors ${
                isSelected
                  ? 'bg-blue-50 text-primary ring-1 ring-blue-200 font-semibold'
                  : 'hover:bg-gray-50 text-gray-800'
              }`}
            >
              <div className="w-full flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0 shadow-xs border border-black/10"
                    style={{ backgroundColor: dotColor }}
                  />
                  <span className="font-semibold truncate text-xs">
                    {rank}. Kec. {toTitleCaseRegion(item.nama || item.name)}
                  </span>
                </div>
                <span className="font-semibold text-gray-700 font-mono tabular-nums shrink-0 ml-2 text-xs">
                  {summaryRight}
                </span>
              </div>
              {activeIndicators.length > 1 && (
                <div className="pl-5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-gray-600 tabular-nums">
                  {activeIndicators.map((ind) => (
                    <span key={ind.key}>
                      {executiveMode
                        ? ind.executiveShortLabel || ind.shortLabel
                        : ind.shortLabel}
                      :{' '}
                      <strong className="font-semibold text-gray-800">
                        {ind.formatShort(item)}
                      </strong>
                    </span>
                  ))}
                </div>
              )}
            </button>
          )
        })}
      </div>
      </div>

      <p className="text-xs text-gray-500 pt-2 border-t border-gray-100">
        Klik kecamatan untuk memfokuskan peta dan melihat rincian seluruh indikator.
      </p>
    </div>
  )
}
