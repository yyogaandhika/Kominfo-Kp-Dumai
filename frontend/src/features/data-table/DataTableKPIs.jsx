
import React from 'react'
import {
  Database,
  MapPin,
  Columns3,
  FolderOpen,
  BookOpen,
  HeartPulse,
  Briefcase,
  Users,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { cn } from '@/utils/cn'

/**
 * Menormalkan `sector_summary` dari `GET /dashboard/summary` dengan fallback aman
 * ke field agregat tingkat atas agar komponen & mock test tetap berjalan mulus.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function normalizeSectorSummary(summaryData) {
  const s = summaryData || {}
  const rawSec = s.sector_summary || {}
  const rawPend = rawSec.pendidikan || {}
  const rawKes = rawSec.kesehatan || {}
  const rawEk = rawSec.ekonomi || {}
  const rawSos = rawSec.sosial || {}

  const pbiJk = Number(rawSos.pbi_jk ?? s.total_penerima_pbi_jk ?? 0)
  const pkh = Number(rawSos.pkh ?? s.total_penerima_pkh ?? s.total_pkh ?? 0)
  const sembako = Number(rawSos.sembako ?? s.total_penerima_sembako ?? s.total_sembako ?? 0)
  const totalBansos = Number(rawSos.total_bansos ?? s.total_bansos ?? pbiJk + pkh + sembako)

  const bekerja = Number(rawEk.bekerja ?? s.total_tenaga_kerja_bekerja ?? 0)
  const belumBekerja = Number(rawEk.belum_bekerja ?? s.total_tenaga_kerja_belum_bekerja ?? 0)
  const tenagaKerjaTotal = Number(rawEk.tenaga_kerja_total ?? bekerja + belumBekerja)

  const jumlahSekolah = Number(rawPend.jumlah_sekolah ?? s.total_sekolah ?? 0)
  const pesertaDidik = Number(rawPend.peserta_didik ?? s.total_peserta_didik ?? 0)
  const ruangRusak = Number(rawPend.ruang_rusak ?? s.total_ruang_rusak ?? 0)
  const totalRuang = Number(rawPend.total_ruang ?? 0)
  const anakTidakSekolah = Number(rawPend.anak_tidak_sekolah ?? s.total_anak_tidak_sekolah ?? 0)
  const putusSekolah = Number(rawPend.putus_sekolah ?? s.total_putus_sekolah ?? 0)

  const faskes = Number(rawKes.fasilitas_kesehatan ?? s.total_fasilitas_kesehatan ?? 0)
  const bayiImunisasi = Number(rawKes.bayi_imunisasi ?? s.total_bayi_imunisasi ?? 0)
  const jknAktif = Number(rawKes.jkn_aktif ?? s.total_jkn_aktif ?? 0)
  const balitaTerlayani = Number(rawKes.balita_terlayani ?? 0)
  const ibuHamilAnc6 = Number(rawKes.ibu_hamil_anc6 ?? 0)

  const kemiskinanJiwa = Number(rawSos.kemiskinan_jiwa ?? s.total_kemiskinan_jiwa ?? 0)
  const disabilitas = Number(rawSos.disabilitas ?? s.total_disabilitas ?? 0)
  const totalTerlantar = Number(rawSos.total_terlantar ?? s.total_terlantar ?? 0)

  return {
    hasData: Boolean(summaryData),
    tahun: s.tahun || null,
    penduduk: Number(s.total_penduduk || 0),
    kecamatanCount: Number(s.jumlah_kecamatan || 7),
    pendidikan: {
      jumlahSekolah,
      pesertaDidik,
      ruangRusak,
      totalRuang,
      anakTidakSekolah,
      putusSekolah,
    },
    kesehatan: {
      faskes,
      bayiImunisasi,
      jknAktif,
      balitaTerlayani,
      ibuHamilAnc6,
    },
    ekonomi: {
      tenagaKerjaTotal,
      bekerja,
      belumBekerja,
      pendapatanRataRp: Number(rawEk.pendapatan_rata_rp ?? 0),
      pengeluaranRataRp: Number(rawEk.pengeluaran_rata_rp ?? 0),
    },
    sosial: {
      totalBansos,
      pbiJk,
      pkh,
      sembako,
      kemiskinanJiwa,
      kemiskinanTersedia: Boolean(rawSos.kemiskinan_tersedia ?? kemiskinanJiwa > 0),
      disabilitas,
      totalTerlantar,
    },
    totalBansos,
    bekerja,
    belumBekerja,
    sekolah: jumlahSekolah,
    faskes,
  }
}

export function DataTableKPIs({
  totalRecords = 0,
  totalRegions = 0,
  columnCount = 0,
  datasetLabel = '-',
  isViewer = false,
  summaryData = null,
  summaryLoading = false,
  selectedYear = '2026',
}) {
  if (isViewer) {
    if (summaryLoading) {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Card key={idx} className="rounded-2xl border border-slate-200/90 bg-white p-5">
              <Skeleton className="h-3.5 w-28 mb-3" />
              <Skeleton className="h-8 w-32 mb-2" />
              <Skeleton className="h-3 w-40" />
            </Card>
          ))}
        </div>
      )
    }

    const sec = normalizeSectorSummary(summaryData)
    const activeYear = sec.tahun || selectedYear
    const hasPendidikanStudents = sec.pendidikan.pesertaDidik > 0

    const viewerSectorCards = [
      {
        id: 'sector-pendidikan',
        sectorLabel: 'Sektor Pendidikan',
        title: hasPendidikanStudents ? 'Jumlah Murid & Sekolah' : 'Jumlah Sekolah Aktif',
        value: (hasPendidikanStudents
          ? sec.pendidikan.pesertaDidik
          : sec.pendidikan.jumlahSekolah
        ).toLocaleString('id-ID'),
        unit: hasPendidikanStudents ? 'siswa' : 'sekolah',
        subtitle: !sec.hasData
          ? `Data ringkasan tahun ${activeYear} belum dimuat`
          : sec.pendidikan.ruangRusak > 0
          ? `${sec.pendidikan.jumlahSekolah.toLocaleString('id-ID')} sekolah · ${sec.pendidikan.ruangRusak.toLocaleString('id-ID')} ruang perlu perbaikan`
          : `${sec.pendidikan.jumlahSekolah.toLocaleString('id-ID')} sekolah aktif di ${sec.kecamatanCount} kecamatan`,
        icon: BookOpen,
        strip: 'bg-primary',
        iconBg: 'bg-blue-50 text-primary',
      },
      {
        id: 'sector-kesehatan',
        sectorLabel: 'Sektor Kesehatan',
        title: 'Layanan Kesehatan Aktif',
        value: sec.kesehatan.faskes.toLocaleString('id-ID'),
        unit: 'unit',
        subtitle: !sec.hasData
          ? `Data ringkasan tahun ${activeYear} belum dimuat`
          : sec.kesehatan.bayiImunisasi > 0
          ? `${sec.kesehatan.bayiImunisasi.toLocaleString('id-ID')} bayi sudah imunisasi`
          : `Puskesmas, klinik & rumah sakit (${sec.kecamatanCount} kecamatan)`,
        icon: HeartPulse,
        strip: 'bg-amber-500',
        iconBg: 'bg-amber-50 text-amber-700',
      },
      {
        id: 'sector-ekonomi',
        sectorLabel: 'Sektor Ekonomi & Tenaga Kerja',
        title: 'Warga Sudah Bekerja',
        value: sec.ekonomi.bekerja.toLocaleString('id-ID'),
        unit: 'orang',
        subtitle: !sec.hasData
          ? `Data ringkasan tahun ${activeYear} belum dimuat`
          : `${sec.ekonomi.belumBekerja.toLocaleString('id-ID')} warga belum atau tidak bekerja`,
        icon: Briefcase,
        strip: 'bg-slate-600',
        iconBg: 'bg-blue-50 text-primary',
      },
      {
        id: 'sector-sosial',
        sectorLabel: 'Sektor Sosial & Bantuan',
        title: 'Penerima Bantuan Sosial',
        value: sec.sosial.totalBansos.toLocaleString('id-ID'),
        unit: 'orang',
        subtitle: !sec.hasData
          ? `Data ringkasan tahun ${activeYear} belum dimuat`
          : sec.sosial.kemiskinanJiwa > 0
          ? `${sec.sosial.kemiskinanJiwa.toLocaleString('id-ID')} warga kurang mampu tercatat`
          : 'BPJS Gratis (PBI-JK), PKH & Bantuan Pangan',
        icon: Users,
        strip: 'bg-blue-600',
        iconBg: 'bg-blue-50 text-primary',
      },
    ]

    return (
      <div
        aria-label="Data Eksisting per Sektor"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        {viewerSectorCards.map((card) => {
          const Icon = card.icon
          return (
            <Card
              key={card.id}
              className="rounded-2xl border border-slate-200/90 bg-white shadow-xs hover:shadow-md transition-all duration-200 flex flex-col justify-between h-full"
            >
              <div className={cn('h-1 w-full', card.strip)} />
              <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full flex-1">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <span className="inline-block text-xs font-bold text-primary">
                        {card.sectorLabel}
                      </span>
                      <p className="text-xs font-medium text-slate-600 leading-snug">
                        {card.title}
                      </p>
                    </div>

                    <div
                      className={cn(
                        'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                        card.iconBg
                      )}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>

                  <div className="flex items-baseline gap-1.5 mt-3 mb-0.5 min-w-0">
                    <span className="text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                      {card.value}
                    </span>
                    <span className="text-xs font-medium text-slate-600">{card.unit}</span>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600">
                  <span className="line-clamp-2 leading-relaxed">{card.subtitle}</span>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    )
  }

  const kpis = [
    {
      id: 'total-records',
      title: 'Total Data',
      value: totalRecords.toLocaleString('id-ID'),
      unit: 'baris',
      subtitle: 'Jumlah data pada dataset terpilih',
      icon: Database,
      iconBg: 'bg-blue-50 text-primary',
    },
    {
      id: 'total-regions',
      title: 'Wilayah Terdata',
      value: totalRegions.toLocaleString('id-ID'),
      unit: 'wilayah',
      subtitle: 'Wilayah yang memiliki data',
      icon: MapPin,
      iconBg: 'bg-emerald-50 text-emerald-600',
    },
    {
      id: 'total-columns',
      title: 'Kolom Data',
      value: columnCount.toLocaleString('id-ID'),
      unit: 'kolom',
      subtitle: 'Jumlah kolom pada tabel',
      icon: Columns3,
      iconBg: 'bg-violet-50 text-violet-600',
    },
    {
      id: 'selected-dataset',
      title: 'Dataset Aktif',
      value: datasetLabel,
      unit: '',
      subtitle: 'Dataset yang sedang ditampilkan',
      icon: FolderOpen,
      iconBg: 'bg-amber-50 text-amber-600',
      isLabel: true,
    },
  ]

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {kpis.map((kpi) => {
        const Icon = kpi.icon

        return (
          <Card
            key={kpi.id}
            className="border border-gray-200/80 rounded-xl hover:shadow-card-hover transition-all duration-200 bg-white flex flex-col justify-between h-full shadow-2xs"
          >
            <CardContent className="p-4 sm:p-5 flex flex-col justify-between h-full flex-1">
              <div>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <span className="text-xs font-medium text-gray-500 leading-snug">
                    {kpi.title}
                  </span>

                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-2xs ${kpi.iconBg}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                </div>

                <div className="flex items-baseline gap-1.5 mt-2 mb-0.5 min-w-0">
                  <span
                    className={cn(
                      'font-bold font-mono tabular-nums tracking-tight text-gray-900',
                      kpi.isLabel ? 'text-base break-words font-sans' : 'text-2xl'
                    )}
                  >
                    {kpi.value}
                  </span>

                  {kpi.unit && (
                    <span className="text-xs font-medium text-gray-500">
                      {kpi.unit}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center gap-1.5 text-gray-500 text-2xs">
                <span className="line-clamp-1">{kpi.subtitle}</span>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
