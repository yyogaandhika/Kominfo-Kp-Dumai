import React from 'react'
import { AlertTriangle, TrendingUp } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { humanizeText, parsePriorityBreakdown } from '@/utils/displayText'

export function InsightKPIs({ sorotanUtama = [], kpis }) {
  const cards =
    Array.isArray(sorotanUtama) && sorotanUtama.length > 0
      ? sorotanUtama
      : [
          {
            id: 'klaster',
            judul: 'Distribusi Klaster Wilayah',
            badge: kpis?.klasterKmeans?.status || 'Klasterisasi',
            badgeVariant: kpis?.klasterKmeans?.badge || 'info',
            deskripsi:
              `${kpis?.klasterKmeans?.nilai || '-'}. ${kpis?.klasterKmeans?.subnilai || ''}`.trim(),
          },
          {
            id: 'sektor',
            judul: 'Tenaga Kerja & Sarana SD–SMP',
            badge: kpis?.tenagaKerja?.status || 'Tenaga Kerja',
            badgeVariant: kpis?.tenagaKerja?.badge || 'success',
            deskripsi:
              `${kpis?.tenagaKerja?.nilai || '-'} · ${kpis?.pendidikanSd?.subnilai || ''}`.trim(),
          },
        ]

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {cards.map((card, idx) => {
        const title = humanizeText(card.judul)
        const badgeLabel = humanizeText(card.badge)
        const breakdown = parsePriorityBreakdown(card.deskripsi)

        return (
          <Card
            key={card.id || idx}
            className="border border-gray-200/90 rounded-2xl bg-white shadow-2xs h-full"
          >
            <CardContent className="p-5 space-y-3 h-full flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {idx === 0 ? (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  ) : (
                    <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <h2 className="text-sm font-bold text-gray-900 leading-snug">{title}</h2>
                </div>
                {badgeLabel && (
                  <Badge variant={card.badgeVariant || 'neutral'} size="xs" className="shrink-0">
                    {badgeLabel}
                  </Badge>
                )}
              </div>

              {breakdown ? (
                <div className="space-y-2.5 text-xs text-gray-600 leading-relaxed">
                  {breakdown.intro && <p>{breakdown.intro}</p>}
                  <div className="space-y-1.5 pt-1 border-t border-gray-100">
                    <p className="text-[11px] font-semibold text-gray-700">{breakdown.header}</p>
                    <ol className="space-y-1">
                      {breakdown.items.map((item, i) => (
                        <li
                          key={item.name}
                          className="flex items-center justify-between gap-2 text-xs rounded-lg bg-slate-50 px-2.5 py-1.5"
                        >
                          <span className="font-medium text-gray-800 truncate">
                            {i + 1}. {item.name}
                          </span>
                          <span className="text-[11px] text-gray-500 shrink-0">
                            {item.sector} · <span className="font-mono font-semibold text-gray-700">{item.score}</span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-gray-600 leading-relaxed">
                  {humanizeText(card.deskripsi)}
                </p>
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
