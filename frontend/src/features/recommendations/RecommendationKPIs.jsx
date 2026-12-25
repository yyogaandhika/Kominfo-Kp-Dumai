import React from 'react'
import { FileCheck2, AlertTriangle, CheckCircle, Flame } from 'lucide-react'
import { StatCard, StatGrid } from '@/components/ui/StatCard'

export function RecommendationKPIs({ summary }) {
  const cards = [
    {
      title: 'Total Rekomendasi',
      value: summary?.total ?? 0,
      sublabel: `${summary?.diterapkan ?? 0} sudah diterapkan`,
      icon: FileCheck2,
      tone: 'info',
    },
    {
      title: 'Prioritas Tinggi',
      value: summary?.tinggi ?? 0,
      sublabel: 'Butuh intervensi segera',
      icon: Flame,
      tone: 'danger',
    },
    {
      title: 'Prioritas Sedang',
      value: summary?.sedang ?? 0,
      sublabel: 'Penjadwalan anggaran',
      icon: AlertTriangle,
      tone: 'warning',
    },
    {
      title: 'Prioritas Rendah',
      value: summary?.rendah ?? 0,
      sublabel: 'Program rutin sektoral',
      icon: CheckCircle,
      tone: 'success',
    },
  ]

  return (
    <StatGrid cols={4}>
      {cards.map((card, idx) => (
        <StatCard
          key={idx}
          title={card.title}
          value={card.value}
          sublabel={card.sublabel}
          tone={card.tone}
          icon={card.icon}
        />
      ))}
    </StatGrid>
  )
}
