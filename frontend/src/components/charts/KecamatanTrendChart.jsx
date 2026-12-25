import React, { useMemo, useState } from 'react'
import { toTitleCaseRegion } from '@/utils/displayText'

function buildSmoothLinePath(points) {
  if (!points.length) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let d = `M ${points[0].x} ${points[0].y}`
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]
    const curr = points[i]
    const dx = (curr.x - prev.x) * 0.4
    d += ` C ${prev.x + dx} ${prev.y}, ${curr.x - dx} ${curr.y}, ${curr.x} ${curr.y}`
  }
  return d
}

function buildSmoothAreaPath(points, bottomY = 60) {
  if (!points.length) return ''
  if (points.length === 1) {
    return `M ${points[0].x} ${bottomY} L ${points[0].x} ${points[0].y} L ${points[0].x} ${bottomY} Z`
  }
  const linePart = buildSmoothLinePath(points)
  const last = points[points.length - 1]
  const first = points[0]
  return `${linePart} L ${last.x} ${bottomY} L ${first.x} ${bottomY} Z`
}

/**
 * Grafik garis tren kemiskinan per kecamatan:
 * - Sumbu Y (kiri): nama kecamatan (menggantikan rentang angka 0–10.000)
 * - Sumbu X (bawah): tahun data
 * - Tiap kecamatan memiliki lintasan garis tren + arsir lembut dan titik nilai (jiwa) per tahun
 */
