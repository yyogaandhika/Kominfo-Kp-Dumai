import { formatNumber, formatPercent } from '@/utils/formatters'

export const MAP_CATEGORY_COLORS = {
  tinggi: '#DC2626',
  sedang: '#F59E0B',
  rendah: '#16A34A',
  fallback: '#CBD5E1',
}

export function getCategoryColor(kategori, rank) {
  const kat = String(kategori || '').toLowerCase()
  const numRank = Number(rank)
  if (kat === 'tinggi' || kat === 'rasio tinggi' || numRank === 1 || numRank === 2) {
    return MAP_CATEGORY_COLORS.tinggi
  }
  if (kat === 'sedang' || (numRank >= 3 && numRank <= 5)) {
    return MAP_CATEGORY_COLORS.sedang
  }
  if (
    kat === 'rendah' ||
    kat === 'rasio rendah' ||
    (Number.isFinite(numRank) && numRank >= 6)
  ) {
    return MAP_CATEGORY_COLORS.rendah
  }
  return MAP_CATEGORY_COLORS.fallback
}

export const MAP_INDICATORS = [
  {
    key: 'bansos',
    sector: 'sosial',
    sectorLabel: 'Sektor Sosial',
    label: 'Bantuan Sosial',
    executiveLabel: 'Bantuan Sosial (Warga Penerima)',
    shortLabel: 'Rasio Bansos',
    executiveShortLabel: 'Warga Penerima Bansos',
    unitLabel: '%',
    getValue: (w) => Number(w?.rasio_penerima_bansos ?? w?.persentase ?? 0),
    formatShort: (w) => formatPercent(w?.rasio_penerima_bansos ?? w?.persentase ?? 0),
    getDetails: (w, { executiveMode = false } = {}) => [
      {
        label: executiveMode ? 'Total Warga Penerima' : 'Rasio Penerima',
        value: executiveMode
          ? `${formatNumber(w?.total_bansos || 0)} orang`
          : `${formatPercent(w?.rasio_penerima_bansos ?? w?.persentase ?? 0)} (${formatNumber(w?.total_bansos || 0)} orang)`,
      },
      {
        label: executiveMode ? 'BPJS Kesehatan Gratis (PBI-JK)' : 'PBI-JK',
        value: `${formatNumber(w?.pbi_jk || 0)} orang`,
      },
      {
        label: executiveMode ? 'Bantuan Keluarga (PKH)' : 'PKH',
        value: `${formatNumber(w?.pkh || 0)} orang`,
      },
      {
        label: executiveMode ? 'Bantuan Pangan (Sembako)' : 'Sembako',
        value: `${formatNumber(w?.sembako || 0)} orang`,
      },
    ],
  },
  {
    key: 'pendidikan',
    sector: 'pendidikan',
    sectorLabel: 'Sektor Pendidikan',
    label: 'Pendidikan SD–SMP–SMA',
    executiveLabel: 'Pendidikan (Jumlah Sekolah)',
    shortLabel: 'Kerusakan Sekolah',
    executiveShortLabel: 'Sekolah (SD–SMP–SMA)',
    unitLabel: '%',
    getValue: (w) => Number(w?.persen_rusak_sd_smp ?? 0),
    formatShort: (w) => formatPercent(w?.persen_rusak_sd_smp ?? 0),
    getDetails: (w, { executiveMode = false } = {}) => [
      {
        label: executiveMode ? 'Ruang Kelas Perlu Perbaikan' : 'Ruang Kelas Rusak',
        value: executiveMode
          ? `${formatNumber(w?.ruang_rusak_sd_smp || 0)} dari ${formatNumber(w?.total_ruang_sd_smp || 0)} ruang`
          : `${formatPercent(w?.persen_rusak_sd_smp ?? 0)} (${formatNumber(w?.ruang_rusak_sd_smp || 0)}/${formatNumber(w?.total_ruang_sd_smp || 0)} ruang)`,
      },
      {
        label: executiveMode ? 'Sekolah Dasar sampai SMA' : 'Jumlah Sekolah',
        value: `${formatNumber(w?.jumlah_sekolah_sd_smp || w?.jumlah_sekolah || 0)} sekolah`,
      },
      {
        label: executiveMode ? 'Jumlah Murid / Siswa' : 'Peserta Didik',
        value: `${formatNumber(w?.peserta_didik || 0)} siswa`,
      },
    ],
  },
  {
    key: 'tenaga_kerja',
    sector: 'ketenagakerjaan',
    sectorLabel: 'Sektor Ketenagakerjaan',
    label: 'Tenaga Kerja',
    executiveLabel: 'Tenaga Kerja (Belum Bekerja)',
    shortLabel: 'Belum Bekerja',
    executiveShortLabel: 'Belum Bekerja',
    unitLabel: '%',
    getValue: (w) => Number(w?.persen_belum_bekerja ?? 0),
    formatShort: (w) => formatPercent(w?.persen_belum_bekerja ?? 0),
    getDetails: (w, { executiveMode = false } = {}) => [
      {
        label: executiveMode ? 'Warga Belum Bekerja' : 'Belum Bekerja',
        value: executiveMode
          ? `${formatNumber(w?.belum_bekerja || 0)} orang`
          : `${formatPercent(w?.persen_belum_bekerja ?? 0)} (${formatNumber(w?.belum_bekerja || 0)} orang)`,
      },
      {
        label: executiveMode ? 'Warga Sudah Bekerja' : 'Bekerja',
        value: executiveMode
          ? `${formatNumber(w?.bekerja || 0)} orang`
          : `${formatPercent(w?.persen_bekerja ?? 0)} (${formatNumber(w?.bekerja || 0)} orang)`,
      },
    ],
  },
  {
    key: 'disabilitas',
    sector: 'sosial',
    sectorLabel: 'Sektor Sosial',
    label: 'Disabilitas',
    executiveLabel: 'Warga Penyandang Disabilitas',
    shortLabel: 'Rasio Disabilitas',
    executiveShortLabel: 'Penyandang Disabilitas',
    unitLabel: '‰',
    getValue: (w) => Number(w?.disabilitas_per_1000 ?? 0),
    formatShort: (w) => `${Number(w?.disabilitas_per_1000 ?? 0).toFixed(2).replace('.', ',')}‰`,
    getDetails: (w, { executiveMode = false } = {}) => [
      {
        label: executiveMode ? 'Warga Penyandang Disabilitas' : 'Total Disabilitas',
        value: `${formatNumber(w?.disabilitas || 0)} jiwa`,
      },
      {
        label: 'Per 1.000 Penduduk',
        value: `${Number(w?.disabilitas_per_1000 ?? 0).toFixed(2).replace('.', ',')} per 1.000 jiwa`,
      },
    ],
  },
  {
    key: 'kesehatan',
    sector: 'kesehatan',
    sectorLabel: 'Sektor Kesehatan',
    label: 'Kesehatan',
    executiveLabel: 'Kesehatan (Puskesmas & Klinik)',
    shortLabel: 'Fasilitas Kesehatan',
    executiveShortLabel: 'Puskesmas & Klinik',
    unitLabel: 'unit',
    getValue: (w) => Number(w?.total_bayi_terimunisasi ?? w?.jumlah_fasilitas_kesehatan ?? 0),
    formatShort: (w) =>
      `${formatNumber(w?.jumlah_fasilitas_kesehatan || 0)} unit • ${formatNumber(w?.total_bayi_terimunisasi || 0)} bayi`,
    getDetails: (w, { executiveMode = false } = {}) => [
      {
        label: executiveMode ? 'Puskesmas & Klinik' : 'Faskes Aktif',
        value: `${formatNumber(w?.jumlah_fasilitas_kesehatan || 0)} unit aktif`,
      },
      {
        label: executiveMode ? 'Bayi Sudah Imunisasi' : 'Bayi Terimunisasi',
        value: `${formatNumber(w?.total_bayi_terimunisasi || 0)} bayi`,
      },
    ],
  },
  {
    key: 'kependudukan',
    sector: 'kependudukan',
    sectorLabel: 'Sektor Kependudukan',
    label: 'Kependudukan',
    executiveLabel: 'Jumlah Penduduk',
    shortLabel: 'Penduduk',
    executiveShortLabel: 'Penduduk',
    unitLabel: 'jiwa',
    getValue: (w) => Number(w?.penduduk ?? 0),
    formatShort: (w) => `${formatNumber(w?.penduduk || 0)} jiwa`,
    getDetails: (w) => [
      {
        label: 'Jumlah Penduduk',
        value: `${formatNumber(w?.penduduk || 0)} jiwa`,
      },
      {
        label: 'Laki-laki / Perempuan',
        value: `${formatNumber(w?.laki_laki || 0)} / ${formatNumber(w?.perempuan || 0)} jiwa`,
      },
    ],
  },
]

