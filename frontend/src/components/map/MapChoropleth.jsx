
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, TileLayer, GeoJSON, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './MapChoropleth.css'
import { ChevronDown, ChevronUp, SlidersHorizontal } from 'lucide-react'
import {
  ALL_MAP_INDICATOR_KEYS,
  MAP_INDICATORS,
  computeWilayahMetrics,
  getActiveIndicators,
  getCategoryColor,
  groupIndicatorsBySector,
} from './mapIndicators'
import { toTitleCaseRegion } from '@/utils/displayText'

const OSM_BASEMAP = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}

// Helper component to adjust bounds automatically and handle CSS entrance resize + selected focus
function MapController({ geojson, selectedId, resetSignal }) {
  const map = useMap()

  useEffect(() => {
    if (!map) return

    const syncView = () => {
      try {
        map.invalidateSize()
        if (geojson) {
          if (selectedId) {
            const targetFeature = (geojson.features || []).find((f) => {
              const fid = (f.properties?.id || f.properties?.name || '')
                .toLowerCase()
                .replace(/\s+/g, '-')
              return fid === selectedId
            })
            if (targetFeature) {
              const targetBounds = L.geoJSON(targetFeature).getBounds()
              if (targetBounds.isValid()) {
                map.fitBounds(targetBounds, { padding: [36, 36], maxZoom: 13 })
                return
              }
            }
          }

          const geoLayer = L.geoJSON(geojson)
          const bounds = geoLayer.getBounds()
          if (bounds.isValid()) {
            map.fitBounds(bounds, {
              padding: [20, 20],
              maxZoom: 12,
            })
          }
        }
      } catch {
        // Ignore bounds calculation error
      }
    }

    const initialFrame =
      typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(syncView)
        : null
    if (initialFrame === null) syncView()
    const timer = setTimeout(syncView, 350)

    let resizeObserver
    let resizeFrame = null
    const container = typeof map.getContainer === 'function' ? map.getContainer() : null
    if (container && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
          if (resizeFrame) window.cancelAnimationFrame(resizeFrame)
          resizeFrame = window.requestAnimationFrame(syncView)
        } else {
          syncView()
        }
      })
      resizeObserver.observe(container)
    }

    return () => {
      if (initialFrame !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(initialFrame)
      }
      if (resizeFrame && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(resizeFrame)
      }
      clearTimeout(timer)
      if (resizeObserver) {
        resizeObserver.disconnect()
      }
    }
  }, [geojson, map, selectedId, resetSignal])

  return null
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Color classification: Tinggi (#DC2626 Merah), Sedang (#F59E0B Amber), Rendah (#16A34A Hijau)
function getColor(kategori, prioritas) {
  return getCategoryColor(kategori, prioritas)
}

function getPopupBadgeClasses(kategori, rank) {
  const kat = String(kategori || '').toLowerCase()
  const numRank = Number(rank)
  if (kat === 'tinggi' || kat === 'rasio tinggi' || numRank === 1 || numRank === 2) {
    return 'bg-red-50 text-[#DC2626] border-red-200'
  }
  if (kat === 'sedang' || (numRank >= 3 && numRank <= 5)) {
    return 'bg-amber-50 text-amber-700 border-amber-200'
  }
  if (
    kat === 'rendah' ||
    kat === 'rasio rendah' ||
    (Number.isFinite(numRank) && numRank >= 6)
  ) {
    return 'bg-green-50 text-[#16A34A] border-green-200'
  }
  return 'bg-slate-100 text-slate-600 border-slate-200'
}

export function MapChoropleth({
  geojson,
  wilayahData = [],
  selectedYear = '2026',
  height = '480px',
  selectedId = null,
  selectedIndicators = ALL_MAP_INDICATOR_KEYS,
  indicators = MAP_INDICATORS,
  onToggleIndicator,
  onToggleAllIndicators,
  onSelectKecamatan,
  executiveMode = false,
}) {
  const geoJsonRef = useRef(null)
  const [resetSignal, setResetSignal] = useState(0)
  const [isFilterOpen, setIsFilterOpen] = useState(true)

  const activeIndicators = useMemo(
    () => getActiveIndicators(selectedIndicators, indicators),
    [selectedIndicators, indicators]
  )
  const activeKeySet = useMemo(
    () => new Set(activeIndicators.map((i) => i.key)),
    [activeIndicators]
  )
  const sectorFilterGroups = useMemo(
    () => groupIndicatorsBySector(indicators),
    [indicators]
  )
  const enrichedWilayah = useMemo(
    () => computeWilayahMetrics(wilayahData, selectedIndicators, indicators),
    [wilayahData, selectedIndicators, indicators]
  )

  // Map subdistrict statistics by ID / name
  const dataMap = {}

  enrichedWilayah.forEach((w) => {
    const key = (w.id || w.nama || '')
      .toLowerCase()
      .replace(/\s+/g, '-')

    if (key) {
      dataMap[key] = w
    }

    if (w.nama) {
      dataMap[w.nama.toLowerCase()] = w
      dataMap[w.nama.toLowerCase().replace(/\s+/g, '-')] = w
    }
  })

  // Get statistics for each GeoJSON feature
  const getFeatureStats = (feature) => {
    const properties = feature.properties || {}

    const key1 = (properties.id || '').toLowerCase()
    const key2 = (properties.name || '').toLowerCase()
    const key3 = (properties.name || '')
      .toLowerCase()
      .replace(/\s+/g, '-')

    return (
      dataMap[key1] ||
      dataMap[key2] ||
      dataMap[key3] ||
      {}
    )
  }

  // Styling each kecamatan area (translucent fill so OpenStreetMap roads & labels remain readable)
  const styleFeature = (feature) => {
    const stats = getFeatureStats(feature)
    const featureId = (feature.properties?.id || feature.properties?.name || '')
      .toLowerCase()
      .replace(/\s+/g, '-')
    const isSelected = Boolean(selectedId && featureId === selectedId)

    const selectedStroke = '#1D4ED8'

    if (activeIndicators.length === 0) {
      return {
        fillColor: isSelected ? selectedStroke : '#3B82F6',
        weight: isSelected ? 3 : 2,
        opacity: isSelected ? 1 : 0.85,
        color: isSelected ? selectedStroke : '#1E293B',
        fillOpacity: isSelected ? 0.24 : 0.08,
      }
    }

    const rank = stats.computedRank ?? stats.prioritas
    const kategori = stats.computedKategori ?? stats.kategori
    const hasData = Boolean(kategori || rank)

    return {
      fillColor: getColor(kategori, rank),
      weight: isSelected ? 3 : 1.75,
      opacity: isSelected ? 1 : 0.75,
      color: isSelected ? selectedStroke : '#1E293B',
      fillOpacity: hasData ? (isSelected ? 0.62 : 0.44) : 0.25,
    }
  }

  // Tooltip and popup for each kecamatan
  const onEachFeature = (feature, layer) => {
    const properties = feature.properties || {}
    const stats = getFeatureStats(feature)

    const nama = toTitleCaseRegion(
      stats.nama ||
      properties.name ||
      'Kecamatan Dumai'
    )

    const rank = stats.computedRank ?? stats.prioritas ?? '-'
    const kategori = stats.computedKategori ?? stats.kategori ?? 'Belum tersedia'
    const rankPrefix = executiveMode ? 'Urutan' : 'Peringkat'
    const activeSectorGroups = groupIndicatorsBySector(activeIndicators)

    const tooltipSections = activeSectorGroups.length
      ? activeSectorGroups
          .map((group) => {
            const indicatorBlocks = group.items
              .map((ind) => {
                const indTitle = executiveMode
                  ? ind.executiveLabel || ind.label
                  : ind.label
                const detailRows = ind
                  .getDetails(stats, { executiveMode })
                  .map(
                    (row) =>
                      `<div class="flex items-baseline justify-between gap-3 text-[10.5px] leading-snug">
                        <span class="text-slate-500">${escapeHtml(row.label)}:</span>
                        <strong class="text-slate-800 font-semibold text-right tabular-nums">${escapeHtml(row.value)}</strong>
                      </div>`
                  )
                  .join('')

                return `<div class="space-y-0.5">
                  <div class="flex items-baseline justify-between gap-2 text-[11px]">
                    <span class="font-semibold text-slate-800">${escapeHtml(indTitle)}</span>
                    <span class="font-bold text-primary tabular-nums shrink-0">${escapeHtml(ind.formatShort(stats))}</span>
                  </div>
                  <div class="pl-2 border-l-2 border-slate-200 space-y-0.5">
                    ${detailRows}
                  </div>
                </div>`
              })
              .join('')

            return `<div class="space-y-1">
              <div class="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-blue-50/80 text-primary">
                ${escapeHtml(group.sectorLabel)}
              </div>
              <div class="space-y-1.5">
                ${indicatorBlocks}
              </div>
            </div>`
          })
          .join('')
      : `<div class="text-[11px] text-slate-500">Menampilkan batas kecamatan saja</div>`

    // Tooltip on hover (mengikuti sektor & rincian indikator aktif yang dicentang)
    layer.bindTooltip(
      `<div class="p-1 min-w-[260px] max-w-[330px]" style="white-space: normal;">
        <div class="flex items-center justify-between gap-2 border-b border-slate-200 pb-1.5 mb-1.5">
          <div class="min-w-0">
            <strong class="block text-xs font-bold text-slate-900 leading-tight">
              Kecamatan ${escapeHtml(nama)}
            </strong>
            ${
              activeIndicators.length
                ? `<span class="text-[10px] font-medium text-slate-500">${rankPrefix} ${escapeHtml(rank)}</span>`
                : ''
            }
          </div>
          ${
            activeIndicators.length
              ? `<span class="text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${getPopupBadgeClasses(kategori, rank)}">${escapeHtml(kategori)}</span>`
              : ''
          }
        </div>
        <div class="space-y-2 text-[11px]">
          ${tooltipSections}
        </div>
      </div>`,
      {
        sticky: true,
        className: 'leaflet-tooltip-custom',
      }
    )

    // Popup on click (selalu tampilkan semua indikator peta aktif secara lengkap per sektor)
    const popupSections = indicators
      .map((ind) => {
        const isChecked = activeKeySet.has(ind.key)
        const indTitle = executiveMode ? ind.executiveLabel || ind.label : ind.label
        const detailRows = ind
          .getDetails(stats, { executiveMode })
          .map(
            (row) =>
              `<div class="flex justify-between gap-3 text-[11px]">
                <span class="text-slate-500">${escapeHtml(row.label)}:</span>
                <strong class="text-slate-800 text-right tabular-nums">${escapeHtml(row.value)}</strong>
              </div>`
          )
          .join('')

        return `<div class="rounded-lg px-2.5 py-1.5 ${
          isChecked && activeIndicators.length < indicators.length
            ? 'bg-blue-50/80 border border-blue-200/80'
            : 'bg-slate-50/80 border border-slate-100'
        }">
          ${
            ind.sectorLabel
              ? `<div class="text-[9.5px] font-bold uppercase tracking-wide text-slate-500">${escapeHtml(ind.sectorLabel)}</div>`
              : ''
          }
          <div class="text-[11px] font-semibold ${
            isChecked && activeIndicators.length < indicators.length
              ? 'text-primary'
              : 'text-slate-800'
          } mb-0.5">${escapeHtml(indTitle)}</div>
          ${detailRows}
        </div>`
      })
      .join('')

    layer.bindPopup(
      `<div class="p-1 font-sans min-w-[270px]">
        <div class="flex items-center justify-between gap-2 border-b border-gray-200 pb-1.5 mb-2">
          <div>
            <h4 class="text-sm font-bold text-gray-900 leading-tight">
              Kecamatan ${escapeHtml(nama)}
            </h4>
            <p class="text-[10px] text-gray-500">
              Periode ${escapeHtml(selectedYear)}${properties.ibukota ? ` · Ibu Kota: ${escapeHtml(toTitleCaseRegion(properties.ibukota))}` : ''}
            </p>
          </div>
          ${
            activeIndicators.length
              ? `<span class="text-xs font-semibold px-2 py-0.5 rounded-full border shrink-0 ${getPopupBadgeClasses(kategori, rank)}">
                  ${rankPrefix} ${escapeHtml(rank)} · ${escapeHtml(kategori)}
                </span>`
              : `<span class="text-xs font-semibold px-2 py-0.5 rounded-full border shrink-0 bg-slate-100 text-slate-600 border-slate-200">
                  Batas Wilayah
                </span>`
          }
        </div>

        <div class="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
          ${popupSections}
        </div>
      </div>`,
      {
        maxWidth: 340,
        className: 'leaflet-popup-custom',
      }
    )

    // Map interactions
    layer.on({
      mouseover: (e) => {
        const currentLayer = e.target

        currentLayer.setStyle({
          weight: 3,
          color: '#1D4ED8',
          opacity: 1,
          fillOpacity: 0.65,
        })

        currentLayer.bringToFront()
      },

      mouseout: (e) => {
        if (geoJsonRef.current) {
          geoJsonRef.current.resetStyle(e.target)
        }
      },

      click: () => {
        if (onSelectKecamatan) {
          const featureId = (properties.id || properties.name || '')
            .toLowerCase()
            .replace(/\s+/g, '-')
          onSelectKecamatan({ ...stats, id: stats.id || featureId })
        }
      },
    })
  }

  // Dumai city center coordinates
  const dumaiCenter = [1.67, 101.44]

  return (
    <div className="h-full flex flex-col gap-3">
      {/* Segmented/Pill Indicator Filter Bar di atas kanvas peta agar poligon Kota Dumai 100% bebas tertutup */}
      {onToggleIndicator && (
        <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-blue-100/80 text-primary">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              </span>
              <span>Indikator Peta (Per Sektor)</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                  activeIndicators.length === 0
                    ? 'bg-slate-200/80 text-slate-700'
                    : 'bg-blue-100/80 text-primary'
                }`}
              >
                {activeIndicators.length === 0
                  ? 'Batas Kecamatan'
                  : `${activeIndicators.length} dari ${indicators.length} aktif`}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {onToggleAllIndicators && (
                <button
                  type="button"
                  onClick={onToggleAllIndicators}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  {activeIndicators.length === indicators.length ? 'Kosongkan' : 'Semua'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsFilterOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 transition-colors"
                aria-label={isFilterOpen ? 'Tutup pilihan indikator' : 'Buka pilihan indikator'}
              >
                <span>{isFilterOpen ? 'Sembunyikan' : 'Pilih'}</span>
                {isFilterOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {isFilterOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/70">
              {sectorFilterGroups.map((group) => (
                <div
                  key={group.sector}
                  className="rounded-xl border border-slate-200/80 bg-white/90 p-2 space-y-1.5"
                >
                  <div className="text-[10.5px] font-bold uppercase tracking-wide text-primary px-1">
                    {group.sectorLabel}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.map((ind) => {
                      const checked = activeKeySet.has(ind.key)
                      const displayLabel = executiveMode
                        ? ind.executiveLabel || ind.label
                        : ind.label
                      return (
                        <label
                          key={ind.key}
                          className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer transition-all select-none w-full ${
                            checked
                              ? 'bg-blue-50 text-primary border-blue-300 font-semibold shadow-2xs'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100/80'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleIndicator(ind.key)}
                            className="h-3.5 w-3.5 rounded border-slate-300 cursor-pointer shrink-0 accent-primary"
                          />
                          <span className="leading-tight">{displayLabel}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div
        style={{
          minHeight: height,
          width: '100%',
        }}
        className="flex-1 rounded-xl overflow-hidden relative border border-slate-200 shadow-inner bg-slate-100"
        data-lenis-prevent
      >
        {/* Reset View Button */}
        <div className="absolute top-3 right-3 z-[400] flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onSelectKecamatan?.(null)
              setResetSignal((n) => n + 1)
            }}
            className="rounded-lg border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-md backdrop-blur-xs transition-colors hover:bg-slate-50 hover:text-primary"
            title="Kembalikan tampilan peta ke seluruh Kota Dumai"
          >
            Atur Ulang Peta
          </button>
        </div>

        <div
          style={{ minHeight: height }}
          className="w-full h-full lg:absolute lg:inset-0"
        >
          <MapContainer
            center={dumaiCenter}
            zoom={11}
            preferCanvas={true}
            scrollWheelZoom={false}
            style={{ height: '100%', width: '100%', minHeight: height }}
            className="w-full h-full z-10"
          >
            <TileLayer
              attribution={OSM_BASEMAP.attribution}
              url={OSM_BASEMAP.url}
            />

            {geojson && (
              <>
                <GeoJSON
                  key={`${selectedYear}-${wilayahData.length}-${selectedId || 'all'}-${selectedIndicators.join(',')}-${executiveMode ? 'exec' : 'std'}`}
                  ref={geoJsonRef}
                  data={geojson}
                  style={styleFeature}
                  onEachFeature={onEachFeature}
                />

                <MapController
                  geojson={geojson}
                  selectedId={selectedId}
                  resetSignal={resetSignal}
                />
              </>
            )}
          </MapContainer>
        </div>
      </div>
    </div>
  )
}