export function KecamatanTrendChart({
  data,
  activeYear,
  unitLabel = 'jiwa',
  fractionDigits = 0,
  defaultHint = 'Garis menunjukkan arah naik-turun jumlah warga kurang mampu tiap kecamatan dari tahun ke tahun (dalam satuan jiwa).',
  emptyMessage = 'Data tren kemiskinan per kecamatan belum tersedia',
}) {
  const [hoveredCell, setHoveredCell] = useState(null)

  const fmtVal = (v) =>
    Number(v ?? 0).toLocaleString('id-ID', {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    })
  const suffix = unitLabel ? ` ${unitLabel}` : ''

  const { years, rows } = useMemo(() => {
    const rawYears = Array.isArray(data?.years) ? data.years.map(String) : []
    const rawKec = Array.isArray(data?.kecamatan) ? data.kecamatan : []
    const nYears = rawYears.length

    const SVG_W = 600
    const SVG_H = 60
    const Y_TOP = 28
    const Y_BOTTOM = 49

    const normalizedRows = rawKec.map((item) => {
      const values = rawYears.map((_, idx) => Number(item?.data?.[idx] ?? 0))
      const minV = values.length ? Math.min(...values) : 0
      const maxV = values.length ? Math.max(...values) : 0
      const span = maxV - minV

      const points = values.map((val, idx) => {
        const xPct = nYears > 0 ? ((idx + 0.5) / nYears) * 100 : 50
        const xSvg = (xPct / 100) * SVG_W
        const normY = span > 0 ? (maxV - val) / span : 0.5
        const ySvg = Y_TOP + normY * (Y_BOTTOM - Y_TOP)
        const yPct = (ySvg / SVG_H) * 100
        const prevVal = idx > 0 ? values[idx - 1] : null
        const diff = prevVal !== null ? val - prevVal : null

        return {
          year: rawYears[idx],
          prevYear: idx > 0 ? rawYears[idx - 1] : null,
          value: val,
          diff,
          xPct,
          yPct,
          x: xSvg,
          y: ySvg,
        }
      })

      return {
        rawName: item.nama,
        label: item.displayLabel || `Kec. ${toTitleCaseRegion(item.nama)}`,
        color: item.color || '#1D4ED8',
        points,
        linePath: buildSmoothLinePath(points),
        areaPath: buildSmoothAreaPath(points, SVG_H),
      }
    })

    return {
      years: rawYears,
      rows: normalizedRows,
    }
  }, [data])

  if (!years.length || !rows.length) {
    return (
      <div className="h-64 flex items-center justify-center text-gray-400 text-sm">
        {emptyMessage}
      </div>
    )
  }

  const activeColIdx = years.includes(String(activeYear))
    ? years.indexOf(String(activeYear))
    : years.length - 1

  const layoutGridStyle = {
    gridTemplateColumns: 'minmax(148px, 175px) minmax(0, 1fr)',
  }

  return (
    <div className="space-y-3">
      {/* Bar info interaktif saat titik tren diarahkan kursor */}
      <div className="min-h-[34px] flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs text-gray-700">
        {hoveredCell ? (
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: hoveredCell.color }}
            />
            <span className="font-bold text-gray-800">{hoveredCell.label}</span>
            <span className="text-gray-400">•</span>
            <span>
              Tahun <strong>{hoveredCell.year}</strong>:{' '}
              <strong className="text-gray-900 font-mono tabular-nums">
                {fmtVal(hoveredCell.value)}{suffix}
              </strong>
            </span>
            {hoveredCell.diff !== null && hoveredCell.prevYear && (
              <span
                className={`font-semibold font-mono tabular-nums ${
                  hoveredCell.diff < 0
                    ? 'text-emerald-700'
                    : hoveredCell.diff > 0
                    ? 'text-rose-700'
                    : 'text-gray-500'
                }`}
              >
                (
                {hoveredCell.diff < 0
                  ? `turun ${fmtVal(Math.abs(hoveredCell.diff))}${suffix}`
                  : hoveredCell.diff > 0
                  ? `naik ${fmtVal(hoveredCell.diff)}${suffix}`
                  : 'tetap'}{' '}
                dari {hoveredCell.prevYear})
              </span>
            )}
          </div>
        ) : (
          <span>{defaultHint}</span>
        )}
      </div>

      {/* Kanvas Grafik Garis: Sumbu Y = Nama Kecamatan, Sumbu X = Tahun */}
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[540px]">
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {rows.map((row) => (
              <div
                key={row.rawName}
                className="grid items-stretch"
                style={layoutGridStyle}
              >
                {/* Label Sumbu Y (Nama Kecamatan) */}
                <div className="flex items-center justify-end gap-2 pr-3 py-2 border-r-2 border-slate-300 text-right">
                  <span
                    className="text-sm font-semibold text-gray-800 truncate"
                    title={row.label}
                  >
                    {row.label}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: row.color }}
                  />
                </div>

                {/* Lintasan Grafik Garis Kecamatan (Tahun 2023 s.d. 2027) */}
                <div className="relative h-[62px]">
                  {/* Sorotan kolom tahun aktif & garis bantu vertikal */}
                  <div
                    className="absolute inset-0 grid pointer-events-none"
                    style={{
                      gridTemplateColumns: `repeat(${years.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {years.map((yr, yrIdx) => (
                      <div
                        key={`${row.rawName}-col-${yr}`}
                        className={`relative h-full ${
                          yrIdx === activeColIdx ? 'bg-blue-50/60' : ''
                        }`}
                      >
                        <div className="absolute inset-y-0 left-1/2 border-l border-dashed border-slate-200/80" />
                      </div>
                    ))}
                  </div>

                  {/* Kurva Garis & Arsir Area */}
                  <svg
                    viewBox="0 0 600 60"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
                    aria-hidden="true"
                  >
                    <path
                      d={row.areaPath}
                      fill={row.color}
                      fillOpacity={0.12}
                    />
                    <path
                      d={row.linePath}
                      fill="none"
                      stroke={row.color}
                      strokeWidth={2.25}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>

                  {/* Titik Data & Angka Jiwa (tidak terdistorsi aspect ratio) */}
                  {row.points.map((pt, yrIdx) => {
                    const isActiveCol = yrIdx === activeColIdx
                    const isHovered =
                      hoveredCell?.rawName === row.rawName &&
                      hoveredCell?.year === pt.year

                    return (
                      <button
                        key={`${row.rawName}-${pt.year}`}
                        type="button"
                        aria-label={`${row.label} ${pt.year}: ${fmtVal(pt.value)}${suffix}`}
                        onMouseEnter={() =>
                          setHoveredCell({
                            rawName: row.rawName,
                            label: row.label,
                            color: row.color,
                            year: pt.year,
                            prevYear: pt.prevYear,
                            value: pt.value,
                            diff: pt.diff,
                          })
                        }
                        onFocus={() =>
                          setHoveredCell({
                            rawName: row.rawName,
                            label: row.label,
                            color: row.color,
                            year: pt.year,
                            prevYear: pt.prevYear,
                            value: pt.value,
                            diff: pt.diff,
                          })
                        }
                        onMouseLeave={() => setHoveredCell(null)}
                        onBlur={() => setHoveredCell(null)}
                        className="absolute inset-y-0 -translate-x-1/2 w-16 focus:outline-none group"
                        style={{ left: `${pt.xPct}%` }}
                      >
                        {/* Label angka jiwa di atas titik */}
                        <span
                          className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded text-xs font-mono tabular-nums leading-none transition-colors ${
                            isHovered || isActiveCol
                              ? 'font-bold text-gray-900 bg-white/95 shadow-sm ring-1 ring-slate-200'
                              : 'font-semibold text-gray-700 bg-white/80'
                          }`}
                          style={{ top: `calc(${pt.yPct}% - 22px)` }}
                        >
                          {fmtVal(pt.value)}
                        </span>

                        {/* Titik lingkaran pada garis */}
                        <span
                          className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm transition-transform ${
                            isHovered
                              ? 'w-3.5 h-3.5 scale-110'
                              : isActiveCol
                              ? 'w-3 h-3'
                              : 'w-2.5 h-2.5 group-hover:scale-125'
                          }`}
                          style={{
                            top: `${pt.yPct}%`,
                            backgroundColor: row.color,
                          }}
                        />
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          {/* Sumbu X (Tahun di bagian bawah sejajar vertikal dengan titik) */}
          <div
            className="grid items-center border-t-2 border-slate-300 pt-2"
            style={layoutGridStyle}
          >
            <div className="pr-3 text-right text-xs font-semibold text-gray-500">
              Tahun
            </div>
            <div
              className="grid"
              style={{
                gridTemplateColumns: `repeat(${years.length}, minmax(0, 1fr))`,
              }}
            >
              {years.map((yr, yrIdx) => {
                const isActiveCol = yrIdx === activeColIdx
                return (
                  <div key={`axis-yr-${yr}`} className="text-center">
                    <span
                      className={`inline-block text-xs font-bold tabular-nums px-2.5 py-0.5 rounded-md ${
                        isActiveCol
                          ? 'bg-primary text-white shadow-sm'
                          : 'text-gray-700'
                      }`}
                    >
                      {yr}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