export const EXECUTIVE_MAP_INDICATORS = [
  {
    key: 'bansos',
    sector: 'sosial',
    sectorLabel: 'Sektor Sosial',
    label: 'Total Penerima Bansos',
    executiveLabel: 'Bantuan Sosial (Warga Penerima)',
    shortLabel: 'Penerima Bansos',
    executiveShortLabel: 'Warga Penerima Bansos',
    unitLabel: 'orang',
    isPositive: false,
    getValue: (w) => Number(w?.total_bansos ?? 0),
    formatShort: (w) => `${formatNumber(w?.total_bansos || 0)} orang`,
    getDetails: (w, { executiveMode = false } = {}) => [
      {
        label: executiveMode ? 'Total Warga Penerima' : 'Total Penerima Bansos',
        value: `${formatNumber(w?.total_bansos || 0)} orang`,
      },
      {
        label: executiveMode ? 'BPJS Kesehatan Gratis (PBI-JK)' : 'PBI-JK',
        value: `${formatNumber(w?.pbi_jk || 0)} orang`,
      },
      {
        label: executiveMode ? 'Bantuan Keluarga (PKH)' : 'PKH',
        value: `${formatNumber(w?.pkh || 0)} orang`,
      },
      {
        label: executiveMode ? 'Bantuan Pangan (Sembako)' : 'Sembako',
        value: `${formatNumber(w?.sembako || 0)} orang`,
      },
    ],
  },
  {
    key: 'tenaga_kerja',
    sector: 'ketenagakerjaan',
    sectorLabel: 'Sektor Ketenagakerjaan',
    label: 'Belum / Tidak Bekerja',
    executiveLabel: 'Tenaga Kerja (Belum Bekerja)',
    shortLabel: 'Belum Bekerja',
    executiveShortLabel: 'Belum Bekerja',
    unitLabel: 'orang',
    isPositive: false,
    getValue: (w) => Number(w?.belum_bekerja ?? 0),
    formatShort: (w) => `${formatNumber(w?.belum_bekerja || 0)} orang`,
    getDetails: (w, { executiveMode = false } = {}) => [
      {
        label: executiveMode ? 'Warga Belum Bekerja' : 'Belum Bekerja',
        value: `${formatNumber(w?.belum_bekerja || 0)} orang`,
      },
      {
        label: executiveMode ? 'Warga Sudah Bekerja' : 'Bekerja',
        value: `${formatNumber(w?.bekerja || 0)} orang`,
      },
    ],
  },
  {
    key: 'pendidikan',
    sector: 'pendidikan',
    sectorLabel: 'Sektor Pendidikan',
    label: 'Jumlah Sekolah (SD–SMP–SMA)',
    executiveLabel: 'Pendidikan (Jumlah Sekolah)',
    shortLabel: 'Jumlah Sekolah',
    executiveShortLabel: 'Jumlah Sekolah',
    unitLabel: 'sekolah',
    // Indikator fasilitas positif: tidak ikut menaikkan peringkat kerawanan saat digabung dengan bansos/belum_bekerja
    isPositive: true,
    getValue: (w) => Number(w?.jumlah_sekolah_sd_smp ?? w?.jumlah_sekolah ?? 0),
    formatShort: (w) => `${formatNumber(w?.jumlah_sekolah_sd_smp || w?.jumlah_sekolah || 0)} sekolah`,
    getDetails: (w, { executiveMode = false } = {}) => [
      {
        label: executiveMode ? 'Sekolah Dasar sampai SMA' : 'Jumlah Sekolah',
        value: `${formatNumber(w?.jumlah_sekolah_sd_smp || w?.jumlah_sekolah || 0)} sekolah`,
      },
      {
        label: executiveMode ? 'Jumlah Murid / Siswa' : 'Peserta Didik',
        value: `${formatNumber(w?.peserta_didik || 0)} siswa`,
      },
      {
        label: executiveMode ? 'Ruang Kelas Perlu Perbaikan' : 'Ruang Kelas Rusak',
        value: `${formatNumber(w?.ruang_rusak_sd_smp || 0)} dari ${formatNumber(w?.total_ruang_sd_smp || 0)} ruang`,
      },
    ],
  },
  {
    key: 'kesehatan',
    sector: 'kesehatan',
    sectorLabel: 'Sektor Kesehatan',
    label: 'Fasilitas Kesehatan',
    executiveLabel: 'Kesehatan (Puskesmas & Klinik)',
    shortLabel: 'Fasilitas Kesehatan',
    executiveShortLabel: 'Puskesmas & Klinik',
    unitLabel: 'unit',
    // Indikator fasilitas positif: tidak ikut menaikkan peringkat kerawanan saat digabung dengan bansos/belum_bekerja
    isPositive: true,
    getValue: (w) => Number(w?.jumlah_fasilitas_kesehatan ?? 0),
    formatShort: (w) => `${formatNumber(w?.jumlah_fasilitas_kesehatan || 0)} unit`,
    getDetails: (w, { executiveMode = false } = {}) => [
      {
        label: executiveMode ? 'Puskesmas & Klinik' : 'Faskes Aktif',
        value: `${formatNumber(w?.jumlah_fasilitas_kesehatan || 0)} unit aktif`,
      },
      {
        label: executiveMode ? 'Bayi Sudah Imunisasi' : 'Bayi Terimunisasi',
        value: `${formatNumber(w?.total_bayi_terimunisasi || 0)} bayi`,
      },
    ],
  },
]

export const ALL_MAP_INDICATOR_KEYS = MAP_INDICATORS.map((ind) => ind.key)
export const ALL_EXECUTIVE_MAP_INDICATOR_KEYS = EXECUTIVE_MAP_INDICATORS.map((ind) => ind.key)

export function getActiveIndicators(selectedKeys, indicatorsList = MAP_INDICATORS) {
  if (!Array.isArray(selectedKeys)) return indicatorsList
  const keySet = new Set(selectedKeys)
  return indicatorsList.filter((ind) => keySet.has(ind.key))
}

export function groupIndicatorsBySector(indicatorsList = []) {
  const groups = []
  const bySector = new Map()
  indicatorsList.forEach((ind) => {
    const sectorKey = ind.sector || ind.key
    const sectorLabel = ind.sectorLabel || ind.label
    if (!bySector.has(sectorKey)) {
      const entry = { sector: sectorKey, sectorLabel, items: [] }
      bySector.set(sectorKey, entry)
      groups.push(entry)
    }
    bySector.get(sectorKey).items.push(ind)
  })
  return groups
}

/**
 * Menghitung peringkat & kategori (Tinggi / Sedang / Rendah) per kecamatan
 * berdasarkan indikator yang sedang dicentang pada checkbox.
 */
export function computeWilayahMetrics(
  wilayahData = [],
  selectedKeys = ALL_MAP_INDICATOR_KEYS,
  indicatorsList = MAP_INDICATORS
) {
  const activeIndicators = getActiveIndicators(selectedKeys, indicatorsList)
  if (!wilayahData.length || !activeIndicators.length) {
    return wilayahData.map((w) => ({
      ...w,
      computedRank: null,
      computedKategori: null,
      computedDisplayValue: '-',
    }))
  }

  // Pada mode Pimpinan, indikator fasilitas positif ('pendidikan' jumlah sekolah, 'kesehatan' faskes)
  // tidak dimasukkan dalam perhitungan kerawanan selama indikator beban kerawanan ('bansos' / 'tenaga_kerja')
  // aktif. Jika hanya indikator positif yang dipilih, urutan tetap descending (tidak dibalik).
  const vulnerabilityIndicators = activeIndicators.filter((ind) => !ind.isPositive)
  const rankIndicators =
    vulnerabilityIndicators.length > 0 ? vulnerabilityIndicators : activeIndicators

  // Hitung peringkat untuk setiap indikator penentu peringkat (nilai lebih tinggi = peringkat lebih awal/tinggi)
  const rankMaps = rankIndicators.map((ind) => {
    const sorted = [...wilayahData].sort((a, b) => ind.getValue(b) - ind.getValue(a))
    const map = new Map()
    sorted.forEach((item, idx) => {
      const idKey = (item.id || item.nama || '').toLowerCase()
      map.set(idKey, idx + 1)
    })
    return map
  })

  const scored = wilayahData.map((w) => {
    const idKey = (w.id || w.nama || '').toLowerCase()
    const avgRank =
      rankMaps.reduce((sum, rMap) => sum + (rMap.get(idKey) ?? wilayahData.length), 0) /
      rankMaps.length
    const primaryValue = rankIndicators[0].getValue(w)

    return {
      ...w,
      _avgRank: avgRank,
      _primaryValue: primaryValue,
    }
  })

  const ordered = [...scored].sort((a, b) => {
    if (rankIndicators.length === 1) {
      return b._primaryValue - a._primaryValue
    }
    if (a._avgRank !== b._avgRank) {
      return a._avgRank - b._avgRank
    }
    return (
      Number(b.rasio_penerima_bansos || b.total_bansos || 0) -
      Number(a.rasio_penerima_bansos || a.total_bansos || 0)
    )
  })

  const rankLookup = new Map()
  ordered.forEach((item, idx) => {
    const rank = idx + 1
    const kategori = rank <= 2 ? 'Tinggi' : rank <= 5 ? 'Sedang' : 'Rendah'
    const idKey = (item.id || item.nama || '').toLowerCase()
    rankLookup.set(idKey, { rank, kategori })
  })

  return wilayahData.map((w) => {
    const idKey = (w.id || w.nama || '').toLowerCase()
    const meta = rankLookup.get(idKey) || { rank: null, kategori: null }
    const displayValue =
      activeIndicators.length === 1
        ? activeIndicators[0].formatShort(w)
        : `Peringkat ${meta.rank} • ${rankIndicators[0].formatShort(w)}`

    return {
      ...w,
      computedRank: meta.rank,
      computedKategori: meta.kategori,
      computedDisplayValue: displayValue,
    }
  })
}
